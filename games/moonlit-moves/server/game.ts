// Moonlit Moves — the rules. Timing is measured on each player's own device (the music plays
// there), so lag can't spoil a step. The server turns "this many ms off" into grades and points.

import { fail, firstSeat, pick, requireHost, requirePhase, requirePlayer, requireTwo, type Ctx } from '@gfc/kit/server';
import {
  DANCER_IDS,
  MAX_LEAD,
  POINTS,
  READY_MS,
  SCORING,
  SONGS,
  beatOf,
  buildChart,
  gradeOf,
  leaderOf,
  lengthOf,
  songOf,
  type Chart,
  type Dir,
  type Grade,
  type Move,
  type Outfit,
  type Room,
  type Settings,
  type Stats,
} from '../shared';

const freshStats = (): Stats => ({ score: 0, streak: 0, best: 0, perfect: 0, great: 0, good: 0, miss: 0, combos: 0, stumped: 0 });

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { song: 'lanterns', level: 'easy' },
    outfits: {},
    song: 'lanterns',
    level: 'easy',
    seed: 0,
    startsAt: 0,
    endsAt: 0,
    firstLead: 0,
    stats: [freshStats(), freshStats()],
    moves: [null, null],
    judged: [{}, {}],
    leads: {},
    echoed: {},
    sync: 0,
    wins: {},
  };
}

/** The seat's outfit, or a different default for each seat. */
export const outfitOf = (room: Room, seat: number): Outfit => room.outfits[room.players[seat]?.id ?? ''] ?? { dancer: DANCER_IDS[seat]!, look: 'none' };

export function resetToLobby(room: Room): void {
  room.phase = 'LOBBY';
}

export function updateSettings(room: Room, playerId: string, patch: Partial<Settings>): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  room.settings = { ...room.settings, ...patch };
}

const seatOf = (room: Room, playerId: string) => room.players.findIndex((p) => p.id === playerId) as 0 | 1;

export function dressUp(room: Room, playerId: string, patch: Partial<Outfit>): void {
  requirePhase(room, 'LOBBY');
  requirePlayer(room, playerId);
  room.outfits[playerId] = { ...outfitOf(room, seatOf(room, playerId)), ...patch };
}

// The chart follows from the song, level and seed, so it's only kept as a cache.
const charts = new WeakMap<Room, { key: string; chart: Chart }>();
export function chartOf(room: Room): Chart {
  const key = `${room.song}/${room.level}/${room.seed}`;
  const known = charts.get(room);
  if (known?.key === key) return known.chart;
  const chart = buildChart(songOf(room.song), room.level, room.seed);
  charts.set(room, { key, chart });
  return chart;
}

function start(room: Room, ctx: Ctx, firstLead: 0 | 1) {
  requireTwo(room);
  const last = room.song;
  room.song = room.settings.song === 'random' ? pick(SONGS.filter((s) => s.id !== last), ctx.rng).id : room.settings.song;
  room.level = room.settings.level;
  room.seed = Math.floor(ctx.rng() * 2 ** 31);
  room.phase = 'PLAY';
  room.startsAt = ctx.now + READY_MS;
  room.endsAt = room.startsAt + lengthOf(songOf(room.song)) * 1000 + 1500;
  room.firstLead = firstLead;
  room.stats = [freshStats(), freshStats()];
  room.moves = [null, null];
  room.judged = [{}, {}];
  room.leads = {};
  room.echoed = {};
  room.sync = 0;
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  start(room, ctx, firstSeat(room, ctx.rng));
}

export function playAgain(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  start(room, ctx, (1 - room.firstLead) as 0 | 1);
}

export function toLobby(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  resetToLobby(room);
}

function score(room: Room, seat: 0 | 1, grade: Grade, worth: number, move: Pick<Move, 'kind' | 'dir'>) {
  const s = room.stats[seat];
  s[grade] += 1;
  if (grade === 'miss') s.streak = 0;
  else {
    s.score += Math.round(POINTS[grade] * worth * (1 + Math.min(s.streak, SCORING.fullStreak) / SCORING.fullStreak));
    s.streak += 1;
    s.best = Math.max(s.best, s.streak);
  }
  room.moves[seat] = { n: (room.moves[seat]?.n ?? 0) + 1, kind: grade === 'miss' ? 'miss' : move.kind, dir: move.dir, grade };
}

