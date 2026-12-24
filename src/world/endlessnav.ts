/**
 * Finding the way on the Endless Isle, for the battles' bots: the island as two grids in its own frame (u across the
 * screen, v down it). A fine one says where a fighter can stand and where it wades; a coarse one carries the ways to a
 * place, a field of how far every cell is from it, so a bot heads downhill. Both are laid out the same either side of
 * the channel and either side of the middle line, so the way from the ninjas' fort mirrors the way from the pirates'.
 * Worked out once, on first use.
 */

import { inShallowsAt, onEndlessAt } from './endless';

/** The fine grid: cells this wide, centred on the island's middle. */
const FINE = 8;
const FU = 226;
const FV = 270;
const FU0 = -(FU * FINE) / 2;
const FV0 = -(FV * FINE) / 2;
/** The coarse one, its cells' middles mirrored about both lines too. */
export const NAV = { cell: 20, nu: 90, nv: 108 } as const;
const CU0 = -(NAV.nu * NAV.cell) / 2;
const CV0 = -(NAV.nv * NAV.cell) / 2;

let fine: Uint8Array | null = null;
/** 1 to stand on, 2 to wade, 0 not. */
function fineGrid(): Uint8Array {
  if (fine) return fine;
  const g = new Uint8Array(FU * FV);
  for (let j = 0; j < FV; j++)
    for (let i = 0; i < FU; i++) {
      const u = FU0 + (i + 0.5) * FINE;
      const v = FV0 + (j + 0.5) * FINE;
      if (onEndlessAt(u, v)) g[j * FU + i] = inShallowsAt(u, v) ? 2 : 1;
    }
  fine = g;
  return g;
}

function fineAt(u: number, v: number): number {
  const i = Math.floor((u - FU0) / FINE);
  const j = Math.floor((v - FV0) / FINE);
  if (i < 0 || j < 0 || i >= FU || j >= FV) return 0;
  return fineGrid()[j * FU + i] as number;
}
/** Whether a fighter can stand here. */
export function walkable(u: number, v: number): boolean {
  return fineAt(u, v) > 0;
}
/** Whether it wades here, at half pace. */
export function wading(u: number, v: number): boolean {
  return fineAt(u, v) === 2;
}

/** Whether the straight way between two points is all ground, looked at every few steps. */
export function clearLine(u0: number, v0: number, u1: number, v1: number): boolean {
  const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / (FINE * 0.75));
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    if (!walkable(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t)) return false;
  }
  return true;
}

let coarse: Uint8Array | null = null;
/**
 * A coarse cell is ground if all of it is, looked at in a three by three, so a wall thinner than a cell (the forts'
 * are 14) still stands in the way; 2 if its middle wades.
 */
function coarseGrid(): Uint8Array {
  if (coarse) return coarse;
  const g = new Uint8Array(NAV.nu * NAV.nv);
  for (let j = 0; j < NAV.nv; j++)
    for (let i = 0; i < NAV.nu; i++) {
      const [mu, mv] = cellMid(i, j);
      let ok = true;
      for (const a of [-7, 0, 7])
        for (const b of [-7, 0, 7]) if (!fineAt(mu + a, mv + b)) ok = false;
      g[j * NAV.nu + i] = ok ? fineAt(mu, mv) : 0;
    }
  coarse = g;
  return g;
}
function cellMid(i: number, j: number): [number, number] {
  return [CU0 + (i + 0.5) * NAV.cell, CV0 + (j + 0.5) * NAV.cell];
}
function cellOf(u: number, v: number): [number, number] {
  return [Math.floor((u - CU0) / NAV.cell), Math.floor((v - CV0) / NAV.cell)];
}

/** The ground cell nearest a point, within a few cells; -1 if there is none. */
function nearestCell(u: number, v: number): number {
  const g = coarseGrid();
  const [ci, cj] = cellOf(u, v);
  let best = -1;
  let bd = Infinity;
  for (let r = 0; r <= 4 && best < 0; r++)
    for (let j = cj - r; j <= cj + r; j++)
      for (let i = ci - r; i <= ci + r; i++) {
        if (i < 0 || j < 0 || i >= NAV.nu || j >= NAV.nv || !g[j * NAV.nu + i]) continue;
        const [mu, mv] = cellMid(i, j);
        const d = Math.hypot(mu - u, mv - v);
        if (d < bd) {
          bd = d;
          best = j * NAV.nu + i;
        }
      }
  return best;
}

/** How far, walking, every coarse cell is from a place (wading counts double); Infinity where it cannot be reached. */
export type Flow = { readonly dist: Float32Array; readonly goal: readonly [number, number] };

const STEPS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

let doors: Uint8Array | null = null;
/**
 * Which of the eight steps out of each cell can be walked, a bit each: onto ground, not cutting a corner past ground that
 * is not there, and with nothing thin between, such as the tip of a gatepost, which both cells miss and bots pushed at.
 */
function openSteps(): Uint8Array {
  if (doors) return doors;
  const g = coarseGrid();
  const out = new Uint8Array(NAV.nu * NAV.nv);
  for (let j = 0; j < NAV.nv; j++)
    for (let i = 0; i < NAV.nu; i++) {
      const c = j * NAV.nu + i;
      if (!g[c]) continue;
      const [u, v] = cellMid(i, j);
      STEPS.forEach(([di, dj], s) => {
        const x = i + di;
        const y = j + dj;
        if (x < 0 || y < 0 || x >= NAV.nu || y >= NAV.nv || !g[y * NAV.nu + x]) return;
        if (di && dj && (!g[j * NAV.nu + x] || !g[y * NAV.nu + i])) return;
        const [mu, mv] = cellMid(x, y);
        if (clearLine(u, v, mu, mv)) out[c] = (out[c] as number) | (1 << s);
      });
    }
  doors = out;
  return out;
}

