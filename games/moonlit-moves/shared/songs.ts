// The songs (written for this game, as data the synthesizer plays) and the step charts
// that go with them. A chart comes from a seed, so the server and both players build the same one.

export type SectionKind = 'steps' | 'combo' | 'echo';
export type Level = 'easy' | 'normal' | 'hard';
/** right, down, left, up */
export type Dir = 1 | 2 | 3 | 4;
export type SongId = 'lanterns' | 'puddles' | 'fireflies' | 'comet';

export interface Song {
  id: SongId;
  name: string;
  emoji: string;
  mood: string;
  bpm: number;
  /** Each is four bars long. */
  sections: SectionKind[];
  /** MIDI note of scale degree 0, and the scale in semitones. */
  root: number;
  scale: number[];
  /** Scale degree each bar's chord is built on, in fours. */
  chords: [number, number, number, number];
  /** One bar in sixteenths: x = hit. */
  kick: string;
  snare: string;
  hat: string;
  /** One bar in sixteenths: a number is a scale step above the chord, '-' holds nothing. */
  bass: string;
  /** Two tunes of two bars in eighths: scale degrees, '-' rests. */
  tunes: [string, string];
  lead: 'triangle' | 'square' | 'sawtooth' | 'sine';
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];

export const SONGS: Song[] = [
  {
    id: 'lanterns',
    name: 'Paper Lantern Street',
    emoji: '🏮',
    mood: 'Warm and easy',
    bpm: 100,
    sections: ['steps', 'combo', 'echo', 'steps', 'combo', 'echo', 'combo'],
    root: 53,
    scale: MAJOR,
    chords: [3, 4, 2, 5],
    kick: 'x-----x-x---x---',
    snare: '----x-------x--x',
    hat: 'x-x-x-x-x-x-x-xx',
    bass: '0--0--4-0---2-4-',
    tunes: ['4-6-5-2---4-2-1-', '7--65-4-2-4---1-'],
    lead: 'triangle',
  },
  {
    id: 'puddles',
    name: 'Neon Puddles',
    emoji: '🌧️',
    mood: 'Late-night groove',
    bpm: 116,
    sections: ['steps', 'combo', 'echo', 'steps', 'combo', 'echo', 'steps', 'combo'],
    root: 50,
    scale: DORIAN,
    chords: [0, 3, 6, 4],
    kick: 'x---x---x---x---',
    snare: '----x-------x---',
    hat: '--x---x---x---x-',
    bass: '0-0---0-4-0--2--',
    tunes: ['0-2-4--3-1-2----', '4-4-6-5-3---2-1-'],
    lead: 'sawtooth',
  },
  {
    id: 'fireflies',
    name: 'Firefly Arcade',
    emoji: '✨',
    mood: 'Bright and bouncy',
    bpm: 130,
    sections: ['steps', 'combo', 'echo', 'steps', 'combo', 'echo', 'steps', 'combo', 'combo'],
    root: 55,
    scale: MAJOR,
    chords: [0, 5, 1, 4],
    kick: 'x---x---x---x-x-',
    snare: '----x-------x---',
    hat: 'x-x-x-x-x-x-x-x-',
    bass: '0-4-0-4-0-4-2-4-',
    tunes: ['2-420-2-5-4-1---', '7-5-4-520-1-2-4-'],
    lead: 'square',
  },
  {
    id: 'comet',
    name: 'Comet Tail',
    emoji: '☄️',
    mood: 'Fast. Hold on.',
    bpm: 148,
    sections: ['steps', 'combo', 'echo', 'steps', 'combo', 'steps', 'echo', 'combo', 'steps', 'combo'],
    root: 52,
    scale: MINOR,
    chords: [0, 5, 2, 6],
    kick: 'x--x--x---x-x---',
    snare: '----x--x-x--x---',
    hat: 'xxx-xxx-xxx-xxx-',
    bass: '0--0--0-4--0--2-',
    tunes: ['0-4-3-4-6-4-2---', '7-6-4-2-3--45---'],
    lead: 'sawtooth',
  },
];

export const songOf = (id: SongId) => SONGS.find((s) => s.id === id)!;
export const INTRO_BARS = 2;
/** Seconds in one beat. */
export const beatOf = (s: Song) => 60 / s.bpm;
export const barsOf = (s: Song) => INTRO_BARS + s.sections.length * 4 + 1;
export const lengthOf = (s: Song) => barsOf(s) * 4 * beatOf(s);

// ---------- charts ----------

/** An arrow to hit on time (`dir`), or a combo to finish on time (`chain`). `beat` counts from the start of the song. */
export interface Note {
  beat: number;
  dir?: Dir;
  chain?: Dir[];
  /** Combos: the beat from which its arrows can be tapped. */
  from?: number;
}

/** One bar for the leader to make up a move, the next for the other to echo it. */
export interface Echo {
  beat: number;
  /** 0 = whoever leads first this song, 1 = the other. */
  turn: 0 | 1;
}

export interface Chart {
  notes: Note[];
  echoes: Echo[];
}

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Chance of a step on the beat and between beats. */
const DENSITY: Record<Level, [number, number]> = { easy: [0.75, 0], normal: [0.88, 0.3], hard: [0.95, 0.62] };
const CHAIN: Record<Level, [number, number]> = { easy: [3, 5], normal: [5, 8], hard: [7, 11] };
/** Comfortable arrows per second in a combo. */
const TAPS: Record<Level, number> = { easy: 2, normal: 3, hard: 4.2 };
/** A combo finishes on this beat of its eight. */
export const FINISH_BEAT = 6;
export const MAX_LEAD: Record<Level, number> = { easy: 4, normal: 6, hard: 8 };

export function buildChart(song: Song, level: Level, seed: number): Chart {
  const rng = seeded(seed);
  const notes: Note[] = [];
  const echoes: Echo[] = [];
  let a = 0;
  let b = 0;
  // Never three of the same arrow in a row.
  const dir = (): Dir => {
    let d = 0;
    do d = 1 + Math.floor(rng() * 4);
    while (d === a && d === b);
    b = a;
    a = d;
    return d as Dir;
  };
  const combos = song.sections.filter((k) => k === 'combo').length * 2;
  let combo = 0;
  song.sections.forEach((kind, n) => {
    const start = (INTRO_BARS + n * 4) * 4;
    if (kind === 'steps') {
      // Two rhythms, arranged A A B A, so it feels like part of the song.
      const heat = 0.75 + (n / song.sections.length) * 0.35;
      const rhythm = () => {
        const slots = Array.from({ length: 8 }, (_, i) => i).filter((i) => rng() < DENSITY[level][i % 2 ? 1 : 0] * heat);
        return slots.length >= 2 ? slots : [0, 4];
      };
      const A = rhythm();
      const B = rhythm();
      [A, A, B, A].forEach((slots, bar) => slots.forEach((i) => notes.push({ beat: start + bar * 4 + i / 2, dir: dir() })));
    } else if (kind === 'combo') {
      for (const from of [start, start + 8]) {
        const [min, max] = CHAIN[level];
        const want = Math.round(min + ((max - min) * combo) / Math.max(1, combos - 1));
        const fits = Math.floor((FINISH_BEAT - 0.5) * beatOf(song) * TAPS[level]);
        const size = Math.max(3, Math.min(want, fits));
        notes.push({ beat: from + FINISH_BEAT, from, chain: Array.from({ length: size }, dir) });
        combo++;
      }
    } else {
      echoes.push({ beat: start, turn: 0 }, { beat: start + 8, turn: 1 });
    }
  });
  return { notes, echoes };
}
