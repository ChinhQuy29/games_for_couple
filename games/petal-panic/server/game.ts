// Petal Panic — the rules. Everything runs on the round's own clock (room.t), so a
// disconnect simply stops time. Randomness comes in through ctx.

import { fail, pick, requireHost, requirePhase, requirePlayer, requireTwo, type Ctx } from '@gfc/kit/server';
import {
  CRITTER_IDS,
  DX,
  DY,
  GARDENS,
  H,
  ITEMS,
  LAYOUTS,
  RULES,
  W,
  at,
  blockedIn,
  groundOf,
  inside,
  mirror,
  paceOf,
  walk,
  type CritterId,
  type Dir,
  type Frame,
  type GameEvent,
  type ItemId,
  type Room,
  type Runner,
  type Seed,
  type Settings,
  type Sound,
} from '../shared';

const ARROWS: Record<string, Dir> = { '>': 1, v: 2, '<': 3, '^': 4 };
const SEATS = [0, 1] as const;

function newRunner(layout: string, seat: 0 | 1, critter: CritterId): Runner {
  const i = layout.indexOf(seat ? 'B' : 'A');
  return {
    x: i % W,
    y: Math.floor(i / W),
    dir: 0,
    face: seat ? 3 : 1,
    hp: RULES.hearts + (critter === 'tug' ? 1 : 0),
    seeds: 1 + (critter === 'pim' ? 1 : 0),
    range: 2 + (critter === 'lulu' ? 1 : 0),
    speed: critter === 'bix' ? 1 : 0,
    boots: false,
    shield: false,
    bloom: false,
    safeUntil: 0,
    burrow: -1,
    seq: 0,
  };
}

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { garden: 'random', wins: 3, seconds: 120 },
    critters: {},
    garden: 'greenhouse',
    t: 0,
    lastStep: 0,
    grid: [],
    paint: [],
    items: {},
    runners: [newRunner(LAYOUTS.greenhouse, 0, 'tug'), newRunner(LAYOUTS.greenhouse, 1, 'pim')],
    seeds: [],
    bursts: [],
    events: [],
    nextId: 1,
    results: [],
    wins: [0, 0],
    resultUntil: null,
  };
}

/** The seat's pick, or a different default for each seat. */
export const critterOf = (room: Room, seat: number): CritterId => room.critters[room.players[seat]?.id ?? ''] ?? CRITTER_IDS[seat]!;

export function resetToLobby(room: Room): void {
  room.phase = 'LOBBY';
  room.resultUntil = null;
}

export function updateSettings(room: Room, playerId: string, patch: Partial<Settings>): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  room.settings = { ...room.settings, ...patch };
}

export function pickCritter(room: Room, playerId: string, critter: CritterId): void {
  requirePhase(room, 'LOBBY');
  requirePlayer(room, playerId);
  room.critters[playerId] = critter;
}

/** Crates grow in mirrored pairs, so both sides get the same cover. */
export function growCrates(layout: string, rng: () => number): string[] {
  const grid: string[] = [...layout].map((c) => (c === '#' ? '#' : '.'));
  for (let i = 0; i <= mirror(i); i++) {
    if (layout[i] === '?' && rng() < RULES.crateChance) grid[i] = grid[mirror(i)] = '+';
  }
  return grid;
}

export function startRound(room: Room, ctx: Ctx): void {
  const last = room.results[room.results.length - 1]?.garden;
  room.garden = room.settings.garden === 'random' ? pick(GARDENS.filter((g) => g.id !== last), ctx.rng).id : room.settings.garden;
  const layout = LAYOUTS[room.garden];
  room.phase = 'PLAY';
  room.t = -RULES.countdown;
  room.lastStep = ctx.now;
  room.grid = growCrates(layout, ctx.rng);
  room.paint = Array.from({ length: W * H }, () => 0);
  room.items = {};
  // Held directions and input counters carry over: the clients only report changes.
  const before = room.runners;
  room.runners = [newRunner(layout, 0, critterOf(room, 0)), newRunner(layout, 1, critterOf(room, 1))];
  for (const seat of SEATS) {
    room.runners[seat].dir = before[seat].dir;
    room.runners[seat].seq = before[seat].seq;
  }
  room.seeds = [];
  room.bursts = [];
  room.events = [];
  room.resultUntil = null;
}

