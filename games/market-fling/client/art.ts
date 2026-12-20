// The river, the boats and their vendors, drawn in code in world units (y points down).

import { WATER, WORLD, type Block, type FruitId, type PlaceId, type VendorId } from '../shared';

type C = CanvasRenderingContext2D;
const INK = '#2b2140';
const TAU = Math.PI * 2;

function shape(c: C, fill: string, path: () => void, line = 4) {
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
const oval = (c: C, fill: string, x: number, y: number, rx: number, ry = rx, rot = 0, line = 4) => shape(c, fill, () => c.ellipse(x, y, rx, ry, rot, 0, TAU), line);
const rand = (i: number) => {
  const x = Math.sin(i * 91.7 + 3.1) * 43758.5453;
  return x - Math.floor(x);
};

const LIGHT: Record<PlaceId, { sky: [string, string]; sun: string; far: string; near: string; water: [string, string] }> = {
  dawn: { sky: ['#8fc6e8', '#ffe3b8'], sun: '#ffb04f', far: '#9cc3a5', near: '#5f9c78', water: ['#6fb0a4', '#3f7f83'] },
  bridge: { sky: ['#f6a37b', '#ffe0a8'], sun: '#ff7b54', far: '#b58a8f', near: '#7d6477', water: ['#c98768', '#7a5a68'] },
  islets: { sky: ['#5fb8e6', '#d8f3ff'], sun: '#fff1a8', far: '#8fd0b0', near: '#4fa27a', water: ['#4fb5c9', '#2a7f9c'] },
};

export function drawSky(c: C, place: PlaceId, t: number, wind: number) {
  const l = LIGHT[place];
  const g = c.createLinearGradient(0, 0, 0, WATER);
  g.addColorStop(0, l.sky[0]);
  g.addColorStop(1, l.sky[1]);
  c.fillStyle = g;
  c.fillRect(0, 0, WORLD.w, WORLD.h);
  oval(c, l.sun, 1180, 210, 70, 70, 0, 0);
  // Clouds drift with the wind.
  for (let i = 0; i < 5; i++) {
    const x = ((((rand(i) * 1900 + t * (6 + wind * 9)) % 1900) + 1900) % 1900) - 150;
    const y = 80 + rand(i + 9) * 230;
    c.globalAlpha = 0.75;
    for (const [dx, dy, r] of [[-46, 8, 30], [0, -8, 42], [48, 6, 32]] as const) oval(c, '#fff', x + dx, y + dy, r * 1.3, r * 0.8, 0, 0);
    c.globalAlpha = 1;
  }
  // Far bank with palms and stilt houses.
  c.fillStyle = l.far;
  c.beginPath();
  c.moveTo(0, WATER);
  for (let x = 0; x <= WORLD.w; x += 40) c.lineTo(x, 640 + Math.sin(x / 130) * 18 + Math.sin(x / 47) * 8);
  c.lineTo(WORLD.w, WATER);
  c.fill();
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 185 + rand(i + 30) * 70;
    if (i % 3 === 1) {
      c.fillStyle = l.near;
      c.fillRect(x - 38, 640, 76, 46);
      c.beginPath();
      c.moveTo(x - 54, 644);
      c.lineTo(x, 606);
      c.lineTo(x + 54, 644);
      c.fill();
      for (const d of [-30, 0, 30]) c.fillRect(x + d - 3, 684, 6, 50);
    } else palm(c, x, 700, 120 + rand(i) * 50, l.near, l.near, 0, Math.sin(t + i) * 0.03 + wind * 0.02);
  }
}

function palm(c: C, x: number, y: number, h: number, trunk: string, leaf: string, line: number, sway: number) {
  const tx = x + sway * h * 2 + 8;
  const ty = y - h;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x - 10, y - h / 2, tx, ty);
  if (line) {
    c.lineWidth = h * 0.085 + line * 2;
    c.strokeStyle = INK;
    c.stroke();
  }
  c.lineWidth = h * 0.085;
  c.strokeStyle = trunk;
  c.stroke();
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI + (i / 6) * Math.PI + sway;
    const len = h * 0.42;
    const ex = tx + Math.cos(a) * len;
    const ey = ty + Math.sin(a) * len * 0.55 + len * 0.28;
    shape(c, leaf, () => {
      c.moveTo(tx, ty);
      c.quadraticCurveTo(tx + Math.cos(a) * len * 0.6, ty + Math.sin(a) * len - len * 0.12, ex, ey);
      c.quadraticCurveTo(tx + Math.cos(a) * len * 0.5, ty + Math.sin(a) * len * 0.5, tx, ty);
    }, line);
  }
}

