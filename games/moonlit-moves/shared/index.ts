import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';
import type { Dir, Level, SongId } from './songs';

export * from './songs';

export type Grade = 'perfect' | 'great' | 'good' | 'miss';
/** How far off (in ms) each grade allows. */
export const WINDOW = { perfect: 50, great: 95, good: 140 } as const;
export const POINTS: Record<Grade, number> = { perfect: 100, great: 70, good: 40, miss: 0 };
export const gradeOf = (off: number | null): Grade => {
  if (off === null) return 'miss';
  const d = Math.abs(off);
  return d <= WINDOW.perfect ? 'perfect' : d <= WINDOW.great ? 'great' : d <= WINDOW.good ? 'good' : 'miss';
};

export const SCORING = {
  /** A streak of this many doubles everything; shorter ones count in proportion. */
  fullStreak: 40,
  /** A finished combo is worth this share of a step per arrow in it. */
  perLink: 0.8,
  /** The leader's own steps are easier, so they're worth less. */
  lead: 0.5,
  /** To the leader, for each step their partner couldn't echo. */
  stump: 40,
} as const;

/** Time to get ready (and for the song to be rendered) before it starts. */
export const READY_MS = 6000;

export const DANCERS = {
  mossa: { name: 'Mossa', what: 'Moth' },
  bram: { name: 'Bram', what: 'Hedgehog' },
  odette: { name: 'Odette', what: 'Owl' },
  fitz: { name: 'Fitz', what: 'Bat' },
} as const;
export type DancerId = keyof typeof DANCERS;
export const DANCER_IDS = Object.keys(DANCERS) as DancerId[];

export const LOOKS = { none: 'Nothing', beanie: 'Beanie', shades: 'Shades', bow: 'Bow', phones: 'Headphones', crown: 'Paper crown' } as const;
export type LookId = keyof typeof LOOKS;
export const LOOK_IDS = Object.keys(LOOKS) as LookId[];

export interface Outfit {
  dancer: DancerId;
  look: LookId;
}

export interface Settings {
  song: SongId | 'random';
  level: Level;
}

export interface Stats {
  score: number;
  streak: number;
  best: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  /** Combos finished, and partner's steps stumped. */
  combos: number;
  stumped: number;
}

/** A step the leader made up: an eighth-note slot (0–7) in their bar. */
export interface LeadStep {
  slot: number;
  dir: Dir;
}

/** The last thing a dancer did, for the other screen to act out. */
export interface Move {
  n: number;
  kind: 'step' | 'finish' | 'miss';
  dir: Dir;
  grade: Grade;
}

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLAY' | 'OVER';
  settings: Settings;
  outfits: Record<string, Outfit>;
  song: SongId;
  level: Level;
  seed: number;
  startsAt: number;
  endsAt: number;
  firstLead: 0 | 1;
  stats: [Stats, Stats];
  moves: [Move | null, Move | null];
  /** Judged notes by index, per seat. */
  judged: [Record<number, Grade>, Record<number, Grade>];
  /** Steps made up in each echo, and the follower's result per slot. */
  leads: Record<number, LeadStep[]>;
  echoed: Record<number, Record<number, Grade>>;
  /** Share of steps you both hit (0–1), once the song is over. */
  sync: number;
  wins: Record<string, number>;
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  outfits: Record<string, Outfit>;
  mySeat: 0 | 1;
  song: SongId;
  level: Level;
  seed: number;
  startsAt: number;
  firstLead: 0 | 1;
  stats: Room['stats'];
  moves: Room['moves'];
  leads: Room['leads'];
  sync: number;
  wins: Room['wins'];
}

export const leaderOf = (firstLead: 0 | 1, turn: 0 | 1) => (firstLead ^ turn) as 0 | 1;

const DirSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
/** Milliseconds off the beat, or null for a miss. */
const OffSchema = z.number().min(-WINDOW.good).max(WINDOW.good).nullable();
export const SettingsSchema = z
  .object({ song: z.enum(['random', 'lanterns', 'puddles', 'fireflies', 'comet']), level: z.enum(['easy', 'normal', 'hard']) })
  .partial();
export const OutfitSchema = z
  .object({ dancer: z.enum(DANCER_IDS as [DancerId, ...DancerId[]]), look: z.enum(LOOK_IDS as [LookId, ...LookId[]]) })
  .partial();
export const NoteSchema = z.object({ i: z.number().int().min(0).max(999), off: OffSchema });
export const LeadSchema = z.object({ e: z.number().int().min(0).max(99), slot: z.number().int().min(0).max(7), dir: DirSchema, off: z.number().min(-WINDOW.good).max(WINDOW.good) });
export const EchoSchema = z.object({ e: z.number().int().min(0).max(99), slot: z.number().int().min(0).max(7), off: OffSchema });