function startMatch(room: Room, ctx: Ctx) {
  requireTwo(room);
  room.results = [];
  room.wins = [0, 0];
  for (const r of room.runners) r.dir = r.seq = 0;
  startRound(room, ctx);
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  startMatch(room, ctx);
}

export function playAgain(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  startMatch(room, ctx);
}

export function toLobby(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  resetToLobby(room);
}

const seatOf = (room: Room, playerId: string) => room.players.findIndex((p) => p.id === playerId) as 0 | 1;
const live = (room: Room) => room.phase === 'PLAY' && room.t >= 0 && room.resultUntil === null;
const fullBloom = (room: Room) => room.settings.seconds - room.t <= RULES.bloomTime;

function say(room: Room, k: Sound, x: number, y: number, by: 0 | 1, item?: ItemId) {
  const e: GameEvent = { id: room.nextId++, k, x, y, by };
  if (item) e.item = item;
  room.events.push(e);
  if (room.events.length > 14) room.events.shift();
}

export function setInput(room: Room, playerId: string, dir: Dir, seq: number): void {
  if (room.phase !== 'PLAY') return;
  requirePlayer(room, playerId);
  const r = room.runners[seatOf(room, playerId)];
  r.dir = dir;
  r.seq = seq;
}

/** Plants on the cell the player saw themselves on, if that's believable given some lag. */
export function plant(room: Room, playerId: string, x: number, y: number): void {
  if (!live(room)) return;
  requirePlayer(room, playerId);
  const seat = seatOf(room, playerId);
  const r = room.runners[seat];
  const blocked = blockedIn(room.grid, room.seeds);
  if (Math.hypot(r.x - x, r.y - y) > 1.6 || blocked(x, y)) {
    x = Math.round(r.x);
    y = Math.round(r.y);
  }
  if (blocked(x, y) || room.seeds.filter((s) => s.by === seat).length >= r.seeds) return;
  if (LAYOUTS[room.garden][at(x, y)] === 'o') fail('BURROW', 'Nothing grows in a burrow 🕳️');
  const range = r.range + (fullBloom(room) ? RULES.bloomExtra : 0);
  room.seeds.push({ id: room.nextId++, x, y, by: seat, range, bloom: r.bloom, at: room.t + RULES.fuse, dir: 0, speed: 0 });
  r.bloom = false;
  say(room, 'plant', x, y, seat);
}

/** Every cell a burst reaches. A crate stops it (and is included); a solid stops it before. */
export function burstCells(grid: string[], x: number, y: number, range: number, bloom: boolean): number[] {
  const cells = new Set([at(x, y)]);
  for (let d = 1; d <= 4; d++)
    for (let n = 1; n <= range; n++) {
      const cx = x + DX[d]! * n;
      const cy = y + DY[d]! * n;
      if (!inside(cx, cy) || grid[at(cx, cy)] === '#') break;
      cells.add(at(cx, cy));
      if (grid[at(cx, cy)] === '+') break;
    }
  if (bloom) {
    for (let cy = y - 1; cy <= y + 1; cy++)
      for (let cx = x - 1; cx <= x + 1; cx++) if (inside(cx, cy) && grid[at(cx, cy)] !== '#') cells.add(at(cx, cy));
  }
  return [...cells];
}

function rollItem(rng: () => number): ItemId {
  const all = Object.entries(ITEMS) as [ItemId, { weight: number }][];
  let n = rng() * all.reduce((sum, [, i]) => sum + i.weight, 0);
  for (const [id, i] of all) if ((n -= i.weight) < 0) return id;
  return 'seed';
}

