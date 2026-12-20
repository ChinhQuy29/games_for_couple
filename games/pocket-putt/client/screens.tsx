import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PLAYER_COLORS } from '@gfc/kit/client';
import { HOLES, LAWN, TICK, mercyOf, totalOf, wordFor, type Ball } from '../shared';
import { drawBall, drawFlag, drawHole } from './draw';
import { kit } from './kit';

const { useGame, useRoom, LobbyShell, Choice } = kit;

function Thumb({ hole, className }: { hole: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.setTransform(0.3, 0, 0, 0.3, 0, 0);
    drawHole(c, HOLES[hole]!);
    drawFlag(c, HOLES[hole]!, 0, 0);
  }, [hole]);
  return <canvas ref={ref} width={300} height={180} className={`block w-full rounded-lg border-2 border-line ${className ?? ''}`} aria-hidden />;
}

export function Lobby() {
  const { act } = useGame();
  const { s } = useRoom();
  return (
    <LobbyShell
      startLabel="Tee off! ⛳"
      howTo={
        <>
          <h2 className="font-display text-xl font-extrabold">How it works</h2>
          <p>⛳ <b>Pull back</b> anywhere on the screen, like a slingshot, and let go. The further you pull, the harder you hit.</p>
          <p>👯 You both play at the same time, each with your own ball. They roll right through each other.</p>
          <p>🏖️ Sand slows, 🧊 ice doesn't, 💦 water costs a stroke, 🍄 mushrooms bounce, ⛰️ slopes push.</p>
          <p>🏆 Fewest strokes over the whole course wins. After five over par, the ball is picked up.</p>
        </>
      }
      settings={
        <>
          <Choice label="Course" value={s.settings.holes} options={[3, 6, 9] as const} onPick={(holes) => act('settings:update', { holes })} render={(n) => (n === 9 ? 'All 9 holes' : `${n} of the 9 holes`)} />
          <div className="grid grid-cols-3 gap-2">
            {HOLES.map((h, i) => (
              <div key={h.name}>
                <Thumb hole={i} />
                <p className="truncate text-xs font-bold">
                  {h.emoji} {h.name}
                </p>
              </div>
            ))}
          </div>
        </>
      }
    />
  );
}

