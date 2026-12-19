import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng } from '@gfc/kit/server';
import { DECK_OPTIONS, DECKS, PAIR_OPTIONS, TIMING, type Room, type Settings } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

const ctxAt = (now: number, seed = 1) => ({ now, rng: seededRng(seed) });

function started(settings: Partial<Settings> = {}) {
  const room = game.newRoom('ABCD', ctxAt(0));
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  room.first = 'host';
  game.updateSettings(room, 'pa', { pairs: 8, ...settings });
  game.startGame(room, 'pa', ctxAt(0));
  return room;
}

/** Two tiles with the same face, and one tile that doesn't match `a`. */
function pairOf(room: Room, skip: number[] = []) {
  const a = room.tiles.findIndex((t, i) => t.by === null && !skip.includes(i));
  const b = room.tiles.findIndex((t, i) => i !== a && t.face === room.tiles[a]!.face);
  const other = room.tiles.findIndex((t, i) => t.by === null && t.face !== room.tiles[a]!.face && !skip.includes(i));
  return { a, b, other };
}

const id = (room: Room) => room.players[room.turn]!.id;

describe('deal', () => {
  it('every deck and size deals pairs of distinct faces', () => {
    for (const deck of DECK_OPTIONS)
      for (const pairs of PAIR_OPTIONS) {
        const tiles = game.dealTiles(deck, pairs, seededRng(pairs));
        expect(tiles).toHaveLength(pairs * 2);
        const counts = new Map<string, number>();
        for (const t of tiles) counts.set(t.face, (counts.get(t.face) ?? 0) + 1);
        expect(counts.size).toBe(pairs);
        expect([...counts.values()].every((n) => n === 2)).toBe(true);
      }
    for (const d of Object.values(DECKS)) expect(new Set(d.faces).size).toBe(d.faces.length);
  });

  it('the chosen first player starts with a full set of tries', () => {
    const room = started({ tries: 2 });
    expect(room.phase).toBe('PLAY');
    expect(room.turn).toBe(0);
    expect(room.triesLeft).toBe(2);
  });
});

describe('flipping', () => {
  it('only the active player flips, and not a tile that is already up', () => {
    const room = started();
    expect(() => game.flip(room, 'pb', 0, ctxAt(1))).toThrow(expect.objectContaining({ code: 'NOT_YOUR_TURN' }));
    game.flip(room, 'pa', 0, ctxAt(1));
    expect(() => game.flip(room, 'pa', 0, ctxAt(2))).toThrow(expect.objectContaining({ code: 'UP' }));
  });

  it('a match is yours, uses no try, and you keep going', () => {
    const room = started();
    const { a, b } = pairOf(room);
    expect(game.flip(room, 'pa', a, ctxAt(1))).toBe('up');
    expect(game.flip(room, 'pa', b, ctxAt(2))).toBe('match');
    expect(room.tiles[a]!.by).toBe(0);
    expect(room.triesLeft).toBe(3);
    expect(room.turn).toBe(0);
    expect(room.stats[0].pairs).toBe(1);
    expect(room.event).toMatchObject({ kind: 'match', streak: 1, lucky: true });
    expect(() => game.flip(room, 'pa', a, ctxAt(3))).toThrow(expect.objectContaining({ code: 'GONE' }));
  });

  it('a miss uses a try, shows for a moment, then turns back', () => {
    const room = started();
    const { a, other } = pairOf(room);
    game.flip(room, 'pa', a, ctxAt(10));
    expect(game.flip(room, 'pa', other, ctxAt(20))).toBe('miss');
    expect(room.triesLeft).toBe(2);
    expect(room.up).toEqual([a, other]);
    expect(game.wakeAt(room)).toBe(20 + TIMING.revealMs);
    expect(game.tick(room, ctxAt(30))).toBe(false);
    expect(game.tick(room, ctxAt(20 + TIMING.revealMs))).toBe(true);
    expect(room.up).toEqual([]);
    expect(room.turn).toBe(0);
  });

  it("can't skip the first look at a miss, but can flip on after it", () => {
    const room = started();
    const { a, other } = pairOf(room);
    game.flip(room, 'pa', a, ctxAt(10));
    game.flip(room, 'pa', other, ctxAt(20));
    expect(() => game.flip(room, 'pa', a, ctxAt(20 + TIMING.minShowMs - 1))).toThrow(expect.objectContaining({ code: 'WAIT' }));
    expect(room.up).toEqual([a, other]);
    expect(game.flip(room, 'pa', a, ctxAt(20 + TIMING.minShowMs))).toBe('up');
    expect(room.up).toEqual([a]);
    expect(room.reveal).toBeNull();
  });

  it('running out of tries passes the turn with a full set', () => {
    const room = started({ tries: 2 });
    let now = 0;
    for (let i = 0; i < 2; i++) {
      const { a, other } = pairOf(room);
      game.flip(room, 'pa', a, ctxAt((now += 10)));
      game.flip(room, 'pa', other, ctxAt((now += 10)));
      game.tick(room, ctxAt((now += TIMING.revealMs)));
    }
    expect(room.turn).toBe(1);
    expect(room.triesLeft).toBe(2);
    expect(room.event).toEqual({ kind: 'pass', to: 1 });
  });

  it('the partner can start flipping as soon as the last miss has been seen', () => {
    const room = started({ tries: 1 });
    const { a, other } = pairOf(room);
    game.flip(room, 'pa', a, ctxAt(10));
    game.flip(room, 'pa', other, ctxAt(20));
    expect(() => game.flip(room, 'pa', a, ctxAt(20 + TIMING.minShowMs))).toThrow(expect.objectContaining({ code: 'NOT_YOUR_TURN' }));
    expect(room.reveal).not.toBeNull(); // the refused flip changed nothing
    expect(game.flip(room, 'pb', a, ctxAt(20 + TIMING.minShowMs))).toBe('up');
    expect(room.turn).toBe(1);
  });

  it('counts a slip when you flip a tile whose partner you had already seen', () => {
    const room = started();
    const { a, b, other } = pairOf(room);
    game.flip(room, 'pa', a, ctxAt(10));
    game.flip(room, 'pa', other, ctxAt(20));
    game.tick(room, ctxAt(20 + TIMING.revealMs));
    // b's partner (a) is known now; pairing b with anything else is a slip.
    const wrong = room.tiles.findIndex((t, i) => i !== b && t.face !== room.tiles[b]!.face && t.by === null);
    game.flip(room, 'pa', b, ctxAt(5000));
    game.flip(room, 'pa', wrong, ctxAt(5010));
    expect(room.event).toMatchObject({ kind: 'miss', slip: true });
    expect(room.stats[0].slips).toBe(1);
    // And matching a known pair isn't lucky.
    game.tick(room, ctxAt(9000));
    game.flip(room, 'pa', a, ctxAt(9010));
    game.flip(room, 'pa', b, ctxAt(9020));
    expect(room.event).toMatchObject({ kind: 'match', lucky: false });
  });
});

