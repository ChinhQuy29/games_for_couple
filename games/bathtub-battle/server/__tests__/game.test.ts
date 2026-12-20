import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng } from '@gfc/kit/server';
import { FLEETS, cellsOf, randomFleet, validFleet, type Ship, type Size } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

const ctx = { now: 0, rng: seededRng(2) };
/** Everything lying across, one per row, from the top left. */
const rows = (size: Size): Ship[] => FLEETS[size].map((len, y) => ({ x: 0, y, len, tall: false }));

function started(size: Size = 8, again = true) {
  const room = game.newRoom('ABCD', ctx);
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  room.first = 'host';
  game.updateSettings(room, 'pa', { size, again });
  game.startGame(room, 'pa', ctx);
  game.place(room, 'pa', rows(size));
  game.place(room, 'pb', rows(size));
  return room;
}

describe('fleets', () => {
  it.each([8, 10] as const)('random ones always fit in %s×%s', (size) => {
    const rng = seededRng(size);
    for (let i = 0; i < 300; i++) expect(validFleet(randomFleet(size, rng), size)).toBe(true);
  });

  it('must be the right toys, inside, and not on top of each other', () => {
    const ok = rows(8);
    expect(validFleet(ok, 8)).toBe(true);
    expect(validFleet(ok.slice(1), 8)).toBe(false);
    expect(validFleet([{ ...ok[0]!, x: 6 }, ...ok.slice(1)], 8)).toBe(false);
    expect(validFleet([{ ...ok[0]!, y: 1 }, ...ok.slice(1)], 8)).toBe(false);
    expect(validFleet([{ ...ok[0]!, len: 5 }, ...ok.slice(1)], 8)).toBe(false);
  });
});

describe('a battle', () => {
  it('starts once both fleets are in', () => {
    const room = game.newRoom('ABCD', ctx);
    addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
    addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
    game.startGame(room, 'pa', ctx);
    game.place(room, 'pa', rows(10));
    expect(room.phase).toBe('PLACE');
    expect(() => game.place(room, 'pa', rows(10))).toThrow(expect.objectContaining({ code: 'PLACED' }));
    game.place(room, 'pb', rows(10));
    expect(room.phase).toBe('PLAY');
  });

  it('a miss passes the turn; a hit shoots again, if that rule is on', () => {
    const room = started();
    expect(game.fire(room, 'pa', 0)).toBe('hit');
    expect(room.turn).toBe(0);
    expect(() => game.fire(room, 'pa', 0)).toThrow(expect.objectContaining({ code: 'ALREADY' }));
    expect(game.fire(room, 'pa', 63)).toBe('miss');
    expect(() => game.fire(room, 'pa', 1)).toThrow(expect.objectContaining({ code: 'NOT_YOUR_TURN' }));
    const strict = started(8, false);
    game.fire(strict, 'pa', 0);
    expect(strict.turn).toBe(1);
  });

  it('is won by sinking everything; then the loser starts', () => {
    const room = started();
    const all = rows(8).flatMap((s) => cellsOf(s, 8));
    const results = all.map((c) => game.fire(room, 'pa', c));
    expect(results.filter((r) => r === 'sunk')).toHaveLength(4);
    expect(room).toMatchObject({ phase: 'OVER', winner: 0, wins: { pa: 1 } });
    game.playAgain(room, 'pa', ctx);
    game.playAgain(room, 'pb', ctx);
    expect(room).toMatchObject({ phase: 'PLACE', turn: 1, placed: [false, false] });
  });

  it('never shows their toys before they sink', () => {
    const room = started();
    expect(toPublicState(room, 'pa', 0).theirFleet).toEqual([]);
    game.fire(room, 'pa', 24);
    expect(toPublicState(room, 'pa', 0).theirFleet).toEqual([]);
    game.fire(room, 'pa', 25);
    expect(toPublicState(room, 'pa', 0).theirFleet).toEqual([rows(8)[3]]);
    expect(JSON.stringify(toPublicState(room, 'pb', 0))).not.toContain('token-');
  });
});
