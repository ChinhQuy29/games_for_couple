// All of the game's art, drawn in code. Everything is drawn around (0, 0) in units of one
// tile, so callers translate and scale first.

import { PLAYER_COLORS } from '@gfc/kit/client';
import { H, LAYOUTS, W, at, type CritterId, type Dir, type ItemId, type ThemeId } from '../shared';

type C = CanvasRenderingContext2D;
const INK = '#2b2140';
const TAU = Math.PI * 2;

function shape(c: C, fill: string, path: () => void, line = 0.045) {
  c.beginPath();
  path();
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = INK;
    c.lineJoin = c.lineCap = 'round';
    c.stroke();
  }
}
const oval = (c: C, fill: string, x: number, y: number, rx: number, ry = rx, rot = 0, line = 0.045) => shape(c, fill, () => c.ellipse(x, y, rx, ry, rot, 0, TAU), line);
const box = (c: C, fill: string, x: number, y: number, w: number, h: number, r = 0.08, line = 0.045) => shape(c, fill, () => c.roundRect(x, y, w, h, r), line);

/** A steady pseudo-random number in [0, 1) for a cell, so decorations never jump around. */
export function speck(i: number, salt = 0): number {
  let h = Math.imul(i + 1, 374761393) ^ Math.imul(salt + 7, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- gardens ----------

const FLOOR: Record<ThemeId, [string, string, string]> = {
  // two checker tones, and the frame around the garden
  greenhouse: ['#dff0c9', '#d3e8ba', '#7fb069'],
  burrow: ['#e6cda8', '#dec197', '#9c6b42'],
  windmill: ['#f6e7a6', '#f0dd90', '#d49b3f'],
  marsh: ['#c5e0c4', '#b7d6b8', '#4f8a72'],
  lantern: ['#5a5287', '#524a7d', '#332c5c'],
};

function solid(c: C, theme: ThemeId, i: number) {
  oval(c, 'rgba(43,33,64,.18)', 0, 0.36, 0.44, 0.14, 0, 0);
  switch (theme) {
    case 'greenhouse': {
      // A clay pot with a round little tree.
      shape(c, '#d9774a', () => {
        c.moveTo(-0.32, 0.02);
        c.lineTo(0.32, 0.02);
        c.lineTo(0.23, 0.42);
        c.lineTo(-0.23, 0.42);
        c.closePath();
      });
      box(c, '#e88d5f', -0.37, -0.06, 0.74, 0.14, 0.05);
      const g = speck(i) < 0.5 ? '#4fae6a' : '#3f9c7a';
      oval(c, g, 0, -0.22, 0.36, 0.27);
      oval(c, 'rgba(255,255,255,.35)', -0.13, -0.31, 0.09, 0.05, -0.4, 0);
      for (const [x, y] of [[0.14, -0.2], [-0.05, -0.12], [0.02, -0.36]] as const) oval(c, '#ffd166', x, y, 0.045, 0.045, 0, 0);
      break;
    }
    case 'burrow': {
      // A boulder with a mossy top.
      shape(c, '#a39a94', () => {
        c.moveTo(-0.42, 0.36);
        c.quadraticCurveTo(-0.5, -0.1, -0.2, -0.34);
        c.quadraticCurveTo(0.12, -0.48, 0.33, -0.2);
        c.quadraticCurveTo(0.5, 0.1, 0.42, 0.36);
        c.quadraticCurveTo(0, 0.46, -0.42, 0.36);
      });
      shape(
        c,
        '#8abf6a',
        () => {
          c.moveTo(-0.33, -0.14);
          c.quadraticCurveTo(-0.1, -0.5, 0.2, -0.36);
          c.quadraticCurveTo(0.38, -0.2, 0.34, -0.1);
          c.quadraticCurveTo(0.2, -0.22, 0.1, -0.08);
          c.quadraticCurveTo(-0.05, -0.2, -0.14, -0.04);
          c.quadraticCurveTo(-0.22, -0.18, -0.33, -0.14);
        },
        0,
      );
      break;
    }
    case 'windmill': {
      // A rolled hay bale.
      oval(c, '#e3ab47', 0, 0.02, 0.42, 0.4);
      for (const r of [0.3, 0.19, 0.08]) oval(c, 'rgba(0,0,0,0)', 0, 0.02, r, r * 0.95, 0, 0.035);
      break;
    }
    case 'marsh': {
      // A tree stump with a toadstool on the side.
      box(c, '#8a5f43', -0.35, -0.1, 0.7, 0.5, 0.14);
      oval(c, '#d8ab7c', 0, -0.12, 0.36, 0.2);
      oval(c, 'rgba(0,0,0,0)', 0, -0.12, 0.2, 0.11, 0, 0.03);
      oval(c, '#7cc576', 0.26, 0.3, 0.14, 0.08);
      break;
    }
    case 'lantern': {
      // A stone garden lantern, glowing.
      const glow = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.75);
      glow.addColorStop(0, 'rgba(255,209,102,.55)');
      glow.addColorStop(1, 'rgba(255,209,102,0)');
      c.fillStyle = glow;
      c.fillRect(-0.75, -0.75, 1.5, 1.5);
      box(c, '#8d86ad', -0.14, 0.14, 0.28, 0.26, 0.04);
      box(c, '#a8a1c6', -0.26, -0.16, 0.52, 0.34, 0.06);
      box(c, '#ffd166', -0.15, -0.1, 0.3, 0.22, 0.05, 0.03);
      shape(c, '#766f9a', () => {
        c.moveTo(-0.42, -0.14);
        c.quadraticCurveTo(-0.1, -0.2, 0, -0.44);
        c.quadraticCurveTo(0.1, -0.2, 0.42, -0.14);
        c.closePath();
      });
    }
  }
}

export function drawCrate(c: C, theme: ThemeId, i: number) {
  oval(c, 'rgba(43,33,64,.16)', 0, 0.38, 0.42, 0.1, 0, 0);
  if (theme === 'burrow') {
    // A heap of loose earth.
    shape(c, '#b5794a', () => {
      c.moveTo(-0.42, 0.38);
      c.quadraticCurveTo(-0.34, -0.16, -0.04, -0.3);
      c.quadraticCurveTo(0.34, -0.18, 0.42, 0.38);
      c.closePath();
    });
    for (let n = 0; n < 4; n++) oval(c, '#8f5a33', speck(i, n) * 0.5 - 0.25, speck(i, n + 9) * 0.36 - 0.02, 0.05, 0.035, 0, 0);
    return;
  }
  if (theme === 'marsh') {
    // A bundle of reeds.
    for (const x of [-0.28, -0.14, 0, 0.14, 0.28]) box(c, x % 0.28 ? '#b9c965' : '#a5b751', x - 0.07, -0.34 + speck(i, x * 50) * 0.1, 0.15, 0.7, 0.07, 0.035);
    box(c, '#c98b4f', -0.4, -0.04, 0.8, 0.13, 0.05);
    return;
  }
  const [wood, plank] = theme === 'lantern' ? ['#e0637c', '#f2879b'] : theme === 'windmill' ? ['#c98b4f', '#dda566'] : ['#c99a6b', '#e0b586'];
  box(c, plank, -0.39, -0.36, 0.78, 0.74, 0.09);
  if (theme === 'lantern') {
    // A wrapped parcel.
    box(c, '#ffd166', -0.08, -0.36, 0.16, 0.74, 0.01, 0.03);
    box(c, '#ffd166', -0.39, -0.08, 0.78, 0.15, 0.01, 0.03);
    oval(c, '#ffd166', -0.12, -0.12, 0.13, 0.08, 0.6, 0.03);
    oval(c, '#ffd166', 0.12, -0.12, 0.13, 0.08, -0.6, 0.03);
    return;
  }
  c.strokeStyle = wood;
  c.lineWidth = 0.07;
  c.beginPath();
  for (const y of [-0.13, 0.12]) {
    c.moveTo(-0.34, y);
    c.lineTo(0.34, y);
  }
  c.stroke();
  // Something is growing out of it.
  const flower = ['#ff8fab', '#b79ced', '#ffb703'][Math.floor(speck(i, 3) * 3)]!;
  oval(c, '#6cbf6c', -0.12, -0.36, 0.14, 0.07, 0.3, 0.03);
  oval(c, '#6cbf6c', 0.14, -0.36, 0.14, 0.07, -0.3, 0.03);
  oval(c, flower, 0.02, -0.4, 0.09, 0.09, 0, 0.03);
}

/** Everything about a garden that never changes, on a canvas of its own. `px` is one tile. */
export function drawGround(theme: ThemeId, px: number, margin: number): HTMLCanvasElement {
  const el = document.createElement('canvas');
  el.width = Math.round((W + margin * 2) * px);
  el.height = Math.round((H + margin * 2) * px);
  const c = el.getContext('2d')!;
  c.scale(px, px);
  const [a, b, frame] = FLOOR[theme];
  c.fillStyle = frame;
  c.fillRect(0, 0, W + margin * 2, H + margin * 2);
  for (let n = 0; n < 130; n++) {
    // A leafy edge.
    const side = n % 4;
    const k = speck(n, 1);
    const x = side < 2 ? k * (W + margin * 2) : side === 2 ? 0.1 : W + margin * 2 - 0.1;
    const y = side < 2 ? (side ? 0.1 : H + margin * 2 - 0.1) : k * (H + margin * 2);
    oval(c, speck(n, 2) < 0.5 ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.1)', x, y, 0.2 + speck(n, 4) * 0.16, 0.16, speck(n, 5) * 3, 0);
  }
  c.translate(margin, margin);
  box(c, a, -0.05, -0.05, W + 0.1, H + 0.1, 0.18, 0.09);
  const layout = LAYOUTS[theme];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = at(x, y);
      const what = layout[i]!;
      if ((x + y) % 2) {
        c.fillStyle = b;
        c.fillRect(x, y, 1, 1);
      }
      c.save();
      c.translate(x + 0.5, y + 0.5);
      if (what === '~') {
        oval(c, '#94785a', 0, 0, 0.5, 0.48, 0, 0);
        oval(c, '#a98c6c', -0.1 + speck(i) * 0.2, -0.06, 0.26, 0.14, 0, 0);
      } else if (what === 'o') {
        oval(c, '#b5794a', 0, 0.04, 0.47, 0.42);
        oval(c, '#3a2a22', 0, 0.06, 0.32, 0.26);
      } else if ('<>^v'.includes(what)) {
        c.rotate({ '>': 0, v: Math.PI / 2, '<': Math.PI, '^': -Math.PI / 2 }[what] ?? 0);
        c.fillStyle = 'rgba(255,255,255,.45)';
        c.fillRect(-0.5, -0.42, 1, 0.84);
      } else if (what !== '#' && speck(i, 6) < 0.3) {
        // Tufts and pebbles.
        c.strokeStyle = theme === 'lantern' ? 'rgba(255,255,255,.2)' : 'rgba(43,33,64,.18)';
        c.lineWidth = 0.04;
        c.beginPath();
        const ox = speck(i, 7) * 0.5 - 0.25;
        for (const s of [-0.08, 0, 0.08]) {
          c.moveTo(ox + s, 0.25);
          c.lineTo(ox + s * 1.8, 0.12);
        }
        c.stroke();
      }
      c.restore();
    }
  return el;
}

