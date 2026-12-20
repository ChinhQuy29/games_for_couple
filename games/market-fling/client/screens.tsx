import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PLAYER_COLORS } from '@gfc/kit/client';
import {
  FRUITS,
  FRUIT_IDS,
  MUZZLE,
  PLACES,
  RULES,
  TICK,
  VENDORS,
  VENDOR_IDS,
  WATER,
  WORLD,
  flightSecs,
  simulate,
  type FruitId,
  type PlaceId,
  type PublicState,
  type VendorId,
} from '../shared';
import { drawBlock, drawBoat, drawFruit, drawSky, drawVendor, drawWater } from './art';
import { kit } from './kit';

const { useGame, useRoom, LobbyShell, Choice, FirstChoice } = kit;

function Portrait({ who, color, size }: { who: VendorId; color: string; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const k = Math.min(2, window.devicePixelRatio || 1);
    el.width = el.height = size * k;
    const c = el.getContext('2d')!;
    c.setTransform((size * k) / 170, 0, 0, (size * k) / 170, size * k * 0.46, size * k * 0.56);
    drawVendor(c, who, color, { t: 1 });
  }, [who, color, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden />;
}

export function Lobby() {
  const { act } = useGame();
  const { s, me } = useRoom();
  return (
    <div className="flex flex-col gap-5">
      <section className="sticker p-4">
        <h2 className="mb-2 font-display text-xl font-extrabold">Who's on your boat?</h2>
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {VENDOR_IDS.map((id) => {
            const mine = s.vendors[me.id] === id;
            return (
              <button key={id} aria-pressed={mine} onClick={() => act('vendor', { vendor: id })} className={`flex flex-col items-center rounded-2xl border-[3px] border-line p-1 ${mine ? 'bg-yellow text-on-accent' : 'bg-muted'}`}>
                <Portrait who={id} color={PLAYER_COLORS[s.mySeat]} size={76} />
                <span className="font-display font-extrabold leading-tight">{VENDORS[id].name}</span>
                <span className="text-center text-xs font-semibold">{VENDORS[id].what}</span>
              </button>
            );
          })}
        </div>
      </section>
      <LobbyShell
        startLabel="Cast off! 🛶"
        howTo={
          <>
            <h2 className="font-display text-xl font-extrabold">How it works</h2>
            <p>🥭 Take turns throwing. Set the angle and the power with the sliders, or <b>drag from your boat</b> toward where you want to throw.</p>
            <p>🍃 Check the wind: it changes every turn and pushes the fruit along.</p>
            <p>🛶 You can paddle a little before you throw. You have {RULES.turnMs / 1000} seconds a turn.</p>
            <ul className="grid gap-1 text-sm">
              {FRUIT_IDS.map((f) => (
                <li key={f}>
                  {FRUITS[f].emoji} <b>{FRUITS[f].name}</b>
                  {FRUITS[f].stock > 0 ? ` ×${FRUITS[f].stock}` : ''}: {FRUITS[f].what}
                </li>
              ))}
            </ul>
            <p>⏰ After {RULES.rushFrom} throws it's rush hour: everything hurts more.</p>
          </>
        }
        settings={
          <>
            <FirstChoice label="🥭 Who throws first?" />
            <Choice
              label="Where"
              value={s.settings.place}
              options={['random', ...(Object.keys(PLACES) as PlaceId[])] as const}
              onPick={(place) => act('settings:update', { place })}
              render={(p) => (p === 'random' ? '🎲 Anywhere' : `${PLACES[p].emoji} ${PLACES[p].name}`)}
            />
            {s.settings.place !== 'random' && <p className="text-sm font-semibold text-ink-soft">{PLACES[s.settings.place].hint}</p>}
          </>
        }
      />
    </div>
  );
}

interface Aim {
  angle: number;
  power: number;
  fruit: FruitId;
}

/** The throw being watched: which, and when it started here. */
interface Watch {
  n: number;
  at: number;
}

function Scene({ state, aim, watch, live, onAim }: { state: PublicState; aim: Aim; watch: React.MutableRefObject<Watch>; live: boolean; onAim: (a: { angle: number; power: number }) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const now = useRef({ state, aim, live });
  now.current = { state, aim, live };

  useEffect(() => {
    const el = ref.current!;
    const c = el.getContext('2d')!;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let k = 1;
    const fit = () => {
      const w = el.clientWidth * Math.min(2, window.devicePixelRatio || 1);
      if (!w) return;
      el.width = Math.round(w);
      el.height = Math.round((w * WORLD.h) / WORLD.w);
      k = el.width / WORLD.w;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const boats = [...now.current.state.boats];
    let raf = 0;
    let before = performance.now();
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { state: s, aim: a, live: on } = now.current;
      const real = performance.now();
      const dt = Math.min(0.1, (real - before) / 1000);
      before = real;
      const t = calm ? 1 : real / 1000;
      const shot = s.shot;
      const age = shot && watch.current.n === shot.n ? (real - watch.current.at) / 1000 : 99;
      c.setTransform(k, 0, 0, k, 0, 0);
      drawSky(c, s.place, t, s.wind);
      drawWater(c, s.place, t, false);
      for (const b of PLACES[s.place].blocks) drawBlock(c, b, t, s.wind);

      const lands = shot ? flightSecs(shot.flights) : 0;
      for (const i of [0, 1] as const) {
        boats[i]! += (s.boats[i] - boats[i]!) * Math.min(1, dt * 8);
        const p = s.players[i];
        const hit = !!shot && shot.hurt[i] < 0 && age > lands - 0.1 && age < lands + 1.3;
        const hp = shot && age < lands ? shot.before[i] : s.hp[i];
        const mine = i === s.mySeat && on;
        const arm = mine ? (a.angle * Math.PI) / 180 : shot?.by === i && age < 1 ? (shot.angle * Math.PI) / 180 : 0.5;
        c.save();
        c.translate(boats[i]!, WATER + Math.sin(t * 1.5 + i * 2) * 4 + (hp <= 0 ? 34 : 0));
        c.rotate((hit ? Math.sin(real / 40) * 0.07 : Math.sin(t * 1.1 + i) * 0.015) + (hp <= 0 ? (i ? -0.18 : 0.18) : 0));
        c.scale(i ? -1 : 1, 1);
        drawBoat(c, (p && s.vendors[p.id]) || VENDOR_IDS[i]!, PLAYER_COLORS[i]!, { t: t + i, hurt: hit, happy: !!shot && shot.hurt[1 - i]! < 0 && age > lands && age < lands + 1.5, out: hp <= 0 }, arm);
        c.restore();
        if (p) {
          label(c, p.id === s.you ? 'You' : p.name, boats[i]!, 470, 34, PLAYER_COLORS[i]!);
          // Health over the boat
          const w = 170;
          c.fillStyle = '#2b2140';
          c.beginPath();
          c.roundRect(boats[i]! - w / 2 - 5, 483, w + 10, 26, 13);
          c.fill();
          c.fillStyle = hp > 50 ? '#3ddc97' : hp > 25 ? '#ffc93c' : '#ff5d5d';
          c.beginPath();
          c.roundRect(boats[i]! - w / 2, 488, Math.max(hp > 0 ? 12 : 0, (w * hp) / RULES.hp), 16, 8);
          c.fill();
        }
      }

      // Aiming: the first half second or so of the real curve, wind and all.
      if (on && a.fruit !== 'tea') {
        const [f] = simulate({ seat: s.mySeat, ...a }, s.boats, PLACES[s.place].blocks, s.wind);
        for (let i = 1; i < Math.min(14, f!.pts.length / 2); i++) {
          c.globalAlpha = 1 - i / 15;
          c.fillStyle = '#fff';
          c.beginPath();
          c.arc(f!.pts[i * 2]!, f!.pts[i * 2 + 1]!, 8 - i * 0.3, 0, Math.PI * 2);
          c.fill();
          c.lineWidth = 3;
          c.strokeStyle = '#2b2140';
          c.stroke();
        }
        c.globalAlpha = 1;
      }

      if (shot && age < lands + 1.5) {
        if (shot.fruit === 'tea' && age < 1.4) {
          drawFruit(c, 'tea', s.boats[shot.by], 560 - age * 40, 0, 1.7);
          label(c, `+${shot.hurt[shot.by]}`, s.boats[shot.by], 450 - age * 50, 64, '#3ddc97');
        }
        for (const f of shot.flights) {
          const at = age - f.from;
          const dur = (f.pts.length / 2 - 1) * TICK;
          if (at >= 0 && at < dur) {
            const n = Math.floor(at / TICK);
            const q = at / TICK - n;
            const x = f.pts[n * 2]! + (f.pts[n * 2 + 2]! - f.pts[n * 2]!) * q;
            const y = f.pts[n * 2 + 1]! + (f.pts[n * 2 + 3]! - f.pts[n * 2 + 1]!) * q;
            drawFruit(c, shot.fruit, x, y, at * 6, shot.fruit === 'rambutan' && f.from > 0 ? 1 : 1.35);
          } else if (at >= dur && f.end.on !== 'gone') splash(c, f.end.x, f.end.y, at - dur, shot.fruit, f.end.on === 'water');
        }
        if (age > lands)
          for (const i of [0, 1] as const)
            if (shot.hurt[i] < 0) {
              c.globalAlpha = Math.max(0, 1 - (age - lands) / 1.5);
              label(c, String(shot.hurt[i]), s.boats[i], 440 - (age - lands) * 60, 84, '#ff5d5d');
              c.globalAlpha = 1;
            }
      }
      drawWater(c, s.place, t, true);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [watch]);

  const pulling = useRef(false);
  const aimAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * WORLD.w;
    const y = ((e.clientY - b.top) / b.height) * WORLD.h;
    const dir = state.mySeat ? -1 : 1;
    const dx = (x - (state.boats[state.mySeat] + dir * MUZZLE.x)) * dir;
    const dy = MUZZLE.y - y;
    const angle = Math.max(RULES.angle[0], Math.min(RULES.angle[1], (Math.atan2(dy, Math.max(1, dx)) * 180) / Math.PI));
    onAim({ angle: Math.round(angle), power: Math.round(Math.max(0, Math.min(100, (Math.hypot(dx, dy) - 60) / 5.5))) });
  };
  return (
    <canvas
      ref={ref}
      className={`block w-full touch-none rounded-2xl border-[3px] border-line ${live ? 'cursor-crosshair' : ''}`}
      style={{ aspectRatio: `${WORLD.w} / ${WORLD.h}` }}
      role="img"
      aria-label="The river"
      onPointerDown={(e) => {
        if (!live) return;
        pulling.current = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Only keeps the drag going outside the picture.
        }
        aimAt(e);
      }}
      onPointerMove={(e) => pulling.current && live && aimAt(e)}
      onPointerUp={() => (pulling.current = false)}
      onPointerCancel={() => (pulling.current = false)}
    />
  );
}

function splash(c: CanvasRenderingContext2D, x: number, y: number, age: number, fruit: FruitId, wet: boolean) {
  if (age > 0.9) return;
  const reach = FRUITS[fruit].reach;
  c.globalAlpha = Math.max(0, 1 - age / 0.9);
  const juice = { mango: '#ffb627', rambutan: '#ff8fa3', coconut: '#fff8ec', melon: '#ff5d73', durian: '#f6e27a', tea: '#c98b4f' }[fruit];
  c.beginPath();
  c.arc(x, y, reach * Math.min(1, 0.35 + age * 3), 0, Math.PI * 2);
  c.lineWidth = 8;
  c.strokeStyle = juice;
  c.stroke();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + i;
    const v = 130 + ((i * 53) % 150);
    c.beginPath();
    c.arc(x + Math.cos(a) * v * age * 1.4, y + Math.sin(a) * v * age - 120 * age + 420 * age * age, 12 - age * 8, 0, Math.PI * 2);
    c.fillStyle = wet && i % 2 ? '#e5fbff' : juice;
    c.fill();
  }
  c.globalAlpha = 1;
}

function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string) {
  c.font = `800 ${size}px 'Baloo 2', system-ui, sans-serif`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.22;
  c.strokeStyle = '#2b2140';
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}

