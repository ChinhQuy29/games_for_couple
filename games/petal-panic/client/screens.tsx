import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PLAYER_COLORS } from '@gfc/kit/client';
import {
  CRITTERS,
  CRITTER_IDS,
  GARDENS,
  H,
  ITEMS,
  LAYOUTS,
  RULES,
  W,
  gardenOf,
  groundOf,
  type CritterId,
  type Dir,
  type Frame,
  type ItemId,
  type ThemeId,
} from '../shared';
import { Arena, newFeed, receive, trailOf } from './Arena';
import { drawCrate, drawCritter, drawGround, drawItem, drawSolid } from './art';
import { kit } from './kit';
import { Pad } from './Pad';
import { isMuted, setMuted } from './sounds';

const { useGame, useRoom, useFrame, LobbyShell, Choice } = kit;

/** A still (or gently moving) drawing, one tile in size. */
function Picture({ size, draw, moving }: { size: number; draw: (c: CanvasRenderingContext2D, t: number) => void; moving?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fn = useRef(draw);
  fn.current = draw;
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current!;
    const c = el.getContext('2d')!;
    const k = Math.min(2, window.devicePixelRatio || 1);
    el.width = el.height = size * k;
    let raf = 0;
    const go = () => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, el.width, el.height);
      c.setTransform((size * k) / 1.3, 0, 0, (size * k) / 1.3, (size * k) / 2, size * k * 0.62);
      fn.current(c, moving && !reduce ? performance.now() / 1000 : 1);
      if (moving && !reduce) raf = requestAnimationFrame(go);
    };
    go();
    return () => cancelAnimationFrame(raf);
  });
  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden />;
}

const Critter = ({ who, seat, size, happy }: { who: CritterId; seat: 0 | 1; size: number; happy?: boolean }) => (
  <Picture size={size} moving draw={(c, t) => drawCritter(c, who, seat, { face: 2, step: happy ? t : null, t })} />
);

function GardenThumb({ id }: { id: ThemeId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const px = 14;
    const ground = drawGround(id, px, 0.4);
    el.width = ground.width;
    el.height = ground.height;
    const c = el.getContext('2d')!;
    c.drawImage(ground, 0, 0);
    [...LAYOUTS[id]].forEach((what, i) => {
      if (what !== '#' && what !== '?') return;
      c.setTransform(px, 0, 0, px, (0.9 + (i % W)) * px, (0.9 + Math.floor(i / W)) * px);
      if (what === '#') drawSolid(c, id, i);
      else drawCrate(c, id, i);
    });
  }, [id]);
  return <canvas ref={ref} className="block w-full rounded-lg" aria-hidden />;
}

