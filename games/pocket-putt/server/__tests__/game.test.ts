import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng } from '@gfc/kit/server';
import { BALL, HOLES, RULES, mercyOf, roll, rollMs, wallsOf, wordFor, type Hole, type P } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

/** Is a point inside the hole's outline? */
function inside(h: Hole, [x, y]: P) {
  let odd = false;
  h.outline.forEach(([ax, ay], i) => {
    const [bx, by] = h.outline[(i + 1) % h.outline.length]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  });
  return odd;
}

/** The fewest strokes a patient player finds, trying many putts from a spread of spots. Any way it finds is proof. */
function fewest(h: Hole, limit: number): number {
  let spots: P[] = [h.tee];
  const seen = new Set<string>();
  for (let n = 1; n <= limit; n++) {
    const then: P[] = [];
    for (const s of spots)
      for (let a = 0; a < 72; a++)
        for (let p = 4; p <= 100; p += 8) {
          const r = roll(h, s, (a / 72) * Math.PI * 2, p);
          if (r.end === 'cup') return n;
          if (r.end === 'water') continue;
          const q = r.pts.slice(-2) as [number, number];
          const key = `${Math.round(q[0] / 45)},${Math.round(q[1] / 45)}`;
          if (!seen.has(key)) {
            seen.add(key);
            then.push(q);
          }
        }
    // An even sample is plenty, and much quicker than every spot on the lawn.
    const gap = Math.max(1, then.length / 30);
    spots = Array.from({ length: Math.min(30, then.length) }, (_, i) => then[Math.floor(i * gap)]!);
  }
  return Infinity;
}

function started(holes: 3 | 6 | 9 = 3) {
  let now = 0;
  const rng = seededRng(4);
  const ctx = () => ({ now, rng });
  const room = game.newRoom('ABCD', ctx());
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  game.updateSettings(room, 'pa', { holes });
  game.startGame(room, 'pa', ctx());
  return { room, ctx, skipTo: (t: number) => (now = t) };
}

describe.each(HOLES.map((h) => [h.name, h] as const))('%s', (_name, h) => {
  it('has its tee and cup on clear grass', () => {
    for (const p of [h.tee, h.cup]) {
      expect(inside(h, p)).toBe(true);
      for (const [a, b] of wallsOf(h)) {
        const d = [b[0] - a[0], b[1] - a[1]] as const;
        const q = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)));
        expect(Math.hypot(p[0] - a[0] - d[0] * q, p[1] - a[1] - d[1] * q)).toBeGreaterThan(BALL * 2);
      }
    }
  });

  it('can be done in par', () => {
    expect(fewest(h, h.par)).toBeLessThanOrEqual(h.par);
  }, 60_000);

  it('never lets a ball out, whatever you do', () => {
    const rng = seededRng(h.par * 17);
    let spot: P = h.tee;
    for (let i = 0; i < 250; i++) {
      const r = roll(h, spot, rng() * Math.PI * 2, rng() * 100);
      const out = r.pts.findIndex((_, k) => k % 2 === 0 && !inside(h, [r.pts[k]!, r.pts[k + 1]!]));
      expect(out).toBe(-1);
      expect(rollMs(r)).toBeLessThan(15_000);
      spot = r.end === 'stop' ? (r.pts.slice(-2) as [number, number]) : h.tee;
    }
  });
});

describe('rolling', () => {
  const lawn: Hole = { name: '', emoji: '', hint: '', par: 1, tee: [100, 300], cup: [900, 80], outline: [[20, 20], [980, 20], [980, 580], [20, 580]] };
  const far = (h: Hole) => roll(h, [100, 300], 0, 35).pts.at(-2)!;
  it('goes shorter in sand, longer on ice', () => {
    const all = { x: 0, y: 0, w: 1000, h: 600 };
    expect(far({ ...lawn, sand: [all] })).toBeLessThan(far(lawn) - 100);
    expect(roll({ ...lawn, ice: [all] }, [100, 300], 0, 20).pts.at(-2)!).toBeGreaterThan(roll(lawn, [100, 300], 0, 20).pts.at(-2)! + 100);
  });
  it('jumps the cup when it goes too fast', () => {
    const h = { ...lawn, cup: [400, 300] as const };
    expect(roll(h, [100, 300], 0, 40).end).toBe('cup');
    const fast = roll(h, [370, 300], 0, 100);
    expect(Math.max(...fast.pts.filter((_, i) => i % 2 === 0))).toBeGreaterThan(700);
  });
});

describe('a round', () => {
  it('lets both putt at their own pace, one roll at a time', () => {
    const { room, ctx, skipTo } = started();
    game.putt(room, 'pa', 0, 10, ctx());
    expect(() => game.putt(room, 'pa', 0, 10, ctx())).toThrow(expect.objectContaining({ code: 'ROLLING' }));
    game.putt(room, 'pb', 0, 10, ctx());
    skipTo(room.balls[0].readyAt);
    game.putt(room, 'pa', 0, 10, ctx());
    expect(room.balls.map((b) => b.strokes)).toEqual([2, 1]);
  });

  it('a splash costs an extra stroke and goes back', () => {
    const { room, ctx } = started();
    room.course = [4];
    const [x, y] = HOLES[4]!.tee;
    Object.assign(room.balls[0], { x, y });
    game.putt(room, 'pa', 0, 45, ctx());
    expect(room.balls[0].shot!.roll.end).toBe('water');
    expect(room.balls[0]).toMatchObject({ strokes: 2, x, y, done: false });
  });

  it('picks the ball up after too many strokes, and moves on when both are done', () => {
    const { room, ctx, skipTo } = started();
    const hole = room.course[0]!;
    let now = 0;
    for (let i = 0; i < 50 && room.nextAt === null; i++) {
      for (const [seat, id] of ['pa', 'pb'].entries()) if (!room.balls[seat]!.done) game.putt(room, id, Math.PI, 1, ctx());
      skipTo((now += 20_000));
    }
    expect(room.balls.map((b) => b.strokes)).toEqual([mercyOf(hole), mercyOf(hole)]);
    skipTo(room.nextAt! + 1);
    expect(game.tick(room, ctx())).toBe(true);
    expect(room.at).toBe(1);
    expect(room.cards).toEqual([[mercyOf(hole)], [mercyOf(hole)]]);
    expect(room.balls[0]).toMatchObject({ strokes: 0, x: HOLES[room.course[1]!]!.tee[0] });
  });

  it('fewest strokes wins', () => {
    const { room, ctx, skipTo } = started();
    room.at = 2;
    room.cards = [[2, 3], [3, 3]];
    room.balls.forEach((b) => Object.assign(b, { strokes: 2, done: true }));
    room.nextAt = 100 + RULES.restMs;
    skipTo(room.nextAt);
    game.tick(room, ctx());
    expect(room).toMatchObject({ phase: 'OVER', wins: { pa: 1 } });
    game.playAgain(room, 'pa', ctx());
    game.playAgain(room, 'pb', ctx());
    expect(room).toMatchObject({ phase: 'PLAY', at: 0, cards: [[], []] });
    expect(new Set(room.course).size).toBe(3);
    expect(JSON.stringify(toPublicState(room, 'pa', 0))).not.toContain('token-');
  });

  it('knows its golf words', () => {
    expect([1, 2, 3, 4, 6].map((s) => wordFor(s, 4)[0])).toEqual(['H', 'E', 'B', 'P', '+']);
  });
});
