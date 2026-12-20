import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng } from '@gfc/kit/server';
import { BERTHS, FRUITS, PLACES, RULES, WATER, WORLD, flightSecs, gapTo, harm, simulate, type FruitId, type PlaceId } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

const boats = [BERTHS[0].x, BERTHS[1].x] as const;
const PLACE_IDS = Object.keys(PLACES) as PlaceId[];

/** The best angle and power for a fruit, by trying a grid of them. */
function bestThrow(seat: 0 | 1, place: PlaceId, wind: number, fruit: FruitId) {
  let best = { angle: 45, power: 50, hit: 0 };
  for (let angle = 10; angle <= 85; angle += 2.5)
    for (let power = 0; power <= 100; power += 2) {
      const hit = harm(simulate({ seat, angle, power, fruit }, boats, PLACES[place].blocks, wind), fruit, boats, false)[1 - seat]!;
      if (hit > best.hit) best = { angle, power, hit };
    }
  return best;
}

function started(place: PlaceId = 'dawn') {
  let now = 0;
  const rng = seededRng(3);
  const ctx = () => ({ now, rng });
  const room = game.newRoom('ABCD', ctx());
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  room.first = 'host';
  game.updateSettings(room, 'pa', { place });
  game.startGame(room, 'pa', ctx());
  return { room, ctx, skipTo: (t: number) => (now = t) };
}

describe('the river', () => {
  it.each(PLACE_IDS)('%s is the same from both sides and leaves the boats room', (id) => {
    const { blocks } = PLACES[id];
    for (const b of blocks) {
      expect(blocks).toContainEqual({ ...b, x: WORLD.w - b.x - b.w });
      for (const berth of BERTHS) for (const x of [berth.min, berth.max]) expect(b.x - 95 > x || b.x + b.w + 95 < x).toBe(true);
    }
    expect(BERTHS[0].x + BERTHS[1].x).toBe(WORLD.w);
    expect(BERTHS[0].min + BERTHS[1].max).toBe(WORLD.w);
  });

  it.each(PLACE_IDS)('%s: every fruit can hit its target in any wind', (id) => {
    for (const wind of [-RULES.maxWind, 0, RULES.maxWind])
      for (const fruit of ['mango', 'rambutan', 'coconut', 'melon', 'durian'] as const) {
        // A solid hit, not just a splash.
        expect(bestThrow(0, id, wind, fruit).hit).toBeGreaterThanOrEqual(Math.round(FRUITS[fruit].dmg * 0.95));
      }
  }, 60_000);
});

describe('throws', () => {
  const shoot = (fruit: FruitId, angle = 45, power = 40, wind = 0, seat: 0 | 1 = 0) => simulate({ seat, angle, power, fruit }, boats, [], wind);

  it('are mirror images from the two boats', () => {
    const a = shoot('mango', 50, 45, 3, 0)[0]!;
    const b = shoot('mango', 50, 45, -3, 1)[0]!;
    expect(b.end.x).toBeCloseTo(WORLD.w - a.end.x, -1);
    expect(b.end.y).toBe(a.end.y);
  });

  it('drift with the wind', () => {
    expect(shoot('mango', 60, 30, 4)[0]!.end.x).toBeGreaterThan(shoot('mango', 60, 30, 0)[0]!.end.x + 50);
  });

  it('rambutans split in three; coconuts skip; durians fall short', () => {
    const r = shoot('rambutan', 60, 20);
    expect(r).toHaveLength(4);
    expect(r[0]!.end.on).toBe('gone');
    expect(r[1]!.from).toBeGreaterThan(0.5);
    expect(shoot('coconut', 30, 10)[0]!.end.x).toBeGreaterThan(shoot('mango', 30, 10)[0]!.end.x + 100);
    expect(shoot('durian', 45, 30)[0]!.end.x).toBeLessThan(shoot('mango', 45, 30)[0]!.end.x);
  });

  it('hurt less further away, and your own boat too', () => {
    const at = (x: number) => harm([{ pts: [], from: 0, end: { x, y: WATER, on: 'water' } }], 'mango', boats, false);
    expect(at(boats[1])[1]).toBe(FRUITS.mango.dmg);
    expect(at(boats[1] - 150)[1]).toBeLessThan(FRUITS.mango.dmg);
    expect(at(boats[1] - 150)[1]).toBeGreaterThan(0);
    expect(at(800)).toEqual([0, 0]);
    expect(at(boats[0])[0]).toBe(FRUITS.mango.dmg);
    expect(gapTo(boats[0], boats[0], 700)).toBe(0);
  });
});

