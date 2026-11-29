import { describe, expect, it } from 'vitest';
import { CLASS_NAMES, CLASS_ROLES, parseClass } from '../../src/data/classes';
import {
  FOREST_RANGE,
  forestPower,
  GROVE_SPECS,
  GROVES,
  golemHits,
  grove,
  noGrove,
  ROOTS_HOLD,
  ROOTS_R,
  rootsPower,
  STAFF_REACH,
  staffPower,
} from '../../src/data/druid';
import { basicPower, eatPepper, freshFury } from '../../src/data/warrior';
import { ALLY } from '../../src/entities/allies';

describe('the Druid: on the class card', () => {
  it('is a class of his own, kept in a save, a Summoner for now', () => {
    expect(CLASS_NAMES.druid).toBe('Druid');
    expect(parseClass('druid')).toBe('druid');
    expect(CLASS_ROLES.druid).toContain('summoner');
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
