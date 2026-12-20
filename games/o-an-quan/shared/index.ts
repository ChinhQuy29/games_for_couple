import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';

// The board is a ring of twelve squares. Seen from the first seat: 0–4 are their own five
// (left to right), 5 is the mandarin square on the right, 6–10 the other side's five (right to
// left), 11 the mandarin square on the left.
export const RING = 12;
export const isQuan = (i: number) => i === 5 || i === 11;
export const sideOf = (i: number): 0 | 1 | null => (i < 5 ? 0 : i > 5 && i < 11 ? 1 : null);
export const QUAN_WORTH = 10;
export const FULL = 5;
/** Walks around the ring. */
export const next = (i: number, dir: 1 | -1) => (i + dir + RING) % RING;

export interface Square {
  /** Small stones (dân), and whether the mandarin (quan) is still here. */
  dan: number;
  quan: boolean;
}

export type Step =
  | { k: 'pick'; i: number; n: number }
  | { k: 'drop'; i: number }
  /** An empty square was jumped, and the one after it taken. */
  | { k: 'take'; i: number; dan: number; quan: boolean };

export interface Settings {
  /** "Quan non": a mandarin with fewer than five small stones beside it can't be taken yet. */
  young: boolean;
}

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLAY' | 'OVER';
  settings: Settings;
  board: Square[];
  turn: 0 | 1;
  starter: 0 | 1;
  scores: [number, number];
  /** Mandarins taken, for showing off. */
  quans: [number, number];
  /** The last move, for the screens to act out: how the board was, and what happened. */
  last: null | { n: number; by: 0 | 1; before: Square[]; scores: [number, number]; steps: Step[] };
  /** Stones each side had to put back in because their squares were empty, this turn. */
  refilled: null | { seat: 0 | 1 };
  outcome: null | { winner: 0 | 1 | null; swept: [number, number] };
  wins: Record<string, number>;
  readyForNext: string[];
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  mySeat: 0 | 1;
  board: Square[];
  turn: 0 | 1;
  scores: [number, number];
  quans: [number, number];
  last: Room['last'];
  refilled: Room['refilled'];
  outcome: Room['outcome'];
  wins: Room['wins'];
  readyForNext: string[];
}

export const freshBoard = (): Square[] => Array.from({ length: RING }, (_, i) => (isQuan(i) ? { dan: 0, quan: true } : { dan: FULL, quan: false }));
export const isEmpty = (s: Square) => s.dan === 0 && !s.quan;

/**
 * Plays one turn: pick up a square, sow it one by one, and keep going.
 * - Next square has small stones: pick those up and sow on.
 * - Next square is empty and the one after isn't: take that one, then look again from there.
 * - Next is a mandarin square with something in it, or two empty squares in a row: the turn ends.
 */
export function sow(start: Square[], from: number, dir: 1 | -1, young: boolean): { board: Square[]; steps: Step[]; dan: number; quans: number } {
  const board = start.map((s) => ({ ...s }));
  const steps: Step[] = [];
  let dan = 0;
  let quans = 0;
  let at = from;
  // A move can't really go on forever, but a limit costs nothing.
  for (let lap = 0; lap < 200; lap++) {
    let hand = board[at]!.dan;
    board[at]!.dan = 0;
    steps.push({ k: 'pick', i: at, n: hand });
    while (hand > 0) {
      at = next(at, dir);
      board[at]!.dan++;
      steps.push({ k: 'drop', i: at });
      hand--;
    }
    at = next(at, dir);
    if (!isEmpty(board[at]!)) {
      if (isQuan(at)) break;
      continue;
    }
    while (isEmpty(board[at]!)) {
      const prize = next(at, dir);
      const s = board[prize]!;
      if (isEmpty(s) || (young && s.quan && s.dan < FULL)) break;
      steps.push({ k: 'take', i: prize, dan: s.dan, quan: s.quan });
      dan += s.dan;
      if (s.quan) quans++;
      board[prize] = { dan: 0, quan: false };
      at = next(prize, dir);
    }
    break;
  }
  return { board, steps, dan, quans };
}

export const SettingsSchema = z.object({ young: z.boolean() }).partial();
export const MoveSchema = z.object({ i: z.number().int().min(0).max(10), dir: z.union([z.literal(1), z.literal(-1)]) });
