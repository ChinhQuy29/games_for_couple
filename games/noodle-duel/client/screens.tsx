import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PLAYER_COLORS, TouchControls, type TouchButton } from '@gfc/kit/client';
import { FOODS, H, HZ, TABLES, W, sizeOf, type Dir, type FoodId, type Frame, type Noodle, type TableId } from '../shared';
import { kit } from './kit';

const { useGame, useRoom, useFrame, LobbyShell, Choice } = kit;

type C = CanvasRenderingContext2D;
const INK = '#2b2140';
const TAU = Math.PI * 2;

/** A topping, about one cell big, around (0, 0). */
function drawFood(c: C, k: FoodId, t: number) {
  const oval = (fill: string, x: number, y: number, rx: number, ry = rx, rot = 0, line = 0.07) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, rot, 0, TAU);
    c.fillStyle = fill;
    c.fill();
    if (line) {
      c.lineWidth = line;
      c.strokeStyle = INK;
      c.stroke();
    }
  };
  c.lineJoin = c.lineCap = 'round';
  switch (k) {
    case 'egg':
      oval('#fffaf0', 0, 0, 0.42, 0.36, 0.2);
      oval('#ffa62b', 0.02, 0, 0.2, 0.18);
      break;
    case 'shrimp':
      c.beginPath();
      c.arc(0, 0.05, 0.27, 0.4, Math.PI * 1.75);
      c.lineWidth = 0.34;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = 0.22;
      c.strokeStyle = '#ff8c69';
      c.stroke();
      c.beginPath();
      for (const a of [1.2, 2, 2.8, 3.6, 4.4]) {
        c.moveTo(Math.cos(a) * 0.17, 0.05 + Math.sin(a) * 0.17);
        c.lineTo(Math.cos(a) * 0.37, 0.05 + Math.sin(a) * 0.37);
      }
      c.lineWidth = 0.05;
      c.strokeStyle = '#fff1e6';
      c.stroke();
      break;
    case 'crumb':
      oval('#8ac926', -0.1, 0.05, 0.15, 0.15, 0, 0.05);
      oval('#fdfbf3', -0.1, 0.05, 0.06, 0.06, 0, 0);
      oval('#55a630', 0.16, -0.08, 0.1, 0.1, 0, 0.05);
      break;
    case 'chili':
      c.save();
      c.rotate(Math.sin(t * 5) * 0.12);
      c.beginPath();
      c.moveTo(-0.28, -0.26);
      c.bezierCurveTo(0.1, -0.36, 0.34, 0, 0.36, 0.38);
      c.bezierCurveTo(0.05, 0.26, -0.28, 0.12, -0.28, -0.26);
      c.fillStyle = '#e5383b';
      c.fill();
      c.lineWidth = 0.07;
      c.strokeStyle = INK;
      c.stroke();
      c.beginPath();
      c.moveTo(-0.26, -0.26);
      c.quadraticCurveTo(-0.34, -0.4, -0.2, -0.46);
      c.lineWidth = 0.11;
      c.strokeStyle = '#4f9d4f';
      c.stroke();
      c.restore();
      break;
    case 'ice':
      c.save();
      c.rotate(0.2 + Math.sin(t * 2) * 0.06);
      c.beginPath();
      c.roundRect(-0.32, -0.32, 0.64, 0.64, 0.12);
      c.fillStyle = '#c8f1ff';
      c.fill();
      c.lineWidth = 0.07;
      c.strokeStyle = INK;
      c.stroke();
      c.beginPath();
      c.moveTo(-0.16, -0.02);
      c.lineTo(-0.02, -0.16);
      c.moveTo(0.02, 0.1);
      c.lineTo(0.12, 0);
      c.strokeStyle = '#fff';
      c.lineWidth = 0.08;
      c.stroke();
      c.restore();
  }
}

function FoodIcon({ k }: { k: FoodId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.setTransform(56, 0, 0, 56, 32, 34);
    c.clearRect(-1, -1, 2, 2);
    drawFood(c, k, 0);
  }, [k]);
  return <canvas ref={ref} width={64} height={64} className="h-8 w-8 shrink-0" aria-hidden />;
}

