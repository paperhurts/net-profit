/**
 * The anglerfish, out in the deep at night. It hangs a light in the water
 * with what look like glowing fish around it, and it fishes for boats. There
 * are no glowing fish in the deep, which is the whole tell; that and the
 * single bright bulb on its stalk, and something very large and dark beneath.
 * Make for the light at speed and its jaws open ahead of you, a ring of teeth
 * with the light flickering red, and they snap shut the moment the boat is
 * over them. Turn away and they shut on nothing. Caught, the boat is swallowed whole and the game
 * spits it out in the home shallows without its catch; never coins. Either way it sinks back into the dark and
 * comes up somewhere else a while later. By day it is not there at all, and it
 * keeps clear of islands 2, 3 and 4. A harpoon in the light shuts its jaws if they are
 * open; three and it is driven off, its light out for a good while.
 *
 * Its water is something it is given (where it lurks, where its light may drift, whether it comes up only at night, how
 * long it stays down after a snap, and whether it comes back once driven off), the deep by night by default; the Battle
 * Barge at sea gives each of its copies the ring, where it lurks by day too, is soon up again after a snap, and once
 * driven off is gone.
 */

import { rgba } from '../core/color';
import { clamp } from '../core/math';
import { AWAY, RESOLVE } from '../data/harpoon';
import { SPECIES } from '../data/tuning';
import { drawSkull, drawSpine } from '../render/skeleton';
import { nearIsle15 } from '../world/goatisle';
import { DEEP, pastBuoys, WS } from '../world/island';
import { nearIsle2 } from '../world/isle2';
import { nearIsle3 } from '../world/isle3';
import { nearIsle4 } from '../world/isle4';
import { LAIR } from './cthuluviathan';
import type { Blipper, DrawView, Entity, Layer, World } from './entity';

/** It comes up once it is this dark, and sinks once it is lighter than DAWN. */
export const DUSK = 0.5;
export const DAWN = 0.3;
/** How fast it drifts, and how close it lets its light come to a boat while it baits it. */
export const DRIFT = 22;
export const BAIT_NEAR = 300;
/** A boat within this of the light is near enough to bait. */
export const BAIT_RADIUS = 1000;
/** It opens for a boat making for the light, this many seconds' sailing away, clamped to these. */
export const OPEN_LEAD = 1.7;
export const OPEN_NEAR = 380;
export const OPEN_FAR = 600;
/** The boat must be this quick, and heading this squarely at the light. */
export const OPEN_SPEED = 60;
export const OPEN_SQUARE = 0.5;
/** Seconds for the jaws to open wide; the longest they wait open; their reach from the light. */
export const OPEN_TIME = 0.6;
export const SNAP_MAX = 3;
/** And stand open at least this long before they can shut on a boat. */
export const JAWS_SEEN = 1.1;
export const JAW_R = 140;
/** A boat this much further off than where they opened, turned away, and the jaws shut on nothing. */
export const GIVE_UP = 250;
/** Seconds to sink after a snap, and before it comes up again somewhere else. */
export const DIVE = 1.2;
export const COOL = 35;
/** It never lurks this close to the Cthuluviathan's city, nor this close to the buoys or the deep's end. */
export const LAIR_CLEAR = 1100;
/** Nor this close to island 2's shore, or island 3's: the water round an island you can sell at is safe. */
export const ISLE2_CLEAR = 450;
export const EDGE = 220;

export type AnglerState = 'gone' | 'lurking' | 'opening' | 'diving';

/** How far ahead of a boat at this speed it opens. */
export function openAt(v: number): number {
  return clamp(v * OPEN_LEAD, OPEN_NEAR, OPEN_FAR);
}

/** How far into the deep a point is: past the buoys, and short of the deep's end. */
export function inDeep(x: number, y: number): boolean {
  if (!pastBuoys(x, y)) return false;
  const out = Math.max(-x, x - WS, -y, y - WS);
  const lo = -DEEP + EDGE;
  const hi = WS + DEEP - EDGE;
  return out > EDGE && x > lo && x < hi && y > lo && y < hi;
}

