import { describe, expect, it } from 'vitest';
import { addPlayer, seededRng } from '@gfc/kit/server';
import { MAX_LEAD, SCORING, SONGS, beatOf, barsOf, buildChart, gradeOf, lengthOf, songOf, type Level } from '../../shared';
import * as game from '../game';
import { toPublicState } from '../index';

const LEVELS: Level[] = ['easy', 'normal', 'hard'];
const ctxAt = (now: number) => ({ now, rng: seededRng(4) });

function started(level: Level = 'normal') {
  const room = game.newRoom('ABCD', ctxAt(0));
  addPlayer(room, { id: 'pa', token: 'token-aaaaaaaaaa', name: 'Alex' });
  addPlayer(room, { id: 'pb', token: 'token-bbbbbbbbbb', name: 'Bao' });
  room.first = 'host';
  game.updateSettings(room, 'pa', { level });
  game.startGame(room, 'pa', ctxAt(0));
  const chart = game.chartOf(room);
  /** When a beat happens, on the server's clock. */
  const at = (beat: number) => ctxAt(room.startsAt + beat * beatOf(songOf(room.song)) * 1000);
  return { room, chart, at };
}

describe('songs', () => {
  it.each(SONGS)('$name is written out in full', (s) => {
    for (const bar of [s.kick, s.snare, s.hat, s.bass]) expect(bar).toHaveLength(16);
    for (const tune of s.tunes) expect(tune).toHaveLength(16);
    expect(s.sections).toEqual(expect.arrayContaining(['steps', 'combo', 'echo']));
    expect(s.sections.at(-1)).toBe('combo');
    expect(lengthOf(s)).toBeGreaterThan(60);
    expect(lengthOf(s)).toBeLessThan(100);
  });
});

describe('charts', () => {
  it.each(SONGS.flatMap((s) => LEVELS.map((l) => [s.id, l] as const)))('%s on %s can be danced', (id, level) => {
    const song = songOf(id);
    for (let seed = 0; seed < 30; seed++) {
      const { notes, echoes } = buildChart(song, level, seed);
      let last = -1;
      let run = 0;
      notes.forEach((n, i) => {
        // In order, never two at once, all before the song ends, half a beat apart at least.
        expect(n.beat - last).toBeGreaterThanOrEqual(0.5);
        last = n.beat;
        expect(n.beat).toBeLessThan(barsOf(song) * 4);
        run = n.dir && n.dir === notes[i - 1]?.dir ? run + 1 : 1;
        expect(run).toBeLessThan(3);
        if (n.chain) {
          expect(n.chain.length).toBeGreaterThanOrEqual(3);
          // Never more than five taps a second.
          expect(n.chain.length / ((n.beat - n.from!) * beatOf(song))).toBeLessThan(5);
          expect(notes.some((o) => o !== n && o.beat >= n.from! && o.beat <= n.beat)).toBe(false);
        }
      });
      // Both lead equally often, and nothing else happens meanwhile.
      expect(echoes.filter((e) => e.turn === 0)).toHaveLength(echoes.length / 2);
      for (const e of echoes) expect(notes.some((n) => n.beat >= e.beat && n.beat < e.beat + 8)).toBe(false);
    }
  });

  it('come out the same from the same seed, and harder levels are busier', () => {
    const song = SONGS[1]!;
    expect(buildChart(song, 'hard', 7)).toEqual(buildChart(song, 'hard', 7));
    expect(buildChart(song, 'hard', 7)).not.toEqual(buildChart(song, 'hard', 8));
    const size = (l: Level) => buildChart(song, l, 7).notes.length;
    expect(size('easy')).toBeLessThan(size('normal'));
    expect(size('normal')).toBeLessThan(size('hard'));
  });
});

describe('scoring', () => {
  it('grades by how far off the beat you are, early or late', () => {
    expect([0, -50, 80, -95, 140, 141, null].map(gradeOf)).toEqual(['perfect', 'perfect', 'great', 'great', 'good', 'miss', 'miss']);
  });

  it('counts each note once, and a streak makes the next ones worth more', () => {
    const { room, chart, at } = started();
    game.hitNote(room, 'pa', 0, 10, at(chart.notes[0]!.beat));
    game.hitNote(room, 'pa', 0, 0, at(chart.notes[0]!.beat));
    expect(room.stats[0]).toMatchObject({ score: 100, perfect: 1, streak: 1 });
    game.hitNote(room, 'pa', 1, 0, at(chart.notes[1]!.beat));
    expect(room.stats[0].score).toBeGreaterThan(200);
    game.hitNote(room, 'pa', 2, null, at(chart.notes[2]!.beat));
    expect(room.stats[0]).toMatchObject({ streak: 0, best: 2, miss: 1 });
    expect(room.moves[0]).toMatchObject({ n: 3, kind: 'miss' });
    expect(room.stats[1].score).toBe(0);
  });

  it('pays for a combo by its length', () => {
    const { room, chart, at } = started();
    const i = chart.notes.findIndex((n) => n.chain);
    game.hitNote(room, 'pb', i, 0, at(chart.notes[i]!.beat));
    expect(room.stats[1]).toMatchObject({ combos: 1, score: Math.round(100 * chart.notes[i]!.chain!.length * SCORING.perLink) });
    expect(room.moves[1]!.kind).toBe('finish');
  });

  it("doesn't believe a hit on something far in the future", () => {
    const { room, chart } = started();
    expect(() => game.hitNote(room, 'pa', chart.notes.length - 1, 0, ctxAt(room.startsAt))).toThrow(expect.objectContaining({ code: 'TOO_EARLY' }));
  });
});