export function Lobby() {
  const { act } = useGame();
  const { s } = useRoom();
  const set = (patch: object) => act('settings:update', patch);
  return (
    <LobbyShell
      startLabel="Dinner is served 🍜"
      howTo={
        <>
          <h2 className="font-display text-xl font-extrabold">How it works</h2>
          <p>🍜 Your noodle never stops. Turn with the <b>arrow keys</b> or <b>WASD</b>; on a phone, swipe or use the buttons. The edges of the table wrap around.</p>
          <p>😈 Run your nose into your partner's noodle to <b>bite off</b> everything behind that spot. You get a share of it, and the rest is left on the table.</p>
          <p>💥 Nose to nose, the shorter noodle falls apart and starts over. Biting yourself costs your own end.</p>
          <p>🏆 Nobody is ever out: the longer noodle wins when the time is up.</p>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {(Object.keys(FOODS) as FoodId[]).map((k) => (
              <li key={k} className="flex items-center gap-2">
                <FoodIcon k={k} /> {FOODS[k].what}
              </li>
            ))}
          </ul>
        </>
      }
      settings={
        <>
          <Choice label="Table" value={s.settings.table} options={Object.keys(TABLES) as TableId[]} onPick={(table) => set({ table })} render={(t) => `${TABLES[t].emoji} ${TABLES[t].name}`} />
          <Choice label="Dinner time" value={s.settings.seconds} options={[60, 90, 150] as const} onPick={(seconds) => set({ seconds })} render={(n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`} />
        </>
      }
    />
  );
}

/** Where each bit of a noodle is, `k` of the way from the last step to this one. */
function pointsOf(n: Noodle, k: number): [number, number][] {
  return n.cells.map((c, i) => {
    const from = n.cells[Math.min(n.cells.length - 1, i + n.moved)]!;
    const [x, y] = [c % W, Math.floor(c / W)];
    const [fx, fy] = [from % W, Math.floor(from / W)];
    // Off one edge and on at the other: don't slide across the table.
    if (Math.abs(x - fx) + Math.abs(y - fy) > 2) return [x, y];
    return [fx + (x - fx) * k, fy + (y - fy) * k];
  });
}

interface Pop {
  x: number;
  y: number;
  text: string;
  color: string;
  born: number;
}

export function Table() {
  const { act, leave, send } = useGame();
  const { s, me, partner } = useRoom();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const feed = useRef<{ f: Frame | null; at: number }>({ f: s.frame, at: 0 });
  const [hud, setHud] = useState<Frame | null>(s.frame);
  useFrame<Frame>((f) => {
    feed.current = { f, at: performance.now() };
    setHud(f);
  });
  const over = s.phase === 'OVER';
  const names = useRef<string[]>([]);
  names.current = s.players.map((p) => (p.id === s.you ? 'You' : p.name));
  const table = s.table;

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext('2d')!;
    let px = 1;
    const fit = () => {
      const w = el.clientWidth * Math.min(2, window.devicePixelRatio || 1);
      if (!w) return;
      px = w / W;
      el.width = Math.round(w);
      el.height = Math.round(px * H);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    let raf = 0;
    let heard = feed.current.f?.events.at(-1)?.id ?? 0;
    let pops: Pop[] = [];
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { f, at } = feed.current;
      const now = performance.now();
      const t = now / 1000;
      c.setTransform(px, 0, 0, px, 0, 0);
      // A wooden table
      c.fillStyle = '#d8a56c';
      c.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 3) {
        c.fillStyle = (y / 3) % 2 ? 'rgba(120,70,30,.10)' : 'rgba(255,235,205,.10)';
        c.fillRect(0, y, W, 3);
        c.fillStyle = 'rgba(90,50,20,.25)';
        c.fillRect(0, y, W, 0.05);
      }
      c.fillStyle = 'rgba(90,50,20,.10)';
      for (let i = 0; i < W * H; i++) if ((i + Math.floor(i / W)) % 2) c.fillRect(i % W, Math.floor(i / W), 1, 1);
      c.translate(0.5, 0.5);
      for (const [x, y] of TABLES[table].bowls) {
        const ring = (r: number, fill: string, line = 0.08) => {
          c.beginPath();
          c.arc(x + 0.5, y + 0.5, r, 0, TAU);
          c.fillStyle = fill;
          c.fill();
          if (line) {
            c.lineWidth = line;
            c.strokeStyle = INK;
            c.stroke();
          }
        };
        ring(1, '#f7f3ea');
        ring(0.78, '#3d6fb4', 0.05);
        ring(0.68, '#f2c879', 0.05);
        for (let i = 0; i < 4; i++) {
          c.beginPath();
          c.arc(x + 0.5 + Math.cos(i * 1.7) * 0.32, y + 0.5 + Math.sin(i * 1.7) * 0.32, 0.12, 0, TAU);
          c.fillStyle = i % 2 ? '#8ac926' : '#fff6df';
          c.fill();
        }
      }
      if (!f) return;
      const k = Math.min(1, (now - at) / (1000 / HZ));
      for (const d of f.food) {
        c.save();
        c.translate(d.at % W, Math.floor(d.at / W));
        if (d.k !== 'crumb' && !reduce) c.scale(1 + Math.sin(t * 4 + d.at) * 0.06, 1 + Math.sin(t * 4 + d.at) * 0.06);
        drawFood(c, d.k, reduce ? 0 : t);
        c.restore();
      }
      f.noodles.forEach((n, seat) => {
        const pts = pointsOf(n, reduce ? 1 : k);
        const color = PLAYER_COLORS[seat]!;
        const trace = () => {
          c.beginPath();
          pts.forEach(([x, y], i) => {
            const p = pts[i - 1];
            if (!p || Math.hypot(p[0] - x, p[1] - y) > 2.2) c.moveTo(x, y);
            else c.lineTo(x, y);
            if (pts.length === 1) c.lineTo(x + 0.01, y);
          });
        };
        c.lineJoin = c.lineCap = 'round';
        for (const [style, width] of [[INK, 0.84], [n.ice ? '#bfeaff' : '#fff0c9', 0.68], [color, 0.3]] as const) {
          trace();
          c.strokeStyle = style;
          c.lineWidth = width;
          c.stroke();
        }
        const [hx, hy] = pts[0]!;
        c.save();
        c.translate(hx, hy);
        c.rotate(((n.dir - 1) * Math.PI) / 2);
        c.beginPath();
        c.arc(0, 0, 0.52, 0, TAU);
        c.fillStyle = n.ice ? '#bfeaff' : color;
        c.fill();
        c.lineWidth = 0.08;
        c.strokeStyle = INK;
        c.stroke();
        for (const e of [-1, 1]) {
          c.beginPath();
          c.arc(0.16, e * 0.24, 0.17, 0, TAU);
          c.fillStyle = '#fff';
          c.fill();
          c.lineWidth = 0.05;
          c.stroke();
          c.beginPath();
          c.arc(0.22, e * 0.24, n.chili ? 0.05 : 0.09, 0, TAU);
          c.fillStyle = INK;
          c.fill();
        }
        if (n.chili) {
          // Steam out of its ears
          c.fillStyle = '#ff7043';
          for (let i = 0; i < 3; i++) {
            c.globalAlpha = 0.7 - i * 0.2;
            c.beginPath();
            c.arc(-0.6 - i * 0.28 - ((t * 3) % 1) * 0.2, (i % 2 ? 0.2 : -0.2) * Math.sin(t * 9), 0.18 - i * 0.04, 0, TAU);
            c.fill();
          }
          c.globalAlpha = 1;
        }
        c.restore();
        write(c, `${names.current[seat] ?? ''} ${sizeOf(n)}`, hx, hy - 0.75, 0.75, color);
      });
      for (const e of f.events) {
        if (e.id <= heard) continue;
        heard = e.id;
        const text = { eat: '', bite: `Bite! −${e.n}`, oops: `Oops! −${e.n}`, clash: 'Crash!', chili: 'Hot! 🌶️', ice: 'Freeze! 🧊' }[e.k];
        if (text) pops.push({ x: e.at % W, y: Math.floor(e.at / W), text, color: PLAYER_COLORS[e.by], born: now });
      }
      pops = pops.filter((p) => now - p.born < 1300);
      for (const p of pops) {
        const age = (now - p.born) / 1300;
        c.globalAlpha = 1 - age ** 2;
        write(c, p.text, p.x, p.y - 1.2 - (reduce ? 0 : age * 1.4), 1.15, p.color);
        c.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [table, reduce]);

  const turn = useCallback((dir: Dir) => send('turn', { dir }), [send]);
  useEffect(() => {
    const keys: Record<string, Dir> = { ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3, ArrowUp: 4, KeyW: 4 };
    const down = (e: KeyboardEvent) => {
      const d = keys[e.code];
      if (!d) return;
      e.preventDefault();
      if (!e.repeat) turn(d);
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [turn]);

  // A swipe counts as soon as it's long enough, so a thumb can draw corners without lifting.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onSwipe = (e: React.PointerEvent) => {
    const from = swipe.current;
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    swipe.current = { x: e.clientX, y: e.clientY };
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 4);
  };

  const left = Math.max(0, Math.ceil((s.ticks - Math.max(0, hud?.tick ?? 0)) / HZ));
  const sizes = (hud?.noodles.map(sizeOf) ?? s.sizes) as [number, number];
  const countdown = hud && hud.tick < 0 ? Math.ceil(-hud.tick / HZ) : 0;
  const name = partner?.name ?? 'Your partner';
  const [a, b] = s.sizes;
  const winner = a === b ? null : a > b ? 0 : 1;
  const ready = s.readyForNext.includes(me.id);
  const total = Math.max(1, sizes[0] + sizes[1]);

  return (
    <main className="mx-auto flex w-full flex-1 flex-col gap-3 sm:max-w-[min(100%,calc((100dvh-12.5rem)*1.444))] [@media(max-height:520px)]:!max-w-[min(calc(100vw-15rem),calc((100dvh-8rem)*1.444))]">
      <div className="flex items-center gap-3">
        <div className="flex h-8 flex-1 overflow-hidden rounded-full border-[3px] border-line font-display text-sm font-extrabold leading-none text-[#2b2140]" aria-label={`Lengths: ${sizes[0]} against ${sizes[1]}`}>
          {([0, 1] as const).map((i) => (
            <div key={i} className={`flex items-center px-3 transition-[width] ${i ? 'justify-end' : ''}`} style={{ width: `${(sizes[i] / total) * 100}%`, background: PLAYER_COLORS[i] }}>
              {i === s.mySeat ? 'You' : name} {sizes[i]}
            </div>
          ))}
        </div>
        <p className={`rounded-xl border-[3px] border-line px-3 font-mono text-xl font-bold text-white ${left <= 10 && !over ? 'bg-pink' : 'bg-[#1f1b2e]'}`}>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        </p>
      </div>
      <div className="relative">
        <canvas
          ref={canvas}
          className="block w-full touch-none rounded-2xl border-[3px] border-line"
          style={{ aspectRatio: `${W} / ${H}` }}
          role="img"
          aria-label="The table"
          onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
          onPointerMove={onSwipe}
          onPointerUp={() => (swipe.current = null)}
          onPointerCancel={() => (swipe.current = null)}
        />
        {countdown > 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <motion.p key={countdown} initial={reduce ? false : { scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-8xl font-extrabold text-white drop-shadow-[4px_4px_0_#2b2140]">
              {countdown}
            </motion.p>
          </div>
        )}
        {hud?.paused && !over && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-black/45">
            <p className="sticker px-5 py-2 font-display text-lg font-extrabold">⏸️ Waiting for {name}…</p>
          </div>
        )}
        {over && (
          <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/35 max-sm:static max-sm:mt-3 max-sm:bg-transparent">
            <section className="sticker flex w-full max-w-md flex-col gap-2 p-4">
              <p className="text-center font-display text-2xl font-extrabold">{winner === null ? '🤝 Exactly as long!' : winner === s.mySeat ? '🏆 Longest noodle! You win!' : `🏆 ${name} has the longest noodle!`}</p>
              <div className="grid grid-cols-2 text-center text-sm font-semibold">
                {s.players.map((p, i) => (
                  <div key={p.id}>
                    <p className="font-display text-base font-extrabold" style={{ color: PLAYER_COLORS[i] }}>
                      {p.name} {'👑'.repeat(Math.min(5, s.wins[p.id] ?? 0))}
                    </p>
                    <p>🍜 {s.sizes[i as 0 | 1]} long</p>
                    <p>😈 {s.bitten[i as 0 | 1]} bitten off</p>
                    <p>📏 {s.longest[i as 0 | 1]} at its longest</p>
                  </div>
                ))}
              </div>
              <button className="btn btn-mint w-full" disabled={ready} onClick={() => act('round:ready')}>
                {ready ? `Waiting for ${name}…` : '🍜 Seconds, please!'}
              </button>
              <div className="flex gap-3">
                <button
                  className="btn btn-ghost flex-1"
                  onClick={async () => {
                    await leave();
                    navigate('/noodle');
                  }}
                >
                  🏠 Leave
                </button>
                {me.isHost && (
                  <button className="btn btn-sky flex-1" onClick={() => act('game:rematch')}>
                    ⚙️ Table
                  </button>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
      {!over && <Buttons onTurn={turn} />}
      <p className="text-center text-sm font-semibold text-ink-soft [@media(max-height:520px)]:hidden [@media(pointer:coarse)]:hidden">Arrow keys or WASD to turn</p>
    </main>
  );
}

const PADS: TouchButton[] = [
  { id: '3', icon: 'left', side: 'left', label: 'Left' },
  { id: '1', icon: 'right', side: 'left', label: 'Right' },
  { id: '4', icon: 'up', side: 'right', label: 'Up' },
  { id: '2', icon: 'down', side: 'right', label: 'Down' },
];
/** The kit's round buttons: a turn happens the moment one goes down. Sideways they sit in the margins. */
function Buttons({ onTurn }: { onTurn: (d: Dir) => void }) {
  const held = useRef<Record<string, boolean>>({});
  return (
    <div className="landscape:pointer-events-none landscape:fixed landscape:inset-0">
      <TouchControls
        buttons={PADS}
        onChange={(now) => {
          for (const { id } of PADS) if (now[id] && !held.current[id]) onTurn(Number(id) as Dir);
          held.current = now;
        }}
      />
    </div>
  );
}

function write(c: C, text: string, x: number, y: number, size: number, color: string) {
  c.font = `800 ${size}px 'Baloo 2', system-ui, sans-serif`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.24;
  c.strokeStyle = INK;
  const half = c.measureText(text).width / 2;
  const lx = Math.max(half - 0.3, Math.min(W - 0.7 - half, x));
  const ly = Math.max(0.35, y);
  c.strokeText(text, lx, ly);
  c.fillStyle = color;
  c.fillText(text, lx, ly);
}
