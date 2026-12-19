// Flip & Match — the rules. Pure functions: time and randomness come in through ctx.
//
// Pairs of tiles lie face down. On your turn you flip two: a match is yours and you keep
// going without using a try; a miss uses one try, stays visible for a moment, then turns
// back. When your tries run out, it's your partner's turn.

import { fail, firstSeat, requireHost, requirePhase, requirePlayer, requireTwo, shuffle, type Ctx } from '@gfc/kit/server';
import { DECKS, TIMING, type DeckId, type Room, type SeatStats, type Settings, type Tile } from '../shared';

export const DEFAULT_SETTINGS: Settings = { mode: 'versus', pairs: 12, tries: 3, deck: 'animals' };

const freshStats = (): SeatStats => ({ pairs: 0, misses: 0, lucky: 0, slips: 0, bestStreak: 0 });

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { ...DEFAULT_SETTINGS },
    tiles: [],
    up: [],
    turn: 0,
    triesLeft: DEFAULT_SETTINGS.tries,
    reveal: null,
    streak: 0,
    stats: [freshStats(), freshStats()],
    eventId: 0,
    event: null,
    startSeat: 0,
    outcome: null,
    record: { wins: {}, ties: 0, best: {} },
    readyForNext: [],
  };
}

export function resetToLobby(room: Room): void {
  room.phase = 'LOBBY';
  room.up = [];
  room.reveal = null;
  room.readyForNext = [];
}

export function updateSettings(room: Room, playerId: string, patch: Partial<Settings>): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  room.settings = { ...room.settings, ...patch };
}

/** All the faces a deck can deal (Mixed: every deck, without repeats). */
export function facesOf(deck: DeckId): string[] {
  if (deck !== 'mixed') return DECKS[deck].faces;
  return [...new Set(Object.values(DECKS).flatMap((d) => d.faces))];
}

/** `pairs` faces from the deck, each twice, shuffled. */
export function dealTiles(deck: DeckId, pairs: number, rng: () => number): Tile[] {
  const faces = shuffle([...facesOf(deck)], rng).slice(0, pairs);
  return shuffle(
    faces.flatMap((face) => [face, face]),
    rng,
  ).map((face) => ({ face, by: null, seen: false }));
}

function deal(room: Room, ctx: Ctx, starter: 0 | 1) {
  room.phase = 'PLAY';
  room.tiles = dealTiles(room.settings.deck, room.settings.pairs, ctx.rng);
  room.up = [];
  room.turn = starter;
  room.startSeat = starter;
  room.triesLeft = room.settings.tries;
  room.reveal = null;
  room.streak = 0;
  room.stats = [freshStats(), freshStats()];
  room.event = null;
  room.outcome = null;
  room.readyForNext = [];
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  requireTwo(room);
  deal(room, ctx, firstSeat(room, ctx.rng));
}

/** Both pressed "Play again": a new board. The loser starts in Versus; otherwise the seats take turns starting. */
export function playAgain(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'OVER');
  requirePlayer(room, playerId);
  if (!room.readyForNext.includes(playerId)) room.readyForNext.push(playerId);
  if (room.readyForNext.length < 2) return;
  requireTwo(room);
  const w = room.outcome?.winner;
  deal(room, ctx, w === 0 || w === 1 ? ((1 - w) as 0 | 1) : ((1 - room.startSeat) as 0 | 1));
}

export function toLobby(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  resetToLobby(room);
}

const seatOf = (room: Room, playerId: string) => room.players.findIndex((p) => p.id === playerId) as 0 | 1;

const emit = (room: Room, event: NonNullable<Room['event']>) => {
  room.event = event;
  room.eventId += 1;
};

/** The missed pair turns back; if that was the last try, the turn passes. */
function endReveal(room: Room) {
  room.up = [];
  room.reveal = null;
  if (room.triesLeft > 0) return;
  room.turn = (1 - room.turn) as 0 | 1;
  room.triesLeft = room.settings.tries;
  room.streak = 0;
  emit(room, { kind: 'pass', to: room.turn });
}

export function flip(room: Room, playerId: string, index: number, ctx: Ctx): 'up' | 'match' | 'miss' {
  requirePhase(room, 'PLAY');
  requirePlayer(room, playerId);
  const seat = seatOf(room, playerId);
  // Check everything before touching the room: a refused flip must change nothing.
  const nextTurn = room.reveal && room.triesLeft === 0 ? ((1 - room.turn) as 0 | 1) : room.turn;
  if (seat !== nextTurn) fail('NOT_YOUR_TURN', "It's your partner's turn");
  // Everyone gets a fair look at a miss before it can be cleared.
  if (room.reveal && ctx.now < room.reveal.shownAt + TIMING.minShowMs) fail('WAIT', 'Take a good look first 👀');
  const tile = room.tiles[index] ?? fail('NO_TILE', 'No such tile');
  if (tile.by !== null) fail('GONE', 'That pair is already matched');
  if (room.reveal) endReveal(room);
  if (room.up.includes(index)) fail('UP', 'That one is already face up');

  if (room.up.length === 0) {
    room.up = [index];
    tile.seen = true;
    return 'up';
  }

  const firstIndex = room.up[0]!;
  const first = room.tiles[firstIndex]!;
  const stats = room.stats[seat];
  room.up.push(index);

  if (first.face === tile.face) {
    const lucky = !tile.seen;
    first.by = tile.by = seat;
    tile.seen = true;
    room.up = [];
    room.streak += 1;
    stats.pairs += 1;
    stats.bestStreak = Math.max(stats.bestStreak, room.streak);
    if (lucky) stats.lucky += 1;
    emit(room, { kind: 'match', by: seat, tiles: [firstIndex, index], streak: room.streak, lucky });
    if (room.tiles.every((t) => t.by !== null)) finish(room);
    return 'match';
  }

  // A slip: the first tile's partner had been seen, so this pair was there to take.
  const slip = room.tiles.some((t, i) => i !== firstIndex && t.face === first.face && t.seen);
  tile.seen = true;
  room.triesLeft -= 1;
  room.streak = 0;
  stats.misses += 1;
  if (slip) stats.slips += 1;
  room.reveal = { shownAt: ctx.now, hideAt: ctx.now + TIMING.revealMs };
  emit(room, { kind: 'miss', by: seat, tiles: [firstIndex, index], triesLeft: room.triesLeft, slip });
  return 'miss';
}

function finish(room: Room) {
  room.phase = 'OVER';
  room.readyForNext = [];
  const [a, b] = room.stats;
  const misses = a.misses + b.misses;
  if (room.settings.mode === 'together') {
    const best = room.record.best[room.settings.pairs];
    const newBest = best === undefined || misses < best;
    if (newBest) room.record.best[room.settings.pairs] = misses;
    room.outcome = { winner: null, misses, newBest };
    return;
  }
  const winner = a.pairs === b.pairs ? null : a.pairs > b.pairs ? 0 : 1;
  if (winner === null) room.record.ties += 1;
  else {
    const id = room.players[winner]!.id;
    room.record.wins[id] = (room.record.wins[id] ?? 0) + 1;
  }
  room.outcome = { winner, misses, newBest: false };
}

export const wakeAt = (room: Room): number | null => room.reveal?.hideAt ?? null;

export function tick(room: Room, ctx: Ctx): boolean {
  if (room.reveal && ctx.now >= room.reveal.hideAt) {
    endReveal(room);
    return true;
  }
  return false;
}
