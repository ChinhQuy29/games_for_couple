import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng } from '@gfc/kit/server';
import { DX, DY, GARDENS, H, LAYOUTS, RULES, W, at, blockedIn, inside, mirror, walk, type Room, type ThemeId } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

const STEP = 1000 / 30;

/** A match just past the countdown, with the crates cleared away. */
function started(garden: ThemeId = 'lantern') {
  let now = 0;
  const rng = seededRng(5);
  const ctx = () => ({ now, rng });
  const room = game.newRoom('ABCD', ctx());
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  game.pickCritter(room, 'pa', 'bix');
  game.pickCritter(room, 'pb', 'bix');
  game.updateSettings(room, 'pa', { garden, wins: 2 });
  game.startGame(room, 'pa', ctx());
  room.grid = room.grid.map((c) => (c === '+' ? '.' : c));
  const run = (seconds: number) => {
    for (let t = 0; t < seconds * 1000 - 1; t += STEP) {
      now += STEP;
      game.step(room, ctx());
    }
  };
  run(RULES.countdown + 0.05);
  return { room, run, ctx };
}

const put = (room: Room, seat: 0 | 1, x: number, y: number) => Object.assign(room.runners[seat], { x, y });

function flood(start: number, open: (i: number) => boolean) {
  const seen = new Set([start]);
  for (const i of seen)
    for (let d = 1; d <= 4; d++) {
      const x = (i % W) + DX[d]!;
      const y = Math.floor(i / W) + DY[d]!;
      if (inside(x, y) && open(at(x, y))) seen.add(at(x, y));
    }
  return seen;
}

describe('gardens', () => {
  it.each(GARDENS.map((g) => g.id))('%s is the right size and the same for both sides', (id) => {
    const l = LAYOUTS[id];
    expect(l).toHaveLength(W * H);
    expect(mirror(l.indexOf('A'))).toBe(l.indexOf('B'));
    expect(l.lastIndexOf('A')).toBe(l.indexOf('A'));
    for (let i = 0; i < l.length; i++) expect(l[i] === '#').toBe(l[mirror(i)] === '#');
  });

  it.each(GARDENS.map((g) => g.id))('%s has no closed-off corners once the crates are gone', (id) => {
    const l = LAYOUTS[id];
    expect(flood(l.indexOf('A'), (i) => l[i] !== '#').size).toBe([...l].filter((c) => c !== '#').length);
  });

  it.each(GARDENS.map((g) => g.id))('%s always has a first seed-bomb you can walk away from', (id) => {
    const full = [...LAYOUTS[id]].map((c) => (c === '#' ? '#' : c === '?' ? '+' : '.'));
    const open = (i: number) => full[i] === '.';
    const good = [...flood(LAYOUTS[id].indexOf('A'), open)].some((i) => {
      const hot = game.burstCells(full, i % W, Math.floor(i / W), 3, false);
      return hot.some((c) => full[c] === '+') && [...flood(i, open)].some((c) => !hot.includes(c));
    });
    expect(good).toBe(true);
  });

  it('crates grow in mirrored pairs, only where they are meant to', () => {
    const l = LAYOUTS.windmill;
    const grid = game.growCrates(l, seededRng(3));
    expect(grid).toContain('+');
    grid.forEach((c, i) => {
      expect(c).toBe(grid[mirror(i)]);
      if (c === '+') expect(l[i]).toBe('?');
    });
  });
});

describe('walking', () => {
  const walls = (...w: string[]) => (x: number, y: number) => !inside(x, y) || w.includes(`${x},${y}`);

  it('stops at walls and edges, and slides around corners', () => {
    expect(walk({ x: 3, y: 3 }, 1, 0.5, walls('4,3'))).toEqual({ x: 3, y: 3 });
    expect(walk({ x: 0, y: 0 }, 3, 1, walls())).toEqual({ x: 0, y: 0 });
    expect(walk({ x: 3, y: 3.4 }, 1, 0.2, walls('4,3')).y).toBeCloseTo(3.6);
  });

  it('lets you step off a seed-bomb but not back onto it', () => {
    const b = blockedIn('.'.repeat(W * H), [{ x: 3, y: 3 }]);
    expect(walk({ x: 3, y: 3 }, 1, 0.3, b).x).toBeCloseTo(3.3);
    expect(walk({ x: 4, y: 3 }, 3, 0.3, b).x).toBe(4);
  });
});

