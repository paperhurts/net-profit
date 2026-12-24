/**
 * Island 1's geometry and the two rules that keep everything off it, moved
 * verbatim from the prototype script. Anything that roams needs to know the
 * island exists: dolphins and the pirate steer around it with `around`, and
 * `pushOut` is the backstop for them and the boat.
 */

/** World size in units; the island sits at its centre. The buoys ring its edge. */
export const WS = 4800;
export const IX = 2400;
export const IY = 2400;
/** How far the deep runs past the buoys on every side. Only the flagship crosses them. */
export const DEEP = 1200;

/**
 * Past the deep's end, a second line of buoys, and past them the far deep, this far again on every
 * side: where the kid's islands 5 to 7 are. Until island 4's Tar Anchorer is beaten an anchor chain
 * runs between the far buoys, and nothing crosses it.
 */
export const FAR = 1800;
/** The far buoys stand this often along the deep's end. */
export const FAR_BUOY_GAP = 300;

/** Past the buoys, out in the deep. */
export function pastBuoys(x: number, y: number): boolean {
  return x < 0 || x > WS || y < 0 || y > WS;
}

/** Past the far buoys too, out in the far deep. */
export function pastFar(x: number, y: number): boolean {
  return x < -DEEP || x > WS + DEEP || y < -DEEP || y > WS + DEEP;
}

/**
 * Past the far deep's end, the kid's far far buoys (his fifth list: "a bigger ocean, past a third line of buoys"), and
 * past them the far far sea, this far again on every side: where island 11 is, past island 10 (the owner's call,
 * 2026-10-16). It is open sea with no land in sight, so the flagship is held at the far far buoys until it carries a
 * crow from island 10, the kind of bird sailors once let go to find land.
 */
export const FARFAR = 2400;
/** The far far buoys stand this often along the far deep's end. */
export const FARFAR_BUOY_GAP = 400;

/** Past the far far buoys too, out in the far far sea. */
export function pastFarFar(x: number, y: number): boolean {
  const e = DEEP + FAR;
  return x < -e || x > WS + e || y < -e || y > WS + e;
}

/** How far past the buoys a hull may go: none, the deep, the far deep too, or the far far sea as well. */
export function seaEdge(flagship: boolean, farOpen: boolean, farFarOpen = false): number {
  if (!flagship) return 0;
  return DEEP + (farOpen ? FAR + (farFarOpen ? FARFAR : 0) : 0);
}
/** Island radius. */
export const IR = 210;
/** Where the pier leaves the beach. */
export const PX0 = IX + IR - 30;

/** The palace tree and the watchtower. */
export const TX = IX - 80;
export const TY = IY + 40;
export const TWX = IX - 32;
export const TWY = IY - 2;

/** Entering this ring opens the shop and sells the hold. */
export const DOCK = { x: PX0 + 165, y: IY, r: 125 } as const;
export const CRATE = { x: PX0 + 129, y: IY } as const;
/** The fishmonger's stall, on the beach just south of the pier root; opens with the watchtower. */
export const STALL = { x: IX + 150, y: IY + 35 } as const;
/**
 * The Ten Cent Bridge, named for a bridge the owner's family crossed to reach the beach. It
 * leaves the island's west shore at 200 degrees, in the gap between two sardine schools, and
 * ends at a little beach of its own. Hulls are pushed off it, as off the pier.
 */
export const BRIDGE_ANGLE = (200 * Math.PI) / 180;
const BU = Math.cos(BRIDGE_ANGLE);
const BV = Math.sin(BRIDGE_ANGLE);
/** How far the span runs from the shore to the beach. */
export const BRIDGE_SPAN = 232;
export const BRIDGE = {
  ax: IX + BU * (IR - 8),
  ay: IY + BV * (IR - 8),
  bx: IX + BU * (IR + BRIDGE_SPAN),
  by: IY + BV * (IR + BRIDGE_SPAN),
  /** Deck width and height off the water. */
  w: 22,
  z: 12,
} as const;
export const BEACH = {
  x: IX + BU * (IR + BRIDGE_SPAN + 74),
  y: IY + BV * (IR + BRIDGE_SPAN + 74),
  r: 86,
} as const;
/** How far out along the bridge's line its beach is. */
const BEACH_OUT = IR + BRIDGE_SPAN + 74;
/**
 * The way to (tx, ty) for something kept this far (pad) off the Ten Cent Bridge and its beach: there, or, where the span
 * is in between, out past the beach first. The corner between the two is a trap otherwise: a pirate on its way off sailed
 * into it and stayed for good, and no pirate ever came again.
 */
export function roundBridge(x: number, y: number, tx: number, ty: number, pad: number): Point {
  // Along the bridge's line from the island's middle, and off to its side.
  const a = (x - IX) * BU + (y - IY) * BV;
  const o = -(x - IX) * BV + (y - IY) * BU;
  const ta = (tx - IX) * BU + (ty - IY) * BV;
  const to = -(tx - IX) * BV + (ty - IY) * BU;
  if (o * to >= 0) return [tx, ty];
  const tip = BEACH_OUT + BEACH.r + pad;
  const over = a + ((ta - a) * o) / (o - to);
  if (over < 0 || over > tip) return [tx, ty];
  const at = (u: number, v: number): Point => [IX + BU * u - BV * v, IY + BV * u + BU * v];
  const side = o > 0 ? 1 : -1;
  // Out alongside the beach on its own side, and then across beyond it.
  return a < BEACH_OUT ? at(BEACH_OUT + 6, side * (BEACH.r + pad + 14)) : at(tip + 26, -side * 16);
}

