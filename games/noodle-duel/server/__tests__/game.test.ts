import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng } from '@gfc/kit/server';
import { HZ, RULES, W, at, blockedBy, sizeOf, step as next, type Dir, type Noodle, type TableId } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

function started(table: TableId = 'empty', seed = 1) {
  const ctx = { now: 0, rng: seededRng(seed) };
  const room = game.newRoom('ABCD', ctx);
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  game.updateSettings(room, 'pa', { table, seconds: 60 });
  game.startGame(room, 'pa', ctx);
  room.tick = 0;
  /** Steps with nothing new served, so tests stay in control of the table. */
  const go = (n = 1) => {
    for (let i = 0; i < n; i++) game.step(room, ctx);
  };
  const lay = (seat: 0 | 1, dir: Dir, cells: [number, number][], more: Partial<Noodle> = {}) => Object.assign(room.noodles[seat], { cells: cells.map(([x, y]) => at(x, y)), dir, queue: [], grow: 0, ...more });
  const clear = () => (room.food = Array.from({ length: RULES.food }, (_, i) => ({ at: at(i, 17), k: 'egg' as const })));
  clear();
  return { room, go, lay, clear, ctx };
}

describe('moving', () => {
  it('goes straight on, wraps at the edges and turns when told', () => {
    const { room, go, lay } = started();
    lay(0, 1, [[24, 3], [23, 3], [22, 3]]);
    go(2);
    expect(room.noodles[0].cells).toEqual([at(0, 3), at(25, 3), at(24, 3)]);
    game.turn(room, 'pa', 3); // an about-face is ignored
    game.turn(room, 'pa', 2);
    go();
    expect(room.noodles[0].cells[0]).toBe(at(0, 4));
  });

  it('remembers two quick turns, not more', () => {
    const { room } = started();
    for (const d of [2, 3, 4] as const) game.turn(room, 'pa', d);
    expect(room.noodles[0].queue).toEqual([2, 3]);
  });

  it('stops with its nose against a bowl until it turns', () => {
    const { room, go, lay } = started('bowls');
    lay(0, 1, [[5, 4], [4, 4], [3, 4]]);
    go(3);
    expect(room.noodles[0].cells[0]).toBe(at(5, 4));
    game.turn(room, 'pa', 4);
    go();
    expect(room.noodles[0].cells[0]).toBe(at(5, 3));
  });
});

describe('eating and biting', () => {
  it('toppings make you longer', () => {
    const { room, go, lay } = started();
    lay(0, 1, [[3, 3], [2, 3], [1, 3]]);
    room.food[0] = { at: at(4, 3), k: 'shrimp' };
    go(6);
    expect(room.noodles[0].cells).toHaveLength(7);
  });

  it('biting the other noodle takes its end off and feeds you', () => {
    const { room, go, lay } = started();
    lay(1, 1, [[12, 8], [11, 8], [10, 8], [9, 8], [8, 8], [7, 8], [6, 8]]);
    lay(0, 2, [[10, 7], [10, 6], [10, 5]]);
    go();
    // They moved on one, so column 10 is now their fourth cell.
    expect(room.noodles[1].cells).toHaveLength(3);
    expect(sizeOf(room.noodles[0])).toBe(3 + Math.ceil(4 / 3));
    expect(room.bitten).toEqual([4, 0]);
    expect(room.food.some((f) => f.k === 'crumb')).toBe(true);
  });

  it('biting yourself just costs the end', () => {
    const { room, go, lay } = started();
    lay(0, 4, [[5, 6], [6, 6], [6, 5], [5, 5], [4, 5], [3, 5], [2, 5]]);
    go();
    expect(room.noodles[0].cells).toEqual([at(5, 5), at(5, 6), at(6, 6), at(6, 5)]);
  });

  it('nose to nose, the shorter one starts over; the same length, both do', () => {
    const { room, go, lay } = started();
    lay(0, 1, [[10, 3], [9, 3], [8, 3], [7, 3], [6, 3], [5, 3], [4, 3]]);
    lay(1, 3, [[12, 3], [13, 3], [14, 3]]);
    go();
    expect(room.noodles[0].cells).toHaveLength(7);
    expect(room.noodles[1].cells).toHaveLength(RULES.start);
    lay(0, 1, [[10, 3], [9, 3], [8, 3]]);
    lay(1, 3, [[11, 3], [12, 3], [13, 3]]); // side by side: they'd swap places
    go();
    for (const n of room.noodles) expect(n.cells).toHaveLength(RULES.start);
  });

  it('chili doubles your steps; ice stops the other', () => {
    const { room, go, lay } = started();
    lay(0, 1, [[3, 3], [2, 3]], { chili: 5 });
    lay(1, 1, [[3, 9], [2, 9]], { ice: 2 });
    go();
    expect(room.noodles[0].cells[0]).toBe(at(5, 3));
    expect(room.noodles[1].cells[0]).toBe(at(3, 9));
    go(2);
    expect(room.noodles[1].cells[0]).toBe(at(4, 9));
  });
});

describe('a meal', () => {
  it.each(['empty', 'bowls', 'tray'] as const)('random noodles never break the table (%s)', (table) => {
    for (let seed = 1; seed <= 25; seed++) {
      const { room, ctx } = started(table, seed);
      const rng = seededRng(seed * 31);
      const walls = blockedBy(table);
      while (room.phase === 'PLAY') {
        for (const id of ['pa', 'pb']) if (rng() < 0.35) game.turn(room, id, (1 + Math.floor(rng() * 4)) as Dir);
        game.step(room, ctx);
        const all = room.noodles.flatMap((n) => n.cells);
        const body = new Set(all);
        const joined = (n: Noodle) => n.cells.every((c, i) => !i || [1, 2, 3, 4].some((d) => next(c, d as Dir) === n.cells[i - 1]));
        const wrong = [
          body.size !== all.length && 'noodles overlap',
          room.noodles.some((n) => !n.cells.length) && 'a noodle is gone',
          all.some((c) => walls.has(c)) && 'a noodle is in a bowl',
          !room.noodles.every(joined) && 'a noodle has a gap',
          new Set(room.food.map((f) => f.at)).size !== room.food.length && 'two toppings on one spot',
          room.food.some((f) => body.has(f.at) || walls.has(f.at)) && 'a topping is under something',
        ].filter(Boolean);
        if (wrong.length) throw new Error(`step ${room.tick}, seed ${seed}: ${wrong.join(', ')}`);
      }
      expect(room.tick).toBe(60 * HZ);
    }
  });

  it('is won by the longer noodle, and waits for anyone who drops out', () => {
    const { room, go, lay, ctx } = started();
    room.players[1]!.connected = false;
    const t = room.tick;
    go(5);
    expect(room.tick).toBe(t);
    room.players[1]!.connected = true;
    lay(0, 1, Array.from({ length: 12 }, (_, i) => [W - 8 - i, 2] as [number, number]));
    room.tick = room.ticks - 1;
    go();
    expect(room).toMatchObject({ phase: 'OVER', wins: { pa: 1 } });
    game.playAgain(room, 'pa', ctx);
    game.playAgain(room, 'pb', ctx);
    expect(room.tick).toBe(-RULES.countdown);
    expect(JSON.stringify(toPublicState(room, 'pa', 0))).not.toContain('token-');
  });
});