export function drawWater(c: C, place: PlaceId, t: number, front: boolean) {
  const l = LIGHT[place];
  const top = front ? WATER + 18 : WATER - 4;
  c.globalAlpha = front ? 0.78 : 1;
  const g = c.createLinearGradient(0, WATER, 0, WORLD.h);
  g.addColorStop(0, l.water[0]);
  g.addColorStop(1, l.water[1]);
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, WORLD.h);
  for (let x = 0; x <= WORLD.w; x += 20) c.lineTo(x, top + Math.sin(x / 60 + t * (front ? 1.6 : 1.1) + (front ? 2 : 0)) * 5);
  c.lineTo(WORLD.w, WORLD.h);
  c.fill();
  c.globalAlpha = 1;
  if (!front) return;
  c.strokeStyle = 'rgba(255,255,255,.4)';
  c.lineWidth = 4;
  c.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x = rand(i) * WORLD.w + Math.sin(t * 0.7 + i) * 14;
    const y = WATER + 44 + rand(i + 40) * 80;
    c.beginPath();
    c.moveTo(x - 22, y);
    c.quadraticCurveTo(x, y - 6, x + 22, y);
    c.stroke();
  }
}

export function drawBlock(c: C, b: Block, t: number, wind: number) {
  const cx = b.x + b.w / 2;
  switch (b.kind) {
    case 'raft': // a barge of baskets
      shape(c, '#8a5a3b', () => c.roundRect(b.x - 10, b.y + b.h - 34, b.w + 20, 44, 14));
      for (let i = 0; i < 3; i++) {
        const x = b.x + 34 + i * 66;
        shape(c, '#d9a866', () => {
          c.moveTo(x - 30, b.y + 10);
          c.lineTo(x + 30, b.y + 10);
          c.lineTo(x + 22, b.y + b.h - 30);
          c.lineTo(x - 22, b.y + b.h - 30);
          c.closePath();
        });
        for (const d of [-16, 0, 16]) oval(c, ['#ff8c42', '#e84855', '#8ac926'][i]!, x + d, b.y + 6, 11, 11, 0, 3);
      }
      break;
    case 'deck':
      // The roof of a covered bridge.
      shape(c, '#8a5a3b', () => c.rect(b.x, b.y + 26, b.w, b.h - 26));
      for (let i = 0; i < 8; i++) shape(c, '#ffd166', () => c.roundRect(b.x + 16 + i * 48, b.y + 34, 30, 18, 4), 3);
      shape(c, '#b5473c', () => {
        c.moveTo(b.x - 24, b.y + 30);
        c.quadraticCurveTo(b.x + 18, b.y + 20, b.x + 30, b.y);
        c.lineTo(b.x + b.w - 30, b.y);
        c.quadraticCurveTo(b.x + b.w - 18, b.y + 20, b.x + b.w + 24, b.y + 30);
        c.closePath();
      });
      break;
    case 'pier':
      shape(c, '#a8998f', () => c.rect(b.x, b.y, b.w, b.h + 30));
      c.strokeStyle = 'rgba(43,33,64,.3)';
      c.lineWidth = 3;
      for (let y = b.y + 30; y < b.y + b.h; y += 34) {
        c.beginPath();
        c.moveTo(b.x + 4, y);
        c.lineTo(b.x + b.w - 4, y);
        c.stroke();
      }
      break;
    case 'rock':
      shape(c, '#8f8a8c', () => {
        c.moveTo(b.x - 14, b.y + b.h + 24);
        c.lineTo(b.x + 4, b.y + 34);
        c.lineTo(b.x + 34, b.y);
        c.lineTo(b.x + b.w - 26, b.y + 4);
        c.lineTo(b.x + b.w - 2, b.y + 40);
        c.lineTo(b.x + b.w + 14, b.y + b.h + 24);
        c.closePath();
      });
      oval(c, '#7cc576', cx - 6, b.y + 8, 34, 12, 0, 0);
      break;
    case 'palm':
      oval(c, '#e8cf9a', cx, b.y + b.h + 8, 95, 26);
      palm(c, cx, b.y + b.h, b.h + 4, '#a5734a', '#3f9c5f', 4, wind * 0.008 + Math.sin(t * 1.3) * 0.006);
      for (const d of [-14, 8]) oval(c, '#7a4f31', cx + d + 8, b.y + 18, 12, 12, 0, 3);
  }
}

