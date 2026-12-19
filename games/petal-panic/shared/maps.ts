// The gardens. Only the top half is written out: the bottom half is the same thing turned
// 180°, so neither side ever has a better start.
//
//   .  floor          #  solid            ?  probably a crate
//   A  first seat     ~  mud (slow)       o  burrow: leads to its twin on the other side
//   < > ^ v  wind: carries seed-bombs along

export const W = 15;
export const H = 11;

export type ThemeId = 'greenhouse' | 'burrow' | 'windmill' | 'marsh' | 'lantern';

export interface Garden {
  id: ThemeId;
  name: string;
  emoji: string;
  hint: string;
  /** Rows 0–4. */
  top: [string, string, string, string, string];
  /** The middle row's left half (7 cells) and its center cell. */
  middle: string;
}

export const GARDENS: Garden[] = [
  {
    id: 'greenhouse',
    name: 'Glass House',
    emoji: '🪴',
    hint: 'Pots and crates everywhere. A good first garden.',
    top: [
      'A..??.???.??.??', //
      '.#?#.?#?#?.#?#?',
      '.??.?.?.?.?.??.',
      '?#?##?.#.?##?#?',
      '??.?..???..?.??',
    ],
    middle: '.#?.#?.?',
  },
  {
    id: 'burrow',
    name: 'Mole Hill',
    emoji: '🕳️',
    hint: 'Hop into a burrow to pop out on the other side.',
    top: [
      'A..?.##?##.?.?o', //
      '..#??.???.??#?.',
      '.??.#?.?.?#.??.',
      '##?.??#.#??.?##',
      '.??#.?...?.#??.',
    ],
    middle: '?.??#..?',
  },
  {
    id: 'windmill',
    name: 'Windy Field',
    emoji: '🌬️',
    hint: 'The wind carries seed-bombs along its arrows. Aim upwind!',
    top: [
      'A..?.??#??.?.??', //
      '.#?.#?.?.?#.?#?',
      '..>>>>>>>>>>>v.',
      '?#?.#.???.#.?v?',
      '???.?.#?#.?.?v?',
    ],
    middle: '?^?#..?.',
  },
  {
    id: 'marsh',
    name: 'Muddy Marsh',
    emoji: '🐸',
    hint: "Mud slows you down, unless it's painted in your color.",
    top: [
      'A..??~~~??.?.??', //
      '.?#?.~#~.?.#?.?',
      '.?.??~~?.??.?#?',
      '??#.?.?.#?~~~??',
      '?.?~~#.?.?~#~.?',
    ],
    middle: '.#?~~?.#',
  },
  {
    id: 'lantern',
    name: 'Lantern Court',
    emoji: '🏮',
    hint: 'Wide open, with few crates. Quick and nasty.',
    top: [
      'A...?..#..?....', //
      '..#....?....#..',
      '...?#.....#?...',
      '?..#...?...#..?',
      '..?...#.#...?..',
    ],
    middle: '#...?..#',
  },
];

const TURN: Record<string, string> = { A: 'B', '>': '<', '<': '>', '^': 'v', v: '^' };
const turned = (s: string) =>
  [...s]
    .reverse()
    .map((c) => TURN[c] ?? c)
    .join('');

/** The whole garden as one W×H string. */
export function layoutOf(g: Garden): string {
  const middle = g.middle + turned(g.middle.slice(0, 7));
  return [...g.top, middle, ...[...g.top].reverse().map(turned)].join('');
}

export const at = (x: number, y: number) => y * W + x;
export const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;
/** The same spot seen from the other side. */
export const mirror = (i: number) => W * H - 1 - i;
export const gardenOf = (id: ThemeId) => GARDENS.find((g) => g.id === id)!;
export const LAYOUTS = Object.fromEntries(GARDENS.map((g) => [g.id, layoutOf(g)])) as Record<ThemeId, string>;
