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