describe('turns', () => {
  it('wait for the fruit to land, then pass, with a new wind', () => {
    const { room, ctx, skipTo } = started();
    expect(() => game.fling(room, 'pb', 45, 40, 'mango', ctx())).toThrow(expect.objectContaining({ code: 'NOT_YOUR_TURN' }));
    game.fling(room, 'pa', 45, 40, 'mango', ctx());
    expect(room.turn).toBe(1);
    expect(room.readyAt).toBeCloseTo(flightSecs(room.shot!.flights) * 1000 + RULES.restMs);
    expect(() => game.fling(room, 'pb', 45, 40, 'mango', ctx())).toThrow(expect.objectContaining({ code: 'WAIT' }));
    skipTo(room.readyAt);
    game.fling(room, 'pb', 45, 40, 'mango', ctx());
    expect(room.shot!.by).toBe(1);
  });

  it('pass by themselves when someone is too slow', () => {
    const { room, ctx, skipTo } = started();
    expect(game.tick(room, ctx())).toBe(false);
    skipTo(game.wakeAt(room)!);
    expect(game.tick(room, ctx())).toBe(true);
    expect(room.turn).toBe(1);
  });

  it('let you paddle a little, inside your half', () => {
    const { room, ctx } = started();
    game.paddle(room, 'pa', 60, ctx());
    game.paddle(room, 'pa', 60, ctx());
    expect(room.boats[0]).toBe(BERTHS[0].x + RULES.paddle);
    game.paddle(room, 'pa', -60, ctx());
    expect(room.boats[0]).toBe(BERTHS[0].x + RULES.paddle);
  });

  it('use up what you throw; tea heals and throws nothing', () => {
    const { room, ctx, skipTo } = started();
    room.hp = [50, 100];
    game.fling(room, 'pa', 45, 40, 'tea', ctx());
    expect(room.hp).toEqual([75, 100]);
    expect(room.shot!.flights).toEqual([]);
    skipTo(room.readyAt);
    game.fling(room, 'pb', 80, 0, 'mango', ctx());
    skipTo(room.readyAt);
    expect(() => game.fling(room, 'pa', 45, 40, 'tea', ctx())).toThrow(expect.objectContaining({ code: 'SOLD_OUT' }));
    expect(room.stock[0].mango).toBe(-1);
  });
});

describe('a match', () => {
  it('ends once the last fruit has landed; the loser starts the next one', () => {
    const { room, ctx, skipTo } = started();
    room.hp = [100, 5];
    const b = bestThrow(0, 'dawn', room.wind, 'mango');
    game.fling(room, 'pa', b.angle, b.power, 'mango', ctx());
    expect(room).toMatchObject({ phase: 'PLAY', winner: 0 });
    skipTo(game.wakeAt(room)!);
    game.tick(room, ctx());
    expect(room).toMatchObject({ phase: 'OVER', wins: { pa: 1 } });
    game.playAgain(room, 'pa', ctx());
    game.playAgain(room, 'pb', ctx());
    expect(room).toMatchObject({ phase: 'PLAY', turn: 1, hp: [100, 100], shots: 0 });
  });

  it('gets rougher at rush hour', () => {
    const f = [{ pts: [], from: 0, end: { x: boats[1], y: WATER, on: 'water' as const } }];
    expect(harm(f, 'mango', boats, true)[1]).toBe(Math.round(FRUITS.mango.dmg * RULES.rush));
  });

  it('never sends tokens, or what the other one has in stock', () => {
    const { room } = started();
    const v = toPublicState(room, 'pb', 0);
    expect(JSON.stringify(v)).not.toContain('token-');
    expect(v).not.toHaveProperty('stock');
  });
});
