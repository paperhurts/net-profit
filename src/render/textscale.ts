/**
 * How much bigger the words drawn on a canvas are: the Text size setting (ui/textsize.ts), part two. The page's own
 * buttons and cards are zoomed by CSS, which cannot reach words painted on a canvas, so whatever paints words that are
 * there to be read (the floating words, a cutscene's lines, the names on the maps) multiplies its size by this. Words
 * that are part of the picture, a sign on a wall or a letter on a flag, do not: they would outgrow what they are
 * written on.
 *
 * One number for every canvas, set by the game when the size is changed and 1 until then, so a renderer drawn on its
 * own, as the tests draw them, is as it was.
 */

let scale = 1;

/** Set by the game: the text size's zoom. Anything that is not a size above nothing reads as 1. */
export function setTextScale(k: number): void {
  scale = Number.isFinite(k) && k > 0 ? k : 1;
}

/** Multiply a canvas font's size, and whatever is laid out round it, by this. */
export function textScale(): number {
  return scale;
}

/**
 * Set the font for words there to be read: `size` pixels times the text scale. Bigger words do not always fit where
 * the old ones did, so with `words` and the `room` they have, the size comes down until the widest fits, though never
 * under what it is at Normal. At Normal the size is as given whatever the room, so nothing there moves. Answers the
 * size set.
 */
export function readFont(
  ctx: CanvasRenderingContext2D,
  weight: number | string,
  size: number,
  family: string,
  words?: string | readonly string[],
  room?: number,
): number {
  let px = Math.round(size * scale);
  ctx.font = `${weight} ${px}px ${family}`;
  if (scale > 1 && words !== undefined && room !== undefined) {
    let wide = 0;
    for (const w of typeof words === 'string' ? [words] : words)
      wide = Math.max(wide, ctx.measureText(w).width);
    if (wide > room) {
      px = Math.max(Math.round(size), Math.floor((px * room) / wide));
      ctx.font = `${weight} ${px}px ${family}`;
    }
  }
  return px;
}
