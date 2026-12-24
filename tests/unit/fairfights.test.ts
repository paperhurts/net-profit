import { describe, expect, it } from 'vitest';
import { amongBoxes } from '../../src/core/depth';
import { type SeaIsle, seaSpotsClear } from '../../src/data/barge';
import { EMBLEMS, FLAG_COLORS, flagShapes, PATTERNS } from '../../src/data/flag';
import { AWAY } from '../../src/data/harpoon';
import { spearAt } from '../../src/data/spear';
import { Anglerfish, JAWS_SEEN } from '../../src/entities/anglerfish';
import { DeepOne } from '../../src/entities/deepone';
import { Gulper, ZONE } from '../../src/entities/gulper';
import { MeteorSerpent } from '../../src/entities/meteor';
import { Horde } from '../../src/entities/undead';
import { walkable } from '../../src/entities/walker';
import { stealthDepth } from '../../src/render/stealth';
import { SOLIDS } from '../../src/world/stealth';
import { HULL_OFF, ISLE_BERTH, JETTY, keepOffIsle } from '../../src/world/tarisle';
import {
  FAKE_AT,
  FAKE_RISE,
  NECROMANDA_AT,
  TOP_BOXES,
  TOP_THRONE,
  TOP_TOMB,
} from '../../src/world/tombcastle';
import { entry, ROOMS, TOMB_TOP } from '../../src/world/tower';
import { baseWorld } from './helpers/world';

const DT = 1 / 60;

/** Fights that were lost or won unfairly, each found by the sweep of December 2026. */
describe('a harpoon fired in time', () => {
  it("counts on the Deep One's eye though it shuts before the harpoon lands; one fired at a tentacle never hurts the eye", () => {
    const d = new DeepOne();
    d.state = 'fight';
    d.eye = true;
    const at = d.mark();
    expect(at).not.toBeNull();
    const was = d.resolve;
    d.eye = false;
    d.harpoon(1, at, true);
    expect(d.resolve).toBe(was - 1);
    // One not fired in time does nothing, as ever.
    d.harpoon(1);
    expect(d.resolve).toBe(was - 1);
    // The tentacle let go before the harpoon got there: the open eye is not what it was fired at.
    d.grab = { x: 0, y: 0, t: 0, held: true } as unknown as NonNullable<DeepOne['grab']>;
    const arm = d.mark();
    d.grab = null;
    d.eye = true;
    d.harpoon(1, arm, true);
    expect(d.resolve).toBe(was - 1);
  });

  it('counts on Star though he takes off before it lands, and not once he is back on his loop', () => {
    const m = new MeteorSerpent();
    m.state = 'down';
    const at = m.mark();
    const was = m.resolve;
    m.state = 'takeoff';
    m.z = 90;
    m.harpoon(1, at, true);
    expect(m.resolve).toBe(was - 1);
    m.harpoon(1);
    expect(m.resolve).toBe(was - 1);
    m.state = 'haunt';
    m.harpoon(1, at, true);
    expect(m.resolve).toBe(was - 1);
  });
});

describe('a warning before the bite', () => {
  it('the gulper never bites in the first second of its hunt, even right under the boat', () => {
    const g = new Gulper();
    let bites = 0;
    let hunted = false;
    g.onBite = () => bites++;
    g.onHunt = () => {
      hunted = true;
    };
    const w = baseWorld({ hullScale: 1.6, boat: { x: g.x + 20, y: g.y, h: 0, v: 200 } });
    for (let t = 0; t < 30 && !hunted; t += DT) g.update(DT, w);
    expect(hunted).toBe(true);
    for (let t = 0; t < 0.95; t += DT) g.update(DT, w);
    expect(bites).toBe(0);
  });

  it('a gulper driven off stays off its two minutes though something else eats the boat', () => {
    const g = new Gulper();
    const w = baseWorld({ hullScale: 1.6, boat: { x: g.x + 200, y: g.y, h: 0, v: 200 } });
    for (let t = 0; t < 20 && !g.mark(); t += DT) g.update(DT, w);
    while (!g.harpoon(1)) if (!g.mark()) g.update(DT, w);
    g.reset();
    let hunts = 0;
    g.onHunt = () => hunts++;
    const near = baseWorld({
      hullScale: 1.6,
      boat: { x: (ZONE.x0 + ZONE.x1) / 2, y: 0, h: 0, v: 0 },
    });
    for (let t = 0; t < AWAY - 5; t += 0.1) g.update(0.1, near);
    expect(hunts).toBe(0);
  });

  it("the anglerfish's jaws stand open long enough to be seen before they shut on a boat beside them", () => {
    const a = new Anglerfish();
    a.state = 'opening';
    a.t = 0;
    let bit = -1;
    let t = 0;
    a.onBite = () => {
      bit = t;
    };
    const w = baseWorld({ dark: 1, hullScale: 1.6, boat: { x: a.x + 40, y: a.y, h: 0, v: 0 } });
    for (; t < 3 && bit < 0; t += DT) a.update(DT, w);
    expect(bit).toBeGreaterThan(JAWS_SEEN - 0.05);
  });
});

