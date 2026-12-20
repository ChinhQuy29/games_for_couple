import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';

/** Board size → the toys in each fleet, by length. */
export const FLEETS = { 8: [4, 3, 3, 2], 10: [5, 4, 3, 3, 2] } as const;
export type Size = keyof typeof FLEETS;

export interface Ship {
  x: number;
  y: number;
  len: number;
  /** Standing up and down instead of lying across. */
  tall: boolean;
}

export interface Settings {
  size: Size;
  /** A hit lets you shoot again. */
  again: boolean;
}

export type Shot = 0 | 1 | 2; // nothing yet, miss, hit

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLACE' | 'PLAY' | 'OVER';
  settings: Settings;
  size: Size;
  /** Each seat's own fleet, and the shots that have landed in their tub. */
  fleets: [Ship[], Ship[]];
  shots: [Shot[], Shot[]];
  placed: [boolean, boolean];
  turn: 0 | 1;
  first: BaseRoom['first'];
  last: null | { n: number; by: 0 | 1; cell: number; hit: boolean; sunk: boolean };
  winner: 0 | 1 | null;
  wins: Record<string, number>;
  readyForNext: string[];
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  mySeat: 0 | 1;
  size: Size;
  myFleet: Ship[];
  /** What has landed in my tub, and in theirs. */
  onMe: Shot[];
  onThem: Shot[];
  /** Their toys I have sunk (all of them once it's over). */
  theirFleet: Ship[];
  theirSunk: number;
  mySunk: number;
  placed: [boolean, boolean];
  turn: 0 | 1;
  last: Room['last'];
  winner: 0 | 1 | null;
  wins: Room['wins'];
  readyForNext: string[];
}

export const cellsOf = (s: Ship, size: number): number[] => Array.from({ length: s.len }, (_, i) => (s.y + (s.tall ? i : 0)) * size + s.x + (s.tall ? 0 : i));
export const fits = (s: Ship, size: number) => s.x >= 0 && s.y >= 0 && (s.tall ? s.x : s.x + s.len - 1) < size && (s.tall ? s.y + s.len - 1 : s.y) < size;

/** Everything inside the tub, nothing on top of anything else. Touching is fine. */
export function validFleet(fleet: Ship[], size: Size): boolean {
  const lens = (l: readonly number[]) => [...l].sort().join();
  if (lens(fleet.map((s) => s.len)) !== lens(FLEETS[size]) || !fleet.every((s) => fits(s, size))) return false;
  const all = fleet.flatMap((s) => cellsOf(s, size));
  return new Set(all).size === all.length;
}

export function randomFleet(size: Size, rng: () => number): Ship[] {
  const fleet: Ship[] = [];
  const used = new Set<number>();
  for (const len of FLEETS[size])
    for (;;) {
      const s = { x: Math.floor(rng() * size), y: Math.floor(rng() * size), len, tall: rng() < 0.5 };
      if (!fits(s, size) || cellsOf(s, size).some((c) => used.has(c))) continue;
      for (const c of cellsOf(s, size)) used.add(c);
      fleet.push(s);
      break;
    }
  return fleet;
}

export const SettingsSchema = z.object({ size: z.union([z.literal(8), z.literal(10)]), again: z.boolean() }).partial();
const ShipSchema = z.object({ x: z.number().int().min(0).max(9), y: z.number().int().min(0).max(9), len: z.number().int().min(2).max(5), tall: z.boolean() });
export const PlaceSchema = z.object({ fleet: z.array(ShipSchema).min(1).max(5) });
export const FireSchema = z.object({ cell: z.number().int().min(0).max(99) });