/** A place in the deep to lurk: past the buoys, short of the end, clear of the Cthuluviathan. */
export function lurkAt(
  rng: () => number,
  away?: { x: number; y: number },
  far = 0,
): [number, number] {
  for (let i = 0; i < 40; i++) {
    const side = Math.floor(rng() * 4);
    const along = rng() * (WS + DEEP * 2 - EDGE * 2) - DEEP + EDGE;
    const depth = EDGE + 40 + rng() * (DEEP - EDGE * 2 - 80);
    const x = side === 0 ? -depth : side === 1 ? WS + depth : along;
    const y = side === 2 ? -depth : side === 3 ? WS + depth : along;
    if (!inDeep(x, y) || Math.hypot(x - LAIR.x, y - LAIR.y) < LAIR_CLEAR) continue;
    if (
      nearIsle2(x, y, ISLE2_CLEAR) ||
      nearIsle3(x, y, ISLE2_CLEAR) ||
      nearIsle4(x, y, ISLE2_CLEAR) ||
      nearIsle15(x, y, ISLE2_CLEAR)
    )
      continue;
    if (away && Math.hypot(x - away.x, y - away.y) < far) continue;
    return [x, y];
  }
  return [WS / 2, WS + DEEP / 2];
}

/** Its water: where it lurks and may drift, by night only or not, how long it stays down, whether it comes back. */
export type AnglerWater = {
  lurk(rng: () => number, away?: { x: number; y: number }, far?: number): [number, number];
  inWater(x: number, y: number): boolean;
  night: boolean;
  cool: number;
  returns: boolean;
};
/** The deep, by night, clear of the Cthuluviathan's city and the islands, as it always was. */
export const DEEP_WATER: AnglerWater = {
  lurk: lurkAt,
  inWater: (x, y) =>
    inDeep(x, y) &&
    Math.hypot(x - LAIR.x, y - LAIR.y) >= LAIR_CLEAR &&
    !nearIsle15(x, y, ISLE2_CLEAR) &&
    !nearIsle2(x, y, ISLE2_CLEAR) &&
    !nearIsle3(x, y, ISLE2_CLEAR) &&
    !nearIsle4(x, y, ISLE2_CLEAR),
  night: true,
  cool: COOL,
  returns: true,
};
/** Seconds it stays down after a snap at sea, on the Battle Barge. */
export const SEA_COOL = 4;
/** The Battle Barge's ring at sea: it lurks anywhere well inside it, by day too, and is soon up again. */
export function seaWater(ring: { x: number; y: number; r: number }): AnglerWater {
  const inner = ring.r * 0.75;
  return {
    lurk(rng, away, far = 0) {
      const keep = Math.min(far, ring.r * 0.8);
      // Nowhere far enough (a boat near the middle of a small ring): the farthest there was, never right under the boat.
      let best: [number, number] = [ring.x, ring.y];
      let bd = -1;
      for (let i = 0; i < 40; i++) {
        const a = rng() * Math.PI * 2;
        const d = Math.sqrt(rng()) * inner;
        const x = ring.x + Math.cos(a) * d;
        const y = ring.y + Math.sin(a) * d;
        const off = away ? Math.hypot(x - away.x, y - away.y) : keep;
        if (off >= keep) return [x, y];
        if (off > bd) {
          bd = off;
          best = [x, y];
        }
      }
      return best;
    },
    inWater: (x, y) => Math.hypot(x - ring.x, y - ring.y) < ring.r - 100,
    night: false,
    cool: SEA_COOL,
    returns: false,
  };
}

export class Anglerfish implements Entity {
  state: AnglerState = 'gone';
  /** Where the light hangs; the body is beneath it. */
  x = WS / 2;
  y = WS + DEEP / 2;
  tx = this.x;
  ty = this.y;
  /** Driven off where it does not come back: gone for good. */
  done = false;
  /** Seconds in the current state, and before it may come up again. */
  t = 0;
  cool = 0;
  /** How much of its light shows, 0..1. */
  glow = 0;
  /** In the fog sea, drawn as its own skeleton (render/skeleton.ts): the bones over its faint flesh. */
  bones = false;
  /** How far off the boat was when the jaws opened. */
  openD = 0;
  /** Harpoon hits left before it is driven off, and seconds it stays away once it is. */
  resolve = RESOLVE.angler;
  away = 0;
  /** The jaws have begun to open under a boat making for the light. */
  onOpen: (() => void) | null = null;
  /** The jaws closed on the boat. The game tears the net and takes fish. */
  onBite: (() => void) | null = null;
  /** The jaws closed on nothing. */
  onMiss: (() => void) | null = null;

  /** Given a spot, it starts there with its light coming up. */
  constructor(
    readonly water: AnglerWater = DEEP_WATER,
    at?: { x: number; y: number },
  ) {
    if (!at) return;
    this.x = this.tx = at.x;
    this.y = this.ty = at.y;
    this.state = 'lurking';
  }

