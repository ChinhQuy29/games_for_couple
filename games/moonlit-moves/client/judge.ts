// Decides what each key press hits. It runs on the player's own device, against the music
// they hear; times are in milliseconds from the start of the song.

import { WINDOW, beatOf, gradeOf, leaderOf, type Chart, type Dir, type Grade, type LeadStep, type Song } from '../shared';

export interface Feedback {
  kind: 'step' | 'finish' | 'miss' | 'link' | 'slip' | 'lead';
  dir: Dir;
  grade?: Grade;
}

export type Send = (event: 'note' | 'lead' | 'echo', payload: object) => void;

/** A thing to hit on time: a step (or combo finish) from the chart, or an echo of a made-up step. */
export interface Target {
  key: string;
  at: number;
  dir?: Dir;
  chain?: Dir[];
  from?: number;
  grade?: Grade;
  /** Echo and slot, for echoed steps. */
  echo?: [number, number];
}

export class Judge {
  readonly beat: number;
  targets: Target[];
  /** Arrows of the current combo tapped so far. */
  linked = 0;
  private combo = '';
  private led = new Set<string>();

  constructor(
    song: Song,
    private chart: Chart,
    private seat: 0 | 1,
    private firstLead: 0 | 1,
    /** Where we came in: anything before this is gone (after a reload). */
    startAt: number,
    private send: Send,
    private show: (f: Feedback) => void,
  ) {
    this.beat = beatOf(song) * 1000;
    this.targets = chart.notes
      .map((n, i) => ({ key: String(i), at: n.beat * this.beat, dir: n.dir, chain: n.chain, from: n.from === undefined ? undefined : n.from * this.beat }))
      .filter((t) => t.at > startAt);
    this.startAt = startAt;
  }
  private startAt: number;

  /** The partner's (or my own) made-up steps, as the server has them. */
  setLeads(leads: Record<number, LeadStep[]>) {
    this.chart.echoes.forEach((e, n) => {
      if (leaderOf(this.firstLead, e.turn) === this.seat) return;
      for (const s of leads[n] ?? []) {
        const key = `${n}:${s.slot}`;
        const at = (e.beat + 4 + s.slot / 2) * this.beat;
        if (at <= this.startAt || this.targets.some((t) => t.key === key)) continue;
        this.targets.push({ key, at, dir: s.dir, echo: [n, s.slot] });
        this.targets.sort((a, b) => a.at - b.at);
      }
    });
  }

  /** The combo being tapped out right now, if any. */
  current(t: number): Target | undefined {
    const c = this.targets.find((x) => x.chain && !x.grade && t >= x.from! - this.beat / 2 && t <= x.at + WINDOW.good);
    if (c && c.key !== this.combo) {
      this.combo = c.key;
      this.linked = 0;
    }
    return c;
  }

  /** The bar I'm leading right now, if any. */
  leading(t: number): number {
    return this.chart.echoes.findIndex((e) => leaderOf(this.firstLead, e.turn) === this.seat && t >= (e.beat - 0.25) * this.beat && t < (e.beat + 3.75) * this.beat);
  }

  private judge(x: Target, off: number | null) {
    const grade = (x.grade = gradeOf(off));
    const sent = off === null ? null : Math.round(off);
    if (x.echo) this.send('echo', { e: x.echo[0], slot: x.echo[1], off: sent });
    else this.send('note', { i: Number(x.key), off: sent });
    this.show({ kind: grade === 'miss' ? 'miss' : x.chain ? 'finish' : 'step', dir: x.dir ?? x.chain!.at(-1)!, grade });
  }

  press(dir: Dir, t: number) {
    const near = this.targets.filter((x) => !x.chain && !x.grade && Math.abs(t - x.at) <= WINDOW.good);
    if (near.length) {
      // Steps can be close together: prefer the one this arrow is for.
      const x = near.find((n) => n.dir === dir) ?? near[0]!;
      return this.judge(x, x.dir === dir ? t - x.at : null);
    }
    const e = this.leading(t);
    if (e >= 0) {
      const slot = Math.min(7, Math.max(0, Math.round((t / this.beat - this.chart.echoes[e]!.beat) * 2)));
      const off = t - (this.chart.echoes[e]!.beat + slot / 2) * this.beat;
      const key = `${e}:${slot}`;
      if (Math.abs(off) > WINDOW.good || this.led.has(key)) return;
      this.led.add(key);
      this.send('lead', { e, slot, dir, off: Math.round(off) });
      return this.show({ kind: 'lead', dir, grade: gradeOf(off) });
    }
    const c = this.current(t);
    if (!c || this.linked >= c.chain!.length) return;
    if (c.chain![this.linked] === dir) {
      this.linked++;
      this.show({ kind: 'link', dir });
    } else {
      this.linked = c.chain![0] === dir ? 1 : 0;
      this.show({ kind: 'slip', dir });
    }
  }

  /** Space: finish the combo. Far from the beat it does nothing. */
  finish(t: number) {
    const c = this.current(t);
    if (!c || Math.abs(t - c.at) > WINDOW.good) return;
    this.judge(c, this.linked >= c.chain!.length ? t - c.at : null);
  }

  /** Anything that has gone by is missed. */
  update(t: number) {
    this.current(t);
    for (const x of this.targets) if (!x.grade && t > x.at + WINDOW.good) this.judge(x, null);
  }
}