export function Lobby() {
  const { act } = useGame();
  const { s, me } = useRoom();
  const set = (patch: object) => act('settings:update', patch);
  return (
    <div className="flex flex-col gap-5">
      <section className="sticker p-4">
        <h2 className="mb-2 font-display text-xl font-extrabold">Pick your critter</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CRITTER_IDS.map((id) => {
            const mine = s.critters[me.id] === id;
            const theirs = s.players.some((p) => p.id !== me.id && s.critters[p.id] === id);
            return (
              <button
                key={id}
                aria-pressed={mine}
                onClick={() => act('critter', { critter: id })}
                className={`relative flex flex-col items-center rounded-2xl border-[3px] border-line p-2 transition-transform hover:-translate-y-0.5 ${mine ? 'bg-yellow text-on-accent' : 'bg-muted'}`}
              >
                <Critter who={id} seat={mine || !theirs ? s.mySeat : ((1 - s.mySeat) as 0 | 1)} size={84} happy={mine} />
                <span className="font-display text-lg font-extrabold leading-tight">{CRITTERS[id].name}</span>
                <span className="text-sm font-semibold">{CRITTERS[id].perk}</span>
                {theirs && <span className="absolute right-2 top-2 rounded-full bg-[#2b2140] px-2 text-xs font-bold text-white">{mine ? 'both' : 'theirs'}</span>}
              </button>
            );
          })}
        </div>
      </section>
      <LobbyShell
        startLabel="Into the garden! 🌸"
        howTo={
          <>
            <h2 className="font-display text-xl font-extrabold">How it works</h2>
            <p>
              🎮 Move with <b>WASD</b> or the <b>arrow keys</b>; <b>Space</b> plants a seed-bomb. On a phone, use the thumb pad and the flower.
            </p>
            <p>💥 It bursts after {RULES.fuse} seconds in a cross, breaks crates and sets off other seed-bombs. Your own can hurt you too!</p>
            <p>🎨 Bursts paint the ground. You're faster on your color and slower on theirs.</p>
            <p>🏆 Win a round by taking all their hearts, or by owning more ground when time runs out. In the last {RULES.bloomTime} seconds, every burst reaches further.</p>
            <ul className="grid gap-1 sm:grid-cols-2">
              {(Object.keys(ITEMS) as ItemId[]).map((id) => (
                <li key={id} className="flex items-center gap-2 text-sm">
                  <Picture size={34} draw={(c) => drawItem(c, id, 0)} />
                  <span>{ITEMS[id].label}</span>
                </li>
              ))}
            </ul>
          </>
        }
        settings={
          <>
            <Choice
              label="Garden"
              value={s.settings.garden}
              options={['random', ...GARDENS.map((g) => g.id)] as const}
              onPick={(garden) => set({ garden })}
              render={(g) => (g === 'random' ? '🎲 A new one each round' : `${gardenOf(g).emoji} ${gardenOf(g).name}`)}
            />
            {s.settings.garden !== 'random' && (
              <div>
                <GardenThumb id={s.settings.garden} />
                <p className="mt-1 text-sm font-semibold text-ink-soft">{gardenOf(s.settings.garden).hint}</p>
              </div>
            )}
            <Choice label="Rounds to win" value={s.settings.wins} options={[2, 3, 5] as const} onPick={(wins) => set({ wins })} />
            <Choice label="Round time" value={s.settings.seconds} options={[90, 120, 180] as const} onPick={(seconds) => set({ seconds })} render={(n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`} />
          </>
        }
      />
    </div>
  );
}

const KEYS: Record<string, Dir> = { KeyD: 1, ArrowRight: 1, KeyS: 2, ArrowDown: 2, KeyA: 3, ArrowLeft: 3, KeyW: 4, ArrowUp: 4 };

function PlayerBar({ seat, frame }: { seat: 0 | 1; frame: Frame | null }) {
  const { s } = useRoom();
  const p = s.players[seat];
  const r = frame?.runners[seat];
  if (!p || !r) return <div />;
  return (
    <div className={`sticker flex min-w-0 items-center gap-2 px-2 py-1 ${seat ? 'flex-row-reverse text-right' : ''}`}>
      <Critter who={s.critters[p.id]!} seat={seat} size={44} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-display font-extrabold leading-tight" style={{ color: PLAYER_COLORS[seat] }}>
          {p.id === s.you ? 'You' : p.name} <span aria-label={`${s.wins[seat]} rounds won`}>{'🌼'.repeat(s.wins[seat])}</span>
        </p>
        <p className="text-sm leading-tight" aria-label={`${r.hp} hearts`}>
          {'❤️'.repeat(Math.max(0, r.hp)) || '💫'}
        </p>
      </div>
      <p className="hidden whitespace-nowrap text-sm font-bold text-ink-soft sm:block" title="Seed-bombs, reach, speed">
        🌰{r.seeds} 🌸{r.range} 👟{r.speed}
      </p>
    </div>
  );
}

export function Play() {
  const { act, send } = useGame();
  const { s } = useRoom();
  const reduce = useReducedMotion();
  const feed = useRef(newFeed());
  if (!feed.current.last && s.frame) feed.current.last = s.frame;
  const [hud, setHud] = useState<Frame | null>(s.frame);
  const [mute, setMute] = useState(isMuted());
  const seat = s.mySeat;

  useFrame<Frame>((f) => receive(feed.current, f, seat, trailOf.get(feed.current) ?? []));
  useEffect(() => {
    const id = setInterval(() => setHud(feed.current.last), 100);
    return () => clearInterval(id);
  }, []);

  const steer = useCallback(
    (dir: Dir) => {
      const f = feed.current;
      if (f.dir === dir) return;
      f.dir = dir;
      // Carry on counting from the server's number after a reload.
      f.seq = Math.max(f.seq, f.last?.runners[seat].seq ?? 0) + 1;
      f.sent.push({ seq: f.seq, at: performance.now() });
      send('input', { dir, seq: f.seq });
    },
    [send, seat],
  );
  const plant = useCallback(() => {
    const me = feed.current.me;
    if (me) void act('plant', { x: Math.round(me.x), y: Math.round(me.y) });
  }, [act]);

  useEffect(() => {
    // The most recently pressed direction wins; letting go falls back to the one still held.
    let held: string[] = [];
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (!e.repeat) plant();
      } else if (KEYS[e.code]) {
        e.preventDefault();
        if (e.repeat) return;
        held = [...held.filter((k) => k !== e.code), e.code];
        steer(KEYS[e.code]!);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (!KEYS[e.code]) return;
      held = held.filter((k) => k !== e.code);
      steer(held.length ? KEYS[held[held.length - 1]!]! : 0);
    };
    const blur = () => {
      held = [];
      steer(0);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [steer, plant]);

  const critters = s.players.map((p) => s.critters[p.id]!) as [CritterId, CritterId];
  const names = s.players.map((p) => p.name) as [string, string];
  const t = hud?.t ?? -RULES.countdown;
  const left = Math.max(0, Math.ceil(s.settings.seconds - Math.max(0, t)));
  const bloom = left <= RULES.bloomTime;
  const [a, b] = groundOf(hud?.paint ?? '');
  const result = s.showingResult ? s.results[s.results.length - 1] : undefined;
  const g = gardenOf(s.garden);

  return (
    <main className="mx-auto flex w-full flex-1 flex-col gap-2 sm:max-w-[calc((100dvh-13.5rem)*1.337)] [@media(max-height:520px)]:max-w-[calc((100dvh-7.5rem)*1.337)]">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 [@media(max-height:520px)]:hidden">
        <PlayerBar seat={0} frame={hud} />
        <div className="text-center">
          <p className={`rounded-xl border-[3px] border-line px-3 font-mono text-xl font-bold sm:text-2xl ${bloom ? 'bg-pink text-white' : 'bg-[#1f1b2e] text-white'}`}>
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </p>
        </div>
        <PlayerBar seat={1} frame={hud} />
      </div>
      <div className="flex h-5 overflow-hidden rounded-full border-[3px] border-line bg-muted text-xs font-extrabold leading-none text-[#2b2140]" aria-label={`Ground: ${a} against ${b}`}>
        <div className="flex items-center justify-start pl-2 transition-[width]" style={{ width: `${(a / (W * H)) * 100}%`, background: PLAYER_COLORS[0] }}>
          {a > 8 && a}
        </div>
        <div className="flex-1" />
        <div className="flex items-center justify-end pr-2 transition-[width]" style={{ width: `${(b / (W * H)) * 100}%`, background: PLAYER_COLORS[1] }}>
          {b > 8 && b}
        </div>
      </div>
      <div className="relative">
        <Arena feed={feed} garden={s.garden} seat={seat} critters={critters} names={names} frozen={s.showingResult} />
        {/* On short screens (a phone held sideways) the status moves into the margins. */}
        {([0, 1] as const).map((i) => (
          <p key={i} className={`pointer-events-none fixed top-16 hidden text-sm font-bold leading-snug [@media(max-height:520px)]:block ${i ? 'right-4 text-right' : 'left-4'}`}>
            <span style={{ color: PLAYER_COLORS[i] }}>
              {i === seat ? 'You' : names[i]} {'🌼'.repeat(s.wins[i])}
            </span>
            <br />
            {'❤️'.repeat(Math.max(0, hud?.runners[i].hp ?? 0)) || '💫'}
            <br />
            {i === seat && `⏱️ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
          </p>
        ))}
        {t < 0 && !result && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl bg-black/35">
            <p className="sticker px-5 py-2 text-center font-display text-xl font-extrabold">
              {g.emoji} {g.name}
              <span className="block text-sm font-semibold text-ink-soft">{g.hint}</span>
            </p>
            <motion.p
              key={Math.ceil(-t)}
              initial={reduce ? false : { scale: 2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="font-display text-8xl font-extrabold text-white drop-shadow-[4px_4px_0_#2b2140]"
            >
              {Math.ceil(-t)}
            </motion.p>
          </div>
        )}
        {bloom && left > RULES.bloomTime - 3 && !result && (
          <p className="pointer-events-none absolute inset-x-0 top-1/3 text-center font-display text-4xl font-extrabold text-yellow drop-shadow-[3px_3px_0_#2b2140] sm:text-5xl">🌸 Full Bloom! Bigger bursts 🌸</p>
        )}
        {result && (
          <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/35">
            <motion.div initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="sticker px-8 py-4 text-center">
              <p className="font-display text-3xl font-extrabold">{result.winner === null ? '🤝 A draw!' : result.winner === seat ? '🌼 Your round!' : `🌼 ${names[result.winner]}'s round!`}</p>
              <p className="font-semibold text-ink-soft">
                {result.why === 'knockout' ? 'Knockout' : `Ground: ${result.ground[0]} to ${result.ground[1]}`} · {names[0]} {s.wins[0]} – {s.wins[1]} {names[1]}
              </p>
            </motion.div>
          </div>
        )}
        {hud?.paused && !result && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-black/45">
            <p className="sticker px-6 py-3 font-display text-xl font-extrabold">⏸️ Waiting for your partner to reconnect…</p>
          </div>
        )}
        <Pad onDir={steer} onPlant={plant} />
      </div>
      <div className="flex items-center justify-between text-sm font-semibold text-ink-soft [@media(max-height:520px)]:hidden">
        <span className="[@media(pointer:coarse)]:hidden">WASD or arrows to move · Space to plant</span>
        <button
          className="ml-auto rounded-full border-2 border-line px-3 py-0.5"
          onClick={(e) => {
            setMuted(!mute);
            setMute(!mute);
            // Give the keyboard back, or Space would press this button again.
            e.currentTarget.blur();
          }}
        >
          {mute ? '🔇 Sound off' : '🔊 Sound on'}
        </button>
      </div>
    </main>
  );
}

