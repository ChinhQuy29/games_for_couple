import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';

export const SIZES = [13, 15, 19] as const;

export interface Settings {
  size: (typeof SIZES)[number];
  /** The Vietnamese rule: five in a row doesn't count when the other player has blocked both ends. */
  blocked: boolean;
}

/** null = empty, 0 = X, 1 = O */
export type Mark = 0 | 1 | null;

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLAY' | 'OVER';
  settings: Settings;
  /** The size of the sheet being played on. */
  size: number;
  cells: Mark[];
  /** Cells in the order they were marked. */
  moves: number[];
  /** Whose turn it is, and who is X (X starts). Both are seats. */
  turn: 0 | 1;
  x: 0 | 1;
  outcome: null | { winner: 0 | 1 | null; line: number[] };
  wins: Record<string, number>;
  readyForNext: string[];
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  mySeat: 0 | 1;
  size: number;
  cells: Mark[];
  moves: number[];
  turn: 0 | 1;
  x: 0 | 1;
  outcome: Room['outcome'];
  wins: Room['wins'];
  readyForNext: string[];
}

const WAYS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;

/** The winning line through a cell that was just marked, or null. */
export function winningLine(cells: Mark[], size: number, at: number, blocked: boolean): number[] | null {
  const mark = cells[at];
  if (mark === null || mark === undefined) return null;
  const get = (x: number, y: number) => (x < 0 || y < 0 || x >= size || y >= size ? null : cells[y * size + x]!);
  const x0 = at % size;
  const y0 = Math.floor(at / size);
  for (const [dx, dy] of WAYS) {
    let a = 0;
    let b = 0;
    while (get(x0 - dx * (a + 1), y0 - dy * (a + 1)) === mark) a++;
    while (get(x0 + dx * (b + 1), y0 + dy * (b + 1)) === mark) b++;
    if (a + b + 1 < 5) continue;
    // Only the other player's marks block; the edge of the paper doesn't.
    const ends = [get(x0 - dx * (a + 1), y0 - dy * (a + 1)), get(x0 + dx * (b + 1), y0 + dy * (b + 1))];
    if (blocked && ends.every((e) => e === 1 - mark)) continue;
    return Array.from({ length: a + b + 1 }, (_, i) => (y0 + dy * (i - a)) * size + x0 + dx * (i - a));
  }
  return null;
}

export const SettingsSchema = z.object({ size: z.union([z.literal(13), z.literal(15), z.literal(19)]), blocked: z.boolean() }).partial();
export const MarkSchema = z.object({ cell: z.number().int().min(0).max(19 * 19 - 1) });