export function River() {
  const { act, leave, clockOffset } = useGame();
  const { s, me, partner } = useRoom();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [aim, setAim] = useState<Aim>({ angle: 50, power: 45, fruit: 'mango' });
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  const watch = useRef<Watch>({ n: s.shot?.n ?? 0, at: -1e9 });
  if (s.shot && s.shot.n !== watch.current.n) watch.current = { n: s.shot.n, at: performance.now() };
  const over = s.phase === 'OVER';
  const at = now + clockOffset;
  const decided = s.hp[0] <= 0 || s.hp[1] <= 0;
  const flying = at < s.readyAt;
  const myTurn = !over && !decided && s.turn === s.mySeat && !flying;
  const left = Math.max(0, Math.ceil(((s.deadline ?? 0) - at) / 1000));
  const fruit = s.myStock[aim.fruit] === 0 ? 'mango' : aim.fruit;
  const shown = { ...aim, fruit };

  const fling = useCallback(() => {
    if (myTurn) void act('throw', { angle: aim.angle, power: aim.power, fruit });
  }, [act, myTurn, aim, fruit]);
  const paddle = useCallback((by: number) => myTurn && void act('paddle', { by }), [act, myTurn]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const step = e.shiftKey ? 5 : 1;
      const turn = (d: number) => setAim((x) => ({ ...x, angle: Math.max(RULES.angle[0], Math.min(RULES.angle[1], x.angle + d)) }));
      const push = (d: number) => setAim((x) => ({ ...x, power: Math.max(0, Math.min(100, x.power + d)) }));
      if (e.code === 'ArrowUp') turn(step);
      else if (e.code === 'ArrowDown') turn(-step);
      else if (e.code === 'ArrowRight') push(step);
      else if (e.code === 'ArrowLeft') push(-step);
      else if (e.code === 'KeyA') paddle(-30);
      else if (e.code === 'KeyD') paddle(30);
      else if (e.code === 'Space') {
        if (!e.repeat) fling();
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [fling, paddle]);

  const ready = s.readyForNext.includes(me.id);
  const wind = s.wind === 0 ? 'No wind' : `${s.wind > 0 ? '' : '⬅️'} Wind ${Math.abs(s.wind)} ${s.wind > 0 ? '➡️' : ''}`;
  const name = partner?.name ?? 'Your partner';
  const slider = (id: 'angle' | 'power', text: string, min: number, max: number) => (
    <label className="flex items-center gap-2 font-display font-extrabold">
      <span className="w-24 shrink-0 text-sm">
        {text} {aim[id]}
        {id === 'angle' ? '°' : ''}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={aim[id]}
        disabled={!myTurn}
        className="h-8 min-w-0 flex-1 accent-[#ff4f8b]"
        onChange={(e) => setAim((x) => ({ ...x, [id]: Number(e.target.value) }))}
        // The arrow keys belong to aiming, so don't keep the focus.
        onPointerUp={(e) => e.currentTarget.blur()}
      />
    </label>
  );

  return (
    <main className="mx-auto flex w-full flex-1 flex-col gap-3 sm:max-w-[min(100%,calc((100dvh-18.5rem)*1.78))] [@media(max-height:520px)]:!max-w-none [@media(max-height:520px)]:flex-row">
      <div className="relative w-full self-start [@media(max-height:520px)]:w-[min(64%,calc((100dvh-4rem)*1.78))] [@media(max-height:520px)]:shrink-0">
        <Scene state={s} aim={shown} watch={watch} live={myTurn} onAim={(a) => setAim((x) => ({ ...x, ...a }))} />
        <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center gap-2 font-display text-sm font-extrabold sm:text-base">
          <span className="rounded-full border-2 border-line bg-white/90 px-3 text-[#2b2140]">🍃 {flying ? '…' : wind}</span>
          {s.shots >= RULES.rushFrom && <span className="rounded-full border-2 border-line bg-pink px-3 text-white">⏰ Rush hour!</span>}
        </div>
        {over && (
          <motion.div initial={reduce ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="pointer-events-none absolute inset-x-0 top-[16%] flex justify-center">
            <p className="sticker px-5 py-2 text-center font-display text-xl font-extrabold sm:text-3xl">{s.winner === null ? '🤝 Both boats are swamped!' : s.winner === s.mySeat ? '🏆 You rule the river!' : `🏆 ${name} rules the river!`}</p>
          </motion.div>
        )}
      </div>
      {over ? (
        <section className="sticker flex flex-1 flex-col justify-center gap-3 p-4">
          <p className="text-center font-semibold text-ink-soft">{s.players.map((p) => `${p.name} ${s.wins[p.id] ?? 0}`).join(' – ')}</p>
          <button className="btn btn-mint w-full" disabled={ready} onClick={() => act('round:ready')}>
            {ready ? `Waiting for ${name}…` : '🥭 Again!'}
          </button>
          <div className="flex gap-3">
            <button
              className="btn btn-ghost flex-1"
              onClick={async () => {
                await leave();
                navigate('/fling');
              }}
            >
              🏠 Leave
            </button>
            {me.isHost && (
              <button className="btn btn-sky flex-1" onClick={() => act('game:rematch')}>
                ⚙️ Boats
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-center font-display font-extrabold">{flying || decided ? '👀 …' : myTurn ? `Your throw! ⏱️ ${left}` : `${name} is aiming… ⏱️ ${left}`}</p>
          <div className="grid grid-cols-6 gap-1.5 [@media(max-height:520px)]:grid-cols-3">
            {FRUIT_IDS.map((f) => {
              const n = s.myStock[f];
              return (
                <button
                  key={f}
                  title={`${FRUITS[f].name}: ${FRUITS[f].what}`}
                  aria-label={`${FRUITS[f].name}, ${n < 0 ? 'unlimited' : `${n} left`}`}
                  aria-pressed={fruit === f}
                  disabled={n === 0}
                  onClick={(e) => {
                    setAim((x) => ({ ...x, fruit: f }));
                    e.currentTarget.blur();
                  }}
                  className={`flex items-center justify-center gap-1 rounded-xl border-[3px] border-line py-1 font-display font-extrabold disabled:opacity-30 ${fruit === f ? 'bg-yellow text-on-accent' : 'bg-card'}`}
                >
                  <FruitIcon id={f} />
                  <span className="text-xs">{n < 0 ? '∞' : n}</span>
                </button>
              );
            })}
          </div>
          <div className="grid gap-x-5 sm:grid-cols-2 [@media(max-height:520px)]:grid-cols-1">
            {slider('angle', 'Angle', RULES.angle[0], RULES.angle[1])}
            {slider('power', 'Power', 0, 100)}
          </div>
          <div className="flex gap-2">
            <button className="btn btn-ghost !px-3" aria-label="Paddle left" disabled={!myTurn || s.paddled >= RULES.paddle} onClick={() => paddle(-30)}>
              ◀ 🛶
            </button>
            <button className="btn btn-pink flex-1 !px-2" disabled={!myTurn} onClick={fling}>
              {fruit === 'tea' ? 'Drink!' : 'Throw!'}
            </button>
            <button className="btn btn-ghost !px-3" aria-label="Paddle right" disabled={!myTurn || s.paddled >= RULES.paddle} onClick={() => paddle(30)}>
              🛶 ▶
            </button>
          </div>
          <p className="hidden text-center text-xs font-semibold text-ink-soft [@media(pointer:fine)_and_(min-height:521px)]:block">Arrows aim (Shift = faster) · A/D paddle · Space throws · or drag on the river</p>
        </section>
      )}
    </main>
  );
}

function FruitIcon({ id }: { id: FruitId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 72, 72);
    c.translate(36, 38);
    drawFruit(c, id, 0, 0, 0, 1.05);
  }, [id]);
  return <canvas ref={ref} width={72} height={72} className="h-8 w-8" aria-hidden />;
}