export function drawSolid(c: C, theme: ThemeId, i: number) {
  solid(c, theme, i);
}

/** Moving streaks over a wind tile. */
export function drawWind(c: C, what: string, t: number) {
  c.save();
  c.rotate({ '>': 0, v: Math.PI / 2, '<': Math.PI, '^': -Math.PI / 2 }[what] ?? 0);
  const k = (t * 1.5) % 1;
  c.strokeStyle = `rgba(88,150,190,${0.75 * Math.sin(k * Math.PI)})`;
  c.lineWidth = 0.07;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  for (const y of [0]) {
    c.moveTo(-0.3 + k * 0.4, y - 0.2);
    c.lineTo(-0.1 + k * 0.4, y);
    c.lineTo(-0.3 + k * 0.4, y + 0.2);
  }
  c.stroke();
  c.restore();
}

/** Painted ground: a soft patch that joins its neighbors, with a few blossoms. */
export function drawPaint(c: C, seat: 0 | 1, i: number, grow: number, dark: boolean) {
  const color = PLAYER_COLORS[seat];
  c.globalAlpha = dark ? 0.62 : 0.5;
  c.fillStyle = color;
  const r = 0.5 * grow;
  c.beginPath();
  c.roundRect(-r, -r, r * 2, r * 2, 0.12);
  c.fill();
  c.globalAlpha = 1;
  // The seats differ by flower as well as by color.
  for (let n = 0; n < 2; n++) blossom(c, seat, speck(i, 20 + n) * 0.64 - 0.32, speck(i, 30 + n) * 0.64 - 0.32, (0.075 + speck(i, 40 + n) * 0.04) * grow);
}

