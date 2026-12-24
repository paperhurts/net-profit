import { describe, expect, it } from 'vitest';
import { petStats, TRAINERS, type Trainer } from '../../src/data/petfight';
import { PetFight, READY_T } from '../../src/entities/petfight';
import { onPrairie, Prairie10 } from '../../src/entities/prairie10';
import { Tarling } from '../../src/entities/tarling';
import { groundZ } from '../../src/entities/walker';
import { drawWorn } from '../../src/render/badges';
import { drawCraft } from '../../src/render/flotilla';
import { drawRoster } from '../../src/render/hq';
import { isle12Solids } from '../../src/render/isle12';
import { chemTop } from '../../src/render/tarsea';
import { PIER6 } from '../../src/world/isle6';
import { POND } from '../../src/world/isle10';
import { fromSkull, TOWER12 } from '../../src/world/isle12';
import { fakeView } from './helpers/view';
import { baseWorld } from './helpers/world';

/** Found by the sweep of December 2026: things drawn in the wrong place, over the wrong thing, or not at all. */
describe('drawn where they are', () => {
  it('flies your flag on Skull Island once Skrill is beaten, and not before', () => {
    const f = fakeView();
    let flags = 0;
    for (const s of isle12Solids(f.v)) s.f();
    for (const s of isle12Solids(f.v, () => flags++)) s.f();
    expect(flags).toBe(1);
    expect(fromSkull(TOWER12.u, TOWER12.v).every(Number.isFinite)).toBe(true);
  });

  it('a companion on a pier is drawn up on its planks, and its badge with it', () => {
    const x = (PIER6.x0 + PIER6.x1) / 2;
    const y = (PIER6.y0 + PIER6.y1) / 2;
    expect(groundZ(x, y)).toBeGreaterThan(4);
    const zs: number[] = [];
    const f = fakeView();
    const py = f.v.py;
    f.v.py = (a, b, z = 0) => {
      if (a === x && b === y) zs.push(z);
      return py(a, b, z);
    };
    const t = new Tarling();
    Object.assign(t, { free: true, with: true, x, y });
    t.drawBody(f.v);
    expect(Math.max(...zs)).toBeGreaterThanOrEqual(groundZ(x, y));
    zs.length = 0;
    const worn = { badge: 'heal', shield: 0, shieldMax: 0, flash: 0 } as unknown as Parameters<
      typeof drawWorn
    >[4];
    drawWorn(f.v, x, y, 20, worn, groundZ(x, y));
    expect(Math.max(...zs)).toBe(groundZ(x, y) + 27);
  });

  it('the chemistry boat has its flask and chimney among its parts, whichever way it goes', () => {
    const f = fakeView();
    const toward = chemTop(f.v, { x: 0, y: 0, h: Math.PI / 4 }).map((p) => p.d);
    const away = chemTop(f.v, { x: 0, y: 0, h: Math.PI / 4 + Math.PI }).map((p) => p.d);
    // Both are aft: behind the cabin (at about 0) coming toward you, in front of it going away.
    expect(Math.max(...toward)).toBeLessThan(-4);
    expect(Math.min(...away)).toBeGreaterThan(4);
  });

  it('the roll-call board has room for as many friends as there are', () => {
    const marks = (n: number) => {
      const f = fakeView();
      const at: string[] = [];
      f.v.ctx.moveTo = ((x: number, y: number) => {
        at.push(`${x.toFixed(2)},${y.toFixed(2)}`);
      }) as typeof f.v.ctx.moveTo;
      drawRoster(f.v, 0, 0, new Array(n).fill(true));
      return at;
    };
    for (const n of [5, 10, 11, 14]) {
      const at = marks(n);
      expect(new Set(at).size).toBe(at.length);
    }
  });
});

