import { z } from 'zod';
import type { BaseRoom, PublicBase } from '@gfc/kit/shared';
import { HOLES, type Hole, type P, type Rect } from './holes';

export * from './holes';

export const LAWN = { w: 1000, h: 600 } as const;
export const BALL = 10;
export const CUP = 17;
export const TUNNEL = 20;

export const RULES = {
  /** Slowing down: a steady rub plus a little more at speed. */
  rub: 260,
  drag: 0.45,
  sand: 4.5,
  ice: 0.22,
  bounce: 0.78,
  bumper: 1.25,
  maxSpeed: 1400,
  /** Faster than this and the ball jumps the cup. */
  cupSpeed: 620,
  /** Strokes over par before the ball is picked up. */
  mercy: 5,
  /** A pause to enjoy the result before the next hole. */
  restMs: 2600,
} as const;

/** Seconds between the points of a roll. */
export const TICK = 1 / 30;
const STEP = 1 / 240;

export const speedOf = (power: number) => 60 + power * 13.4;
const within = (r: Rect, x: number, y: number) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;

/** Every wall of a hole as a line. */
export function wallsOf(h: Hole): [P, P][] {
  const loop = (pts: readonly P[]) => pts.map((p, i) => [p, pts[(i + 1) % pts.length]!] as [P, P]);
  return [...loop(h.outline), ...(h.walls ?? []), ...(h.blocks ?? []).flatMap((b) => loop([[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]))];
}

export interface Roll {
  /** x, y, x, y … every TICK. */
  pts: number[];
  end: 'stop' | 'cup' | 'water';
  /** Points at which the ball went through a tunnel (so nobody draws a line across). */
  jumps: number[];
}

/** Rolls the ball until it stops, drops in, or gets wet. */
export function roll(h: Hole, from: P, angle: number, power: number): Roll {
  const walls = wallsOf(h);
  let [x, y] = from;
  let vx = Math.cos(angle) * speedOf(power);
  let vy = Math.sin(angle) * speedOf(power);
  const pts = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  const jumps: number[] = [];
  let inTunnel = false;
  let time = 0;
  let sampled = 1;
  const mark = () => pts.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
  const bounce = (nx: number, ny: number, overlap: number, back: number) => {
    x += nx * overlap;
    y += ny * overlap;
    const into = vx * nx + vy * ny;
    if (into < 0) {
      vx -= (1 + back) * into * nx;
      vy -= (1 + back) * into * ny;
    }
  };
  for (;;) {
    const slope = h.slopes?.find((s) => within(s, x, y));
    const ground = h.sand?.some((s) => within(s, x, y)) ? RULES.sand : h.ice?.some((s) => within(s, x, y)) ? RULES.ice : 1;
    if (slope) {
      vx += slope.dx * STEP;
      vy += slope.dy * STEP;
    }
    const v = Math.hypot(vx, vy);
    const slower = Math.max(0, v - (RULES.rub + RULES.drag * v) * ground * STEP);
    if (slower < 2 || time > 14) {
      mark();
      return { pts, end: 'stop', jumps };
    }
    const k = Math.min(slower, RULES.maxSpeed) / v;
    vx *= k;
    vy *= k;
    x += vx * STEP;
    y += vy * STEP;
    time += STEP;

    for (const [[ax, ay], [bx, by]] of walls) {
      const dx = bx - ax;
      const dy = by - ay;
      const q = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      const ox = x - ax - dx * q;
      const oy = y - ay - dy * q;
      const d = Math.hypot(ox, oy);
      if (d < BALL && d > 0) bounce(ox / d, oy / d, BALL - d, RULES.bounce);
    }
    for (const b of h.bumpers ?? []) {
      const d = Math.hypot(x - b.x, y - b.y);
      if (d < BALL + b.r && d > 0) bounce((x - b.x) / d, (y - b.y) / d, BALL + b.r - d, RULES.bumper);
    }
    const hole = h.tunnels?.find((t) => Math.hypot(x - t.a[0], y - t.a[1]) < TUNNEL);
    if (hole && !inTunnel) {
      mark();
      [x, y] = hole.b;
      mark();
      jumps.push(pts.length / 2 - 1);
      sampled = Math.ceil(time / TICK) + 1;
      inTunnel = true;
    } else if (!hole) inTunnel = false;

    if (h.water?.some((w) => within(w, x, y))) {
      mark();
      return { pts, end: 'water', jumps };
    }
    if (Math.hypot(x - h.cup[0], y - h.cup[1]) < CUP && Math.hypot(vx, vy) < RULES.cupSpeed) {
      [x, y] = h.cup;
      mark();
      return { pts, end: 'cup', jumps };
    }
    if (time >= sampled * TICK) {
      mark();
      sampled++;
    }
  }
}
export const rollMs = (r: Roll) => (r.pts.length / 2 - 1) * TICK * 1000;

export interface Settings {
  holes: 3 | 6 | 9;
}

export interface Ball {
  x: number;
  y: number;
  strokes: number;
  /** In the cup, or picked up. */
  done: boolean;
  /** Reached the cup (rather than being picked up). */
  sunk: boolean;
  /** When the last roll is over (server time). */
  readyAt: number;
  shot: null | { n: number; roll: Roll };
}

export interface Room extends BaseRoom {
  phase: 'LOBBY' | 'PLAY' | 'OVER';
  settings: Settings;
  /** Which holes are played, in order, and which one we're on. */
  course: number[];
  at: number;
  balls: [Ball, Ball];
  /** Strokes per finished hole, per seat. */
  cards: [number[], number[]];
  nextAt: number | null;
  wins: Record<string, number>;
  readyForNext: string[];
}

export interface PublicState extends PublicBase {
  phase: Room['phase'];
  settings: Settings;
  mySeat: 0 | 1;
  course: number[];
  at: number;
  balls: [Ball, Ball];
  cards: [number[], number[]];
  nextAt: number | null;
  wins: Room['wins'];
  readyForNext: string[];
}

export const mercyOf = (hole: number) => HOLES[hole]!.par + RULES.mercy;
export const totalOf = (card: number[]) => card.reduce((a, b) => a + b, 0);

/** What golfers call it. */
export function wordFor(strokes: number, par: number): string {
  if (strokes === 1) return 'Hole in one! 🤯';
  const d = strokes - par;
  return d <= -2 ? 'Eagle! 🦅' : d === -1 ? 'Birdie! 🐦' : d === 0 ? 'Par 👌' : d === 1 ? 'Bogey 😅' : `+${d} 🙈`;
}

export const SettingsSchema = z.object({ holes: z.union([z.literal(3), z.literal(6), z.literal(9)]) }).partial();
export const PuttSchema = z.object({ angle: z.number().min(-7).max(7), power: z.number().min(0).max(100) });
