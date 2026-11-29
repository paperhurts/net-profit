/**
 * The Druid in New Dimensions (data/dimension.ts), the kid's: he turns into animals, his first three the owl, the
 * griffon and the bear (his answers of 2026-11-08), a button for each ("each"); and as a human, before he turns into
 * anything, "call of the forest, suman the ground golem, staff atack, forest ball" (his tab "questions nov 10").
 * He becomes the animals; the owner's Shaman, to come, calls animal spirits and totems instead, so none of those here.
 *
 * This piece is the human form; the owl, the griffon and the bear come in the next.
 *
 * - The staff and the forest ball share his main button (my pick, hers to change): the staff when something is in
 *   reach, quicker, else a forest ball from range. That leaves a button for each of his other powers and each animal.
 * - Call of the Forest: roots and vines burst up all round him and hold what they catch.
 * - The Ground Golem: a great lump of mossy stone and earth called up out of the floor, one at a time. It stomps for
 *   2, and what it stomps is dazed.
 *
 * My picks, hers to change: the staff the Warrior's blow, reaching 56, every 0.45 s; the forest ball the Warrior's
 * blow from 170, every 0.7 s; Call of the Forest every 10 s, all within 110 held 2 s (a boss on the Warrior's stun
 * limit) and hit for 1 (2 from level 11); the golem every 20 s, 20 hits at level 1, 25 at 6, 30 at 11, 35 at 16,
 * stomping for 2 every 1.8 s and dazing half a second.
 *
 * Here: the numbers, free of the game. His waits live in the Warrior's bag (warrior.ts Fury), so the pepper works.
 */
import { basicPower, type Fury, peppered } from './warrior';

export type Grove = 'roots' | 'golem';
/** His human powers, in the order of his buttons. */
export const GROVES: readonly Grove[] = ['roots', 'golem'];
export const GROVE_SPECS: Readonly<Record<Grove, { name: string; every: number }>> = {
  roots: { name: 'Call of the Forest', every: 10 },
  golem: { name: 'Ground Golem', every: 20 },
};

/** The staff, up close: how far, how often, how hard (the Warrior's blow). */
export const STAFF_REACH = 56;
export const STAFF_RELOAD = 0.45;
export function staffPower(lv: number): number {
  return basicPower(lv);
}

/** The forest ball, from range: how far, how often, how hard (the Warrior's blow). */
export const FOREST_RANGE = 170;
export const FOREST_RELOAD = 0.7;
export function forestPower(lv: number): number {
  return basicPower(lv);
}

/** Call of the Forest: how wide, how long it holds, how hard. */
export const ROOTS_R = 110;
export const ROOTS_HOLD = 2;
export function rootsPower(lv: number): number {
  return lv >= 11 ? 2 : 1;
}

/** The Ground Golem: his hits by level, and how long his stomp dazes. */
export function golemHits(lv: number): number {
  if (lv >= 16) return 35;
  if (lv >= 11) return 30;
  if (lv >= 6) return 25;
  return 20;
}
export const GOLEM_DAZE = 0.5;

/** Why he cannot, or null: each power its wait, which the pepper skips. */
export function noGrove(f: Fury, g: Grove): 'wait' | null {
  return (f.cd[g] ?? 0) > 0 && !peppered(f) ? 'wait' : null;
}
export function grove(f: Fury, g: Grove): boolean {
  if (noGrove(f, g)) return false;
  if (peppered(f)) {
    f.skips--;
    f.cd[g] = 0;
  } else f.cd[g] = GROVE_SPECS[g].every;
  return true;
}
