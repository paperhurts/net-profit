import { describe, expect, it } from 'vitest';
import { noPets, parsePets } from '../../src/data/petsys';
import { HOLD, MAXLV, PAINTS, SPECIES, STAGES } from '../../src/data/tuning';
import { type Bounds, parseSave, serializeSave } from '../../src/state/save';
import { gameCode, looksLikeSave, packGame, unpackGame } from '../../src/state/share';
import { kindsFound } from '../../src/ui/almanac';

// A save can come from a link anyone sends, or from a code: none may freeze the game, fill the phone, or fail in silence.

const b: Bounds = {
  maxLevel: MAXLV,
  paints: PAINTS.length,
  stages: STAGES.length,
  species: SPECIES.length,
  worldSize: 4800,
  deep: 5400,
  pockets: [],
  holdCaps: HOLD,
};
/** Names every object has, which a plain lookup takes for its own. */
const INHERITED = ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__'];

describe('a hostile save', () => {
  it('has no pet of a kind that is only a name every object has', () => {
    for (const sp of INHERITED) {
      const p = parsePets(
        JSON.parse(`{"hatched":[{"id":1,"sp":"${sp}","nm":"x","got":1}],"walk":"h1"}`),
      );
      expect(p.hatched).toEqual([]);
      expect(p.walk ?? null).toBe(noPets().walk ?? null);
    }
    expect(parsePets({ hatched: [{ id: 1, sp: 'frog', nm: 'Hop', got: 1 }] }).hatched).toHaveLength(
      1,
    );
  });

  it('has no goat of such a kind either', () => {
    const d = parseSave(
      JSON.stringify({ coins: 1, goat: { up: true, seen: true, kinds: [...INHERITED, 'pygmy'] } }),
      b,
    );
    expect(d.goat.kinds).toEqual(['pygmy']);
    expect([...kindsFound(true, INHERITED)]).toEqual(['fainting']);
  });

  it('is read, whatever is put where a number goes', () => {
    const odd: unknown[] = [
      { toString: 1, valueOf: 1 },
      [[[[1]]]],
      {},
      [],
      null,
      true,
      'x',
      '1e400',
      1e308,
      -1,
    ];
    const keys = Object.keys(JSON.parse(serializeSave(parseSave('{"coins":5}', b))));
    expect(keys.length).toBeGreaterThan(30);
    for (const k of keys)
      for (const v of odd) {
        const raw = JSON.stringify({ coins: 5, [k]: v });
        expect(() => parseSave(raw, b), `${k}: ${JSON.stringify(v)}`).not.toThrow();
        // And written back, it is read the same again.
        const once = serializeSave(parseSave(raw, b));
        expect(serializeSave(parseSave(once, b))).toBe(once);
      }
  });
});

describe('a hostile link', () => {
  it('that swells past any game is given up on, and an honest one still opens', async () => {
    const bomb = await packGame(`{"coins":1,"x":"${'0'.repeat(30_000_000)}"}`);
    expect(bomb.length).toBeLessThan(60_000);
    expect(await unpackGame(bomb)).toEqual({ fault: 'bad' });
    expect(await unpackGame(`z${'A'.repeat(500_000)}`)).toEqual({ fault: 'bad' });
    const json = JSON.stringify({ coins: 12, x: 'y'.repeat(60_000) });
    expect(await unpackGame(await packGame(json))).toEqual({ json });
  });

  it('is found at the front of a message with more words after it', async () => {
    const code = await packGame(JSON.stringify({ coins: 12 }));
    const text = `https://np.example/#game=${code} Sent from my phone`;
    const first = gameCode(text.slice(text.indexOf('#game=')).split(/\s/)[0] ?? '');
    expect(first).toBe(code);
    const got = await unpackGame(first ?? '');
    expect('json' in got && looksLikeSave(got.json)).toBe(true);
  });
});
