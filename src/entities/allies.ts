/**
 * Allies called up to fight beside the figure, the kid's: in Gigantis's throne
 * room the warlock calls merlocks, fish-men with great bone blades, up out of a
 * puddle of sea; and once the Forgotten One's bones are yours, they raise a
 * ghost and a skeleton of their own out of the ground in any fight; and the
 * necromancer, freed from the Heron's orb, raises his skeleton hamster, little
 * and quick and very hard to put down. Each goes for the nearest foe and hits it
 * for 1: a merlock chops, the skeleton slashes and the hamster bites close in,
 * the ghost keeps off and sends a wisp. With nothing to fight they
 * keep near the figure; the raised ones crumble back after a few quiet seconds.
 * Hurt to none, one goes back where it came from. The game finds what they
 * fight, and says what hurts them.
 */

import { clamp } from '../core/math';
import { ontoFloor } from '../world/tower';
import type { DrawView, Entity, Layer, World } from './entity';
import type { PalTarget } from './pals';
import { groundZ, walkable, walkStep } from './walker';

/** How far one called up by the staff may be left behind before it is beside the figure again. */
export const STAFF_FAR = 160;

export type AllyKind =
  | 'merlock'
  | 'ghost'
  | 'skeleton'
  | 'hamster'
  | 'vampire'
  | 'archer'
  | 'mage'
  | 'bighamster'
  | 'gorebeast'
  | 'terrier'
  | 'patches'
  | 'frostspider'
  | 'decoy'
  | 'golem';

/** Hit points, walking speed, reach and how often it hits, and how far off a ranged one keeps. */
export type AllySpec = {
  hp: number;
  speed: number;
  reach: number;
  every: number;
  keep: number;
  /** How hard each hit is, if not ALLY_HIT. */
  hit?: number;
  /** Drawn this much bigger. */
  scale?: number;
};

export const ALLY: Readonly<Record<AllyKind, AllySpec>> = {
  merlock: { hp: 3, speed: 80, reach: 22, every: 1.2, keep: 0 },
  skeleton: { hp: 3, speed: 72, reach: 24, every: 1.3, keep: 0 },
  ghost: { hp: 2, speed: 60, reach: 110, every: 2.4, keep: 80 },
  // The kid's skeleton hamster: only 1 a bite, but it takes twelve hits to put down.
  hamster: { hp: 12, speed: 96, reach: 16, every: 1, keep: 0 },
  // Summoned with Tomb Island's staff: quicker than a skeleton, and a bite as often.
  vampire: { hp: 4, speed: 96, reach: 22, every: 1, keep: 0 },
  // New Dimensions' Necromancer's (data/necromancer.ts): a skeleton archer and a skeleton mage that keep back and
  // shoot, his giant skeleton hamster to soak the blows (the kid's: the companion's hamster, but huge), and the
  // Gorebeast, a great red brute that hits for 2.
  archer: { hp: 2, speed: 70, reach: 120, every: 1.6, keep: 90 },
  mage: { hp: 2, speed: 64, reach: 130, every: 2, keep: 100 },
  bighamster: { hp: 20, speed: 72, reach: 24, every: 1.2, keep: 0, scale: 2 },
  gorebeast: { hp: 25, speed: 58, reach: 32, every: 1.6, keep: 0, hit: 2, scale: 1 },
  // The Witch Doctor's (data/witchdoctor.ts), the owner's design: Bloodrot Terriers that bite and keep things off
  // her, Patches the patchwork-quilt teddy bear who is all distraction and little bite, and frost spiders that slow.
  terrier: { hp: 4, speed: 115, reach: 18, every: 0.9, keep: 0 },
  patches: { hp: 30, speed: 62, reach: 28, every: 2, keep: 0 },
  frostspider: { hp: 1, speed: 125, reach: 16, every: 1, keep: 0 },
  // The Mage's decoys (data/mage.ts), left behind by Blink: a shimmering violet likeness, a boring little poke.
  decoy: { hp: 2, speed: 60, reach: 20, every: 1.4, keep: 0, hit: 1 },
  // The Druid's Ground Golem (data/druid.ts), the kid's: a great slow lump of mossy stone that stomps for 2. The game
  // gives him more hits by level (golemHits) as he comes up.
  golem: { hp: 20, speed: 50, reach: 30, every: 1.8, keep: 0, hit: 2 },
};
/** It goes for foes this near it, and each hit is this hard. */
export const ALLY_SEEK = 240;
export const ALLY_HIT = 1;
/** Seconds to come up, and to go back. */
export const ALLY_RISE = 0.7;
export const ALLY_SINK = 0.6;
/** Blinking this long after a hit. */
export const ALLY_INVULN = 1;
/** A raised ghost or skeleton with nothing to fight this long crumbles back. */
export const ALLY_IDLE = 6;
/** Seconds a ghost's wisp takes to reach what it was sent at. */
export const WISP_T = 0.3;

export type Ally = {
  kind: AllyKind;
  x: number;
  y: number;
  h: number;
  hp: number;
  state: 'rise' | 'fight' | 'sink' | 'gone';
  t: number;
  cd: number;
  invuln: number;
  ph: number;
  /** Seconds since its last hit began, for the hit's look. */
  hitT: number;
  /** Seconds with nothing to fight. */
  idle: number;
  /** Seconds it has been making no way to where it is going. */
  stuck: number;
  /** Seconds with nothing to fight before it goes back down: ALLY_IDLE, or longer for one summoned with the staff. */
  idleMax: number;
  /** Gone after this long, whatever it is doing (a Mage's decoys); else Infinity. */
  life: number;
  /** Summoned with Tomb Island's staff (data/merchant16.ts STAFF16). */
  staff: boolean;
  /** A ghost's wisp on its way: from where to where, and how far along. */
  wisp: { x: number; y: number; tx: number; ty: number; t: number } | null;
};

