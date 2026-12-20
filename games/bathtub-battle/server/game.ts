// Bathtub Battle — the pencil-and-paper Sea Battle rules, with bath toys.

import { fail, firstSeat, requireHost, requirePhase, requirePlayer, requireTwo, type Ctx } from '@gfc/kit/server';
import { cellsOf, randomFleet, validFleet, type Room, type Settings, type Ship, type Shot } from '../shared';

const dry = (n: number): Shot[] => Array.from({ length: n * n }, () => 0);

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { size: 10, again: true },
    size: 10,
    fleets: [[], []],
    shots: [[], []],
    placed: [false, false],
    turn: 0,
    first: 'random',
    last: null,
    winner: null,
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

function setUp(room: Room, turn: 0 | 1, ctx: Ctx) {
  requireTwo(room);
  room.phase = 'PLACE';
  room.size = room.settings.size;
  room.fleets = [randomFleet(room.size, ctx.rng), randomFleet(room.size, ctx.rng)];
  room.shots = [dry(room.size), dry(room.size)];
  room.placed = [false, false];
  room.turn = turn;
  room.last = null;
  room.winner = null;
  room.readyForNext = [];
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  setUp(room, firstSeat(room, ctx.rng), ctx);
}

const seatOf = (room: Room, playerId: string) => room.players.findIndex((p) => p.id === playerId) as 0 | 1;

export function place(room: Room, playerId: string, fleet: Ship[]): void {
  requirePhase(room, 'PLACE');
  requirePlayer(room, playerId);
  const seat = seatOf(room, playerId);
  if (room.placed[seat]) fail('PLACED', 'Your toys are already in the water');
  if (!validFleet(fleet, room.size)) fail('BAD_FLEET', "Those don't fit like that");
  room.fleets[seat] = fleet;
  room.placed[seat] = true;
  if (room.placed[0] && room.placed[1]) room.phase = 'PLAY';
}

export const isSunk = (room: Room, seat: 0 | 1, s: Ship) => cellsOf(s, room.size).every((c) => room.shots[seat][c] === 2);

export function fire(room: Room, playerId: string, cell: number): 'miss' | 'hit' | 'sunk' {
  requirePhase(room, 'PLAY');
  requirePlayer(room, playerId);
  const seat = seatOf(room, playerId);
  const them = (1 - seat) as 0 | 1;
  if (seat !== room.turn) fail('NOT_YOUR_TURN', "It's your partner's turn");
  if (cell >= room.size ** 2) fail('NO_CELL', "That's outside the tub");
  if (room.shots[them][cell]) fail('ALREADY', 'You already splashed there');
  const ship = room.fleets[them].find((s) => cellsOf(s, room.size).includes(cell));
  room.shots[them][cell] = ship ? 2 : 1;
  const sunk = !!ship && isSunk(room, them, ship);
  room.last = { n: (room.last?.n ?? 0) + 1, by: seat, cell, hit: !!ship, sunk };
  if (room.fleets[them].every((s) => isSunk(room, them, s))) {
    room.winner = seat;
    room.wins[playerId] = (room.wins[playerId] ?? 0) + 1;
    room.phase = 'OVER';
  } else if (!ship || !room.settings.again) room.turn = them;
  return sunk ? 'sunk' : ship ? 'hit' : 'miss';
}

/** Both want another: the loser shoots first. */
export function playAgain(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'OVER');
  requirePlayer(room, playerId);
  if (!room.readyForNext.includes(playerId)) room.readyForNext.push(playerId);
  if (room.readyForNext.length === 2) setUp(room, (1 - (room.winner ?? 0)) as 0 | 1, ctx);
}

export function toLobby(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  resetToLobby(room);
}
