/**
 * The Druid's animals in New Dimensions (data/druid.ts), drawn in the figure's place: the owl and the griffon on the
 * wing, a little above the floor with their shadows under them, and the bear on all fours. Flat-shaded, no outlines,
 * lit from the left; each wears a sprig of two green leaves on its head, the Druid's mark, so you know it is you.
 * Clawing, three white slashes sweep in front of it (no pecking: his answer).
 */
import type { Form } from '../data/druid';
import type { DrawView } from '../entities/entity';

export type FormPose = {
  x: number;
  y: number;
  z: number;
  /** Facing, in world radians. */
  h: number;
  /** The walk's phase and how much of a stride, 0..1. */
  ph: number;
  gait: number;
  /** Seconds of game time, for wingbeats and bobbing. */
  now: number;
  /** Seconds left of a claw, or 0. */
  claw: number;
  /** The ground under it, for its shadow while it is lifted (the griffon's Dive). */
  ground: number;
};

type Ctx = CanvasRenderingContext2D;

/** A flat-shaded lump: a dark rim, its body a shade lighter and a touch left, and a lit patch at its upper left. */
function blob(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  dark: string,
  mid: string,
  lit: string,
): void {
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mid;
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.12, y - ry * 0.08, rx * 0.84, ry * 0.86, rot, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lit;
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.38, y - ry * 0.36, rx * 0.34, ry * 0.3, rot - 0.4, 0, Math.PI * 2);
  ctx.fill();
}

/** The Druid's mark: two little green leaves. */
function sprig(ctx: Ctx, x: number, y: number, k: number): void {
  ctx.fillStyle = '#8FD45E';
  ctx.beginPath();
  ctx.ellipse(x - 2 * k, y, 2.8 * k, 1.3 * k, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4F8A2E';
  ctx.beginPath();
  ctx.ellipse(x + 2 * k, y + 0.3 * k, 2.6 * k, 1.2 * k, 0.6, 0, Math.PI * 2);
  ctx.fill();
}

/** Three claw slashes sweeping in front, fading as the claw ends. */
function slashes(ctx: Ctx, x: number, y: number, face: number, k: number, claw: number): void {
  if (claw <= 0) return;
  const a = Math.min(1, claw / 0.2);
  ctx.strokeStyle = `rgba(255,255,255,${(0.9 * a).toFixed(2)})`;
  ctx.lineWidth = 1.8 * k;
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(x + face * (4 + i * 1.5) * k, y - (9 - i * 4) * k);
    ctx.quadraticCurveTo(
      x + face * (12 + i) * k,
      y - (4 - i * 4) * k,
      x + face * (8 + i * 2) * k,
      y + (3 + i * 4) * k,
    );
    ctx.stroke();
  }
}

function shadow(v: DrawView, p: FormPose, r: number): void {
  v.ctx.fillStyle = 'rgba(0,0,0,.2)';
  v.isoEllipse(p.x, p.y, r, p.ground);
  v.ctx.fill();
}

export function drawDruidForm(v: DrawView, f: Form, p: FormPose): void {
  const face = Math.cos(p.h) - Math.sin(p.h) >= 0 ? 1 : -1;
  if (f === 'owl') drawOwl(v, p, face);
  else if (f === 'griffon') drawGriffon(v, p, face);
  else drawBear(v, p, face);
}

