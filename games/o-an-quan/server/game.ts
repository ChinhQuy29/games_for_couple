// Ô Ăn Quan — the traditional rules. The sowing itself is in shared/index.ts.

import { fail, firstSeat, requireHost, requirePhase, requirePlayer, requireTwo, type Ctx } from '@gfc/kit/server';
import { FULL, QUAN_WORTH, freshBoard, isEmpty, sideOf, sow, type Room, type Settings } from '../shared';

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { young: true },
    board: freshBoard(),
    turn: 0,
    starter: 0,
    scores: [0, 0],
    quans: [0, 0],
    last: null,
    refilled: null,
    outcome: null,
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
  room.phase = 'PLAY';
  room.board = freshBoard();
  room.turn = room.starter = starter;
  room.scores = [0, 0];
  room.quans = [0, 0];
  room.last = null;
  room.refilled = null;
  room.outcome = null;
  room.readyForNext = [];
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  requireTwo(room);
  deal(room, firstSeat(room, ctx.rng));
}

const mine = (room: Room, seat: 0 | 1) => room.board.filter((_, i) => sideOf(i) === seat);

export function move(room: Room, playerId: string, i: number, dir: 1 | -1): void {
  requirePhase(room, 'PLAY');
  requirePlayer(room, playerId);
  const seat = room.players.findIndex((p) => p.id === playerId) as 0 | 1;
  if (seat !== room.turn) fail('NOT_YOUR_TURN', "It's your partner's turn");
  if (sideOf(i) !== seat) fail('NOT_YOURS', 'Pick a square on your own side');
  if (!room.board[i]!.dan) fail('EMPTY', 'That square is empty');

  const before = room.board;
  const r = sow(before, i, dir, room.settings.young);
  room.last = { n: (room.last?.n ?? 0) + 1, by: seat, before, scores: [...room.scores], steps: r.steps };
  room.board = r.board;
  room.scores[seat] += r.dan + r.quans * QUAN_WORTH;
  room.quans[seat] += r.quans;
  room.refilled = null;

  // "Hết quan, tàn dân, thu quân, bán ruộng": both mandarin squares bare ends the game.
  if (isEmpty(room.board[5]!) && isEmpty(room.board[11]!)) return finish(room);
  room.turn = (1 - seat) as 0 | 1;
  if (mine(room, room.turn).every(isEmpty)) {
    // Nothing to play with: put one of your own stones back in each square. Someone with
    // fewer than five is borrowing, so their score may drop below zero until they pay it back.
    for (const s of mine(room, room.turn)) s.dan = 1;
    room.scores[room.turn] -= FULL;
    room.refilled = { seat: room.turn };
  }
}

function finish(room: Room) {
  // What's left on each side goes home with its owner.
  const swept = ([0, 1] as const).map((seat) => mine(room, seat).reduce((n, s) => n + s.dan, 0)) as [number, number];
  room.scores = [room.scores[0] + swept[0], room.scores[1] + swept[1]];
  for (const s of room.board) s.dan = 0;
  const [a, b] = room.scores;
  const winner = a === b ? null : a > b ? 0 : 1;
  const id = winner === null ? undefined : room.players[winner]?.id;
  if (id) room.wins[id] = (room.wins[id] ?? 0) + 1;
  room.outcome = { winner, swept };
  room.phase = 'OVER';
}

/** Both want another: the loser starts (after a tie, whoever didn't start last time). */
export function playAgain(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requirePlayer(room, playerId);
  if (!room.readyForNext.includes(playerId)) room.readyForNext.push(playerId);
  if (room.readyForNext.length < 2) return;
  requireTwo(room);
  deal(room, (1 - (room.outcome?.winner ?? room.starter)) as 0 | 1);
}

export function toLobby(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  resetToLobby(room);
}
