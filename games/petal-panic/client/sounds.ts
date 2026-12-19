// Little synthesized sounds (no files). Browsers only allow audio after a click or a key,
// so the context is made on the first sound after one.

import type { Sound } from '../shared';

const KEY = 'petal:muted';
let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem(KEY) === '1';
} catch {
  // Private window: just start with the sound on.
}

export const isMuted = () => muted;
export function setMuted(v: boolean) {
  muted = v;
  try {
    localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    // Not remembered, that's all.
  }
}

function tone(a: AudioContext, from: number, to: number, secs: number, type: OscillatorType, vol: number, delay = 0) {
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + secs);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + secs);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + secs);
}

function puff(a: AudioContext, secs: number, vol: number) {
  const buf = a.createBuffer(1, a.sampleRate * secs, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 900;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

export function play(k: Sound) {
  if (muted || !navigator.userActivation?.hasBeenActive) return;
  ctx ??= new AudioContext();
  const a = ctx;
  if (a.state === 'suspended') void a.resume();
  switch (k) {
    case 'plant':
      return tone(a, 300, 190, 0.12, 'triangle', 0.16);
    case 'burst':
      puff(a, 0.35, 0.4);
      return tone(a, 170, 55, 0.28, 'sine', 0.28);
    case 'item':
      tone(a, 660, 680, 0.09, 'triangle', 0.13);
      return tone(a, 990, 1010, 0.14, 'triangle', 0.13, 0.08);
    case 'hurt':
      return tone(a, 520, 130, 0.32, 'sawtooth', 0.09);
    case 'block':
      return tone(a, 880, 440, 0.16, 'square', 0.05);
    case 'kick':
      return tone(a, 140, 320, 0.1, 'square', 0.06);
    case 'burrow':
      return tone(a, 240, 720, 0.2, 'sine', 0.1);
    case 'bloom':
      return [523, 659, 784].forEach((f, i) => tone(a, f, f * 1.01, 0.2, 'triangle', 0.13, i * 0.11));
    case 'end':
      return [392, 523, 494, 784].forEach((f, i) => tone(a, f, f * 1.01, 0.26, 'triangle', 0.14, i * 0.15));
  }
}
