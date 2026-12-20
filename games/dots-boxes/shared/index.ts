import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';

/** Boxes along each side. */
export const SIZES = [3, 4, 5, 7] as const;
export type Size = (typeof SIZES)[number];

// Lines are numbered: first all the ones lying across (n+1 rows of n), then the standing
// ones (n rows of n+1).
export const lineCount = (n: number) => 2 * n * (n + 1);
export const across = (n: number, x: number, y: number) => y * n + x;
export const upright = (n: number, x: number, y: number) => n * (n + 1) + y * (n + 1) + x;
/** Where a line starts, and which way it goes. */
export function lineAt(n: number, i: number): { x: number; y: number; tall: boolean } {
  const k = n * (n + 1);
  return i < k ? { x: i % n, y: Math.floor(i / n), tall: false } : { x: (i - k) % (n + 1), y: Math.floor((i - k) / (n + 1)), tall: true };
}
/** The four lines around a box. */
export const around = (n: number, box: number): number[] => {
  const x = box % n;
  const y = Math.floor(box / n);
  return [across(n, x, y), across(n, x, y + 1), upright(n, x, y), upright(n, x + 1, y)];
};
/** The one or two boxes a line belongs to. */
export function boxesBy(n: number, i: number): number[] {
  const { x, y, tall } = lineAt(n, i);
  const spots = tall ? [[x - 1, y], [x, y]] : [[x, y - 1], [x, y]];
  return spots.filter(([a, b]) => a! >= 0 && b! >= 0 && a! < n && b! < n).map(([a, b]) => b! * n + a!);
}

export type Owner = 0 | 1 | null;

export interface Settings {
  size: Size;
}

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLAY' | 'OVER';
  settings: Settings;
  n: Size;
  lines: Owner[];
  boxes: Owner[];
  turn: 0 | 1;
  starter: 0 | 1;
  last: number | null;
  wins: Record<string, number>;
  readyForNext: string[];
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  mySeat: 0 | 1;
  n: Size;
  lines: Owner[];
  boxes: Owner[];
  turn: 0 | 1;
  last: number | null;
  wins: Room['wins'];
  readyForNext: string[];
}

export const countOf = (boxes: Owner[]): [number, number] => [boxes.filter((b) => b === 0).length, boxes.filter((b) => b === 1).length];
export const winnerOf = (boxes: Owner[]): Owner => {
  const [a, b] = countOf(boxes);
  return a === b ? null : a > b ? 0 : 1;
};

export const SettingsSchema = z.object({ size: z.union([z.literal(3), z.literal(4), z.literal(5), z.literal(7)]) }).partial();
export const DrawSchema = z.object({ line: z.number().int().min(0).max(lineCount(7) - 1) });
