import { useEffect, useRef, type MutableRefObject } from 'react';
import { PLAYER_COLORS } from '@gfc/kit/client';
import { H, ITEMS, LAYOUTS, RULES, W, at, blockedIn, paceOf, walk, type CritterId, type Dir, type Frame, type ThemeId } from '../shared';
import { drawBurst, drawCrate, drawCritter, drawGround, drawItem, drawPaint, drawSeed, drawSolid, drawWind, speck } from './art';
import { play } from './sounds';

const MARGIN = 0.4;
const ASPECT = (W + MARGIN * 2) / (H + MARGIN * 2);

/** What the server last said, and what this player is holding. Shared with the controls. */
export interface Feed {
  prev: Frame | null;
  last: Frame | null;
  /** When `last` arrived (performance.now). */
  at: number;
  dir: Dir;
  seq: number;
  sent: { seq: number; at: number }[];
  /** Round trip in ms, measured from inputs coming back. */
  rtt: number;
  /** Where this player sees themselves: predicted, so walking feels instant. */
  me: { x: number; y: number } | null;
}
export const newFeed = (): Feed => ({ prev: null, last: null, at: 0, dir: 0, seq: 0, sent: [], rtt: 80, me: null });

/** Takes in a frame: keeps it for drawing and nudges the prediction toward the truth. */
export function receive(feed: Feed, f: Frame, seat: 0 | 1, trail: { at: number; x: number; y: number }[]) {
  const now = performance.now();
  // A new round: start over from wherever the server put us.
  if (feed.last && f.t < feed.last.t) {
    feed.me = null;
    trail.length = 0;
    feed.last = null;
  }
  feed.prev = feed.last;
  feed.last = f;
  feed.at = now;
  const r = f.runners[seat];
  const known = feed.sent.find((s) => s.seq === r.seq);
  if (known) {
    feed.rtt += (Math.min(600, now - known.at) - feed.rtt) * 0.4;
    feed.sent = feed.sent.filter((s) => s.seq > r.seq);
  }
  if (!feed.me) {
    feed.me = { x: r.x, y: r.y };
    return;
  }
  // The server is showing where we were one round trip ago: compare with where we thought we were then.
  let then: { x: number; y: number } = feed.me;
  for (const p of trail) if (p.at <= now - feed.rtt) then = p;
  const ex = r.x - then.x;
  const ey = r.y - then.y;
  const off = Math.hypot(ex, ey);
  if (off > 1.3) {
    feed.me = { x: r.x, y: r.y };
    trail.length = 0;
  } else if (off > 0.02) {
    const k = 0.15;
    feed.me = { x: feed.me.x + ex * k, y: feed.me.y + ey * k };
    for (const p of trail) {
      p.x += ex * k;
      p.y += ey * k;
    }
  }
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  color: string;
  text?: string;
}