/** The owl, face on, hovering on beating wings: round and brown, a pale face, ear tufts and big amber eyes. */
function drawOwl(v: DrawView, p: FormPose, face: number): void {
  const { ctx, px, py } = v;
  const k = v.zoom;
  shadow(v, p, 7);
  const X = px(p.x, p.y);
  const Y = py(p.x, p.y, p.z + 18) + Math.sin(p.now * 5) * 1.5 * k;
  const flap = Math.sin(p.now * 16);
  // Wings, out to either side, beating; the far (right) one a shade darker.
  for (const s of [1, -1]) {
    const lift = 0.5 + flap * 0.5;
    blob(
      ctx,
      X + s * 10 * k,
      Y - 2 * k - lift * 4 * k,
      9 * k,
      3.6 * k,
      s * (0.35 + lift * 0.6),
      s > 0 ? '#4E3826' : '#5E4430',
      s > 0 ? '#6E5238' : '#7E6040',
      s > 0 ? '#86684A' : '#A08058',
    );
  }
  // Talons hanging under it.
  ctx.strokeStyle = '#C9A24A';
  ctx.lineWidth = 1.4 * k;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(X + s * 2.5 * k, Y + 8 * k);
    ctx.lineTo(X + s * 3 * k, Y + 11 * k);
    ctx.stroke();
  }
  // Body, its pale belly, and the head with its face disc.
  blob(ctx, X, Y, 8 * k, 10 * k, 0, '#5E4430', '#8A6A48', '#A88660');
  ctx.fillStyle = '#D9C3A0';
  ctx.beginPath();
  ctx.ellipse(X - 0.5 * k, Y + 2.5 * k, 5 * k, 6 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#B89E78';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(
      X + (i - 1) * 2.4 * k,
      Y + (1 + (i % 2) * 3) * k,
      0.9 * k,
      0.6 * k,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  const hy = Y - 10 * k;
  // Ear tufts.
  ctx.fillStyle = '#6E5238';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(X + s * 3.5 * k, hy - 4 * k);
    ctx.lineTo(X + s * 6.5 * k, hy - 9 * k);
    ctx.lineTo(X + s * 6.5 * k, hy - 3 * k);
    ctx.closePath();
    ctx.fill();
  }
  blob(ctx, X, hy, 7.5 * k, 6.5 * k, 0, '#5E4430', '#8A6A48', '#A88660');
  ctx.fillStyle = '#EADBBE';
  ctx.beginPath();
  ctx.ellipse(X + face * 0.6 * k, hy + 0.6 * k, 6 * k, 4.8 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const s of [-1, 1]) {
    const ex = X + face * 0.6 * k + s * 2.7 * k;
    ctx.fillStyle = '#F2B53A';
    ctx.beginPath();
    ctx.arc(ex, hy, 2.4 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2A1A10';
    ctx.beginPath();
    ctx.arc(ex + face * 0.5 * k, hy, 1.2 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#4A3A28';
  ctx.beginPath();
  ctx.moveTo(X + face * 0.6 * k - 1.2 * k, hy + 2.2 * k);
  ctx.lineTo(X + face * 0.6 * k + 1.2 * k, hy + 2.2 * k);
  ctx.lineTo(X + face * 0.6 * k, hy + 4.4 * k);
  ctx.closePath();
  ctx.fill();
  sprig(ctx, X, hy - 6.5 * k, k);
  slashes(ctx, X + face * 8 * k, Y, face, k, p.claw);
}

/** The griffon, side on, on the wing: an eagle's white head, hooked yellow beak and talons, a lion's golden body and
 * tufted tail, and great brown wings beating over its back. */
function drawGriffon(v: DrawView, p: FormPose, face: number): void {
  const { ctx, px, py } = v;
  const k = v.zoom;
  shadow(v, p, 11);
  const X = px(p.x, p.y);
  const Y = py(p.x, p.y, p.z + 16) + Math.sin(p.now * 4) * 1.5 * k;
  const flap = Math.sin(p.now * 10);
  const f = face;
  // A wing: long feathers fanning up and back from the shoulder, beating; the top one catches the light.
  const wing = (dx: number, dark: string, mid: string, lit: string): void => {
    const sx = X + f * (2 + dx) * k;
    const sy = Y - 5 * k;
    const base = -Math.PI / 2 - f * (0.55 + flap * 0.35);
    for (let i = 3; i >= 0; i--) {
      const a = base - f * i * 0.28;
      const len = (17 - i * 2.4) * k;
      ctx.fillStyle = i === 0 ? lit : i % 2 ? dark : mid;
      ctx.beginPath();
      ctx.ellipse(
        sx + Math.cos(a) * len * 0.5,
        sy + Math.sin(a) * len * 0.5,
        len * 0.5,
        2.8 * k,
        a,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 4 * k, 3 * k, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  // The far wing behind everything.
  wing(4, '#5A3C1C', '#6E4A24', '#86603A');
  // Hind legs and the tail with its tuft.
  const step = Math.sin(p.ph) * p.gait * 2 * k;
  ctx.strokeStyle = '#A8762E';
  ctx.lineWidth = 2.6 * k;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(X - f * (7 + s) * k, Y + 3 * k);
    ctx.lineTo(X - f * (8 + s) * k + s * step, Y + 9 * k);
    ctx.stroke();
  }
  ctx.strokeStyle = '#B5843A';
  ctx.lineWidth = 1.6 * k;
  ctx.beginPath();
  ctx.moveTo(X - f * 12 * k, Y);
  ctx.quadraticCurveTo(X - f * 20 * k, Y - 2 * k, X - f * 19 * k, Y - 9 * k);
  ctx.stroke();
  ctx.fillStyle = '#7A5424';
  ctx.beginPath();
  ctx.ellipse(X - f * 19 * k, Y - 10 * k, 2 * k, 2.6 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  // The lion's body.
  blob(ctx, X - f * 2 * k, Y + 1 * k, 12 * k, 6.5 * k, 0, '#A8762E', '#C8963E', '#E2B868');
  // The eagle's front: talons, a white chest and head, the beak.
  ctx.strokeStyle = '#E8B32A';
  ctx.lineWidth = 1.8 * k;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(X + f * (6 + s) * k, Y + 3 * k);
    ctx.lineTo(X + f * (7 + s) * k - s * step, Y + 9 * k);
    ctx.stroke();
  }
  blob(ctx, X + f * 8 * k, Y - 2 * k, 6 * k, 6 * k, 0, '#CFC8B8', '#ECE6D8', '#FFFFFF');
  const hx = X + f * 12 * k;
  const hy = Y - 9 * k;
  blob(ctx, hx, hy, 5 * k, 4.6 * k, 0, '#CFC8B8', '#ECE6D8', '#FFFFFF');
  ctx.fillStyle = '#E8B32A';
  ctx.beginPath();
  ctx.moveTo(hx + f * 3.5 * k, hy - 1.5 * k);
  ctx.quadraticCurveTo(hx + f * 9 * k, hy - 1 * k, hx + f * 7 * k, hy + 3 * k);
  ctx.lineTo(hx + f * 3.5 * k, hy + 1.5 * k);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2A1A10';
  ctx.beginPath();
  ctx.arc(hx + f * 2 * k, hy - 1.2 * k, 1 * k, 0, Math.PI * 2);
  ctx.fill();
  sprig(ctx, hx - f * 1 * k, hy - 5 * k, k);
  // The near wing over the back.
  wing(0, '#6E4A24', '#8A5E28', '#A87838');
  slashes(ctx, X + f * 14 * k, Y + 2 * k, f, k, p.claw);
}

/** The bear, side on, on all fours: big and brown, a hump at the shoulders, round ears, a pale muzzle. Clawing, the
 * front paw comes up. */
function drawBear(v: DrawView, p: FormPose, face: number): void {
  const { ctx, px, py } = v;
  const k = v.zoom;
  shadow(v, p, 12);
  const X = px(p.x, p.y);
  const G = py(p.x, p.y, p.z);
  const f = face;
  const step = Math.sin(p.ph) * p.gait * 3 * k;
  const paw = p.claw > 0 ? Math.sin(Math.min(1, p.claw / 0.3) * Math.PI) * 7 * k : 0;
  // Far legs, then the near ones in front of the body.
  const leg = (lx: number, off: number, up: number, dark: boolean): void => {
    ctx.fillStyle = dark ? '#4A3220' : '#5A3D25';
    ctx.beginPath();
    ctx.ellipse(lx + off, G - 5 * k - up, 3.6 * k, 5.5 * k, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  leg(X - f * 9 * k, step, 0, true);
  leg(X + f * 9 * k, -step, paw, true);
  // Body and shoulder hump.
  blob(ctx, X, G - 14 * k, 15 * k, 9.5 * k, 0, '#4E3420', '#6B4A2E', '#8A6440');
  blob(ctx, X + f * 5 * k, G - 20 * k, 8 * k, 5 * k, 0, '#4E3420', '#6B4A2E', '#8A6440');
  leg(X - f * 6 * k, -step, 0, false);
  leg(X + f * 11 * k, step, paw * 1.4, false);
  // The head: ears, the head, the muzzle, nose and eye.
  const hx = X + f * 15 * k;
  const hy = G - 19 * k;
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#4E3420';
    ctx.beginPath();
    ctx.arc(hx + s * 3.2 * k - f * 1 * k, hy - 5.5 * k, 2.2 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  blob(ctx, hx, hy, 7 * k, 6.2 * k, 0, '#4E3420', '#6B4A2E', '#8A6440');
  ctx.fillStyle = '#A6845C';
  ctx.beginPath();
  ctx.ellipse(hx + f * 5 * k, hy + 2 * k, 4 * k, 3 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2A1A10';
  ctx.beginPath();
  ctx.ellipse(hx + f * 8 * k, hy + 1 * k, 1.5 * k, 1.1 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx + f * 2.5 * k, hy - 1.5 * k, 1 * k, 0, Math.PI * 2);
  ctx.fill();
  sprig(ctx, hx - f * 1 * k, hy - 7 * k, k);
  slashes(ctx, X + f * 20 * k, G - 10 * k, f, k, p.claw);
}
