// The nine holes, on a 1000×600 lawn. Each is an outline plus whatever is inside it.

export type P = readonly [number, number];
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Hole {
  name: string;
  emoji: string;
  hint: string;
  par: number;
  tee: P;
  cup: P;
  /** Corners of the lawn, in order. */
  outline: P[];
  /** Extra walls, as lines. */
  walls?: [P, P][];
  /** Solid boxes. */
  blocks?: Rect[];
  bumpers?: { x: number; y: number; r: number }[];
  sand?: Rect[];
  ice?: Rect[];
  water?: Rect[];
  /** Slopes push the ball along (units per second²). */
  slopes?: (Rect & { dx: number; dy: number })[];
  /** Roll in at `a`, out at `b`. */
  tunnels?: { a: P; b: P }[];
}

const box = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

export const HOLES: Hole[] = [
  {
    name: 'Good Morning',
    emoji: '🌤️',
    hint: 'Just you, the ball and the cup.',
    par: 2,
    tee: [170, 300],
    cup: [830, 300],
    outline: box(100, 210, 800, 180),
  },
  {
    name: 'Around the Corner',
    emoji: '📐',
    hint: 'The slanted corner is there to bounce off.',
    par: 2,
    tee: [160, 180],
    cup: [820, 460],
    outline: [[100, 100], [800, 100], [900, 200], [900, 520], [740, 520], [740, 260], [100, 260]],
  },
  {
    name: 'Sandwich',
    emoji: '🥪',
    hint: 'Through the sand, or squeeze past it?',
    par: 2,
    tee: [160, 300],
    cup: [840, 300],
    outline: box(100, 130, 800, 340),
    sand: [{ x: 400, y: 130, w: 200, h: 250 }],
  },
  {
    name: 'Five Friends',
    emoji: '🍄',
    hint: 'The mushrooms bounce you back harder than you came.',
    par: 3,
    tee: [160, 300],
    cup: [840, 300],
    outline: box(100, 120, 800, 360),
    bumpers: [
      { x: 400, y: 215, r: 34 },
      { x: 400, y: 385, r: 34 },
      { x: 530, y: 300, r: 34 },
      { x: 660, y: 215, r: 34 },
      { x: 660, y: 385, r: 34 },
    ],
  },
  {
    name: 'Duck Pond',
    emoji: '🦆',
    hint: 'Splash! That costs a stroke, and you go again from where you were.',
    par: 3,
    tee: [160, 300],
    cup: [840, 300],
    outline: box(100, 110, 800, 380),
    water: [{ x: 400, y: 200, w: 200, h: 200 }],
  },
  {
    name: "Mole's Shortcut",
    emoji: '🕳️',
    hint: 'No way around that wall. But what is this hole?',
    par: 3,
    tee: [170, 430],
    cup: [830, 170],
    outline: box(100, 100, 800, 400),
    walls: [[[500, 100], [500, 500]]],
    tunnels: [{ a: [410, 180], b: [590, 420] }],
  },
  {
    name: 'Side Hill',
    emoji: '⛰️',
    hint: 'The hill pushes you down. Aim high.',
    par: 3,
    tee: [160, 200],
    cup: [840, 190],
    outline: box(100, 110, 800, 380),
    walls: [[[680, 110], [680, 320]]],
    slopes: [{ x: 330, y: 110, w: 300, h: 380, dx: 0, dy: 190 }],
  },
  {
    name: 'Ice Rink',
    emoji: '⛸️',
    hint: 'On ice, a gentle tap goes a long way.',
    par: 3,
    tee: [160, 300],
    cup: [850, 300],
    outline: box(100, 110, 800, 380),
    ice: [{ x: 250, y: 110, w: 520, h: 380 }],
    blocks: [
      { x: 390, y: 110, w: 60, h: 220 },
      { x: 580, y: 270, w: 60, h: 220 },
    ],
  },
  {
    name: 'The Long Way Home',
    emoji: '🏡',
    hint: 'Everything at once. Breathe.',
    par: 5,
    tee: [140, 150],
    cup: [860, 450],
    outline: box(80, 80, 840, 440),
    walls: [
      [[80, 225], [760, 225]],
      [[240, 375], [920, 375]],
    ],
    bumpers: [{ x: 850, y: 300, r: 26 }],
    sand: [{ x: 440, y: 225, w: 120, h: 80 }],
    water: [{ x: 480, y: 450, w: 110, h: 70 }],
  },
];
