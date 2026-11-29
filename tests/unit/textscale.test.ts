import { afterEach, describe, expect, it } from 'vitest';
import { RUNS } from '../../src/data/slalom';
import { STAGES_UP } from '../../src/data/treehouse';
import { Slalom } from '../../src/entities/slalom';
import { Climb } from '../../src/entities/treehouse';
import { drawFogMap } from '../../src/render/fogmap';
import { drawSlalom, skiDrop } from '../../src/render/slalom';
import { readFont, setTextScale, textScale } from '../../src/render/textscale';
import { climbFrame, drawClimb } from '../../src/render/treehouse';
import { FOG_IN } from '../../src/world/fogsea';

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
    expect(skiDrop(780, 106)).toBe(0);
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
    expect(780 * 0.27 + skiDrop(780, 225)).toBe(225 + 99 + 8);
    // A screen tall enough that the bars still end over the horizon moves nothing.
    expect(skiDrop(2000, 225)).toBe(0);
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
});
