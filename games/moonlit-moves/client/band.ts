// The band: turns a song's data into sound, sample by sample. Doing it here instead of with
// browser audio nodes makes it some fifty times faster (thousands of scheduled nodes are very
// slow to render), and lets the tests listen in.

import { FINISH_BEAT, INTRO_BARS, barsOf, beatOf, lengthOf, seeded, type Song } from '../shared';

export const RATE = 32000;
const TAIL = 1.5;

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export const midiOf = (s: Song, degree: number, octave = 0) => s.root + 12 * (octave + Math.floor(degree / 7)) + s.scale[((degree % 7) + 7) % 7]!;

interface Voice {
  type: OscillatorType;
  vol: number;
  /** Low-pass cutoff. */
  cut?: number;
  attack?: number;
  /** -1 left … 1 right */
  pan?: number;
  detune?: number;
  /** Share sent to the echo. */
  wet?: number;
}

/** Rounds off a jump in a saw or square wave, so high notes don't whistle. */
function smooth(phase: number, step: number): number {
  if (phase < step) {
    const x = phase / step;
    return x + x - x * x - 1;
  }
  if (phase > 1 - step) {
    const x = (phase - 1) / step;
    return x * x + x + x + 1;
  }
  return 0;
}

class Mixer {
  readonly left: Float32Array;
  readonly right: Float32Array;
  private send: Float32Array;
  private noise: Float32Array;

  constructor(secs: number) {
    const n = Math.ceil(secs * RATE);
    this.left = new Float32Array(n);
    this.right = new Float32Array(n);
    this.send = new Float32Array(n);
    const rng = seeded(11);
    this.noise = Float32Array.from({ length: RATE }, () => rng() * 2 - 1);
  }

  tone(at: number, secs: number, freq: number, v: Voice) {
    const start = Math.round(at * RATE);
    const n = Math.min(Math.round(secs * RATE), this.left.length - start);
    const step = (freq * 2 ** ((v.detune ?? 0) / 1200)) / RATE;
    const up = Math.max(1, Math.round((v.attack ?? 0.005) * RATE));
    const fade = Math.exp(Math.log(0.004) / Math.max(1, n - up));
    const k = v.cut ? 1 - Math.exp((-2 * Math.PI * v.cut) / RATE) : 1;
    const gl = Math.cos((((v.pan ?? 0) + 1) * Math.PI) / 4) * Math.SQRT2;
    const gr = Math.sin((((v.pan ?? 0) + 1) * Math.PI) / 4) * Math.SQRT2;
    const wet = v.wet ?? 0;
    let phase = 0;
    let env = 1;
    let a = 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      let w: number;
      if (v.type === 'sine') w = Math.sin(phase * 2 * Math.PI);
      else if (v.type === 'triangle') w = 1 - 4 * Math.abs(Math.round(phase - 0.25) - (phase - 0.25));
      else if (v.type === 'sawtooth') w = 2 * phase - 1 - smooth(phase, step);
      else w = (phase < 0.5 ? 1 : -1) + smooth(phase, step) - smooth((phase + 0.5) % 1, step);
      a += (w - a) * k;
      b += (a - b) * k;
      if (i > up) env *= fade;
      // A few ms at the very end keep it from clicking.
      const out = b * v.vol * (i < up ? i / up : env) * Math.min(1, (n - i) / 100);
      this.left[start + i]! += out * gl;
      this.right[start + i]! += out * gr;
      this.send[start + i]! += out * wet;
      phase += step;
      if (phase >= 1) phase -= 1;
    }
  }

  /** Filtered noise: everything above `low`, or a band up to `high`. */
  hiss(at: number, secs: number, vol: number, low: number, high?: number) {
    const start = Math.round(at * RATE);
    const n = Math.min(Math.round(secs * RATE), this.left.length - start);
    const kl = 1 - Math.exp((-2 * Math.PI * low) / RATE);
    const kh = high ? 1 - Math.exp((-2 * Math.PI * high) / RATE) : 1;
    const fade = Math.exp(Math.log(0.004) / n);
    let env = vol;
    let under = 0;
    let over = 0;
    for (let i = 0; i < n; i++) {
      over += (this.noise[(start * 3 + i) % RATE]! - over) * kh;
      under += (over - under) * kl;
      const out = (over - under) * env;
      env *= fade;
      this.left[start + i]! += out;
      this.right[start + i]! += out;
    }
  }

  kick(at: number, vol: number) {
    const start = Math.round(at * RATE);
    const n = Math.min(Math.round(0.26 * RATE), this.left.length - start);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      phase += (46 + 120 * Math.exp(-t * 34)) / RATE;
      const out = Math.sin(phase * 2 * Math.PI) * vol * Math.exp(-t * 15) * Math.min(1, (n - i) / 200);
      this.left[start + i]! += out;
      this.right[start + i]! += out;
    }
  }

  /** Adds the echo, then evens out the level with a soft ceiling. */
  finish(delay: number) {
    const d = Math.round(delay * RATE);
    const { left, right, send } = this;
    for (let i = d; i < send.length; i++) {
      send[i]! += send[i - d]! * 0.32;
      left[i]! += send[i - d]! * 0.26;
      right[i]! += send[i - d]! * 0.2;
    }
    for (const side of [left, right]) for (let i = 0; i < side.length; i++) side[i] = Math.tanh(side[i]! * 1.15) * 0.82;
  }
}

