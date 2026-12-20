// Noodle Duel — the rules, one step at a time. Nobody is ever out: bites and bumps only cost
// length, and the longer noodle wins when the time is up.

import { pick, requireHost, requirePhase, requirePlayer, requireTwo, type Ctx } from '@gfc/kit/server';
import { FOODS, H, HZ, RULES, W, at, blockedBy, sizeOf, step as next, type Dir, type FoodId, type Frame, type Noodle, type Room, type Settings, type Sound } from '../shared';

const SEATS = [0, 1] as const;
const opposite = (a: Dir, b: Dir) => Math.abs(a - b) === 2;

/** Seat 0 starts on the left heading right, seat 1 the other way. */
function fresh(seat: 0 | 1, row: number): Noodle {
  const cells = Array.from({ length: RULES.start }, (_, i) => at(seat ? W - 7 + i : 6 - i, row));
  return { cells, dir: seat ? 3 : 1, queue: [], grow: 0, chili: 0, ice: 0, moved: 0 };
}

export function newRoom(code: string, ctx: Ctx): Room {
  return {
    code,
    createdAt: ctx.now,
    lastActivityAt: ctx.now,
    players: [],
    phase: 'LOBBY',
    settings: { table: 'bowls', seconds: 90 },
    table: 'bowls',
    tick: 0,
    ticks: 0,
    noodles: [fresh(0, 7), fresh(1, 10)],
    food: [],
    events: [],
    nextId: 1,
    bitten: [0, 0],
    longest: [0, 0],
    wins: {},
    readyForNext: [],
  };
}

export function resetToLobby(room: Room): void {
  room.phase = 'LOBBY';
  room.readyForNext = [];
}

export function updateSettings(room: Room, playerId: string, patch: Partial<Settings>): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  room.settings = { ...room.settings, ...patch };
}

function deal(room: Room, ctx: Ctx) {
  requireTwo(room);
  room.phase = 'PLAY';
  room.table = room.settings.table;
  room.tick = -RULES.countdown;
  room.ticks = room.settings.seconds * HZ;
  room.noodles = [fresh(0, 7), fresh(1, 10)];
  room.food = [];
  room.events = [];
  room.bitten = [0, 0];
  room.longest = [RULES.start, RULES.start];
  room.readyForNext = [];
  serve(room, ctx.rng);
}

export function startGame(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'LOBBY');
  requireHost(room, playerId);
  deal(room, ctx);
}

export function turn(room: Room, playerId: string, dir: Dir): void {
  if (room.phase !== 'PLAY') return;
  requirePlayer(room, playerId);
  const n = room.noodles[room.players.findIndex((p) => p.id === playerId) as 0 | 1];
  const last = n.queue[n.queue.length - 1] ?? n.dir;
  // Two turns ahead is enough for quick corners; about-faces are ignored.
  if (n.queue.length < 2 && dir !== last && !opposite(dir, last)) n.queue.push(dir);
}

function taken(room: Room): Set<number> {
  return new Set([...blockedBy(room.table), ...room.noodles.flatMap((n) => n.cells), ...room.food.map((f) => f.at)]);
}

const MENU: FoodId[] = ['egg', 'egg', 'egg', 'egg', 'shrimp', 'shrimp', 'chili', 'ice'];
/** Keeps the table stocked (leftovers don't count). */
function serve(room: Room, rng: () => number) {
  const used = taken(room);
  let have = room.food.filter((f) => f.k !== 'crumb').length;
  for (let tries = 0; have < RULES.food && tries < 200; tries++) {
    const i = Math.floor(rng() * W * H);
    if (used.has(i)) continue;
    used.add(i);
    // One special at a time is plenty.
    const special = room.food.some((f) => f.k === 'chili' || f.k === 'ice');
    const k = pick(special ? MENU.slice(0, 6) : MENU, rng);
    room.food.push({ at: i, k });
    have++;
  }
}

function say(room: Room, k: Sound, i: number, by: 0 | 1, n?: number) {
  room.events.push({ id: room.nextId++, k, at: i, by, ...(n === undefined ? {} : { n }) });
  if (room.events.length > 10) room.events.shift();
}

/** Every other lost cell turns into leftovers. */
function scatter(room: Room, cells: number[]) {
  const used = taken(room);
  cells.forEach((i, n) => {
    if (n % 2 === 0 && !used.has(i)) room.food.push({ at: i, k: 'crumb' });
  });
}

/** Bites a noodle through at `i` (never the head). Returns what came off. */
function cut(n: Noodle, i: number): number[] {
  n.grow = 0;
  return n.cells.splice(i);
}

/** A fresh short noodle on this side of the table, wherever there's room. */
function restart(room: Room, seat: 0 | 1) {
  const old = room.noodles[seat];
  const other = new Set([...blockedBy(room.table), ...room.noodles[1 - seat]!.cells]);
  const rows = Array.from({ length: H }, (_, y) => y).sort((a, b) => Math.abs(a - (seat ? 10 : 7)) - Math.abs(b - (seat ? 10 : 7)));
  const row = rows.find((y) => fresh(seat, y).cells.every((c) => !other.has(c)));
  const n = fresh(seat, row ?? 0);
  // No row free on this side (it takes a very long noodle): just come back as a single bite.
  if (row === undefined) n.cells = [Array.from({ length: W * H }, (_, i) => i).find((i) => !other.has(i))!];
  const lost = old.cells;
  room.noodles[seat] = n;
  room.food = room.food.filter((f) => !n.cells.includes(f.at));
  scatter(room, lost);
}

