// The dancers: simple puppets with a hip, hands and feet that glide between poses. One unit
// is a dancer's height; (0, 0) is the floor between their feet and up is negative.

import type { DancerId, Dir, LookId } from '../shared';

type C = CanvasRenderingContext2D;
type P = [number, number];
const INK = '#1d1533';
const TAU = Math.PI * 2;

export interface Pose {
  /** Hip, sideways and up. */
  hx: number;
  hy: number;
  lean: number;
  tilt: number;
  /** Hands, from the shoulders. */
  l: P;
  r: P;
  /** Feet, on (or above) the floor. */
  lf: P;
  rf: P;
}

const pose = (hx: number, hy: number, lean: number, tilt: number, l: P, r: P, lf: P, rf: P): Pose => ({ hx, hy, lean, tilt, l, r, lf, rf });

export const IDLE: Pose[] = [
  pose(0.03, 0, 0.04, 0.06, [-0.12, 0.2], [0.17, 0.12], [-0.12, 0], [0.13, 0]),
  pose(-0.03, 0, -0.04, -0.06, [-0.17, 0.12], [0.12, 0.2], [-0.13, 0], [0.12, 0]),
];
/** Two moves for each arrow, used in turn. */
const STEPS: Record<Dir, [Pose, Pose]> = {
  1: [
    pose(0.1, 0.03, 0.22, 0.15, [-0.2, 0.12], [0.3, -0.1], [-0.18, 0], [0.26, 0]),
    pose(0.07, 0, -0.16, 0.12, [0.1, -0.16], [0.31, 0.02], [-0.06, -0.12], [0.18, 0]),
  ],
  2: [
    pose(0, 0.16, 0.05, 0.1, [-0.26, 0.1], [0.26, 0.1], [-0.25, 0], [0.25, 0]),
    pose(0.02, 0.13, 0.25, -0.1, [0.06, 0.24], [0.16, 0.22], [-0.2, 0], [0.14, 0]),
  ],
  3: [
    pose(-0.1, 0.03, -0.22, -0.15, [-0.3, -0.1], [0.2, 0.12], [-0.26, 0], [0.18, 0]),
    pose(-0.07, 0, 0.16, -0.12, [-0.31, 0.02], [-0.1, -0.16], [-0.18, 0], [0.06, -0.12]),
  ],
  4: [
    pose(0, -0.04, 0, 0, [-0.14, -0.28], [0.14, -0.28], [-0.1, 0], [0.1, 0]),
    pose(0.03, -0.02, -0.1, 0.15, [-0.16, 0.14], [0.1, -0.31], [-0.14, 0], [0.16, -0.06]),
  ],
};
const FINISHES: Pose[] = [
  pose(0, 0.02, -0.18, -0.2, [-0.28, 0.1], [0.2, -0.24], [-0.22, 0], [0.24, 0]),
  pose(0.04, 0.1, 0.2, 0.25, [-0.24, -0.18], [0.2, 0.16], [-0.3, 0], [0.12, 0]),
  pose(0, -0.02, 0, 0, [-0.24, -0.2], [0.24, -0.2], [-0.2, 0], [0.04, -0.22]),
];
const STUMBLE = pose(-0.05, 0.08, 0.3, 0.35, [-0.24, -0.06], [0.26, 0.2], [-0.2, 0], [0.05, 0]);

