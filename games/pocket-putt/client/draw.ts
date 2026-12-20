// Draws a hole, in lawn units. Everything is made in code.

import { BALL, CUP, LAWN, TUNNEL, type Hole, type Rect } from '../shared';

type C = CanvasRenderingContext2D;
const INK = '#2b2140';
const TAU = Math.PI * 2;
const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 7.7) * 43758.5453;
  return x - Math.floor(x);
};

function outlinePath(c: C, h: Hole) {
  c.beginPath();
  h.outline.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

/** The parts that never move, for a picture that's drawn once. */
export function drawHole(c: C, h: Hole) {
  // The garden around it
  c.fillStyle = '#4c956c';
  c.fillRect(0, 0, LAWN.w, LAWN.h);
  for (let i = 0; i < 90; i++) {
    c.fillStyle = i % 3 ? 'rgba(255,255,255,.07)' : 'rgba(20,60,40,.14)';
    c.beginPath();
    c.ellipse(rand(i) * LAWN.w, rand(i + 200) * LAWN.h, 18 + rand(i + 50) * 26, 12, rand(i + 80) * 3, 0, TAU);
    c.fill();
  }
  // The lawn, in mown stripes
  c.save();
  outlinePath(c, h);
  c.fillStyle = '#a7d96c';
  c.fill();
  c.clip();
  c.fillStyle = '#9bd05f';
  for (let x = 0; x < LAWN.w; x += 100) c.fillRect(x, 0, 50, LAWN.h);

  for (const s of h.slopes ?? []) {
    const g = c.createLinearGradient(s.x, s.y, s.x + Math.sign(s.dx) * s.w, s.y + Math.sign(s.dy) * s.h);
    g.addColorStop(0, 'rgba(255,255,210,.55)');
    g.addColorStop(1, 'rgba(40,100,40,.45)');
    c.fillStyle = g;
    c.fillRect(s.x, s.y, s.w, s.h);
    c.strokeStyle = 'rgba(43,33,64,.35)';
    c.lineWidth = 6;
    c.lineCap = c.lineJoin = 'round';
    const a = Math.atan2(s.dy, s.dx);
    for (let x = s.x + 50; x < s.x + s.w; x += 100)
      for (let y = s.y + 50; y < s.y + s.h; y += 90) {
        c.save();
        c.translate(x, y);
        c.rotate(a);
        c.beginPath();
        c.moveTo(-8, -14);
        c.lineTo(8, 0);
        c.lineTo(-8, 14);
        c.stroke();
        c.restore();
      }
  }
  const patch = (r: Rect, fill: string, edge: string) => {
    c.beginPath();
    c.roundRect(r.x, r.y, r.w, r.h, 16);
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = edge;
    c.stroke();
  };
  for (const r of h.ice ?? []) {
    patch(r, '#d4f3ff', '#9cd6ec');
    c.strokeStyle = 'rgba(255,255,255,.9)';
    c.lineWidth = 5;
    for (let i = 0; i < 14; i++) {
      const x = r.x + 30 + rand(i + 9) * (r.w - 80);
      const y = r.y + 30 + rand(i + 19) * (r.h - 60);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 26, y - 14);
      c.stroke();
    }
  }
  for (const r of h.sand ?? []) {
    patch(r, '#f4dd9c', '#dcbf72');
    c.fillStyle = '#d9bd74';
    for (let i = 0; i < (r.w * r.h) / 700; i++) {
      c.beginPath();
      c.arc(r.x + 10 + rand(i) * (r.w - 20), r.y + 10 + rand(i + 500) * (r.h - 20), 2, 0, TAU);
      c.fill();
    }
  }
  for (const r of h.water ?? []) {
    patch(r, '#58b7e0', '#3a8fbd');
    c.strokeStyle = 'rgba(255,255,255,.6)';
    c.lineWidth = 4;
    for (let i = 0; i < Math.round((r.w * r.h) / 4500); i++) {
      const x = r.x + 24 + rand(i + 3) * (r.w - 60);
      const y = r.y + 18 + rand(i + 33) * (r.h - 34);
      c.beginPath();
      c.moveTo(x - 12, y);
      c.quadraticCurveTo(x, y - 8, x + 12, y);
      c.stroke();
    }
  }
  c.restore();

  // Tee and cup
  c.fillStyle = 'rgba(255,255,255,.65)';
  c.beginPath();
  c.roundRect(h.tee[0] - 24, h.tee[1] - 24, 48, 48, 10);
  c.fill();
  c.beginPath();
  c.arc(h.cup[0], h.cup[1], CUP, 0, TAU);
  c.fillStyle = INK;
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = '#fff';
  c.stroke();

  for (const t of h.tunnels ?? [])
    for (const [p, fill] of [[t.a, '#3a2a22'], [t.b, '#8a5a3b']] as const) {
      c.beginPath();
      c.arc(p[0], p[1], TUNNEL + 7, 0, TAU);
      c.fillStyle = '#b5794a';
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = INK;
      c.stroke();
      c.beginPath();
      c.arc(p[0], p[1], TUNNEL - 3, 0, TAU);
      c.fillStyle = fill;
      c.fill();
    }

  // Wooden rails
  c.lineJoin = c.lineCap = 'round';
  const rails = () => {
    outlinePath(c, h);
    c.stroke();
    for (const [a, b] of h.walls ?? []) {
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.stroke();
    }
  };
  c.strokeStyle = INK;
  c.lineWidth = 17;
  rails();
  c.strokeStyle = '#c98b4f';
  c.lineWidth = 10;
  rails();
  for (const b of h.blocks ?? []) {
    c.beginPath();
    c.roundRect(b.x, b.y, b.w, b.h, 8);
    c.fillStyle = '#c98b4f';
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = INK;
    c.stroke();
    c.strokeStyle = 'rgba(43,33,64,.25)';
    c.lineWidth = 3;
    for (let y = b.y + 26; y < b.y + b.h - 8; y += 26) {
      c.beginPath();
      c.moveTo(b.x + 8, y);
      c.lineTo(b.x + b.w - 8, y);
      c.stroke();
    }
  }
  // Mushrooms, seen from above
  for (const b of h.bumpers ?? []) {
    c.beginPath();
    c.arc(b.x, b.y, b.r, 0, TAU);
    c.fillStyle = '#7b5ea7';
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = INK;
    c.stroke();
    c.fillStyle = '#fff3d6';
    for (const [dx, dy, r] of [[-0.35, -0.25, 0.2], [0.3, -0.35, 0.15], [0.15, 0.35, 0.22], [-0.35, 0.4, 0.12]] as const) {
      c.beginPath();
      c.arc(b.x + dx * b.r, b.y + dy * b.r, r * b.r, 0, TAU);
      c.fill();
    }
  }
}

