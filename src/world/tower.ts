/**
 * The towers, climbed as little dungeons: island 2's, two floors of monkeys and
 * the roof, where the sorcerer waits; island 3's, the same again, where he
 * waits a second time; island 7's, where he waits a third; island 8's, where
 * his master the Heron waits behind two floors of hired men; and island 9's,
 * where he waits again in his nest, shielded by the orb of power. The floors are
 * rooms in a pocket of the world far from any sea, so the figure walks, throws
 * and is bonked in them exactly as it does outside; the game draws them as
 * stone rooms lit by torches, and the roof under the sky. The figure arrives at the front of each room, nearest the
 * viewer, and the stairs up appear at the back once the room is beaten.
 */

import { TOWER } from './isle2';

/**
 * A stone floor, a roof under the sky, the hall under island 3's tower, the demon dimension, the drowned
 * temple, Gigantis (its courtyard under the green sky, its halls, its throne room, and the ruins behind it), the
 * Heron's nest on top of island 9's tower, or a room inside the metal bridge.
 */
export type RoomKind =
  | 'floor'
  | 'roof'
  | 'hall'
  | 'demon'
  | 'temple'
  | 'court'
  | 'castle'
  | 'throne'
  | 'ruins'
  | 'nest'
  | 'perch'
  | 'crypt'
  | 'arena'
  | 'bridge'
  | 'skull'
  | 'skrill'
  | 'cheese'
  | 'cheesethrone'
  | 'tomb'
  | 'tombtop';
export type Room = { x: number; y: number; r: number; roof: boolean; kind: RoomKind };

