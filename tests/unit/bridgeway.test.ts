import { describe, expect, it } from 'vitest';
import { Allies, STAFF_FAR } from '../../src/entities/allies';
import { CoastGuard } from '../../src/entities/coastguard';
import { Pirate } from '../../src/entities/pirate';
import { Turtles } from '../../src/entities/turtles';
import { ISLE12_DOCK, Walker } from '../../src/entities/walker';
import { BEACH, IR, IX, IY, roundBridge } from '../../src/world/island';
import { fromSkull, onPier12, PIER12 } from '../../src/world/isle12';
import { ARENAS, ROOMS } from '../../src/world/tower';
import { baseWorld } from './helpers/world';

/** Found by the second look at the December 2026 sweep's own fixes. */
describe('the Ten Cent Bridge is gone round, not into', () => {
  const far = { x: IX + 1800, y: IY + 1800, h: 0, v: 0 };

  it('a pirate on its way off gets away from anywhere round the bridge, whatever the screen', () => {
    const stuck: string[] = [];
    for (const dt of [1 / 60, 0.05])
      for (let deg = 150; deg <= 250; deg += 5)
        for (const r of [IR + 70, IR + 140, IR + 230, IR + 330, IR + 460, IR + 700]) {
          const a = (deg * Math.PI) / 180;
          const x = IX + Math.cos(a) * r;
          const y = IY + Math.sin(a) * r;
          if (Math.hypot(x - BEACH.x, y - BEACH.y) < BEACH.r + 50) continue;
          const p = new Pirate();
          const w = baseWorld({ earned: 1000, boat: { ...far, r: 1 } as never } as never);
          Object.assign(p.ship, { x, y, h: a, v: 0, state: 'leave' });
          let t = 0;
          while (p.ship.state === 'leave' && t < 70) {
            p.update(dt, w);
            t += dt;
          }
          if (p.ship.state === 'leave') stuck.push(`${deg}/${r}/${dt}`);
        }
    expect(stuck).toEqual([]);
  });

  it('the coast guard gets home to the dock from anywhere', () => {
    const stuck: string[] = [];
    for (let deg = 0; deg < 360; deg += 4)
      for (const r of [460, 700, 1100, 1800]) {
        const a = (deg * Math.PI) / 180;
        const g = new CoastGuard();
        const x = IX + Math.cos(a) * r;
        const y = IY + Math.sin(a) * r;
        if (Math.hypot(x - BEACH.x, y - BEACH.y) < BEACH.r + 50) continue;
        Object.assign(g.ship, { x, y, h: a, v: 0, state: 'back' });
        const w = baseWorld({ boat: { ...far, r: 1 } as never });
        for (let t = 0; t < 60 && g.ship.state !== 'home'; t += 1 / 30) g.update(1 / 30, w);
        if (g.ship.state !== 'home') stuck.push(`${deg}/${r}`);
      }
    expect(stuck).toEqual([]);
  });

  it('turtles go on round the island past it', () => {
    let seed = 7;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    let stuck = 0;
    for (let k = 0; k < 6; k++) {
      const all = new Turtles(rng);
      const w = baseWorld({ rng, started: false, boat: { ...far, r: 1 } as never });
      const last = all.turtles.map((t) => ({ tx: t.tx, ty: t.ty, since: 0 }));
      for (let t = 0; t < 900; t += 0.05) {
        all.update(0.05, w);
        all.turtles.forEach((q, i) => {
          const l = last[i] as (typeof last)[number];
          if (q.tx !== l.tx || q.ty !== l.ty) Object.assign(l, { tx: q.tx, ty: q.ty, since: 0 });
          else l.since += 0.05;
        });
      }
      stuck += last.filter((l) => l.since > 180).length;
    }
    expect(stuck).toBe(0);
  });

  it('leaves a way that does not cross it alone', () => {
    expect(roundBridge(IX + 500, IY, IX + 900, IY + 40, 56)).toEqual([IX + 900, IY + 40]);
    expect(roundBridge(IX - 900, IY + 400, IX - 1400, IY + 500, 56)).toEqual([IX - 1400, IY + 500]);
  });
});

describe('back aboard on Skull Island', () => {
  it('from the end of the pier, by the bow, as well as from where it landed', () => {
    const w = new Walker();
    w.state = 'ashore';
    w.dock = ISLE12_DOCK;
    (w as unknown as { wandered: boolean }).wandered = true;
    const at = (v: number) => {
      [w.x, w.y] = fromSkull(0, v);
      return w.nearBoat;
    };
    expect(onPier12(...fromSkull(0, PIER12.v1 - 4))).toBe(true);
    for (const back of [4, 12, 30, 62, 80])
      expect([back, at(PIER12.v1 - back)]).toEqual([back, true]);
    expect(at(PIER12.v1 - 160)).toBe(false);
  });
});

describe('one the summoning staff called up', () => {
  it('goes to a foe further off than it may be left behind, and stays at it', () => {
    const R = ROOMS[ARENAS.large] as (typeof ROOMS)[number];
    const allies = new Allies();
    const foe = { x: R.x + 90, y: R.y, head: 20, hits: 0, hit: () => foe.hits++ };
    allies.findTarget = (x, y, r) => (Math.hypot(foe.x - x, foe.y - y) < r ? (foe as never) : null);
    const a = allies.call(R.x - 120, R.y, 'vampire', true, 40);
    const w = baseWorld({ figure: { x: R.x - 130, y: R.y, vx: 0, vy: 0 } });
    for (let t = 0; t < 12; t += 1 / 60) allies.update(1 / 60, w);
    expect(Math.hypot(a.x - R.x + 130, a.y - R.y)).toBeGreaterThan(STAFF_FAR);
    expect(foe.hits).toBeGreaterThan(2);
  });
});
