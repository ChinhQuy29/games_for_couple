import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { CritterSchema, HZ, InputSchema, PlantSchema, SettingsSchema, type PublicState, type Room } from '../shared';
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
    critters: Object.fromEntries(room.players.map((p, i) => [p.id, game.critterOf(room, i)])),
    mySeat: Math.max(0, room.players.findIndex((p) => p.id === viewerId)) as 0 | 1,
    garden: room.garden,
    results: room.results,
    wins: room.wins,
    showingResult: room.resultUntil !== null,
    frame: room.phase === 'PLAY' ? game.frame(room) : null,
  };
}

export function registerPetal(io: Server) {
  return registerGame<Room>(io, {
    ns: '/petal',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    loop: { hz: HZ, active: (room) => room.phase === 'PLAY', step: game.step, frame: (room) => game.frame(room) },
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'critter': action(CritterSchema, (room: Room, me, p) => game.pickCritter(room, me, p.critter)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'input': action(InputSchema, (room: Room, me, p) => game.setInput(room, me, p.dir, p.seq), { quiet: true }),
      'plant': action(PlantSchema, (room: Room, me, p) => game.plant(room, me, p.x, p.y), { quiet: true }),
      'game:again': action(EmptySchema, (room: Room, me, _p, ctx) => game.playAgain(room, me, ctx)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