  update(dt: number, w: World): void {
    const b = w.boat;
    const shown = this.state === 'lurking' || this.state === 'opening';
    this.glow += ((shown ? 1 : 0) - this.glow) * Math.min(1, dt * (shown ? 1.2 : 2.5));
    this.t += dt;
    const water = this.water;
    if (this.state === 'gone') {
      this.cool -= dt;
      if (!this.done && (!water.night || w.dark >= DUSK) && this.cool <= 0) {
        [this.x, this.y] = water.lurk(w.rng, b, 1300);
        [this.tx, this.ty] = water.lurk(w.rng);
        this.state = 'lurking';
        this.t = 0;
        this.resolve = RESOLVE.angler;
      }
      return;
    }
    if (this.state === 'diving') {
      if (this.t > DIVE) {
        this.state = 'gone';
        this.cool = Math.max(water.cool, this.away);
        this.away = 0;
        this.t = 0;
      }
      return;
    }
    if (this.state === 'opening') {
      const d = Math.hypot(b.x - this.x, b.y - this.y);
      // Open long enough to be seen and steered from, however close the boat was when they opened.
      const caught = this.t >= JAWS_SEEN && d < JAW_R + 24 * w.hullScale;
      if (caught || this.t >= SNAP_MAX || d > this.openD + GIVE_UP) {
        this.state = 'diving';
        this.t = 0;
        if (caught) this.onBite?.();
        else this.onMiss?.();
      }
      return;
    }
    // Lurking.
    if (water.night && w.dark < DAWN) {
      this.state = 'diving';
      this.t = 0;
      return;
    }
    const d = Math.hypot(b.x - this.x, b.y - this.y);
    if (w.started && d < BAIT_RADIUS) {
      // Edge the light toward the boat, but no nearer than BAIT_NEAR.
      this.tx = b.x + ((this.x - b.x) / (d || 1)) * BAIT_NEAR;
      this.ty = b.y + ((this.y - b.y) / (d || 1)) * BAIT_NEAR;
    } else if (Math.hypot(this.tx - this.x, this.ty - this.y) < 40) {
      [this.tx, this.ty] = water.lurk(w.rng);
    }
    const dx = this.tx - this.x;
    const dy = this.ty - this.y;
    const dl = Math.hypot(dx, dy);
    if (dl > 1) {
      const step = Math.min(dl, DRIFT * dt);
      const nx = this.x + (dx / dl) * step;
      const ny = this.y + (dy / dl) * step;
      if (water.inWater(nx, ny)) {
        this.x = nx;
        this.y = ny;
      } else {
        [this.tx, this.ty] = water.lurk(w.rng);
      }
    }
    if (!w.started || w.docked || b.v < OPEN_SPEED || d > openAt(b.v)) return;
    const toward = (Math.cos(b.h) * (this.x - b.x) + Math.sin(b.h) * (this.y - b.y)) / (d || 1);
    if (toward < OPEN_SQUARE) return;
    this.state = 'opening';
    this.t = 0;
    this.openD = d;
    this.onOpen?.();
  }

  /** Where a harpoon would strike: its light, while it shows. */
  mark(): { x: number; y: number } | null {
    return (this.state === 'lurking' || this.state === 'opening') && this.glow > 0.5 ? this : null;
  }

  /** A harpoon struck its light: open jaws shut on nothing, and at no resolve left it is driven off. */
  harpoon(power: number): boolean {
    if (this.state !== 'lurking' && this.state !== 'opening') return false;
    this.resolve = Math.max(0, this.resolve - power);
    const open = this.state === 'opening';
    if (this.resolve <= 0) {
      this.state = 'diving';
      this.t = 0;
      this.away = AWAY;
      if (!this.water.returns) this.done = true;
      return true;
    }
    if (open) {
      this.state = 'diving';
      this.t = 0;
      this.onMiss?.();
    }
    return false;
  }

  /** On the radar while its light shows. */
  radar(blip: Blipper): void {
    if (this.glow >= 0.02) blip(this.x, this.y, 'threat');
  }

