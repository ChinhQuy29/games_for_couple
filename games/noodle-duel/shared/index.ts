import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';

export const W = 26;
export const H = 18;
/** Steps a second. */
export const HZ = 9;

export const RULES = {
  countdown: 3 * HZ,
  start: 5,
  /** Toppings on the table at once. */
  food: 5,
  chiliTicks: 4 * HZ,
  iceTicks: 2 * HZ,
  /** Biting off a piece feeds you this share of it. */
  biteShare: 1 / 3,
} as const;

export type Dir = 1 | 2 | 3 | 4; // right, down, left, up
export const DX = [0, 1, 0, -1, 0] as const;
export const DY = [0, 0, 1, 0, -1] as const;
export const at = (x: number, y: number) => y * W + x;
/** One step on. The table wraps around: off one edge, back on at the other. */
export const step = (i: number, d: Dir) => at(((i % W) + DX[d] + W) % W, (Math.floor(i / W) + DY[d] + H) % H);

export const FOODS = {
  egg: { grow: 2, what: 'Egg: +2' },
  shrimp: { grow: 4, what: 'Shrimp: +4' },
  crumb: { grow: 1, what: 'Leftovers: +1' },
  chili: { grow: 1, what: 'Chili: twice as fast for 4 seconds' },
  ice: { grow: 1, what: 'Ice cube: freezes the other noodle for 2 seconds' },
} as const;
export type FoodId = keyof typeof FOODS;

export const TABLES = {
  empty: { name: 'Clear table', emoji: '🍽️', bowls: [] as [number, number][] },
  bowls: { name: 'Four bowls', emoji: '🥣', bowls: [[6, 4], [19, 4], [6, 12], [19, 12]] as [number, number][] },
  tray: { name: 'Long tray', emoji: '🍱', bowls: [[8, 8], [10, 8], [12, 8], [14, 8], [16, 8]] as [number, number][] },
} as const;
export type TableId = keyof typeof TABLES;
/** Cells you can't enter. Each bowl is 2×2. */
export const blockedBy = (t: TableId): Set<number> => new Set(TABLES[t].bowls.flatMap(([x, y]) => [at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)]));

export interface Noodle {
  /** Head first. */
  cells: number[];
  dir: Dir;
  /** Turns waiting for the next steps. */
  queue: Dir[];
  grow: number;
  chili: number;
  ice: number;
  /** Cells moved in the last step (0–2), for smooth drawing. */
  moved: number;
}

export type Sound = 'eat' | 'bite' | 'oops' | 'clash' | 'chili' | 'ice';
export interface TableEvent {
  id: number;
  k: Sound;
  at: number;
  by: 0 | 1;
  n?: number;
}

export interface Settings {
  table: TableId;
  seconds: 60 | 90 | 150;
}

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLAY' | 'OVER';
  settings: Settings;
  table: TableId;
  /** Steps since the start (negative during the countdown), and the last one. */
  tick: number;
  ticks: number;
  noodles: [Noodle, Noodle];
  food: { at: number; k: FoodId }[];
  events: TableEvent[];
  nextId: number;
  bitten: [number, number];
  longest: [number, number];
  wins: Record<string, number>;
  readyForNext: string[];
}

export interface Frame {
  tick: number;
  paused: boolean;
  noodles: [Noodle, Noodle];
  food: Room['food'];
  events: TableEvent[];
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  mySeat: 0 | 1;
  table: TableId;
  ticks: number;
  sizes: [number, number];
  bitten: [number, number];
  longest: [number, number];
  frame: Frame | null;
  wins: Room['wins'];
  readyForNext: string[];
}

export const sizeOf = (n: Noodle) => n.cells.length + n.grow;

export const SettingsSchema = z.object({ table: z.enum(['empty', 'bowls', 'tray']), seconds: z.union([z.literal(60), z.literal(90), z.literal(150)]) }).partial();
export const TurnSchema = z.object({ dir: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]) });
