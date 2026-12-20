import type { Server } from 'socket.io';
import { action, publicPlayers, registerGame } from '@gfc/kit/server';
import { EmptySchema } from '@gfc/kit/shared';
import { PaddleSchema, SettingsSchema, ThrowSchema, VendorSchema, type PublicState, type Room } from '../shared';
import * as game from './game';

export function toPublicState(room: Room, viewerId: string, now: number): PublicState {
  const seat = Math.max(0, room.players.findIndex((p) => p.id === viewerId)) as 0 | 1;
  return {
    code: room.code,
    you: viewerId,
    serverNow: now,
    players: publicPlayers(room),
    phase: room.phase,
    deadline: room.phase === 'PLAY' ? room.deadline : null,
    settings: room.settings,
    vendors: Object.fromEntries(room.players.map((p, i) => [p.id, game.vendorOf(room, i)])),
    mySeat: seat,
    place: room.place,
    boats: room.boats,
    paddled: room.paddled,
    hp: room.hp,
    myStock: room.stock[seat],
    wind: room.wind,
    turn: room.turn,
    shots: room.shots,
    shot: room.shot,
    readyAt: room.readyAt,
    winner: room.winner,
    wins: room.wins,
    readyForNext: room.readyForNext,
  };
}

export function registerFling(io: Server) {
  return registerGame<Room>(io, {
    ns: '/fling',
    newRoom: game.newRoom,
    onLeave: game.resetToLobby,
    view: toPublicState,
    wakeAt: game.wakeAt,
    tick: game.tick,
    actions: {
      'settings:update': action(SettingsSchema, (room: Room, me, p) => game.updateSettings(room, me, p)),
      'vendor': action(VendorSchema, (room: Room, me, p) => game.pickVendor(room, me, p.vendor)),
      'game:start': action(EmptySchema, (room: Room, me, _p, ctx) => game.startGame(room, me, ctx)),
      'paddle': action(PaddleSchema, (room: Room, me, p, ctx) => game.paddle(room, me, p.by, ctx)),
      'throw': action(ThrowSchema, (room: Room, me, p, ctx) => game.fling(room, me, p.angle, p.power, p.fruit, ctx)),
      'round:ready': action(EmptySchema, (room: Room, me, _p, ctx) => game.playAgain(room, me, ctx)),
      'game:rematch': action(EmptySchema, (room: Room, me) => game.toLobby(room, me)),
    },
  });
}
