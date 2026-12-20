import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng } from '@gfc/kit/server';
import { BOARDS, FACES, RULES, findPair, linkPath, type BoardSize, type Cells } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

/** A board from a drawing: letters are faces, dots are empty. */
const draw = (...rows: string[]) => {
  const cells: Cells = [...rows.join('')].map((c, id) => (c === '.' ? null : { id, face: c.charCodeAt(0) }));
  return { cells, w: rows[0]!.length, h: rows.length };
};
const path = (rows: string[], a: number, b: number) => {
  const d = draw(...rows);
  return linkPath(d.cells, d.w, d.h, a, b);
};

function started(size: BoardSize = 'small', slide = false) {
  const ctx = (now = 0) => ({ now, rng: seededRng(now + 1) });
  const room = game.newRoom('ABCD', ctx());
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  game.updateSettings(room, 'pa', { size, slide });
  game.startGame(room, 'pa', ctx());
  const pair = () => findPair(room.cells, room.w, room.h)!.map((i) => room.cells[i]!.id) as [number, number];
  return { room, ctx, pair };
}

describe('links', () => {
  it('run straight, with one turn, or with two', () => {
    expect(path(['aa'], 0, 1)).toEqual([[0, 0], [1, 0]]);
    expect(path(['a..a'], 0, 3)).toHaveLength(2);
    expect(path(['a..', 'xxa'], 0, 5)).toEqual([[0, 0], [2, 0], [2, 1]]);
    expect(path(['xxxx', 'xa.x', 'xx.x', 'xxax', 'xxxx'], 5, 14)).toEqual([[1, 1], [2, 1], [2, 3]]);
  });

  it('can go around the outside of the board', () => {
    expect(path(['axa', 'xxx'], 0, 2)).toEqual([[0, 0], [0, -1], [2, -1], [2, 0]]);
  });

  it("can't turn three times or pass through tiles", () => {
    expect(path(['xxxxx', 'xaxax', 'xxxxx'], 6, 8)).toBeNull();
    expect(path(['xxxxxx', 'xa.xxx', 'xx..xx', 'xxx.ax', 'xxxxxx'], 7, 22)).toBeNull();
  });

  it('look the same from both ends', () => {
    const rng = seededRng(9);
    for (let n = 0; n < 40; n++) {
      const cells: Cells = Array.from({ length: 48 }, (_, id) => (rng() < 0.5 ? { id, face: 0 } : null));
      const full = cells.flatMap((t, i) => (t ? [i] : []));
      const a = full[Math.floor(rng() * full.length)]!;
      const b = full[Math.floor(rng() * full.length)]!;
      expect(!!linkPath(cells, 8, 6, a, b)).toBe(!!linkPath(cells, 8, 6, b, a));
    }
  });
});

describe('the board', () => {
  it.each(Object.keys(BOARDS) as BoardSize[])('%s: every face comes in pairs, and there is a first move', (size) => {
    const [w, h] = BOARDS[size];
    for (let seed = 0; seed < 10; seed++) {
      const cells = game.dealCells(w, h, seededRng(seed));
      expect(cells).toHaveLength(w * h);
      const count = new Map<number, number>();
      for (const t of cells) count.set(t!.face, (count.get(t!.face) ?? 0) + 1);
      expect([...count.values()].every((n) => n % 2 === 0)).toBe(true);
      expect(Math.max(...count.keys())).toBeLessThan(FACES.length);
      expect(findPair(cells, w, h)).not.toBeNull();
    }
    expect(new Set(FACES).size).toBe(FACES.length);
  });

  it('mixes itself when nothing can be linked', () => {
    const d = draw('xyxy', 'yxyx', 'xyxy', 'yxyx');
    const stuck: Cells = d.cells.map((t, i) => ([5, 10].includes(i) ? { id: i, face: 1 } : [6, 9].includes(i) ? { id: i, face: 2 } : t));
    expect(game.unstick(stuck, 4, 4, seededRng(1)).cells.filter(Boolean)).toHaveLength(16);
    const two = draw('xxxxx', 'xaxax', 'xxxxx').cells.map((t, i) => (t && t.face === 120 ? { id: i, face: 1000 + i } : t));
    const r = game.unstick(two, 5, 3, seededRng(1));
    expect(r.mixed).toBe(true);
    expect(findPair(r.cells, 5, 3)).not.toBeNull();
  });

  it('slides tiles down into the gaps', () => {
    const d = draw('ab', '.c', 'd.');
    expect(game.settle(d.cells, 2, 3).map((t) => (t ? String.fromCharCode(t.face) : '.')).join('')).toBe('..abdc');
  });
});