export function drawBall(c: C, x: number, y: number, color: string, size = 1, alpha = 1) {
  c.globalAlpha = alpha;
  c.beginPath();
  c.ellipse(x + 3, y + 5, BALL * size, BALL * size * 0.8, 0, 0, TAU);
  c.fillStyle = 'rgba(30,50,30,.3)';
  c.fill();
  c.beginPath();
  c.arc(x, y, (BALL + 1) * size, 0, TAU);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 3.5 * size;
  c.strokeStyle = INK;
  c.stroke();
  c.beginPath();
  c.arc(x - 3 * size, y - 4 * size, 3 * size, 0, TAU);
  c.fillStyle = 'rgba(255,255,255,.85)';
  c.fill();
  c.globalAlpha = 1;
}

/** `up` is the direction that points up on the screen, so the flag always stands. */
export function drawFlag(c: C, h: Hole, t: number, up: number) {
  c.save();
  c.translate(h.cup[0], h.cup[1]);
  c.rotate(up);
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -74);
  c.lineWidth = 6;
  c.strokeStyle = INK;
  c.stroke();
  const wave = Math.sin(t * 4) * 5;
  c.beginPath();
  c.moveTo(0, -74);
  c.quadraticCurveTo(22, -78 + wave, 44, -62 + wave);
  c.quadraticCurveTo(22, -52 + wave, 0, -46);
  c.closePath();
  c.fillStyle = '#ffc93c';
  c.fill();
  c.lineWidth = 4;
  c.stroke();
  c.restore();
}
