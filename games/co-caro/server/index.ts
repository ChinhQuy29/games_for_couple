import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { MarkSchema, SettingsSchema, type PublicState, type Room } from '../shared';
import * as game from './game';

export function toPublicState(room: Room, viewerId: string, now: number): PublicState {
  return {
    code: room.code,
    you: viewerId,
    serverNow: now,
    players: publicPlayers(room),
    phase: room.phase,
    deadline: null,
    settings: room.settings,
    mySeat: Math.max(0, room.players.findIndex((p) => p.id === viewerId)) as 0 | 1,
    size: room.size,
    cells: room.cells,
    moves: room.moves,
    turn: room.turn,
    x: room.x,
    outcome: room.outcome,
    wins: room.wins,
    readyForNext: room.readyForNext,
  };
}

export function registerCaro(io: Server) {
  return registerGame<Room>(io, {
    ns: '/caro',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'mark': action(MarkSchema, (room: Room, me, p) => game.mark(room, me, p.cell)),
      'round:ready': action(EmptySchema, (room: Room, me) => game.playAgain(room, me)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
