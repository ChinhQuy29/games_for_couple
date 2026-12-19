import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';
import { GARDENS, H, W, at, inside, type ThemeId } from './maps';

export * from './maps';

export const HZ = 30;

/** Seconds, tiles, and tiles per second. */
export const RULES = {
  fuse: 2.4,
  /** How long a burst stays dangerous. */
  burst: 0.45,
  countdown: 3,
  resultPause: 4.5,
  hearts: 3,
  /** Safe time after being hit. */
  dazed: 2,
  baseSpeed: 3.6,
  speedStep: 0.4,
  /** Pace on your own color, on your rival's, and in mud that isn't yours. */
  ownGround: 1.12,
  rivalGround: 0.88,
  mud: 0.6,
  max: { seeds: 6, range: 7, speed: 4, hearts: 5 },
  /** Full Bloom: in the last seconds every burst reaches further. */
  bloomTime: 30,
  bloomExtra: 2,
  kickSpeed: 8,
  windSpeed: 3,
  itemChance: 0.45,
  crateChance: 0.82,
} as const;

export const CRITTERS = {
  tug: { name: 'Tug', what: 'Turnip', perk: '+1 heart' },
  pim: { name: 'Pim', what: 'Mushroom', perk: '+1 seed-bomb' },
  bix: { name: 'Bix', what: 'Acorn', perk: '+1 speed' },
  lulu: { name: 'Lulu', what: 'Dewdrop', perk: '+1 reach' },
} as const;
export type CritterId = keyof typeof CRITTERS;
export const CRITTER_IDS = Object.keys(CRITTERS) as CritterId[];

export const ITEMS = {
  seed: { label: '+1 seed-bomb', weight: 24 },
  range: { label: '+1 reach', weight: 24 },
  speed: { label: 'Faster feet', weight: 18 },
  boots: { label: 'Boots: walk into a seed-bomb to kick it', weight: 9 },
  shield: { label: 'Leaf shield: blocks one hit', weight: 9 },
  bloom: { label: 'Big bloom: your next burst fills a square too', weight: 9 },
  heart: { label: '+1 heart', weight: 7 },
} as const;
export type ItemId = keyof typeof ITEMS;

/** 0 = standing still, then right, down, left, up. */
export type Dir = 0 | 1 | 2 | 3 | 4;
export const DX = [0, 1, 0, -1, 0] as const;
export const DY = [0, 0, 1, 0, -1] as const;

export interface Runner {
  x: number;
  y: number;
  /** Held direction, and the last one faced. */
  dir: Dir;
  face: Dir;
  hp: number;
  seeds: number;
  range: number;
  speed: number;
  boots: boolean;
  shield: boolean;
  bloom: boolean;
  safeUntil: number;
  /** The burrow it just came out of: it won't go back in until it steps off (-1 = none). */
  burrow: number;
  /** The last input handled (lets the client measure its lag). */
  seq: number;
}

export interface Seed {
  id: number;
  x: number;
  y: number;
  by: 0 | 1;
  range: number;
  bloom: boolean;
  /** When it bursts. */
  at: number;
  dir: Dir;
  speed: number;
}

export interface Burst {
  id: number;
  by: 0 | 1;
  cells: number[];
  at: number;
}

export type Sound = 'plant' | 'burst' | 'item' | 'hurt' | 'block' | 'kick' | 'burrow' | 'bloom' | 'end';
export interface GameEvent {
  id: number;
  k: Sound;
  x: number;
  y: number;
  by: 0 | 1;
  item?: ItemId;
}

export interface RoundResult {
  garden: ThemeId;
  winner: 0 | 1 | null;
  why: 'knockout' | 'territory';
  ground: [number, number];
}

export interface Settings {
  garden: ThemeId | 'random';
  wins: 2 | 3 | 5;
  seconds: 90 | 120 | 180;
}

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLAY' | 'OVER';
  settings: Settings;
  critters: Record<string, CritterId>;
  garden: ThemeId;
  /** The round's own clock in seconds (negative during the countdown). It stops while someone is disconnected. */
  t: number;
  lastStep: number;
  /** '.', '#' or '+' (crate) per cell. */
  grid: string[];
  /** 0 = bare, 1 = first seat's color, 2 = second seat's. */
  paint: number[];
  items: Record<number, ItemId>;
  runners: [Runner, Runner];
  seeds: Seed[];
  bursts: Burst[];
  events: GameEvent[];
  nextId: number;
  results: RoundResult[];
  wins: [number, number];
  /** Set while a round's result is showing. */
  resultUntil: number | null;
}

