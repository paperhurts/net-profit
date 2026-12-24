import { afterEach, describe, expect, it } from 'vitest';
import { DRONE_COLOURS } from '../../src/data/drone';
import { RUNS } from '../../src/data/slalom';
import { STAGES_UP } from '../../src/data/treehouse';
import { Diver } from '../../src/entities/diver';
import { DroneFlight } from '../../src/entities/droneflight';
import type { DrawView } from '../../src/entities/entity';
import type { GoatCave } from '../../src/entities/goatcave';
import { Slalom } from '../../src/entities/slalom';
import { Climb } from '../../src/entities/treehouse';
import { IceRun, icePool, leftToCatch } from '../../src/fishing/icefish';
import { bridgeSolids, drawBridgeBack } from '../../src/render/bridgein';
import { drawDive } from '../../src/render/dive';
import { drawDroneFlight } from '../../src/render/droneflight';
import { drawFogMap } from '../../src/render/fogmap';
import { type CaveFrame, drawBonk } from '../../src/render/goatcave';
import { drawIceScene } from '../../src/render/icefish';
import { drawSquawk } from '../../src/render/minions';
import { drawSlalom, skiDrop } from '../../src/render/slalom';
import { readFont, setTextScale, textScale } from '../../src/render/textscale';
import { climbFrame, drawClimb } from '../../src/render/treehouse';
import { FOG_IN } from '../../src/world/fogsea';
import { BRIDGE_OBS, ROOMS, type Room } from '../../src/world/tower';
import { trenchPlants, trenchShoals } from '../../src/world/trench';
import { fakeView } from './helpers/view';

