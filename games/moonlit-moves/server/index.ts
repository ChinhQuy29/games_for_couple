import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { EchoSchema, LeadSchema, NoteSchema, OutfitSchema, SettingsSchema, type PublicState, type Room } from '../shared';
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
    outfits: Object.fromEntries(room.players.map((p, i) => [p.id, game.outfitOf(room, i)])),
    mySeat: Math.max(0, room.players.findIndex((p) => p.id === viewerId)) as 0 | 1,
    song: room.song,
    level: room.level,
    seed: room.seed,
    startsAt: room.startsAt,
    firstLead: room.firstLead,
    stats: room.stats,
    moves: room.moves,
    leads: room.leads,
    sync: room.sync,
    wins: room.wins,
  };
}

export function registerMoonlit(io: Server) {
  return registerGame<Room>(io, {
    ns: '/moonlit',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    wakeAt: game.wakeAt,
    tick: game.tick,
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'outfit': action(OutfitSchema, (room: Room, me, p) => game.dressUp(room, me, p)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'note': action(NoteSchema, (room: Room, me, p, ctx) => game.hitNote(room, me, p.i, p.off, ctx)),
      'lead': action(LeadSchema, (room: Room, me, p, ctx) => game.lead(room, me, p.e, p.slot, p.dir, p.off, ctx)),
      'echo': action(EchoSchema, (room: Room, me, p, ctx) => game.follow(room, me, p.e, p.slot, p.off, ctx)),
      'game:again': action(EmptySchema, (room: Room, me, _p, ctx) => game.playAgain(room, me, ctx)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