export class Allies implements Entity {
  readonly list: Ally[] = [];
  /** What it can fight, nearest, within reach of a point; the game knows. */
  findTarget: ((x: number, y: number, range: number) => PalTarget | null) | null = null;
  /** It hit something, and what. */
  onHit: ((a: Ally, t: PalTarget) => void) | null = null;
  /** It was hurt; out says it went back where it came from. */
  onHurt: ((a: Ally, out: boolean) => void) | null = null;

  /** One called up out of the floor at a point. */
  call(x: number, y: number, kind: AllyKind = 'merlock', staff = false, idleMax = ALLY_IDLE): Ally {
    // Called up beside a figure at the wall, out past the floor, it could never take a step.
    const at = ontoFloor(x, y);
    const a: Ally = {
      kind,
      x: at.x,
      y: at.y,
      h: Math.PI / 4,
      hp: ALLY[kind].hp,
      state: 'rise',
      t: 0,
      cd: 0.4,
      invuln: 0,
      ph: this.list.length * 1.7,
      hitT: 9,
      idle: 0,
      stuck: 0,
      idleMax,
      life: Infinity,
      staff,
      wisp: null,
    };
    this.list.push(a);
    return a;
  }

  /** How many are up and fighting, or on their way, of one kind or of any. */
  count(kind?: AllyKind): number {
    return this.list.filter(
      (a) => (a.state === 'rise' || a.state === 'fight') && (!kind || a.kind === kind),
    ).length;
  }

  /** Every one gone at once, as a fight ends or the figure leaves. */
  clear(): void {
    this.list.length = 0;
  }

  /** Gone at once, as a class of New Dimensions is changed: its own, which stay up until beaten, and its frost spiders.
   * What a companion raised stays. */
  clearClass(): void {
    const stay = this.list.filter((a) => a.idleMax !== Infinity && a.kind !== 'frostspider');
    this.list.splice(0, this.list.length, ...stay);
  }

  /** A hit on one. Returns whether it hurt. */
  hurt(a: Ally): boolean {
    if (a.state !== 'fight' || a.invuln > 0) return false;
    a.hp--;
    a.invuln = ALLY_INVULN;
    if (a.hp <= 0) {
      a.state = 'sink';
      a.t = 0;
    }
    this.onHurt?.(a, a.hp <= 0);
    return true;
  }