/** Writes one bar of a song. */
function playBar(m: Mixer, s: Song, bar: number) {
  const beat = beatOf(s);
  const six = beat / 4;
  const t0 = bar * 4 * beat;
  const n = bar - INTRO_BARS;
  const kind = n < 0 ? 'intro' : (s.sections[Math.floor(n / 4)] ?? 'outro');
  const root = s.chords[((n % 4) + 4) % 4]!;
  const late = n / (s.sections.length * 4) > 0.5;

  if (kind === 'outro') {
    for (const d of [0, 2, 4, 7]) m.tone(t0, 2.2, hz(midiOf(s, s.chords[0] + d)), { type: 'triangle', vol: 0.13, cut: 2600, wet: 1 });
    m.tone(t0, 1.6, hz(midiOf(s, s.chords[0], -2)), { type: 'triangle', vol: 0.3 });
    m.kick(t0, 0.8);
    m.hiss(t0, 1.4, 0.16, 5000);
    return;
  }
  // Chords: long ones under the steps, short stabs under combos.
  const combo = kind === 'combo';
  for (const at of combo ? [0, 6, 10] : [0])
    [0, 2, 4, 6].forEach((d, i) =>
      m.tone(t0 + at * six, combo ? six * 2.5 : beat * 3.9, hz(midiOf(s, root + d)), {
        type: 'sawtooth',
        vol: combo ? 0.06 : 0.07,
        cut: combo ? 2000 : 900 + (late ? 450 : 0),
        attack: combo ? 0.01 : 0.12,
        pan: (i - 1.5) * 0.4,
        detune: i % 2 ? 6 : -6,
        wet: 0.6,
      }),
    );
  if (kind === 'intro') {
    // Ticks, then a count of four.
    for (let i = 0; i < 4; i++) {
      m.hiss(t0 + i * beat, 0.05, 0.2, 7000);
      if (bar === INTRO_BARS - 1) m.tone(t0 + i * beat, 0.13, i === 3 ? 1320 : 880, { type: 'square', vol: 0.12, cut: 4000 });
    }
    return;
  }
  for (let i = 0; i < 16; i++) {
    const t = t0 + i * six;
    if (s.kick[i] === 'x') m.kick(t, 0.8);
    if (s.snare[i] === 'x' && !(kind === 'echo' && i % 4)) {
      m.hiss(t, 0.17, 0.55, 900, 5000);
      m.tone(t, 0.1, 190, { type: 'triangle', vol: 0.2 });
    }
    if (s.hat[i] === 'x') m.hiss(t, i % 4 === 2 ? 0.08 : 0.04, kind === 'echo' ? 0.09 : 0.15, 7000);
    const b = s.bass[i]!;
    if (b !== '-') m.tone(t, six * 1.9, hz(midiOf(s, root + Number(b), -2)), { type: 'sawtooth', vol: 0.34, cut: 480 });
  }
  if (kind === 'steps') {
    // The tunes take turns; each is two bars long.
    const tune = s.tunes[Math.floor((n % 4) / 2) as 0 | 1]!;
    for (let i = 0; i < 8; i++) {
      const d = tune[(n % 2) * 8 + i]!;
      if (d === '-') continue;
      const freq = hz(midiOf(s, Number(d), 1));
      m.tone(t0 + (i * beat) / 2, beat * 0.65, freq, { type: s.lead, vol: s.lead === 'triangle' ? 0.24 : 0.12, cut: 3200, pan: 0.12, wet: 0.9 });
      if (late) m.tone(t0 + (i * beat) / 2, beat * 0.4, freq * 2, { type: 'sine', vol: 0.05, pan: -0.3, wet: 0.5 });
    }
  }
  if (combo) {
    // Climbing toward the finish, then a splash on it.
    const second = n % 2 === 1;
    const stop = second ? (FINISH_BEAT - 4) * 4 : 16;
    for (let i = 0; i < stop; i += 2) {
      const climb = (second ? 8 : 0) + i / 2;
      m.tone(t0 + i * six, six * 1.6, hz(midiOf(s, root + [0, 2, 4, 2][(i / 2) % 4]! + Math.floor(climb / 4), 1)), {
        type: 'square',
        vol: 0.055 + climb * 0.003,
        cut: 1500 + climb * 140,
        pan: i % 4 ? 0.4 : -0.4,
        wet: 0.6,
      });
    }
    if (second) {
      const t = t0 + (FINISH_BEAT - 4) * beat;
      m.hiss(t, 0.9, 0.2, 4500);
      for (const d of [0, 2, 4]) m.tone(t, 0.7, hz(midiOf(s, root + d, 1)), { type: 'triangle', vol: 0.12, wet: 1 });
    }
  }
  if (kind === 'echo' && n % 2 === 0) {
    // A question mark of a phrase: your turn!
    m.tone(t0, beat, hz(midiOf(s, root + 4, 1)), { type: 'sine', vol: 0.1, wet: 1 });
    m.tone(t0 + beat / 2, beat, hz(midiOf(s, root + 6, 1)), { type: 'sine', vol: 0.1, wet: 1 });
  }
}

/** Renders a song; `breathe` is awaited now and then, so the page stays alive meanwhile. */
export async function perform(s: Song, breathe: () => Promise<void> = async () => undefined): Promise<{ left: Float32Array; right: Float32Array }> {
  const m = new Mixer(lengthOf(s) + TAIL);
  for (let bar = 0; bar < barsOf(s); bar++) {
    playBar(m, s, bar);
    if (bar % 4 === 3) await breathe();
  }
  m.finish(beatOf(s) * 0.75);
  return m;
}
