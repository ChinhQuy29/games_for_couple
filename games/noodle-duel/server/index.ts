import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { HZ, SettingsSchema, TurnSchema, sizeOf, type PublicState, type Room } from '../shared';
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
    table: room.table,
    ticks: room.ticks,
    sizes: [sizeOf(room.noodles[0]), sizeOf(room.noodles[1])],
    bitten: room.bitten,
    longest: room.longest,
    frame: room.phase === 'LOBBY' ? null : game.frame(room),
    wins: room.wins,
    readyForNext: room.readyForNext,
  };
}

export function registerNoodle(io: Server) {
  return registerGame<Room>(io, {
    ns: '/noodle',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    loop: { hz: HZ, active: (room) => room.phase === 'PLAY', step: game.step, frame: (room) => game.frame(room) },
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'turn': action(TurnSchema, (room: Room, me, p) => game.turn(room, me, p.dir), { quiet: true }),
      'round:ready': action(EmptySchema, (room: Room, me, _p, ctx) => game.playAgain(room, me, ctx)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
