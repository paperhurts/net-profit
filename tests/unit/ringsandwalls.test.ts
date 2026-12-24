import { describe, expect, it } from 'vitest';
import {
  parseBarge,
  SEA_ISLES_MAX,
  seaBridgeTap,
  seaIsleTap,
  seaTarTap,
} from '../../src/data/barge';
import { seaWater as anglerRing, DEEP_WATER } from '../../src/entities/anglerfish';
import { BODY_HALF, BODY_R, seaWater as levRing, roomBeside } from '../../src/entities/leviathan';
import { DRAGON_HP, TarDragon } from '../../src/entities/tardragon';
import { Horde } from '../../src/entities/undead';
import { walkable } from '../../src/entities/walker';
import { GOAT_ISLE } from '../../src/world/goatisle';
import { inStone16, stoneBetween, TOMB_ISLE } from '../../src/world/tombisle';
import { ELITES16, HAUNTS16 } from '../../src/world/tombundead';
import { baseWorld } from './helpers/world';

// What the December 2026 sweep found of beasts and blows going through what is in their way.

/** Pairs of spots either side of a wall of the maze, close enough for a sword to reach across. */
function acrossWalls(): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (let x = TOMB_ISLE.x - 380; x < TOMB_ISLE.x + 380; x += 9)
    for (let y = TOMB_ISLE.y - 380; y < TOMB_ISLE.y + 380; y += 9)
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [Math.SQRT1_2, Math.SQRT1_2],
        [Math.SQRT1_2, -Math.SQRT1_2],
      ] as const)
        if (
          inStone16(x, y, 0) &&
          walkable(x - dx * 11, y - dy * 11, 0) &&
          walkable(x + dx * 11, y + dy * 11, 0)
        )
          out.push([x - dx * 11, y - dy * 11, x + dx * 11, y + dy * 11]);
  return out;
}

describe("Tomb Island's walls", () => {
  const pairs = acrossWalls();
  it('stand between two spots either side of one, and not along a corridor', () => {
    expect(pairs.length).toBeGreaterThan(100);
    for (const p of pairs) expect(stoneBetween(...p)).toBe(true);
    expect(stoneBetween(0, 0, 40, 40)).toBe(false);
  });

  it('stop the sword mummy: nobody is struck, or swung at, through one', () => {
    let hits = 0;
    let swings = 0;
    for (const [ax, ay, bx, by] of pairs.filter((_, i) => i % 40 === 0)) {
      const h = new Horde({ x: ax, y: ay, r: 90 }, [{ kind: 'mummyElite', x: ax, y: ay }]);
      h.blocked = stoneBetween;
      h.onHit = () => hits++;
      h.onWindup = () => swings++;
      const u = h.list[0] as Horde['list'][number];
      const w = baseWorld({ figure: { x: bx, y: by, vx: 0, vy: 0 } });
      for (let t = 0; t < 3; t += 1 / 30) {
        u.x = ax;
        u.y = ay;
        h.update(1 / 30, w);
      }
    }
    expect([hits, swings]).toEqual([0, 0]);
  });

  it('stop a spear too, but at a ghost, which floats through them; along a corridor one flies as ever', () => {
    for (const [ax, ay, bx, by] of pairs.filter((_, i) => i % 40 === 0))
      for (const kind of ['zombie', 'ghost'] as const) {
        const h = new Horde({ x: ax, y: ay, r: 90 }, [{ kind, x: ax, y: ay }]);
        const u = h.list[0] as Horde['list'][number];
        u.state = 'walk';
        h.blocked = stoneBetween;
        const seen = kind === 'ghost' ? u : null;
        expect([h.target(bx, by, 150), h.nearest(bx, by, 150)]).toEqual([seen, seen]);
        // On the same side of it, a step off.
        expect(h.target(ax + 1, ay, 150)).toBe(u);
        // In a room, where nothing is asked of the walls.
        h.blocked = null;
        expect(h.target(bx, by, 150)).toBe(u);
      }
  });

  it('are never where a necromancer raises its skeleton', () => {
    const necro = ELITES16.find((h) => h.spawns.some((s) => s.kind === 'necroElite'));
    if (!necro) throw new Error('no big necromancer');
    let raised = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.2) {
      const h = new Horde(necro, necro.spawns);
      h.onRaise = (q) => {
        raised++;
        expect(walkable(q.x, q.y, 99)).toBe(true);
      };
      const u = h.list[0] as Horde['list'][number];
      const w = baseWorld({
        figure: { x: u.x + Math.cos(a) * 90, y: u.y + Math.sin(a) * 90, vx: 0, vy: 0 },
      });
      for (let t = 0; t < 9; t += 1 / 30) h.update(1 / 30, w);
    }
    expect(raised).toBeGreaterThan(10);
    expect(HAUNTS16.length).toBeGreaterThan(0);
  });
});

