import { describe, expect, it } from 'vitest';
import { SONGS, beatOf, lengthOf } from '../../shared';
import { RATE, perform } from '../band';

const rms = (d: Float32Array, from: number, to: number) => {
  let sum = 0;
  const a = Math.round(from * RATE);
  const z = Math.min(d.length, Math.round(to * RATE));
  for (let i = a; i < z; i++) sum += d[i]! ** 2;
  return Math.sqrt(sum / (z - a));
};

describe.each(SONGS)('$name', (song) => {
  const beat = beatOf(song);
  const bar = beat * 4;

  it('is as long as its chart, loud enough, and never clips or breaks', async () => {
    const { left, right } = await perform(song);
    expect(left.length / RATE).toBeGreaterThan(lengthOf(song));
    for (const side of [left, right]) {
      let peak = 0;
      for (const v of side) {
        if (!Number.isFinite(v)) throw new Error('broken sample');
        peak = Math.max(peak, Math.abs(v));
      }
      expect(peak).toBeGreaterThan(0.4);
      expect(peak).toBeLessThan(0.95);
      // No bar after the intro is silent or drowns out the rest.
      for (let n = 2; n < 2 + song.sections.length * 4; n++) {
        const level = rms(side, n * bar, (n + 1) * bar);
        expect(level).toBeGreaterThan(0.06);
        expect(level).toBeLessThan(0.45);
      }
    }
  });

  it('lands its first drum exactly where the chart starts', async () => {
    const { left } = await perform(song);
    const at = 2 * bar;
    expect(rms(left, at, at + 0.03)).toBeGreaterThan(2 * rms(left, at - 0.04, at - 0.005));
  });
});
