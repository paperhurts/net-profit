import { describe, expect, it } from 'vitest';
import { GRID, INK, inkUsed, Pad, resized } from '../../src/data/doodle';
import { EGG_HATCH_MS, type Egg, eggDue, eggLeft, settleEggs } from '../../src/data/eggs';
import { CROPS, type Garden, growAll, plant, SPRINKLERS } from '../../src/data/garden';
import { walkable, walkerDepth } from '../../src/entities/walker';
import { fromGarden, PIER14, pushOffIsle14, toGarden } from '../../src/world/garden';
import { CRATES15, HOUSES15, KID_GATE, KID_ZONE } from '../../src/world/goatisle';
import { CAVES, inIceWater, keepUnderIce } from '../../src/world/icedive';
import { ISLE6, PIER6, pushOffIsle6 } from '../../src/world/isle6';
import { METAL_BRIDGE, pushOffMetalBridge } from '../../src/world/metalbridge';

const T0 = 1_700_000_000_000;
const MIN = 60_000;

/** Found by the sweep of December 2026: the garden, the drawing pad, eggs, and what stands in the way. */
describe('the garden, closed and with the clock put right', () => {
  const sprayed = (from: number, to: number): Garden => {
    const g: Garden = { seen: true, seeds: { tomato: 1 } };
    plant(g, 0, 'tomato', T0);
    g.spr = [{ k: 'goldsprinkler', u: 0, v: 0, beds: [0], from, to }];
    g.at = T0;
    return g;
  };

  it('a fruit that ripened in the spray while the game was shut is as Wet as one watched', () => {
    let shut = 0;
    let watched = 0;
    for (let k = 0; k < 160; k++) {
      const at = T0 + k * 977;
      const make = (): Garden => {
        const g: Garden = { seen: true, seeds: { tomato: 1 } };
        plant(g, 0, 'tomato', at);
        g.spr = [
          {
            k: 'goldsprinkler',
            u: 0,
            v: 0,
            beds: [0],
            from: at,
            to: at + SPRINKLERS.goldsprinkler.ms,
          },
        ];
        g.at = at;
        return g;
      };
      const a = make();
      growAll(a, at + 12 * MIN);
      const b = make();
      for (let t = 0; t <= 12 * MIN; t += 2000) growAll(b, at + t);
      const wet = (g: Garden) => (g.beds?.[0]?.mu ?? []).map((m) => m.includes('wet'));
      expect(wet(a)).toEqual(wet(b));
      shut += wet(a).filter(Boolean).length;
      watched += wet(b).filter(Boolean).length;
    }
    expect(shut).toBeGreaterThan(10);
    expect(shut).toBe(watched);
  });

  it('a sprinkler set down while the clock was ahead runs from now, and is taken up when it is done', () => {
    const g = sprayed(T0 + 600 * MIN, T0 + 610 * MIN);
    growAll(g, T0 + MIN);
    expect(g.spr?.[0]?.from).toBe(T0 + MIN);
    growAll(g, T0 + 12 * MIN);
    expect(g.spr ?? []).toHaveLength(0);
  });

  it('an egg laid while the clock was ahead waits its own time from when it is put right, not for years', () => {
    const e: Egg = {
      k: 'common',
      sp: 'bunny',
      from: 'gift',
      at: T0 + 9e9,
      due: T0 + 9e9 + EGG_HATCH_MS.common,
    };
    settleEggs([e], T0);
    expect(eggLeft(e, T0)).toBe(EGG_HATCH_MS.common);
    expect(eggDue(e, T0 + EGG_HATCH_MS.common)).toBe(true);
  });

  it('knows how long the tomato takes, so the spray above covers it', () => {
    expect(CROPS.tomato.grow * 1000).toBeLessThan(10 * MIN);
  });
});