/** Plays the whole board: seat `s` takes pairs while the scripted plan says so. */
function playOut(room: Room, takeBy: (pairNo: number) => 0 | 1) {
  let now = 100;
  let n = 0;
  while (room.phase === 'PLAY') {
    const want = takeBy(n);
    if (room.turn !== want) {
      // Burn the current player's tries on misses.
      const { a, other } = pairOf(room);
      game.flip(room, id(room), a, ctxAt((now += 10)));
      game.flip(room, id(room), other, ctxAt((now += 10)));
      game.tick(room, ctxAt((now += TIMING.revealMs)));
      continue;
    }
    const { a, b } = pairOf(room);
    game.flip(room, id(room), a, ctxAt((now += 10)));
    game.flip(room, id(room), b, ctxAt((now += 10)));
    n += 1;
  }
}

describe('ending', () => {
  it('Versus: most pairs wins, the record counts it, and the loser starts the next board', () => {
    const room = started({ tries: 1 });
    playOut(room, (n) => (n < 5 ? 1 : 0));
    expect(room.phase).toBe('OVER');
    expect(room.stats[1].pairs).toBe(5);
    expect(room.stats[0].pairs).toBe(3);
    expect(room.outcome?.winner).toBe(1);
    expect(room.record.wins).toEqual({ pb: 1 });
    game.playAgain(room, 'pa', ctxAt(50_000));
    expect(room.phase).toBe('OVER');
    game.playAgain(room, 'pb', ctxAt(50_000));
    expect(room.phase).toBe('PLAY');
    expect(room.turn).toBe(0);
    expect(room.stats[0].pairs).toBe(0);
  });

  it('Versus: an even split is a tie', () => {
    const room = started();
    playOut(room, (n) => (n < 4 ? 0 : 1));
    expect(room.outcome?.winner).toBeNull();
    expect(room.record.ties).toBe(1);
  });

  it('Together: the score is the misses, and the best per board size is kept', () => {
    const room = started({ mode: 'together', tries: 1 });
    playOut(room, (n) => (n < 4 ? 0 : 1));
    const misses = room.stats[0].misses + room.stats[1].misses;
    expect(room.outcome).toEqual({ winner: null, misses, newBest: true });
    expect(room.record.best[8]).toBe(misses);
  });
});

describe('view', () => {
  it('hides face-down faces, shows flipped and matched ones, and everything at the end', () => {
    const room = started();
    const { a, b, other } = pairOf(room);
    game.flip(room, 'pa', a, ctxAt(1));
    game.flip(room, 'pa', b, ctxAt(2));
    game.flip(room, 'pa', other, ctxAt(3));
    const v = toPublicState(room, 'pb', 0);
    expect(v.mySeat).toBe(1);
    expect(v.tiles[a]).toMatchObject({ face: room.tiles[a]!.face, by: 0 });
    expect(v.tiles[other]).toMatchObject({ face: room.tiles[other]!.face, up: true });
    expect(v.tiles.filter((t) => t.face === null)).toHaveLength(16 - 3);
    expect(JSON.stringify(v).includes('token-')).toBe(false);
    room.phase = 'OVER';
    expect(toPublicState(room, 'pb', 0).tiles.every((t) => t.face)).toBe(true);
  });
});