/** The ways worked out, by the cell they lead to; the oldest let go past this many, chases making new ones. */
const flows = new Map<number, Flow>();
const FLOWS_KEPT = 96;
/** The way to a place, worked out once for each cell it can be in. */
export function flowTo(u: number, v: number): Flow {
  const g = coarseGrid();
  const start = nearestCell(u, v);
  const cached = flows.get(start);
  if (cached) {
    flows.delete(start);
    flows.set(start, cached);
    // The way to the cell is the same; the place in it may not be (a foe on the move).
    return { dist: cached.dist, goal: [u, v] };
  }
  const n = NAV.nu * NAV.nv;
  const dist = new Float32Array(n).fill(Infinity);
  if (start >= 0) {
    // Dijkstra, on a little binary heap of cells.
    const heap: number[] = [start];
    dist[start] = 0;
    const less = (a: number, b: number) => (dist[a] as number) < (dist[b] as number);
    const push = (c: number) => {
      heap.push(c);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (!less(heap[k] as number, heap[p] as number)) break;
        [heap[k], heap[p]] = [heap[p] as number, heap[k] as number];
        k = p;
      }
    };
    const pop = (): number => {
      const top = heap[0] as number;
      const last = heap.pop() as number;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && less(heap[l] as number, heap[m] as number)) m = l;
          if (r < heap.length && less(heap[r] as number, heap[m] as number)) m = r;
          if (m === k) break;
          [heap[k], heap[m]] = [heap[m] as number, heap[k] as number];
          k = m;
        }
      }
      return top;
    };
    const done = new Uint8Array(n);
    const open = openSteps();
    while (heap.length) {
      const c = pop();
      if (done[c]) continue;
      done[c] = 1;
      const ci = c % NAV.nu;
      const cj = (c - ci) / NAV.nu;
      for (let s = 0; s < STEPS.length; s++) {
        if (!((open[c] as number) & (1 << s))) continue;
        const [di, dj, w] = STEPS[s] as (typeof STEPS)[number];
        const k = (cj + dj) * NAV.nu + ci + di;
        if (done[k]) continue;
        const nd = (dist[c] as number) + w * NAV.cell * (g[k] === 2 ? 2 : 1);
        if (nd < (dist[k] as number)) {
          dist[k] = nd;
          push(k);
        }
      }
    }
  }
  const f: Flow = { dist, goal: [u, v] };
  flows.set(start, f);
  if (flows.size > FLOWS_KEPT) flows.delete(flows.keys().next().value as number);
  return f;
}

/** How far, walking, a point is from a flow's place (Infinity if it cannot get there). */
export function distOf(f: Flow, u: number, v: number): number {
  const c = nearestCell(u, v);
  return c < 0 ? Infinity : (f.dist[c] as number);
}

/**
 * Which way to walk from a point to get to a flow's place: downhill, aiming a few cells ahead where the way there is
 * clear, so a bot cuts across open ground rather than zig-zagging cell by cell. Straight at the place once it is in
 * sight and near; null when there is no way.
 */
export function steer(f: Flow, u: number, v: number): [number, number] | null {
  const [gu, gv] = f.goal;
  const near = Math.hypot(gu - u, gv - v);
  if (near < 1) return [0, 0];
  if (near < NAV.cell * 4 && clearLine(u, v, gu, gv)) return [(gu - u) / near, (gv - v) / near];
  // From the best of the cells about it that it can walk straight to: the nearest of all may lie across a wall, and it
  // marched on the spot against a gatepost, or to and fro by a flag it never touched.
  const n = nearestCell(u, v);
  if (n < 0) return null;
  let c = Number.isFinite(f.dist[n] as number) ? n : -1;
  let best = Infinity;
  for (let dj = -2; dj <= 2; dj++)
    for (let di = -2; di <= 2; di++) {
      const i = (n % NAV.nu) + di;
      const j = Math.floor(n / NAV.nu) + dj;
      if (i < 0 || j < 0 || i >= NAV.nu || j >= NAV.nv) continue;
      const k = j * NAV.nu + i;
      const [mu, mv] = cellMid(i, j);
      const way = (f.dist[k] as number) + Math.hypot(mu - u, mv - v);
      if (way < best && clearLine(u, v, mu, mv)) {
        best = way;
        c = k;
      }
    }
  if (c < 0) return null;
  if (f.dist[c] === 0) return [(gu - u) / near, (gv - v) / near];
  let aim: [number, number] = cellMid(c % NAV.nu, Math.floor(c / NAV.nu));
  const open = openSteps();
  for (let s = 0; s < 4; s++) {
    const ci = c % NAV.nu;
    const cj = (c - ci) / NAV.nu;
    let next = c;
    for (let q = 0; q < STEPS.length; q++) {
      if (!((open[c] as number) & (1 << q))) continue;
      const [di, dj] = STEPS[q] as (typeof STEPS)[number];
      const k = (cj + dj) * NAV.nu + ci + di;
      if ((f.dist[k] as number) < (f.dist[next] as number)) next = k;
    }
    if (next === c) break;
    const m = cellMid(next % NAV.nu, Math.floor(next / NAV.nu));
    if (!clearLine(u, v, m[0], m[1])) break;
    aim = m;
    c = next;
  }
  const du = aim[0] - u;
  const dv = aim[1] - v;
  const d = Math.hypot(du, dv);
  if (d < 1) {
    const dg = Math.hypot(gu - u, gv - v);
    return dg < 1 ? [0, 0] : [(gu - u) / dg, (gv - v) / dg];
  }
  return [du / d, dv / d];
}