export function poseFor(kind: 'step' | 'finish' | 'miss', dir: Dir, n: number): Pose {
  if (kind === 'miss') return STUMBLE;
  return kind === 'finish' ? FINISHES[n % FINISHES.length]! : STEPS[dir][n % 2]!;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixP = (a: P, b: P, k: number): P => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
export const blend = (a: Pose, b: Pose, k: number): Pose => ({
  hx: mix(a.hx, b.hx, k),
  hy: mix(a.hy, b.hy, k),
  lean: mix(a.lean, b.lean, k),
  tilt: mix(a.tilt, b.tilt, k),
  l: mixP(a.l, b.l, k),
  r: mixP(a.r, b.r, k),
  lf: mixP(a.lf, b.lf, k),
  rf: mixP(a.rf, b.rf, k),
});

function oval(c: C, fill: string, x: number, y: number, rx: number, ry = rx, rot = 0, line = 0.016) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fillStyle = fill;
  c.fill();
  if (line) outline(c, line);
}
function outline(c: C, w = 0.016) {
  c.lineWidth = w;
  c.strokeStyle = INK;
  c.lineJoin = c.lineCap = 'round';
  c.stroke();
}
function path(c: C, fill: string, fn: () => void, line = 0.016) {
  c.beginPath();
  fn();
  c.fillStyle = fill;
  c.fill();
  if (line) outline(c, line);
}
/** A bent arm or leg: the joint is pushed out to one side. */
function limb(c: C, color: string, a: P, b: P, bend: number, w: number) {
  const mx = (a[0] + b[0]) / 2 + bend;
  const my = (a[1] + b[1]) / 2 + Math.abs(bend) * 0.2;
  for (const [style, width] of [[INK, w + 0.032], [color, w]] as const) {
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.quadraticCurveTo(mx, my, b[0], b[1]);
    c.strokeStyle = style;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.stroke();
  }
}

const FUR: Record<DancerId, [string, string]> = {
  // main, light
  mossa: ['#cbb7e8', '#f3eafd'],
  bram: ['#e8c39a', '#fbe9d0'],
  odette: ['#b98a5e', '#f2dcc0'],
  fitz: ['#6f6a9c', '#b9b3dc'],
};

export interface Show {
  /** Seconds, for blinking and fluttering. */
  t: number;
  happy?: boolean;
  dizzy?: boolean;
}