/** Bursts everything that's due, and everything those bursts touch. */
function burstSeeds(room: Room, rng: () => number) {
  const queue = room.seeds.filter((s) => s.at <= room.t);
  if (!queue.length) return;
  const done = new Set<number>();
  const crates = new Set<number>();
  for (const s of queue) {
    if (done.has(s.id)) continue;
    done.add(s.id);
    const x = Math.round(s.x);
    const y = Math.round(s.y);
    // Crates stand until the whole chain is over, so the order doesn't matter.
    const cells = burstCells(room.grid, x, y, s.range, s.bloom);
    for (const i of cells) {
      if (room.grid[i] === '+') crates.add(i);
      else delete room.items[i];
      room.paint[i] = s.by + 1;
      queue.push(...room.seeds.filter((o) => !done.has(o.id) && at(Math.round(o.x), Math.round(o.y)) === i));
    }
    room.bursts.push({ id: s.id, by: s.by, cells, at: room.t });
    say(room, 'burst', x, y, s.by);
  }
  room.seeds = room.seeds.filter((s) => !done.has(s.id));
  for (const i of crates) {
    room.grid[i] = '.';
    if (rng() < RULES.itemChance) room.items[i] = rollItem(rng);
  }
}

/** Kicked or blown along, cell by cell, until something is in the way. */
function slideSeed(room: Room, s: Seed, dt: number, layout: string) {
  const others = blockedIn(
    room.grid,
    room.seeds.filter((o) => o !== s),
  );
  const free = (x: number, y: number) => !others(x, y) && layout[at(x, y)] !== 'o' && !room.runners.some((r) => Math.round(r.x) === x && Math.round(r.y) === y);
  let left = dt;
  for (let n = 0; n < 6 && left > 1e-6; n++) {
    const cx = Math.round(s.x);
    const cy = Math.round(s.y);
    const past = (s.x - cx) * DX[s.dir] + (s.y - cy) * DY[s.dir];
    if (Math.abs(past) < 1e-6) {
      // At a cell's center (snap to it: rounding errors add up): decide where to go next.
      s.x = cx;
      s.y = cy;
      const wind = ARROWS[layout[at(cx, cy)]!];
      const kicked = s.dir !== 0 && s.speed === RULES.kickSpeed;
      if (!kicked) {
        s.dir = wind ?? 0;
        s.speed = wind ? RULES.windSpeed : 0;
      }
      if (!s.dir || !free(cx + DX[s.dir], cy + DY[s.dir])) {
        Object.assign(s, { x: cx, y: cy, dir: 0, speed: 0 });
        return;
      }
    }
    // Up to the center if it's still ahead, otherwise just over the edge into the next cell.
    const go = Math.min(past < -1e-6 ? -past : 0.501 - past, left * s.speed);
    s.x += DX[s.dir] * go;
    s.y += DY[s.dir] * go;
    left -= go / s.speed;
  }
}

const GAIN: Record<ItemId, (r: Runner) => void> = {
  seed: (r) => (r.seeds = Math.min(RULES.max.seeds, r.seeds + 1)),
  range: (r) => (r.range = Math.min(RULES.max.range, r.range + 1)),
  speed: (r) => (r.speed = Math.min(RULES.max.speed, r.speed + 1)),
  boots: (r) => (r.boots = true),
  shield: (r) => (r.shield = true),
  bloom: (r) => (r.bloom = true),
  heart: (r) => (r.hp = Math.min(RULES.max.hearts, r.hp + 1)),
};

function kick(room: Room, r: Runner, seat: 0 | 1) {
  const x = Math.round(r.x) + DX[r.dir];
  const y = Math.round(r.y) + DY[r.dir];
  const s = room.seeds.find((o) => Math.round(o.x) === x && Math.round(o.y) === y && o.speed !== RULES.kickSpeed);
  if (!s || blockedIn(room.grid, room.seeds)(x + DX[r.dir], y + DY[r.dir])) return;
  Object.assign(s, { x, y, dir: r.dir, speed: RULES.kickSpeed });
  say(room, 'kick', x, y, seat);
}