export function drawFruit(c: C, id: FruitId, x: number, y: number, spin: number, size = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(spin);
  c.scale(size, size);
  switch (id) {
    case 'mango':
      oval(c, '#ffb627', 0, 0, 22, 16, 0.4);
      oval(c, '#ff7f51', 8, 4, 9, 7, 0.4, 0);
      oval(c, '#5fae57', -17, -13, 10, 5, 0.6, 3);
      break;
    case 'rambutan':
      c.strokeStyle = '#7cb518';
      c.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos((i / 12) * TAU) * 22, Math.sin((i / 12) * TAU) * 22);
        c.stroke();
      }
      oval(c, '#e5383b', 0, 0, 15);
      break;
    case 'coconut':
      oval(c, '#7a4f31', 0, 0, 20);
      for (const [a, b] of [[-5, -5], [5, -5], [0, 4]] as const) oval(c, INK, a, b, 2.5, 2.5, 0, 0);
      break;
    case 'melon':
      oval(c, '#3a9d5d', 0, 0, 30, 24);
      c.strokeStyle = '#1f6b3b';
      c.lineWidth = 4;
      for (const k of [-14, 0, 14]) {
        c.beginPath();
        c.ellipse(k * 0.4, 0, Math.abs(k) + 3, 23, 0, -1.4, 1.4);
        c.stroke();
      }
      break;
    case 'durian':
      shape(c, '#a3b18a', () => {
        for (let i = 0; i < 22; i++) {
          const r = i % 2 ? 19 : 27;
          c.lineTo(Math.cos((i / 22) * TAU) * r, Math.sin((i / 22) * TAU) * r);
        }
        c.closePath();
      });
      shape(c, '#7a5c3e', () => c.rect(-4, -34, 8, 11), 3);
      break;
    case 'tea':
      shape(c, '#c98b4f', () => {
        c.moveTo(-14, -18);
        c.lineTo(14, -18);
        c.lineTo(10, 22);
        c.lineTo(-10, 22);
        c.closePath();
      });
      c.beginPath();
      c.moveTo(4, -16);
      c.lineTo(10, -36);
      c.lineWidth = 5;
      c.strokeStyle = '#ff4f8b';
      c.stroke();
  }
  c.restore();
}

export interface Mood {
  t: number;
  hurt?: boolean;
  happy?: boolean;
  out?: boolean;
}