export function Arena({ feed, garden, seat, critters, names, frozen }: { feed: MutableRefObject<Feed>; garden: ThemeId; seat: 0 | 1; critters: [CritterId, CritterId]; names: [string, string]; frozen: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const props = useRef({ critters, names, frozen });
  props.current = { critters, names, frozen };
  const trail = useRef<{ at: number; x: number; y: number }[]>([]);
  const reduce = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // The controls hand frames over through the feed; the trail belongs to this arena.
  useEffect(() => {
    trailOf.set(feed.current, trail.current);
  }, [feed]);

  useEffect(() => {
    const el = ref.current!;
    const c = el.getContext('2d')!;
    const layout = LAYOUTS[garden];
    let ground: HTMLCanvasElement | null = null;
    let px = 0;
    const fit = () => {
      const w = el.clientWidth;
      if (!w) return;
      px = (w * Math.min(2, window.devicePixelRatio || 1)) / (W + MARGIN * 2);
      el.width = Math.round((W + MARGIN * 2) * px);
      el.height = Math.round((H + MARGIN * 2) * px);
      ground = drawGround(garden, px, MARGIN);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);

    let sparks: Spark[] = [];
    let heard = feed.current.last?.events.at(-1)?.id ?? 0;
    let shake = 0;
    let before = performance.now();
    const painted = new Map<number, { by: number; at: number }>();
    const steps = [0, 0];
    const was = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ];
    let raf = 0;

    const spray = (x: number, y: number, color: string, n: number, now: number) => {
      if (reduce.current) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 1 + Math.random() * 2.5;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, born: now, life: 0.4 + Math.random() * 0.4, color });
      }
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const now = performance.now();
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      const fd = feed.current;
      const f = fd.last;
      if (!f || !ground) return;
      const live = f.t >= 0 && !f.paused && !props.current.frozen;
      // The round's clock, running on between frames.
      const t = f.t + (f.paused ? 0 : Math.min(0.2, (now - fd.at) / 1000));

      // Walk ahead of the server.
      if (fd.me && live && f.runners[seat].hp > 0) {
        const mine = { ...fd.me, speed: f.runners[seat].speed };
        fd.me = walk(fd.me, fd.dir, paceOf(mine, seat, f.paint, layout) * dt, blockedIn(f.grid, f.seeds));
      }
      if (fd.me) {
        trail.current.push({ at: now, ...fd.me });
        while (trail.current.length > 90) trail.current.shift();
      }

      for (const e of f.events) {
        if (e.id <= heard) continue;
        heard = e.id;
        play(e.k);
        const color = PLAYER_COLORS[e.by];
        if (e.k === 'burst') {
          spray(e.x, e.y, color, 14, now);
          shake = 0.09;
        } else if (e.k === 'hurt') spray(e.x, e.y, '#ff4f6d', 12, now);
        else if (e.k === 'block') spray(e.x, e.y, '#4fae6a', 12, now);
        else if (e.k === 'burrow') spray(e.x, e.y, '#8f5a33', 8, now);
        else if (e.item) {
          spray(e.x, e.y, '#ffd166', 6, now);
          if (e.by === seat) sparks.push({ x: e.x, y: e.y - 0.5, vx: 0, vy: -0.5, born: now, life: 1.6, color: '#fff', text: ITEMS[e.item].label.split(':')[0] });
        }
      }

      // Ground
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(ground, 0, 0);
      shake = Math.max(0, shake - dt * 0.35);
      const jolt = reduce.current ? 0 : shake;
      c.setTransform(px, 0, 0, px, (MARGIN + 0.5 + (Math.random() - 0.5) * jolt) * px, (MARGIN + 0.5 + (Math.random() - 0.5) * jolt) * px);
      const put = (x: number, y: number, fn: () => void) => {
        c.save();
        c.translate(x, y);
        fn();
        c.restore();
      };

      for (let i = 0; i < W * H; i++) {
        const x = i % W;
        const y = Math.floor(i / W);
        const by = Number(f.paint[i]);
        if (by) {
          let p = painted.get(i);
          if (!p || p.by !== by) painted.set(i, (p = { by, at: now }));
          const k = Math.min(1, (now - p.at) / 250);
          put(x, y, () => drawPaint(c, (by - 1) as 0 | 1, i, k, garden === 'lantern'));
        } else painted.delete(i);
        if ('<>^v'.includes(layout[i]!)) put(x, y, () => drawWind(c, layout[i]!, reduce.current ? 0.33 : t + speck(i) * 0.1));
      }
      for (const [i, id] of f.items) put(i % W, Math.floor(i / W), () => drawItem(c, id, reduce.current ? 0 : t + i));

      // Standing things, back to front.
      const k = Math.min(1, (now - fd.at) / 33);
      const spots = f.runners.map((r, i) => {
        if (i === seat && fd.me) return fd.me;
        const p = fd.prev?.runners[i as 0 | 1];
        if (!p || Math.hypot(p.x - r.x, p.y - r.y) > 1) return r;
        return { x: p.x + (r.x - p.x) * k, y: p.y + (r.y - p.y) * k };
      });
      const queue: { y: number; fn: () => void }[] = [];
      for (let i = 0; i < W * H; i++) {
        const x = i % W;
        const y = Math.floor(i / W);
        if (f.grid[i] === '#') queue.push({ y, fn: () => put(x, y, () => drawSolid(c, garden, i)) });
        else if (f.grid[i] === '+') queue.push({ y, fn: () => put(x, y, () => drawCrate(c, garden, i)) });
      }
      for (const s of f.seeds) {
        const p = fd.prev?.seeds.find((o) => o.id === s.id) ?? s;
        queue.push({ y: s.y, fn: () => put(p.x + (s.x - p.x) * k, p.y + (s.y - p.y) * k, () => drawSeed(c, s.by, s.at - t, s.bloom, t)) });
      }
      f.runners.forEach((r, i) => {
        const p = spots[i]!;
        const moved = Math.hypot(p.x - was[i]!.x, p.y - was[i]!.y);
        was[i] = { x: p.x, y: p.y };
        const dir = i === seat ? fd.dir : r.dir;
        const walking = live && dir !== 0 && moved > 0.001;
        if (walking) steps[i]! += dt;
        const dazed = r.safeUntil > 0 && t < r.safeUntil;
        queue.push({
          y: p.y + 0.01,
          fn: () =>
            put(p.x, p.y, () => {
              if (dazed && r.hp > 0 && Math.floor(t * 10) % 2) c.globalAlpha = 0.45;
              drawCritter(c, props.current.critters[i]!, i as 0 | 1, {
                face: dir || r.face,
                step: walking ? steps[i]! : null,
                t,
                dazed: dazed && r.hp > 0 && t > r.safeUntil - RULES.dazed && t < r.safeUntil - RULES.dazed + 0.6,
                shield: r.shield,
                boots: r.boots,
                out: r.hp <= 0,
              });
            }),
        });
      });
      queue.sort((a, b) => a.y - b.y).forEach((q) => q.fn());

      for (const b of f.bursts) {
        const age = Math.min(1, Math.max(0, (t - b.at) / RULES.burst));
        for (const i of b.cells) put(i % W, Math.floor(i / W), () => drawBurst(c, b.by, i, age));
      }

      sparks = sparks.filter((s) => now - s.born < s.life * 1000);
      for (const s of sparks) {
        const age = (now - s.born) / 1000;
        const x = s.x + s.vx * age;
        const y = s.y + s.vy * age + (s.text ? 0 : 3 * age * age);
        c.globalAlpha = 1 - age / s.life;
        if (s.text) label(c, s.text, x, y, '#fff3b0', 0.4);
        else {
          c.fillStyle = s.color;
          c.beginPath();
          c.ellipse(x, y, 0.09, 0.05, age * 8, 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
      }
      spots.forEach((p, i) => label(c, i === seat ? 'You' : props.current.names[i]!, p.x, p.y - 0.68, PLAYER_COLORS[i]!, 0.3));
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [feed, garden, seat]);

  return <canvas ref={ref} className="block w-full rounded-2xl border-[3px] border-line" style={{ aspectRatio: ASPECT }} role="img" aria-label="The garden" />;
}

/** Each feed's trail of recent predicted positions. */
export const trailOf = new WeakMap<Feed, { at: number; x: number; y: number }[]>();

function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size: number) {
  c.font = `800 ${size}px 'Baloo 2', system-ui, sans-serif`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = 0.1;
  c.strokeStyle = '#2b2140';
  // Keep it inside the garden at the edges.
  const half = c.measureText(text).width / 2;
  const lx = Math.max(-0.6 + half, Math.min(W - 0.4 - half, x));
  const ly = Math.max(-0.5 + size * 0.8, y);
  c.strokeText(text, lx, ly);
  c.fillStyle = color;
  c.fillText(text, lx, ly);
}