/** Sent 30 times a second. */
export interface Frame {
  t: number;
  paused: boolean;
  grid: string;
  paint: string;
  items: [number, ItemId][];
  runners: [Runner, Runner];
  seeds: Seed[];
  bursts: Burst[];
  events: GameEvent[];
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  critters: Record<string, CritterId>;
  mySeat: 0 | 1;
  garden: ThemeId;
  results: RoundResult[];
  wins: [number, number];
  showingResult: boolean;
  frame: Frame | null;
}

/** What stops walking. Shared, so the client can predict its own steps. */
export function blockedIn(grid: ArrayLike<string>, seeds: Pick<Seed, 'x' | 'y'>[]) {
  return (x: number, y: number) => !inside(x, y) || grid[at(x, y)] !== '.' || seeds.some((s) => Math.round(s.x) === x && Math.round(s.y) === y);
}

/** Tiles per second for a runner, given the ground under it. */
export function paceOf(r: Pick<Runner, 'x' | 'y' | 'speed'>, seat: 0 | 1, paint: ArrayLike<number | string>, layout: string): number {
  const i = at(Math.round(r.x), Math.round(r.y));
  const color = Number(paint[i] ?? 0);
  const ground = color === seat + 1 ? RULES.ownGround : color ? RULES.rivalGround : 1;
  const mud = layout[i] === '~' && color !== seat + 1 ? RULES.mud : 1;
  return (RULES.baseSpeed + r.speed * RULES.speedStep) * ground * mud;
}

/**
 * Walks up to `dist` tiles. Only the next cell is checked, so you can always step off a
 * seed-bomb you're standing on. Near a corner, it slides you into the opening.
 */
export function walk(p: { x: number; y: number }, dir: Dir, dist: number, blocked: (x: number, y: number) => boolean): { x: number; y: number } {
  if (!dir) return { x: p.x, y: p.y };
  const flat = DX[dir] !== 0;
  const s = DX[dir] + DY[dir];
  const hit = (a: number, b: number) => (flat ? blocked(a, b) : blocked(b, a));
  let a = flat ? p.x : p.y;
  let b = flat ? p.y : p.x;
  const ca = Math.round(a);
  const cb = Math.round(b);
  const off = b - cb;
  if (!hit(ca + s, cb)) {
    const fix = Math.min(Math.abs(off), dist);
    b -= Math.sign(off) * fix;
    a += s * (dist - fix);
  } else if ((ca - a) * s > 0) {
    a += s * Math.min(dist, Math.abs(ca - a));
  } else if (Math.abs(off) > 0.08) {
    const side = cb + Math.sign(off);
    if (!hit(ca, side) && !hit(ca + s, side)) b += Math.sign(off) * Math.min(dist, Math.abs(side - b));
  }
  return flat ? { x: a, y: b } : { x: b, y: a };
}

/** Cells painted by each seat. */
export function groundOf(paint: ArrayLike<number | string>): [number, number] {
  const n: [number, number] = [0, 0];
  for (let i = 0; i < W * H; i++) {
    if (Number(paint[i]) === 1) n[0]++;
    else if (Number(paint[i]) === 2) n[1]++;
  }
  return n;
}

const GARDEN_IDS = GARDENS.map((g) => g.id);
export const SettingsSchema = z
  .object({
    garden: z.enum(['random', ...GARDEN_IDS]),
    wins: z.union([z.literal(2), z.literal(3), z.literal(5)]),
    seconds: z.union([z.literal(90), z.literal(120), z.literal(180)]),
  })
  .partial();
export const CritterSchema = z.object({ critter: z.enum(CRITTER_IDS as [CritterId, ...CritterId[]]) });
export const InputSchema = z.object({
  dir: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  seq: z.number().int().min(0),
});
export const PlantSchema = z.object({
  x: z.number().int().min(0).max(W - 1),
  y: z.number().int().min(0).max(H - 1),
});
