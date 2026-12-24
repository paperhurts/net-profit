/**
 * New Dimensions, the kid's (his lists of 2026-11-07 and his answers of 2026-11-08), the first of the owner's eleven
 * pieces: a portal gun takes you into a new dimension, an arena of its own, where you fight round after round of the
 * Battle Barge's enemies (data/barge.ts), each round more of them, never more than ten on the field at once (fifty,
 * since the plan's last piece: DIM_MAX). Leave
 * any time; bonked out, you are back where you fired it with nothing lost. Behind the Experimental switch
 * (data/experimental.ts) until the whole mode is done.
 *
 * My picks, hers to change: the shipwright sells the portal gun for 5,000 coins once you have a spear; a round pays
 * 10 coins, a boss round 100; every 5th round brings a boss; companions come along, as to the Battle Barge.
 *
 * Part two (2026-11-08), his answers through the owner: levels from enemies beaten (every one, the adds a boss or a
 * necromancer calls up too), hearts by level, and his "ENAMEYS ARE STRONGER" table as hits added on top of what each
 * enemy takes today, by the enemy's level. The enemy's level rises with the round, inside a band set by the
 * difficulty picked going in: Easy 1 to 3, Tolerable 3 to 4, Medium 5 to 9, Hard 10 to 20. An elite every 5th round,
 * a boss every 10th. Ten on the field at once, not counting what a boss calls up.
 *
 * Here: the gun's price, who comes each round, what a round pays, levels, hearts, difficulties, how much tougher each
 * enemy is, and the saved block.
 */
import { type ArenaSize, BARGE_MAX, type BargeFoe, type BargePick, noPick } from './barge';
import { type ClassId, parseClass } from './classes';
import { PEPPER_MAX } from './warrior';

/** The portal gun, from the shipwright, once there is a spear. */
export const GUN_COST = 5000;
export const GUN_NAME = 'Portal gun';
export const GUN_BLURB = 'Fire it to step into a new dimension and fight.';
export const GUN_BOUGHT =
  'A portal gun! Ashore or at sea, tap the portal button by the crossed swords to step into a new dimension.';

/**
 * Never more than this on the field at once, not counting what they call up: the kid's fifty ("No 50 max"), the last
 * piece of the plan. It was the Battle Barge's ten until fifty had been measured (project.md, the stress test); the
 * barge keeps its own ten (BARGE_MAX).
 */
export const DIM_MAX = 50;
/** A round's pay, and an elite or boss round's. */
export const ROUND_PAY = 10;
export const BOSS_PAY = 100;
/** Every this many rounds an elite comes; every BOSS_EVERY, a boss instead. */
export const ELITE_EVERY = 5;
export const BOSS_EVERY = 10;
/** The pause between a round beaten and the next, in seconds. */
export const ROUND_GAP = 3;

/**
 * The enemies on foot a round can bring, and the round each first comes in. What they call up (the demons' monkeys,
 * the necromancers' skeletons) does not count toward the round's size (DIM_CALLERS keeps it in hand).
 */
export const DIM_FOES: readonly (readonly [BargeFoe, number])[] = [
  ['monkey', 1],
  ['hired', 2],
  ['skeleton', 3],
  ['archer', 4],
  ['zombie', 4],
  ['ghost', 6],
  ['gorilla', 7],
  ['lancer', 8],
  ['red', 9],
  ['necro', 10],
  ['gator', 11],
  ['lagoon', 12],
  ['swordsman', 13],
  ['tarhuman', 14],
  ['blue', 15],
  ['boneman', 16],
  ['green', 17],
  ['displacer', 18],
  ['tarbeast', 19],
];

/**
 * The bosses a boss round brings, one at a time, in turn. Left out: the spider (only bug spray beats him), and those
 * that fight from off the deck or rise out of the sea round it (Cthulhu, the Old One, the Tar Anchorer, the tar
 * dragon), which a floor floating among the stars has no sea for.
 */
export const DIM_BOSSES: readonly BargeFoe[] = [
  'sorcerer',
  'pelican',
  'heron',
  'reaper',
  'forgotten',
  'tarleader',
  'skrill',
];

/** The round the old ten is reached in: three in the first, one more a round. */
export const TEN_ROUND = BARGE_MAX - 2;
/**
 * Past ten, how many more each round brings, by the difficulty (my pick, hers to change): fifty comes in round 28 on
 * Easy and Tolerable, 22 on Medium, 18 on Hard.
 */
export const DIM_GROW: Readonly<Record<Difficulty, number>> = {
  easy: 2,
  tolerable: 2,
  medium: 3,
  hard: 4,
};

/**
 * How many come in round n: three in the first and one more a round up to ten, as it has been; from there DIM_GROW
 * more each round, by the difficulty, fifty at most.
 */
