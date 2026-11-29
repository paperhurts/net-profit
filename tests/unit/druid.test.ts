import { describe, expect, it } from 'vitest';
import { CLASS_NAMES, CLASS_ROLES, parseClass } from '../../src/data/classes';
import {
  clawPower,
  divePower,
  druidButtons,
  FOREST_RANGE,
  FORM_SPECS,
  FORMS,
  forestPower,
  formHearts,
  GROVE_SPECS,
  GROVES,
  golemHits,
  grove,
  heartsAfterShift,
  maulPower,
  noGrove,
  noMove,
  noShift,
  owlDodge,
  ROOTS_HOLD,
  ROOTS_R,
  rootsPower,
  SHIFT_WAIT,
  STAFF_REACH,
  shift,
  staffPower,
  swoopPower,
  useMove,
} from '../../src/data/druid';
import { basicPower, eatPepper, freshFury, slamPower } from '../../src/data/warrior';
import { ALLY } from '../../src/entities/allies';

describe('the Druid: on the class card', () => {
  it('is a class of his own, kept in a save, a Shapeshifter and a Summoner', () => {
    expect(CLASS_NAMES.druid).toBe('Druid');
    expect(parseClass('druid')).toBe('druid');
    expect(CLASS_ROLES.druid).toEqual(['shapeshifter', 'summoner']);
  });
});

describe('the Druid: his numbers', () => {
  it('two human powers in order: Call of the Forest, then the Ground Golem', () => {
    expect(GROVES).toEqual(['roots', 'golem']);
    expect([GROVE_SPECS.roots.every, GROVE_SPECS.golem.every]).toEqual([10, 20]);
  });
  it('the staff up close and the forest ball from range, each the Warrior’s blow', () => {
    expect(STAFF_REACH).toBeLessThan(FOREST_RANGE);
    for (const lv of [1, 6, 11, 16, 20]) {
      expect(staffPower(lv)).toBe(basicPower(lv));
      expect(forestPower(lv)).toBe(basicPower(lv));
    }
  });
  it('Call of the Forest holds all within 110 for 2 s, and hits for 1, 2 from level 11', () => {
    expect([ROOTS_R, ROOTS_HOLD]).toEqual([110, 2]);
    expect([1, 10, 11, 20].map(rootsPower)).toEqual([1, 1, 2, 2]);
  });
  it('the golem: 20 hits, 25 at level 6, 30 at 11, 35 at 16, stomping for 2', () => {
    expect([1, 5, 6, 10, 11, 15, 16, 20].map(golemHits)).toEqual([20, 20, 25, 25, 30, 30, 35, 35]);
    expect(ALLY.golem.hit).toBe(2);
  });
});

describe('the Druid: his waits', () => {
  it('each power waits after use, and the pepper skips the wait', () => {
    const f = freshFury();
    expect(grove(f, 'roots')).toBe(true);
    expect(noGrove(f, 'roots')).toBe('wait');
    expect(grove(f, 'roots')).toBe(false);
    expect(noGrove(f, 'golem')).toBe(null);
    eatPepper(f);
    expect(grove(f, 'roots')).toBe(true);
    expect(f.cd.roots).toBe(0);
  });
});

describe('the Druid: his forms', () => {
  it('the owl, the griffon and the bear, a button each', () => {
    expect(FORMS).toEqual(['owl', 'griffon', 'bear']);
    expect(druidButtons(null)).toEqual(['roots', 'golem', 'owl', 'griffon', 'bear']);
  });
  it('in a form, its own power and the way back where his two were, the animals where they were', () => {
    expect(druidButtons('owl')).toEqual(['swoop', 'human', 'owl', 'griffon', 'bear']);
    expect(druidButtons('griffon')[0]).toBe('dive');
    expect(druidButtons('bear')[0]).toBe('maul');
  });
  it('the owl quick, the bear slow; the bear the most hearts, the owl the fewest, never under 2', () => {
    expect(FORM_SPECS.owl.speed).toBeGreaterThan(FORM_SPECS.griffon.speed);
    expect(FORM_SPECS.griffon.speed).toBeGreaterThan(1);
    expect(FORM_SPECS.bear.speed).toBeLessThan(1);
    expect([
      formHearts(7, null),
      formHearts(7, 'owl'),
      formHearts(7, 'griffon'),
      formHearts(7, 'bear'),
    ]).toEqual([7, 6, 8, 10]);
    expect(formHearts(3, 'owl')).toBe(2);
  });
  it('claws: the owl the Warrior’s blow, the griffon 1 more, the bear a Slam and 1', () => {
    for (const lv of [1, 6, 11, 16]) {
      expect(clawPower('owl', lv)).toBe(basicPower(lv));
      expect(clawPower('griffon', lv)).toBe(basicPower(lv) + 1);
      expect(clawPower('bear', lv)).toBe(slamPower(lv) + 1);
    }
  });
  it('Swoop the blow and 1, Dive a Slam and 1, Maul a Slam and 2', () => {
    expect([swoopPower(1), divePower(1), maulPower(1)]).toEqual([2, 3, 4]);
  });
  it('the owl is hard to catch: every 3rd blow misses', () => {
    let n = 0;
    const miss: boolean[] = [];
    for (let i = 0; i < 6; i++) {
      const r = owlDodge(n);
      n = r.n;
      miss.push(r.miss);
    }
    expect(miss).toEqual([false, false, true, false, false, true]);
  });
});

describe('the Druid: changing shape', () => {
  it('waits 1.5 s whichever way, the pepper does not skip it, and not into what he already is', () => {
    const f = freshFury();
    expect(noShift(f, null, null)).toBe('same');
    expect(noShift(f, 'owl', 'owl')).toBe('same');
    expect(shift(f, null, 'owl')).toBe(true);
    expect(f.cd.shift).toBe(SHIFT_WAIT);
    eatPepper(f);
    expect(noShift(f, 'owl', 'bear')).toBe('wait');
    expect(shift(f, 'owl', null)).toBe(false);
  });
  it('his hurts come with him: hearts lost stay lost, at least 1 kept', () => {
    expect(heartsAfterShift(7, 7, 10)).toBe(10);
    expect(heartsAfterShift(4, 7, 10)).toBe(7);
    expect(heartsAfterShift(7, 10, 6)).toBe(3);
    expect(heartsAfterShift(2, 10, 6)).toBe(1);
  });
  it('a form’s power waits after use, and the pepper skips it', () => {
    const f = freshFury();
    expect(useMove(f, 'swoop')).toBe(true);
    expect(noMove(f, 'swoop')).toBe('wait');
    eatPepper(f);
    expect(useMove(f, 'swoop')).toBe(true);
    expect(f.cd.swoop).toBe(0);
  });
});