function blossom(c: C, seat: 0 | 1, x: number, y: number, r: number) {
  const petals = seat ? 4 : 5;
  for (let p = 0; p < petals; p++) {
    const a = (p / petals) * TAU + (seat ? 0.4 : 0);
    oval(c, seat ? '#d9f5ff' : '#ffe0ea', x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.72, r * (seat ? 0.5 : 0.72), a, 0);
  }
  oval(c, '#ffd166', x, y, r * 0.5, r * 0.5, 0, 0);
}

// ---------- seed-bombs and bursts ----------

/** `left` is seconds until it bursts. */
export function drawSeed(c: C, seat: 0 | 1, left: number, bloom: boolean, t: number) {
  const hurry = left < 0.8;
  const s = 1 + Math.sin(t * (hurry ? 26 : 9)) * (hurry ? 0.09 : 0.045);
  oval(c, 'rgba(43,33,64,.2)', 0, 0.32, 0.3, 0.1, 0, 0);
  c.save();
  c.scale(s, 2 - s);
  const color = hurry && Math.sin(t * 26) > 0 ? '#fff3b0' : PLAYER_COLORS[seat];
  // A fat bulb with stripes, and a sprout for a fuse.
  shape(c, color, () => {
    c.moveTo(0, -0.28);
    c.bezierCurveTo(0.42, -0.2, 0.44, 0.34, 0, 0.35);
    c.bezierCurveTo(-0.44, 0.34, -0.42, -0.2, 0, -0.28);
  });
  c.strokeStyle = 'rgba(43,33,64,.35)';
  c.lineWidth = 0.035;
  c.beginPath();
  c.moveTo(0, -0.24);
  c.quadraticCurveTo(-0.2, 0.05, 0, 0.32);
  c.moveTo(0, -0.24);
  c.quadraticCurveTo(0.2, 0.05, 0, 0.32);
  c.stroke();
  oval(c, 'rgba(255,255,255,.6)', -0.17, -0.02, 0.05, 0.09, 0.4, 0);
  oval(c, '#6cbf6c', -0.1, -0.36, 0.12, 0.06, 0.5, 0.035);
  oval(c, '#6cbf6c', 0.1, -0.36, 0.12, 0.06, -0.5, 0.035);
  if (bloom) blossom(c, seat, 0, 0.04, 0.12);
  c.restore();
}

