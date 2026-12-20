// Dots & Boxes — the schoolyard rules: draw a line; close a box and it's yours, and you go again.

import { fail, firstSeat, requireHost, requirePhase, requirePlayer, requireTwo, type Ctx } from '@gfc/kit/server';
import { around, boxesBy, lineCount, winnerOf, type Room, type Settings } from '../shared';

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { size: 5 },
    n: 5,
    lines: [],
    boxes: [],
    turn: 0,
    starter: 0,
    last: null,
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

function deal(room: Room, starter: 0 | 1) {
  requireTwo(room);
  room.phase = 'PLAY';
  room.n = room.settings.size;
  room.lines = Array.from({ length: lineCount(room.n) }, () => null);
  room.boxes = Array.from({ length: room.n ** 2 }, () => null);
  room.turn = room.starter = starter;
  room.last = null;
  room.readyForNext = [];
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  deal(room, firstSeat(room, ctx.rng));
}

/** Draws a line. Returns how many boxes it closed. */
export function draw(room: Room, playerId: string, line: number): number {
  requirePhase(room, 'PLAY');
  requirePlayer(room, playerId);
  const seat = room.players.findIndex((p) => p.id === playerId) as 0 | 1;
  if (seat !== room.turn) fail('NOT_YOUR_TURN', "It's your partner's turn");
  if (line >= room.lines.length) fail('NO_LINE', "There's no line there");
  if (room.lines[line] !== null) fail('DRAWN', 'That line is already drawn');
  room.lines[line] = seat;
  room.last = line;
  const closed = boxesBy(room.n, line).filter((b) => around(room.n, b).every((l) => room.lines[l] !== null));
  for (const b of closed) room.boxes[b] = seat;
  if (room.lines.every((l) => l !== null)) {
    const w = winnerOf(room.boxes);
    const id = w === null ? undefined : room.players[w]?.id;
    if (id) room.wins[id] = (room.wins[id] ?? 0) + 1;
    room.phase = 'OVER';
  } else if (!closed.length) room.turn = (1 - seat) as 0 | 1;
  return closed.length;
}

/** Both want another: the loser starts (after a tie, whoever didn't start last time). */
export function playAgain(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requirePlayer(room, playerId);
  if (!room.readyForNext.includes(playerId)) room.readyForNext.push(playerId);
  if (room.readyForNext.length === 2) deal(room, (1 - (winnerOf(room.boxes) ?? room.starter)) as 0 | 1);
}

export function toLobby(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  resetToLobby(room);
}