describe('seed-bombs', () => {
  it('can be planted up to your limit; they burst, paint and break crates', () => {
    const { room, run } = started();
    put(room, 0, 6, 1);
    room.grid[at(7, 1)] = '+';
    game.plant(room, 'pa', 6, 1);
    put(room, 0, 1, 4);
    game.plant(room, 'pa', 1, 4);
    expect(room.seeds).toHaveLength(1);
    run(RULES.fuse + 0.1);
    expect(room.seeds).toHaveLength(0);
    expect(room.grid[at(7, 1)]).toBe('.');
    expect(room.paint[at(7, 1)]).toBe(1);
    expect(room.paint[at(8, 1)]).toBe(0); // the crate stopped it
    expect(room.runners[0].hp).toBe(RULES.hearts);
  });

  it('set each other off, each painting its own color', () => {
    const { room, run } = started();
    put(room, 0, 4, 1);
    game.plant(room, 'pa', 4, 1);
    run(1);
    put(room, 1, 6, 1);
    game.plant(room, 'pb', 6, 1);
    put(room, 0, 0, 10);
    put(room, 1, 14, 0);
    run(RULES.fuse - 0.9);
    expect(room.seeds).toHaveLength(0);
    expect(room.paint[at(3, 1)]).toBe(1);
    expect(room.paint[at(8, 1)]).toBe(2);
  });

  it('cost one heart per hit; a shield blocks one; no hearts left loses the round', () => {
    const { room, run } = started();
    const blast = () => {
      game.plant(room, 'pb', 6, 1);
      run(RULES.fuse + 0.1);
    };
    put(room, 1, 6, 1);
    blast();
    expect(room.runners[1].hp).toBe(RULES.hearts - 1);
    expect(room.events.at(-1)).toMatchObject({ k: 'hurt', by: 1 });
    run(RULES.dazed);
    room.runners[1].shield = true;
    blast();
    expect(room.runners[1]).toMatchObject({ hp: RULES.hearts - 1, shield: false });
    expect(room.events.at(-1)).toMatchObject({ k: 'block', by: 1 });
    run(RULES.dazed);
    room.runners[1].hp = 1;
    blast();
    expect(room.results[0]).toMatchObject({ winner: 0, why: 'knockout' });
    expect(room.wins).toEqual([1, 0]);
  });

  it('are planted where you really are when the claim is too far off', () => {
    const { room } = started();
    game.plant(room, 'pa', 10, 5);
    expect(room.seeds[0]).toMatchObject({ x: 0, y: 0 });
  });

  it('can be kicked with boots, until something stops them', () => {
    const { room, run } = started();
    put(room, 0, 1, 6);
    game.plant(room, 'pa', 1, 6);
    put(room, 0, 0, 6);
    room.runners[0].boots = true;
    game.setInput(room, 'pa', 1, 1);
    run(0.1);
    game.setInput(room, 'pa', 0, 2);
    run(1.5);
    expect(LAYOUTS.lantern[at(6, 6)]).toBe('#');
    expect(room.seeds[0]).toMatchObject({ x: 5, y: 6, dir: 0 });
  });

  it('are carried along by the wind, around its corner', () => {
    const { room, run } = started('windmill');
    put(room, 0, 10, 2);
    game.plant(room, 'pa', 10, 2);
    put(room, 0, 0, 0);
    run(1);
    expect(room.seeds[0]!.x).toBeCloseTo(13);
    expect(room.seeds[0]!.y).toBeCloseTo(2);
    run(1);
    expect(room.seeds[0]!.y).toBeGreaterThan(4);
  });
});

