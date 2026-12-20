import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { DrawSchema, SettingsSchema, type PublicState, type Room } from '../shared';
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
    n: room.n,
    lines: room.lines,
    boxes: room.boxes,
    turn: room.turn,
    last: room.last,
    wins: room.wins,
    readyForNext: room.readyForNext,
  };
}

export function registerDots(io: Server) {
  return registerGame<Room>(io, {
    ns: '/dots',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'draw': action(DrawSchema, (room: Room, me, p) => ({ closed: game.draw(room, me, p.line) })),
      'round:ready': action(EmptySchema, (room: Room, me) => game.playAgain(room, me)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
