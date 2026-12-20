// Floating Market Fling — the rules. The flight itself is in shared/index.ts.

import { fail, firstSeat, pick, requireHost, requirePhase, requirePlayer, requireTwo, type Ctx } from '@gfc/kit/server';
import {
  BERTHS,
  FRUITS,
  FRUIT_IDS,
  PLACES,
  RULES,
  VENDOR_IDS,
  flightSecs,
  harm,
  simulate,
  type FruitId,
  type PlaceId,
  type Room,
  type Settings,
  type VendorId,
} from '../shared';

const freshStock = () => Object.fromEntries(FRUIT_IDS.map((f) => [f, FRUITS[f].stock])) as Record<FruitId, number>;

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { place: 'random' },
    vendors: {},
    place: 'dawn',
    boats: [BERTHS[0].x, BERTHS[1].x],
    paddled: 0,
    hp: [RULES.hp, RULES.hp],
    stock: [freshStock(), freshStock()],
    wind: 0,
    turn: 0,
    starter: 0,
    shots: 0,
    shot: null,
    readyAt: 0,
    deadline: 0,
    winner: null,
    wins: {},
    readyForNext: [],
  };
}

export const vendorOf = (room: Room, seat: number): VendorId => room.vendors[room.players[seat]?.id ?? ''] ?? VENDOR_IDS[seat]!;

export function resetToLobby(room: Room): void {
  room.phase = 'LOBBY';
  room.readyForNext = [];
}

export function updateSettings(room: Room, playerId: string, patch: Partial<Settings>): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  room.settings = { ...room.settings, ...patch };
}

export function pickVendor(room: Room, playerId: string, vendor: VendorId): void {
  requirePhase(room, 'LOBBY');
  requirePlayer(room, playerId);
  room.vendors[playerId] = vendor;
}

const breeze = (rng: () => number) => Math.round((rng() * 2 - 1) * RULES.maxWind);

function deal(room: Room, starter: 0 | 1, ctx: Ctx) {
  requireTwo(room);
  const last = room.place;
  room.place = room.settings.place === 'random' ? pick((Object.keys(PLACES) as PlaceId[]).filter((p) => p !== last || !room.shots), ctx.rng) : room.settings.place;
  room.phase = 'PLAY';
  room.boats = [BERTHS[0].x, BERTHS[1].x];
  room.hp = [RULES.hp, RULES.hp];
  room.stock = [freshStock(), freshStock()];
  room.shots = 0;
  room.shot = null;
  room.winner = null;
  room.readyForNext = [];
  room.starter = starter;
  newTurn(room, starter, ctx.now, ctx);
}

function newTurn(room: Room, seat: 0 | 1, at: number, ctx: Ctx) {
  room.turn = seat;
  room.paddled = 0;
  room.wind = breeze(ctx.rng);
  room.readyAt = at;
  room.deadline = at + RULES.turnMs;
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  deal(room, firstSeat(room, ctx.rng), ctx);
}

/** The player whose turn it is, once the last throw has landed. */
function active(room: Room, playerId: string, ctx: Ctx): 0 | 1 {
  requirePhase(room, 'PLAY');
  requirePlayer(room, playerId);
  const seat = room.players.findIndex((p) => p.id === playerId) as 0 | 1;
  if (seat !== room.turn) fail('NOT_YOUR_TURN', "It's your partner's turn");
  if (ctx.now < room.readyAt - 250) fail('WAIT', 'Wait for it to land…');
  return seat;
}

export function paddle(room: Room, playerId: string, by: number, ctx: Ctx): void {
  const seat = active(room, playerId, ctx);
  const left = RULES.paddle - room.paddled;
  const berth = BERTHS[seat];
  const to = Math.max(berth.min, Math.min(berth.max, room.boats[seat] + Math.max(-left, Math.min(left, by))));
  room.paddled += Math.abs(to - room.boats[seat]);
  room.boats[seat] = to;
}

export function fling(room: Room, playerId: string, angle: number, power: number, fruit: FruitId, ctx: Ctx): void {
  const seat = active(room, playerId, ctx);
  const stock = room.stock[seat];
  if (stock[fruit] === 0) fail('SOLD_OUT', 'Sold out! Pick another');
  if (stock[fruit] > 0) stock[fruit] -= 1;
  const before: [number, number] = [...room.hp];
  let flights: ReturnType<typeof simulate> = [];
  if (fruit === 'tea') room.hp[seat] = Math.min(RULES.hp, room.hp[seat] - FRUITS.tea.dmg);
  else {
    flights = simulate({ seat, angle, power, fruit }, room.boats, PLACES[room.place].blocks, room.wind);
    const hurt = harm(flights, fruit, room.boats, room.shots >= RULES.rushFrom);
    room.hp = [Math.max(0, room.hp[0] - hurt[0]), Math.max(0, room.hp[1] - hurt[1])];
  }
  room.shots += 1;
  room.shot = { n: (room.shot?.n ?? 0) + 1, by: seat, fruit, angle, flights, before, hurt: [room.hp[0] - before[0], room.hp[1] - before[1]] };
  const landed = ctx.now + flightSecs(flights) * 1000 + RULES.restMs;
  if (room.hp[0] > 0 && room.hp[1] > 0) return newTurn(room, (1 - seat) as 0 | 1, landed, ctx);
  // Decided, but let everyone watch it land first (see tick).
  room.winner = room.hp[0] === room.hp[1] ? null : room.hp[0] > room.hp[1] ? 0 : 1;
  room.readyAt = room.deadline = landed + 600;
}

const decided = (room: Room) => room.hp[0] <= 0 || room.hp[1] <= 0;
export const wakeAt = (room: Room): number | null => (room.phase === 'PLAY' ? room.deadline : null);

export function tick(room: Room, ctx: Ctx): boolean {
  if (room.phase !== 'PLAY' || ctx.now < room.deadline) return false;
  if (decided(room)) {
    const id = room.winner === null ? undefined : room.players[room.winner]?.id;
    if (id) room.wins[id] = (room.wins[id] ?? 0) + 1;
    room.phase = 'OVER';
  } else newTurn(room, (1 - room.turn) as 0 | 1, ctx.now, ctx); // Too slow: the turn passes.
  return true;
}

export function playAgain(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'OVER');
  requirePlayer(room, playerId);
  if (!room.readyForNext.includes(playerId)) room.readyForNext.push(playerId);
  if (room.readyForNext.length === 2) deal(room, (1 - (room.winner ?? room.starter)) as 0 | 1, ctx);
}

export function toLobby(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  resetToLobby(room);
}
