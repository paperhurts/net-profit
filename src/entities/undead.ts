/**
 * The kid's undead of Gigantis, the castle through island 7's portal: a room
 * of them at a time, fought on foot like the monkeys. Five kinds.
 *
 * A skeleton comes at the figure with a rusty sword and a little round shield:
 * it raises the sword (the warning), then slashes; its shield takes the first
 * spear, once, and breaks. An archer skeleton keeps its distance and shoots a
 * bone arrow at where the figure will be if it keeps going, so the counter is
 * to turn when it looses; it cannot block. A zombie shambles in, slow and hard to put down, and swings both arms.
 * A ghost floats at a distance and sends a slow wisp that drifts after the
 * figure: slower than it walks, so walk away from it. A necromancer keeps well
 * back and raises a skeleton out of the floor, one at a time, and another a
 * while after the last is beaten. Every hit is one heart, as the kid wrote.
 *
 * And one kind that is not dead at all: the lagoon creatures the Old One summons
 * out of the black pool in the ruins behind the throne, the kid's, scaly and
 * finned, two hit points, a claw for a heart; quick, and they cannot block.
 *
 * They wake when the figure comes into their room. The game does the hearts,
 * the companions and what the room opens as callbacks.
 */

import { rgba } from '../core/color';
import { angDiff, clamp } from '../core/math';
import type { DrawView, Entity, Layer, World } from './entity';
import { walkable, walkStep } from './walker';

export type UndeadKind =
  | 'skeleton'
  | 'archer'
  | 'zombie'
  | 'ghost'
  | 'necro'
  | 'lagoon'
  | 'mummy'
  | 'vampire'
  | 'mummyElite'
  | 'necroElite'
  | 'necromanda';

export type UndeadSpec = {
  hp: number;
  /** Walking speed; the figure walks at 85. */
  speed: number;
  /** How far its swing reaches; 0 for one that does not swing. */
  reach: number;
  /** How long its warning lasts before the swing. */
  windup: number;
  /** Keeps about this far off the figure; 0 to close in. */
  keep: number;
  /** Seconds between shots; 0 for one that does not shoot. */
  shoot: number;
  /** Blocks the first spear, once. */
  block: boolean;
  /** Seconds between raising the dead, once the last are beaten; 0 never. */
  summon: number;
  /** Hearts a swing takes. */
  damage: number;
  /** Its size against the figure's. */
  scale: number;
};

export const UNDEAD: Readonly<Record<UndeadKind, UndeadSpec>> = {
  skeleton: {
    hp: 4,
    speed: 56,
    reach: 22,
    windup: 0.5,
    keep: 0,
    shoot: 0,
    block: true,
    summon: 0,
    damage: 1,
    scale: 1,
  },
  archer: {
    hp: 3,
    speed: 50,
    reach: 0,
    windup: 0,
    keep: 115,
    shoot: 2.8,
    block: false,
    summon: 0,
    damage: 1,
    scale: 1,
  },
  zombie: {
    hp: 8,
    speed: 32,
    reach: 22,
    windup: 0.7,
    keep: 0,
    shoot: 0,
    block: false,
    summon: 0,
    damage: 1,
    scale: 1.1,
  },
  ghost: {
    hp: 3,
    speed: 55,
    reach: 0,
    windup: 0,
    keep: 100,
    shoot: 3,
    block: false,
    summon: 0,
    damage: 1,
    scale: 1,
  },
  necro: {
    hp: 6,
    speed: 46,
    reach: 0,
    windup: 0,
    keep: 120,
    shoot: 0,
    block: false,
    summon: 7,
    damage: 1,
    scale: 1.1,
  },
  lagoon: {
    hp: 2,
    speed: 66,
    reach: 22,
    windup: 0.5,
    keep: 0,
    shoot: 0,
    block: false,
    summon: 0,
    damage: 1,
    scale: 1.05,
  },
  // Tomb Island's, out of its coffins (the kid's "Coffins hold mummies and vampires"), at a zombie's toughness to start:
  // the mummy slow and wrapped, the vampire quick, its swing sooner.
  mummy: {
    hp: 8,
    speed: 30,
    reach: 22,
    windup: 0.7,
    keep: 0,
    shoot: 0,
    block: false,
    summon: 0,
    damage: 1,
    scale: 1.1,
  },
  vampire: {
    hp: 8,
    speed: 64,
    reach: 20,
    windup: 0.45,
    keep: 0,
    shoot: 0,
    block: false,
    summon: 0,
    damage: 1,
    scale: 1.05,
  },
  // Tomb Island's elites (part five), the kid's: "a mummy elite with a sword", twice a mummy's hits, its sword reaching
  // further and taking three hearts ("they are elite soldiers", his word through the owner, 2026-11-08); and "a big necromancer" that "does 1 more damage": it comes at you swinging its staff for two hearts where
  // a necromancer keeps back, and raises skeletons as it comes.
  mummyElite: {
    hp: 16,
    speed: 34,
    reach: 28,
    windup: 0.6,
    keep: 0,
    shoot: 0,
    block: false,
    summon: 0,
    damage: 3,
    scale: 1.45,
  },
  // The boss, the kid's Necromanda (part seven): "2 damage, 10 hits", laughing "ha ha". Ten hits whatever the spear
  // (Horde.hit counts each as one), a staff swing for two hearts, and skeletons raised as he comes.
  necromanda: {
    hp: 10,
    speed: 44,
    reach: 30,
    windup: 0.7,
    keep: 0,
    shoot: 0,
    block: false,
    summon: 7,
    damage: 2,
    scale: 1.75,
  },
  necroElite: {
    hp: 14,
    speed: 40,
    reach: 26,
    windup: 0.65,
    keep: 0,
    shoot: 0,
    block: false,
    summon: 6,
    damage: 2,
    scale: 1.5,
  },
};

