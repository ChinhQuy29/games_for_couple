// Cờ Caro — the rules: five in a row on squared paper, with the Vietnamese twist that a row
// blocked at both ends doesn't count.

import { fail, firstSeat, requireHost, requirePhase, requirePlayer, requireTwo, type Ctx } from '@gfc/kit/server';
import { winningLine, type Room, type Settings } from '../shared';

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { size: 15, blocked: true },
    size: 15,
    cells: [],
    moves: [],
    turn: 0,
    x: 0,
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

function deal(room: Room, x: 0 | 1) {
  room.phase = 'PLAY';
  room.size = room.settings.size;
  room.cells = Array.from({ length: room.size ** 2 }, () => null);
  room.moves = [];
  room.turn = room.x = x;
  room.outcome = null;
  room.readyForNext = [];
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  requireTwo(room);
  deal(room, firstSeat(room, ctx.rng));
}

/** `cells` holds 0 for X and 1 for O, whoever is which. */
export function mark(room: Room, playerId: string, cell: number): void {
  requirePhase(room, 'PLAY');
  requirePlayer(room, playerId);
  const seat = room.players.findIndex((p) => p.id === playerId) as 0 | 1;
  if (seat !== room.turn) fail('NOT_YOUR_TURN', "It's your partner's turn");
  if (cell >= room.cells.length) fail('NO_CELL', "That's off the paper");
  if (room.cells[cell] !== null) fail('TAKEN', 'That square is taken');
  room.cells[cell] = seat === room.x ? 0 : 1;
  room.moves.push(cell);
  const line = winningLine(room.cells, room.size, cell, room.settings.blocked);
  if (line) {
    room.outcome = { winner: seat, line };
    room.wins[playerId] = (room.wins[playerId] ?? 0) + 1;
    room.phase = 'OVER';
  } else if (room.moves.length === room.cells.length) {
    room.outcome = { winner: null, line: [] };
    room.phase = 'OVER';
  } else room.turn = (1 - seat) as 0 | 1;
}

/** Both want another: the loser starts (after a draw, whoever didn't start last time). */
export function playAgain(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requirePlayer(room, playerId);
  if (!room.readyForNext.includes(playerId)) room.readyForNext.push(playerId);
  if (room.readyForNext.length < 2) return;
  requireTwo(room);
  deal(room, (1 - (room.outcome?.winner ?? room.x)) as 0 | 1);
}

export function toLobby(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  resetToLobby(room);
}