describe('undead led off as far as they follow', () => {
  const horde = () => {
    const h = new Horde({ x: 0, y: 0, r: 100 }, [{ kind: 'zombie', x: 0, y: 0 }]);
    h.blocked = () => false;
    return h;
  };
  const at = (x: number) => baseWorld({ figure: { x, y: 0, vx: 0, vy: 0 } });

  it('come on as far as they can be woken from, so there is no spot to stand and spear them safely', () => {
    const h = horde();
    let hits = 0;
    h.onHit = () => hits++;
    for (let t = 0; t < 20 && !hits; t += DT) h.update(DT, at(150));
    // (The ground here is nobody's land, so a zombie cannot walk it: a ghost would. It is woken all the same.)
    expect(h.list[0]?.state).not.toBe('wait');
  });

  it('go home and are whole again once the figure is out of their sight', () => {
    const h = horde();
    const u = h.list[0] as (typeof h.list)[number];
    h.update(DT, at(60));
    h.hit(u, 3, 0, 0);
    expect(u.hp).toBeLessThan(u.spec.hp);
    for (let t = 0; t < 11; t += DT) h.update(DT, at(400));
    expect(u.hp).toBe(u.spec.hp);
    expect([u.x, u.y]).toEqual([u.hx, u.hy]);
  });

  it('are not speared from past there as they go: one step back in, and they are', () => {
    const h = horde();
    const u = h.list[0] as (typeof h.list)[number];
    u.state = 'walk';
    for (const find of [h.target, h.nearest]) {
      expect(find.call(h, 161, 0, 400)).toBeNull();
      expect(find.call(h, 150, 0, 400)).toBe(u);
    }
    // In a room there is no such edge.
    h.blocked = null;
    expect(h.target(161, 0, 400)).toBe(u);
  });

  it('in a room indoors stay as they were hurt', () => {
    const h = horde();
    h.blocked = null;
    const u = h.list[0] as (typeof h.list)[number];
    h.update(DT, at(60));
    h.hit(u, 3, 0, 0);
    const hp = u.hp;
    for (let t = 0; t < 11; t += DT) h.update(DT, at(400));
    expect(u.hp).toBe(hp);
  });
});

describe('Necromanda out of his fake tomb', () => {
  /** Someone who stands still, at the way in or somewhere else, and throws the moment the spear is ready, whichever way
   * is best for them: the blows that reach them. */
  const stood = (level: number, withSkeleton: boolean, at = entry(TOMB_TOP)) => {
    const R0 = ROOMS[TOMB_TOP] as (typeof ROOMS)[number];
    const f = { x: at.x, y: at.y, vx: 0, vy: 0 };
    const h = new Horde(R0, []);
    const he = h.raise(FAKE_RISE.x, FAKE_RISE.y, 'necromanda');
    he.hp = FAKE_AT;
    if (withSkeleton) h.callUp(he, f.x, f.y, 60);
    let hits = 0;
    h.onHit = () => hits++;
    const sp = spearAt(level);
    const w = baseWorld({ figure: f });
    const flying: { u: (typeof h.list)[number]; t: number }[] = [];
    let cd = 0;
    for (let t = 0; t < 30 && he.state !== 'fall'; t += DT) {
      h.update(DT, w);
      cd -= DT;
      const u = h.target(f.x, f.y, sp?.range ?? 0);
      if (u && cd <= 0) {
        cd = sp?.reload ?? 1;
        flying.push({ u, t: Math.hypot(u.x - f.x, u.y - f.y) / 420 });
      }
      for (const s of flying) {
        s.t -= DT;
        if (s.t <= 0 && s.t > -DT && Horde.up(s.u)) h.hit(s.u, sp?.power ?? 1, f.x, f.y);
      }
    }
    return hits;
  };

  it('has a skeleton with him, so nobody spears his last five hits away stood still at the door', () => {
    expect(stood(3, true)).toBeGreaterThan(0);
    // As it was: it could be done without a scratch.
    expect(stood(3, false)).toBe(0);
  });

  it('nor from anywhere else in the hall, with the best spear there is', () => {
    const R0 = ROOMS[TOMB_TOP] as (typeof ROOMS)[number];
    let spots = 0;
    const free: string[] = [];
    for (let dx = -R0.r; dx <= R0.r; dx += 20)
      for (let dy = -R0.r; dy <= R0.r; dy += 20) {
        const at = { x: R0.x + dx, y: R0.y + dy };
        if (!walkable(at.x, at.y, 0)) continue;
        // Within a throw of him.
        if (Math.hypot(at.x - FAKE_RISE.x, at.y - FAKE_RISE.y) > (spearAt(4)?.range ?? 0)) continue;
        spots++;
        for (const level of [3, 4]) if (!stood(level, true, at)) free.push(`${level}: ${dx},${dy}`);
      }
    expect(spots).toBeGreaterThan(100);
    expect(free).toEqual([]);
  });
});

