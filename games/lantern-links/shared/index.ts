import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';

/** Columns × rows on a wide screen; an upright phone shows the same board turned on its side. */
export const BOARDS = { small: [10, 6], normal: [12, 8], big: [16, 9] } as const;
export type BoardSize = keyof typeof BOARDS;

/** Things from a Vietnamese street, market and Tết. */
export const FACES = ['🏮', '🍜', '🥖', '🛵', '👒', '🪷', '🧧', '🐉', '🥭', '🌶️', '🛶', '🐃', '🍵', '🥥', '🎋', '🪁', '🦆', '🍉', '🌾', '🐓', '🌸', '🥁', '🦀', '🍚', '🐟', '🌙', '🍌', '🎐', '🥟', '🐢', '🪔', '🍍', '🧨', '🍊', '🐒', '☂️'];

export const RULES = {
  countdownMs: 3000,
  pair: 10,
  /** Extra for each quick pair in a row, up to `maxCombo` of them. */
  quick: 2,
  quickMs: 5000,
  maxCombo: 10,
  /** Locked out after linking two that don't connect. */
  lockMs: 1200,
  hints: 3,
  hintCost: 5,
} as const;

export interface Tile {
  id: number;
  face: number;
}
export type Cells = (Tile | null)[];
/** A corner of a link, in cells; -1 and the board's size are the free lane around the edge. */
export type Point = [number, number];

export interface Settings {
  size: BoardSize;
  /** After each pair, the tiles above slide down to close the gap. */
  slide: boolean;
}

export interface Link {
  id: number;
  by: 0 | 1;
  face: number;
  path: Point[];
  points: number;
}

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLAY' | 'OVER';
  settings: Settings;
  w: number;
  h: number;
  cells: Cells;
  startsAt: number;
  scores: [number, number];
  pairs: [number, number];
  best: [number, number];
  combo: [{ n: number; at: number }, { n: number; at: number }];
  lockedUntil: [number, number];
  hints: [number, number];
  /** The latest links, for both screens to draw. */
  links: Link[];
  nextLink: number;
  shuffles: number;
  wins: Record<string, number>;
  readyForNext: string[];
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  mySeat: 0 | 1;
  w: number;
  h: number;
  cells: Cells;
  startsAt: number;
  scores: [number, number];
  pairs: [number, number];
  best: [number, number];
  combos: [number, number];
  myLockUntil: number;
  myHints: number;
  links: Link[];
  shuffles: number;
  wins: Room['wins'];
  readyForNext: string[];
}

const WAYS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

/**
 * The link between two cells: a line through empty space with at most two turns, which may
 * run around the outside of the board. Returns its corners (shortest first choice), or null.
 */
export function linkPath(cells: Cells, w: number, h: number, a: number, b: number): Point[] | null {
  if (a === b) return null;
  const A: Point = [a % w, Math.floor(a / w)];
  const B: Point = [b % w, Math.floor(b / w)];
  const open = (x: number, y: number) => {
    if (x < -1 || y < -1 || x > w || y > h) return false;
    if (x === B[0] && y === B[1]) return true;
    return x < 0 || y < 0 || x >= w || y >= h || cells[y * w + x] === null;
  };
  // Straight runs, one turn at a time: each round adds every cell reachable with one more run.
  let front: { p: Point; path: Point[]; way: number }[] = [{ p: A, path: [A], way: -1 }];
  const seen = new Set<string>([A.join()]);
  for (let run = 0; run < 3; run++) {
    const found: Point[][] = [];
    const then: typeof front = [];
    for (const f of front)
      WAYS.forEach(([dx, dy], way) => {
        if (f.way >= 0 && way % 2 === f.way % 2) return;
        let [x, y] = f.p;
        while (open((x += dx), (y += dy))) {
          if (x === B[0] && y === B[1]) {
            found.push([...f.path, B]);
            break;
          }
          const key = `${x},${y},${way % 2}`;
          if (seen.has(key)) continue;
          seen.add(key);
          then.push({ p: [x, y], path: [...f.path, [x, y]], way });
        }
      });
    if (found.length) return found.sort((p, q) => lengthOf(p) - lengthOf(q))[0]!;
    front = then;
  }
  return null;
}

export const lengthOf = (p: Point[]) => p.slice(1).reduce((n, q, i) => n + Math.abs(q[0] - p[i]![0]) + Math.abs(q[1] - p[i]![1]), 0);

/** Any pair that can be linked right now, or null. */
export function findPair(cells: Cells, w: number, h: number): [number, number] | null {
  const byFace = new Map<number, number[]>();
  cells.forEach((t, i) => t && byFace.set(t.face, [...(byFace.get(t.face) ?? []), i]));
  for (const spots of byFace.values())
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) if (linkPath(cells, w, h, spots[i]!, spots[j]!)) return [spots[i]!, spots[j]!];
  return null;
}

export const SettingsSchema = z.object({ size: z.enum(['small', 'normal', 'big']), slide: z.boolean() }).partial();
export const LinkSchema = z.object({ a: z.number().int().min(0).max(999), b: z.number().int().min(0).max(999) });
