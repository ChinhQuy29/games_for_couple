import { useEffect, useRef, type MutableRefObject } from 'react';
import { PLAYER_COLORS } from '@gfc/kit/client';
import { leaderOf, lengthOf, type Chart, type DancerId, type Dir, type Grade, type Outfit, type PublicState, type Song, type SongId } from '../shared';
import { IDLE, blend, drawDancer, poseFor, type Pose } from './dancers';
import type { Feedback, Judge } from './judge';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const DIR_COLOR: Record<Dir, string> = { 1: '#ffb703', 2: '#4cc9f0', 3: '#b79ced', 4: '#3ddc97' };
const GRADE: Record<Grade, [string, string]> = { perfect: ['Perfect!', '#ffd166'], great: ['Great', '#3ddc97'], good: ['Good', '#4cc9f0'], miss: ['Miss', '#ff6b81'] };
/** Sky top, sky bottom, hills, floor. */
const SKY: Record<SongId, [string, string, string, string]> = {
  lanterns: ['#1d1742', '#6b3b6e', '#2a1d4a', '#48356f'],
  puddles: ['#0f1b3d', '#28507c', '#142649', '#2c3f72'],
  fireflies: ['#12213a', '#2c6a5f', '#15303b', '#2d5560'],
  comet: ['#160f33', '#56309a', '#1c1440', '#3a2a7a'],
};

export interface Fx extends Feedback {
  at: number;
}

interface Actor {
  pose: Pose;
  target: Pose | null;
  since: number;
  n: number;
  kind: 'step' | 'finish' | 'miss';
}

const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function text(c: C, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', edge = true) {
  c.font = `800 ${size}px 'Baloo 2', system-ui, sans-serif`;
  c.textAlign = align;
  if (edge) {
    c.lineJoin = 'round';
    c.lineWidth = size * 0.2;
    c.strokeStyle = '#1d1533';
    c.strokeText(s, x, y);
  }
  c.fillStyle = color;
  c.fillText(s, x, y);
}

export function drawArrow(c: C, dir: Dir, x: number, y: number, r: number, o: { dim?: boolean; lit?: boolean; alpha?: number } = {}) {
  c.save();
  c.globalAlpha = o.alpha ?? 1;
  c.translate(x, y);
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fillStyle = o.lit ? '#fff6d6' : o.dim ? '#3b315c' : DIR_COLOR[dir];
  c.fill();
  c.lineWidth = r * 0.14;
  c.strokeStyle = o.lit ? '#ffd166' : '#1d1533';
  c.stroke();
  c.rotate(((dir - 1) * Math.PI) / 2);
  c.beginPath();
  c.moveTo(r * 0.58, 0);
  c.lineTo(0, -r * 0.5);
  c.lineTo(0, -r * 0.19);
  c.lineTo(-r * 0.52, -r * 0.19);
  c.lineTo(-r * 0.52, r * 0.19);
  c.lineTo(0, r * 0.19);
  c.lineTo(0, r * 0.5);
  c.closePath();
  c.fillStyle = o.dim ? DIR_COLOR[dir] : '#1d1533';
  c.fill();
  c.restore();
}

function star(c: C, x: number, y: number, r: number, color: string, spin = 0) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = spin - Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.48 : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.lineWidth = r * 0.12;
  c.lineJoin = 'round';
  c.strokeStyle = '#1d1533';
  c.stroke();
}

export interface StageProps {
  /** Milliseconds into the song, as heard by this player. */
  clock: () => number;
  judge: MutableRefObject<Judge | null>;
  fx: MutableRefObject<Fx[]>;
  song: Song;
  chart: Chart;
  state: PublicState;
  names: [string, string];
}

