import { describe, expect, it } from 'vitest';
import { BARGE_MAX, BOSS_FOES, bargeTotal } from '../../src/data/barge';
import {
  BOSS_PAY,
  bossAdds,
  bossRound,
  CALLERS_EACH,
  DIFF_BANDS,
  DIFFICULTIES,
  DIM_BOSSES,
  DIM_CALLERS,
  DIM_CLEAR,
  DIM_FOES,
  DIM_GROW,
  DIM_MAX,
  dimArena,
  dimSpots,
  eliteRound,
  enemyLevel,
  fullRound,
  GUN_COST,
  heartsAt,
  killsToNext,
  LEVEL_MAX,
  levelOf,
  mobAdds,
  parseDims,
  ROUND_PAY,
  roundBoss,
  roundPay,
  roundPick,
  roundSize,
  TEN_ROUND,
  untouchedDims,
  WIDE_FROM,
} from '../../src/data/dimension';
import { EXPERIMENTS, experimentsLine, tryOn } from '../../src/data/experimental';

describe('the Experimental switch', () => {
  it('shows New Dimensions only while it is on', () => {
    expect(EXPERIMENTS).toContain('dimensions');
    expect(tryOn(false, 'dimensions')).toBe(false);
    expect(tryOn(true, 'dimensions')).toBe(true);
    expect(experimentsLine()).toContain('New Dimensions');
  });
});

describe('New Dimensions: rounds', () => {
  it('the portal gun is 5,000 coins; the dimension has its own fifty, the Battle Barge keeps its ten', () => {
    expect(GUN_COST).toBe(5000);
    expect(DIM_MAX).toBe(50);
    expect(BARGE_MAX).toBe(10);
    for (const d of DIFFICULTIES)
      for (let n = 1; n <= 80; n++) {
        expect(bargeTotal(roundPick(n, d))).toBe(roundSize(n, d));
        expect(roundSize(n, d)).toBeLessThanOrEqual(DIM_MAX);
      }
  });
  it('each round brings more, three to start, ten in round 8 on every difficulty, as it has been', () => {
    for (const d of DIFFICULTIES) {
      expect(roundSize(1, d)).toBe(3);
      for (let n = 2; n <= 8; n++) expect(roundSize(n, d)).toBe(roundSize(n - 1, d) + 1);
      expect(roundSize(8, d)).toBe(10);
      expect(TEN_ROUND).toBe(8);
    }
    // With no difficulty said, Easy.
    expect(roundSize(9)).toBe(roundSize(9, 'easy'));
  });
  it('past ten, more each round by the difficulty, to fifty: round 28 on Easy and Tolerable, 22 on Medium, 18 on Hard', () => {
    expect(DIM_GROW).toEqual({ easy: 2, tolerable: 2, medium: 3, hard: 4 });
    expect(roundSize(9, 'easy')).toBe(12);
    expect(roundSize(9, 'medium')).toBe(13);
    expect(roundSize(9, 'hard')).toBe(14);
    expect(DIFFICULTIES.map(fullRound)).toEqual([28, 28, 22, 18]);
    for (const d of DIFFICULTIES) {
      const full = fullRound(d);
      expect(roundSize(full, d)).toBe(DIM_MAX);
      expect(roundSize(full - 1, d)).toBeLessThan(DIM_MAX);
      expect(roundSize(full + 40, d)).toBe(DIM_MAX);
      for (let n = 2; n <= full; n++) expect(roundSize(n, d)).toBeGreaterThan(roundSize(n - 1, d));
    }
  });
  it('the first eight rounds, ten or fewer, are picked as they always were', () => {
    for (const d of DIFFICULTIES)
      for (let n = 1; n <= TEN_ROUND; n++) {
        // The old rule: the newest kind, then the rest in a turn that shifts each round.
        const pool = DIM_FOES.filter(([, from]) => from <= n).map(([k]) => k);
        const old: Record<string, number> = {};
        const add = (k: string | undefined) => {
          if (k) old[k] = (old[k] ?? 0) + 1;
        };
        add(pool[pool.length - 1]);
        for (let i = 0; i < n + 1; i++) add(pool[(i + n) % pool.length]);
        const pick = roundPick(n, d);
        for (const [k] of DIM_FOES) expect(pick[k]).toBe(old[k] ?? 0);
      }
  });
  it('never more than two of a kind that calls up more of its own, so at most ten are called up at a time', () => {
    expect(DIM_CALLERS).toEqual(['necro', 'blue', 'green']);
    expect(CALLERS_EACH).toBe(2);
    for (const d of DIFFICULTIES)
      for (let n = 1; n <= 80; n++) {
        const pick = roundPick(n, d);
        for (const k of DIM_CALLERS) expect(pick[k]).toBeLessThanOrEqual(CALLERS_EACH);
      }
    // A full round has them all back in: the necromancers and the blue and green demons.
    const full = roundPick(fullRound('hard') + 2, 'hard');
    for (const k of DIM_CALLERS) expect(full[k]).toBe(CALLERS_EACH);
    // One skeleton a necromancer, two monkeys a demon.
    expect(full.necro + 2 * (full.blue + full.green)).toBe(10);
  });
  it('a round past twenty is fought on the wide floor', () => {
    expect(dimArena(3)).toBe('medium');
    expect(dimArena(WIDE_FROM)).toBe('medium');
    expect(dimArena(WIDE_FROM + 1)).toBe('large');
    expect(dimArena(DIM_MAX)).toBe('large');
  });
  it('an elite every 5th round, a boss every 10th; either pays 100, the rest 10', () => {
    expect(ROUND_PAY).toBe(10);
    expect(BOSS_PAY).toBe(100);
    for (let n = 1; n <= 40; n++) {
      expect(bossRound(n)).toBe(n % 10 === 0);
      expect(eliteRound(n)).toBe(n % 5 === 0 && n % 10 !== 0);
      expect(roundPay(n)).toBe(n % 5 === 0 ? 100 : 10);
      const pick = roundPick(n);
      const bosses = BOSS_FOES.reduce((k, f) => k + pick[f], 0);
      const boss = roundBoss(n);
      expect(bosses).toBe(boss ? 1 : 0);
      if (boss) expect(pick[boss]).toBe(1);
    }
    expect(roundBoss(10)).toBe(DIM_BOSSES[0]);
    expect(roundBoss(5)).toBe(null);
  });
  it('only brings those come by that round, the newest among them, never the spider or the sea’s bosses', () => {
    for (let n = 1; n <= 80; n++) {
      const pick = roundPick(n);
      const open = DIM_FOES.filter(([, from]) => from <= n).map(([k]) => k);
      for (const [k, from] of DIM_FOES) if (from > n) expect(pick[k]).toBe(0);
      expect(pick[open[open.length - 1] ?? 'monkey']).toBeGreaterThan(0);
      for (const k of ['spider', 'oldone', 'cthulhu', 'anchorer', 'tardragon'] as const)
        expect(pick[k]).toBe(0);
    }
    expect(roundPick(1).monkey).toBe(3);
    expect(roundPick(12)).toEqual(roundPick(12));
  });
  it('spreads a round over the kinds come by then, not all one kind', () => {
    for (let n = 3; n <= 30; n++) {
      const kinds = Object.values(roundPick(n)).filter((v) => v > 0).length;
      expect(kinds).toBeGreaterThanOrEqual(Math.min(3, roundSize(n)));
    }
  });
});