/** One cell of a burst; `k` runs 0 → 1 over its life. */
export function drawBurst(c: C, seat: 0 | 1, i: number, k: number) {
  const r = k < 0.25 ? k / 0.25 : 1 - (k - 0.25) * 0.5;
  c.globalAlpha = k > 0.6 ? Math.max(0, (1 - k) / 0.4) : 1;
  // The whole cell lights up, so it's clear where not to stand.
  box(c, seat ? '#c9f1ff' : '#ffd3e1', -0.5 * r, -0.5 * r, r, r, 0.14, 0);
  const spin = speck(i) * TAU + k * 2.2;
  for (let p = 0; p < 5; p++) {
    const a = spin + (p / 5) * TAU;
    oval(c, PLAYER_COLORS[seat], Math.cos(a) * 0.29 * r, Math.sin(a) * 0.29 * r, 0.23 * r, 0.16 * r, a, 0.03);
  }
  oval(c, '#fff3b0', 0, 0, 0.15 * r, 0.15 * r, 0, 0.03);
  c.globalAlpha = 1;
}

// ---------- items ----------

export function drawItem(c: C, id: ItemId, t: number) {
  oval(c, 'rgba(43,33,64,.18)', 0, 0.36, 0.26, 0.08, 0, 0);
  c.save();
  c.translate(0, Math.sin(t * 3) * 0.04 - 0.02);
  oval(c, '#fffaf0', 0, 0, 0.36, 0.36);
  c.scale(0.72, 0.72);
  switch (id) {
    case 'seed':
      shape(c, '#b5794a', () => {
        c.moveTo(0, -0.28);
        c.bezierCurveTo(0.36, -0.1, 0.3, 0.32, 0, 0.32);
        c.bezierCurveTo(-0.3, 0.32, -0.36, -0.1, 0, -0.28);
      });
      oval(c, '#e0a878', -0.08, 0.06, 0.05, 0.1, 0.2, 0);
      break;
    case 'range':
      for (let d = 0; d < 4; d++) {
        c.save();
        c.rotate((d * Math.PI) / 2);
        shape(c, '#ffb703', () => {
          c.moveTo(0.36, 0);
          c.lineTo(0.16, -0.14);
          c.lineTo(0.16, 0.14);
          c.closePath();
        });
        c.restore();
      }
      oval(c, '#ff8fab', 0, 0, 0.1);
      break;
    case 'speed':
      for (const x of [-0.2, 0.06])
        shape(c, '#3ddc97', () => {
          c.moveTo(x - 0.08, -0.26);
          c.lineTo(x + 0.2, 0);
          c.lineTo(x - 0.08, 0.26);
          c.lineTo(x + 0.02, 0);
          c.closePath();
        });
      break;
    case 'boots':
      shape(c, '#e4572e', () => {
        c.moveTo(-0.2, -0.28);
        c.lineTo(0.06, -0.28);
        c.lineTo(0.08, 0.02);
        c.quadraticCurveTo(0.34, 0.04, 0.32, 0.26);
        c.lineTo(-0.2, 0.26);
        c.closePath();
      });
      box(c, '#fffaf0', -0.24, -0.32, 0.34, 0.12, 0.05);
      break;
    case 'shield':
      leaf(c);
      break;
    case 'bloom':
      blossom(c, 0, 0, 0, 0.22);
      c.globalAlpha = 1;
      break;
    case 'heart':
      shape(c, '#ff4f6d', () => {
        c.moveTo(0, 0.3);
        c.bezierCurveTo(-0.5, -0.04, -0.28, -0.38, 0, -0.14);
        c.bezierCurveTo(0.28, -0.38, 0.5, -0.04, 0, 0.3);
      });
  }
  c.restore();
}

