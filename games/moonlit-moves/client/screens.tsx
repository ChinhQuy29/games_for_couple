import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PLAYER_COLORS, useIsTouch } from '@gfc/kit/client';
import { DANCERS, DANCER_IDS, LOOKS, LOOK_IDS, MAX_LEAD, SONGS, buildChart, lengthOf, songOf, type Dir, type Level, type Outfit, type SongId } from '../shared';
import { awake, lag, metronome, playAt, pluck, prepare, saveLag, savedLag, sparkle, thud, wake } from './audio';
import { IDLE, blend, drawDancer, poseFor } from './dancers';
import { Judge } from './judge';
import { kit } from './kit';
import { DIR_COLOR, Stage, type Fx } from './Stage';

const { useGame, useRoom, LobbyShell, Choice } = kit;

/** A dancer on their own, grooving (or striking poses when they've won). */
function Portrait({ outfit, seat, size, party }: { outfit: Outfit; seat: 0 | 1; size: number; party?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  const now = useRef({ outfit, seat, party });
  now.current = { outfit, seat, party };
  useEffect(() => {
    const el = ref.current!;
    const c = el.getContext('2d')!;
    const k = Math.min(2, window.devicePixelRatio || 1);
    el.width = el.height = size * k;
    let pose = IDLE[0]!;
    let raf = 0;
    const go = () => {
      const p = now.current;
      const t = reduce ? 1 : performance.now() / 1000;
      const n = Math.floor(t * 1.8);
      const target = p.party ? poseFor(n % 4 === 3 ? 'finish' : 'step', ((n % 4) + 1) as Dir, n) : IDLE[n % 2]!;
      pose = blend(pose, target, 0.16);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, el.width, el.height);
      const s = (size * k) / 1.12;
      c.setTransform(s, 0, 0, s, (size * k) / 2, size * k * 0.95);
      drawDancer(c, p.outfit.dancer, p.outfit.look, PLAYER_COLORS[p.seat], pose, { t, happy: p.party });
      if (!reduce) raf = requestAnimationFrame(go);
    };
    go();
    return () => cancelAnimationFrame(raf);
  }, [size, reduce, outfit.dancer, outfit.look, seat]);
  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden />;
}

const GAP = 600;
const TAPS = 12;

