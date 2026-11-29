/**
 * The Text size setting (the owner, 2026-11-29: "Big text setting yes", after a legally blind friend of hers could not
 * read how to sail): Normal, Big or Bigger. The page's buttons, cards and messages grow as one (index.html zooms
 * everything but the sea by `--ts`), so what is tapped grows with what is read; the sea, the boat and the net do not
 * change at any size. The page turns pinch zoom off, since a pinch would fight the drag that steers, so this is the only
 * way to bigger words: its button is on the title card and by the sound button, where it can be found without reading
 * anything small.
 *
 * Kept on the device, in a key of its own beside the save, as the tester panel's switch is: a save carried to another
 * phone does not bring big text with it, and no save changes shape.
 */

export type TextSize = 'normal' | 'big' | 'bigger';
/** In the order a tap on the button steps through them. */
export const TEXT_SIZES: readonly TextSize[] = ['normal', 'big', 'bigger'];
/** How much bigger the page's buttons, cards and messages are drawn (my picks, hers to change). */
export const TEXT_SCALE: Readonly<Record<TextSize, number>> = { normal: 1, big: 1.25, bigger: 1.5 };
export const TEXT_NAMES: Readonly<Record<TextSize, string>> = {
  normal: 'Normal',
  big: 'Big',
  bigger: 'Bigger',
};
/** Where the device keeps it. Normal is kept as no key at all. */
export const TEXT_KEY = 'netprofit.textsize';

/** Anything but a size reads as Normal. */
export function parseTextSize(v: unknown): TextSize {
  return TEXT_SIZES.includes(v as TextSize) ? (v as TextSize) : 'normal';
}

/** The size a tap on the button goes to: the next one up, and from the biggest back to Normal. */
export function nextTextSize(s: TextSize): TextSize {
  return TEXT_SIZES[(TEXT_SIZES.indexOf(s) + 1) % TEXT_SIZES.length] ?? 'normal';
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The size this device keeps; Normal where there is none, or no storage to ask. */
export function readTextSize(store: Store | null | undefined): TextSize {
  try {
    return parseTextSize(store?.getItem(TEXT_KEY));
  } catch {
    return 'normal';
  }
}

/** Keep it on this device. Storage that refuses is let be: the size still holds until the page is closed. */
export function writeTextSize(store: Store | null | undefined, s: TextSize): void {
  try {
    if (s === 'normal') store?.removeItem(TEXT_KEY);
    else store?.setItem(TEXT_KEY, s);
  } catch {
    // Private windows and blocked storage: nothing to do.
  }
}

/** What the button says, and what a screen reader hears. */
export function textSizeLabel(s: TextSize): string {
  return `Text size: ${TEXT_NAMES[s]}`;
}
