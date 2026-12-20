import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng, shuffle } from '@gfc/kit/server';
import { SIZES, across, around, boxesBy, countOf, lineAt, lineCount, upright, type Size } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

function started(size: Size = 3) {
  const ctx = { now: 0, rng: seededRng(1) };
  const room = game.newRoom('ABCD', ctx);
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  room.first = 'host';
  game.updateSettings(room, 'pa', { size });
  game.startGame(room, 'pa', ctx);
  return room;
}

describe('the grid', () => {
  it.each(SIZES)('lines and boxes agree with each other at %s', (n) => {
    for (let i = 0; i < lineCount(n); i++) {
      const l = lineAt(n, i);
      expect(l.tall ? upright(n, l.x, l.y) : across(n, l.x, l.y)).toBe(i);
      const boxes = boxesBy(n, i);
      expect([1, 2]).toContain(boxes.length);
      for (const b of boxes) expect(around(n, b)).toContain(i);
    }
    // Each box's four lines name it back, and nothing else does.
    for (let b = 0; b < n * n; b++) expect(Array.from({ length: lineCount(n) }, (_, i) => i).filter((i) => boxesBy(n, i).includes(b)).sort()).toEqual(around(n, b).sort());
  });
});

describe('playing', () => {
  it('takes turns, once per line', () => {
    const room = started();
    expect(() => game.draw(room, 'pb', 0)).toThrow(expect.objectContaining({ code: 'NOT_YOUR_TURN' }));
    game.draw(room, 'pa', 0);
    expect(room.turn).toBe(1);
    expect(() => game.draw(room, 'pb', 0)).toThrow(expect.objectContaining({ code: 'DRAWN' }));
  });

  it('closing a box wins it and another go; one line can close two', () => {
    const room = started();
    const shared = upright(3, 1, 0);
    const rest = [...new Set([...around(3, 0), ...around(3, 1)])].filter((l) => l !== shared);
    expect(rest).toHaveLength(6);
    rest.forEach((l, i) => game.draw(room, i % 2 ? 'pb' : 'pa', l));
    expect(room.turn).toBe(0);
    expect(game.draw(room, 'pa', shared)).toBe(2);
    expect(room.boxes.slice(0, 2)).toEqual([0, 0]);
    expect(room.turn).toBe(0);
  });

  it.each(SIZES)('random games at %s fill every box', (size) => {
    for (let seed = 1; seed < 20; seed++) {
      const room = started(size);
      for (const l of shuffle(Array.from({ length: lineCount(size) }, (_, i) => i), seededRng(seed))) game.draw(room, room.turn ? 'pb' : 'pa', l);
      expect(room.phase).toBe('OVER');
      const [a, b] = countOf(room.boxes);
      expect(a + b).toBe(size * size);
      expect(Object.keys(room.wins)).toEqual(a === b ? [] : [a > b ? 'pa' : 'pb']);
    }
  });

  it('then the loser starts', () => {
    const room = started();
    for (let l = 0; l < lineCount(3); l++) game.draw(room, room.turn ? 'pb' : 'pa', l);
    const loser = room.wins.pa ? 1 : 0;
    game.playAgain(room, 'pa');
    game.playAgain(room, 'pb');
    expect(room).toMatchObject({ phase: 'PLAY', turn: loser });
    expect(JSON.stringify(toPublicState(room, 'pa', 0))).not.toContain('token-');
  });
});
