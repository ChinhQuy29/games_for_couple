import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { MoveSchema, SettingsSchema, type PublicState, type Room } from '../shared';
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
    board: room.board,
    turn: room.turn,
    scores: room.scores,
    quans: room.quans,
    last: room.last,
    refilled: room.refilled,
    outcome: room.outcome,
    wins: room.wins,
    readyForNext: room.readyForNext,
  };
}

export function registerQuan(io: Server) {
  return registerGame<Room>(io, {
    ns: '/quan',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'move': action(MoveSchema, (room: Room, me, p) => game.move(room, me, p.i, p.dir)),
      'round:ready': action(EmptySchema, (room: Room, me) => game.playAgain(room, me)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
