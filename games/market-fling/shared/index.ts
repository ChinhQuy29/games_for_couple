import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';

/** The river, in world units. y points down; the water's surface is at WATER. */
export const WORLD = { w: 1600, h: 900 } as const;
export const WATER = 760;

export const RULES = {
  hp: 100,
  turnMs: 30_000,
  /** A breath after the fruit lands, before the next turn. */
  restMs: 1400,
  gravity: 520,
  /** Push per point of wind. */
  wind: 20,
  maxWind: 5,
  /** How far you can paddle in one turn. */
  paddle: 90,
  angle: [10, 85],
  /** From this shot on it's rush hour: everything hurts half again as much. */
  rushFrom: 16,
  rush: 1.5,
} as const;

export const VENDORS = {
  mo: { name: 'Mơ', what: 'Duck' },
  nghe: { name: 'Nghé', what: 'Buffalo calf' },
  co: { name: 'Cò', what: 'Egret' },
  rai: { name: 'Rái', what: 'Otter' },
} as const;
export type VendorId = keyof typeof VENDORS;
export const VENDOR_IDS = Object.keys(VENDORS) as VendorId[];

export interface Fruit {
  name: string;
  emoji: string;
  /** Damage on a direct hit, and how far the splash reaches. */
  dmg: number;
  reach: number;
  /** How many you have (Infinity is sent as -1). */
  stock: number;
  what: string;
}
export const FRUITS = {
  mango: { name: 'Mango', emoji: '🥭', dmg: 28, reach: 130, stock: -1, what: 'Always in season' },
  rambutan: { name: 'Rambutans', emoji: '🔴', dmg: 17, reach: 90, stock: 3, what: 'Splits in three at the top' },
  coconut: { name: 'Coconut', emoji: '🥥', dmg: 32, reach: 100, stock: 3, what: 'Skips on the water twice' },
  melon: { name: 'Watermelon', emoji: '🍉', dmg: 30, reach: 250, stock: 2, what: 'A huge splash: close is enough' },
  durian: { name: 'Durian', emoji: '🟢', dmg: 48, reach: 60, stock: 2, what: 'Heavy. Hurts, if it hits' },
  tea: { name: 'Iced tea', emoji: '🧋', dmg: -25, reach: 0, stock: 1, what: 'Drink it: +25 for you, no throw' },
} as const satisfies Record<string, Fruit>;
export type FruitId = keyof typeof FRUITS;
export const FRUIT_IDS = Object.keys(FRUITS) as FruitId[];

export interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'deck' | 'pier' | 'rock' | 'palm' | 'raft';
}
export type PlaceId = 'dawn' | 'bridge' | 'islets';
/** All of them are the same seen from either boat. */
export const PLACES: Record<PlaceId, { name: string; emoji: string; hint: string; blocks: Block[] }> = {
  dawn: { name: 'Morning Market', emoji: '🌅', hint: 'Open water. Nothing between you but wind.', blocks: [{ x: 700, y: 690, w: 200, h: 70, kind: 'raft' }] },
  bridge: {
    name: 'Covered Bridge',
    emoji: '🌉',
    hint: 'Over the roof, or flat underneath?',
    blocks: [
      { x: 600, y: 430, w: 400, h: 60, kind: 'deck' },
      { x: 650, y: 490, w: 40, h: 270, kind: 'pier' },
      { x: 910, y: 490, w: 40, h: 270, kind: 'pier' },
    ],
  },
  islets: {
    name: 'Coconut Islets',
    emoji: '🏝️',
    hint: 'Rocks and a tall palm in the way. Aim high.',
    blocks: [
      { x: 560, y: 640, w: 110, h: 120, kind: 'rock' },
      { x: 930, y: 640, w: 110, h: 120, kind: 'rock' },
      { x: 770, y: 380, w: 60, h: 380, kind: 'palm' },
    ],
  },
};

/** Where each boat starts, and how far it may go. */
export const BERTHS = [
  { x: 240, min: 120, max: 440 },
  { x: 1360, min: 1160, max: 1480 },
] as const;
const BOAT = { half: 95, top: 655, bottom: WATER, head: 600, r: 46 } as const;
export const MUZZLE = { x: 34, y: 575 } as const;

export interface Flight {
  /** x, y, x, y … every TICK seconds. */
  pts: number[];
  /** Seconds after the throw that it starts (pieces of a rambutan start later). */
  from: number;
  end: { x: number; y: number; on: 'boat' | 'block' | 'water' | 'gone' };
}
export const TICK = 1 / 20;
const STEP = 1 / 120;

export const speedOf = (power: number) => 350 + power * 8.5;

/** How far a point is from a boat (0 = touching it). */
export function gapTo(boatX: number, x: number, y: number): number {
  const hull = Math.hypot(Math.max(0, Math.abs(x - boatX) - BOAT.half), Math.max(0, BOAT.top - y, y - BOAT.bottom));
  return Math.min(hull, Math.max(0, Math.hypot(x - boatX, y - BOAT.head) - BOAT.r));
}