/** A vendor under a leaf hat, looking toward +x, with their chin around (0, 0). */
export function drawVendor(c: C, who: VendorId, color: string, m: Mood) {
  // Body in the player's color
  shape(c, color, () => {
    c.moveTo(-30, 74);
    c.quadraticCurveTo(-34, 14, 0, 10);
    c.quadraticCurveTo(34, 14, 30, 74);
    c.closePath();
  });
  const fur = { mo: '#ffe27a', nghe: '#8d8aa3', co: '#ffffff', rai: '#a9764f' }[who];
  if (who === 'nghe')
    for (const s of [-1, 1])
      shape(c, '#e8dcc4', () => {
        c.moveTo(s * 22, -34);
        c.quadraticCurveTo(s * 56, -36, s * 50, -62);
        c.quadraticCurveTo(s * 40, -46, s * 20, -46);
      });
  if (who === 'co') shape(c, fur, () => c.roundRect(-11, -14, 22, 36, 8));
  oval(c, fur, 0, -22, 34, 32);
  if (who === 'rai') {
    for (const s of [-1, 1]) oval(c, fur, s * 29, -40, 9);
    oval(c, '#f0d9bd', 9, -12, 21, 15, 0, 0);
  }
  if (who === 'nghe') oval(c, '#c9c6da', 12, -8, 21, 14);
  // Eyes
  const ey = -27;
  c.lineWidth = 4;
  c.strokeStyle = INK;
  for (const ex of [-2, 20]) {
    c.beginPath();
    if (m.hurt || m.out) {
      c.moveTo(ex - 5, ey - 5);
      c.lineTo(ex + 5, ey + 5);
      c.moveTo(ex + 5, ey - 5);
      c.lineTo(ex - 5, ey + 5);
      c.stroke();
    } else if (m.happy || m.t % 3.6 < 0.12) {
      c.arc(ex, ey + 2, 5, Math.PI, 0);
      c.stroke();
    } else {
      c.ellipse(ex, ey, 4.5, 6, 0, 0, TAU);
      c.fillStyle = INK;
      c.fill();
      oval(c, '#fff', ex + 1.5, ey - 2, 1.7, 1.7, 0, 0);
    }
  }
  oval(c, 'rgba(255,110,140,.45)', -8, -13, 6, 4, 0, 0);
  switch (who) {
    case 'mo':
      shape(c, '#ff9f1c', () => {
        c.moveTo(20, -18);
        c.quadraticCurveTo(48, -20, 50, -11);
        c.quadraticCurveTo(38, -4, 20, -7);
        c.closePath();
      });
      break;
    case 'co':
      shape(c, '#f4a53a', () => {
        c.moveTo(26, -21);
        c.lineTo(72, -13);
        c.lineTo(26, -9);
        c.closePath();
      });
      break;
    case 'nghe':
      for (const x of [8, 21]) oval(c, INK, x, -9, 2.6, 3.4, 0, 0);
      break;
    case 'rai':
      oval(c, INK, 16, -18, 6, 4.4, 0, 0);
      c.beginPath();
      c.lineWidth = 2.5;
      for (const y of [-12, -7]) {
        c.moveTo(24, y);
        c.lineTo(42, y - 2);
      }
      c.stroke();
  }
  if (m.happy) {
    c.beginPath();
    c.lineWidth = 3.5;
    c.arc(who === 'mo' || who === 'co' ? 8 : 14, -3, 6, 0.2, Math.PI - 0.2);
    c.stroke();
  }
  // The hat, tied under the chin
  c.save();
  c.translate(-1, -55);
  c.rotate(m.out ? 0.5 : -0.06);
  shape(c, '#f3dfae', () => {
    c.moveTo(-54, 8);
    c.lineTo(0, -42);
    c.lineTo(54, 8);
    c.quadraticCurveTo(0, 20, -54, 8);
  });
  c.strokeStyle = 'rgba(150,110,50,.55)';
  c.lineWidth = 2.5;
  for (const k of [0.4, 0.7]) {
    c.beginPath();
    c.moveTo(-54 * k, -42 + 50 * k);
    c.quadraticCurveTo(0, -42 + 62 * k, 54 * k, -42 + 50 * k);
    c.stroke();
  }
  c.restore();
}

/** A boat and everything on it; (0, 0) is on the waterline under its middle. Faces +x. */
export function drawBoat(c: C, who: VendorId, color: string, m: Mood, arm: number) {
  // Baskets of fruit at the back
  for (const [x, f] of [[-62, 'mango'], [-34, 'melon']] as const) {
    drawFruit(c, f as FruitId, x - 8, -92, 0.4, 0.65);
    drawFruit(c, f as FruitId, x + 10, -90, 1, 0.65);
    shape(c, '#d9a866', () => {
      c.moveTo(x - 20, -84);
      c.lineTo(x + 20, -84);
      c.lineTo(x + 14, -50);
      c.lineTo(x - 14, -50);
      c.closePath();
    });
  }
  c.save();
  c.translate(0, m.out ? -104 : -130);
  if (m.out) c.rotate(-0.4);
  drawVendor(c, who, color, m);
  // The throwing arm points where they aim.
  c.beginPath();
  c.moveTo(12, 34);
  c.lineTo(12 + Math.cos(arm) * 40, 34 - Math.sin(arm) * 40);
  for (const [w, s] of [[19, INK], [11, color]] as const) {
    c.lineWidth = w;
    c.strokeStyle = s;
    c.lineCap = 'round';
    c.stroke();
  }
  c.restore();
  shape(c, '#9b6238', () => {
    c.moveTo(-118, -66);
    c.quadraticCurveTo(-92, -54, 0, -54);
    c.quadraticCurveTo(92, -54, 122, -74);
    c.quadraticCurveTo(100, 18, 0, 22);
    c.quadraticCurveTo(-96, 18, -118, -66);
  });
  c.beginPath();
  c.moveTo(-104, -34);
  c.quadraticCurveTo(0, -20, 108, -40);
  c.lineWidth = 9;
  c.strokeStyle = color;
  c.stroke();
  // Painted eyes on the bow, as river boats have.
  oval(c, '#fff', 88, -44, 11, 8, -0.3, 3);
  oval(c, INK, 90, -44, 4.5, 4.5, 0, 0);
}