describe('New Dimensions: where a big round comes in', () => {
  const MEDIUM = 200;
  const LARGE = 260;
  const entry = (r: number) => ({ x: r * 0.55 * Math.SQRT1_2, y: r * 0.55 * Math.SQRT1_2 });
  it('fifty on the wide floor: all on it, none near you, none in a heap', () => {
    for (const you of [entry(LARGE), { x: 0, y: 0 }, { x: -150, y: -150 }, { x: 200, y: -40 }]) {
      const spots = dimSpots(DIM_MAX, LARGE, you);
      expect(spots.length).toBe(DIM_MAX);
      for (const s of spots) {
        // Off the walls (world/tower.ts onFloor keeps 12 off them), and clear of you.
        expect(Math.hypot(s.x, s.y)).toBeLessThanOrEqual(LARGE - 12);
        expect(Math.hypot(s.x - you.x, s.y - you.y)).toBeGreaterThanOrEqual(DIM_CLEAR);
      }
      for (let i = 0; i < spots.length; i++)
        for (let j = i + 1; j < spots.length; j++) {
          const a = spots[i] as { x: number; y: number };
          const b = spots[j] as { x: number; y: number };
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(40);
        }
    }
  });
  it('every size of round fits its floor, clear of you wherever you stand', () => {
    for (let n = 1; n <= DIM_MAX; n++) {
      const r = dimArena(n) === 'large' ? LARGE : MEDIUM;
      for (const you of [entry(r), { x: 0, y: 0 }, { x: -r * 0.6, y: 0 }]) {
        const spots = dimSpots(n, r, you);
        expect(spots.length).toBe(n);
        for (const s of spots) {
          expect(Math.hypot(s.x, s.y)).toBeLessThanOrEqual(r - 12);
          expect(Math.hypot(s.x - you.x, s.y - you.y)).toBeGreaterThanOrEqual(DIM_CLEAR);
        }
      }
    }
  });
  it('the farthest places from you are taken first, and the same every time', () => {
    const you = entry(MEDIUM);
    const three = dimSpots(3, MEDIUM, you);
    const twelve = dimSpots(12, MEDIUM, you);
    const far = (s: { x: number; y: number }) => Math.hypot(s.x - you.x, s.y - you.y);
    expect(Math.min(...three.map(far))).toBeGreaterThan(250);
    for (let i = 1; i < twelve.length; i++)
      expect(far(twelve[i] as { x: number; y: number })).toBeLessThanOrEqual(
        far(twelve[i - 1] as { x: number; y: number }),
      );
    expect(dimSpots(12, MEDIUM, you)).toEqual(twelve);
    expect(dimSpots(0, MEDIUM, you)).toEqual([]);
  });
});