describe('the ring', () => {
  const start = (tr: Trainer) => {
    const f = new PetFight(petStats('strong', 'pounce', 1), tr);
    for (let t = 0; t < READY_T + 0.05; t += 1 / 60) f.step(1 / 60, 0, 0);
    return f;
  };

  it('the last blow fades once a fight is over, so the beaten pet is still seen', () => {
    const f = start(TRAINERS[0] as Trainer);
    f.phase = 'over';
    f.foe.hurt = 0.3;
    f.you.biteT = 0.2;
    for (let i = 0; i < 60; i++) f.step(1 / 60, 0, 0);
    expect(f.foe.hurt).toBe(0);
    expect(f.you.biteT).toBe(0);
  });

  it('dust goes up where a slam has landed, and only then', () => {
    const f = start(TRAINERS[0] as Trainer);
    expect(f.slammed).toBe(false);
    let saw = false;
    for (let i = 0; i < 60 * 12 && f.phase === 'fight'; i++) {
      const was = f.foeState;
      f.step(1 / 60, 1, 0);
      if (was === 'wind' && f.foeState === 'open') saw = saw || f.slammed;
    }
    expect(saw).toBe(true);
  });
});

describe("island 10's bison", () => {
  it('goes round the pond to its place in the herd, and stands still when it cannot get there', () => {
    const p = new Prairie10();
    const w = baseWorld({ figure: { x: POND.x + 400, y: POND.y, vx: 0, vy: 0 } });
    const b = p.bison[0];
    if (!b) throw new Error('no bison');
    // Its place straight across the pond from where it stands.
    const side = [0, 1, 2, 3, 4, 5, 6, 7]
      .map((k) => (k * Math.PI) / 4)
      .find(
        (a) =>
          onPrairie(POND.x + Math.cos(a) * (POND.r + 24), POND.y + Math.sin(a) * (POND.r + 24)) &&
          onPrairie(POND.x - Math.cos(a) * (POND.r + 24), POND.y - Math.sin(a) * (POND.r + 24)),
      );
    expect(side).toBeDefined();
    const a = side as number;
    b.x = POND.x + Math.cos(a) * (POND.r + 24);
    b.y = POND.y + Math.sin(a) * (POND.r + 24);
    const [tx, ty] = [POND.x - Math.cos(a) * (POND.r + 24), POND.y - Math.sin(a) * (POND.r + 24)];
    const from = Math.hypot(b.x - tx, b.y - ty);
    let still = 0;
    for (let i = 0; i < 60 * 40; i++) {
      p.herd = { x: tx - b.dx, y: ty - b.dy, tx: tx - b.dx, ty: ty - b.dy, grazeT: 5 };
      const [x, y, step] = [b.x, b.y, b.step];
      p.update(1 / 60, w);
      if (Math.hypot(b.x - x, b.y - y) < 1e-6 && b.step !== step) still++;
    }
    expect(still).toBe(0);
    expect(Math.hypot(b.x - tx, b.y - ty)).toBeLessThan(from * 0.5);
  });

  it('is back where it lives at every landing', () => {
    const p = new Prairie10();
    const was = p.bison.map((b) => [b.x, b.y]);
    for (const b of p.bison) b.x += 60;
    p.herd.x += 60;
    p.home();
    expect(p.bison.map((b) => [b.x, b.y])).toEqual(was);
  });
});

describe('the airboat', () => {
  it('has its rider behind the fan going away and in front of it coming toward you', () => {
    const order = (h: number) => {
      const f = fakeView();
      const seen: string[] = [];
      f.v.ctx.stroke = (() => {
        seen.push(f.v.ctx.strokeStyle as string);
      }) as typeof f.v.ctx.stroke;
      drawCraft(f.v, { kind: 'airboat', x: 0, y: 0, h, v: 0 } as never, () => seen.push('rider'));
      return seen.indexOf('rider') - seen.indexOf('#E4572E');
    };
    expect(order(Math.PI / 4)).toBeGreaterThan(0);
    expect(order(Math.PI / 4 + Math.PI)).toBeLessThan(0);
  });
});