export const ROOM_R = 130;
export const ROOMS: readonly Room[] = [
  // Island 2's tower.
  { x: -6000, y: -6000, r: ROOM_R, roof: false, kind: 'floor' },
  { x: -6000, y: -6900, r: ROOM_R, roof: false, kind: 'floor' },
  { x: -6000, y: -7800, r: ROOM_R + 20, roof: true, kind: 'roof' },
  // Island 3's.
  { x: -7500, y: -6000, r: ROOM_R, roof: false, kind: 'floor' },
  { x: -7500, y: -6900, r: ROOM_R, roof: false, kind: 'floor' },
  { x: -7500, y: -7800, r: ROOM_R + 20, roof: true, kind: 'roof' },
  // Under island 3's tower, dived to: the swordsman's hall; and where he takes you, the demon dimension.
  { x: -9000, y: -6000, r: ROOM_R + 30, roof: false, kind: 'hall' },
  { x: -9000, y: -7000, r: ROOM_R + 40, roof: false, kind: 'demon' },
  // Under island 6, where the Deep One drags the boat: its drowned temple.
  { x: -10500, y: -6000, r: ROOM_R + 50, roof: false, kind: 'temple' },
  // Island 7's tower, where the sorcerer waits a third time.
  { x: -12000, y: -6000, r: ROOM_R, roof: false, kind: 'floor' },
  { x: -12000, y: -6900, r: ROOM_R, roof: false, kind: 'floor' },
  { x: -12000, y: -7800, r: ROOM_R + 20, roof: true, kind: 'roof' },
  // Gigantis, through island 7's portal: the courtyard inside its gate, and two halls.
  { x: -13500, y: -6000, r: ROOM_R + 40, roof: false, kind: 'court' },
  { x: -13500, y: -6900, r: ROOM_R + 30, roof: false, kind: 'castle' },
  { x: -13500, y: -7800, r: ROOM_R + 30, roof: false, kind: 'castle' },
  // And its throne room, where the Forgotten One waits.
  { x: -13500, y: -8800, r: ROOM_R + 60, roof: false, kind: 'throne' },
  // Behind the throne's locked door: the ruins.
  { x: -13500, y: -10000, r: ROOM_R + 90, roof: false, kind: 'ruins' },
  // Island 8's tower: two floors of the Heron's hired men, and the roof, where he waits.
  { x: -15000, y: -6000, r: ROOM_R, roof: false, kind: 'floor' },
  { x: -15000, y: -6900, r: ROOM_R, roof: false, kind: 'floor' },
  { x: -15000, y: -7800, r: ROOM_R + 30, roof: true, kind: 'roof' },
  // Island 9's, the Heron's own: two floors of hired men, and his nest on top.
  { x: -16500, y: -6000, r: ROOM_R, roof: false, kind: 'floor' },
  { x: -16500, y: -6900, r: ROOM_R, roof: false, kind: 'floor' },
  { x: -16500, y: -7800, r: ROOM_R + 40, roof: true, kind: 'nest' },
  // Island 10's: up its long stairs to the roof, where the giant pelican nests in the sun.
  { x: -18000, y: -7800, r: ROOM_R + 40, roof: true, kind: 'perch' },
  // Behind the skull door at the back of the ruins, opened with the key from island 11's lagoon: the crypt, where the
  // Forgotten One waits again.
  { x: -13500, y: -11300, r: ROOM_R + 60, roof: false, kind: 'crypt' },
  // The Battle Barge's three arenas, the kid's: a round wooden barge out on the open sea, small, medium and large.
  { x: -19500, y: -6000, r: 150, roof: false, kind: 'arena' },
  { x: -19500, y: -7000, r: 200, roof: false, kind: 'arena' },
  { x: -19500, y: -8200, r: 260, roof: false, kind: 'arena' },
  // Inside the metal bridge (world/bridgein.ts), through its door from the boat: the round observatory in its middle,
  // and the rooms off it, your room, the science room, the missions room, the news room and the dock on the tar side.
  { x: -21000, y: -6000, r: 200, roof: false, kind: 'bridge' },
  { x: -21000, y: -7000, r: 130, roof: false, kind: 'bridge' },
  { x: -21000, y: -8000, r: 140, roof: false, kind: 'bridge' },
  { x: -22000, y: -6000, r: 140, roof: false, kind: 'bridge' },
  { x: -22000, y: -7000, r: 140, roof: false, kind: 'bridge' },
  { x: -22000, y: -8000, r: 150, roof: false, kind: 'bridge' },
  // Skrill's tower on Skull Island: four floors of black stone lit purple, held by his men and his displacer beasts.
  { x: -23500, y: -6000, r: ROOM_R + 40, roof: false, kind: 'skull' },
  { x: -23500, y: -6900, r: ROOM_R + 40, roof: false, kind: 'skull' },
  { x: -23500, y: -7800, r: ROOM_R + 40, roof: false, kind: 'skull' },
  { x: -23500, y: -8700, r: ROOM_R + 40, roof: false, kind: 'skull' },
  // Up the ladder from the bridge's observatory: its roof, open to the sky, with the orb in the middle.
  { x: -21000, y: -9100, r: 150, roof: false, kind: 'bridge' },
  // Through Skrill's own door at the top of his fourth floor: the open top of his tower, where he waits.
  { x: -23500, y: -9700, r: ROOM_R + 80, roof: true, kind: 'skrill' },
  // Inside Sir Bucksworth XIV's cheese-wheel castle on Goat Isle (world/goatcastle.ts): the Hall of Portraits, and
  // through the door at its back, his throne room.
  { x: -25000, y: -6000, r: 150, roof: false, kind: 'cheese' },
  { x: -25000, y: -7000, r: 150, roof: false, kind: 'cheesethrone' },
  // Inside the castle in the middle of Tomb Island (world/tombcastle.ts): three floors of the undead, the second
  // set with spike traps, and at the top the necromancer's own hall.
  { x: -26500, y: -6000, r: 160, roof: false, kind: 'tomb' },
  { x: -26500, y: -7000, r: 160, roof: false, kind: 'tomb' },
  { x: -26500, y: -8000, r: 160, roof: false, kind: 'tomb' },
  { x: -26500, y: -9000, r: 185, roof: false, kind: 'tombtop' },
];
/** Island 2's roof, island 3's, island 7's and island 8's, in ROOMS. Island 9's is NEST9. */
export const ROOF = 2;
export const ROOF3 = 5;
export const ROOF7 = 11;
export const ROOF8 = 19;
/** The Heron's nest, on top of island 9's tower. */
export const NEST9 = 22;
/** The giant pelican's roof, on top of island 10's tower: the only room in it. */
export const ROOF10 = 23;
/** The hall under island 3's tower, and the demon dimension. */
export const HALL = 6;
export const DEMON = 7;
/** The drowned temple under island 6. */
export const TEMPLE6 = 8;
/** Gigantis: its courtyard, then its two halls, then its throne room, in order. */
export const GATE = 12;
export const HALL_A = 13;
export const HALL_B = 14;
export const THRONE = 15;
/** The ruins behind the throne, through its door once the Forgotten One's bones have given the key. */
export const RUINS = 16;
/** The crypt behind the ruins' skull door. */
export const CRYPT = 24;
/** The Battle Barge's arenas, by size. */
export const ARENAS = { small: 25, medium: 26, large: 27 } as const;
/** Inside the metal bridge: the observatory, then the rooms off it. */
export const BRIDGE_OBS = 28;
export const BRIDGE_YOU = 29;
export const BRIDGE_SCIENCE = 30;
export const BRIDGE_MISSIONS = 31;
export const BRIDGE_NEWS = 32;
export const BRIDGE_TARDOCK = 33;
/** The bridge's roof, up the observatory's ladder, where the orb is. */
export const BRIDGE_ROOF = 38;
/** Skrill's tower: its four floors, in order, in ROOMS. The way up from the last is his own door. */
export const SKULL_FLOORS: readonly number[] = [34, 35, 36, 37];
/** Through it, the top of his tower, open to the sky: Skrill's own floor, the fifth. */
export const SKRILL_TOP = 39;
/** Inside Goat Isle's cheese-wheel castle: the Hall of Portraits, then the throne room. */
export const GOAT_HALL = 40;
export const GOAT_THRONE = 41;
/** Inside Tomb Island's castle: its three floors, climbed in order, and its top, the necromancer's hall. */
export const TOMB_FLOORS: readonly number[] = [42, 43, 44];
export const TOMB_TOP = 45;
/** Each tower: its first floor and its roof, in ROOMS. The floors between are climbed in order. */
export const TOWERS: readonly { first: number; roof: number }[] = [
  { first: 0, roof: ROOF },
  { first: 3, roof: ROOF3 },
  { first: 9, roof: ROOF7 },
  { first: 17, roof: ROOF8 },
  { first: 20, roof: NEST9 },
  { first: ROOF10, roof: ROOF10 },
];