/** Upright phones turn the lawn on its side, with the tee at the bottom. */
function useUpright() {
  const q = '(max-width: 700px) and (orientation: portrait)';
  const [up, setUp] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setUp(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return up;
}

interface Watch {
  n: number;
  at: number;
}
const SPLASH = 0.7;
const secsOf = (b: Ball) => (b.shot ? (b.shot.roll.pts.length / 2 - 1) * TICK + (b.shot.roll.end === 'water' ? SPLASH : 0) : 0);

export function Green() {
  const { act, leave } = useGame();
  const { s, me, partner } = useRoom();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const turned = useUpright();
  const canvas = useRef<HTMLCanvasElement>(null);
  const over = s.phase === 'OVER';
  const hole = s.course[s.at]!;
  const h = HOLES[hole]!;
  const mine = s.balls[s.mySeat];
  const name = partner?.name ?? 'Your partner';

  // When each ball's latest roll started on this screen.
  const watch = useRef<[Watch, Watch]>([0, 1].map((i) => ({ n: s.balls[i as 0 | 1].shot?.n ?? 0, at: -1e9 })) as [Watch, Watch]);
  s.balls.forEach((b, i) => {
    const w = watch.current[i as 0 | 1];
    if (b.shot && b.shot.n !== w.n) Object.assign(w, { n: b.shot.n, at: performance.now() });
  });
  const [, beat] = useState(0);
  useEffect(() => {
    const id = setInterval(() => beat((n) => n + 1), 80);
    return () => clearInterval(id);
  }, []);
  const rolling = (i: 0 | 1) => !!s.balls[i].shot && performance.now() - watch.current[i].at < secsOf(s.balls[i]) * 1000;
  const canPutt = !over && !mine.done && !rolling(s.mySeat);

  // Aim: which way, and how hard. Null when nobody is pulling.
  const [aim, setAim] = useState<{ angle: number; power: number } | null>(null);
  const live = useRef({ s, aim, canPutt });
  live.current = { s, aim, canPutt };
  useEffect(() => setAim(null), [s.at]);

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext('2d')!;
    const still = document.createElement('canvas');
    let k = 1;
    const fit = () => {
      const w = el.clientWidth * Math.min(2, window.devicePixelRatio || 1);
      if (!w) return;
      k = w / (turned ? LAWN.h : LAWN.w);
      el.width = Math.round(w);
      el.height = Math.round(k * (turned ? LAWN.w : LAWN.h));
      still.width = Math.round(LAWN.w * k);
      still.height = Math.round(LAWN.h * k);
      const sc = still.getContext('2d')!;
      sc.setTransform(k, 0, 0, k, 0, 0);
      drawHole(sc, HOLES[hole]!);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { s: st, aim: a, canPutt: on } = live.current;
      const now = performance.now();
      // Upright: lawn x runs up the screen, lawn y to the right.
      if (turned) c.setTransform(0, -k, k, 0, 0, LAWN.w * k);
      else c.setTransform(k, 0, 0, k, 0, 0);
      c.drawImage(still, 0, 0, LAWN.w, LAWN.h);
      const up = turned ? Math.PI / 2 : 0;
      const order = st.mySeat ? [0, 1] : [1, 0];
      for (const i of order as (0 | 1)[]) {
        const b = st.balls[i];
        const w = watch.current[i];
        const pts = b.shot?.roll.pts ?? [];
        const t = (now - w.at) / 1000 / TICK;
        const last = pts.length / 2 - 1;
        const color = PLAYER_COLORS[i]!;
        const ghost = i === st.mySeat ? 1 : 0.75;
        if (b.shot && b.shot.n === w.n && last > 0 && t < last) {
          const n = Math.max(0, Math.floor(t));
          const jump = b.shot.roll.jumps.includes(n + 1);
          const q = jump ? 0 : t - n;
          const x = pts[n * 2]! + (pts[n * 2 + 2]! - pts[n * 2]!) * q;
          const y = pts[n * 2 + 1]! + (pts[n * 2 + 3]! - pts[n * 2 + 1]!) * q;
          if (!reduce)
            for (let j = 1; j < 6; j++) {
              const m = n - j;
              if (m >= 0) {
                c.globalAlpha = 0.28 - j * 0.045;
                c.fillStyle = color;
                c.beginPath();
                c.arc(pts[m * 2]!, pts[m * 2 + 1]!, 8 - j, 0, Math.PI * 2);
                c.fill();
              }
            }
          drawBall(c, x, y, color, 1, ghost);
        } else if (b.shot?.roll.end === 'water' && b.shot.n === w.n && t * TICK < last * TICK + SPLASH) {
          const age = (t - last) * TICK;
          const [x, y] = [pts[last * 2]!, pts[last * 2 + 1]!];
          c.strokeStyle = '#fff';
          c.lineWidth = 5;
          for (const r of [0, 0.2]) {
            c.globalAlpha = Math.max(0, 1 - age / SPLASH);
            c.beginPath();
            c.arc(x, y, 8 + (age + r) * 70, 0, Math.PI * 2);
            c.stroke();
          }
          c.globalAlpha = 1;
        } else if (b.sunk) {
          // Dropping into the cup
          const age = (t - last) * TICK;
          if (age < 0.25) drawBall(c, HOLES[hole]!.cup[0], HOLES[hole]!.cup[1], color, 1 - age * 3, ghost);
        } else drawBall(c, b.x, b.y, color, 1, b.done ? 0.35 : ghost);
      }
      drawFlag(c, HOLES[hole]!, reduce ? 0 : now / 1000, up);
      const ball = st.balls[st.mySeat];
      if (on) {
        c.beginPath();
        c.arc(ball.x, ball.y, 20 + (reduce ? 0 : Math.sin(now / 200) * 3), 0, Math.PI * 2);
        c.lineWidth = 3;
        c.strokeStyle = 'rgba(255,255,255,.9)';
        c.stroke();
      }
      if (on && a) {
        const color = a.power < 40 ? '#ffffff' : a.power < 75 ? '#ffd166' : '#ff5d5d';
        const n = 3 + Math.round(a.power / 7);
        for (let i = 1; i <= n; i++) {
          c.beginPath();
          c.arc(ball.x + Math.cos(a.angle) * (14 + i * 15), ball.y + Math.sin(a.angle) * (14 + i * 15), 5.5 - (i / n) * 2.5, 0, Math.PI * 2);
          c.fillStyle = color;
          c.fill();
          c.lineWidth = 2;
          c.strokeStyle = '#2b2140';
          c.stroke();
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [hole, turned, reduce]);

  const putt = useCallback(
    (a: { angle: number; power: number } | null) => {
      setAim(null);
      if (a && live.current.canPutt) void act('putt', { angle: a.angle, power: a.power });
    },
    [act],
  );

  // Pull back like a slingshot, from anywhere.
  const pull = useRef<{ x: number; y: number } | null>(null);
  const toLawn = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const u = (e.clientX - b.left) / b.width;
    const v = (e.clientY - b.top) / b.height;
    return turned ? { x: (1 - v) * LAWN.w, y: u * LAWN.h } : { x: u * LAWN.w, y: v * LAWN.h };
  };
  const onPull = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const from = pull.current;
    if (!from) return;
    const p = toLawn(e);
    const dx = from.x - p.x;
    const dy = from.y - p.y;
    const far = Math.hypot(dx, dy);
    setAim(far < 14 ? null : { angle: Math.atan2(dy, dx), power: Math.min(100, (far - 14) / 3) });
  };

  // Keys: left/right turn, up/down change the power, Space hits.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const { canPutt: on, s: st } = live.current;
      if (!on || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) return;
      e.preventDefault();
      const b = st.balls[st.mySeat];
      const to = HOLES[st.course[st.at]!]!.cup;
      const now = live.current.aim ?? { angle: Math.atan2(to[1] - b.y, to[0] - b.x), power: 35 };
      if (e.code === 'Space') {
        if (!e.repeat) putt(now);
        return;
      }
      const fine = e.shiftKey ? 0.2 : 1;
      setAim({
        angle: now.angle + (e.code === 'ArrowLeft' ? -0.05 : e.code === 'ArrowRight' ? 0.05 : 0) * fine,
        power: Math.max(0, Math.min(100, now.power + (e.code === 'ArrowUp' ? 2 : e.code === 'ArrowDown' ? -2 : 0) * fine)),
      });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [putt]);

  const ready = s.readyForNext.includes(me.id);
  const totals = s.cards.map(totalOf) as [number, number];
  const winner = totals[0] === totals[1] ? null : totals[0] < totals[1] ? 0 : 1;
  const settled = s.nextAt !== null && !rolling(0) && !rolling(1);

  if (over)
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4">
        <motion.h1 initial={reduce ? false : { scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="sticker self-center !bg-yellow px-6 py-3 text-center font-display text-3xl font-extrabold text-on-accent">
          {winner === null ? '🤝 All square!' : winner === s.mySeat ? '🏆 You win the round!' : `🏆 ${name} wins the round!`}
        </motion.h1>
        <section className="sticker overflow-x-auto p-4">
          <table className="w-full text-center font-semibold">
            <thead>
              <tr>
                <th className="text-left">Hole</th>
                {s.course.map((i) => (
                  <th key={i} title={HOLES[i]!.name}>
                    {HOLES[i]!.emoji}
                  </th>
                ))}
                <th>Total</th>
              </tr>
              <tr className="text-sm text-ink-soft">
                <td className="text-left">Par</td>
                {s.course.map((i) => (
                  <td key={i}>{HOLES[i]!.par}</td>
                ))}
                <td>{s.course.reduce((n, i) => n + HOLES[i]!.par, 0)}</td>
              </tr>
            </thead>
            <tbody>
              {s.players.map((p, seat) => (
                <tr key={p.id} className="font-display text-lg font-extrabold">
                  <td className="max-w-28 truncate text-left" style={{ color: PLAYER_COLORS[seat] }}>
                    {p.name} {'👑'.repeat(Math.min(5, s.wins[p.id] ?? 0))}
                  </td>
                  {s.cards[seat as 0 | 1].map((n, i) => {
                    const par = HOLES[s.course[i]!]!.par;
                    return (
                      <td key={i}>
                        <span className={`inline-block min-w-8 rounded-full ${n < par ? 'bg-mint text-[#2b2140]' : n > par + 1 ? 'bg-muted' : ''}`}>{n}</span>
                      </td>
                    );
                  })}
                  <td className="text-2xl">{totals[seat as 0 | 1]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <button className="btn btn-mint w-full" disabled={ready} onClick={() => act('round:ready')}>
          {ready ? `Waiting for ${name}…` : '⛳ Another round'}
        </button>
        <div className="flex gap-3">
          <button
            className="btn btn-ghost flex-1"
            onClick={async () => {
              await leave();
              navigate('/putt');
            }}
          >
            🏠 Leave
          </button>
          {me.isHost && (
            <button className="btn btn-sky flex-1" onClick={() => act('game:rematch')}>
              ⚙️ Course
            </button>
          )}
        </div>
      </main>
    );

  const side = (seat: 0 | 1) => {
    const p = s.players[seat];
    const b = s.balls[seat];
    if (!p) return <div />;
    return (
      <div className={`min-w-0 ${seat ? 'text-right' : ''}`}>
        <p className="truncate font-display font-extrabold leading-tight" style={{ color: PLAYER_COLORS[seat] }}>
          {p.id === s.you ? 'You' : p.name}
        </p>
        <p className="text-sm font-bold">
          {b.strokes} {b.strokes === 1 ? 'stroke' : 'strokes'} · total {totals[seat] + b.strokes}
        </p>
      </div>
    );
  };
  return (
    <main className={`mx-auto flex w-full flex-1 flex-col gap-2 ${turned ? 'max-w-[calc((100dvh-11.5rem)*0.6)]' : 'max-w-[calc((100dvh-11rem)*1.667)] [@media(max-height:520px)]:max-w-[calc((100dvh-7.5rem)*1.667)]'}`}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        {side(0)}
        <div className="text-center">
          <p className="font-display font-extrabold leading-tight sm:text-xl">
            {h.emoji} {h.name}
          </p>
          <p className="text-xs font-bold text-ink-soft sm:text-sm">
            Hole {s.at + 1}/{s.course.length} · par {h.par} · max {mercyOf(hole)}
          </p>
        </div>
        {side(1)}
      </div>
      <div className="relative">
        <canvas
          ref={canvas}
          className={`block w-full touch-none rounded-2xl border-[3px] border-line ${canPutt ? 'cursor-grab active:cursor-grabbing' : ''}`}
          style={{ aspectRatio: turned ? `${LAWN.h} / ${LAWN.w}` : `${LAWN.w} / ${LAWN.h}` }}
          role="img"
          aria-label={`${h.name}. ${h.hint}`}
          onPointerDown={(e) => {
            if (!canPutt) return;
            pull.current = toLawn(e);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Only lets the pull continue outside the lawn.
            }
          }}
          onPointerMove={onPull}
          onPointerUp={() => {
            if (pull.current) putt(aim);
            pull.current = null;
          }}
          onPointerCancel={() => {
            pull.current = null;
            setAim(null);
          }}
        />
        {settled && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-black/30">
            <motion.div initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="sticker grid gap-1 px-6 py-4 text-center font-display text-xl font-extrabold">
              {s.players.map((p, i) => {
                const b = s.balls[i as 0 | 1];
                return (
                  <p key={p.id}>
                    <span style={{ color: PLAYER_COLORS[i] }}>{p.id === s.you ? 'You' : p.name}</span>: {b.sunk ? `${b.strokes} · ${wordFor(b.strokes, h.par)}` : `${b.strokes} · Picked up 🏳️`}
                  </p>
                );
              })}
            </motion.div>
          </div>
        )}
      </div>
      <p className="text-center text-sm font-semibold text-ink-soft">
        {mine.done && !rolling(s.mySeat) ? `Done! Watching ${name}…` : aim ? `Power ${Math.round(aim.power)}` : mine.strokes === 0 ? h.hint : 'Pull back and let go'}
        <span className="[@media(pointer:coarse)]:hidden"> · or arrow keys and Space</span>
      </p>
    </main>
  );
}
