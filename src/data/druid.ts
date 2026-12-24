/**
 * The Druid in New Dimensions (data/dimension.ts), the kid's: he turns into animals, his first three the owl, the
 * griffon and the bear (his answers of 2026-11-08), a button for each ("each"); and as a human, before he turns into
 * anything, "call of the forest, suman the ground golem, staff atack, forest ball" (his tab "questions nov 10").
 * He becomes the animals; the owner's Shaman, to come, calls animal spirits and totems instead, so none of those here.
 *
 * The forms (part two): a button for each animal, and in a form, its own power and a way back to human in place of his
 * human two. Each changes his speed, hearts and blow (the plan): the owl quick and hard to catch, the griffon in
 * between and diving, the bear slow, tough and hitting hard. All three get over what stands in the way (his: they fly
 * over things) and claw, no pecking; the owl swoops in.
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
import { basicPower, type Fury, peppered, slamPower } from './warrior';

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

/* ---------- The forms (part two) ---------- */

export type Form = 'owl' | 'griffon' | 'bear';
export const FORMS: readonly Form[] = ['owl', 'griffon', 'bear'];
export type FormMove = 'swoop' | 'dive' | 'maul';
export type FormSpec = {
  name: string;
  /** How fast he goes, against his own pace. */
  speed: number;
  /** Hearts more (or fewer) than his level gives. */
  hearts: number;
  /** His claws: how far they reach and how often. */
  reach: number;
  every: number;
  /** Its own power, on the first button while he is it. */
  move: FormMove;
};
/** My picks, hers to change. */
export const FORM_SPECS: Readonly<Record<Form, FormSpec>> = {
  owl: { name: 'Owl', speed: 1.5, hearts: -1, reach: 52, every: 0.35, move: 'swoop' },
  griffon: { name: 'Griffon', speed: 1.25, hearts: 1, reach: 56, every: 0.55, move: 'dive' },
  bear: { name: 'Bear', speed: 0.8, hearts: 3, reach: 60, every: 0.8, move: 'maul' },
};
export const MOVE_SPECS: Readonly<Record<FormMove, { name: string; every: number }>> = {
  swoop: { name: 'Swoop', every: 4 },
  dive: { name: 'Dive', every: 6 },
  maul: { name: 'Maul', every: 5 },
};

/** His claws in each form: the owl the Warrior's blow, the griffon 1 more, the bear the Warrior's Slam and 1. */
export function clawPower(f: Form, lv: number): number {
  if (f === 'bear') return slamPower(lv) + 1;
  if (f === 'griffon') return basicPower(lv) + 1;
  return basicPower(lv);
}
/** His hearts in a form (or as himself): his level's, and the form's more or fewer, never under 2. */
export function formHearts(base: number, f: Form | null): number {
  return f ? Math.max(2, base + FORM_SPECS[f].hearts) : base;
}
/** Changing shape, his hurts come with him: the hearts lost stay lost, and he keeps at least 1. */
export function heartsAfterShift(hearts: number, maxBefore: number, maxAfter: number): number {
  return shiftHearts(hearts, maxBefore, maxAfter, 0).hearts;
}
/**
 * The same, with what that last heart let him off (owed) carried to his next change: a bear on his last heart who became
 * the owl and then the bear again came back with five.
 */
export function shiftHearts(
  hearts: number,
  maxBefore: number,
  maxAfter: number,
  owed: number,
): { hearts: number; owed: number } {
  // Whole again since: nothing is owed.
  const lost = hearts >= maxBefore ? 0 : maxBefore - hearts + owed;
  const left = maxAfter - lost;
  return { hearts: Math.max(1, left), owed: Math.max(0, 1 - left) };
}

/** The owl's Swoop: down on the nearest within reach, fast, for the Warrior's blow and 1, dazing it. */
export const SWOOP_RANGE = 220;
export const SWOOP_SPEED = 900;
export const SWOOP_DAZE = 0.5;
export function swoopPower(lv: number): number {
  return basicPower(lv) + 1;
}
/** The griffon's Dive: up and down on the biggest crowd within reach, all round where he lands. */
export const DIVE_RANGE = 260;
export const DIVE_R = 80;
export const DIVE_TIME = 0.6;
export const DIVE_HIGH = 100;
export const DIVE_DAZE = 0.5;
export function divePower(lv: number): number {
  return slamPower(lv) + 1;
}
/** The bear's Maul: a great swipe all round him. */
export const MAUL_R = 80;
export function maulPower(lv: number): number {
  return slamPower(lv) + 2;
}
/** The owl is hard to catch: every 3rd blow that would land on him misses. */
export const OWL_DODGE_EVERY = 3;
export function owlDodge(n: number): { n: number; miss: boolean } {
  const m = n + 1;
  return m >= OWL_DODGE_EVERY ? { n: 0, miss: true } : { n: m, miss: false };
}

/** Changing shape waits this long, whichever way (the pepper does not skip it: it is not a power). */
export const SHIFT_WAIT = 1.5;
export type DruidButton = Grove | Form | FormMove | 'human';
/** His buttons: as himself his two powers, in a form its power and the way back; then an animal each. */
export function druidButtons(f: Form | null): readonly DruidButton[] {
  return f ? [FORM_SPECS[f].move, 'human', ...FORMS] : [...GROVES, ...FORMS];
}
/** Why he cannot change shape, or null. */
export function noShift(fu: Fury, from: Form | null, to: Form | null): 'same' | 'wait' | null {
  if (from === to) return 'same';
  return (fu.cd.shift ?? 0) > 0 ? 'wait' : null;
}
export function shift(fu: Fury, from: Form | null, to: Form | null): boolean {
  if (noShift(fu, from, to)) return false;
  fu.cd.shift = SHIFT_WAIT;
  return true;
}
/** A form's own power: its wait, which the pepper skips. */
export function noMove(fu: Fury, m: FormMove): 'wait' | null {
  return (fu.cd[m] ?? 0) > 0 && !peppered(fu) ? 'wait' : null;
}
export function useMove(fu: Fury, m: FormMove): boolean {
  if (noMove(fu, m)) return false;
  if (peppered(fu)) {
    fu.skips--;
    fu.cd[m] = 0;
  } else fu.cd[m] = MOVE_SPECS[m].every;
  return true;
}
