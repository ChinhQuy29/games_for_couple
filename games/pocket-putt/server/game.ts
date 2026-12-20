// Pocket Putt — the rules. Both play the same hole at the same time, each with their own ball.
// The rolling itself is in shared/index.ts.

import { fail, requireHost, requirePhase, requirePlayer, requireTwo, shuffle, type Ctx } from '@gfc/kit/server';
import { HOLES, RULES, mercyOf, roll, rollMs, totalOf, type Ball, type Room, type Settings } from '../shared';

const teed = (hole: number, n = 0): Ball => ({ x: HOLES[hole]!.tee[0], y: HOLES[hole]!.tee[1], strokes: 0, done: false, sunk: false, readyAt: 0, shot: n ? { n, roll: { pts: [], end: 'stop', jumps: [] } } : null });

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { holes: 6 },
    course: [0],
    at: 0,
    balls: [teed(0), teed(0)],
    cards: [[], []],
    nextAt: null,
    wins: {},
    readyForNext: [],
  };
}

export function resetToLobby(room: Room): void {
  room.phase = 'LOBBY';
  room.nextAt = null;
  room.readyForNext = [];
}

export function updateSettings(room: Room, playerId: string, patch: Partial<Settings>): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  room.settings = { ...room.settings, ...patch };
}

/** A random pick of holes, kept in order so they get harder. */
export const courseOf = (n: number, rng: () => number) =>
  shuffle(
    HOLES.map((_, i) => i),
    rng,
  )
    .slice(0, n)
    .sort((a, b) => a - b);

function deal(room: Room, ctx: Ctx) {
  requireTwo(room);
  room.phase = 'PLAY';
  room.course = courseOf(room.settings.holes, ctx.rng);
  room.at = 0;
  room.balls = [teed(room.course[0]!), teed(room.course[0]!)];
  room.cards = [[], []];
  room.nextAt = null;
  room.readyForNext = [];
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  deal(room, ctx);
}

export function putt(room: Room, playerId: string, angle: number, power: number, ctx: Ctx): void {
  requirePhase(room, 'PLAY');
  requirePlayer(room, playerId);
  const ball = room.balls[room.players.findIndex((p) => p.id === playerId) as 0 | 1];
  if (ball.done) fail('DONE', "You've finished this hole");
  if (ctx.now < ball.readyAt - 200) fail('ROLLING', 'Wait for the ball to stop');
  const hole = room.course[room.at]!;
  const r = roll(HOLES[hole]!, [ball.x, ball.y], angle, power);
  ball.shot = { n: (ball.shot?.n ?? 0) + 1, roll: r };
  ball.readyAt = ctx.now + rollMs(r) + (r.end === 'water' ? 700 : 0);
  ball.strokes += r.end === 'water' ? 2 : 1;
  // Out of the pond, back to where it was hit from.
  if (r.end !== 'water') [ball.x, ball.y] = r.pts.slice(-2) as [number, number];
  ball.sunk = r.end === 'cup';
  if (!ball.sunk && ball.strokes >= mercyOf(hole)) ball.strokes = mercyOf(hole);
  ball.done = ball.sunk || ball.strokes >= mercyOf(hole);
  if (room.balls.every((b) => b.done)) room.nextAt = Math.max(...room.balls.map((b) => b.readyAt)) + RULES.restMs;
}

export const wakeAt = (room: Room): number | null => (room.phase === 'PLAY' ? room.nextAt : null);

export function tick(room: Room, ctx: Ctx): boolean {
  if (room.phase !== 'PLAY' || room.nextAt === null || ctx.now < room.nextAt) return false;
  room.balls.forEach((b, i) => room.cards[i as 0 | 1].push(b.strokes));
  room.nextAt = null;
  if (room.at + 1 < room.course.length) {
    room.at += 1;
    const hole = room.course[room.at]!;
    // Keep counting shots, so the screens can tell a new one from an old one.
    room.balls = room.balls.map((b) => teed(hole, b.shot?.n)) as [Ball, Ball];
    return true;
  }
  const w = winnerOf(room.cards);
  const id = w === null ? undefined : room.players[w]?.id;
  if (id) room.wins[id] = (room.wins[id] ?? 0) + 1;
  room.phase = 'OVER';
  return true;
}

/** Fewest strokes wins. */
export const winnerOf = (cards: [number[], number[]]): 0 | 1 | null => {
  const [a, b] = cards.map(totalOf) as [number, number];
  return a === b ? null : a < b ? 0 : 1;
};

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