const D = Math.SQRT1_2;
/** Where the figure arrives on a floor: the front of the room, toward the viewer. */
export function entry(i: number): { x: number; y: number } {
  const r = ROOMS[i] as Room;
  return { x: r.x + r.r * 0.55 * D, y: r.y + r.r * 0.55 * D };
}
/** Where the stairs up stand: the back of the room. */
export function stairs(i: number): { x: number; y: number } {
  const r = ROOMS[i] as Room;
  return { x: r.x - r.r * 0.6 * D, y: r.y - r.r * 0.6 * D };
}

/** The doorstep outside island 2's tower door, on its face toward the viewer. Island 3's is DOOR3. */
export const DOOR = { x: TOWER.x + 46 * D, y: TOWER.y + 46 * D } as const;
/** How near the doorstep, or the stairs, the figure must be to use them. */
export const STEP = 24;

/** The room a point is in, or -1. */
export function roomAt(x: number, y: number): number {
  return ROOMS.findIndex((r) => Math.hypot(x - r.x, y - r.y) < r.r + 30);
}

/** Dry floor inside a room, kept off its walls. */
export function onFloor(x: number, y: number): boolean {
  return ROOMS.some((r) => Math.hypot(x - r.x, y - r.y) <= r.r - 12);
}

/** A spot inside a room brought onto its floor, this far in from the wall; anywhere else, the spot as it is. */
export function ontoFloor(x: number, y: number, off = 22): { x: number; y: number } {
  const r = ROOMS[roomAt(x, y)];
  const d = r ? Math.hypot(x - r.x, y - r.y) : 0;
  if (!r || d <= r.r - off) return { x, y };
  const k = (r.r - off) / d;
  return { x: r.x + (x - r.x) * k, y: r.y + (y - r.y) * k };
}

/** The demon dimension's cage, at the back of it, where the warlock is kept: its middle and half its width. */
export const CAGE = {
  x: (ROOMS[DEMON] as Room).x - 70,
  y: (ROOMS[DEMON] as Room).y - 70,
  r: 16,
} as const;