export function drawDancer(c: C, who: DancerId, look: LookId, color: string, p: Pose, s: Show) {
  const [fur, light] = FUR[who];
  const hip: P = [p.hx, -0.36 + p.hy * 0.9];
  // Shoulders sit above the hip, along the lean.
  const up = (d: number, side = 0): P => [hip[0] + Math.sin(p.lean) * d + Math.cos(p.lean) * side, hip[1] - Math.cos(p.lean) * d + Math.sin(p.lean) * side];
  const neck = up(0.27);
  const ls = up(0.22, -0.1);
  const rs = up(0.22, 0.1);

  oval(c, 'rgba(10,5,30,.35)', p.hx * 0.6, 0.01, 0.26, 0.045, 0, 0);

  // Behind the body: wings, spines
  if (who === 'mossa' || who === 'fitz') {
    const flap = Math.sin(s.t * (s.happy ? 16 : 5)) * 0.05;
    for (const k of [-1, 1]) {
      const [x, y] = up(0.2, k * 0.05);
      if (who === 'mossa') {
        path(c, '#efe3ff', () => {
          c.moveTo(x, y);
          c.bezierCurveTo(x + k * 0.16, y - 0.26 - flap, x + k * 0.38, y - 0.16 - flap, x + k * 0.3, y + 0.06);
          c.bezierCurveTo(x + k * 0.28, y + 0.22 + flap, x + k * 0.1, y + 0.22, x, y + 0.06);
        });
        oval(c, color, x + k * 0.22, y - 0.05, 0.04, 0.045, 0, 0.012);
      } else {
        path(c, '#57527f', () => {
          c.moveTo(x, y - 0.02);
          c.quadraticCurveTo(x + k * 0.16, y - 0.2 - flap, x + k * 0.36, y - 0.12 - flap);
          c.quadraticCurveTo(x + k * 0.31, y, x + k * 0.33, y + 0.1);
          c.quadraticCurveTo(x + k * 0.24, y + 0.04, x + k * 0.2, y + 0.15);
          c.quadraticCurveTo(x + k * 0.12, y + 0.08, x, y + 0.12);
        });
      }
    }
  }

  // Legs, then the body, then the arms
  for (const [f, side] of [[p.lf, -1], [p.rf, 1]] as const) {
    const foot: P = [f[0], f[1] - 0.03];
    limb(c, '#3c3560', [hip[0] + side * 0.055, hip[1] + 0.03], foot, side * (0.03 + p.hy * 0.5), 0.07);
    oval(c, '#fff', foot[0] + side * 0.025, foot[1] + 0.006, 0.065, 0.036);
    oval(c, color, foot[0] + side * 0.045, foot[1] + 0.006, 0.026, 0.026, 0, 0);
  }
  c.save();
  c.translate(hip[0], hip[1]);
  c.rotate(p.lean);
  path(c, color, () => c.roundRect(-0.115, -0.27, 0.23, 0.33, 0.09));
  path(c, light, () => c.roundRect(-0.045, -0.26, 0.09, 0.3, 0.04), 0);
  path(c, '#3c3560', () => c.roundRect(-0.11, 0.0, 0.22, 0.07, 0.03));
  c.restore();
  for (const [from, h, side] of [[ls, p.l, -1], [rs, p.r, 1]] as const) {
    const hand: P = [from[0] + h[0] - side * 0.02, from[1] + h[1]];
    limb(c, color, from, hand, side * 0.05, 0.06);
    oval(c, fur, hand[0], hand[1], 0.042);
  }

  // Head
  c.save();
  c.translate(neck[0], neck[1]);
  c.rotate(p.lean * 0.4 + p.tilt);
  c.translate(0, -0.15);
  if (who === 'bram') {
    path(c, '#7a5540', () => {
      for (let i = 0; i <= 14; i++) {
        const a = Math.PI * (0.86 + (i / 14) * 1.28);
        const r = i % 2 ? 0.2 : 0.27;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r + 0.01);
      }
      c.closePath();
    });
  }
  if (who === 'fitz') {
    for (const k of [-1, 1]) {
      path(c, fur, () => {
        c.moveTo(k * 0.04, -0.12);
        c.quadraticCurveTo(k * 0.12, -0.36, k * 0.24, -0.32);
        c.quadraticCurveTo(k * 0.24, -0.14, k * 0.15, -0.04);
      });
      path(c, '#e9a6c4', () => {
        c.moveTo(k * 0.09, -0.14);
        c.quadraticCurveTo(k * 0.14, -0.28, k * 0.2, -0.27);
        c.quadraticCurveTo(k * 0.2, -0.16, k * 0.15, -0.1);
      }, 0);
    }
  }
  if (who === 'mossa') {
    c.beginPath();
    for (const k of [-1, 1]) {
      const sway = Math.sin(s.t * 4 + k) * 0.015;
      c.moveTo(k * 0.05, -0.13);
      c.quadraticCurveTo(k * 0.07, -0.28, k * 0.18 + sway, -0.29);
      for (let i = 1; i <= 4; i++) {
        c.moveTo(k * (0.07 + i * 0.022) + (sway * i) / 4, -0.2 - i * 0.02);
        c.lineTo(k * (0.1 + i * 0.026) + (sway * i) / 4, -0.17 - i * 0.02);
      }
    }
    outline(c, 0.02);
  }
  oval(c, fur, 0, 0, 0.175, 0.16);
  if (who === 'odette') {
    for (const k of [-1, 1])
      path(c, fur, () => {
        c.moveTo(k * 0.06, -0.145);
        c.lineTo(k * 0.19, -0.23);
        c.lineTo(k * 0.165, -0.06);
      });
    for (const k of [-1, 1]) oval(c, light, k * 0.07, -0.01, 0.088, 0.09, 0, 0.01);
  } else oval(c, light, 0, 0.055, who === 'bram' ? 0.12 : 0.1, 0.08, 0, 0);

  // Face
  const blink = s.t % 3.4 < 0.11;
  const ey = -0.012;
  if (look === 'shades') {
    for (const k of [-1, 1]) path(c, '#241b3f', () => c.roundRect(k * 0.07 - 0.058, ey - 0.042, 0.116, 0.075, 0.028));
    c.beginPath();
    c.moveTo(-0.02, ey - 0.02);
    c.lineTo(0.02, ey - 0.02);
    outline(c, 0.02);
    for (const k of [-1, 1]) oval(c, 'rgba(255,255,255,.5)', k * 0.07 - 0.022, ey - 0.018, 0.016, 0.01, -0.5, 0);
  } else if (s.dizzy) {
    c.beginPath();
    for (const k of [-1, 1]) {
      c.moveTo(k * 0.07 - 0.024, ey - 0.024);
      c.lineTo(k * 0.07 + 0.024, ey + 0.024);
      c.moveTo(k * 0.07 + 0.024, ey - 0.024);
      c.lineTo(k * 0.07 - 0.024, ey + 0.024);
    }
    outline(c, 0.016);
  } else if (s.happy || blink) {
    c.beginPath();
    for (const k of [-1, 1]) {
      c.moveTo(k * 0.07 + 0.03, ey + 0.01);
      c.arc(k * 0.07, ey + 0.01, 0.03, 0, Math.PI, true);
    }
    outline(c, 0.016);
  } else
    for (const k of [-1, 1]) {
      oval(c, INK, k * 0.07, ey, 0.027, 0.034, 0, 0);
      oval(c, '#fff', k * 0.07 + 0.009, ey - 0.012, 0.009, 0.01, 0, 0);
    }
  for (const k of [-1, 1]) oval(c, 'rgba(255,110,150,.45)', k * 0.12, 0.045, 0.026, 0.015, 0, 0);
  if (who === 'odette')
    path(c, '#ffb703', () => {
      c.moveTo(-0.024, 0.026);
      c.lineTo(0.024, 0.026);
      c.lineTo(0, 0.072);
      c.closePath();
    }, 0.012);
  else {
    if (who === 'bram') oval(c, INK, 0, 0.04, 0.022, 0.017, 0, 0);
    c.beginPath();
    c.arc(0, 0.062, s.happy ? 0.034 : 0.022, 0.15, Math.PI - 0.15);
    if (s.happy) {
      c.closePath();
      c.fillStyle = '#c2456b';
      c.fill();
    }
    outline(c, 0.013);
    if (who === 'fitz') path(c, '#fff', () => {
      c.moveTo(0.008, 0.083);
      c.lineTo(0.026, 0.079);
      c.lineTo(0.018, 0.1);
      c.closePath();
    }, 0.006);
  }

  // Something to wear
  switch (look) {
    case 'beanie':
      path(c, color, () => {
        c.moveTo(-0.165, -0.075);
        c.bezierCurveTo(-0.16, -0.24, 0.16, -0.24, 0.165, -0.075);
        c.closePath();
      });
      path(c, '#fff', () => c.roundRect(-0.18, -0.105, 0.36, 0.05, 0.025));
      oval(c, '#fff', 0, -0.215, 0.036);
      break;
    case 'bow':
      for (const k of [-1, 1])
        path(c, color, () => {
          c.moveTo(0.09, -0.15);
          c.lineTo(0.09 + k * 0.085, -0.2);
          c.lineTo(0.09 + k * 0.085, -0.1);
          c.closePath();
        });
      oval(c, '#fff', 0.09, -0.15, 0.02);
      break;
    case 'phones':
      c.beginPath();
      c.arc(0, -0.01, 0.185, Math.PI * 1.04, Math.PI * 1.96);
      outline(c, 0.05);
      c.lineWidth = 0.022;
      c.strokeStyle = color;
      c.stroke();
      for (const k of [-1, 1]) path(c, color, () => c.roundRect(k * 0.18 - 0.03, -0.05, 0.06, 0.1, 0.025));
      break;
    case 'crown':
      path(c, '#ffd166', () => {
        c.moveTo(-0.11, -0.12);
        c.lineTo(-0.13, -0.25);
        c.lineTo(-0.055, -0.19);
        c.lineTo(0, -0.27);
        c.lineTo(0.055, -0.19);
        c.lineTo(0.13, -0.25);
        c.lineTo(0.11, -0.12);
        c.closePath();
      });
      for (const x of [-0.06, 0, 0.06]) oval(c, color, x, -0.15, 0.014, 0.014, 0, 0);
  }
  c.restore();
}