describe('walls, tombs and jetties', () => {
  it("the great tomb and the throne at the top of Tomb Island's castle stand in the way, with a way round them", () => {
    for (const p of [TOP_TOMB, TOP_THRONE]) expect(walkable(p.x, p.y, 99)).toBe(false);
    for (const p of [NECROMANDA_AT, FAKE_RISE, entry(TOMB_TOP)])
      expect(walkable(p.x, p.y, 99)).toBe(true);
    // And he goes round them: from before his throne to a figure stood still square behind the tomb.
    const R0 = ROOMS[TOMB_TOP] as (typeof ROOMS)[number];
    for (const [dx, dy] of [
      [32, 32],
      [0, 34],
      [-30, 26],
      [30, 0],
    ] as const) {
      const h = new Horde(R0, [{ kind: 'necromanda', ...NECROMANDA_AT }]);
      let hits = 0;
      h.onHit = () => hits++;
      const w = baseWorld({
        figure: { x: TOP_TOMB.x + dx, y: TOP_TOMB.y + dy, vx: 0, vy: 0 },
      });
      for (let t = 0; t < 14 && !hits; t += DT) h.update(DT, w);
      expect([dx, dy, hits]).toEqual([dx, dy, 1]);
    }
    // From close behind it too, whichever way he turned last and however fast the screen: he paced to and fro there for ever.
    for (const dt of [0.008, 1 / 60, 0.05])
      for (const side of [1, -1] as const)
        for (const [fx, fy] of [
          [-30, 5],
          [-30, 35],
          [-34, 20],
          [-26, 20],
        ] as const) {
          const h = new Horde(R0, [{ kind: 'necromanda', x: R0.x - 10, y: R0.y - 50 }]);
          (h.list[0] as { side: 1 | -1 }).side = side;
          let hits = 0;
          h.onHit = () => hits++;
          const w = baseWorld({ figure: { x: R0.x + fx, y: R0.y + fy, vx: 0, vy: 0 } });
          for (let t = 0; t < 10 && !hits; t += dt) h.update(dt, w);
          expect([dt, side, fx, fy, hits > 0]).toEqual([dt, side, fx, fy, true]);
        }
    const R = ROOMS[TOMB_TOP];
    for (const b of TOP_BOXES)
      expect(Math.hypot(b.x0 - (R?.x ?? 0), b.y0 - (R?.y ?? 0))).toBeLessThan(200);
  });

  it('someone in front of a long wall sorts in front of all of it, and someone behind it behind', () => {
    const wall = { x0: 0, y0: 0, x1: 200, y1: 20, d: 220 };
    for (const x of [5, 60, 120, 195]) {
      expect(amongBoxes(x, 26, [wall])).toBeGreaterThan(wall.d);
      expect(amongBoxes(x, -6, [wall])).toBeLessThan(wall.d);
    }
    for (const s of SOLIDS) {
      const d = s.x1 + s.y1;
      expect(stealthDepth((s.x0 + s.x1) / 2, s.y1 + 6, false)).toBeGreaterThan(d);
    }
  });

  it("the chemistry boat goes round the tar island's jetty, not through it, and still ties up at its berth", () => {
    for (const from of [-60, 60]) {
      const b = { x: JETTY.x + from, y: JETTY.y1 - 30, v: 120 };
      for (let i = 0; i < 120; i++) {
        b.x -= Math.sign(from) * 2;
        keepOffIsle(b);
        expect(Math.abs(b.x - JETTY.x)).toBeGreaterThanOrEqual(JETTY.half + HULL_OFF - 0.01);
      }
    }
    const berth = { ...ISLE_BERTH, v: 0 };
    keepOffIsle(berth);
    expect([berth.x, berth.y]).toEqual([ISLE_BERTH.x, ISLE_BERTH.y]);
  });

  it('two bosses are never put on one spot by an island on the map', () => {
    for (const r of [800, 1100, 1500]) {
      const spots = [-0.5, -0.25, 0, 0.25, 0.5].map((a) => ({
        x: Math.cos(-Math.PI * 0.75 + a) * r * 0.6,
        y: Math.sin(-Math.PI * 0.75 + a) * r * 0.6,
      }));
      for (let k = 0; k < 40; k++) {
        const isles: SeaIsle[] = [0, 1, 2].map((i) => ({
          x: Math.cos(k * 0.7 + i * 2.1) * 0.55,
          y: Math.sin(k * 0.7 + i * 2.1) * 0.55,
        }));
        const out = seaSpotsClear(spots, isles, r);
        out.forEach((a, i) => {
          for (const b of out.slice(0, i))
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(90);
        });
      }
    }
  });
});

it("a flag's emblem can always be seen against its field and its pattern", () => {
  const emblem = EMBLEMS.indexOf('star');
  FLAG_COLORS.forEach((_, field) => {
    FLAG_COLORS.forEach((accent, a) => {
      if (a === field) return;
      PATTERNS.forEach((name, pattern) => {
        if (name === 'plain' || name === 'border') return;
        const all = flagShapes({ field, accent: a, pattern, emblem }, 30, 20);
        const star = all[all.length - 1];
        expect([field, a, name, star?.c]).not.toEqual([field, a, name, accent]);
        expect(star?.c).not.toBe(FLAG_COLORS[field]);
      });
    });
  });
});