/** Tap along to find out how late the sound arrives (wireless headphones can be very late). */
function TimingTest() {
  const [lagMs, setLagMs] = useState(savedLag());
  const [count, setCount] = useState<number | null>(null);
  const run = useRef<{ first: number; offs: number[] } | null>(null);

  const tap = useCallback((at: number) => {
    const r = run.current;
    if (!r) return;
    const n = Math.round((at - r.first) / GAP);
    if (n < 0 || n >= TAPS) return;
    r.offs.push(at - r.first - n * GAP);
    setCount(r.offs.length);
  }, []);

  useEffect(() => {
    if (count === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      e.preventDefault();
      tap(e.timeStamp);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [count === null, tap]);

  const end = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(end.current), []);
  const start = () => {
    run.current = { first: metronome(TAPS, GAP), offs: [] };
    setCount(0);
    end.current = setTimeout(() => {
      // The first taps are people finding the beat.
      const offs = run.current!.offs.slice(2).sort((a, b) => a - b);
      run.current = null;
      setCount(null);
      if (offs.length < 4) return;
      const mid = Math.max(-50, Math.min(400, offs[Math.floor(offs.length / 2)]!));
      saveLag(mid);
      setLagMs(Math.round(mid));
    }, 600 + TAPS * GAP);
  };

  return (
    <div>
      <p className="mb-1 font-display font-bold">🎧 Timing (just for you)</p>
      {count === null ? (
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-soft">
          <button className="btn btn-ghost !px-4 !py-1 !text-base" onClick={start}>
            {lagMs === null ? 'Test my timing' : 'Test again'}
          </button>
          {lagMs === null ? <span>Do this if hits feel early or late, above all with wireless headphones.</span> : <span>Set to {lagMs} ms.</span>}
          {lagMs !== null && (
            <button
              className="underline"
              onClick={() => {
                saveLag(null);
                setLagMs(null);
              }}
            >
              Reset
            </button>
          )}
        </div>
      ) : (
        <button className="btn btn-pink w-full touch-none" onPointerDown={(e) => tap(e.timeStamp)}>
          Tap here (or press Space) on every tick · {count}/{TAPS}
        </button>
      )}
    </div>
  );
}

const LEVEL_LABEL: Record<Level, string> = { easy: '😌 Easy', normal: '🙂 Normal', hard: '🔥 Hard' };

export function Lobby() {
  const { act } = useGame();
  const { s, me } = useRoom();
  const set = (patch: object) => act('settings:update', patch);
  const mine = s.outfits[me.id]!;
  const stop = useRef<() => void>(() => undefined);
  const [playing, setPlaying] = useState<SongId | null>(null);
  useEffect(() => () => stop.current(), []);

  async function listen(id: SongId) {
    stop.current();
    if (playing === id) return setPlaying(null);
    wake();
    setPlaying(id);
    const buffer = await prepare(id);
    const song = songOf(id);
    // From the first real bar, for a dozen seconds.
    const halt = playAt(buffer, performance.now() - (8 * 60_000) / song.bpm, 12);
    const timer = setTimeout(() => setPlaying(null), 12_000);
    stop.current = () => {
      halt();
      clearTimeout(timer);
    };
  }

  const song = s.settings.song;
  return (
    <div className="flex flex-col gap-5">
      <section className="sticker p-4">
        <h2 className="mb-2 font-display text-xl font-extrabold">Who's dancing?</h2>
        <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
          <div className="mx-auto rounded-2xl border-[3px] border-line bg-[#3a2d58]">
            <Portrait outfit={mine} seat={s.mySeat} size={190} />
          </div>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-4 gap-2">
              {DANCER_IDS.map((id) => (
                <button
                  key={id}
                  aria-pressed={mine.dancer === id}
                  onClick={() => act('outfit', { dancer: id })}
                  className={`flex flex-col items-center rounded-2xl border-[3px] border-line p-1 ${mine.dancer === id ? 'bg-yellow text-on-accent' : 'bg-muted'}`}
                >
                  <Portrait outfit={{ dancer: id, look: 'none' }} seat={s.mySeat} size={72} />
                  <span className="font-display font-extrabold leading-tight">{DANCERS[id].name}</span>
                  <span className="text-xs font-semibold">{DANCERS[id].what}</span>
                </button>
              ))}
            </div>
            <Choice label="Wearing" value={mine.look} options={LOOK_IDS} onPick={(look) => act('outfit', { look })} render={(l) => LOOKS[l]} />
          </div>
        </div>
      </section>
      <LobbyShell
        startLabel="Hit the floor! 🌙"
        howTo={
          <>
            <h2 className="font-display text-xl font-extrabold">How it works</h2>
            <p>
              🎵 Steps ride toward the ring. Press that <b>arrow</b> (or WASD) as they reach it.
            </p>
            <p>
              ⭐ <b>Combos:</b> tap out the row of arrows at your own pace, then press <b>Space</b> as the star reaches the ring. One wrong arrow and you start the row again.
            </p>
            <p>
              🪞 <b>Lead &amp; follow:</b> one of you makes up a move (up to {MAX_LEAD[s.settings.level]} steps), the other echoes it. Every step they miss is a bonus for the leader.
            </p>
            <p>🔥 Streaks are worth up to double. The music plays on your own device, so the distance between you doesn't matter.</p>
          </>
        }
        settings={
          <>
            <Choice
              label="Song"
              value={song}
              options={['random', ...SONGS.map((x) => x.id)] as const}
              onPick={(id) => set({ song: id })}
              render={(id) => (id === 'random' ? '🎲 Surprise us' : `${songOf(id).emoji} ${songOf(id).name}`)}
            />
            {song !== 'random' && (
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-soft">
                <button className="btn btn-sky !px-4 !py-1 !text-base" onClick={() => void listen(song)}>
                  {playing === song ? '⏹️ Stop' : '▶️ Listen'}
                </button>
                <span>
                  {songOf(song).mood} · {songOf(song).bpm} BPM · {Math.floor(lengthOf(songOf(song)) / 60)}:{String(Math.round(lengthOf(songOf(song)) % 60)).padStart(2, '0')}
                </span>
              </div>
            )}
            <Choice label="Level" value={s.settings.level} options={['easy', 'normal', 'hard'] as const} onPick={(level) => set({ level })} render={(l) => LEVEL_LABEL[l]} />
            <kit.FirstChoice label="✨ Who leads first?" />
            <TimingTest />
          </>
        }
      />
    </div>
  );
}

const KEYS: Record<string, Dir> = { KeyD: 1, ArrowRight: 1, KeyS: 2, ArrowDown: 2, KeyA: 3, ArrowLeft: 3, KeyW: 4, ArrowUp: 4 };
const DIR_NAME: Record<Dir, string> = { 1: 'Right', 2: 'Down', 3: 'Left', 4: 'Up' };

/** Phone buttons: one row under an upright phone, a column on each side of a sideways one. */
function Pads({ onDir, onFinish }: { onDir: (d: Dir, at: number) => void; onFinish: (at: number) => void }) {
  if (!useIsTouch()) return null;
  const arrow = (d: Dir) => (
    <button
      key={d}
      aria-label={DIR_NAME[d]}
      className="pointer-events-auto flex min-h-0 flex-1 touch-none select-none items-center justify-center rounded-2xl border-[3px] border-line text-3xl text-[#1d1533] active:brightness-125"
      style={{ background: DIR_COLOR[d] }}
      onPointerDown={(e) => {
        e.preventDefault();
        onDir(d, e.timeStamp);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span style={{ transform: `rotate(${(d - 1) * 90}deg)` }}>➤</span>
    </button>
  );
  const finish = (
    <button
      aria-label="Finish"
      className="pointer-events-auto flex min-h-0 flex-1 touch-none select-none items-center justify-center rounded-2xl border-[3px] border-line bg-pink text-3xl active:brightness-125"
      onPointerDown={(e) => {
        e.preventDefault();
        onFinish(e.timeStamp);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      ⭐
    </button>
  );
  return (
    <>
      <div className="flex h-28 gap-2 landscape:hidden">
        {arrow(3)}
        {arrow(2)}
        {finish}
        {arrow(4)}
        {arrow(1)}
      </div>
      <div className="pointer-events-none fixed inset-x-2 bottom-2 top-14 z-30 hidden justify-between landscape:flex">
        <div className="flex w-[7.5rem] flex-col gap-2">
          {arrow(3)}
          {arrow(2)}
          {finish}
        </div>
        <div className="flex w-[7.5rem] flex-col gap-2">
          {arrow(4)}
          {arrow(1)}
          {finish}
        </div>
      </div>
    </>
  );
}

export function Play() {
  const { send, clockOffset } = useGame();
  const { s } = useRoom();
  const song = songOf(s.song);
  const chart = useMemo(() => buildChart(song, s.level, s.seed), [song, s.level, s.seed]);
  const judge = useRef<Judge | null>(null);
  const fx = useRef<Fx[]>([]);
  const [quiet, setQuiet] = useState(false);
  // When the song's first beat falls, on this device's own clock. Fixed for the whole song.
  const offset = useRef(clockOffset);
  offset.current = clockOffset;
  const zero = useRef(0);
  if (!zero.current) zero.current = performance.now() + (s.startsAt - (Date.now() + clockOffset));
  const late = useRef(0);
  const clock = useCallback(() => performance.now() - zero.current - late.current, []);
  const leads = useRef(s.leads);
  leads.current = s.leads;

  useEffect(() => {
    zero.current = performance.now() + (s.startsAt - (Date.now() + offset.current));
    fx.current = [];
    let last = 0;
    const j = new Judge(
      song,
      chart,
      s.mySeat,
      s.firstLead,
      performance.now() - zero.current,
      (event, payload) => send(event, payload),
      (f) => {
        // Distinct times, so each one is acted out.
        last = Math.max(performance.now(), last + 0.01);
        fx.current = [...fx.current.slice(-12), { ...f, at: last }];
        if (f.kind === 'finish') sparkle(song);
        else if (f.kind === 'miss' || f.kind === 'slip') thud();
        else pluck(song, f.dir);
      },
    );
    j.setLeads(leads.current);
    judge.current = j;
    let stop: () => void = () => undefined;
    let gone = false;
    wake();
    void prepare(song.id).then(
      (buffer) => {
        if (gone) return;
        stop = playAt(buffer, zero.current);
      },
      () => undefined,
    );
    const id = setInterval(() => {
      late.current = lag();
      setQuiet(!awake());
      j.update(performance.now() - zero.current - late.current);
    }, 40);
    return () => {
      gone = true;
      stop();
      clearInterval(id);
    };
  }, [song, chart, s.mySeat, s.firstLead, s.startsAt, send]);

  useEffect(() => judge.current?.setLeads(s.leads), [s.leads]);

  const hit = useCallback((dir: Dir, at: number) => judge.current?.press(dir, at - zero.current - late.current), []);
  const finish = useCallback((at: number) => judge.current?.finish(at - zero.current - late.current), []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const dir = KEYS[e.code];
      if (!dir && e.code !== 'Space') return;
      e.preventDefault();
      if (e.repeat) return;
      wake();
      if (dir) hit(dir, e.timeStamp);
      else finish(e.timeStamp);
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [hit, finish]);

  const names = s.players.map((p) => p.name) as [string, string];
  const touch = useIsTouch();
  return (
    <main
      className={`mx-auto flex w-full flex-1 flex-col gap-3 ${
        // Sideways touch screens have buttons in the margins.
        touch ? 'landscape:max-w-[min(calc(100vw-18rem),calc((100dvh-5.5rem)*1.78))]' : 'landscape:max-w-[calc((100dvh-8.5rem)*1.78)]'
      }`}
    >
      <div className="relative aspect-[4/5] w-full landscape:aspect-video">
        <Stage clock={clock} judge={judge} fx={fx} song={song} chart={chart} state={s} names={names} />
        {quiet && (
          <button className="btn btn-pink absolute left-1/2 top-1/4 -translate-x-1/2" onClick={() => wake()}>
            🔊 Turn the sound on
          </button>
        )}
      </div>
      <Pads onDir={hit} onFinish={finish} />
      <p className="text-center text-sm font-semibold text-ink-soft [@media(max-height:520px)]:hidden [@media(pointer:coarse)]:hidden">Arrows or WASD on the beat · Space to finish a combo</p>
    </main>
  );
}

const syncWords = (v: number) => (v > 0.85 ? 'One heartbeat 💞' : v > 0.6 ? 'Lovely together' : v > 0.35 ? 'Finding your rhythm' : 'Two very different songs');

export function Over() {
  const { act, leave } = useGame();
  const { s, me } = useRoom();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [a, b] = s.stats;
  const winner = a.score === b.score ? null : a.score > b.score ? 0 : 1;
  const song = songOf(s.song);
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4">
      <motion.h1
        initial={reduce ? false : { scale: 1.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="sticker self-center !bg-yellow px-6 py-3 text-center font-display text-3xl font-extrabold text-on-accent sm:text-4xl"
      >
        {winner === null ? '🤝 A perfect tie!' : winner === s.mySeat ? '🏆 You own the floor!' : `🏆 ${s.players[winner]?.name} owns the floor!`}
      </motion.h1>
      <p className="text-center font-semibold text-ink-soft">
        {song.emoji} {song.name} · {LEVEL_LABEL[s.level]}
      </p>
      <section className="grid grid-cols-2 gap-3">
        {s.players.map((p, i) => {
          const st = s.stats[i as 0 | 1];
          return (
            <div key={p.id} className="sticker flex flex-col items-center p-3 text-center">
              <Portrait outfit={s.outfits[p.id]!} seat={i as 0 | 1} size={140} party={winner === i || winner === null} />
              <p className="font-display text-xl font-extrabold" style={{ color: PLAYER_COLORS[i] }}>
                {p.name} {'👑'.repeat(Math.min(5, s.wins[p.id] ?? 0))}
              </p>
              <p className="font-display text-3xl font-extrabold">{st.score.toLocaleString('en-US')}</p>
              <p className="text-sm font-semibold">
                ✨ {st.perfect} perfect · {st.great} great · {st.good} good · {st.miss} missed
              </p>
              <p className="text-sm font-semibold">
                🔥 {st.best} in a row · ⭐ {st.combos} combos · 😏 {st.stumped} stumped
              </p>
            </div>
          );
        })}
      </section>
      <section className="sticker p-4 text-center">
        <p className="font-display text-xl font-extrabold">
          In sync: {Math.round(s.sync * 100)}% · {syncWords(s.sync)}
        </p>
        <p className="text-sm font-semibold text-ink-soft">How many of the steps you both hit.</p>
      </section>
      {me.isHost ? (
        <button className="btn btn-pink w-full" onClick={() => act('game:again')}>
          🌙 {s.settings.song === 'random' ? 'Another song' : 'Dance it again'}
        </button>
      ) : (
        <p className="text-center text-ink-soft">The host can start another song.</p>
      )}
      <div className="flex gap-3">
        <button
          className="btn btn-ghost flex-1"
          onClick={async () => {
            await leave();
            navigate('/moonlit');
          }}
        >
          🏠 Leave
        </button>
        {me.isHost && (
          <button className="btn btn-sky flex-1" onClick={() => act('game:rematch')}>
            🎵 Song &amp; outfits
          </button>
        )}
      </div>
    </main>
  );
}
