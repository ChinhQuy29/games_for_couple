import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng } from '@gfc/kit/server';
import { QUAN_WORTH, freshBoard, isQuan, sideOf, sow, type Room, type Square } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

/** Twelve numbers; a string like 'q3' is a mandarin with three stones. */
const board = (...s: (number | string)[]): Square[] => s.map((v) => (typeof v === 'number' ? { dan: v, quan: false } : { dan: Number(v.slice(1)), quan: true }));
const dans = (b: Square[]) => b.map((s) => s.dan);

function started() {
  const ctx = { now: 0, rng: seededRng(1) };
  const room = game.newRoom('ABCD', ctx);
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  room.first = 'host';
  game.startGame(room, 'pa', ctx);
  return room;
}
const worth = (room: Room) => room.board.reduce((n, s) => n + s.dan + (s.quan ? QUAN_WORTH : 0), 0) + room.scores[0] + room.scores[1];

describe('sowing', () => {
  it('drops one in each square, either way, and stops before a mandarin', () => {
    const b = board(1, 0, 0, 0, 2, 'q0', 1, 1, 1, 1, 1, 'q0');
    // From 0 going back: one stone into the left mandarin square, then picks up square 10...
    const back = sow(b, 0, -1, true);
    expect(back.steps.slice(0, 2)).toEqual([{ k: 'pick', i: 0, n: 1 }, { k: 'drop', i: 11 }]);
    const stop = sow(board(0, 0, 1, 0, 0, 'q0', 0, 0, 0, 0, 0, 'q0'), 2, 1, true);
    expect(dans(stop.board).slice(0, 5)).toEqual([0, 0, 0, 1, 0]);
    expect(stop.dan).toBe(0);
    const wall = sow(board(0, 0, 0, 1, 0, 'q2', 0, 0, 0, 0, 0, 'q0'), 3, 1, true);
    expect(wall.steps).toHaveLength(2);
    expect(wall.board[5]).toEqual({ dan: 2, quan: true });
  });

  it('picks up the next square and sows on', () => {
    const r = sow(board(1, 0, 2, 0, 0, 'q0', 0, 0, 0, 0, 0, 'q0'), 0, 1, true);
    expect(r.steps.filter((s) => s.k === 'pick')).toEqual([{ k: 'pick', i: 0, n: 1 }, { k: 'pick', i: 2, n: 2 }]);
    expect(dans(r.board).slice(0, 5)).toEqual([0, 1, 0, 1, 1]);
  });

  it('jumps an empty square to take the next, again and again', () => {
    const r = sow(board(1, 0, 0, 4, 0, 'q6', 0, 3, 0, 0, 0, 'q0'), 0, 1, true);
    expect(r.steps.filter((s) => s.k === 'take')).toEqual([
      { k: 'take', i: 3, dan: 4, quan: false },
      { k: 'take', i: 5, dan: 6, quan: true },
      { k: 'take', i: 7, dan: 3, quan: false },
    ]);
    expect(r).toMatchObject({ dan: 13, quans: 1 });
  });

  it('leaves a young mandarin alone, unless that rule is off', () => {
    const b = board(0, 0, 1, 0, 0, 'q4', 0, 0, 0, 0, 0, 'q0');
    b[3] = { dan: 0, quan: false };
    const from = sow(board(0, 0, 1, 0, 0, 'q4', 0, 0, 0, 0, 0, 'q0'), 2, 1, true);
    expect(from.quans).toBe(0);
    expect(sow(b, 2, 1, false)).toMatchObject({ dan: 4, quans: 1 });
  });

  it('never changes the board it was given', () => {
    const b = freshBoard();
    sow(b, 2, 1, true);
    expect(b).toEqual(freshBoard());
  });
});

describe('a game', () => {
  it('only lets you play your own full squares, on your turn', () => {
    const room = started();
    expect(() => game.move(room, 'pb', 7, 1)).toThrow(expect.objectContaining({ code: 'NOT_YOUR_TURN' }));
    expect(() => game.move(room, 'pa', 7, 1)).toThrow(expect.objectContaining({ code: 'NOT_YOURS' }));
    room.board[0]!.dan = 0;
    expect(() => game.move(room, 'pa', 0, 1)).toThrow(expect.objectContaining({ code: 'EMPTY' }));
  });

  it('makes you put stones back when your side is bare, even on credit', () => {
    const room = started();
    room.board = board(0, 0, 1, 0, 0, 'q5', 0, 0, 0, 0, 0, 'q5');
    room.board[4] = { dan: 1, quan: false };
    room.scores = [20, 3];
    game.move(room, 'pa', 2, -1);
    expect(room.turn).toBe(1);
    expect(room.refilled).toEqual({ seat: 1 });
    expect(dans(room.board).slice(6, 11)).toEqual([1, 1, 1, 1, 1]);
    expect(room.scores[1]).toBe(-2);
  });

  it('ends when both mandarin squares are bare, and everyone takes their own side home', () => {
    const room = started();
    room.board = board(0, 2, 1, 0, 0, 'q5', 0, 0, 4, 0, 0, 0);
    room.scores = [10, 12];
    game.move(room, 'pa', 2, 1);
    expect(room.phase).toBe('OVER');
    expect(room.outcome).toEqual({ winner: 0, swept: [3, 4] });
    expect(room.scores).toEqual([10 + 15 + 3, 12 + 4]);
    game.playAgain(room, 'pa');
    game.playAgain(room, 'pb');
    expect(room).toMatchObject({ phase: 'PLAY', turn: 1, scores: [0, 0] });
  });

  it.each([true, false])('random games always finish with every stone accounted for (young rule %s)', (young) => {
    for (let seed = 1; seed <= 150; seed++) {
      const rng = seededRng(seed);
      const room = started();
      room.settings.young = young;
      let turns = 0;
      while (room.phase === 'PLAY' && turns++ < 2000) {
        expect(worth(room)).toBe(70);
        const open = room.board.flatMap((s, i) => (sideOf(i) === room.turn && s.dan ? [i] : []));
        expect(open.length).toBeGreaterThan(0);
        game.move(room, room.turn ? 'pb' : 'pa', open[Math.floor(rng() * open.length)]!, rng() < 0.5 ? 1 : -1);
        expect(room.last!.steps.length).toBeLessThan(1500);
      }
      expect(room.phase).toBe('OVER');
      expect(room.scores[0] + room.scores[1]).toBe(70);
    }
  });

  it('never sends tokens, and the mandarins sit at both ends', () => {
    const room = started();
    expect(JSON.stringify(toPublicState(room, 'pa', 0))).not.toContain('token-');
    room.board.forEach((s, i) => expect(s.quan).toBe(isQuan(i)));
  });
});
