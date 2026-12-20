import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { LinkSchema, SettingsSchema, type PublicState, type Room } from '../shared';
import * as game from './game';

export function toPublicState(room: Room, viewerId: string, now: number): PublicState {
  const seat = Math.max(0, room.players.findIndex((p) => p.id === viewerId)) as 0 | 1;
  return {
    code: room.code,
    you: viewerId,
    serverNow: now,
    players: publicPlayers(room),
    phase: room.phase,
    deadline: null,
    settings: room.settings,
    mySeat: seat,
    w: room.w,
    h: room.h,
    cells: room.cells,
    startsAt: room.startsAt,
    scores: room.scores,
    pairs: room.pairs,
    best: room.best,
    combos: [room.combo[0].n, room.combo[1].n],
    myLockUntil: room.lockedUntil[seat],
    myHints: room.hints[seat],
    links: room.links,
    shuffles: room.shuffles,
    wins: room.wins,
    readyForNext: room.readyForNext,
  };
}

export function registerLinks(io: Server) {
  return registerGame<Room>(io, {
    ns: '/links',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'link': action(LinkSchema, (room: Room, me, p, ctx) => ({ result: game.link(room, me, p.a, p.b, ctx) })),
      'hint': action(EmptySchema, (room: Room, me, _p, ctx) => ({ pair: game.hint(room, me, ctx) })),
      'round:ready': action(EmptySchema, (room: Room, me, _p, ctx) => game.playAgain(room, me, ctx)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
