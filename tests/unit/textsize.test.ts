import { describe, expect, it } from 'vitest';
import {
  nextTextSize,
  parseTextSize,
  readTextSize,
  TEXT_KEY,
  TEXT_SCALE,
  TEXT_SIZES,
  textSizeLabel,
  writeTextSize,
} from '../../src/ui/textsize';

/** A device's storage that keeps what it is given, or refuses everything. */
function store(refuses = false) {
  const kept = new Map<string, string>();
  const no = () => {
    throw new Error('storage is blocked');
  };
  return {
    kept,
    getItem: (k: string) => (refuses ? no() : (kept.get(k) ?? null)),
    setItem: (k: string, v: string) => {
      if (refuses) no();
      kept.set(k, v);
    },
    removeItem: (k: string) => {
      if (refuses) no();
      kept.delete(k);
    },
  };
}

describe('the Text size setting', () => {
  it('has three sizes, Normal the game as it was and each of the others bigger than the last', () => {
    expect(TEXT_SIZES).toEqual(['normal', 'big', 'bigger']);
    expect(TEXT_SCALE.normal).toBe(1);
    expect(TEXT_SCALE.big).toBeGreaterThan(TEXT_SCALE.normal);
    expect(TEXT_SCALE.bigger).toBeGreaterThan(TEXT_SCALE.big);
  });

  it('steps up a size at a tap, and from the biggest back to Normal', () => {
    expect(nextTextSize('normal')).toBe('big');
    expect(nextTextSize('big')).toBe('bigger');
    expect(nextTextSize('bigger')).toBe('normal');
  });

  it('reads anything that is not a size as Normal', () => {
    expect(parseTextSize('big')).toBe('big');
    expect(parseTextSize('bigger')).toBe('bigger');
    for (const odd of [null, undefined, '', 'huge', 'BIG', 1.5, {}])
      expect(parseTextSize(odd)).toBe('normal');
  });

  it('is kept on the device in a key of its own, Normal as no key at all', () => {
    const s = store();
    expect(readTextSize(s)).toBe('normal');
    writeTextSize(s, 'bigger');
    expect(s.kept.get(TEXT_KEY)).toBe('bigger');
    expect(readTextSize(s)).toBe('bigger');
    writeTextSize(s, 'normal');
    expect(s.kept.has(TEXT_KEY)).toBe(false);
    expect(readTextSize(s)).toBe('normal');
    expect(TEXT_KEY).not.toBe('netprofit.v1');
  });

  it('copes with a device that has no storage, or one that refuses', () => {
    expect(readTextSize(null)).toBe('normal');
    expect(readTextSize(undefined)).toBe('normal');
    expect(() => writeTextSize(null, 'big')).not.toThrow();
    const s = store(true);
    expect(readTextSize(s)).toBe('normal');
    expect(() => writeTextSize(s, 'big')).not.toThrow();
    expect(() => writeTextSize(s, 'normal')).not.toThrow();
  });

  it('says its size on its buttons', () => {
    expect(textSizeLabel('normal')).toBe('Text size: Normal');
    expect(textSizeLabel('big')).toBe('Text size: Big');
    expect(textSizeLabel('bigger')).toBe('Text size: Bigger');
  });
});
