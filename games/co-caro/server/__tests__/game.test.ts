import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng } from '@gfc/kit/server';
import { winningLine, type Mark } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

/** A sheet from a drawing: x, o and dots. */
const sheet = (...rows: string[]) => {
  const size = rows[0]!.length;
  const cells: Mark[] = Array.from({ length: size * size }, () => null);
  rows.forEach((r, y) => [...r].forEach((c, x) => (cells[y * size + x] = c === 'x' ? 0 : c === 'o' ? 1 : null)));
  return { cells, size };
};
const wins = (rows: string[], x: number, y: number, blocked = true) => {
  const s = sheet(...rows);
  return winningLine(s.cells, s.size, y * s.size + x, blocked);
};

function started() {
  const ctx = { now: 0, rng: seededRng(1) };
  const room = game.newRoom('ABCD', ctx);
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  room.first = 'host';
  game.startGame(room, 'pa', ctx);
  return room;
}

describe('five in a row', () => {
  it('wins across, down and on both diagonals, from any cell of the row', () => {
    for (const x of [1, 3, 5]) expect(wins(['.xxxxx.'], x, 0)).toEqual([1, 2, 3, 4, 5]);
    expect(wins(['x....', 'x....', 'x....', 'x....', 'x....'], 0, 2)).toHaveLength(5);
    expect(wins(['x....', '.x...', '..x..', '...x.', '....x'], 2, 2)).toHaveLength(5);
    expect(wins(['....o', '...o.', '..o..', '.o...', 'o....'], 4, 0)).toHaveLength(5);
    expect(wins(['.xxxx..'], 2, 0)).toBeNull();
  });

  it('is nothing when blocked at both ends, unless that rule is off', () => {
    expect(wins(['oxxxxxo'], 3, 0)).toBeNull();
    expect(wins(['oxxxxxo'], 3, 0, false)).toHaveLength(5);
    expect(wins(['oxxxxx.'], 3, 0)).toHaveLength(5);
  });

  it("isn't blocked by the edge of the paper, and six count too", () => {
    expect(wins(['xxxxxo'], 2, 0)).toHaveLength(5);
    expect(wins(['.xxxxxx.'], 4, 0)).toHaveLength(6);
  });
});

describe('playing', () => {
  it('takes turns on empty squares', () => {
    const room = started();
    expect(() => game.mark(room, 'pb', 0)).toThrow(expect.objectContaining({ code: 'NOT_YOUR_TURN' }));
    game.mark(room, 'pa', 0);
    expect(() => game.mark(room, 'pb', 0)).toThrow(expect.objectContaining({ code: 'TAKEN' }));
    game.mark(room, 'pb', 1);
    expect(room.cells.slice(0, 3)).toEqual([0, 1, null]);
  });

  it('ends with a win; then the loser is X on a fresh sheet', () => {
    const room = started();
    for (let i = 0; i < 5; i++) {
      game.mark(room, 'pa', i);
      if (i < 4) game.mark(room, 'pb', 100 + i * 2);
    }
    expect(room.phase).toBe('OVER');
    expect(room.outcome).toEqual({ winner: 0, line: [0, 1, 2, 3, 4] });
    expect(room.wins).toEqual({ pa: 1 });
    game.playAgain(room, 'pa');
    expect(room.phase).toBe('OVER');
    game.playAgain(room, 'pb');
    expect(room).toMatchObject({ phase: 'PLAY', turn: 1, x: 1, moves: [] });
    game.mark(room, 'pb', 7);
    expect(room.cells[7]).toBe(0);
  });

  it('is a draw when the paper is full', () => {
    const room = started();
    // Everything but one square filled in with no five anywhere.
    room.cells = room.cells.map((_, i) => (((i % 15) + 2 * Math.floor(i / 15)) % 4 < 2 ? 0 : 1) as Mark);
    room.cells[0] = null;
    room.moves = Array.from({ length: 224 }, (_, i) => i + 1);
    game.mark(room, 'pa', 0);
    expect(room.outcome).toEqual({ winner: null, line: [] });
  });

  it('never sends tokens', () => {
    expect(JSON.stringify(toPublicState(started(), 'pa', 0))).not.toContain('token-');
  });
});