describe('the race', () => {
  it('gives the pair to whoever is first; the other is late, not wrong', () => {
    const { room, ctx, pair } = started();
    const [a, b] = pair();
    expect(() => game.link(room, 'pa', a, b, ctx(10))).toThrow(expect.objectContaining({ code: 'TOO_EARLY' }));
    expect(game.link(room, 'pb', a, b, ctx(4000))).toBe('linked');
    expect(game.link(room, 'pa', a, b, ctx(4001))).toBe('late');
    expect(room.scores).toEqual([0, RULES.pair]);
    expect(room.lockedUntil).toEqual([0, 0]);
    expect(room.links.at(-1)).toMatchObject({ by: 1, points: RULES.pair });
  });

  it('locks you for a moment after a wrong link', () => {
    const { room, ctx } = started();
    const a = room.cells[0]!;
    const b = room.cells.find((t) => t!.face !== a.face)!;
    expect(game.link(room, 'pa', a.id, b.id, ctx(4000))).toBe('wrong');
    expect(() => game.link(room, 'pa', a.id, b.id, ctx(4100))).toThrow(expect.objectContaining({ code: 'LOCKED' }));
    expect(game.link(room, 'pa', a.id, a.id, ctx(6000))).toBe('wrong');
  });

  it('pays more for quick pairs in a row', () => {
    const { room, ctx, pair } = started();
    game.link(room, 'pa', ...pair(), ctx(4000));
    game.link(room, 'pa', ...pair(), ctx(5000));
    expect(room.scores[0]).toBe(RULES.pair * 2 + RULES.quick);
    game.link(room, 'pa', ...pair(), ctx(5000 + RULES.quickMs + 1));
    expect(room.scores[0]).toBe(RULES.pair * 3 + RULES.quick);
  });

  it('hints show a real pair, cost points, and run out', () => {
    const { room, ctx } = started();
    for (let i = 0; i < RULES.hints; i++) {
      const [a, b] = game.hint(room, 'pa', ctx(4000));
      expect(room.cells.find((t) => t?.id === a)!.face).toBe(room.cells.find((t) => t?.id === b)!.face);
    }
    expect(room.scores[0]).toBe(-RULES.hints * RULES.hintCost);
    expect(() => game.hint(room, 'pa', ctx(4000))).toThrow(expect.objectContaining({ code: 'NO_HINTS' }));
    expect(room.hints[1]).toBe(RULES.hints);
  });

  it.each([[false, 'normal'], [true, 'normal'], [true, 'big']] as const)('can always be cleared (sliding %s, %s)', (slide, size) => {
    const { room, ctx, pair } = started(size, slide);
    let now = 4000;
    const total = (room.w * room.h) / 2;
    while (room.phase === 'PLAY') expect(game.link(room, now % 3 ? 'pa' : 'pb', ...pair(), ctx((now += 700)))).toBe('linked');
    expect(room.pairs[0] + room.pairs[1]).toBe(total);
    expect(Object.values(room.wins)).toEqual([1]);
    game.playAgain(room, 'pa', ctx(now));
    game.playAgain(room, 'pb', ctx(now));
    expect(room).toMatchObject({ phase: 'PLAY', scores: [0, 0] });
  });

  it('never sends tokens', () => {
    expect(JSON.stringify(toPublicState(started().room, 'pa', 0))).not.toContain('token-');
  });
});
