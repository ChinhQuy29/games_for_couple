import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { PuttSchema, SettingsSchema, type PublicState, type Room } from '../shared';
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
    course: room.course,
    at: room.at,
    balls: room.balls,
    cards: room.cards,
    nextAt: room.nextAt,
    wins: room.wins,
    readyForNext: room.readyForNext,
  };
}

export function registerPutt(io: Server) {
  return registerGame<Room>(io, {
    ns: '/putt',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    wakeAt: game.wakeAt,
    tick: game.tick,
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'putt': action(PuttSchema, (room: Room, me, p, ctx) => game.putt(room, me, p.angle, p.power, ctx)),
      'round:ready': action(EmptySchema, (room: Room, me, _p, ctx) => game.playAgain(room, me, ctx)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