export function roundSize(n: number, d: Difficulty = 'easy'): number {
  const round = Math.max(1, Math.floor(n));
  if (round <= TEN_ROUND) return round + 2;
  return Math.min(DIM_MAX, BARGE_MAX + (round - TEN_ROUND) * DIM_GROW[d]);
}

/** The first round that brings all fifty, at a difficulty. */
export function fullRound(d: Difficulty): number {
  return TEN_ROUND + Math.ceil((DIM_MAX - BARGE_MAX) / DIM_GROW[d]);
}

/**
 * The kinds that call up more of their own, and how many of each a round brings at most (my pick, hers to change).
 * His rule stands, what they call up is not counted in the round's fifty; but each necromancer keeps a skeleton up and
 * each blue or green demon two monkeys, so two of each caps what is called up at ten at a time, and the floor at
 * about sixty, which is what was measured.
 */
export const DIM_CALLERS: readonly BargeFoe[] = ['necro', 'blue', 'green'];
export const CALLERS_EACH = 2;

/** A round this big or smaller is fought on the first floor; a bigger one on the wide floor (my pick). */
export const WIDE_FROM = 20;
/** The Battle Barge's arena a round of this many is fought in: its medium one, or its large one past WIDE_FROM. */
export function dimArena(size: number): ArenaSize {
  return size > WIDE_FROM ? 'large' : 'medium';
}

/** They keep this far apart from each other on a crowded floor, so fifty are a crowd and not one heap. */
export const DIM_APART = 42;

/** Enemies come in at least this far from you (my pick, hers to change). */
export const DIM_CLEAR = 110;

/**
 * Where n enemies come in on a floor r across from its middle, you standing at `you` (from the middle too): spread
 * over the floor on a honeycomb, as wide apart as fits them all (never wider than 64), none within DIM_CLEAR of you,
 * the farthest places from you taken first. So fifty do not land in a pile, nor on your head.
 */
export function dimSpots(
  n: number,
  r: number,
  you: { x: number; y: number },
): { x: number; y: number }[] {
  const want = Math.max(0, Math.floor(n));
  const R = r - 28;
  let best: { x: number; y: number; d: number }[] = [];
  for (const clear of [DIM_CLEAR, DIM_CLEAR * 0.6, 0]) {
    for (let s = 64; s >= 24; s -= 2) {
      const cand: { x: number; y: number; d: number }[] = [];
      const rows = Math.ceil(R / (s * 0.866));
      for (let j = -rows; j <= rows; j++) {
        const y = j * s * 0.866;
        const off = j % 2 ? s / 2 : 0;
        const cols = Math.ceil(R / s) + 1;
        for (let i = -cols; i <= cols; i++) {
          const x = i * s + off;
          if (Math.hypot(x, y) > R) continue;
          const d = Math.hypot(x - you.x, y - you.y);
          if (d >= clear) cand.push({ x, y, d });
        }
      }
      if (cand.length > best.length) best = cand;
      if (cand.length >= want) break;
    }
    if (best.length >= want) break;
  }
  return best
    .sort((a, b) => b.d - a.d || a.y - b.y || a.x - b.x)
    .slice(0, want)
    .map(({ x, y }) => ({ x, y }));
}

/** Whether round n brings a boss: every 10th. */
export function bossRound(n: number): boolean {
  return n > 0 && n % BOSS_EVERY === 0;
}

/** Whether round n brings an elite: every 5th that is not a boss round. */
export function eliteRound(n: number): boolean {
  return n > 0 && n % ELITE_EVERY === 0 && !bossRound(n);
}

/** What beating round n pays. */
export function roundPay(n: number): number {
  return bossRound(n) || eliteRound(n) ? BOSS_PAY : ROUND_PAY;
}

/** The boss round n brings, or null. */
export function roundBoss(n: number): BargeFoe | null {
  if (!bossRound(n)) return null;
  return DIM_BOSSES[(n / BOSS_EVERY - 1) % DIM_BOSSES.length] ?? null;
}

/** Who comes in round n: the same every time, the newest kind always among them, a boss on a boss round. */
export function roundPick(n: number, d: Difficulty = 'easy'): BargePick {
  const p = noPick();
  const round = Math.max(1, Math.floor(n));
  const pool = DIM_FOES.filter(([, from]) => from <= round).map(([k]) => k);
  const boss = roundBoss(round);
  let left = roundSize(round, d);
  if (boss) {
    p[boss] = 1;
    left--;
  }
  // The newest first, then round the rest in a turn that shifts each round.
  const newest = pool[pool.length - 1];
  if (left > 0 && newest) {
    p[newest]++;
    left--;
  }
  // Past its two, a kind that calls up more gives its turn to the next kind.
  for (let i = 0, turn = round; i < left; turn++) {
    const k = pool[turn % pool.length];
    if (!k || (DIM_CALLERS.includes(k) && p[k] >= CALLERS_EACH)) continue;
    p[k]++;
    i++;
  }
  return p;
}

