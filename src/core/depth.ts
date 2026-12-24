/**
 * Where someone standing at a point sorts among boxes on the ground, drawn far to near by their depth (x + y grows
 * toward the viewer). By one corner alone a long wall sorts wrongly against most of its own length: someone in front
 * of its near end was drawn behind it. So by its sides, as walkerDepth does out of doors (entities/walker.ts): past a
 * face that looks at the viewer is in front of it, short of one that looks away is behind it, and past one and short
 * of the other neither hides the other.
 */
export type DepthBox = { x0: number; y0: number; x1: number; y1: number; d: number };

export function amongBoxes(x: number, y: number, boxes: readonly DepthBox[], reach = 110): number {
  let lo = -Infinity;
  let hi = Infinity;
  for (const b of boxes) {
    const away = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1));
    if (away >= reach) continue;
    const front = x > b.x1 || y > b.y1;
    const behind = x < b.x0 || y < b.y0;
    if (front && !behind) lo = Math.max(lo, b.d);
    else if (behind && !front) hi = Math.min(hi, b.d);
  }
  const base = x + y;
  // Boxes that do not agree on it: over the one it stands in front of, so whoever it is can be seen.
  if (lo >= hi) return lo + 0.25;
  if (base <= lo) return Math.min(lo + 0.5, (lo + hi) / 2);
  if (base >= hi) return Math.max(hi - 0.5, (lo + hi) / 2);
  return base;
}