describe('ground', () => {
  it('a burrow leads to the other side once, until you step off', () => {
    const { room, run } = started('burrow');
    put(room, 0, 14, 0);
    run(0.04);
    expect(room.runners[0]).toMatchObject({ x: 0, y: 10 });
    run(0.5);
    expect(room.runners[0]).toMatchObject({ x: 0, y: 10 });
  });

  it('your own color is fast, your rival’s slow, and mud slower', () => {
    const dist = (color: number, garden: ThemeId, x: number) => {
      const { room, run } = started(garden);
      room.paint = room.paint.map(() => color);
      put(room, 0, x, 0);
      game.setInput(room, 'pa', 1, 1);
      run(0.2);
      return room.runners[0].x - x;
    };
    expect(dist(1, 'greenhouse', 0)).toBeGreaterThan(dist(0, 'greenhouse', 0));
    expect(dist(2, 'greenhouse', 0)).toBeLessThan(dist(0, 'greenhouse', 0));
    expect(dist(0, 'marsh', 5)).toBeLessThan(dist(1, 'marsh', 5) * 0.6);
  });

  it('the bigger garden wins when time runs out', () => {
    const { room, run } = started();
    room.paint[0] = 2;
    room.t = room.settings.seconds - 0.01;
    run(0.1);
    expect(room.results[0]).toMatchObject({ winner: 1, why: 'territory', ground: [0, 1] });
  });

  it('settles a double knockout too', () => {
    const { room, run } = started();
    put(room, 0, 6, 1);
    put(room, 1, 6, 1);
    room.runners.forEach((r) => (r.hp = 1));
    game.plant(room, 'pb', 6, 1);
    run(RULES.fuse + 0.1);
    expect(room.results[0]).toMatchObject({ winner: 1, why: 'territory' });
  });
});

describe('soak', () => {
  it.each(GARDENS.map((g) => g.id))('random bots finish a match in %s without breaking anything', (garden) => {
    const rng = seededRng(garden.length * 7);
    let now = 0;
    const room = game.newRoom('ABCD', { now, rng });
    addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
    addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
    game.updateSettings(room, 'pa', { garden, wins: 2, seconds: 90 });
    game.startGame(room, 'pa', { now, rng });
    const layout = LAYOUTS[garden];
    let bursts = 0;
    for (let n = 0; room.phase === 'PLAY' && n < 30 * 60 * 20; n++) {
      now += STEP;
      for (const [seat, id] of ['pa', 'pb'].entries()) {
        if (rng() < 0.12) game.setInput(room, id, Math.floor(rng() * 5) as 0 | 1 | 2 | 3 | 4, n);
        const r = room.runners[seat as 0 | 1];
        if (rng() < 0.02 && layout[at(Math.round(r.x), Math.round(r.y))] !== 'o') game.plant(room, id, Math.round(r.x), Math.round(r.y));
      }
      game.step(room, { now, rng });
      bursts += room.bursts.length;
      for (const r of room.runners) expect(inside(Math.round(r.x), Math.round(r.y)) && room.grid[at(Math.round(r.x), Math.round(r.y))] === '.').toBe(true);
      for (const s of room.seeds) expect(room.grid[at(Math.round(s.x), Math.round(s.y))]).toBe('.');
      const spots = room.seeds.map((s) => at(Math.round(s.x), Math.round(s.y)));
      expect(new Set(spots).size).toBe(spots.length);
    }
    expect(room.phase).toBe('OVER');
    expect(bursts).toBeGreaterThan(0);
  });
});

describe('match', () => {
  it('goes on until someone has enough wins; then the host can play again', () => {
    const { room, run, ctx } = started();
    for (let i = 0; i < 2; i++) {
      room.paint[0] = 1;
      room.t = room.settings.seconds - 0.01;
      run(0.1 + RULES.resultPause);
    }
    expect(room.phase).toBe('OVER');
    expect(room.wins).toEqual([2, 0]);
    expect(() => game.playAgain(room, 'pb', ctx())).toThrow();
    game.playAgain(room, 'pa', ctx());
    expect(room).toMatchObject({ phase: 'PLAY', wins: [0, 0], results: [] });
  });

  it('random never repeats a garden back to back', () => {
    const { room, ctx } = started();
    room.settings.garden = 'random';
    for (let i = 0; i < 20; i++) {
      const last = room.garden;
      room.results.push({ garden: last, winner: null, why: 'territory', ground: [0, 0] });
      game.startRound(room, ctx());
      expect(room.garden).not.toBe(last);
    }
  });

  it('stops the clock while someone is disconnected', () => {
    const { room, run } = started();
    const t = room.t;
    room.players[1]!.connected = false;
    run(1);
    expect(room.t).toBe(t);
  });

  it('never sends tokens', () => {
    const { room } = started();
    expect(JSON.stringify(toPublicState(room, 'pa', 0))).not.toContain('token-');
  });
});