describe('the drawing pad', () => {
  it('never resizes a piece off the edge, to come back at the other side', () => {
    const p: [number, number][] = [
      [GRID - 2, 10],
      [GRID - 1, 20],
    ];
    for (const [x, y] of resized(p, 80, 80)) {
      expect(x).toBeLessThan(GRID);
      expect(y).toBeLessThan(GRID);
    }
  });

  it('still rubs out with the ink all used', () => {
    const pad = new Pad();
    pad.setTool('pen');
    // Two-point lines till the pot is dry: cutting one in the middle needs more ink, not less.
    let row = 1;
    while (inkUsed(pad.strokes) < INK && row < 400) {
      const y = ((row * 0.37) % 1) * 0.9 + 0.05;
      pad.begin(0.05, y);
      pad.move(0.95, 1 - y);
      pad.end();
      row++;
    }
    const was = JSON.stringify(pad.strokes);
    pad.setTool('eraser');
    pad.begin(0.5, 0.5);
    pad.move(0.52, 0.52);
    pad.end();
    expect(JSON.stringify(pad.strokes)).not.toBe(was);
    expect(inkUsed(pad.strokes)).toBeLessThanOrEqual(INK);
  });

  it('rubs out only what the finger went over, with the ink all but used: the rest of the line is still there', () => {
    const pad = new Pad();
    pad.setTool('pen');
    pad.begin(2 / GRID, 10 / GRID);
    pad.move(60 / GRID, 10 / GRID);
    pad.end();
    // Scribbles till the pot is dry.
    for (let row = 0; inkUsed(pad.strokes) < INK && row < 200; row++) {
      const y = 0.4 + ((row * 0.13) % 0.55);
      pad.begin(0.05, y);
      for (let i = 1; i < 30; i++) pad.move(0.05 + i * 0.03, y + (i % 2 ? 0.05 : -0.05));
      pad.end();
    }
    expect(inkUsed(pad.strokes)).toBeGreaterThanOrEqual(INK - 2);
    pad.setTool('eraser');
    pad.begin(28.5 / GRID, 10.5 / GRID);
    pad.end();
    const row10 = pad.strokes.filter((s) => s.p.every(([, y]) => y === 10)).map((s) => s.p);
    const xs = row10.flat().map(([x]) => x);
    expect(Math.min(...xs)).toBeLessThan(4);
    expect(Math.max(...xs)).toBeGreaterThan(57);
    expect(row10).toHaveLength(2);
    expect(inkUsed(pad.strokes)).toBeLessThanOrEqual(INK);
  });

  it('finishes the line under the finger when another tool is picked', () => {
    const pad = new Pad();
    pad.setTool('pen');
    pad.begin(0.2, 0.2);
    pad.move(0.6, 0.6);
    pad.setTool('eraser');
    expect(pad.cur).toBeNull();
    expect(pad.strokes).toHaveLength(1);
  });
});

describe('piers, gates and houses', () => {
  it('a hull just over the end of a pier is put back off the end, not thrown out sideways', () => {
    const pad = 38;
    const a = { x: ISLE6.x + 2, y: PIER6.y1 + pad * 0.4 - 2, v: 100 };
    pushOffIsle6(a, pad);
    expect(Math.abs(a.x - ISLE6.x)).toBeLessThan(4);
    const [x, y] = fromGarden(PIER14.u1 + pad * 0.3 - 2, PIER14.v + 2);
    const g = { x, y, v: 100 };
    pushOffIsle14(g, pad);
    expect(Math.hypot(g.x - x, g.y - y)).toBeLessThan(4);
    expect(Math.abs(toGarden(g.x, g.y)[1] - PIER14.v)).toBeLessThan(4);
    // Alongside, still pushed off its side.
    const s = { x: ISLE6.x + 12, y: (PIER6.y0 + PIER6.y1) / 2 + 60, v: 100 };
    pushOffIsle6(s, pad);
    expect(Math.abs(s.x - ISLE6.x)).toBeGreaterThan(30);
    const m = { x: METAL_BRIDGE.x + METAL_BRIDGE.len / 2 + 36, y: METAL_BRIDGE.face - 30, v: 100 };
    const was = { ...m };
    pushOffMetalBridge(m, 38);
    expect(Math.hypot(m.x - was.x, m.y - was.y)).toBeLessThan(6);
  });

  it('the Kid Zone can be walked into by its gate and nowhere else, and the crates walked round', () => {
    const across = (panel: number) => {
      const a = ((panel + 0.5) / KID_GATE.of) * Math.PI * 2;
      for (let r = KID_ZONE.r - 8; r <= KID_ZONE.r + 8; r++)
        if (!walkable(KID_ZONE.x + Math.cos(a) * r, KID_ZONE.y + Math.sin(a) * r, 0)) return false;
      return true;
    };
    expect(across(KID_GATE.panel)).toBe(true);
    for (const p of [0, 6, 9, 12]) expect(across(p)).toBe(false);
    expect(walkable(CRATES15.x, CRATES15.y, 0)).toBe(false);
  });

  it('a figure in front of a house on Goat Isle sorts in front of it, all along its wall', () => {
    for (const h of HOUSES15) {
      const d = h.x1 + h.y1;
      for (const k of [0.1, 0.5, 0.9])
        expect(walkerDepth(h.x0 + (h.x1 - h.x0) * k, h.y1 + 6, 0, 0, null)).toBeGreaterThan(d);
    }
  });

  it('a diver swims out of the ice cave through its open mouth', () => {
    const c = CAVES[0] as (typeof CAVES)[number];
    const p = { x: c.x1 - 40, y: (c.y0 + c.y1) / 2 };
    expect(inIceWater(p.x, p.y, 12)).toBe(true);
    for (let i = 0; i < 80; i++) {
      p.x += 1.6;
      keepUnderIce(p, 12);
    }
    expect(p.x).toBeGreaterThan(c.x1 + 40);
  });
});