export function Over() {
  const { act, leave } = useGame();
  const { s, me } = useRoom();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const winner = (s.wins[0] > s.wins[1] ? 0 : 1) as 0 | 1;
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5">
      <motion.h1
        initial={reduce ? false : { scale: 1.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="sticker self-center !bg-yellow px-6 py-3 text-center font-display text-4xl font-extrabold text-on-accent"
      >
        {winner === s.mySeat ? '🏆 You win the garden!' : `🏆 ${s.players[winner]?.name} wins the garden!`}
      </motion.h1>
      <section className="grid grid-cols-2 gap-3">
        {s.players.map((p, i) => (
          <div key={p.id} className="sticker flex flex-col items-center p-4 text-center">
            <Critter who={s.critters[p.id]!} seat={i as 0 | 1} size={i === winner ? 130 : 100} happy={i === winner} />
            <p className="font-display text-xl font-extrabold" style={{ color: PLAYER_COLORS[i] }}>
              {p.name}
            </p>
            <p className="font-display text-4xl font-extrabold">{s.wins[i as 0 | 1]}</p>
          </div>
        ))}
      </section>
      <ol className="sticker space-y-1 p-4 font-semibold">
        {s.results.map((r, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span>
              {gardenOf(r.garden).emoji} {gardenOf(r.garden).name}
            </span>
            <span className="text-right">
              {r.winner === null ? 'Draw' : s.players[r.winner]?.name} · {r.why === 'knockout' ? 'knockout' : `ground ${r.ground[0]}–${r.ground[1]}`}
            </span>
          </li>
        ))}
      </ol>
      {me.isHost ? (
        <button className="btn btn-pink w-full" onClick={() => act('game:again')}>
          🌸 Play again
        </button>
      ) : (
        <p className="text-center text-ink-soft">The host can start another match.</p>
      )}
      <div className="flex gap-3">
        <button
          className="btn btn-ghost flex-1"
          onClick={async () => {
            await leave();
            navigate('/petal');
          }}
        >
          🏠 Leave
        </button>
        {me.isHost && (
          <button className="btn btn-sky flex-1" onClick={() => act('game:rematch')}>
            ⚙️ Critters & settings
          </button>
        )}
      </div>
    </main>
  );
}