/** Circles along the span that hulls are pushed off. */
export const BRIDGE_BUMPS: readonly Point[] = Array.from({ length: 7 }, (_, i): Point => {
  const r = IR + 14 + i * 32;
  return [IX + BU * r, IY + BV * r];
});
/** The two large stone abutments, a third and two thirds of the way across. */
export const ABUTMENTS: readonly Point[] = [0.36, 0.7].map((t): Point => {
  const r = IR + BRIDGE_SPAN * t;
  return [IX + BU * r, IY + BV * r];
});
/** The unit vector across the bridge toward its south side, which faces the viewer. */
export const BRIDGE_SOUTH: Point = [BV, -BU];

/** A point along the bridge's line, d from its island end and o to its north side. */
export function bridgeAt(d: number, o = 0): Point {
  return [BRIDGE.ax + BU * d - BV * o, BRIDGE.ay + BV * d + BU * o];
}
/**
 * The bridge is drawn in this many parts along the span, each sorted by its own
 * depth: one object as long as this cannot have one depth.
 */
export const BRIDGE_PARTS = 6;
/** The depth a part of the bridge is sorted at: the world x + y of its middle. */
export function bridgePartDepth(i: number): number {
  const L = Math.hypot(BRIDGE.bx - BRIDGE.ax, BRIDGE.by - BRIDGE.ay);
  const m = bridgeAt((L * (i + 0.5)) / BRIDGE_PARTS);
  return m[0] + m[1];
}

/** Where the snook holds: in the shadow of the far abutment, on the south side. */
export const SNOOK_SPOT: Point = [
  (ABUTMENTS[1] as Point)[0] + BRIDGE_SOUTH[0] * 30,
  (ABUTMENTS[1] as Point)[1] + BRIDGE_SOUTH[1] * 30,
];

/** The pole of the umbrella on the beach, up the sand and clear of the toll sign. */
export const UMBRELLA: Point = [BEACH.x - 22, BEACH.y - 26];
/** The post of the toll sign, just past the beach end of the bridge on its south side. */
export const TOLL_SIGN: Point = [
  BRIDGE.bx + BU * 6 + BRIDGE_SOUTH[0] * (BRIDGE.w / 2 + 10),
  BRIDGE.by + BV * 6 + BRIDGE_SOUTH[1] * (BRIDGE.w / 2 + 10),
];

/** Whether a point is on the beach or the bridge, or within pad of either: no place for flotsam or fish. */
export function nearBeach(x: number, y: number, pad: number): boolean {
  if (Math.hypot(x - BEACH.x, y - BEACH.y) < BEACH.r + pad) return true;
  const dx = BRIDGE.bx - BRIDGE.ax;
  const dy = BRIDGE.by - BRIDGE.ay;
  const t = Math.max(
    0,
    Math.min(1, ((x - BRIDGE.ax) * dx + (y - BRIDGE.ay) * dy) / (dx * dx + dy * dy)),
  );
  return Math.hypot(x - (BRIDGE.ax + dx * t), y - (BRIDGE.ay + dy * t)) < BRIDGE.w / 2 + pad;
}

/** The smokehouse, further down the beach; opens with the palace dome. */
export const SMOKEHOUSE = { x: IX + 130, y: IY + 100 } as const;

export type Point = readonly [number, number];

/** The pier as a world polygon. */
export const PIER: readonly Point[] = [
  [PX0, IY - 17],
  [PX0 + 155, IY - 17],
  [PX0 + 155, IY + 17],
  [PX0, IY + 17],
];
/** Circles along the pier that hulls are pushed off. */
export const PIER_BUMPS: readonly Point[] = [
  [PX0 + 45, IY],
  [PX0 + 80, IY],
  [PX0 + 115, IY],
  [PX0 + 142, IY],
];

/**
 * A waypoint for something at (x, y) heading to (tx, ty) that would otherwise
 * cross the island's disc of radius R: a point 200 units to the nearer side
 * and 40 units back. Returns the target itself when the straight line is fine.
 */
export function around(x: number, y: number, tx: number, ty: number, R: number): Point {
  const cx = IX - x;
  const cy = IY - y;
  const dc = Math.hypot(cx, cy);
  if (dc > R + 160) return [tx, ty];
  let dx = tx - x;
  let dy = ty - y;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d;
  dy /= d;
  if (dx * cx + dy * cy <= 0 || d < dc - R) return [tx, ty];
  const cross = dx * cy - dy * cx;
  if (Math.abs(cross) > R) return [tx, ty];
  const sg = cross >= 0 ? 1 : -1;
  return [x + ((sg * cy) / dc) * 200 - (cx / dc) * 40, y - ((sg * cx) / dc) * 200 - (cy / dc) * 40];
}

/** The point just past the nearest side of the world, for something leaving. */
export function nearestEdgeExit(x: number, y: number): Point {
  const d = [x, WS - x, y, WS - y];
  const m = Math.min(...d);
  if (m === d[0]) return [-260, y];
  if (m === d[1]) return [WS + 260, y];
  if (m === d[2]) return [x, -260];
  return [x, WS + 260];
}

/** Something with a position and a speed that can be shoved. */
export type Body = { x: number; y: number; v: number };

/** Move a body that is inside the circle out to its rim and bleed a little speed. */
export function pushOut(s: Body, cx: number, cy: number, r: number): void {
  const dx = s.x - cx;
  const dy = s.y - cy;
  const d = Math.hypot(dx, dy);
  if (d < r && d > 0) {
    s.x = cx + (dx / d) * r;
    s.y = cy + (dy / d) * r;
    s.v *= 0.94;
  }
}