function leaf(c: C) {
  shape(c, '#4fae6a', () => {
    c.moveTo(-0.26, 0.28);
    c.quadraticCurveTo(-0.34, -0.26, 0.28, -0.3);
    c.quadraticCurveTo(0.34, 0.26, -0.26, 0.28);
  });
  c.beginPath();
  c.moveTo(-0.24, 0.26);
  c.lineTo(0.16, -0.18);
  c.strokeStyle = '#d7f5cf';
  c.lineWidth = 0.04;
  c.stroke();
}

// ---------- critters ----------

export interface Pose {
  face: Dir;
  /** Walking phase (grows while moving), or null when standing. */
  step: number | null;
  t: number;
  dazed?: boolean;
  shield?: boolean;
  boots?: boolean;
  out?: boolean;
}

/** A garden critter, about one tile tall, with its feet near the bottom of the tile. */
export function drawCritter(c: C, who: CritterId, seat: 0 | 1, p: Pose) {
  const color = PLAYER_COLORS[seat];
  const walking = p.step !== null;
  const swing = walking ? Math.sin(p.step! * 11) : 0;
  const hop = walking ? Math.abs(Math.sin(p.step! * 11)) * 0.06 : Math.sin(p.t * 2.6) * 0.012;
  const look = p.face === 1 ? 0.1 : p.face === 3 ? -0.1 : 0;
  const back = p.face === 4;

  oval(c, 'rgba(43,33,64,.22)', 0, 0.36, 0.3, 0.09, 0, 0);
  c.save();
  if (p.out) {
    c.translate(0, 0.16);
    c.rotate(Math.PI / 2);
  }
  // Feet
  for (const s of [-1, 1]) oval(c, p.boots ? '#e4572e' : '#7a5240', s * 0.13 + look * 0.4, 0.33 - Math.max(0, swing * s) * 0.09, 0.1, 0.07);
  c.translate(0, -hop);
  c.rotate(swing * 0.05);

  switch (who) {
    case 'tug': // Turnip: white below, violet above, a crown of leaves
      for (const [x, r] of [[-0.14, -0.5], [0.14, 0.5], [0, 0]] as const) {
        c.save();
        c.translate(x, -0.36);
        c.rotate(r + swing * 0.1);
        oval(c, '#5fb85f', 0, -0.13, 0.085, 0.18);
        c.restore();
      }
      shape(c, '#fff4f7', () => {
        c.moveTo(0, -0.36);
        c.bezierCurveTo(0.5, -0.38, 0.44, 0.22, 0.1, 0.3);
        c.quadraticCurveTo(0, 0.34, -0.1, 0.3);
        c.bezierCurveTo(-0.44, 0.22, -0.5, -0.38, 0, -0.36);
      });
      shape(
        c,
        '#b07cc6',
        () => {
          c.moveTo(-0.335, -0.12);
          c.bezierCurveTo(-0.32, -0.32, -0.14, -0.34, 0, -0.34);
          c.bezierCurveTo(0.14, -0.34, 0.32, -0.32, 0.335, -0.12);
          c.quadraticCurveTo(0.17, -0.2, 0, -0.14);
          c.quadraticCurveTo(-0.17, -0.2, -0.335, -0.12);
        },
        0,
      );
      break;
    case 'pim': // Mushroom: a wide teal cap over a pale stalk
      box(c, '#fff1dc', -0.22, -0.14, 0.44, 0.46, 0.18);
      shape(c, '#2f9c95', () => {
        c.moveTo(-0.44, -0.1);
        c.bezierCurveTo(-0.46, -0.62, 0.46, -0.62, 0.44, -0.1);
        c.quadraticCurveTo(0, 0.02, -0.44, -0.1);
      });
      for (const [x, y, r] of [[-0.2, -0.28, 0.07], [0.08, -0.38, 0.06], [0.26, -0.2, 0.055]] as const) oval(c, '#ffe9a8', x, y, r, r * 0.8, 0, 0);
      break;
    case 'bix': // Acorn: a nut-brown body under a knobbly hat
      shape(c, '#e6a35c', () => {
        c.moveTo(-0.32, -0.12);
        c.bezierCurveTo(-0.36, 0.22, -0.12, 0.3, 0, 0.34);
        c.bezierCurveTo(0.12, 0.3, 0.36, 0.22, 0.32, -0.12);
        c.closePath();
      });
      box(c, '#6b4a34', -0.05, -0.54, 0.1, 0.16, 0.04);
      shape(c, '#8d6346', () => {
        c.moveTo(-0.38, -0.1);
        c.bezierCurveTo(-0.38, -0.52, 0.38, -0.52, 0.38, -0.1);
        c.quadraticCurveTo(0, -0.02, -0.38, -0.1);
      });
      for (const [x, y] of [[-0.2, -0.22], [0, -0.3], [0.2, -0.22], [-0.08, -0.16], [0.12, -0.15]] as const) oval(c, '#6b4a34', x, y, 0.03, 0.02, 0, 0);
      break;
    case 'lulu': // Dewdrop: a see-through drop with a star inside
      c.save();
      c.globalAlpha = 0.92;
      shape(c, '#a7e3f0', () => {
        c.moveTo(0.04, -0.56);
        c.bezierCurveTo(0.1, -0.3, 0.38, -0.16, 0.34, 0.1);
        c.bezierCurveTo(0.3, 0.38, -0.3, 0.38, -0.34, 0.1);
        c.bezierCurveTo(-0.38, -0.16, -0.06, -0.3, 0.04, -0.56);
      });
      c.restore();
      oval(c, 'rgba(255,255,255,.8)', -0.17, -0.1, 0.05, 0.1, 0.5, 0);
      oval(c, 'rgba(255,255,255,.8)', -0.21, 0.07, 0.03, 0.04, 0, 0);
  }

  // A scarf in the player's color.
  shape(c, color, () => {
    c.moveTo(-0.27, 0.15);
    c.quadraticCurveTo(0, 0.28, 0.27, 0.15);
    c.lineTo(0.25, 0.26);
    c.quadraticCurveTo(0, 0.38, -0.25, 0.26);
    c.closePath();
  });
  if (!back) box(c, color, 0.08 - look, 0.22, 0.11, 0.17, 0.03, 0.035);

  if (!back) {
    const y = who === 'pim' ? 0.03 : 0;
    if (p.dazed || p.out) {
      c.strokeStyle = INK;
      c.lineWidth = 0.04;
      c.beginPath();
      for (const s of [-1, 1]) {
        const x = s * 0.12 + look;
        c.moveTo(x - 0.04, y - 0.04);
        c.lineTo(x + 0.04, y + 0.04);
        c.moveTo(x + 0.04, y - 0.04);
        c.lineTo(x - 0.04, y + 0.04);
      }
      c.stroke();
    } else {
      const blink = p.t % 3.7 < 0.12;
      for (const s of [-1, 1]) {
        oval(c, INK, s * 0.12 + look, y, 0.04, blink ? 0.008 : 0.058, 0, 0);
        if (!blink) oval(c, '#fff', s * 0.12 + look + 0.013, y - 0.022, 0.014, 0.016, 0, 0);
      }
    }
    for (const s of [-1, 1]) oval(c, 'rgba(255,120,140,.5)', s * 0.21 + look * 0.7, y + 0.08, 0.04, 0.025, 0, 0);
    c.strokeStyle = INK;
    c.lineWidth = 0.028;
    c.beginPath();
    c.arc(look, y + 0.055, 0.035, 0.2, Math.PI - 0.2);
    c.stroke();
  }
  if (p.shield) {
    c.save();
    c.translate(0.32, 0.1);
    c.scale(0.5, 0.5);
    leaf(c);
    c.restore();
  }
  c.restore();
}
