import { describe, expect, it } from 'vitest';
import main from '../../src/main.js?raw';

/** The first time through the wall of fog tells a story in five lines, and the last was gone before it could be read. */
describe("Tomb Island's arrival", () => {
  it('leaves every line up long enough to read, the last too, before it fades', () => {
    const from = main.indexOf('const FOG_CAPTIONS');
    const text = main.slice(from, main.indexOf('const FOG_PASS', from));
    const lines = [...text.matchAll(/\[([\d.]+), '((?:[^'\\]|\\.)+)'\]/g)].map(
      (m) => [Number(m[1]), m[2] ?? ''] as const,
    );
    const end = Number(/FOG_CINE = ([\d.]+)/.exec(main)?.[1]);
    expect(lines).toHaveLength(5);
    lines.forEach(([at, words], i) => {
      const next = lines[i + 1]?.[0];
      const up = (next ?? end - 0.5) - at;
      expect(words.split(/\s+/).length / up, words).toBeLessThanOrEqual(next ? 4.5 : 3.6);
    });
  });
});
