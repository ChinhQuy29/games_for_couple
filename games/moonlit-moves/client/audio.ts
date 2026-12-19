// Playing sound: the songs (rendered by band.ts before they start, so playback can't stutter
// and can be joined in the middle), the little effects, and each player's own timing.

import { songOf, type Dir, type Song, type SongId } from '../shared';
import { RATE, hz, midiOf, perform } from './band';

const LAG_KEY = 'moonlit:lag';

let ctx: AudioContext | null = null;

/** Call from a click or key press: browsers don't allow sound before one. */
export function wake(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    // No audio here: the game still runs, silently.
  }
  return ctx;
}
export const awake = () => ctx?.state === 'running';

// ---------- timing ----------

/** Measured by the timing test: how late this player's taps land (speakers, headphones, hands). */
export function savedLag(): number | null {
  try {
    const v = localStorage.getItem(LAG_KEY);
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}
export function saveLag(ms: number | null) {
  try {
    if (ms === null) localStorage.removeItem(LAG_KEY);
    else localStorage.setItem(LAG_KEY, String(Math.round(ms)));
  } catch {
    // Not remembered, that's all.
  }
}
/** Milliseconds between the music being played and being heard. */
export const lag = () => savedLag() ?? Math.min(300, (ctx?.outputLatency ?? 0) * 1000);

// ---------- songs ----------

const rendered = new Map<SongId, Promise<AudioBuffer>>();
export function prepare(id: SongId): Promise<AudioBuffer> {
  let r = rendered.get(id);
  if (!r) {
    r = perform(songOf(id), () => new Promise((go) => setTimeout(go))).then(({ left, right }) => {
      const b = new AudioBuffer({ numberOfChannels: 2, length: left.length, sampleRate: RATE });
      b.getChannelData(0).set(left);
      b.getChannelData(1).set(right);
      return b;
    });
    rendered.set(id, r);
    r.catch(() => rendered.delete(id));
  }
  return r;
}

/** Plays a rendered song so that its second 0 falls at `zero` (performance.now time). Returns a stop function. */
export function playAt(buffer: AudioBuffer, zero: number, secs?: number): () => void {
  const a = wake();
  if (!a) return () => undefined;
  const g = a.createGain();
  g.connect(a.destination);
  let src: AudioBufferSourceNode | null = null;
  let stopped = false;
  const begin = () => {
    if (stopped || src) return;
    src = a.createBufferSource();
    src.buffer = buffer;
    src.connect(g);
    const into = (performance.now() - zero) / 1000;
    if (into < 0) src.start(a.currentTime - into);
    else src.start(a.currentTime, into);
    if (secs) {
      g.gain.setValueAtTime(1, a.currentTime + secs - 0.6);
      g.gain.linearRampToValueAtTime(0, a.currentTime + secs);
      src.stop(a.currentTime + secs);
    }
  };
  // While sound is still blocked its clock stands still, so wait: starting now would play late.
  if (a.state === 'running') begin();
  else a.addEventListener('statechange', () => a.state === 'running' && begin());
  return () => {
    stopped = true;
    src?.stop();
  };
}

// ---------- effects ----------

function tone(at: number, secs: number, freq: number, type: OscillatorType, vol: number) {
  const a = ctx!;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0008, at + secs);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + secs);
}

/** A note in the song's key for each arrow, so made-up moves sound like part of it. */
export function pluck(s: Song, dir: Dir) {
  if (ctx && awake()) tone(ctx.currentTime, 0.28, hz(midiOf(s, [4, 0, 2, 7][dir - 1]!, 1)), 'triangle', 0.16);
}
export function thud() {
  if (ctx && awake()) tone(ctx.currentTime, 0.12, 100, 'triangle', 0.14);
}
export function sparkle(s: Song) {
  if (!ctx || !awake()) return;
  const now = ctx.currentTime;
  [0, 2, 4, 7].forEach((d, i) => tone(now + i * 0.05, 0.3, hz(midiOf(s, d, 2)), 'triangle', 0.1));
}

/** Even ticks for the timing test. Returns when the first one falls (performance.now time). */
export function metronome(count: number, gap: number): number {
  const lead = 600;
  const a = wake();
  if (a) for (let i = 0; i < count; i++) tone(a.currentTime + (lead + i * gap) / 1000, 0.09, i % 4 ? 880 : 1320, 'square', 0.1);
  return performance.now() + lead;
}