describe('New Dimensions: his levels and hearts', () => {
  it('10 enemies for level 2, 35 more for 3, 50 each to 6, 195 each to 20', () => {
    expect(killsToNext(1)).toBe(10);
    expect(killsToNext(2)).toBe(35);
    for (const lv of [3, 4, 5]) expect(killsToNext(lv)).toBe(50);
    for (let lv = 6; lv < 20; lv++) expect(killsToNext(lv)).toBe(195);
    expect(levelOf(0)).toEqual({ lv: 1, into: 0, need: 10 });
    expect(levelOf(9).lv).toBe(1);
    expect(levelOf(10).lv).toBe(2);
    expect(levelOf(44).lv).toBe(2);
    expect(levelOf(45).lv).toBe(3);
    expect(levelOf(195).lv).toBe(6);
    expect(levelOf(195 + 195).lv).toBe(7);
    expect(levelOf(195 + 14 * 195).lv).toBe(LEVEL_MAX);
    expect(levelOf(1e9)).toEqual({ lv: 20, into: 0, need: 0 });
  });
  it('3 hearts at 1 to 2, 4 at 3 to 5, 7 at 6 to 8, 10 from 9', () => {
    expect([1, 2].map(heartsAt)).toEqual([3, 3]);
    expect([3, 4, 5].map(heartsAt)).toEqual([4, 4, 4]);
    expect([6, 7, 8].map(heartsAt)).toEqual([7, 7, 7]);
    for (let lv = 9; lv <= 20; lv++) expect(heartsAt(lv)).toBe(10);
  });
});

describe('New Dimensions: difficulty and stronger enemies', () => {
  it('his bands: Easy 1–3, Tolerable 3–4, Medium 5–9, Hard 10–20', () => {
    expect(DIFFICULTIES).toEqual(['easy', 'tolerable', 'medium', 'hard']);
    expect(DIFF_BANDS).toEqual({ easy: [1, 3], tolerable: [3, 4], medium: [5, 9], hard: [10, 20] });
  });
  it('the enemies’ level starts at the bottom of the band and rises one every 5 rounds to its top', () => {
    expect(enemyLevel('easy', 1)).toBe(1);
    expect(enemyLevel('easy', 5)).toBe(1);
    expect(enemyLevel('easy', 6)).toBe(2);
    expect(enemyLevel('easy', 11)).toBe(3);
    expect(enemyLevel('easy', 99)).toBe(3);
    expect(enemyLevel('tolerable', 1)).toBe(3);
    expect(enemyLevel('tolerable', 30)).toBe(4);
    expect(enemyLevel('medium', 1)).toBe(5);
    expect(enemyLevel('hard', 1)).toBe(10);
    expect(enemyLevel('hard', 51)).toBe(20);
    expect(enemyLevel('hard', 500)).toBe(20);
  });
  it('his table, as hits added on top: mobs 6, 8, 11, 25; bosses and elites 8, 11, 16, 40, 100', () => {
    expect([1, 2, 3, 5, 6, 10, 11, 20].map(mobAdds)).toEqual([6, 6, 8, 8, 11, 11, 25, 25]);
    expect([1, 2, 3, 5, 6, 10, 11, 18, 19, 20].map(bossAdds)).toEqual([
      8, 8, 11, 11, 16, 16, 40, 40, 100, 100,
    ]);
  });
});

describe('New Dimensions: the saved block', () => {
  it('reads back, odd values as nothing on Easy', () => {
    const none = { gun: false, best: 0, kills: 0, diff: 'easy', peppers: 0, cls: 'warrior' };
    expect(parseDims(undefined)).toEqual(none);
    expect(parseDims({ gun: true, best: 4.7, kills: 33.2, diff: 'hard' })).toEqual({
      gun: true,
      best: 4,
      kills: 33,
      diff: 'hard',
      peppers: 0,
      cls: 'warrior',
    });
    expect(parseDims({ cls: 'wizard' }).cls).toBe('wizard');
    expect(parseDims({ cls: 'doom' }).cls).toBe('warrior');
    expect(parseDims({ peppers: 9 }).peppers).toBe(3);
    expect(parseDims({ gun: 'yes', best: -3, kills: 'lots', diff: 'doom' })).toEqual(none);
    expect(untouchedDims(parseDims(undefined))).toBe(true);
    expect(untouchedDims({ ...parseDims(undefined), gun: true })).toBe(false);
    expect(untouchedDims({ ...parseDims(undefined), diff: 'medium' })).toBe(false);
  });
});