/** Nobody can have hit something that's still well in the future. */
function notYet(room: Room, beat: number, ctx: Ctx) {
  if (ctx.now < room.startsAt + beat * beatOf(songOf(room.song)) * 1000 - 1500) fail('TOO_EARLY', 'Not yet!');
}

/** A step or a combo's finish, judged once. */
export function hitNote(room: Room, playerId: string, i: number, off: number | null, ctx: Ctx): void {
  if (room.phase !== 'PLAY') return;
  requirePlayer(room, playerId);
  const seat = seatOf(room, playerId);
  const note = chartOf(room).notes[i];
  if (!note || room.judged[seat][i]) return;
  notYet(room, note.beat, ctx);
  const grade = gradeOf(off);
  room.judged[seat][i] = grade;
  if (note.chain && grade !== 'miss') room.stats[seat].combos += 1;
  score(room, seat, grade, note.chain ? note.chain.length * SCORING.perLink : 1, { kind: note.chain ? 'finish' : 'step', dir: note.dir ?? note.chain!.at(-1)! });
}

/** The leader makes up a step. */
export function lead(room: Room, playerId: string, e: number, slot: number, dir: Dir, off: number, ctx: Ctx): void {
  if (room.phase !== 'PLAY') return;
  requirePlayer(room, playerId);
  const seat = seatOf(room, playerId);
  const echo = chartOf(room).echoes[e];
  if (!echo || leaderOf(room.firstLead, echo.turn) !== seat) return;
  notYet(room, echo.beat + slot / 2, ctx);
  const steps = (room.leads[e] ??= []);
  if (steps.length >= MAX_LEAD[room.level] || steps.some((s) => s.slot === slot)) return;
  steps.push({ slot, dir });
  score(room, seat, gradeOf(off), SCORING.lead, { kind: 'step', dir });
}

/** The follower echoes one of the leader's steps. */
export function follow(room: Room, playerId: string, e: number, slot: number, off: number | null, ctx: Ctx): void {
  if (room.phase !== 'PLAY') return;
  requirePlayer(room, playerId);
  const seat = seatOf(room, playerId);
  const echo = chartOf(room).echoes[e];
  const step = room.leads[e]?.find((s) => s.slot === slot);
  const done = (room.echoed[e] ??= {});
  if (!echo || !step || leaderOf(room.firstLead, echo.turn) === seat || done[slot]) return;
  notYet(room, echo.beat + 4 + slot / 2, ctx);
  const grade = gradeOf(off);
  done[slot] = grade;
  score(room, seat, grade, 1, { kind: 'step', dir: step.dir });
  if (grade === 'miss') stump(room, (1 - seat) as 0 | 1);
}

function stump(room: Room, leader: 0 | 1) {
  room.stats[leader].stumped += 1;
  room.stats[leader].score += SCORING.stump;
}

/** The winner's seat, or null for a tie. */
export const winnerOf = (room: Pick<Room, 'stats'>): 0 | 1 | null => {
  const [a, b] = room.stats;
  return a.score === b.score ? null : a.score > b.score ? 0 : 1;
};

export function finish(room: Room): void {
  const { notes } = chartOf(room);
  // Whatever never arrived (a closed laptop, say) was missed.
  for (const seat of [0, 1] as const) {
    const lost = notes.filter((_, i) => !room.judged[seat][i]).length;
    room.stats[seat].miss += lost;
  }
  const both = notes.filter((_, i) => [0, 1].every((s) => (room.judged[s as 0 | 1][i] ?? 'miss') !== 'miss')).length;
  room.sync = notes.length ? both / notes.length : 0;
  const w = winnerOf(room);
  const id = w === null ? undefined : room.players[w]?.id;
  if (id) room.wins[id] = (room.wins[id] ?? 0) + 1;
  room.phase = 'OVER';
}

export const wakeAt = (room: Room): number | null => (room.phase === 'PLAY' ? room.endsAt : null);

export function tick(room: Room, ctx: Ctx): boolean {
  if (room.phase !== 'PLAY' || ctx.now < room.endsAt) return false;
  finish(room);
  return true;
}
