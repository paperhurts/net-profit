import { describe, expect, it } from 'vitest';
import { Allies } from '../../src/entities/allies';
import { Diver } from '../../src/entities/diver';
import { CLEAR_RETURN, Monkeys } from '../../src/entities/monkeys';
import {
  CIRCLE_T,
  DIVE_T,
  Pelican,
  RISE_T,
  SPIT_T,
  WADDLE_T,
  WAKE_T,
} from '../../src/entities/pelican';
import { GRAB_REST, OPEN_T, PrisonParty } from '../../src/entities/prisonparty';
import { Skrill } from '../../src/entities/skrill';
import { pickUp } from '../../src/entities/spread';
import { Horde } from '../../src/entities/undead';
import { walkable } from '../../src/entities/walker';
import { ABYSS_SITE } from '../../src/world/abyss';
import { type DiveSite, TRENCH_SITE } from '../../src/world/divesite';
import { ICE_SITE } from '../../src/world/icedive';
import { LAGOON_SITE } from '../../src/world/lagoondive';
import { subSite } from '../../src/world/subsea';
import {
  ARENAS,
  CRYPT,
  ontoFloor,
  ROOF10,
  ROOMS,
  type Room,
  SKRILL_TOP,
} from '../../src/world/tower';
import { WRECK_CHEST, WRECK_SITE } from '../../src/world/wreck';
import { baseWorld } from './helpers/world';

// Places the December 2026 sweep found where the game froze, or left a player with no way on.

const fig = (x: number, y: number) => ({ x, y, vx: 0, vy: 0 });

describe('nothing freezes the game', () => {
  it('a raised ally landing the blow that wins the room, which clears them all, is no fault', () => {
    const R = ROOMS[CRYPT] as Room;
    const allies = new Allies();
    for (let i = 0; i < 3; i++) allies.call(R.x + i * 6, R.y);
    let blows = 0;
    allies.findTarget = () => ({
      x: R.x,
      y: R.y,
      hit: () => {
        blows++;
        allies.clear();
      },
      stun: () => {},
    });
    const w = baseWorld({ figure: fig(R.x + 20, R.y) });
    expect(() => {
      for (let t = 0; t < 4; t += 1 / 30) allies.update(1 / 30, w);
    }).not.toThrow();
    expect(blows).toBeGreaterThan(0);
  });
});

describe('Swim back up ends the dive from anywhere in the water', () => {
  /** Every spot on a grid the diver could be, and the ones it never comes up from. */
  const stuck = (site: DiveSite, step: number, sub = false) => {
    const pad = sub ? 20 : 12;
    const out: string[] = [];
    let tried = 0;
    for (let x = pad; x < site.w; x += step)
      for (let y = 30; y < site.d; y += step) {
        if (!site.inWater(x, y, pad)) continue;
        tried++;
        const d = new Diver();
        d.reset(75, site, 0, sub);
        if (d.cage) {
          d.cage.go = 'wait';
          d.cage.y = site.cage ?? site.d;
        }
        d.x = x;
        d.y = y;
        d.surface();
        let up = false;
        for (let t = 0; t < 90 && !up; t += 1 / 30) up = d.update(1 / 30, 0, 0) === 'surfaced';
        if (!up) out.push(`${x},${y}`);
      }
    expect(tried).toBeGreaterThan(20);
    return out;
  };
  for (const [name, site, step, sub] of [
    ['the wreck', WRECK_SITE, 12, false],
    ['the trench', TRENCH_SITE, 45, false],
    ['the lagoon', LAGOON_SITE, 24, false],
    ['under the ice', ICE_SITE, 24, false],
    ['the abyss', ABYSS_SITE, 90, false],
    ['a patch of the far deep', subSite(42), 60, true],
  ] as [string, DiveSite, number, boolean][])
    it(name, () => expect(stuck(site, step, sub)).toEqual([]));

  it("from beside the wreck's chest, under the deck, inside a quarter of a minute", () => {
    const d = new Diver();
    d.reset(75, WRECK_SITE);
    d.x = WRECK_CHEST.x + 8;
    d.y = WRECK_CHEST.y - 10;
    d.surface();
    let t = 0;
    while (t < 15 && d.update(1 / 60, 0, 0) !== 'surfaced') t += 1 / 60;
    expect(t).toBeLessThan(15);
  });
});