/** Moves the given noodles one cell, both at the same moment. */
function advance(room: Room, movers: (0 | 1)[], walls: Set<number>) {
  const goal: [number | null, number | null] = [null, null];
  for (const seat of movers) {
    const n = room.noodles[seat];
    const t = n.queue[0];
    // A turn into a bowl waits, so you can line it up early.
    if (t && !walls.has(next(n.cells[0]!, t))) n.dir = n.queue.shift()!;
    const to = next(n.cells[0]!, n.dir);
    if (walls.has(to)) {
      if (t) n.queue.shift();
      continue; // Nose against a bowl: wait for a turn.
    }
    goal[seat] = to;
  }
  const heads = room.noodles.map((n) => n.cells[0]!) as [number, number];
  const meet = goal[0] !== null && goal[0] === goal[1];
  const swap = goal[0] === heads[1] && goal[1] === heads[0];
  const bump = (goal[0] === heads[1] && goal[1] === null) || (goal[1] === heads[0] && goal[0] === null);
  if (meet || swap || bump) {
    // Nose to nose: the shorter noodle falls apart (both do if they're the same).
    const [a, b] = room.noodles.map(sizeOf) as [number, number];
    for (const seat of SEATS) if (seat ? b <= a : a <= b) {
      say(room, 'clash', heads[seat], seat);
      restart(room, seat);
    }
    return;
  }
  for (const seat of SEATS) {
    const to = goal[seat];
    if (to === null) continue;
    const n = room.noodles[seat];
    n.cells.unshift(to);
    if (n.grow > 0) n.grow--;
    else n.cells.pop();
    n.moved++;
  }
  for (const seat of SEATS) {
    if (goal[seat] === null) continue;
    const n = room.noodles[seat];
    const head = n.cells[0]!;
    const own = n.cells.indexOf(head, 1);
    if (own > 0) {
      const lost = cut(n, own);
      say(room, 'oops', head, seat, lost.length);
      scatter(room, lost.slice(1));
    }
    const other = room.noodles[1 - seat]!;
    const hit = other.cells.indexOf(head);
    if (hit > 0) {
      const lost = cut(other, hit);
      n.grow += Math.ceil(lost.length * RULES.biteShare);
      room.bitten[seat] += lost.length;
      say(room, 'bite', head, seat, lost.length);
      scatter(room, lost.slice(1));
    } else if (hit === 0) {
      // Both turned onto each other's cells in a way the checks above can't see: call it a clash.
      const loser = sizeOf(n) > sizeOf(other) ? ((1 - seat) as 0 | 1) : seat;
      say(room, 'clash', head, loser);
      restart(room, loser);
    }
    const dish = room.food.findIndex((f) => f.at === room.noodles[seat].cells[0]);
    if (dish >= 0) {
      const [f] = room.food.splice(dish, 1);
      room.noodles[seat].grow += FOODS[f!.k].grow;
      if (f!.k === 'chili') room.noodles[seat].chili = RULES.chiliTicks;
      if (f!.k === 'ice') room.noodles[1 - seat]!.ice = RULES.iceTicks;
      say(room, f!.k === 'chili' || f!.k === 'ice' ? f!.k : 'eat', f!.at, seat);
    }
  }
}

export const paused = (room: Room) => room.players.some((p) => !p.connected);

export function step(room: Room, ctx: Ctx): boolean {
  if (room.phase !== 'PLAY' || paused(room)) return false;
  room.tick++;
  if (room.tick <= 0) return false;
  const walls = blockedBy(room.table);
  for (const n of room.noodles) n.moved = 0;
  const frozen = room.noodles.map((n) => n.ice > 0);
  advance(room, SEATS.filter((s) => !frozen[s]), walls);
  const fast = SEATS.filter((s) => !frozen[s] && room.noodles[s].chili > 0);
  if (fast.length) advance(room, fast, walls);
  for (const seat of SEATS) {
    const n = room.noodles[seat];
    if (n.chili > 0) n.chili--;
    if (frozen[seat] && n.ice > 0) n.ice--;
    room.longest[seat] = Math.max(room.longest[seat], sizeOf(n));
  }
  serve(room, ctx.rng);
  if (room.tick < room.ticks) return false;
  const w = winnerOf(room);
  const id = w === null ? undefined : room.players[w]?.id;
  if (id) room.wins[id] = (room.wins[id] ?? 0) + 1;
  room.phase = 'OVER';
  return true;
}

export const winnerOf = (room: Pick<Room, 'noodles'>): 0 | 1 | null => {
  const [a, b] = room.noodles.map(sizeOf) as [number, number];
  return a === b ? null : a > b ? 0 : 1;
};

export function playAgain(room: Room, playerId: string, ctx: Ctx): void {
  requirePhase(room, 'OVER');
  requirePlayer(room, playerId);
  if (!room.readyForNext.includes(playerId)) room.readyForNext.push(playerId);
  if (room.readyForNext.length === 2) deal(room, ctx);
}

export function toLobby(room: Room, playerId: string): void {
  requirePhase(room, 'OVER');
  requireHost(room, playerId);
  resetToLobby(room);
}

export const frame = (room: Room): Frame => ({ tick: room.tick, paused: paused(room), noodles: room.noodles, food: room.food, events: room.events });