export function Stage(props: StageProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const now = useRef(props);
  now.current = props;

  useEffect(() => {
    const el = ref.current!;
    const c = el.getContext('2d')!;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let VW = 1000;
    let VH = 562;
    let k = 1;
    const fit = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      VW = w / h > 1.2 ? 1000 : 600;
      k = el.width / VW;
      VH = el.height / k;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);

    const actors: Actor[] = [0, 1].map((i) => ({ pose: IDLE[i]!, target: null, since: 0, n: 0, kind: 'step' as const }));
    let before = performance.now();
    let seen = 0;
    let shownScore = [0, 0];
    let raf = 0;
    const act = (a: Actor, kind: Actor['kind'], dir: Dir, t: number) => {
      a.n++;
      a.kind = kind;
      a.target = poseFor(kind, dir, a.n);
      a.since = t;
    };
    const partnerN = { n: now.current.state.moves[1 - now.current.state.mySeat]?.n ?? 0 };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { clock, judge, fx, song, chart, state, names } = now.current;
      const t = clock();
      const real = performance.now();
      const dt = Math.min(0.1, (real - before) / 1000);
      before = real;
      const ms = (60 / song.bpm) * 1000;
      const beat = t / ms;
      const pulse = beat < 0 ? 0 : (1 - (beat % 1)) ** 2;
      const me = state.mySeat;
      const wide = VW === 1000;
      c.setTransform(k, 0, 0, k, 0, 0);

      // ---------- the place ----------
      const [top, low, hill, floor] = SKY[song.id];
      const sky = c.createLinearGradient(0, 0, 0, VH * 0.6);
      sky.addColorStop(0, top);
      sky.addColorStop(1, low);
      c.fillStyle = sky;
      c.fillRect(0, 0, VW, VH);
      for (let i = 0; i < 50; i++) {
        c.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(real / 900 + i));
        c.fillStyle = '#fff';
        c.fillRect(rand(i) * VW, rand(i + 60) * VH * 0.4, 2, 2);
      }
      c.globalAlpha = 1;
      const moon = VH * 0.2 + (calm ? 0 : pulse * 5);
      const halo = c.createRadialGradient(VW / 2, VH * 0.27, moon * 0.8, VW / 2, VH * 0.27, moon * 2);
      halo.addColorStop(0, 'rgba(255,240,200,.4)');
      halo.addColorStop(1, 'rgba(255,240,200,0)');
      c.fillStyle = halo;
      c.fillRect(0, 0, VW, VH * 0.7);
      c.beginPath();
      c.arc(VW / 2, VH * 0.27, moon, 0, TAU);
      c.fillStyle = '#fff1cc';
      c.fill();
      for (const [x, y, r] of [[-0.4, -0.3, 0.2], [0.35, 0.1, 0.26], [-0.15, 0.45, 0.14]] as const) {
        c.beginPath();
        c.arc(VW / 2 + x * moon, VH * 0.27 + y * moon, r * moon, 0, TAU);
        c.fillStyle = 'rgba(214,180,130,.35)';
        c.fill();
      }
      c.fillStyle = hill;
      c.beginPath();
      c.moveTo(0, VH * 0.6);
      for (let x = 0; x <= VW; x += 20) c.lineTo(x, VH * (0.46 + 0.035 * Math.sin(x / 90) + 0.02 * Math.sin(x / 37 + 2)));
      c.lineTo(VW, VH * 0.7);
      c.lineTo(0, VH * 0.7);
      c.fill();
      // The crowd: pairs of eyes in the dark, bobbing along.
      const crowd = wide ? 22 : 14;
      for (let i = 0; i < crowd; i++) {
        const x = ((i + 0.5) / crowd) * VW;
        const y = VH * 0.545 - (calm ? 0 : Math.abs(Math.sin((beat + (i % 2) / 2) * Math.PI)) * 6) - rand(i) * 9;
        c.fillStyle = '#120b26';
        c.beginPath();
        c.ellipse(x, y + 14, 23, 25, 0, 0, TAU);
        c.fill();
        c.fillStyle = ['#ffd166', '#9df3c4', '#ffb3c7'][i % 3]!;
        for (const s of [-6, 6]) {
          c.beginPath();
          c.ellipse(x + s, y + 4, 2.6, 3.4, 0, 0, TAU);
          c.fill();
        }
      }
      // Two strings of lights, taking turns with the beat.
      for (const row of [0, 1]) {
        const sag = VH * (0.1 + row * 0.05);
        for (let i = 3; i <= 11; i++) {
          // Clear of the names in the corners.
          const u = i / 14;
          const on = (i + Math.floor(Math.max(0, beat))) % 2 === row;
          c.beginPath();
          c.arc(u * VW, sag * 4 * u * (1 - u) + 4, on ? 6.5 : 4.5, 0, TAU);
          c.fillStyle = on ? ['#ff8fab', '#ffd166', '#9df3c4', '#8ecaff'][i % 4]! : 'rgba(255,255,255,.28)';
          c.fill();
        }
      }
      const floorY = VH * 0.585;
      c.fillStyle = floor;
      c.fillRect(0, floorY, VW, VH);
      for (let r = 0; r < 3; r++)
        for (let i = -5; i < 5; i++) {
          if ((i + r + Math.floor(Math.max(0, beat)) + 20) % 2) continue;
          const y1 = floorY + VH * 0.04 * r;
          const spread = (q: number) => VW * (0.1 + q * 0.016);
          c.beginPath();
          c.moveTo(VW / 2 + i * spread(r), y1);
          c.lineTo(VW / 2 + (i + 1) * spread(r), y1);
          c.lineTo(VW / 2 + (i + 1) * spread(r + 1), y1 + VH * 0.04);
          c.lineTo(VW / 2 + i * spread(r + 1), y1 + VH * 0.04);
          c.fillStyle = `rgba(255,255,255,${0.05 + pulse * 0.08})`;
          c.fill();
        }

      // ---------- the dancers ----------
      for (const f of fx.current) {
        if (f.at <= seen) continue;
        if (f.kind === 'link' || f.kind === 'lead' || f.kind === 'step') act(actors[me]!, 'step', f.dir, real);
        else if (f.kind === 'finish') act(actors[me]!, 'finish', f.dir, real);
        else act(actors[me]!, 'miss', f.dir, real);
        seen = f.at;
      }
      const theirs = state.moves[1 - me];
      if (theirs && theirs.n !== partnerN.n) {
        partnerN.n = theirs.n;
        act(actors[1 - me]!, theirs.kind, theirs.dir, real);
      }
      const size = VH * (wide ? 0.43 : 0.34);
      actors.forEach((a, i) => {
        const age = (real - a.since) / ms;
        const holding = a.target && age < (a.kind === 'finish' ? 2 : 1);
        a.pose = blend(a.pose, holding ? a.target! : IDLE[Math.floor(Math.max(0, beat) + i) % 2]!, 1 - Math.exp(-dt * (holding ? 22 : 9)));
        const bob = calm ? 0 : Math.abs(Math.sin(beat * Math.PI)) * 0.018;
        const leap = holding && a.kind === 'finish' && age < 0.7 ? Math.sin((age / 0.7) * Math.PI) * 0.16 : 0;
        const p = state.players[i];
        const outfit: Outfit = (p && state.outfits[p.id]) ?? { dancer: 'mossa' as DancerId, look: 'none' };
        const x = VW * (i ? 0.72 : 0.28);
        // A spotlight on whoever is leading.
        const echo = chart.echoes.find((e) => beat >= e.beat - 0.5 && beat < e.beat + 7.75);
        if (echo) {
          const on = beat < echo.beat + 3.75 ? leaderOf(state.firstLead, echo.turn) : 1 - leaderOf(state.firstLead, echo.turn);
          if (on === i) {
            const beam = c.createLinearGradient(0, 0, 0, floorY + 40);
            beam.addColorStop(0, 'rgba(255,245,200,.05)');
            beam.addColorStop(1, 'rgba(255,245,200,.32)');
            c.fillStyle = beam;
            c.beginPath();
            c.moveTo(x - 18, 0);
            c.lineTo(x + 18, 0);
            c.lineTo(x + size * 0.36, floorY + 34);
            c.lineTo(x - size * 0.36, floorY + 34);
            c.fill();
          }
        }
        c.save();
        c.translate(x, floorY + VH * 0.06 - leap * size);
        c.scale(size, size * (1 - bob));
        drawDancer(c, outfit.dancer, outfit.look, PLAYER_COLORS[i]!, a.pose, {
          t: real / 1000 + i * 1.3,
          happy: !!holding && a.kind === 'finish',
          dizzy: !!holding && a.kind === 'miss',
        });
        c.restore();
      });

      // ---------- names and scores ----------
      shownScore = shownScore.map((v, i) => v + (state.stats[i]!.score - v) * Math.min(1, dt * 12));
      for (const i of [0, 1] as const) {
        const x = i ? VW - 16 : 16;
        const side = i ? 'right' : 'left';
        text(c, i === me ? 'You' : names[i], x, 30, 22, PLAYER_COLORS[i], side);
        text(c, Math.round(shownScore[i]!).toLocaleString('en-US'), x, 62, 34, '#fff', side);
        const { streak } = state.stats[i];
        if (streak >= 5) text(c, `🔥 ${streak}`, x, 88, 20, '#ffd166', side);
      }
      const done = Math.min(1, Math.max(0, t / 1000 / lengthOf(song)));
      c.fillStyle = 'rgba(255,255,255,.2)';
      c.fillRect(0, 0, VW, 5);
      c.fillStyle = '#ffd166';
      c.fillRect(0, 0, VW * done, 5);

      // ---------- the lane ----------
      const j = judge.current;
      const laneY = VH * (wide ? 0.885 : 0.87);
      const R = wide ? 29 : 30;
      const hitX = VW * (wide ? 0.2 : 0.17);
      const px = wide ? 165 : 118; // per beat
      c.fillStyle = 'rgba(18,11,38,.72)';
      c.beginPath();
      c.roundRect(12, laneY - R - 14, VW - 24, R * 2 + 28, 22);
      c.fill();
      for (let b = Math.ceil(beat - 1); b < beat + 7; b++) {
        const x = hitX + (b - beat) * px;
        if (x < 24 || x > VW - 24) continue;
        c.fillStyle = b % 4 ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.4)';
        c.fillRect(x - 1, laneY - R - 6, 2, R * 2 + 12);
      }
      const last = fx.current[fx.current.length - 1];
      const flash = last?.grade && last.grade !== 'miss' ? Math.max(0, 1 - (real - last.at) / 220) : 0;
      c.beginPath();
      c.arc(hitX, laneY, R + 5 + pulse * 4 + flash * 8, 0, TAU);
      c.strokeStyle = flash ? GRADE[last!.grade!][1] : '#fff1cc';
      c.lineWidth = 5;
      c.stroke();
      if (j) {
        c.save();
        c.beginPath();
        c.rect(14, laneY - R - 30, VW - 28, R * 2 + 60);
        c.clip();
        for (const x of j.targets) {
          const ahead = (x.at - t) / ms;
          if (ahead > 7 || ahead < -1.2) continue;
          if (x.grade && x.grade !== 'miss') continue;
          const at = hitX + ahead * px;
          const alpha = x.grade ? Math.max(0, 1 + ahead) * 0.5 : 1;
          if (x.chain) {
            c.globalAlpha = alpha;
            star(c, at, laneY, R + 5, j.current(t) === x && j.linked >= x.chain.length ? '#ffd166' : '#8f84b5', calm ? 0 : Math.sin(real / 300) * 0.15);
            c.globalAlpha = 1;
          } else drawArrow(c, x.dir!, at, laneY, R, { alpha });
        }
        c.restore();
        const combo = j.current(t);
        const row = laneY - R - (wide ? 52 : 56);
        if (combo) {
          const n = combo.chain!.length;
          const gap = Math.min(62, (VW - 60) / n);
          combo.chain!.forEach((d, i) => drawArrow(c, d, VW / 2 + (i - (n - 1) / 2) * gap, row, gap * 0.42, { lit: i < j.linked, dim: false, alpha: i < j.linked ? 0.75 : 1 }));
          if (j.linked >= n) text(c, '⭐ Finish on the star!', VW / 2, row - gap * 0.62, 25, '#ffd166');
        }
        // Lead and follow: eight slots to fill, and a playhead.
        const e = chart.echoes.findIndex((x) => beat >= x.beat - 1 && beat < x.beat + 7.75);
        if (e >= 0) {
          const echo = chart.echoes[e]!;
          const iLead = leaderOf(state.firstLead, echo.turn) === me;
          const leadBar = beat < echo.beat + 3.75;
          const steps = state.leads[e] ?? [];
          const gap = Math.min(66, (VW - 60) / 8);
          const x0 = VW / 2 - gap * 3.5;
          for (let i = 0; i < 8; i++) {
            const s = steps.find((q) => q.slot === i);
            if (s) drawArrow(c, s.dir, x0 + i * gap, row, gap * 0.42);
            else {
              c.beginPath();
              c.arc(x0 + i * gap, row, i % 2 ? 6 : 11, 0, TAU);
              c.fillStyle = 'rgba(18,11,38,.75)';
              c.fill();
              c.lineWidth = 2;
              c.strokeStyle = 'rgba(255,255,255,.5)';
              c.stroke();
            }
          }
          const head = (beat - echo.beat - (leadBar ? 0 : 4)) * 2;
          if (head > -0.6 && head < 7.6) {
            c.fillStyle = '#fff1cc';
            c.beginPath();
            c.moveTo(x0 + head * gap, row + gap * 0.5);
            c.lineTo(x0 + head * gap - 8, row + gap * 0.5 + 13);
            c.lineTo(x0 + head * gap + 8, row + gap * 0.5 + 13);
            c.fill();
          }
          const other = names[(1 - me) as 0 | 1];
          const say = leadBar ? (iLead ? '✨ Your turn to lead: make up a move!' : `👀 Watch ${other}…`) : iLead ? `😏 Can ${other} do it?` : steps.length ? '🪞 Now echo it!' : 'Nothing to echo. Lucky!';
          text(c, say, VW / 2, row - gap * 0.62, wide ? 27 : 24, '#fff');
        }
      }

      // ---------- pop-ups ----------
      for (const f of fx.current) {
        const age = (real - f.at) / 700;
        if (age > 1 || !f.grade) continue;
        const [word, color] = GRADE[f.grade];
        c.globalAlpha = 1 - age ** 3;
        text(c, f.kind === 'finish' ? `${word} Combo!` : word, VW * (me ? 0.72 : 0.28), VH * 0.2 - age * 24, f.kind === 'finish' ? 40 : 31, color);
        if (f.kind === 'finish' && !calm)
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * TAU;
            star(c, VW * (me ? 0.72 : 0.28) + Math.cos(a) * (95 + age * 90), VH * 0.4 + Math.sin(a) * (100 + age * 70), 10 * (1 - age) + 1, ['#ffd166', '#ff8fab', '#9df3c4'][i % 3]!, age * 4);
          }
        c.globalAlpha = 1;
      }
      if (theirs && actors[1 - me]!.since && real - actors[1 - me]!.since < 500) {
        const [word, color] = GRADE[theirs.grade];
        c.globalAlpha = 0.85;
        text(c, word, VW * (me ? 0.28 : 0.72), VH * 0.2, 22, color);
        c.globalAlpha = 1;
      }
      if (t < 0) {
        c.fillStyle = 'rgba(18,11,38,.45)';
        c.fillRect(0, VH * 0.3, VW, VH * 0.2);
        text(c, `${song.emoji} ${song.name}`, VW / 2, VH * 0.4, wide ? 46 : 36, '#fff');
        text(c, `Starts in ${Math.ceil(-t / 1000)}…`, VW / 2, VH * 0.465, 24, '#ffd166');
      } else if (beat < 8) text(c, beat < 4 ? 'Get ready…' : String(Math.floor(beat) - 3), VW / 2, VH * 0.44, beat < 4 ? 40 : 76, '#fff');
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full rounded-2xl border-[3px] border-line" role="img" aria-label="The dance floor" />;
}
