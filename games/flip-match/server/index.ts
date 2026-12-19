import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { FlipSchema, SettingsSchema, type PublicState, type Room } from '../shared';
import * as game from './game';

/** A face leaves the server only once it's flipped (or the game is over). */
export function toPublicState(room: Room, viewerId: string, now: number): PublicState {
  const seat = Math.max(0, room.players.findIndex((p) => p.id === viewerId)) as 0 | 1;
  const over = room.phase === 'OVER';
  return {
    code: room.code,
    you: viewerId,
    serverNow: now,
    players: publicPlayers(room),
    phase: room.phase,
    deadline: null,
    settings: room.settings,
    mySeat: seat,
    tiles: room.tiles.map((t, i) => {
      const up = room.up.includes(i);
      return { face: up || t.by !== null || over ? t.face : null, by: t.by, up };
    }),
    turn: room.turn,
    triesLeft: room.triesLeft,
    reveal: room.reveal,
    streak: room.streak,
    stats: room.stats,
    eventId: room.eventId,
    event: room.event,
    outcome: room.outcome,
    record: room.record,
    readyForNext: room.readyForNext,
  };
}

export function registerFlip(io: Server) {
  return registerGame<Room>(io, {
    ns: '/flip',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    wakeAt: game.wakeAt,
    tick: game.tick,
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'flip': action(FlipSchema, (room: Room, me, p, ctx) => ({ result: game.flip(room, me, p.tile, ctx) })),
      'round:ready': action(EmptySchema, (room: Room, me, _p, ctx) => game.playAgain(room, me, ctx)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