function moveRunner(room: Room, seat: 0 | 1, dt: number, layout: string) {
  const r = room.runners[seat];
  if (r.dir) r.face = r.dir;
  const to = walk(r, r.dir, paceOf(r, seat, room.paint, layout) * dt, blockedIn(room.grid, room.seeds));
  const stuck = Math.hypot(to.x - r.x, to.y - r.y) < 0.01;
  Object.assign(r, to);
  if (r.boots && r.dir && stuck) kick(room, r, seat);

  let x = Math.round(r.x);
  let y = Math.round(r.y);
  if (r.burrow !== at(x, y)) r.burrow = -1;
  if (layout[at(x, y)] === 'o' && r.burrow < 0 && Math.hypot(r.x - x, r.y - y) < 0.2) {
    say(room, 'burrow', x, y, seat);
    r.burrow = mirror(at(x, y));
    r.x = x = r.burrow % W;
    r.y = y = Math.floor(r.burrow / W);
    say(room, 'burrow', x, y, seat);
  }
  const item = room.items[at(x, y)];
  if (item) {
    GAIN[item](r);
    delete room.items[at(x, y)];
    say(room, 'item', x, y, seat, item);
  }
}

function hurt(room: Room, seat: 0 | 1) {
  const r = room.runners[seat];
  const i = at(Math.round(r.x), Math.round(r.y));
  if (room.t < r.safeUntil || !room.bursts.some((b) => b.cells.includes(i))) return;
  r.safeUntil = room.t + RULES.dazed;
  say(room, r.shield ? 'block' : 'hurt', r.x, r.y, seat);
  if (r.shield) r.shield = false;
  else r.hp -= 1;
}

function endRound(room: Room, winner: 0 | 1 | null, why: 'knockout' | 'territory') {
  room.results.push({ garden: room.garden, winner, why, ground: groundOf(room.paint) });
  if (winner !== null) room.wins[winner] += 1;
  room.resultUntil = room.t + RULES.resultPause;
  say(room, 'end', W / 2, H / 2, winner ?? 0);
}

const byGround = (room: Room): 0 | 1 | null => {
  const [a, b] = groundOf(room.paint);
  return a === b ? null : a > b ? 0 : 1;
};

export const paused = (room: Room) => room.players.some((p) => !p.connected);

/** One step of the simulation. True when everyone needs a full state. */
export function step(room: Room, ctx: Ctx): boolean {
  const dt = Math.min(0.1, Math.max(0, (ctx.now - room.lastStep) / 1000));
  room.lastStep = ctx.now;
  if (room.phase !== 'PLAY' || paused(room)) return false;
  const wasBloom = fullBloom(room);
  room.t += dt;
  if (room.resultUntil !== null) {
    if (room.t < room.resultUntil) return false;
    if (Math.max(...room.wins) >= room.settings.wins) room.phase = 'OVER';
    else startRound(room, ctx);
    return true;
  }
  if (room.t < 0) return false;
  if (!wasBloom && fullBloom(room)) say(room, 'bloom', W / 2, H / 2, 0);

  const layout = LAYOUTS[room.garden];
  for (const seat of SEATS) moveRunner(room, seat, dt, layout);
  for (const s of room.seeds) slideSeed(room, s, dt, layout);
  burstSeeds(room, ctx.rng);
  room.bursts = room.bursts.filter((b) => room.t - b.at < RULES.burst);
  for (const seat of SEATS) hurt(room, seat);

  const [a, b] = room.runners;
  if (a.hp <= 0 && b.hp <= 0) endRound(room, byGround(room), 'territory');
  else if (a.hp <= 0 || b.hp <= 0) endRound(room, a.hp <= 0 ? 1 : 0, 'knockout');
  else if (room.t >= room.settings.seconds) endRound(room, byGround(room), 'territory');
  else return false;
  return true;
}

const cut = (n: number) => Math.round(n * 1000) / 1000;

export function frame(room: Room): Frame {
  return {
    t: cut(room.t),
    paused: paused(room),
    grid: room.grid.join(''),
    paint: room.paint.join(''),
    items: Object.entries(room.items).map(([i, id]) => [Number(i), id]),
    runners: room.runners.map((r) => ({ ...r, x: cut(r.x), y: cut(r.y) })) as Frame['runners'],
    seeds: room.seeds.map((s) => ({ ...s, x: cut(s.x), y: cut(s.y) })),
    bursts: room.bursts,
    events: room.events,
  };
}
