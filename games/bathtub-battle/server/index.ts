import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { FireSchema, PlaceSchema, SettingsSchema, type PublicState, type Room } from '../shared';
import * as game from './game';

/** Their toys stay secret until they're sunk (or it's over). */
export function toPublicState(room: Room, viewerId: string, now: number): PublicState {
  const me = Math.max(0, room.players.findIndex((p) => p.id === viewerId)) as 0 | 1;
  const them = (1 - me) as 0 | 1;
  const sunk = (seat: 0 | 1) => room.fleets[seat].filter((s) => game.isSunk(room, seat, s));
  return {
    code: room.code,
    you: viewerId,
    serverNow: now,
    players: publicPlayers(room),
    phase: room.phase,
    deadline: null,
    settings: room.settings,
    mySeat: me,
    size: room.size,
    myFleet: room.fleets[me],
    onMe: room.shots[me],
    onThem: room.shots[them],
    theirFleet: room.phase === 'OVER' ? room.fleets[them] : sunk(them),
    theirSunk: sunk(them).length,
    mySunk: sunk(me).length,
    placed: room.placed,
    turn: room.turn,
    last: room.last,
    winner: room.winner,
    wins: room.wins,
    readyForNext: room.readyForNext,
  };
}

export function registerTub(io: Server) {
  return registerGame<Room>(io, {
    ns: '/tub',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'place': action(PlaceSchema, (room: Room, me, p) => game.place(room, me, p.fleet)),
      'fire': action(FireSchema, (room: Room, me, p) => ({ result: game.fire(room, me, p.cell) })),
      'round:ready': action(EmptySchema, (room: Room, me, _p, ctx) => game.playAgain(room, me, ctx)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