describe('the leviathan', () => {
  it('never rises on Goat Isle, and rises where it always did away from it', () => {
    for (let a = 0; a < Math.PI * 2; a += 0.1)
      for (const off of [500, 700, 900, 1100]) {
        const x = GOAT_ISLE.x + Math.cos(a) * off;
        const y = GOAT_ISLE.y + Math.sin(a) * off;
        const h = a + Math.PI;
        const d = roomBeside(GOAT_ISLE, x, y, h, 600);
        if (!d) continue;
        const mx = x + Math.cos(h) * d;
        const my = y + Math.sin(h) * d;
        for (let s = -BODY_HALF; s <= BODY_HALF; s += 20)
          expect(
            Math.hypot(mx - Math.sin(h) * s - GOAT_ISLE.x, my + Math.cos(h) * s - GOAT_ISLE.y),
          ).toBeGreaterThan(GOAT_ISLE.r + BODY_R);
      }
    expect(roomBeside(GOAT_ISLE, GOAT_ISLE.x + 4000, GOAT_ISLE.y, 0, 600)).toBe(600);
  });

  it('in the ring rises clear of an island from end to end where it can, and somewhere where it cannot', () => {
    const ring = { x: 0, y: 0, r: 1500 };
    const isle = { x: 450, y: 250, r: 220 };
    const land = (x: number, y: number) => Math.hypot(x - isle.x, y - isle.y) < isle.r + 60;
    const water = levRing({ x: 900, y: 0 }, ring, land);
    const d = water.room(-300, 0, 0, 700);
    expect(d).toBeGreaterThan(0);
    for (let s = -BODY_HALF; s <= BODY_HALF; s += 20) expect(land(-300 + d, s)).toBe(false);
    const everywhere = levRing({ x: 900, y: 0 }, ring, (x, y) => Math.abs(y) > 90 && x > -9999);
    expect(everywhere.room(-300, 0, 0, 700)).toBeGreaterThan(0);
  });
});

describe('the anglerfish', () => {
  it('comes back up as far from the boat as its ring allows, never under it', () => {
    let n = 0;
    const rng = () => {
      n = (n * 16807 + 11) % 2147483647;
      return n / 2147483647;
    };
    for (const r of [800, 1100, 1500]) {
      const w = anglerRing({ x: 0, y: 0, r });
      for (let k = 0; k < 40; k++) {
        const [x, y] = w.lurk(rng, { x: 0, y: 0 }, 1300);
        expect(Math.hypot(x, y)).toBeGreaterThan(r * 0.6);
      }
    }
  });

  it('keeps off Goat Isle, where a boat ties up to sell', () => {
    expect(DEEP_WATER.inWater(GOAT_ISLE.x, GOAT_ISLE.y)).toBe(false);
    expect(DEEP_WATER.inWater(GOAT_ISLE.x + GOAT_ISLE.r + 200, GOAT_ISLE.y)).toBe(false);
  });
});

describe('the Battle Barge', () => {
  it('flies two tar dragons apart, not one on top of the other', () => {
    const [a, b] = [-0.5, 0.5].map((nth) => {
      const d = new TarDragon({ x: 0, y: 0 }, () => true);
      d.here = true;
      d.turn = nth * 0.9;
      d.lag = Math.abs(nth) * 0.9 + (nth > 0 ? 0.45 : 0);
      d.wake();
      return d;
    }) as [TarDragon, TarDragon];
    let near = 0;
    let steps = 0;
    const w = baseWorld({ figure: { x: 20, y: 20, vx: 0, vy: 0 } });
    for (let t = 0; t < 40; t += 1 / 30) {
      a.update(1 / 30, w);
      b.update(1 / 30, w);
      if (t < 4) continue;
      steps++;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 20) near++;
    }
    expect(a.hp + b.hp).toBe(DRAGON_HP * 2);
    expect(near / steps).toBeLessThan(0.15);
  });

  it('gives back every piece of the map it let you put down', () => {
    let isles: ReturnType<typeof seaIsleTap> = [];
    let tar: ReturnType<typeof seaTarTap> = [];
    let bridges: ReturnType<typeof seaBridgeTap> = [];
    let kept = 0;
    for (let k = 0; k < 4000; k++) {
      const a = k * 2.399963;
      const r = 0.5 + ((k * 7919) % 5000) / 10000;
      const p = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      isles = seaIsleTap([], p);
      tar = seaTarTap([], p);
      bridges = seaBridgeTap([], p);
      const back = parseBarge(JSON.parse(JSON.stringify({ isles })));
      const backTar = parseBarge(JSON.parse(JSON.stringify({ tar })));
      const backBridge = parseBarge(JSON.parse(JSON.stringify({ bridges })));
      expect(back.isles).toHaveLength(isles.length);
      expect(backTar.tar).toHaveLength(tar.length);
      expect(backBridge.bridges).toHaveLength(bridges.length);
      kept += isles.length;
    }
    expect(kept).toBeGreaterThan(200);
    expect(SEA_ISLES_MAX).toBe(5);
  });
});