interface Throw {
  seat: 0 | 1;
  angle: number;
  power: number;
  fruit: FruitId;
}

/** Follows a throw to where it lands. Shared, so the aiming line shows the real curve. */
export function simulate(t: Throw, boats: readonly [number, number], blocks: readonly Block[], wind: number): Flight[] {
  const dir = t.seat ? -1 : 1;
  const a = (t.angle * Math.PI) / 180;
  const v = speedOf(t.power);
  const pull = RULES.gravity * (t.fruit === 'durian' ? 1.25 : 1);
  const flights: Flight[] = [];

  const fly = (x: number, y: number, vx: number, vy: number, from: number, whole: boolean) => {
    const pts: number[] = [x, y];
    let skips = t.fruit === 'coconut' ? 2 : 0;
    let time = 0;
    let sampled = 1;
    // The thrower's own boat only counts once the fruit has left it.
    let away = false;
    const done = (on: Flight['end']['on']) => {
      pts.push(Math.round(x), Math.round(y));
      flights.push({ pts, from, end: { x: Math.round(x), y: Math.round(y), on } });
    };
    for (;;) {
      vx += wind * RULES.wind * STEP;
      vy += pull * STEP;
      x += vx * STEP;
      y += vy * STEP;
      time += STEP;
      if (time >= sampled * TICK) {
        pts.push(Math.round(x), Math.round(y));
        sampled++;
      }
      if (whole && t.fruit === 'rambutan' && vy >= 0) {
        done('gone');
        for (const s of [-1, 0, 1]) fly(x, y, vx + s * 95, vy - 40, from + time, false);
        return;
      }
      if (!away && gapTo(boats[t.seat], x, y) > 30) away = true;
      for (const seat of [0, 1] as const) if ((seat !== t.seat || away) && gapTo(boats[seat], x, y) <= 0) return done('boat');
      if (blocks.some((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)) return done('block');
      if (y >= WATER) {
        if (!skips) return done('water');
        skips--;
        y = WATER - 1;
        vy = -Math.abs(vy) * 0.5;
        vx *= 0.82;
      }
      if (x < -300 || x > WORLD.w + 300 || time > 12) return done('gone');
    }
  };
  fly(boats[t.seat] + dir * MUZZLE.x, MUZZLE.y, dir * Math.cos(a) * v, -Math.sin(a) * v, 0, true);
  return flights;
}

/** Damage to each boat from where the pieces landed. */
export function harm(flights: Flight[], fruit: FruitId, boats: readonly [number, number], rush: boolean): [number, number] {
  const { dmg, reach } = FRUITS[fruit];
  return boats.map((bx) => {
    const sum = flights.reduce((n, f) => {
      if (f.end.on === 'gone') return n;
      const gap = gapTo(bx, f.end.x, f.end.y);
      return n + (gap < reach ? dmg * (1 - (gap / reach) * 0.85) : 0);
    }, 0);
    return Math.round(sum * (rush ? RULES.rush : 1));
  }) as [number, number];
}

export const flightSecs = (flights: Flight[]) => Math.max(0, ...flights.map((f) => f.from + (f.pts.length / 2 - 1) * TICK));

export interface Settings {
  place: PlaceId | 'random';
}

export interface Shot {
  n: number;
  by: 0 | 1;
  fruit: FruitId;
  angle: number;
  flights: Flight[];
  /** Change to each boat's health. */
  hurt: [number, number];
  before: [number, number];
}

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLAY' | 'OVER';
  settings: Settings;
  vendors: Record<string, VendorId>;
  place: PlaceId;
  boats: [number, number];
  /** How far each has paddled this turn. */
  paddled: number;
  hp: [number, number];
  stock: [Record<FruitId, number>, Record<FruitId, number>];
  wind: number;
  turn: 0 | 1;
  starter: 0 | 1;
  shots: number;
  shot: Shot | null;
  /** When the current throw has landed and the turn may be played. */
  readyAt: number;
  deadline: number;
  winner: 0 | 1 | null;
  wins: Record<string, number>;
  readyForNext: string[];
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  vendors: Record<string, VendorId>;
  mySeat: 0 | 1;
  place: PlaceId;
  boats: [number, number];
  paddled: number;
  hp: [number, number];
  myStock: Record<FruitId, number>;
  wind: number;
  turn: 0 | 1;
  shots: number;
  shot: Shot | null;
  readyAt: number;
  winner: 0 | 1 | null;
  wins: Room['wins'];
  readyForNext: string[];
}

export const SettingsSchema = z.object({ place: z.enum(['random', 'dawn', 'bridge', 'islets']) }).partial();
export const VendorSchema = z.object({ vendor: z.enum(VENDOR_IDS as [VendorId, ...VendorId[]]) });
export const ThrowSchema = z.object({
  angle: z.number().min(RULES.angle[0]).max(RULES.angle[1]),
  power: z.number().min(0).max(100),
  fruit: z.enum(FRUIT_IDS as [FruitId, ...FruitId[]]),
});
export const PaddleSchema = z.object({ by: z.number().min(-RULES.paddle).max(RULES.paddle) });
