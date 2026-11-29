import { afterEach, describe, expect, it } from 'vitest';
import { drawFogMap } from '../../src/render/fogmap';
import { setTextScale, textScale } from '../../src/render/textscale';
import { FOG_IN } from '../../src/world/fogsea';

/** A context that keeps the font each word was written in. */
function fontCtx(w: number) {
  const fonts = new Map<string, string>();
  const props: Record<string, unknown> = { canvas: { width: w, height: w }, font: '' };
  const ctx = new Proxy(props, {
    get(t, k: string) {
      if (k in t) return t[k];
      if (k === 'measureText') return (s: string) => ({ width: s.length * 6 });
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
});
