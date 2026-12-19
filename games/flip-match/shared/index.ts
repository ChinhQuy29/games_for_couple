import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';

export const MODE_OPTIONS = ['versus', 'together'] as const;
export const PAIR_OPTIONS = [8, 12, 18, 24] as const;
export const TRIES_OPTIONS = [1, 2, 3] as const;
export const DECK_OPTIONS = ['animals', 'food', 'love', 'travel', 'mixed'] as const;

export type Mode = (typeof MODE_OPTIONS)[number];
export type Pairs = (typeof PAIR_OPTIONS)[number];
export type Tries = (typeof TRIES_OPTIONS)[number];
export type DeckId = (typeof DECK_OPTIONS)[number];

/** Grid columns for each board size (the client may use fewer on a narrow phone). */
export const COLUMNS: Record<Pairs, number> = { 8: 4, 12: 6, 18: 6, 24: 8 };

export const TIMING = {
  /** How long a missed pair stays face up before it turns back. */
  revealMs: 1600,
  /** A miss is always shown at least this long; after that, the next flip ends the reveal early. */
  minShowMs: 700,
} as const;

/** Each deck has at least 24 faces, so any board size fits. */
export const DECKS: Record<Exclude<DeckId, 'mixed'>, { label: string; faces: string[] }> = {
  animals: {
    label: '🐾 Animals',
    faces: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🦆', '🦉', '🐴', '🦄', '🐝', '🦋', '🐢', '🐙', '🦀', '🐬', '🐳', '🦒'],
  },
  food: {
    label: '🍜 Food',
    faces: ['🍜', '🍕', '🍔', '🌮', '🍣', '🍩', '🍪', '🍦', '🧁', '🍓', '🍉', '🍍', '🥑', '🍑', '🍒', '🥐', '🥨', '🧀', '🍿', '🥟', '🍤', '🍙', '🧋', '☕', '🍰', '🥞', '🌽', '🍇'],
  },
  love: {
    label: '💕 Love',
    faces: ['💕', '💌', '💍', '🌹', '💐', '🧸', '🍫', '💋', '🥂', '🎁', '💘', '💞', '🫶', '😘', '🥰', '😍', '💑', '🌙', '⭐', '🎀', '🕯️', '🎶', '📸', '🏠', '🐻', '☀️', '🌈', '🍷'],
  },
  travel: {
    label: '✈️ Travel',
    faces: ['✈️', '🚀', '🚂', '🚗', '🚲', '⛵', '🚁', '🏖️', '🏔️', '🗼', '🗽', '🏰', '🎡', '🗺️', '🧳', '🏕️', '🌋', '🏝️', '🚢', '🛵', '🎢', '⛩️', '🕌', '🌉', '🚠', '🛶', '🎒', '🧭'],
  },
};

export const DECK_LABEL: Record<DeckId, string> = { ...Object.fromEntries(Object.entries(DECKS).map(([k, v]) => [k, v.label])), mixed: '🎲 Mixed' } as Record<DeckId, string>;

export interface Settings {
  mode: Mode;
  pairs: Pairs;
  tries: Tries;
  deck: DeckId;
}

export interface Tile {
  face: string;
  /** Seat that matched it, or null while it's still in play. */
  by: 0 | 1 | null;
  /** Has anyone ever seen this tile face up? */
  seen: boolean;
}

export type FlipEvent =
  | { kind: 'match'; by: 0 | 1; tiles: [number, number]; streak: number; lucky: boolean }
  | { kind: 'miss'; by: 0 | 1; tiles: [number, number]; triesLeft: number; slip: boolean }
  | { kind: 'pass'; to: 0 | 1 };

export interface SeatStats {
  pairs: number;
  misses: number;
  lucky: number;
  slips: number;
  bestStreak: number;
}

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLAY' | 'OVER';
  settings: Settings;
  tiles: Tile[];
  /** Face-up tiles that aren't matched yet (0, 1 or 2 of them). */
  up: number[];
  turn: 0 | 1;
  triesLeft: number;
  /** While a missed pair is showing: when it was shown and when it turns back. */
  reveal: { shownAt: number; hideAt: number } | null;
  streak: number;
  stats: [SeatStats, SeatStats];
  /** A running count of events, so the client can animate each one once. */
  eventId: number;
  event: FlipEvent | null;
  /** Who started this board (the next one starts with the other seat, or the loser in Versus). */
  startSeat: 0 | 1;
  outcome: null | { winner: 0 | 1 | null; misses: number; newBest: boolean };
  record: { wins: Record<string, number>; ties: number; best: Partial<Record<Pairs, number>> };
  readyForNext: string[];
}

export interface PublicTile {
  /** Null while face down: faces never leave the server before they're flipped. */
  face: string | null;
  by: 0 | 1 | null;
  up: boolean;
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  mySeat: 0 | 1;
  tiles: PublicTile[];
  turn: 0 | 1;
  triesLeft: number;
  reveal: Room['reveal'];
  streak: number;
  stats: Room['stats'];
  eventId: number;
  event: FlipEvent | null;
  outcome: Room['outcome'];
  record: Room['record'];
  readyForNext: string[];
}

export const SettingsSchema = z
  .object({
    mode: z.enum(MODE_OPTIONS),
    pairs: z.union([z.literal(8), z.literal(12), z.literal(18), z.literal(24)]),
    tries: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    deck: z.enum(DECK_OPTIONS),
  })
  .partial();

export const FlipSchema = z.object({ tile: z.number().int().min(0).max(47) });