describe('a boss does not follow a bonked-out figure home', () => {
  it('the pelican whose dive took the last heart is back on its nest, whole', () => {
    const R = ROOMS[ROOF10] as Room;
    const p = new Pelican(R);
    // The game's own way: at no hearts the tower is left, and everything in it put back.
    let out = false;
    p.onHit = (_n, by) => {
      if (by !== 'scoop') return;
      out = true;
      p.reset();
    };
    const at = fig(R.x + 40, R.y + 40);
    const round = WAKE_T + WADDLE_T + SPIT_T + RISE_T + CIRCLE_T + DIVE_T + 0.5;
    for (let t = 0; t < round && !out; t += 1 / 60) p.update(1 / 60, baseWorld({ figure: at }));
    expect(out).toBe(true);
    expect(p.up).toBe(false);
    // And ashore somewhere else it stays there.
    for (let t = 0; t < 8; t += 1 / 60) p.update(1 / 60, baseWorld({ figure: fig(0, 0) }));
    expect(p.up).toBe(false);
  });

  it('a pelican awake when the figure leaves its roof goes back to its nest', () => {
    const R = ROOMS[ROOF10] as Room;
    const p = new Pelican(R);
    for (let t = 0; t < WAKE_T + 0.5; t += 1 / 60)
      p.update(1 / 60, baseWorld({ figure: fig(R.x + 40, R.y + 40) }));
    expect(p.up).toBe(true);
    p.update(1 / 60, baseWorld({ figure: null }));
    expect(p.up).toBe(false);
  });

  it("Skrill's bolts taking the last heart leave him by his throne, not aiming", () => {
    const R = ROOMS[SKRILL_TOP] as Room;
    const s = new Skrill(R);
    let out = false;
    s.onHit = () => {
      out = true;
      s.reset();
    };
    const w = baseWorld({ figure: fig(R.x, R.y) });
    s.wake();
    s.state = 'spell';
    s.t = 0;
    s.bolts = [{ x: R.x, y: R.y }];
    for (let t = 0; t < 4 && !out; t += 1 / 60) s.update(1 / 60, w);
    expect(out).toBe(true);
    expect(s.up).toBe(false);
  });
});

describe("the Heron's men hold Skrill now and then, not for good", () => {
  it('over a minute he is let go long enough to swing his sword and take to his wings', () => {
    const R = ROOMS[SKRILL_TOP] as Room;
    const s = new Skrill(R);
    const p = new PrisonParty(R, s);
    s.onWake = () => p.openNow();
    let swings = 0;
    let rises = 0;
    let grabs = 0;
    s.onWindup = () => swings++;
    s.onRise = () => rises++;
    p.onGrab = () => grabs++;
    // A figure that keeps close to him, the worst case: he has no reason to walk off from the men.
    for (let t = 0; t < 60; t += 1 / 60) {
      const w = baseWorld({ figure: fig(s.x + 24, s.y + 24) });
      s.update(1 / 60, w);
      p.update(1 / 60, w);
    }
    expect(grabs).toBeGreaterThan(3);
    expect(grabs).toBeLessThan((60 - OPEN_T) / GRAB_REST + 2);
    expect(swings).toBeGreaterThan(5);
    expect(rises).toBeGreaterThan(3);
  });
});

describe('camps and crowds', () => {
  it('a camp that does not respawn stays beaten', () => {
    const R = ROOMS[ARENAS.medium] as Room;
    const camp = new Monkeys(R, 2, 0, false);
    for (const m of camp.list) while (m.hp > 0) camp.hit(m, 1, R.x, R.y);
    expect(camp.cleared).toBe(true);
    for (let t = 0; t < CLEAR_RETURN + 20; t += 0.1)
      camp.update(0.1, baseWorld({ figure: fig(R.x, R.y) }));
    expect(camp.cleared).toBe(true);
    expect(camp.list.every((m) => m.state === 'gone')).toBe(true);
  });

  it('a skeleton knocked out against the wall walks back in after the figure', () => {
    const R = ROOMS[ARENAS.medium] as Room;
    const h = new Horde(R, [{ kind: 'skeleton', x: R.x, y: R.y }]);
    const u = h.list[0] as Horde['list'][number];
    const w = baseWorld({ figure: fig(R.x, R.y) });
    h.update(1 / 30, w);
    u.x = R.x + R.r - 13;
    u.y = R.y;
    for (let t = 0; t < 4; t += 1 / 30) h.update(1 / 30, w);
    expect(Math.hypot(u.x - R.x, u.y - R.y)).toBeLessThan(R.r - 40);
  });

  it('whoever is called up beside a figure at the wall stands on the floor', () => {
    const R = ROOMS[ARENAS.small] as Room;
    for (let a = 0; a < Math.PI * 2; a += 0.3) {
      const x = R.x + Math.cos(a) * (R.r - 13);
      const y = R.y + Math.sin(a) * (R.r - 13);
      const at = ontoFloor(x + Math.cos(a) * 30, y + Math.sin(a) * 30);
      expect(walkable(at.x, at.y, 5)).toBe(true);
      const ally = new Allies().call(x + Math.cos(a) * 30, y + Math.sin(a) * 30);
      expect(walkable(ally.x, ally.y, 5)).toBe(true);
      const m = new Monkeys(R, 0, 0, false).summon(x + Math.cos(a) * 30, y + Math.sin(a) * 30);
      expect(walkable(m.x, m.y, 5)).toBe(true);
    }
    // Out of doors, where they are asked for.
    expect(ontoFloor(123, -456)).toEqual({ x: 123, y: -456 });
  });
});

describe('the army on the move', () => {
  it('sets off after the figure, not back along where it has been, however long it paced about first', () => {
    const trail = [];
    // The figure walked off 200 to the right and back, twice, while a follower stood 30 up from where it began.
    for (let k = 0; k < 4; k++)
      for (let x = 0; x <= 200; x += 5) trail.push({ x: k % 2 ? 200 - x : x, y: 0 });
    for (let y = 5; y <= 120; y += 5) trail.push({ x: 0, y });
    pickUp(trail, 0, 30);
    // From its own side of the last way out: nothing left of the pacing.
    expect(trail.every((c) => c.x === 0)).toBe(true);
    expect(trail[0]?.y).toBeGreaterThan(20);
    expect(trail.at(-1)).toEqual({ x: 0, y: 120 });
  });
});
