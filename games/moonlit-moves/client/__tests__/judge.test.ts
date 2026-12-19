import { describe, expect, it } from 'vitest';
import { SONGS, WINDOW, buildChart, type Dir } from '../../shared';
import { Judge, type Feedback } from '../judge';

function setup(seat: 0 | 1 = 0, startAt = -1000) {
  const song = SONGS[1]!;
  const chart = buildChart(song, 'normal', 3);
  const sent: [string, Record<string, number | null>][] = [];
  const shown: Feedback[] = [];
  const judge = new Judge(song, chart, seat, 0, startAt, (e, p) => sent.push([e, p as Record<string, number | null>]), (f) => shown.push(f));
  return { song, chart, judge, sent, shown, ms: judge.beat };
}
const other = (d: Dir) => ((d % 4) + 1) as Dir;

describe('judge', () => {
  it('a flawless dancer gets every note perfect', () => {
    const { chart, judge, sent, ms } = setup();
    for (const n of chart.notes) {
      if (n.chain) {
        n.chain.forEach((d, i) => judge.press(d, (n.from! + i * 0.4) * ms));
        judge.finish(n.beat * ms + 10);
      } else judge.press(n.dir!, n.beat * ms + 10);
      judge.update(n.beat * ms + 11);
    }
    expect(sent).toEqual(chart.notes.map((_, i) => ['note', { i, off: 10 }]));
    expect(judge.targets.every((t) => t.grade === 'perfect')).toBe(true);
  });

  it('the wrong arrow misses, a press at nothing is free, and a passed note is missed once', () => {
    const { chart, judge, sent, ms } = setup();
    const n = chart.notes[0]!;
    judge.press(n.dir!, n.beat * ms - WINDOW.good - 50);
    expect(sent).toEqual([]);
    judge.press(other(n.dir!), n.beat * ms);
    judge.update(n.beat * ms + 500);
    expect(sent.filter(([, p]) => p.i === 0)).toEqual([['note', { i: 0, off: null }]]);
  });

  it('a slip starts the combo over; finishing needs the whole chain', () => {
    const { chart, judge, sent, ms } = setup();
    const i = chart.notes.findIndex((n) => n.chain);
    const n = chart.notes[i]!;
    const chain = n.chain!;
    judge.press(chain[0]!, n.from! * ms + 200);
    judge.press(chain[1]!, n.from! * ms + 300);
    expect(judge.linked).toBe(2);
    judge.press(other(chain[2]!) === chain[0] ? other(other(chain[2]!)) : other(chain[2]!), n.from! * ms + 400);
    expect(judge.linked).toBeLessThan(2);
    judge.finish(n.beat * ms - 600);
    expect(sent.some(([, p]) => p.i === i)).toBe(false);
    judge.finish(n.beat * ms);
    expect(sent.at(-1)).toEqual(['note', { i, off: null }]);
  });

  it('leading snaps to eighths, once per slot', () => {
    const { chart, judge, sent, ms } = setup(0);
    const { beat } = chart.echoes[0]!;
    judge.press(2, (beat + 1) * ms + 30);
    judge.press(3, (beat + 1) * ms + 60);
    judge.press(4, (beat + 2.5) * ms - 20);
    expect(sent).toEqual([
      ['lead', { e: 0, slot: 2, dir: 2, off: 30 }],
      ['lead', { e: 0, slot: 5, dir: 4, off: -20 }],
    ]);
  });

  it('the follower echoes a bar later; the leader gets nothing to echo', () => {
    const leads = { 0: [{ slot: 5, dir: 4 as Dir }, { slot: 2, dir: 2 as Dir }] };
    const { chart, judge, sent, ms } = setup(1);
    const { beat } = chart.echoes[0]!;
    judge.setLeads(leads);
    judge.setLeads(leads);
    judge.press(2, (beat + 5) * ms);
    judge.press(4, (beat + 6.5) * ms + 100);
    expect(sent).toEqual([
      ['echo', { e: 0, slot: 2, off: 0 }],
      ['echo', { e: 0, slot: 5, off: 100 }],
    ]);
    const leader = setup(0);
    leader.judge.setLeads(leads);
    expect(leader.judge.targets.some((t) => t.echo)).toBe(false);
  });

  it('coming back mid-song leaves the past alone', () => {
    const { chart, judge, sent, ms } = setup(0, 40 * 500);
    judge.update(40 * 500);
    expect(sent).toEqual([]);
    expect(judge.targets.length).toBe(chart.notes.filter((n) => n.beat * ms > 20_000).length);
  });
});