  draw(v: DrawView, layer: Layer): void {
    if (this.glow < 0.02 || !v.onScreen(this.x, this.y, 260)) return;
    const { ctx, px, py, T } = v;
    const Z = v.zoom;
    const g = this.glow;
    const opening = this.state === 'opening';
    const k = opening ? Math.min(1, this.t / OPEN_TIME) : 0;
    const shut = this.state === 'diving' && this.t < 0.25;
    if (layer === 'underwater') {
      // Something very large and dark beneath the light.
      ctx.fillStyle = `rgba(4,12,18,${(0.22 + 0.4 * k) * g})`;
      v.isoEllipse(this.x - 40, this.y - 40, 150 + 30 * k);
      ctx.fill();
      if (this.bones) {
        // A great fish skeleton under the light: its skull under the lure, its spine and ribs behind.
        const pts: (readonly [number, number])[] = [];
        const w: number[] = [];
        for (let i = 0; i <= 10; i++) {
          const f = i / 10;
          const along = 30 - f * 250;
          const x = this.x - 40 + along * Math.SQRT1_2;
          const y = this.y - 40 + along * Math.SQRT1_2;
          pts.push([px(x, y), py(x, y)]);
          w.push(i < 2 || i > 8 ? 0 : Math.sin(f * Math.PI) * 70 * Z);
        }
        drawSpine(ctx, pts, w, Z * 1.3, (0.45 + 0.4 * k) * g);
        const [hx, hy] = pts[0] as readonly [number, number];
        const [nx, ny] = pts[1] as readonly [number, number];
        drawSkull(ctx, hx, hy, (70 + 30 * k) * Z, Math.atan2(hy - ny, hx - nx), k, '#9CFFB0');
      }
      if (opening || shut) {
        // The mouth opening under the boat: dark inside, a ring of teeth.
        const r = shut ? JAW_R * 0.15 : JAW_R * (0.3 + 0.7 * k);
        ctx.fillStyle = `rgba(2,6,10,${0.55 * g})`;
        v.isoEllipse(this.x, this.y, r);
        ctx.fill();
      }
    } else if (layer === 'afloat') {
      if (opening) {
        const r = JAW_R * (0.3 + 0.7 * k);
        ctx.fillStyle = '#F4F1E6';
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const x = this.x + Math.cos(a) * r;
          const y = this.y + Math.sin(a) * r;
          const sx = px(x, y);
          const sy = py(x, y);
          const inX = px(this.x, this.y) - sx;
          const inY = py(this.x, this.y) - sy;
          const il = Math.hypot(inX, inY) || 1;
          const tooth = (9 + (i % 3) * 3) * Z * (0.5 + 0.5 * k);
          ctx.beginPath();
          ctx.moveTo(sx - (inY / il) * 4 * Z, sy + (inX / il) * 4 * Z);
          ctx.lineTo(sx + (inX / il) * tooth, sy + (inY / il) * tooth);
          ctx.lineTo(sx + (inY / il) * 4 * Z, sy - (inX / il) * 4 * Z);
          ctx.closePath();
          ctx.fill();
        }
      }
      // The fake school: lanternfish to the life, circling the bulb.
      const lantern = SPECIES[6];
      if (lantern) {
        for (let i = 0; i < 10; i++) {
          const a = T * 0.8 + i * 0.63;
          const r = 30 + ((i * 13) % 24);
          const x = this.x + Math.cos(a) * r;
          const y = this.y + Math.sin(a) * r;
          ctx.globalAlpha = g;
          ctx.fillStyle = lantern.c;
          v.fishShape(
            px(x, y),
            py(x, y),
            lantern.s * Z,
            lantern,
            a + Math.PI / 2,
            Math.sin(T * 6 + i) * 0.4,
          );
        }
      }
      // The bulb on its stalk, bobbing; it flickers red as the jaws open.
      const bx = px(this.x, this.y);
      const by = py(this.x, this.y, 18 + Math.sin(T * 1.7) * 4);
      ctx.globalAlpha = g * 0.7;
      ctx.strokeStyle = '#1C2E33';
      ctx.lineWidth = 2 * Z;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(
        bx + 18 * Z,
        by - 6 * Z,
        px(this.x - 40, this.y - 40),
        py(this.x - 40, this.y - 40),
      );
      ctx.stroke();
      const flick = opening ? 0.5 + 0.5 * Math.sin(T * 40) : 1;
      ctx.globalAlpha = g * flick;
      ctx.fillStyle = opening ? '#FF9A6A' : '#FFF3B0';
      ctx.beginPath();
      ctx.arc(bx, by, 6 * Z, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (layer === 'mask') {
      v.light(this.x, this.y, 12, 190, 0.85 * g);
    } else if (layer === 'glow') {
      if (v.dark <= 0.05) return;
      ctx.globalCompositeOperation = 'screen';
      v.glow(this.x, this.y, 18, 90, rgba(opening ? '#FF9A6A' : '#FFF3B0', 0.5 * g * v.dark));
      v.glow(this.x, this.y, 2, 70, rgba('#7CF5E6', 0.3 * g * v.dark));
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}