/** How a zombie-shaped one looks: a zombie, a mummy in its wrappings, a vampire in its cape. */
type ZombieLook = {
  legs: string;
  clothes: string;
  skin: string;
  eyes: string;
  wraps?: boolean;
  cape?: boolean;
  /** The mummy elite's: a gold band on its brow, and a sword in its hand. */
  sword?: boolean;
};
const ZOMBIE: ZombieLook = {
  legs: '#4A3E30',
  clothes: '#5B6B4A',
  skin: '#8FB06A',
  eyes: '#26301C',
};
const MUMMY: ZombieLook = {
  legs: '#CFC3A2',
  clothes: '#D8CCAA',
  skin: '#E2D7B9',
  eyes: '#F2C53A',
  wraps: true,
};
const MUMMY_ELITE: ZombieLook = { ...MUMMY, clothes: '#C9B98E', sword: true };
const VAMPIRE: ZombieLook = {
  legs: '#1E1A24',
  clothes: '#1E1A24',
  skin: '#E6E1EA',
  eyes: '#D21E2A',
  cape: true,
};

/** The swing: how long it lands for after the warning, then how long it is open before it moves again. */
export const SWING = 0.2;
export const RECOVER = 0.9;
/** A swing lands on a figure this much past its reach, inside this angle either side of where it faces. */
export const SLASH_SLACK = 6;
export const SLASH_ARC = 1.2;
/** An arrow: how fast and how long; a wisp: how fast, how long and how hard it turns after the figure. */
export const ARROW_SPEED = 190;
export const ARROW_LIFE = 1.6;
export const WISP_SPEED = 70;
export const WISP_LIFE = 3.2;
export const WISP_TURN = 1.1;
/** A shot within this of the figure hits it. */
export const SHOT_HIT = 10;
/** The first shot or raised skeleton comes this soon after it wakes. */
export const FIRST = 1.4;
/** Seconds it falls once beaten. */
export const FALL = 1.2;

export type UndeadState =
  | 'wait'
  | 'walk'
  | 'windup'
  | 'swing'
  | 'recover'
  | 'rise'
  | 'fall'
  | 'gone';

export type Undead = {
  kind: UndeadKind;
  spec: UndeadSpec;
  x: number;
  y: number;
  h: number;
  hp: number;
  state: UndeadState;
  t: number;
  /** Until it shoots or raises again. */
  cd: number;
  /** Its shield is still whole. */
  guard: boolean;
  flash: number;
  blockT: number;
  /** For its walk and its float. */
  ph: number;
  /** What a necromancer has raised. */
  raised: Undead[];
  /** Raised by a necromancer, not standing in the room when the figure came in. */
  summoned: boolean;
  /** Seconds left stuck with tar on its face: it stands there, doing nothing. */
  stun: number;
  /** Where it stood when the figure came, and how long it has been going back there. */
  hx: number;
  hy: number;
  homeT: number;
  /** Stopped by something square on: which way round it is trying, and how much further it goes that way. */
  side: 1 | -1;
  sideLeft: number;
};

export type Shot = { kind: 'arrow' | 'wisp'; x: number; y: number; h: number; t: number };
export type Spawn = { kind: UndeadKind; x: number; y: number };

/**
 * Seconds until a shot at this speed meets something this far off (dx, dy) going at (vx, vy) in a
 * straight line: the smaller root of |d + v t| = s t. Something faster than the shot is led as far
 * as it would get in the time the shot takes to reach where it is now.
 */
export function intercept(dx: number, dy: number, vx: number, vy: number, s: number): number {
  const a = vx * vx + vy * vy - s * s;
  const b = 2 * (dx * vx + dy * vy);
  const c = dx * dx + dy * dy;
  const near = Math.sqrt(c) / s;
  if (a >= 0) return near;
  const disc = b * b - 4 * a * c;
  return disc < 0 ? near : (-b - Math.sqrt(disc)) / (2 * a);
}

/** How far one goes sideways to get round what stopped it. */
const ROUND = 44;
/** It feels its way round in steps of this, no further than that. */
const FEEL = 6;
const ROUND_MAX = 120;

/** Seconds a raised skeleton takes to climb out of the floor. */
export const RISE = 0.8;

export class Horde implements Entity {
  readonly list: Undead[] = [];
  readonly shots: Shot[] = [];
  /** Everyone in it is beaten. */
  cleared = false;
  /** A swing or a shot hit the figure. */
  onHit: ((by: 'slash' | 'arrow' | 'wisp', hearts: number) => void) | null = null;
  /** A shield took a spear. */
  onBlock: ((u: Undead) => void) | null = null;
  /** One of them is beaten. */
  onBeat: ((u: Undead) => void) | null = null;
  /** The whole room is beaten. */
  onClear: (() => void) | null = null;
  /** It has noticed the figure. */
  onWake: (() => void) | null = null;
  /** A warning, a shot, or a skeleton called up: for a sound. */
  onWindup: (() => void) | null = null;
  onShoot: (() => void) | null = null;
  onRaise: ((u: Undead) => void) | null = null;

  private awake = false;

  /** Out of doors, whether something solid stands between two spots: no swing is started or lands through it. */
  blocked: ((ax: number, ay: number, bx: number, by: number) => boolean) | null = null;

  constructor(
    readonly room: { x: number; y: number; r: number },
    readonly spawns: readonly Spawn[],
  ) {
    this.reset();
  }

  private make(kind: UndeadKind, x: number, y: number, summoned: boolean): Undead {
    const spec = UNDEAD[kind];
    return {
      kind,
      spec,
      x,
      y,
      h: Math.PI * 1.25,
      hp: spec.hp,
      state: summoned ? 'rise' : 'wait',
      t: 0,
      cd: FIRST,
      guard: spec.block,
      flash: 0,
      blockT: 0,
      ph: this.list.length,
      raised: [],
      summoned,
      stun: 0,
      hx: x,
      hy: y,
      homeT: 0,
      side: this.list.length % 2 ? 1 : -1,
      sideLeft: 0,
    };
  }

  /** Everyone back where they stood, as when the figure first comes in. */
  reset(): void {
    this.list.length = 0;
    for (const s of this.spawns) this.list.push(this.make(s.kind, s.x, s.y, false));
    this.shots.length = 0;
    this.cleared = false;
    this.awake = false;
  }

  /** Whether anything it raised still stands. */
  static standing(u: Undead): boolean {
    return u.raised.some((q) => q.state !== 'fall' && q.state !== 'gone');
  }

  /** In the fight: there to be speared. */
  static up(u: Undead): boolean {
    return u.state !== 'wait' && u.state !== 'fall' && u.state !== 'gone' && u.state !== 'rise';
  }