describe('lead and follow', () => {
  it('the leader makes up steps, the other echoes them, and a miss pays the leader', () => {
    const { room, chart, at } = started();
    const { beat } = chart.echoes[0]!;
    game.lead(room, 'pb', 0, 0, 1, 0, at(beat));
    expect(room.leads[0]).toBeUndefined(); // not their turn to lead
    game.lead(room, 'pa', 0, 0, 1, 0, at(beat));
    game.lead(room, 'pa', 0, 0, 2, 0, at(beat));
    game.lead(room, 'pa', 0, 3, 4, 20, at(beat + 1.5));
    expect(room.leads[0]).toEqual([{ slot: 0, dir: 1 }, { slot: 3, dir: 4 }]);
    const before = room.stats[0].score;
    game.follow(room, 'pa', 0, 0, 0, at(beat + 4)); // leaders can't echo themselves
    game.follow(room, 'pb', 0, 5, 0, at(beat + 6.5)); // nothing there
    expect(room.stats[1].perfect).toBe(0);
    game.follow(room, 'pb', 0, 0, 0, at(beat + 4));
    expect(room.stats[1].score).toBe(100);
    game.follow(room, 'pb', 0, 3, null, at(beat + 5.5));
    expect(room.stats[0]).toMatchObject({ stumped: 1, score: before + SCORING.stump });
  });

  it('then the other one leads', () => {
    const { room, chart, at } = started();
    game.lead(room, 'pb', 1, 2, 3, 0, at(chart.echoes[1]!.beat + 1));
    expect(room.leads[1]).toHaveLength(1);
  });

  it.each(LEVELS)('a move on %s has a limit', (level) => {
    const { room, chart, at } = started(level);
    for (let slot = 0; slot < 8; slot++) game.lead(room, 'pa', 0, slot, 1, 0, at(chart.echoes[0]!.beat + slot / 2));
    expect(room.leads[0]).toHaveLength(MAX_LEAD[level]);
  });
});

describe('the end of a song', () => {
  it('comes by itself; what never arrived was missed; the better score wins', () => {
    const { room, chart, at } = started();
    chart.notes.forEach((n, i) => {
      game.hitNote(room, 'pa', i, 0, at(n.beat));
      if (i % 2) game.hitNote(room, 'pb', i, 0, at(n.beat));
    });
    expect(game.tick(room, ctxAt(game.wakeAt(room)! - 1))).toBe(false);
    expect(game.tick(room, ctxAt(game.wakeAt(room)!))).toBe(true);
    expect(room.phase).toBe('OVER');
    expect(game.winnerOf(room)).toBe(0);
    expect(room.wins).toEqual({ pa: 1 });
    expect(room.stats[1].miss).toBe(Math.ceil(chart.notes.length / 2));
    expect(room.sync).toBeCloseTo(Math.floor(chart.notes.length / 2) / chart.notes.length);
    expect(game.wakeAt(room)).toBeNull();
  });

  it('then the host starts another, and the other one leads first', () => {
    const { room } = started();
    game.finish(room);
    expect(() => game.playAgain(room, 'pb', ctxAt(1))).toThrow();
    game.playAgain(room, 'pa', ctxAt(1));
    expect(room).toMatchObject({ phase: 'PLAY', firstLead: 1, leads: {} });
    expect(room.stats[0].miss).toBe(0);
  });

  it('a random song is never the one just played', () => {
    const { room } = started();
    room.settings.song = 'random';
    for (let i = 0; i < 12; i++) {
      const last = room.song;
      game.finish(room);
      game.playAgain(room, 'pa', { now: i, rng: seededRng(i) });
      expect(room.song).not.toBe(last);
    }
  });
});

describe('view', () => {
  it('has both outfits and no tokens', () => {
    const { room } = started();
    const v = toPublicState(room, 'pb', 0);
    expect(v.mySeat).toBe(1);
    expect(v.outfits.pa!.dancer).not.toBe(v.outfits.pb!.dancer);
    expect(JSON.stringify(v)).not.toContain('token-');
  });
});