/* ---------- Levels: his, from enemies beaten ---------- */

export const LEVEL_MAX = 20;
/** Enemies to beat for the next level, from level lv: 10 for 2, 35 for 3, 50 each to 6, 195 each to 20. */
export function killsToNext(lv: number): number {
  if (lv >= LEVEL_MAX) return 0;
  if (lv <= 1) return 10;
  if (lv === 2) return 35;
  if (lv <= 5) return 50;
  return 195;
}

/** A level, how far into it, and how many more it takes; at level 20, need is 0. */
export type DimLevel = { lv: number; into: number; need: number };

export function levelOf(kills: number): DimLevel {
  let left = Math.max(0, Math.floor(kills) || 0);
  let lv = 1;
  while (lv < LEVEL_MAX && left >= killsToNext(lv)) {
    left -= killsToNext(lv);
    lv++;
  }
  return { lv, into: lv >= LEVEL_MAX ? 0 : left, need: killsToNext(lv) };
}

/** Your hearts by level, his: 3 at 1 to 2, 4 at 3 to 5, 7 at 6 to 8, 10 from 9 (16 to 20 my fill). */
export function heartsAt(lv: number): number {
  if (lv <= 2) return 3;
  if (lv <= 5) return 4;
  if (lv <= 8) return 7;
  return 10;
}

/* ---------- Difficulty and the enemies' level ---------- */

export type Difficulty = 'easy' | 'tolerable' | 'medium' | 'hard';
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'tolerable', 'medium', 'hard'];
/** His names, and the enemies' levels each runs between. */
export const DIFF_NAMES: Readonly<Record<Difficulty, string>> = {
  easy: 'Easy',
  tolerable: 'Tolerable',
  medium: 'Medium',
  hard: 'Hard',
};
export const DIFF_BANDS: Readonly<Record<Difficulty, readonly [number, number]>> = {
  easy: [1, 3],
  tolerable: [3, 4],
  medium: [5, 9],
  hard: [10, 20],
};
/** The enemies go up a level every this many rounds, until the top of the band (my pick). */
export const LEVEL_ROUNDS = 5;

/** The enemies' level in round n at a difficulty: the bottom of its band, one more every 5 rounds, up to its top. */
export function enemyLevel(d: Difficulty, n: number): number {
  const [lo, hi] = DIFF_BANDS[d];
  return Math.min(hi, lo + Math.floor((Math.max(1, Math.floor(n)) - 1) / LEVEL_ROUNDS));
}

/** His table: hits added to a mob, and to a boss or an elite, on top of what it takes today, by its level. */
export function mobAdds(level: number): number {
  if (level <= 2) return 6;
  if (level <= 5) return 8;
  if (level <= 10) return 11;
  return 25;
}
export function bossAdds(level: number): number {
  if (level <= 2) return 8;
  if (level <= 5) return 11;
  if (level <= 10) return 16;
  if (level <= 18) return 40;
  return 100;
}

/* ---------- The saved block ---------- */

/** The portal gun bought, the best round beaten, enemies beaten all told, and the difficulty last picked. */
export type DimSave = {
  gun: boolean;
  best: number;
  kills: number;
  diff: Difficulty;
  /** Hot peppers held (data/warrior.ts), three at most. */
  peppers: number;
  /** The class last picked (data/classes.ts). */
  cls: ClassId;
};

export function noDims(): DimSave {
  return { gun: false, best: 0, kills: 0, diff: 'easy', peppers: 0, cls: 'warrior' };
}

const count = (v: unknown, max: number): number =>
  typeof v === 'number' && v > 0 ? Math.min(max, Math.floor(v)) : 0;

/** Read back: missing in old saves, read as nothing, on Easy. */
export function parseDims(o: unknown): DimSave {
  if (!o || typeof o !== 'object') return noDims();
  const s = o as {
    gun?: unknown;
    best?: unknown;
    kills?: unknown;
    diff?: unknown;
    peppers?: unknown;
    cls?: unknown;
  };
  const diff = (DIFFICULTIES as readonly unknown[]).includes(s.diff)
    ? (s.diff as Difficulty)
    : 'easy';
  return {
    gun: s.gun === true,
    best: count(s.best, 9999),
    kills: count(s.kills, 9_999_999),
    diff,
    peppers: count(s.peppers, PEPPER_MAX),
    cls: parseClass(s.cls),
  };
}

/** Untouched, it stays out of the save: the save travels in a link (state/share.ts), kept short. */
export function untouchedDims(d: DimSave): boolean {
  return !d.gun && !d.best && !d.kills && d.diff === 'easy' && !d.peppers && d.cls === 'warrior';
}