  update(dt: number, w: World): void {
    const f = w.figure;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const a = this.list[i];
      // The blow that wins the room clears the list in the middle of this loop.
      if (!a) continue;
      a.t += dt;
      a.ph += dt;
      a.hitT += dt;
      a.invuln = Math.max(0, a.invuln - dt);
      if (a.wisp) {
        a.wisp.t += dt;
        if (a.wisp.t >= WISP_T) a.wisp = null;
      }
      if (a.state === 'rise') {
        if (a.t >= ALLY_RISE) {
          a.state = 'fight';
          a.t = 0;
        }
        continue;
      }
      if (a.state === 'sink') {
        if (a.t >= ALLY_SINK) this.list.splice(i, 1);
        continue;
      }
      if (a.state !== 'fight') continue;
      a.life -= dt;
      if (a.life <= 0) {
        a.state = 'sink';
        a.t = 0;
        continue;
      }
      const s = ALLY[a.kind];
      a.cd -= dt;
      let tg = this.findTarget?.(a.x, a.y, ALLY_SEEK) ?? null;
      // One the staff called up, left behind (a wall in the maze, a passage), and with nothing to fight or no way to it:
      // beside the figure again, on ground it can stand on.
      if (f && a.staff && Math.hypot(f.x - a.x, f.y - a.y) > STAFF_FAR && (!tg || a.stuck > 1)) {
        const spot = [0, 1, 2, 3, 4, 5, 6, 7]
          .map((k) => (i * 2.4 + (k * Math.PI) / 4) % (Math.PI * 2))
          .map((h) => ({ x: f.x + Math.cos(h) * 6, y: f.y + Math.sin(h) * 6 }))
          .find((p) => walkable(p.x, p.y, 99));
        a.x = spot?.x ?? f.x;
        a.y = spot?.y ?? f.y;
        a.stuck = 0;
        tg = this.findTarget?.(a.x, a.y, ALLY_SEEK) ?? null;
      }
      if (tg) a.idle = 0;
      else {
        a.idle += dt;
        if (a.kind !== 'merlock' && a.idle >= a.idleMax) {
          a.state = 'sink';
          a.t = 0;
          continue;
        }
      }
      // With nothing to fight, each keeps its own place round the figure, so they do not stand in one heap.
      const tx = tg ? tg.x : f ? f.x + Math.cos(i * 2.4) * 14 : a.x;
      const ty = tg ? tg.y : f ? f.y + Math.sin(i * 2.4) * 14 : a.y;
      const want = tg ? s.keep || s.reach * 0.8 : 36;
      const dx = tx - a.x;
      const dy = ty - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.5) a.h = Math.atan2(dy, dx);
      if (d > want) {
        const st = Math.min(d - want, s.speed * dt);
        const went = walkStep(a, (dx / d) * st, (dy / d) * st, 99);
        a.stuck = went < st * 0.3 ? a.stuck + dt : 0;
      } else a.stuck = 0;
      if (tg && d <= s.reach && a.cd <= 0) {
        a.cd = s.every;
        a.hitT = 0;
        tg.hit(s.hit ?? ALLY_HIT);
        if (s.keep > 0) a.wisp = { x: a.x, y: a.y, tx: tg.x, ty: tg.y, t: 0 };
        this.onHit?.(a, tg);
      }
    }
  }

  /** The ghosts' wisps, over everyone. */
  draw(v: DrawView, layer: Layer): void {
    if (layer !== 'air') return;
    const { ctx, px, py } = v;
    const Z = v.zoom;
    for (const a of this.list) {
      const q = a.wisp;
      if (!q) continue;
      const k = clamp(q.t / WISP_T, 0, 1);
      const x = q.x + (q.tx - q.x) * k;
      const y = q.y + (q.ty - q.y) * k;
      const z = 16 + groundZ(q.x, q.y) * (1 - k) + groundZ(q.tx, q.ty) * k;
      ctx.fillStyle =
        a.kind === 'mage'
          ? 'rgba(190,140,255,.4)'
          : a.kind === 'archer'
            ? 'rgba(235,225,200,.3)'
            : 'rgba(150,255,190,.35)';
      ctx.beginPath();
      ctx.arc(px(x, y), py(x, y, z), 7 * Z, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = a.kind === 'mage' ? '#E8D8FF' : a.kind === 'archer' ? '#F4EEDC' : '#D8FFE6';
      ctx.beginPath();
      ctx.arc(px(x, y), py(x, y, z), 3 * Z, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** One ally, at its feet and up on what it stands on, for the game's sorted actors. */
  drawBody(v: DrawView, a: Ally): void {
    v.ctx.save();
    v.ctx.translate(0, -groundZ(a.x, a.y) * v.zoom);
    this.drawStood(v, a);
    v.ctx.restore();
  }

  private drawStood(v: DrawView, a: Ally): void {
    const { ctx, px, py, T } = v;
    const k = v.zoom;
    const sx = px(a.x, a.y);
    let base = py(a.x, a.y);
    const up =
      a.state === 'rise'
        ? clamp(a.t / ALLY_RISE, 0, 1)
        : a.state === 'sink'
          ? 1 - clamp(a.t / ALLY_SINK, 0, 1)
          : 1;
    // The puddle a merlock stands in, or the green-lit crack the raised come out of, as they come and go.
    const clip = up < 1 && a.kind !== 'ghost';
    if (up < 1) {
      ctx.fillStyle = a.kind === 'merlock' ? 'rgba(80,170,200,.55)' : 'rgba(110,240,160,.45)';
      v.isoEllipse(a.x, a.y, 12);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      v.isoEllipse(a.x, a.y, 7);
      ctx.fill();
    }
    if (clip) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx - 30 * k, base - 50 * k, 60 * k, 50 * k);
      ctx.clip();
      base += (1 - up) * 26 * k;
    }
    if (a.kind !== 'merlock') {
      // A green ring at its feet: it is on your side.
      ctx.strokeStyle = 'rgba(124,240,168,.7)';
      ctx.lineWidth = 1.4 * k;
      v.isoEllipse(a.x, a.y, 9);
      ctx.stroke();
    }
    if (a.invuln > 0 && Math.sin(T * 30) > 0) ctx.globalAlpha = 0.5;
    if (a.kind === 'ghost') ctx.globalAlpha *= up;
    const face = Math.cos(a.h) - Math.sin(a.h) >= 0 ? 1 : -1;
    const stride = a.state === 'fight' ? Math.sin(a.ph * 9) * 2 * k : 0;
    if (a.kind === 'merlock') drawMerlock(v, a, sx, base, k, face, stride);
    else if (a.kind === 'skeleton') drawSkeleton(v, a, sx, base, k, face, stride);
    else if (a.kind === 'vampire') drawVampire(v, a, sx, base, k, face, stride);
    else if (a.kind === 'hamster') drawHamster(v, a, sx, base, k, face, stride);
    else if (a.kind === 'bighamster') drawHamster(v, a, sx, base, k * 2, face, stride);
    else if (a.kind === 'archer' || a.kind === 'mage') {
      drawSkeleton(v, a, sx, base, k, face, stride);
      drawCaster(v, a.kind, sx, base, k, face);
    } else if (a.kind === 'gorebeast') drawGorebeast(v, a, sx, base, k, stride);
    else if (a.kind === 'terrier') drawTerrier(v, a, sx, base, k, face, stride);
    else if (a.kind === 'patches') drawPatches(v, a, sx, base, k, stride);
    else if (a.kind === 'frostspider') drawFrostSpider(v, sx, base, k, stride);
    else if (a.kind === 'decoy') drawDecoy(v, a, sx, base, k, stride);
    else if (a.kind === 'golem') drawGolem(v, a, sx, base, k, face, stride);
    else drawGhost(v, a, sx, base, k, face);
    ctx.globalAlpha = 1;
    if (clip) ctx.restore();
  }
}

/**
 * A merlock, as the kid's picture of one: a hunched green fish-man, yellow down the front, with a huge round head
 * that is mostly mouth (rows of teeth, a red tongue), one big red eye, long red spines fanning back off its crown,
 * red hands and feet, and a great serrated blade of bone held up over its head, which it brings down as it hits.
 */
function drawMerlock(
  v: DrawView,
  a: Ally,
  sx: number,
  base: number,
  k: number,
  face: number,
  stride: number,
): void {
  const { ctx, T } = v;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Legs, bent, with red feet.
  for (const side of [-1, 1]) {
    const fx = sx + side * 2.6 * k + stride * side;
    ctx.strokeStyle = '#C8D24A';
    ctx.lineWidth = 2.4 * k;
    ctx.beginPath();
    ctx.moveTo(sx + side * 1.6 * k, base - 8 * k);
    ctx.lineTo(sx + side * 3.4 * k, base - 4 * k);
    ctx.lineTo(fx, base - 0.8 * k);
    ctx.stroke();
    ctx.fillStyle = '#D8322A';
    ctx.beginPath();
    ctx.ellipse(fx + face * 0.8 * k, base - 0.4 * k, 1.9 * k, 1 * k, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // The body, hunched forward, green with a yellow front.
  const bx = sx + face * 0.6 * k;
  ctx.fillStyle = '#5FAE3A';
  ctx.beginPath();
  ctx.ellipse(bx, base - 12 * k, 4.6 * k, 5.4 * k, face * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#D9DE5C';
  ctx.beginPath();
  ctx.ellipse(bx + face * 1.4 * k, base - 11.4 * k, 2.4 * k, 4 * k, face * 0.25, 0, Math.PI * 2);
  ctx.fill();
  // The back arm, with a red hand.
  ctx.strokeStyle = '#5FAE3A';
  ctx.lineWidth = 1.8 * k;
  ctx.beginPath();
  ctx.moveTo(bx - face * 2.6 * k, base - 14 * k);
  ctx.lineTo(bx - face * 3.6 * k, base - 8.6 * k);
  ctx.stroke();
  ctx.fillStyle = '#D8322A';
  ctx.beginPath();
  ctx.arc(bx - face * 3.8 * k, base - 8 * k, 1.3 * k, 0, Math.PI * 2);
  ctx.fill();
  // Red spines fanning back off the crown, swaying.
  const hx = sx + face * 2.4 * k;
  const hy = base - 22 * k;
  const sway = Math.sin(T * 5 + a.ph) * 0.6 * k;
  ctx.strokeStyle = '#D8442E';
  ctx.lineWidth = 1.3 * k;
  for (const [ox, oy, len] of [
    [-3, -3, 7],
    [-1, -4.4, 8.5],
    [1.2, -4.6, 8],
    [3, -3.8, 6.5],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(hx + face * ox * k, hy + oy * k);
    ctx.lineTo(hx + face * (ox - 3.2) * k + sway, hy + (oy - len) * k);
    ctx.stroke();
  }
  // The head: big and round, yellow-green, mostly mouth.
  ctx.fillStyle = '#B9D046';
  ctx.beginPath();
  ctx.ellipse(hx, hy, 6 * k, 5.4 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5FAE3A';
  ctx.beginPath();
  ctx.ellipse(hx - face * 2.2 * k, hy - 2.4 * k, 3 * k, 2.2 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  const open = a.hitT < 0.3 ? 1.2 : 0.6 + Math.sin(T * 3 + a.ph) * 0.15;
  const mx = hx + face * 2.4 * k;
  const my = hy + 1.6 * k;
  ctx.fillStyle = '#7A1A1E';
  ctx.beginPath();
  ctx.ellipse(mx, my, 3.6 * k, 2.4 * k * open, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E2544E';
  ctx.beginPath();
  ctx.ellipse(mx - face * 0.6 * k, my + 1 * k * open, 1.8 * k, 1 * k * open, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  for (let i = -3; i <= 3; i++) {
    const tx = mx + i * 0.95 * k;
    const ty = my - 2.4 * k * open;
    const by = my + 2.4 * k * open;
    ctx.beginPath();
    ctx.moveTo(tx - 0.5 * k, ty);
    ctx.lineTo(tx, ty + 1.3 * k);
    ctx.lineTo(tx + 0.5 * k, ty);
    ctx.moveTo(tx - 0.5 * k, by);
    ctx.lineTo(tx, by - 1.2 * k);
    ctx.lineTo(tx + 0.5 * k, by);
    ctx.fill();
  }
  // One big red eye.
  const ex = hx + face * 0.6 * k;
  const ey = hy - 2.6 * k;
  ctx.fillStyle = '#FFF4D6';
  ctx.beginPath();
  ctx.arc(ex, ey, 2 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#D8322A';
  ctx.beginPath();
  ctx.arc(ex + face * 0.3 * k, ey, 1.35 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1E2227';
  ctx.beginPath();
  ctx.arc(ex + face * 0.5 * k, ey, 0.55 * k, 0, Math.PI * 2);
  ctx.fill();
  // The great bone blade, held up over its head and brought down as it hits.
  const swing = a.hitT < 0.25 ? Math.sin((a.hitT / 0.25) * Math.PI) : 0;
  const gx = bx + face * 4 * k;
  const gy = base - 15 * k;
  const ang = -Math.PI / 2 + face * (0.35 + swing * 1.5);
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const nx = -uy * face;
  const ny = ux * face;
  ctx.strokeStyle = '#3A3026';
  ctx.lineWidth = 1.5 * k;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(gx + ux * 9 * k, gy + uy * 9 * k);
  ctx.stroke();
  ctx.fillStyle = '#D8322A';
  ctx.beginPath();
  ctx.arc(gx, gy, 1.4 * k, 0, Math.PI * 2);
  ctx.fill();
  const b0x = gx + ux * 8 * k;
  const b0y = gy + uy * 8 * k;
  const len = 16 * k;
  const wide = 5.2 * k;
  ctx.fillStyle = '#9DB4C4';
  ctx.strokeStyle = '#4E6474';
  ctx.lineWidth = 0.8 * k;
  ctx.beginPath();
  ctx.moveTo(b0x, b0y);
  ctx.lineTo(b0x + ux * len, b0y + uy * len);
  ctx.quadraticCurveTo(
    b0x + ux * len * 1.05 + nx * wide,
    b0y + uy * len * 1.05 + ny * wide,
    b0x + ux * len * 0.7 + nx * wide,
    b0y + uy * len * 0.7 + ny * wide,
  );
  // Its toothed edge, back down to the grip.
  for (let i = 6; i >= 0; i--) {
    const f = (i / 6) * 0.7;
    const tooth = i % 2 ? 2 * k : 0;
    ctx.lineTo(b0x + ux * len * f + nx * (wide + tooth), b0y + uy * len * f + ny * (wide + tooth));
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** A raised skeleton on your side: pale bones with a green glint in its eyes, and a sword it swings down. */
/**
 * The skeleton hamster: a little round ribcage on four short legs, a big round skull with two round ears, green
 * light in its eye and two long front teeth, and a thin tail of bones. It lunges forward as it bites.
 */
function drawHamster(
  v: DrawView,
  a: Ally,
  sx: number,
  base: number,
  k0: number,
  face: number,
  stride: number,
): void {
  const { ctx, T } = v;
  const k = k0 * 1.45;
  const bone = '#EDE8DA';
  const line = '#9E9684';
  const x = sx + (a.hitT < 0.25 ? face * 3 * k : 0);
  const hop = Math.abs(stride) * 0.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The tail, a curl of little bones behind.
  ctx.fillStyle = bone;
  for (let i = 0; i < 5; i++) {
    const tx = x - face * (8 + i * 2.2) * k;
    const ty = base - (5 + Math.sin(T * 6 + i) * 0.8 + i * 0.6) * k;
    ctx.beginPath();
    ctx.arc(tx, ty, (1.2 - i * 0.12) * k, 0, Math.PI * 2);
    ctx.fill();
  }
  // Four short legs, scurrying.
  ctx.strokeStyle = bone;
  ctx.lineWidth = 1.3 * k;
  for (const [lx, s] of [
    [-4, 1],
    [-2, -1],
    [3, 1],
    [5, -1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x + face * lx * k, base - 4 * k);
    ctx.lineTo(x + face * (lx + s * stride * 0.4) * k, base);
    ctx.stroke();
  }
  // The ribcage: a round body, ribs across it.
  ctx.fillStyle = bone;
  ctx.beginPath();
  ctx.ellipse(x, base - 7 * k - hop, 7 * k, 5 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.8 * k;
  for (const r of [-3, 0, 3]) {
    ctx.beginPath();
    ctx.moveTo(x + r * k, base - 11 * k - hop);
    ctx.lineTo(x + r * k, base - 3 * k - hop);
    ctx.stroke();
  }
  // The skull, ears, eye and teeth.
  const hx = x + face * 7 * k;
  const hy = base - 10 * k - hop;
  ctx.fillStyle = bone;
  ctx.beginPath();
  ctx.arc(hx, hy, 4.4 * k, 0, Math.PI * 2);
  ctx.fill();
  for (const e of [-1.6, 1.6]) {
    ctx.beginPath();
    ctx.arc(hx + e * k - face * 0.8 * k, hy - 4.4 * k, 1.8 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#1E2A22';
  ctx.beginPath();
  ctx.arc(hx + face * 1.2 * k, hy - 0.8 * k, 1.5 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8CFFA8';
  ctx.beginPath();
  ctx.arc(hx + face * 1.2 * k, hy - 0.8 * k, 0.7 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.5 * k;
  for (const t of [0, 1.3]) {
    ctx.beginPath();
    ctx.rect(hx + face * (3 + t) * k - 0.6 * k, hy + 2.4 * k, 1.2 * k, 2.8 * k);
    ctx.fill();
    ctx.stroke();
  }
}

/** A vampire on your side: Dracula's cape, black outside and red within, his high collar, pale face and fangs. */
function drawVampire(
  v: DrawView,
  a: Ally,
  sx: number,
  base: number,
  k: number,
  face: number,
  stride: number,
): void {
  const { ctx } = v;
  const spread = a.hitT < 0.3 ? 3 : 0;
  for (const [c, w] of [
    ['#100D14', 9 + spread],
    ['#8E1626', 7 + spread],
  ] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(sx - 4.5 * k, base - 19 * k);
    ctx.lineTo(sx + 4.5 * k, base - 19 * k);
    ctx.lineTo(sx + w * k, base - 0.5 * k);
    ctx.lineTo(sx - w * k, base - 0.5 * k);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#1E1A24';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.2 * k;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx + side * 2 * k, base - 9 * k);
    ctx.lineTo(sx + side * 2 * k + stride * side, base);
    ctx.stroke();
  }
  ctx.fillStyle = '#1E1A24';
  ctx.fillRect(sx - 4 * k, base - 19 * k, 8 * k, 10 * k);
  ctx.fillStyle = '#EDE8EE';
  ctx.beginPath();
  ctx.moveTo(sx - 1.8 * k, base - 19 * k);
  ctx.lineTo(sx + 1.8 * k, base - 19 * k);
  ctx.lineTo(sx, base - 13 * k);
  ctx.closePath();
  ctx.fill();
  // An arm out, clawing as it strikes.
  ctx.strokeStyle = '#1E1A24';
  ctx.lineWidth = 2 * k;
  const reach = a.hitT < 0.3 ? 9 : 5;
  ctx.beginPath();
  ctx.moveTo(sx + face * 3 * k, base - 17 * k);
  ctx.lineTo(sx + face * reach * k, base - 15 * k);
  ctx.stroke();
  const hy = base - 23 * k;
  // The collar behind the head.
  ctx.fillStyle = '#8E1626';
  ctx.beginPath();
  ctx.moveTo(sx - 3 * k, base - 19 * k);
  ctx.lineTo(sx - 6.5 * k, hy - 5 * k);
  ctx.lineTo(sx, hy + 1 * k);
  ctx.lineTo(sx + 6.5 * k, hy - 5 * k);
  ctx.lineTo(sx + 3 * k, base - 19 * k);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#E6E1EA';
  ctx.beginPath();
  ctx.arc(sx, hy, 3.8 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#15121A';
  ctx.beginPath();
  ctx.arc(sx, hy - 1 * k, 3.8 * k, Math.PI, Math.PI * 2);
  ctx.lineTo(sx, hy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#D21E2A';
  for (const e of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sx + face * 0.8 * k + e * 1.4 * k, hy + 0.3 * k, 0.8 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#FFFFFF';
  for (const e of [-1, 1]) {
    const fx = sx + face * 0.5 * k + e * 0.8 * k;
    ctx.beginPath();
    ctx.moveTo(fx - 0.4 * k, hy + 2.2 * k);
    ctx.lineTo(fx + 0.4 * k, hy + 2.2 * k);
    ctx.lineTo(fx, hy + 3.4 * k);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSkeleton(
  v: DrawView,
  a: Ally,
  sx: number,
  base: number,
  k: number,
  face: number,
  stride: number,
): void {
  const { ctx } = v;
  const bone = '#DDEFE0';
  ctx.strokeStyle = bone;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.8 * k;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx + side * 2 * k, base - 10 * k);
    ctx.lineTo(sx + side * 2 * k + stride * side, base);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(sx, base - 10 * k);
  ctx.lineTo(sx, base - 20 * k);
  ctx.stroke();
  ctx.lineWidth = 1.3 * k;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(
      sx,
      base - 13.5 * k - i * 2.3 * k,
      (3.8 - i * 0.4) * k,
      1.1 * k,
      0,
      Math.PI,
      Math.PI * 2,
    );
    ctx.stroke();
  }
  const hy = base - 24 * k;
  ctx.fillStyle = bone;
  ctx.beginPath();
  ctx.arc(sx, hy, 4 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(sx - 2.3 * k, hy + 2.5 * k, 4.6 * k, 2.2 * k);
  ctx.fillStyle = '#5BE08E';
  for (const e of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sx + face * 0.8 * k + e * 1.5 * k, hy - 0.2 * k, 1 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  // Its sword: up, then down as it slashes.
  const sw = a.hitT < 0.3 ? 0.2 : -1.1;
  const hx = sx + face * 4.5 * k;
  const hyy = base - 15 * k;
  ctx.strokeStyle = '#B9C2C8';
  ctx.lineWidth = 1.8 * k;
  ctx.beginPath();
  ctx.moveTo(hx, hyy);
  ctx.lineTo(hx + Math.cos(sw) * 12 * k * face, hyy + Math.sin(sw) * 12 * k);
  ctx.stroke();
}

/** A raised ghost on your side: a pale green sheet with a wavy hem, bobbing, with green eyes. */
function drawGhost(v: DrawView, a: Ally, sx: number, base: number, k: number, face: number): void {
  const { ctx, T } = v;
  const bob = Math.sin(T * 3 + a.ph) * 2 * k;
  const top = base - 30 * k + bob;
  const bottom = base - 8 * k + bob;
  ctx.fillStyle = 'rgba(214,255,228,.85)';
  ctx.beginPath();
  ctx.moveTo(sx - 7 * k, bottom);
  ctx.lineTo(sx - 7 * k, top + 7 * k);
  ctx.arc(sx, top + 7 * k, 7 * k, Math.PI, 0);
  ctx.lineTo(sx + 7 * k, bottom);
  for (let i = 1; i <= 4; i++) {
    const hx = sx + 7 * k - i * 3.5 * k;
    ctx.lineTo(hx, bottom + (i % 2 ? -3 : 0) * k + Math.sin(T * 6 + i) * k);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2E9A5E';
  for (const e of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(
      sx + face * 1.5 * k + e * 2.4 * k,
      top + 7 * k,
      1.2 * k,
      1.8 * k,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

/** The Necromancer's archer's bow, or his mage's purple hood and staff, over a skeleton. */
function drawCaster(
  v: DrawView,
  kind: 'archer' | 'mage',
  sx: number,
  base: number,
  k: number,
  face: number,
): void {
  const { ctx } = v;
  if (kind === 'archer') {
    ctx.strokeStyle = '#7A5230';
    ctx.lineWidth = 1.8 * k;
    ctx.beginPath();
    ctx.arc(sx + face * 8 * k, base - 16 * k, 8 * k, -Math.PI / 2, Math.PI / 2, face < 0);
    ctx.stroke();
    ctx.strokeStyle = '#E8E0C8';
    ctx.lineWidth = 0.8 * k;
    ctx.beginPath();
    ctx.moveTo(sx + face * 8 * k, base - 24 * k);
    ctx.lineTo(sx + face * 8 * k, base - 8 * k);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = '#5B3A8E';
  ctx.beginPath();
  ctx.moveTo(sx - 7 * k, base - 22 * k);
  ctx.quadraticCurveTo(sx, base - 38 * k, sx + 7 * k, base - 22 * k);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3A2414';
  ctx.lineWidth = 1.6 * k;
  ctx.beginPath();
  ctx.moveTo(sx + face * 9 * k, base);
  ctx.lineTo(sx + face * 9 * k, base - 28 * k);
  ctx.stroke();
  ctx.fillStyle = '#C9A2FF';
  ctx.beginPath();
  ctx.arc(sx + face * 9 * k, base - 29 * k, 2.6 * k, 0, Math.PI * 2);
  ctx.fill();
}

/** The Gorebeast: a great round red brute, all goop, with a gaping mouth, two heavy arms and drips running off it. */
function drawGorebeast(
  v: DrawView,
  a: Ally,
  sx: number,
  base: number,
  k: number,
  stride: number,
): void {
  const { ctx, T } = v;
  const swing = a.hitT < 0.3 ? Math.sin((a.hitT / 0.3) * Math.PI) : 0;
  ctx.fillStyle = 'rgba(120,10,20,.35)';
  v.isoEllipse(a.x, a.y, 22);
  ctx.fill();
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#7E1420';
    ctx.beginPath();
    ctx.ellipse(
      sx + s * 22 * k,
      base - 16 * k + (s > 0 ? swing * 8 * k : 0),
      7 * k,
      13 * k,
      s * 0.3,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.fillStyle = '#A3202E';
  ctx.beginPath();
  ctx.ellipse(sx, base - 26 * k + stride * 0.5, 20 * k, 26 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#C8394A';
  ctx.beginPath();
  ctx.ellipse(sx - 6 * k, base - 34 * k, 8 * k, 10 * k, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2A0408';
  ctx.beginPath();
  ctx.ellipse(sx, base - 22 * k, 9 * k, 6 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFE070';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sx + s * 7 * k, base - 38 * k, 2.6 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#A3202E';
  for (let i = 0; i < 3; i++) {
    const dx = (i - 1) * 12 * k;
    const drip = ((T * 0.8 + i * 0.37) % 1) * 8 * k;
    ctx.beginPath();
    ctx.ellipse(sx + dx, base - 4 * k + drip, 2 * k, 3 * k, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A Bloodrot Terrier: a scruffy little zombie dog, rot-red and bone, one ear flopped, teeth showing. */
function drawTerrier(
  v: DrawView,
  a: Ally,
  sx: number,
  base: number,
  k: number,
  face: number,
  stride: number,
): void {
  const { ctx } = v;
  const bite = a.hitT < 0.25 ? 3 * k : 0;
  ctx.strokeStyle = '#4A1E14';
  ctx.lineWidth = 2 * k;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx + s * 5 * k, base - 6 * k);
    ctx.lineTo(sx + s * 5 * k + stride * s * 0.5, base);
    ctx.stroke();
  }
  ctx.fillStyle = '#8E3A28';
  ctx.beginPath();
  ctx.ellipse(sx, base - 9 * k, 9 * k, 5 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E6DCC4';
  ctx.fillRect(sx - 4 * k, base - 12 * k, 3 * k, 2 * k);
  ctx.fillRect(sx + 1 * k, base - 11 * k, 3 * k, 2 * k);
  const hx = sx + face * (9 * k + bite);
  ctx.fillStyle = '#A3483A';
  ctx.beginPath();
  ctx.ellipse(hx, base - 13 * k, 5 * k, 4.5 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5E241A';
  ctx.beginPath();
  ctx.moveTo(hx - face * 2 * k, base - 17 * k);
  ctx.lineTo(hx - face * 5 * k, base - 12 * k);
  ctx.lineTo(hx - face * 1 * k, base - 15 * k);
  ctx.fill();
  ctx.fillStyle = '#FFE070';
  ctx.beginPath();
  ctx.arc(hx + face * 1.5 * k, base - 14 * k, 1.3 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F4EEDC';
  ctx.fillRect(hx + face * 2 * k - 0.6 * k, base - 11.5 * k, 1.2 * k, 2 * k);
}

/** Patches: a big round teddy bear sewn from a patchwork quilt, squares of colour, stitches, a button eye. */
function drawPatches(
  v: DrawView,
  a: Ally,
  sx: number,
  base: number,
  k: number,
  stride: number,
): void {
  const { ctx } = v;
  const bob = Math.sin(a.ph * 4) * 1.2 * k;
  const squares = ['#E9A23B', '#6FB3D2', '#D9637A', '#8CC26A', '#B98CE0', '#F2D16B'];
  const patch = (x: number, y: number, rx: number, ry: number, i: number): void => {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    for (let gx = -2; gx < 2; gx++)
      for (let gy = -2; gy < 2; gy++) {
        ctx.fillStyle = squares[(i + gx * 3 + gy * 5 + 12) % squares.length] ?? '#E9A23B';
        ctx.fillRect(x + gx * rx * 0.5, y + gy * ry * 0.5, rx * 0.5, ry * 0.5);
      }
    ctx.restore();
    ctx.strokeStyle = '#5A3A22';
    ctx.lineWidth = 1.4 * k;
    ctx.setLineDash([2 * k, 2 * k]);
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  for (const s of [-1, 1])
    patch(sx + s * 8 * k, base - 5 * k + (s > 0 ? stride * 0.4 : 0), 6 * k, 5 * k, s + 3);
  for (const s of [-1, 1]) patch(sx + s * 17 * k, base - 24 * k + bob, 5 * k, 8 * k, s + 1);
  patch(sx, base - 22 * k + bob, 15 * k, 17 * k, 0);
  patch(sx, base - 44 * k + bob, 12 * k, 11 * k, 2);
  for (const s of [-1, 1]) patch(sx + s * 10 * k, base - 54 * k + bob, 4.5 * k, 4.5 * k, 4);
  ctx.fillStyle = '#F5E6C8';
  ctx.beginPath();
  ctx.ellipse(sx, base - 40 * k + bob, 5.5 * k, 4 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2A1A10';
  ctx.beginPath();
  ctx.arc(sx, base - 41.5 * k + bob, 1.6 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx - 5 * k, base - 47 * k + bob, 1.8 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#C9A2FF';
  ctx.beginPath();
  ctx.arc(sx + 5 * k, base - 47 * k + bob, 2.4 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5A3A22';
  ctx.lineWidth = 0.8 * k;
  ctx.beginPath();
  ctx.moveTo(sx + 3.5 * k, base - 47 * k + bob);
  ctx.lineTo(sx + 6.5 * k, base - 47 * k + bob);
  ctx.moveTo(sx + 5 * k, base - 48.5 * k + bob);
  ctx.lineTo(sx + 5 * k, base - 45.5 * k + bob);
  ctx.stroke();
}

/** A frost spider: small, bone-white and icy blue, eight thin legs scuttling. */
function drawFrostSpider(v: DrawView, sx: number, base: number, k: number, stride: number): void {
  const { ctx } = v;
  ctx.strokeStyle = '#BFE6FF';
  ctx.lineWidth = 1.1 * k;
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) {
      const lift = (i % 2 ? stride : -stride) * 0.3;
      ctx.beginPath();
      ctx.moveTo(sx + s * 2 * k, base - 5 * k);
      ctx.lineTo(sx + s * (6 + i) * k, base - (8 - i) * k + lift);
      ctx.lineTo(sx + s * (8 + i * 1.5) * k, base);
      ctx.stroke();
    }
  ctx.fillStyle = '#E8F6FF';
  ctx.beginPath();
  ctx.ellipse(sx, base - 6 * k, 4.5 * k, 3.5 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7FC8F0';
  ctx.beginPath();
  ctx.ellipse(sx, base - 6.5 * k, 2.5 * k, 1.8 * k, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** A Mage's decoy: a shimmering violet likeness of a little robed figure, see-through and flickering. */
function drawDecoy(
  v: DrawView,
  a: Ally,
  sx: number,
  base: number,
  k: number,
  stride: number,
): void {
  const { ctx, T } = v;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * (0.45 + 0.15 * Math.sin(T * 9 + a.ph));
  ctx.fillStyle = '#8F6BFF';
  ctx.beginPath();
  ctx.moveTo(sx - 8 * k, base);
  ctx.lineTo(sx - 4 * k + stride * 0.3, base - 20 * k);
  ctx.lineTo(sx + 4 * k + stride * 0.3, base - 20 * k);
  ctx.lineTo(sx + 8 * k, base);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#D9CCFF';
  ctx.beginPath();
  ctx.arc(sx, base - 25 * k, 5 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6A4FD0';
  ctx.beginPath();
  ctx.moveTo(sx - 7 * k, base - 27 * k);
  ctx.lineTo(sx, base - 40 * k);
  ctx.lineTo(sx + 7 * k, base - 27 * k);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = was;
}

/**
 * The Druid's Ground Golem: a great lump of grey-brown stone and earth, stubby legs, heavy fists, a small head with
 * two green eyes glowing, moss and a flower on top. Flat-shaded, lit from the left. Stomping, the fists come up and
 * down.
 */
function drawGolem(
  v: DrawView,
  a: Ally,
  sx: number,
  base: number,
  k: number,
  face: number,
  stride: number,
): void {
  const { ctx } = v;
  const bob = Math.sin(a.ph * 3) * 0.8 * k;
  const stomp = a.hitT < 0.35 ? Math.sin((a.hitT / 0.35) * Math.PI) * 10 * k : 0;
  const rock = (
    x: number,
    y: number,
    rx: number,
    ry: number,
    dark: string,
    mid: string,
    lit: string,
  ): void => {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.14, y - ry * 0.08, rx * 0.82, ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lit;
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.42, y - ry * 0.34, rx * 0.34, ry * 0.3, -0.5, 0, Math.PI * 2);
    ctx.fill();
  };
  const STONE = ['#5E584C', '#857D6D', '#A8A08D'] as const;
  const EARTH = ['#5A4532', '#7A5E43', '#9A7A58'] as const;
  // Legs, stepping in turn.
  for (const s of [-1, 1])
    rock(
      sx + s * 9 * k,
      base - 6 * k + (s > 0 ? stride * 0.5 : -stride * 0.5),
      6.5 * k,
      6.5 * k,
      ...EARTH,
    );
  // Arms hang at its sides; stomping, they rise and come down.
  for (const s of [-1, 1])
    rock(sx + s * 21 * k, base - 25 * k + bob - stomp, 6 * k, 10 * k, ...STONE);
  // The body: a big boulder, a patch of earth on its belly.
  rock(sx, base - 26 * k + bob, 17 * k, 15 * k, ...STONE);
  ctx.fillStyle = EARTH[1];
  ctx.beginPath();
  ctx.ellipse(sx + 3 * k, base - 22 * k + bob, 7 * k, 5 * k, 0.3, 0, Math.PI * 2);
  ctx.fill();
  // The fists.
  for (const s of [-1, 1])
    rock(sx + s * 22 * k, base - 14 * k + bob - stomp * 1.4, 6 * k, 5.5 * k, ...STONE);
  // The head, small on the shoulders, turned the way it faces, with its two glowing eyes.
  const hx = sx + face * 2 * k;
  const hy = base - 45 * k + bob;
  rock(hx, hy, 9 * k, 8 * k, ...STONE);
  ctx.fillStyle = 'rgba(170,255,120,.35)';
  for (const e of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(hx + face * 2 * k + e * 3.2 * k, hy + 0.5 * k, 2.6 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#C8FF8A';
  for (const e of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(hx + face * 2 * k + e * 3.2 * k, hy + 0.5 * k, 1.3 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  // Moss on its head and shoulders, and a little pink flower.
  const moss = (x: number, y: number, rx: number, ry: number): void => {
    ctx.fillStyle = '#557F2C';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7FAE45';
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.25, y - ry * 0.2, rx * 0.6, ry * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  moss(hx - 1 * k, hy - 6.5 * k, 7 * k, 2.6 * k);
  moss(sx - 13 * k, base - 37 * k + bob, 6 * k, 2.4 * k);
  moss(sx + 12 * k, base - 38 * k + bob, 5 * k, 2.2 * k);
  ctx.fillStyle = '#F29BC0';
  ctx.beginPath();
  ctx.arc(hx + 3 * k, hy - 8.5 * k, 1.6 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFE680';
  ctx.beginPath();
  ctx.arc(hx + 3 * k, hy - 8.5 * k, 0.6 * k, 0, Math.PI * 2);
  ctx.fill();
}