  /**
   * Whether a spear from (x, y) is any good against one: always, in a room. Out of doors not from past where they follow,
   * when they are only on their way home, nor through stone, but for a ghost, which floats and throws through it too.
   */
  private open(u: Undead, x: number, y: number): boolean {
    if (!this.blocked) return true;
    if (Math.hypot(x - this.room.x, y - this.room.y) >= this.room.r + 60) return false;
    return u.kind === 'ghost' || !this.blocked(x, y, u.x, u.y);
  }

  /** The nearest one in the fight, within reach of a point, that a spear from there is good against. */
  nearest(x: number, y: number, reach: number): Undead | null {
    let best: Undead | null = null;
    let bd = reach;
    for (const u of this.list) {
      if (!Horde.up(u)) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d <= bd && this.open(u, x, y)) {
        bd = d;
        best = u;
      }
    }
    return best;
  }

  /**
   * What a thrown spear goes for: a necromancer in reach first, since what it raises keeps coming while
   * it stands, then the nearest.
   */
  target(x: number, y: number, reach: number): Undead | null {
    let best: Undead | null = null;
    let bd = reach;
    for (const u of this.list) {
      if (
        (u.kind !== 'necro' && u.kind !== 'necroElite' && u.kind !== 'necromanda') ||
        !Horde.up(u)
      )
        continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d <= bd && this.open(u, x, y)) {
        bd = d;
        best = u;
      }
    }
    return best ?? this.nearest(x, y, reach);
  }

  /** One of the dead raised out of the floor at a point, as a necromancer does: a skeleton, unless said. */
  raise(x: number, y: number, kind: UndeadKind = 'skeleton'): Undead {
    const u = this.make(kind, x, y, true);
    this.list.push(u);
    this.cleared = false;
    return u;
  }

  /**
   * It raises a skeleton out in front of it, toward (x, y): the next comes its while after this one is beaten. With
   * `within`, that near (x, y) instead when it stands further off itself, or with something in the way between.
   */
  callUp(u: Undead, x: number, y: number, within = Infinity): void {
    u.cd = u.spec.summon;
    const a = Math.atan2(y - u.y, x - u.x);
    // Or as near to that as there is ground: one raised inside a wall could never leave it.
    const ground = (r: number) => walkable(u.x + Math.cos(a) * r, u.y + Math.sin(a) * r, 99);
    const k = [30, 20, 10].find(ground) ?? 0;
    let at = { x: u.x + Math.cos(a) * k, y: u.y + Math.sin(a) * k };
    const d = Math.hypot(x - u.x, y - u.y);
    const shut = [0.2, 0.4, 0.6, 0.8].some((q) => !ground(d * q));
    if (within < Infinity && (shut || d > within + 30)) {
      // On its own side of (x, y) if it can be, and round from there if not.
      for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.6, -2.6]) {
        const b = a + Math.PI + turn;
        const way = [1, 0.75, 0.5, 0.25].map((q) => ({
          x: x + Math.cos(b) * within * q,
          y: y + Math.sin(b) * within * q,
        }));
        if (!way[0] || !way.every((p) => walkable(p.x, p.y, 99))) continue;
        at = way[0];
        break;
      }
    }
    u.raised = [this.raise(at.x, at.y, 'skeleton')];
    for (const q of u.raised) this.onRaise?.(q);
  }

  /** Tar on its face: it stands there this many seconds, and a raised sword comes down unswung. */
  stun(u: Undead, s: number, slow = false): void {
    if (!Horde.up(u)) return;
    u.stun = Math.max(u.stun, s);
    if (u.state === 'windup' && !slow) {
      u.state = 'walk';
      u.t = 0;
    }
  }

  /** A spear lands on one with this power, from (fx, fy). Returns whether its shield took it. */
  hit(u: Undead, power: number, fx: number, fy: number): boolean {
    if (!Horde.up(u)) return false;
    if (u.guard) {
      u.guard = false;
      u.blockT = 0.5;
      this.onBlock?.(u);
      return true;
    }
    // Necromanda takes his ten hits one at a time, whatever strikes them.
    u.hp = Math.max(0, u.hp - (u.kind === 'necromanda' ? 1 : power));
    u.flash = 0.2;
    const d = Math.hypot(u.x - fx, u.y - fy) || 1;
    walkStep(u, ((u.x - fx) / d) * 8, ((u.y - fy) / d) * 8, 99);
    if (u.hp <= 0) {
      u.state = 'fall';
      u.t = 0;
      this.onBeat?.(u);
      // What a necromancer raised falls with it.
      for (const q of u.raised)
        if (q.state !== 'fall' && q.state !== 'gone') {
          q.state = 'fall';
          q.t = 0;
        }
      this.checkClear();
    } else if (u.state === 'windup') {
      // Hit as it raises its sword, it flinches and starts over.
      u.state = 'walk';
      u.t = 0;
    }
    return false;
  }

  private checkClear(): void {
    if (this.cleared || !this.list.every((q) => q.state === 'fall' || q.state === 'gone')) return;
    this.cleared = true;
    this.shots.length = 0;
    this.onClear?.();
  }

  update(dt: number, w: World): void {
    const f = w.figure;
    const inRoom =
      f !== null && Math.hypot(f.x - this.room.x, f.y - this.room.y) < this.room.r + 60;
    if (!this.awake && inRoom && !this.cleared) {
      this.awake = true;
      for (const u of this.list) if (u.state === 'wait') u.state = 'walk';
      this.onWake?.();
    }
    for (const u of this.list) {
      u.t += dt;
      u.ph += dt;
      u.flash = Math.max(0, u.flash - dt);
      u.blockT = Math.max(0, u.blockT - dt);
      if (u.state === 'gone' || u.state === 'wait') continue;
      if (u.state === 'fall') {
        if (u.t >= FALL) u.state = 'gone';
        continue;
      }
      if (u.state === 'rise') {
        if (u.t >= RISE) {
          u.state = 'walk';
          u.t = 0;
        }
        continue;
      }
      if (!inRoom || !f) {
        if (this.blocked) this.goHome(u, dt);
        continue;
      }
      u.homeT = 0;
      if (u.stun > 0) {
        u.stun -= dt;
        // Only slowed, a raised sword waits where it is.
        if (u.state === 'windup') u.t -= dt;
        continue;
      }
      this.act(u, f, dt);
    }
    // Shots: arrows fly straight; wisps drift round after the figure.
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      // A hit can end the fight, and the fight ending clears these mid-loop (bonked out, the rooms are reset).
      if (!s) continue;
      s.t += dt;
      if (s.kind === 'wisp' && f) {
        const want = Math.atan2(f.y - s.y, f.x - s.x);
        s.h += clamp(angDiff(s.h, want), -WISP_TURN * dt, WISP_TURN * dt);
      }
      const sp = s.kind === 'arrow' ? ARROW_SPEED : WISP_SPEED;
      s.x += Math.cos(s.h) * sp * dt;
      s.y += Math.sin(s.h) * sp * dt;
      const life = s.kind === 'arrow' ? ARROW_LIFE : WISP_LIFE;
      if (f && inRoom && Math.hypot(s.x - f.x, s.y - f.y) < SHOT_HIT) {
        this.shots.splice(i, 1);
        this.onHit?.(s.kind, 1);
      } else if (s.t > life || Math.hypot(s.x - this.room.x, s.y - this.room.y) > this.room.r + 20)
        this.shots.splice(i, 1);
    }
  }

  private act(u: Undead, f: { x: number; y: number; vx: number; vy: number }, dt: number): void {
    const sp = u.spec;
    const dx = f.x - u.x;
    const dy = f.y - u.y;
    const d = Math.hypot(dx, dy) || 1;
    // A necromancer raises a skeleton while it has none standing, out of the floor between it and the figure.
    if (sp.summon > 0) {
      if (!Horde.standing(u)) {
        u.cd -= dt;
        if (u.cd <= 0) this.callUp(u, f.x, f.y);
      }
    }
    if (sp.shoot > 0) {
      u.cd -= dt;
      if (u.cd <= 0 && d < sp.keep * 1.6) {
        u.cd = sp.shoot;
        // An arrow at where the figure will be if it keeps going, so one that turns is not there; a
        // wisp straight at it, since it follows anyway.
        const arrow = u.kind !== 'ghost';
        const lead = arrow ? intercept(dx, dy, f.vx, f.vy, ARROW_SPEED) : 0;
        this.shots.push({
          kind: arrow ? 'arrow' : 'wisp',
          x: u.x,
          y: u.y,
          h: Math.atan2(f.y + f.vy * lead - u.y, f.x + f.vx * lead - u.x),
          t: 0,
        });
        this.onShoot?.();
      }
    }
    switch (u.state) {
      case 'walk': {
        u.h = Math.atan2(dy, dx);
        if (sp.keep > 0) {
          // Keep off: back away if close, come on if far, and drift round between.
          let mx = -dy / d;
          let my = dx / d;
          if (d < sp.keep * 0.8) {
            mx = -dx / d;
            my = -dy / d;
          } else if (d > sp.keep * 1.25) {
            mx = dx / d;
            my = dy / d;
          }
          this.step(u, mx * sp.speed * dt, my * sp.speed * dt);
          break;
        }
        if (d < sp.reach * 0.85 && !this.blocked?.(u.x, u.y, f.x, f.y)) {
          u.state = 'windup';
          u.t = 0;
          this.onWindup?.();
          break;
        }
        this.step(u, (dx / d) * sp.speed * dt, (dy / d) * sp.speed * dt);
        break;
      }
      case 'windup':
        if (u.t >= sp.windup) {
          u.state = 'swing';
          u.t = 0;
          if (
            d < sp.reach + SLASH_SLACK &&
            Math.abs(angDiff(u.h, Math.atan2(dy, dx))) < SLASH_ARC &&
            !this.blocked?.(u.x, u.y, f.x, f.y)
          )
            this.onHit?.('slash', sp.damage);
        }
        break;
      case 'swing':
        if (u.t >= SWING) {
          u.state = 'recover';
          u.t = 0;
        }
        break;
      case 'recover':
        if (u.t >= RECOVER) {
          u.state = 'walk';
          u.t = 0;
        }
        break;
    }
  }

  /**
   * Out of doors, led off as far as it will follow: back to where it stood, and whole again. Left
   * standing at the end of its ground it was speared to nothing from just past it.
   */
  private goHome(u: Undead, dt: number): void {
    if (u.summoned) return;
    u.homeT += dt;
    u.state = 'walk';
    u.stun = 0;
    const dx = u.hx - u.x;
    const dy = u.hy - u.y;
    const d = Math.hypot(dx, dy);
    if (d > 4 && u.homeT < 10) {
      const go = Math.min(d, u.spec.speed * dt);
      u.h = Math.atan2(dy, dx);
      this.step(u, (dx / d) * go, (dy / d) * go);
      return;
    }
    // Home, or caught on a corner on the way with nobody left to see it.
    u.x = u.hx;
    u.y = u.hy;
    u.hp = u.spec.hp;
    u.guard = u.spec.block;
  }

  /** A step, kept inside the room; a ghost floats, so nothing else stops it. */
  private step(u: Undead, mx: number, my: number): void {
    const nx = u.x + mx;
    const ny = u.y + my;
    // Kept off the wall; but one knocked or shoved out there already may always come back in.
    const out = Math.hypot(nx - this.room.x, ny - this.room.y);
    // Out of doors there is no wall there, and it follows as far as it can still see the figure to fight.
    const edge = this.blocked ? this.room.r + 44 : this.room.r - 16;
    if (out > edge && out >= Math.hypot(u.x - this.room.x, u.y - this.room.y)) return;
    if (u.kind === 'ghost') {
      u.x = nx;
      u.y = ny;
      return;
    }
    // Square up against something with the figure straight behind it, it stood there pushing: round it, then, the
    // shorter way.
    const len = Math.hypot(mx, my);
    if (u.sideLeft > 0) {
      u.sideLeft -= len;
      if (walkStep(u, -my * u.side, mx * u.side, 99) > len * 0.3) return;
      u.sideLeft = 0;
    }
    if (walkStep(u, mx, my, 99) < len * 0.3)
      [u.side, u.sideLeft] = this.wayRound(u, mx / len, my / len);
  }

  /**
   * Which way round what stands in front of it, and how far along before the way on (ux, uy) is clear: both ways felt out
   * a little at a time. With neither clear, the other way from the last, for a stretch. (It used to turn about each time it
   * was stopped, and could pace to and fro behind Necromanda's tomb for ever.)
   */
  private wayRound(u: Undead, ux: number, uy: number): [1 | -1, number] {
    const was = u.side;
    const other = was === 1 ? -1 : 1;
    const feelers = ([was, other] as const).map((side) => ({ side, x: u.x, y: u.y, on: true }));
    for (let d = FEEL; d <= ROUND_MAX; d += FEEL)
      for (const f of feelers) {
        if (!f.on) continue;
        f.on = walkStep(f, -uy * f.side * FEEL, ux * f.side * FEEL, 99) > FEEL / 2;
        const ahead = { x: f.x, y: f.y };
        if (f.on && walkStep(ahead, ux * FEEL, uy * FEEL, 99) > FEEL * 0.8) return [f.side, d + 2];
      }
    return [other, ROUND];
  }

  /** The shots, in the air over everyone. */
  draw(v: DrawView, layer: Layer): void {
    if (layer !== 'air' || !this.shots.length || !v.onScreen(this.room.x, this.room.y, 400)) return;
    const { ctx, px, py, T } = v;
    const Z = v.zoom;
    for (const s of this.shots) {
      const sx = px(s.x, s.y);
      const sy = py(s.x, s.y, 16);
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      v.isoEllipse(s.x, s.y, 4);
      ctx.fill();
      if (s.kind === 'arrow') {
        const ex = px(s.x - Math.cos(s.h) * 12, s.y - Math.sin(s.h) * 12);
        const ey = py(s.x - Math.cos(s.h) * 12, s.y - Math.sin(s.h) * 12, 16);
        ctx.strokeStyle = '#E8E1CC';
        ctx.lineWidth = 2 * Z;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.fillStyle = '#8E8A80';
        ctx.beginPath();
        ctx.arc(sx, sy, 2 * Z, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = rgba('#B8FFD8', 0.3);
        ctx.beginPath();
        ctx.arc(sx, sy, (8 + Math.sin(T * 8) * 1.5) * Z, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E4FFF0';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.4 * Z, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** One of them, at its feet, for the room's sorted actors. */
  drawUnit(v: DrawView, u: Undead): void {
    if (u.state === 'gone') return;
    const { ctx, px, py } = v;
    const k = u.spec.scale * v.zoom;
    const fall = u.state === 'fall' ? clamp(u.t / FALL, 0, 1) : 0;
    const rise = u.state === 'rise' ? clamp(u.t / RISE, 0, 1) : 1;
    const sx = px(u.x, u.y);
    let base = py(u.x, u.y);
    ctx.globalAlpha = 1 - fall * 0.85;
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    v.isoEllipse(u.x, u.y, 8 * u.spec.scale);
    ctx.fill();
    if (u.state === 'rise') {
      // Climbing out of a green-lit crack in the floor, or out of the black water.
      ctx.fillStyle =
        u.kind === 'lagoon' ? rgba('#0A1A14', 0.8 * (1 - rise)) : rgba('#7CFF9A', 0.5 * (1 - rise));
      v.isoEllipse(u.x, u.y, 14);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx - 30 * k, base - 60 * k, 60 * k, 60 * k);
      ctx.clip();
      base += (1 - rise) * 28 * k;
    }
    const face = Math.cos(u.h) - Math.sin(u.h) >= 0 ? 1 : -1;
    const hurt = u.flash > 0;
    const W = (c: string) => (hurt ? '#FFFFFF' : c);
    const moving = u.state === 'walk';
    const stride = moving ? Math.sin(u.ph * 9) * 3 * k : 0;
    if (u.kind === 'ghost') this.drawGhost(v, u, sx, base, k, W);
    else if (u.kind === 'necro' || u.kind === 'necroElite' || u.kind === 'necromanda')
      this.drawNecro(v, u, sx, base, k, W, face);
    else if (u.kind === 'zombie') this.drawZombie(v, u, sx, base, k, W, face, stride);
    else if (u.kind === 'mummy' || u.kind === 'vampire' || u.kind === 'mummyElite')
      this.drawZombie(
        v,
        u,
        sx,
        base,
        k,
        W,
        face,
        stride,
        u.kind === 'mummy' ? MUMMY : u.kind === 'vampire' ? VAMPIRE : MUMMY_ELITE,
      );
    else if (u.kind === 'lagoon') this.drawLagoon(v, u, sx, base, k, W, face, stride);
    else this.drawSkeleton(v, u, sx, base, k, W, face, stride);
    if (u.state === 'rise') ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawSkeleton(
    v: DrawView,
    u: Undead,
    sx: number,
    base: number,
    k: number,
    W: (c: string) => string,
    face: number,
    stride: number,
  ): void {
    const { ctx, T } = v;
    const bone = W('#EDE8DA');
    const hy = base - 25 * k;
    ctx.strokeStyle = bone;
    ctx.lineCap = 'round';
    // Legs and the spine.
    ctx.lineWidth = 1.8 * k;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx + side * 2 * k, base - 10 * k);
      ctx.lineTo(sx + side * 2 * k + stride * side, base);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(sx, base - 10 * k);
    ctx.lineTo(sx, base - 21 * k);
    ctx.stroke();
    // The hips and the ribs.
    ctx.lineWidth = 1.4 * k;
    ctx.beginPath();
    ctx.moveTo(sx - 3 * k, base - 10 * k);
    ctx.lineTo(sx + 3 * k, base - 10 * k);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const y = base - 14 * k - i * 2.4 * k;
      ctx.beginPath();
      ctx.ellipse(sx, y, (4 - i * 0.4) * k, 1.2 * k, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    // The skull: round, with dark sockets and a jaw.
    ctx.fillStyle = bone;
    ctx.beginPath();
    ctx.arc(sx, hy, 4.2 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(sx - 2.4 * k, hy + 2.6 * k, 4.8 * k, 2.4 * k);
    ctx.fillStyle = '#1E2227';
    for (const e of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sx + face * 0.8 * k + e * 1.6 * k, hy - 0.2 * k, 1.1 * k, 0, Math.PI * 2);
      ctx.fill();
    }
    const hx = sx + face * 5 * k;
    const hyy = base - 16 * k;
    if (u.kind === 'archer') {
      // A bow, drawn back as the next arrow nears.
      const pull = clamp(1 - u.cd / 0.6, 0, 1);
      ctx.strokeStyle = W('#8A6A43');
      ctx.lineWidth = 1.6 * k;
      ctx.beginPath();
      ctx.arc(hx, hyy, 7 * k, face > 0 ? -1.2 : Math.PI - 1.2, face > 0 ? 1.2 : Math.PI + 1.2);
      ctx.stroke();
      ctx.strokeStyle = W('#D9D2BE');
      ctx.lineWidth = 0.8 * k;
      ctx.beginPath();
      ctx.moveTo(hx + face * Math.cos(1.2) * 7 * k, hyy - Math.sin(1.2) * 7 * k);
      ctx.lineTo(hx - face * pull * 4 * k, hyy);
      ctx.lineTo(hx + face * Math.cos(1.2) * 7 * k, hyy + Math.sin(1.2) * 7 * k);
      ctx.stroke();
      return;
    }
    // A rusty sword: raised for the warning, swept across in the swing.
    let a = -face * 0.5;
    if (u.state === 'windup') a = -face * (1.2 + Math.sin(T * 30) * 0.05);
    else if (u.state === 'swing') a = face * (0.6 + (u.t / SWING) * 1.4);
    const len = 13 * k;
    ctx.strokeStyle = W('#A8826A');
    ctx.lineWidth = 1.8 * k;
    ctx.beginPath();
    ctx.moveTo(hx, hyy);
    ctx.lineTo(hx + Math.sin(a) * len * face, hyy - Math.cos(a) * len);
    ctx.stroke();
    // The shield on the other arm, while it holds.
    if (u.guard || u.blockT > 0) {
      ctx.fillStyle = W(u.blockT > 0 ? '#FFE9A8' : '#7A5A3A');
      ctx.beginPath();
      ctx.arc(sx - face * 5 * k, base - 15 * k, 4 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = W('#B8A070');
      ctx.beginPath();
      ctx.arc(sx - face * 5 * k, base - 15 * k, 1.2 * k, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawZombie(
    v: DrawView,
    u: Undead,
    sx: number,
    base: number,
    k: number,
    W: (c: string) => string,
    face: number,
    stride: number,
    look: ZombieLook = ZOMBIE,
  ): void {
    const { ctx, T } = v;
    const sway = Math.sin(u.ph * 3) * (look.cape ? 0.5 : 1.5) * k;
    // A vampire's cape behind it, the kid's "look like draclea": black outside and red within, wide to the
    // ground, flaring as it comes and spread like wings as it lunges.
    if (look.cape) {
      const flare =
        (u.state === 'walk' ? Math.sin(u.ph * 6) * 1.5 : 0) + (u.state === 'windup' ? 4 : 0);
      const cape = (w: number, top: number) => {
        ctx.beginPath();
        ctx.moveTo(sx - 6 * k, base - top * k);
        ctx.lineTo(sx + 6 * k, base - top * k);
        ctx.lineTo(sx + (w + flare) * k, base - 0.5 * k);
        ctx.lineTo(sx + w * 0.5 * k, base + 0.8 * k);
        ctx.lineTo(sx, base - 0.2 * k);
        ctx.lineTo(sx - w * 0.5 * k, base + 0.8 * k);
        ctx.lineTo(sx - (w + flare) * k, base - 0.5 * k);
        ctx.closePath();
        ctx.fill();
      };
      ctx.fillStyle = W('#100D14');
      cape(11.5, 22);
      ctx.fillStyle = W('#8E1626');
      cape(9, 20);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = W(look.legs);
    ctx.lineWidth = 2.6 * k;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx + side * 2 * k, base - 9 * k);
      ctx.lineTo(sx + side * 2 * k + stride * 0.6 * side, base);
      ctx.stroke();
    }
    // Torn clothes.
    ctx.fillStyle = W(look.clothes);
    ctx.beginPath();
    ctx.moveTo(sx - 5 * k + sway, base - 21 * k);
    ctx.lineTo(sx + 5 * k + sway, base - 21 * k);
    ctx.lineTo(sx + 5.5 * k, base - 8 * k);
    ctx.lineTo(sx + 2 * k, base - 10 * k);
    ctx.lineTo(sx - 1 * k, base - 7.5 * k);
    ctx.lineTo(sx - 5.5 * k, base - 9 * k);
    ctx.closePath();
    ctx.fill();
    // A vampire's white shirt front, and a gold medallion on a red ribbon.
    if (look.cape) {
      ctx.fillStyle = W('#EDE8EE');
      ctx.beginPath();
      ctx.moveTo(sx - 2.2 * k + sway, base - 21 * k);
      ctx.lineTo(sx + 2.2 * k + sway, base - 21 * k);
      ctx.lineTo(sx + sway * 0.6, base - 14 * k);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = W('#B01E2E');
      ctx.lineWidth = 0.6 * k;
      ctx.beginPath();
      ctx.moveTo(sx - 2.4 * k + sway, base - 21 * k);
      ctx.lineTo(sx + sway * 0.7, base - 16.6 * k);
      ctx.lineTo(sx + 2.4 * k + sway, base - 21 * k);
      ctx.stroke();
      ctx.fillStyle = W('#E8C04A');
      ctx.beginPath();
      ctx.arc(sx + sway * 0.7, base - 16 * k, 1.2 * k, 0, Math.PI * 2);
      ctx.fill();
    }
    // Arms out in front, raised high for the swing.
    const up = u.state === 'windup' ? 7 : u.state === 'swing' ? -2 : 2;
    // A mummy's wrappings across its body.
    if (look.wraps) {
      ctx.strokeStyle = W('#A89A78');
      ctx.lineWidth = 0.7 * k;
      ctx.beginPath();
      for (const y of [-19, -16, -13, -10]) {
        ctx.moveTo(sx - 5 * k + sway, base + y * k);
        ctx.lineTo(sx + 5 * k + sway, base + (y + 1.5) * k);
      }
      ctx.stroke();
    }
    // Bare arms; a vampire's in black sleeves, its pale hands clawed.
    ctx.strokeStyle = W(look.cape ? look.clothes : look.skin);
    ctx.lineWidth = 2.2 * k;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx + side * 3.5 * k + sway, base - 18 * k);
      ctx.lineTo(sx + face * 9 * k + side * 1.5 * k + sway, base - (17 + up) * k);
      ctx.stroke();
      if (look.cape) {
        ctx.fillStyle = W(look.skin);
        ctx.beginPath();
        ctx.arc(
          sx + face * 9.6 * k + side * 1.5 * k + sway,
          base - (17 + up) * k,
          1.2 * k,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    // A lolling green head with dark eyes (a vampire holds its still).
    const hx = sx + sway + (look.cape ? 0 : Math.sin(T * 2 + u.ph) * 0.8 * k);
    const hy = base - 25 * k;
    // A vampire's high stiff collar, standing up behind its head, red within.
    if (look.cape) {
      for (const [c, w, t] of [
        ['#100D14', 7.6, 8.4],
        ['#8E1626', 6.2, 7],
      ] as const) {
        ctx.fillStyle = W(c);
        ctx.beginPath();
        ctx.moveTo(hx - 3 * k, base - 20.6 * k);
        ctx.lineTo(hx - w * k, hy - t * k + 2 * k);
        ctx.lineTo(hx - 2 * k, hy - 1 * k);
        ctx.lineTo(hx + 2 * k, hy - 1 * k);
        ctx.lineTo(hx + w * k, hy - t * k + 2 * k);
        ctx.lineTo(hx + 3 * k, base - 20.6 * k);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = W(look.skin);
    ctx.beginPath();
    ctx.arc(hx, hy, 4.4 * k, 0, Math.PI * 2);
    ctx.fill();
    if (look.wraps) {
      ctx.strokeStyle = W('#A89A78');
      ctx.lineWidth = 0.6 * k;
      ctx.beginPath();
      ctx.moveTo(hx - 4 * k, hy - 2 * k);
      ctx.lineTo(hx + 4 * k, hy - 1 * k);
      ctx.moveTo(hx - 4 * k, hy + 2.4 * k);
      ctx.lineTo(hx + 4 * k, hy + 1.6 * k);
      ctx.stroke();
    }
    if (look.cape) {
      // Slicked black hair to a point.
      ctx.fillStyle = W('#15121A');
      ctx.beginPath();
      ctx.arc(hx, hy - 1.2 * k, 4.4 * k, Math.PI, Math.PI * 2);
      ctx.lineTo(hx, hy - 0.4 * k);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = look.eyes;
    for (const e of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(hx + face * 0.8 * k + e * 1.6 * k, hy - 0.3 * k, 0.9 * k, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(hx + face * 0.5 * k - 1.4 * k, hy + 2 * k, 2.8 * k, 0.8 * k);
    // A vampire's two fangs.
    if (look.cape) {
      ctx.fillStyle = W('#FFFFFF');
      for (const e of [-1, 1]) {
        const fx = hx + face * 0.5 * k + e * 0.9 * k;
        ctx.beginPath();
        ctx.moveTo(fx - 0.45 * k, hy + 2.6 * k);
        ctx.lineTo(fx + 0.45 * k, hy + 2.6 * k);
        ctx.lineTo(fx, hy + 3.9 * k);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (look.sword) {
      // A gold band on its brow, and a curved sword held out, raised high for the swing.
      ctx.fillStyle = W('#E2B33C');
      ctx.fillRect(hx - 4.4 * k, hy - 2.6 * k, 8.8 * k, 1.3 * k);
      const up = u.state === 'windup' ? 1 : u.state === 'swing' ? -0.6 : 0.2;
      const handX = sx + face * 9 * k + sway;
      const handY = base - 18 * k;
      ctx.strokeStyle = W('#C9CED6');
      ctx.lineWidth = 1.6 * k;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.quadraticCurveTo(
        handX + face * 6 * k,
        handY - (6 + up * 8) * k,
        handX + face * 3 * k,
        handY - (13 + up * 6) * k,
      );
      ctx.stroke();
      ctx.strokeStyle = W('#8A6A2A');
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.moveTo(handX - 2 * k, handY + 0.5 * k);
      ctx.lineTo(handX + 2 * k, handY - 0.5 * k);
      ctx.stroke();
    }
  }

  /** A lagoon creature: green and scaly, a fin for a crest, big pale eyes, gills, and webbed claws. */
  private drawLagoon(
    v: DrawView,
    u: Undead,
    sx: number,
    base: number,
    k: number,
    W: (c: string) => string,
    face: number,
    stride: number,
  ): void {
    const { ctx, T } = v;
    const hunch = Math.sin(u.ph * 4) * 0.8 * k;
    ctx.lineCap = 'round';
    ctx.strokeStyle = W('#1F4A34');
    ctx.lineWidth = 2.6 * k;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx + side * 2.2 * k, base - 9 * k);
      ctx.lineTo(sx + side * 2.2 * k + stride * side, base);
      ctx.stroke();
    }
    // The body, scaly, with a pale belly, and a fin down the back.
    ctx.fillStyle = W('#2F6B4A');
    ctx.beginPath();
    ctx.ellipse(sx, base - 15 * k + hunch, 5.6 * k, 7.4 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = W('#8FC49A');
    ctx.beginPath();
    ctx.ellipse(sx + face * 1.4 * k, base - 14 * k + hunch, 2.8 * k, 5 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = W('#1E5A3C');
    ctx.beginPath();
    ctx.moveTo(sx - face * 4.6 * k, base - 21 * k + hunch);
    ctx.lineTo(sx - face * 8.4 * k, base - 15 * k + hunch + Math.sin(T * 5 + u.ph) * k);
    ctx.lineTo(sx - face * 4.8 * k, base - 9 * k + hunch);
    ctx.closePath();
    ctx.fill();
    // Webbed claws, raised for the swipe.
    const up = u.state === 'windup' ? 7 : u.state === 'swing' ? -3 : 1;
    ctx.strokeStyle = W('#3E8A5E');
    ctx.lineWidth = 2.2 * k;
    for (const side of [-1, 1]) {
      const ex = sx + face * 8 * k + side * 1.6 * k;
      const ey = base - (16 + up) * k + hunch;
      ctx.beginPath();
      ctx.moveTo(sx + side * 3.8 * k, base - 19 * k + hunch);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.strokeStyle = W('#D8E6C0');
      ctx.lineWidth = 0.9 * k;
      for (let c = -1; c <= 1; c++) {
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex + face * 2.6 * k, ey + c * 1.6 * k - 1 * k);
        ctx.stroke();
      }
      ctx.strokeStyle = W('#3E8A5E');
      ctx.lineWidth = 2.2 * k;
    }
    // The head: a fin crest, big pale eyes with black pupils, gill slits.
    const hx = sx + face * 0.8 * k;
    const hy = base - 25 * k + hunch;
    ctx.fillStyle = W('#2F6B4A');
    ctx.beginPath();
    ctx.ellipse(hx, hy, 4.8 * k, 4.4 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = W('#1E5A3C');
    ctx.beginPath();
    ctx.moveTo(hx - 3.4 * k, hy - 2.6 * k);
    ctx.lineTo(hx - 1 * k, hy - 9 * k + Math.sin(T * 6 + u.ph) * 0.8 * k);
    ctx.lineTo(hx + 1.4 * k, hy - 6 * k);
    ctx.lineTo(hx + 3 * k, hy - 8 * k);
    ctx.lineTo(hx + 3.6 * k, hy - 2.6 * k);
    ctx.closePath();
    ctx.fill();
    for (const e of [-1, 1]) {
      ctx.fillStyle = '#E8F0B0';
      ctx.beginPath();
      ctx.arc(hx + face * 1 * k + e * 1.9 * k, hy - 0.6 * k, 1.5 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0A0F0C';
      ctx.beginPath();
      ctx.arc(hx + face * 1.5 * k + e * 1.9 * k, hy - 0.6 * k, 0.7 * k, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(10,30,20,.7)';
    ctx.lineWidth = 0.7 * k;
    for (let g = 0; g < 3; g++) {
      ctx.beginPath();
      ctx.moveTo(hx - face * 2.8 * k, hy + (1 + g * 1.1) * k);
      ctx.lineTo(hx - face * 1.6 * k, hy + (1.4 + g * 1.1) * k);
      ctx.stroke();
    }
  }

  private drawGhost(
    v: DrawView,
    u: Undead,
    sx: number,
    base: number,
    k: number,
    W: (c: string) => string,
  ): void {
    const { ctx, T } = v;
    const lift = (8 + Math.sin(u.ph * 2.4) * 3) * k;
    const top = base - lift - 26 * k;
    const bot = base - lift;
    ctx.globalAlpha *= 0.82;
    ctx.fillStyle = W('#EEF6F2');
    ctx.beginPath();
    ctx.moveTo(sx - 7 * k, bot);
    ctx.lineTo(sx - 7 * k, top + 8 * k);
    ctx.arc(sx, top + 8 * k, 7 * k, Math.PI, Math.PI * 2);
    ctx.lineTo(sx + 7 * k, bot);
    // A wavy hem, moving.
    for (let i = 3; i >= 0; i--) {
      const x = sx - 7 * k + (i * 14 * k) / 4;
      ctx.quadraticCurveTo(x + 1.75 * k, bot + (3 + Math.sin(T * 6 + i) * 1.5) * k, x, bot);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha /= 0.82;
    ctx.fillStyle = '#1E2227';
    for (const e of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sx + e * 2.6 * k, top + 8 * k, 1.3 * k, 2 * k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(sx, top + 13 * k, 1.4 * k, 1.8 * k, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawNecro(
    v: DrawView,
    u: Undead,
    sx: number,
    base: number,
    k: number,
    W: (c: string) => string,
    face: number,
  ): void {
    const { ctx, T } = v;
    // A dark robe to the floor, and a hood.
    ctx.fillStyle = W('#3B2550');
    ctx.beginPath();
    ctx.moveTo(sx - 7 * k, base);
    ctx.lineTo(sx - 4 * k, base - 22 * k);
    ctx.lineTo(sx + 4 * k, base - 22 * k);
    ctx.lineTo(sx + 7 * k, base);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = W('#2A1A3A');
    ctx.beginPath();
    ctx.arc(sx, base - 25 * k, 5 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7CFF9A';
    for (const e of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sx + face * 1 * k + e * 1.6 * k, base - 24.5 * k, 0.9 * k, 0, Math.PI * 2);
      ctx.fill();
    }
    // A staff with a little skull on it, glowing as it raises the dead.
    const raising = u.cd < 0.8 && !Horde.standing(u);
    const gx = sx + face * 8 * k;
    ctx.strokeStyle = W('#5E3D1C');
    ctx.lineWidth = 1.6 * k;
    ctx.beginPath();
    ctx.moveTo(gx, base);
    ctx.lineTo(gx, base - 30 * k);
    ctx.stroke();
    ctx.fillStyle = rgba('#7CFF9A', raising ? 0.6 + 0.3 * Math.sin(T * 12) : 0.25);
    ctx.beginPath();
    ctx.arc(gx, base - 32 * k, 5 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = W('#EDE8DA');
    ctx.beginPath();
    ctx.arc(gx, base - 32 * k, 2.4 * k, 0, Math.PI * 2);
    ctx.fill();
    // The big necromancer: a crown of bone spikes on its hood, and its staff flaring as it winds up to swing.
    // Necromanda's is the same, in gold and taller, a green gem in its middle.
    if (u.kind === 'necroElite' || u.kind === 'necromanda') {
      const boss = u.kind === 'necromanda';
      ctx.fillStyle = W(boss ? '#E2B33C' : '#EDE8DA');
      for (let i = -2; i <= 2; i++) {
        const cx = sx + i * 2 * k;
        ctx.beginPath();
        ctx.moveTo(cx - 1 * k, base - 29 * k);
        ctx.lineTo(cx, base - (32.5 + (i === 0 ? 1.5 : 0) + (boss ? 1.5 : 0)) * k);
        ctx.lineTo(cx + 1 * k, base - 29 * k);
        ctx.closePath();
        ctx.fill();
      }
      if (boss) {
        ctx.fillStyle = '#7CFF9A';
        ctx.beginPath();
        ctx.arc(sx, base - 30.2 * k, 0.9 * k, 0, Math.PI * 2);
        ctx.fill();
      }
      if (u.state === 'windup') {
        ctx.fillStyle = rgba('#B8FF7C', 0.35 + 0.25 * Math.sin(T * 20));
        ctx.beginPath();
        ctx.arc(gx, base - 32 * k, 8 * k, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
