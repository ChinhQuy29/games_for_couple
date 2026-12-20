// Lantern Links — the rules. Both players link pairs on the same board at the same time;
// whoever's link arrives first gets the pair.

import { fail, requireHost, requirePhase, requirePlayer, requireTwo, shuffle, type Ctx } from '@gfc/kit/server';
import { BOARDS, FACES, RULES, findPair, linkPath, type Cells, type Room, type Settings, type Tile } from '../shared';

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { size: 'normal', slide: false },
    w: 0,
    h: 0,
    cells: [],
    startsAt: 0,
    scores: [0, 0],
    pairs: [0, 0],
    best: [0, 0],
    combo: [{ n: 0, at: 0 }, { n: 0, at: 0 }],
    lockedUntil: [0, 0],
    hints: [RULES.hints, RULES.hints],
    links: [],
    nextLink: 1,
    shuffles: 0,
    wins: {},
    readyForNext: [],
  };
}

export function resetToLobby(room: Room): void {
  room.phase = 'LOBBY';
  room.readyForNext = [];
}

export function updateSettings(room: Room, playerId: string, patch: Partial<Settings>): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  room.settings = { ...room.settings, ...patch };
}

/** Faces in pairs (most of them twice over), so nothing is ever left without a partner. */
export function dealCells(w: number, h: number, rng: () => number): Cells {
  const faces = shuffle(
    FACES.map((_, i) => i),
    rng,
  ).slice(0, Math.max(12, Math.round((w * h) / 4)));
  const tiles = Array.from({ length: (w * h) / 2 }, (_, i) => faces[i % faces.length]!).flatMap((f) => [f, f]);
  const cells = shuffle(tiles, rng).map((face, id) => ({ id, face }));
  return unstick(cells, w, h, rng).cells;
}

/** Mixes the tiles that are left until at least one pair can be linked. */
export function unstick(cells: Cells, w: number, h: number, rng: () => number): { cells: Cells; mixed: boolean } {
  let now = cells;
  let mixed = false;
  while (now.some(Boolean) && !findPair(now, w, h)) {
    const tiles = shuffle(now.filter((t): t is Tile => t !== null), rng);
    now = now.map((t) => (t ? tiles.pop()! : null));
    mixed = true;
  }
  return { cells: now, mixed };
}

/** Everything above a gap drops into it. */
export function settle(cells: Cells, w: number, h: number): Cells {
  const out: Cells = cells.map(() => null);
  for (let x = 0; x < w; x++) {
    const column = Array.from({ length: h }, (_, y) => cells[y * w + x]!).filter(Boolean);
    column.forEach((t, i) => (out[(h - column.length + i) * w + x] = t));
  }
  return out;
}

function deal(room: Room, ctx: Ctx) {
  requireTwo(room);
  [room.w, room.h] = BOARDS[room.settings.size];
  room.cells = dealCells(room.w, room.h, ctx.rng);
  room.phase = 'PLAY';
  room.startsAt = ctx.now + RULES.countdownMs;
  room.scores = [0, 0];
  room.pairs = [0, 0];
  room.best = [0, 0];
  room.combo = [{ n: 0, at: 0 }, { n: 0, at: 0 }];
  room.lockedUntil = [0, 0];
  room.hints = [RULES.hints, RULES.hints];
  room.links = [];
  room.shuffles = 0;
  room.readyForNext = [];
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  deal(room, ctx);
}

const seatOf = (room: Room, playerId: string) => room.players.findIndex((p) => p.id === playerId) as 0 | 1;

/** Links two tiles (by id: with sliding on, places change under your finger). */
export function link(room: Room, playerId: string, a: number, b: number, ctx: Ctx): 'linked' | 'late' | 'wrong' {
  requirePhase(room, 'PLAY');
  requirePlayer(room, playerId);
  const seat = seatOf(room, playerId);
  if (ctx.now < room.startsAt) fail('TOO_EARLY', 'Wait for it…');
  if (ctx.now < room.lockedUntil[seat]) fail('LOCKED', 'Locked for a moment 🔒');
  const i = room.cells.findIndex((t) => t?.id === a);
  const j = room.cells.findIndex((t) => t?.id === b);
  // The other player got there first: bad luck, but no mistake.
  if (i < 0 || j < 0) return 'late';
  const tile = room.cells[i]!;
  const path = tile.face === room.cells[j]!.face ? linkPath(room.cells, room.w, room.h, i, j) : null;
  if (!path) {
    room.lockedUntil[seat] = ctx.now + RULES.lockMs;
    room.combo[seat] = { n: 0, at: 0 };
    return 'wrong';
  }
  const c = room.combo[seat];
  c.n = c.n && ctx.now - c.at <= RULES.quickMs ? Math.min(RULES.maxCombo, c.n + 1) : 1;
  c.at = ctx.now;
  room.best[seat] = Math.max(room.best[seat], c.n);
  const points = RULES.pair + (c.n - 1) * RULES.quick;
  room.scores[seat] += points;
  room.pairs[seat] += 1;
  room.links = [...room.links.slice(-4), { id: room.nextLink++, by: seat, face: tile.face, path, points }];
  room.cells[i] = room.cells[j] = null;
  if (room.settings.slide) room.cells = settle(room.cells, room.w, room.h);
  if (room.cells.every((t) => !t)) {
    finish(room);
    return 'linked';
  }
  const r = unstick(room.cells, room.w, room.h, ctx.rng);
  room.cells = r.cells;
  if (r.mixed) room.shuffles += 1;
  return 'linked';
}

/** Shows this player one pair, for a few points. */
export function hint(room: Room, playerId: string, ctx: Ctx): [number, number] {
  requirePhase(room, 'PLAY');
  requirePlayer(room, playerId);
  const seat = seatOf(room, playerId);
  if (ctx.now < room.startsAt) fail('TOO_EARLY', 'Wait for it…');
  if (room.hints[seat] <= 0) fail('NO_HINTS', 'No hints left');
  const pair = findPair(room.cells, room.w, room.h) ?? fail('NO_PAIR', 'Nothing to show');
  room.hints[seat] -= 1;
  room.scores[seat] -= RULES.hintCost;
  return [room.cells[pair[0]]!.id, room.cells[pair[1]]!.id];
}

export const winnerOf = (scores: [number, number]): 0 | 1 | null => (scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1);

function finish(room: Room) {
  const w = winnerOf(room.scores);
  const id = w === null ? undefined : room.players[w]?.id;
  if (id) room.wins[id] = (room.wins[id] ?? 0) + 1;
  room.phase = 'OVER';
}

export function playAgain(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'OVER');
  requirePlayer(room, playerId);
  if (!room.readyForNext.includes(playerId)) room.readyForNext.push(playerId);
  if (room.readyForNext.length === 2) deal(room, ctx);
}

export function toLobby(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  resetToLobby(room);
}