/** A context that keeps the font each word was written in. */
function fontCtx(w: number) {
  const fonts = new Map<string, string>();
  const props: Record<string, unknown> = { canvas: { width: w, height: w }, font: '' };
  const ctx = new Proxy(props, {
    get(t, k: string) {
      if (k in t) return t[k];
      // A word is as wide as its letters, each six tenths of the font's size.
      if (k === 'measureText')
        return (s: string) => ({ width: s.length * 0.6 * (px(t.font as string) || 10) });
      if (k === 'createLinearGradient' || k === 'createRadialGradient')
        return () => ({ addColorStop() {} });
      return (...a: unknown[]) => {
        if (k === 'fillText') fonts.set(a[0] as string, t.font as string);
      };
    },
    set(t, k: string, v) {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, fonts };
}
const px = (font: string | undefined) => Number(/(\d+(?:\.\d+)?)px/.exec(font ?? '')?.[1]);

describe('the words drawn on a canvas, at the text size', () => {
  afterEach(() => setTextScale(1));

  it('are as they were until the game sets a size, and anything that is not one reads as 1', () => {
    expect(textScale()).toBe(1);
    setTextScale(1.5);
    expect(textScale()).toBe(1.5);
    for (const odd of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      setTextScale(odd);
      expect(textScale()).toBe(1);
    }
  });

  it("grow on a map: the fog sea's names are half as big again at Bigger, and nothing else moves", () => {
    const view = { boat: { x: FOG_IN.x, y: FOG_IN.y, h: Math.PI }, seen: true, T: 0.7 };
    const normal = fontCtx(400);
    drawFogMap(normal.ctx, 400, 400, view);
    setTextScale(1.5);
    const bigger = fontCtx(400);
    drawFogMap(bigger.ctx, 400, 400, view);
    expect([...bigger.fonts.keys()]).toEqual([...normal.fonts.keys()]);
    for (const name of ['Tomb Island', 'Way out']) {
      expect(px(normal.fonts.get(name))).toBe(11);
      expect(px(bigger.fonts.get(name))).toBe(16);
    }
  });

  it('readFont: the size times the text size; brought down to fit its room, but never under Normal, and at Normal never at all', () => {
    const { ctx } = fontCtx(400);
    // Normal: as given, whatever the room.
    expect(readFont(ctx, 800, 15, 'sans-serif', 'a long line of words', 10)).toBe(15);
    expect(ctx.font).toBe('800 15px sans-serif');
    setTextScale(1.5);
    expect(readFont(ctx, 800, 15, 'sans-serif')).toBe(23);
    // Twenty letters at 23 are 276 wide: in 240 they fit at 20.
    expect(readFont(ctx, 800, 15, 'sans-serif', 'a long line of words', 240)).toBe(20);
    expect(ctx.font).toBe('800 20px sans-serif');
    // The widest of several sets the size for all; and no room at all still leaves the size it is at Normal.
    expect(readFont(ctx, 800, 15, 'sans-serif', ['short', 'a long line of words'], 240)).toBe(20);
    expect(readFont(ctx, 800, 15, 'sans-serif', 'a long line of words', 10)).toBe(15);
  });

  it('grow on the ski run: its clock, its name and how it goes; and with bigger words the run is drawn lower, under its bars', () => {
    const look = { shirt: '#E4572E', hair: '#2B2A26', skin: '#E8B98F' };
    const sl = new Slalom(RUNS.bunny);
    sl.showHowTo();
    const normal = fontCtx(390);
    drawSlalom(normal.ctx, 390, 780, sl, look, 0, 106);
    expect(px(normal.fonts.get('0.0'))).toBe(22);
    expect(px(normal.fonts.get('Bunny Slope'))).toBe(13);
    expect(px(normal.fonts.get('The Bunny Slope'))).toBe(20);
    expect(px(normal.fonts.get('Steer through the gates'))).toBe(15);
    expect(skiDrop(780, 106, 390)).toBe(0);
    setTextScale(1.5);
    const bigger = fontCtx(390);
    drawSlalom(bigger.ctx, 390, 780, sl, look, 0, 225);
    expect([...bigger.fonts.keys()]).toEqual([...normal.fonts.keys()]);
    expect(px(bigger.fonts.get('0.0'))).toBe(33);
    expect(px(bigger.fonts.get('The Bunny Slope'))).toBe(30);
    // No word is smaller than at Normal, where it has had to fit.
    for (const [word, font] of bigger.fonts)
      expect(px(font), word).toBeGreaterThanOrEqual(px(normal.fonts.get(word)));
    // The bars end at 225 + 66 x 1.5: the horizon, at 27% of the screen at Normal, is just under them.
    expect(780 * 0.27 + skiDrop(780, 225, 390)).toBe(225 + 99 + 8);
    // A screen tall enough that the bars still end over the horizon moves nothing.
    expect(skiDrop(2000, 225, 390)).toBe(0);
  });

  it('grow on the Treehouse Climb: its clock, its stage and how it goes; the stage starts under the deeper bars, the pegs on a row of their own', () => {
    const look = { shirt: '#E4572E', hair: '#2B2A26', skin: '#E8B98F' };
    const nest = STAGES_UP[3];
    if (!nest) throw new Error("no crow's nest");
    const c = new Climb(nest, 1);
    c.showHowTo();
    const normal = fontCtx(390);
    drawClimb(normal.ctx, 390, 780, c, look, 0, { top: 106 });
    expect(px(normal.fonts.get('0.0'))).toBe(22);
    expect(px(normal.fonts.get("Crow's Nest"))).toBe(13);
    expect(px(normal.fonts.get('Pegs'))).toBe(11);
    expect(px(normal.fonts.get("The Crow's Nest"))).toBe(20);
    expect(climbFrame(390, 780, 106, c, 0).top).toBe(106 + 54);
    setTextScale(1.5);
    const bigger = fontCtx(390);
    drawClimb(bigger.ctx, 390, 780, c, look, 0, { top: 225 });
    expect([...bigger.fonts.keys()]).toEqual([...normal.fonts.keys()]);
    expect(px(bigger.fonts.get('0.0'))).toBe(33);
    expect(px(bigger.fonts.get('Pegs'))).toBe(17);
    expect(px(bigger.fonts.get("The Crow's Nest"))).toBe(30);
    for (const [word, font] of bigger.fonts)
      expect(px(font), word).toBeGreaterThanOrEqual(px(normal.fonts.get(word)));
    // Eight pegs do not fit beside the hearts at this size: the bars are 70 deep, not 50, times the size.
    expect(climbFrame(390, 780, 225, c, 0).top).toBe(225 + 4 + 70 * 1.5);
    // A stage with no pegs has no such row.
    const planks = STAGES_UP[0];
    if (!planks) throw new Error('no first stage');
    expect(climbFrame(390, 780, 225, new Climb(planks, 1), 0).top).toBe(225 + 4 + 50 * 1.5);
  });

  it('keep how it goes off the buttons on a short phone, over the bars if it must', () => {
    const look = { shirt: '#E4572E', hair: '#2B2A26', skin: '#E8B98F' };
    /** The boxes drawn round, and where each word is, on a 320 by 568 phone. */
    const drawn = (f: (ctx: CanvasRenderingContext2D) => void) => {
      const { ctx } = fontCtx(320);
      const cards: number[][] = [];
      const words = new Map<string, number>();
      const seen = new Proxy(ctx, {
        get(t, k: string) {
          if (k === 'roundRect') return (...a: number[]) => cards.push(a);
          if (k === 'fillText') return (s: string, _x: number, y: number) => words.set(s, y);
          return Reflect.get(t, k);
        },
        set: (t, k, v) => Reflect.set(t, k, v),
      });
      f(seen);
      const [, y = 0, , h = 0] = cards.at(-1) ?? [];
      return { top: y, foot: y + h, words };
    };
    const sl = new Slalom(RUNS.bunny);
    sl.showHowTo();
    const planks = STAGES_UP[0];
    if (!planks) throw new Error('no first stage');
    const c = new Climb(planks, 1);
    c.showHowTo();
    // Where the trick button's top left corner is, and the top of the arrows.
    const trick = { x: 206, y: 443 };
    const arrows = 400;
    for (const [k, top] of [
      [1, 106],
      [1.25, 190],
      [1.5, 225],
    ] as const) {
      setTextScale(k);
      const ski = drawn((ctx) => drawSlalom(ctx, 320, 568, sl, look, 0, top, [], undefined, trick));
      expect(ski.foot, `skiing at ${k}`).toBeLessThanOrEqual(trick.y);
      expect(ski.words.get('Tap Trick! to start now')).toBeLessThan(ski.foot);
      const climb = drawn((ctx) =>
        drawClimb(ctx, 320, 568, c, look, 0, { top, room: 568 - arrows + 8 }),
      );
      expect(climb.foot, `climbing at ${k}`).toBeLessThan(arrows);
      expect(climb.words.get('Tap Jump to start now')).toBeLessThan(climb.foot);
      // The clock is there under it only when there is room for both.
      for (const d of [ski, climb])
        if (d.words.has('0.0')) expect(d.words.get('0.0')).toBeLessThan(d.top);
        else expect(d.top).toBe(top);
    }
  });

  it('keep how a climb goes between the arrows and the jump button on a phone on its side', () => {
    const look = { shirt: '#E4572E', hair: '#2B2A26', skin: '#E8B98F' };
    const planks = STAGES_UP[0];
    if (!planks) throw new Error('no first stage');
    const c = new Climb(planks, 1);
    c.showHowTo();
    setTextScale(1.5);
    const cards: number[][] = [];
    const { ctx } = fontCtx(667);
    const seen = new Proxy(ctx, {
      get: (t, k: string) =>
        k === 'roundRect' ? (...a: number[]) => cards.push(a) : Reflect.get(t, k),
      set: (t, k, v) => Reflect.set(t, k, v),
    });
    // The arrows end at 168 and the jump button starts at 551: 2 x (333.5 - 168) - 16 between them, about the middle.
    drawClimb(seen, 667, 375, c, look, 0, { top: 154, room: 24, wide: 315 });
    const [x = 0, , w = 0] = cards.at(-1) ?? [];
    expect(w).toBe(320);
    expect(x).toBeGreaterThan(168);
    expect(x + w).toBeLessThan(551);
  });

  it("grow where a mini-game or a character says them: the drone's card and numbers, the dive's air, the ice hole's tally, the parrot's bubble, Bonk!", () => {
    const at = (draw: (ctx: CanvasRenderingContext2D) => void) => {
      const c = fontCtx(390);
      draw(c.ctx);
      return c.fonts;
    };
    const both = (draw: (ctx: CanvasRenderingContext2D) => void) => {
      setTextScale(1);
      const normal = at(draw);
      setTextScale(1.5);
      const bigger = at(draw);
      setTextScale(1);
      return { normal, bigger };
    };
    // The drone, its battery flat: the card's words half as big again, and the number of rings in its box.
    const flat = new DroneFlight(1101, 40, 1);
    flat.gates.length = 0;
    for (let i = 0; i < 60 * 30 && flat.state === 'fly'; i++) flat.step(1 / 60, 0, 0);
    expect(flat.state).not.toBe('fly');
    const drone = both((ctx) => drawDroneFlight(ctx, 390, 780, flat, DRONE_COLOURS[0][1], 1, 225));
    expect(px(drone.normal.get('Battery flat!'))).toBe(22);
    expect(px(drone.bigger.get('Battery flat!'))).toBe(33);
    expect(px(drone.normal.get('0'))).toBe(16);
    expect(px(drone.bigger.get('0'))).toBe(24);
    // The dive: Air and how deep.
    const diver = new Diver();
    diver.y = 600;
    const dive = both((ctx) =>
      drawDive(
        ctx,
        390,
        780,
        3,
        {
          diver,
          plants: trenchPlants(),
          shoals: trenchShoals(),
          hull: '#E4572E',
          trim: '#FFF6E5',
          bubbles: [],
        },
        160,
      ),
    );
    expect(px(dive.normal.get('Air'))).toBe(14);
    expect(px(dive.bigger.get('Air'))).toBe(21);
    expect(px(dive.bigger.get('600 deep'))).toBeGreaterThan(14);
    // The ice hole: one line at Normal; at Bigger two, to keep off the buttons at the bottom left.
    const run = new IceRun(icePool(1));
    const left = leftToCatch(run.pool);
    const ice = both((ctx) => drawIceScene(ctx, 390, 780, run, 0, left));
    expect(px(ice.normal.get(`On the line 0/5  ·  ${left} left today`))).toBe(13);
    expect(px(ice.bigger.get('On the line 0/5'))).toBe(20);
    expect(px(ice.bigger.get(`${left} left today`))).toBe(20);
    // The parrot: his words, and the BLEEP over a rude one; on a narrow screen, brought down to fit, never under 12.
    const view = (ctx: CanvasRenderingContext2D): DrawView => ({ ...fakeView().v, ctx });
    const line = 'Batten down the {B}es!';
    const parrot = both((ctx) => drawSquawk(view(ctx), 195, 300, line, 1, 390));
    expect(px(parrot.normal.get('BLEEP'))).toBe(12);
    expect(px(parrot.bigger.get('BLEEP'))).toBe(18);
    const narrow = both((ctx) => drawSquawk(view(ctx), 100, 300, line, 1, 150));
    expect(px(narrow.normal.get('BLEEP'))).toBe(12);
    expect(px(narrow.bigger.get('BLEEP'))).toBeGreaterThanOrEqual(12);
    expect(px(narrow.bigger.get('BLEEP'))).toBeLessThan(18);
    // Bonk! in the goat cave.
    const frame: CaveFrame = {
      ...({} as CaveFrame),
      k: 2,
      X: (x: number) => x,
      Y: (y: number) => y,
    };
    const cave = { bonk: { x: 10, y: 10, t: 0.5 } } as GoatCave;
    const bonk = both((ctx) => drawBonk(ctx, cave, frame));
    expect(px(bonk.normal.get('Bonk!'))).toBe(22);
    expect(px(bonk.bigger.get('Bonk!'))).toBe(33);
  });

  it('do not grow where they are part of the picture: the signs over the bridge’s doors', () => {
    const signs = () => {
      const c = fontCtx(390);
      const v: DrawView = { ...fakeView().v, ctx: c.ctx };
      drawBridgeBack(v, ROOMS[BRIDGE_OBS] as Room, BRIDGE_OBS, 390, 780, {
        talk: 0,
        slap: 0,
        news: 0,
      });
      for (const s of bridgeSolids(v, BRIDGE_OBS, { talk: 0, slap: 0, news: 0 })) s.f();
      return c.fonts;
    };
    const normal = signs();
    setTextScale(1.5);
    const bigger = signs();
    expect(normal.size).toBeGreaterThan(0);
    expect([...bigger]).toEqual([...normal]);
  });
});
