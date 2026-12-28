// The south-west's 45-degree walls (the diagonal hall, floor 1's short hall to the side exit, the blocks' outer face),
// built straight on their real lines instead of from the 0.5 m grid's steps (the "saw" walls, Augusto 2026-12-27).
//
// The grid only changes where a line cuts a cell of open floor in two: it takes the class of what lies behind the wall
// (paintDiag), so the nav grid, the props and the walk test agree with the walls. What is drawn along these lines:
//   walls     one plane on the line from the floor to the ceiling, facing the open floor, with the store and restaurant
//             units of the fronts rules' `extra` faces (docs/floorplans/props.json) left open (up to a rule's `top`,
//             then wall to the ceiling). The shell skips the grid's stepped edges along a line (diagEdge).
//   outside   where a block meets the outside along a line, a plane facing out, a floor high (the face seen from the
//             side exit's glass), like the shell's outer faces of the blocks elsewhere.
//   floors    the diagonal hall (every floor) and the side exit's hall (floor 1) are floored exactly, their tiles and
//             black stripes laid square to the hall (floor_diag), the grid's cells under them skipped (diagFloor).
//   ceilings  floor 1: exact too, the grid of ceiling tiles turned with the floor (ceiling_diag). Floors 2 and 3 (the food
//             courts' smooth ceiling, no grid to turn): the grid's ceilings stay, and a band along each wall covers
//             the steps the grid leaves between its cells and the line. Bands lie in the grid's own planes and are
//             shaded by world position, so where they overlap nothing shows (as the shutters' fills, shutters.mts).
//   side exit the end of the side exit's hall: a barrier on the line (the doors are a kit piece, side_exit_doors), the
//             façade above it, and the courtyard outside it paved, seen through the glass.
import { CELL, NX, FLOOR_H, WALK, SOLIDC, EMPTY, HOLE, WALKABLE, SOLID, ceilFor } from "./config.mts";
import { floors, plans, inPoly, at, kindAt } from "./grid.mts";
import { type V3, geo, facedQuad } from "./geo.mts";
import { FRONTS, extraBays } from "./fronts.mts";

type P = [number, number];

/** The lines, end to end along the grid's diagonals (their ends on cell corners). `door`: the side exit's front. */
const LINES: { a: P; b: P; door?: boolean }[] = [
  { a: [27, 73], b: [45, 55] }, // the diagonal hall's north-east side (the W2 S block)
  { a: [27, 65], b: [45, 47] }, // its south-west side (floor 1: the stores; floors 2 and 3: the restaurants)
  { a: [29.5, 42.5], b: [39.5, 52.5] }, // floor 1: the side exit's hall, its north-west side
  { a: [33.5, 38.5], b: [43.5, 48.5] }, // and its south-east side
  { a: [29.5, 42.5], b: [33.5, 38.5], door: true }, // and its end, the side exit
  { a: [21, 59], b: [45, 35] }, // the blocks' outer face on the south-west
];

/** The halls floored exactly, per floor. */
const FLOORED: { floors: number[]; pts: P[] }[] = [
  { floors: [1, 2, 3], pts: [[27, 65], [27, 73], [45, 55], [45, 47]] },
  { floors: [1], pts: [[29.5, 42.5], [39.5, 52.5], [43.5, 48.5], [33.5, 38.5]] },
];
/** Floors whose exact halls get an exact ceiling (the turned tile grid) in place of the grid's. */
const EXACT_CEILING = new Set([1]);

/** The side exit: its front's line (floor 1), how high the doors' frame stands, the courtyard outside it (convex parts). */
export const SIDE_EXIT = {
  fi: 0,
  a: LINES[4].a,
  b: LINES[4].b,
  top: 3.5,
  courtyard: [
    [[15, 4], [45, 4], [45, 35], [15, 35]],
    [[15, 35], [45, 35], [21, 59], [15, 59]],
  ] as P[][],
};

const sub = (p: P, q: P): P => [p[0] - q[0], p[1] - q[1]];
const dot = (p: P, q: P) => p[0] * q[0] + p[1] * q[1];
const T = (p: P, h: number): V3 => [p[0], h, -p[1]];

/** A stretch of one line on one floor: from t0 to t1 along it (m), facing n (into the open floor, or out of the block). */
type Run = { a: P; u: P; n: P; t0: number; t1: number; out: boolean; kind: string; line: number };

/** The plan's kind at a point (the last box or polygon over it wins, as the grid paints them: grid.mts), and its class.
 *  Read from the plan, not the grid: the grid's cells straddle these lines, and a probe far enough off the line to
 *  miss them lands past the line's end beside a corner. An empty point here is the outside (no enclosed gaps along
 *  these lines). */
function pointClass(fi: number, x: number, y: number): { c: number; k: string } {
  const plan = plans[fi];
  let k = "";
  for (const p of plan.polygons) if (inPoly(x, y, p.points)) k = p.kind;
  for (const b of plan.boxes) if (x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1) k = b.kind;
  const c = k === "void" ? (fi === 0 ? WALK : HOLE) : WALKABLE.has(k) ? WALK : SOLID.has(k) ? SOLIDC : EMPTY;
  return { c, k };
}

/** What one point of a line has on its two sides (probed 5 cm off it): the open floor on one (n points to it) and a
 *  block or the outside on the other; or a block on one and the outside on the other (out: the wall faces out); or
 *  neither. */
function classify(fi: number, p: P, left: P): { n: P; out: boolean; kind: string; toOutside: boolean } | null {
  const side = (s: number) => {
    const { c, k } = pointClass(fi, p[0] + s * left[0] * 0.05, p[1] + s * left[1] * 0.05);
    return { c, k, o: c === EMPTY };
  };
  const L = side(1);
  const R = side(-1);
  const neg: P = [-left[0], -left[1]];
  if (L.c === WALK && R.c !== WALK) return { n: left, out: false, kind: L.k, toOutside: R.o };
  if (R.c === WALK && L.c !== WALK) return { n: neg, out: false, kind: R.k, toOutside: L.o };
  if (L.c === SOLIDC && R.o) return { n: neg, out: true, kind: "", toOutside: true };
  if (R.c === SOLIDC && L.o) return { n: left, out: true, kind: "", toOutside: true };
  return null;
}

/** Every line's runs on one floor: sampled finely, cut where what lies on its sides changes, the cuts snapped to the
 *  cell corners on the line (where the plans' corners are). The walls that face the open floor and border the outside
 *  get an outer face too (the side exit's hall, past the blocks). */
function lineRuns(fi: number): Run[] {
  const runs: Run[] = [];
  const corner = CELL * Math.SQRT2;
  LINES.forEach((line, li) => {
    const len = Math.hypot(line.b[0] - line.a[0], line.b[1] - line.a[1]);
    const u: P = [(line.b[0] - line.a[0]) / len, (line.b[1] - line.a[1]) / len];
    const left: P = [-u[1], u[0]];
    const step = 0.05;
    let cur: (Run & { toOutside: boolean }) | null = null;
    const close = (t: number) => {
      if (!cur) return;
      cur.t1 = Math.min(len, Math.round(t / corner) * corner);
      if (cur.t1 - cur.t0 > 0.1) {
        runs.push({ ...cur });
        if (!cur.out && cur.toOutside && !line.door) runs.push({ ...cur, n: [-cur.n[0], -cur.n[1]], out: true, kind: "" });
      }
      cur = null;
    };
    for (let t = step / 2; t < len; t += step) {
      const p: P = [line.a[0] + u[0] * t, line.a[1] + u[1] * t];
      const c = classify(fi, p, left);
      const same = cur && c && c.out === cur.out && c.kind === cur.kind && c.toOutside === cur.toOutside && dot(c.n, cur.n) > 0;
      if (same) continue;
      close(t - step / 2);
      if (c) cur = { a: line.a, u, n: c.n, t0: Math.max(0, Math.round((t - step / 2) / corner) * corner), t1: len, out: c.out, kind: c.kind, line: li, toOutside: c.toOutside };
    }
    close(len);
  });
  return runs;
}

/** Per floor, worked out on first use. */
let runsCache: Run[][] | null = null;
export const runsOn = (fi: number) => (runsCache ??= floors.map((_, k) => lineRuns(k)))[fi];

/**
 * The grid agrees with the straight walls: an open cell the line cuts through (its centre on the line) is half behind
 * the wall, where nobody can stand, so it takes the class of the cell behind it (a block, or the outside). Without it
 * a cell's centre sat on the wall's plane (collision gives no push there), and nav paths ran half inside the wall. Called
 * by paintGrid (scripts/blockout/paint.mts), like the shutters' line (grid.mts, SHUTTER_CLEAR).
 */
export function paintDiag() {
  floors.forEach((f, fi) => {
    for (const r of runsOn(fi)) {
      if (r.out) continue;
      const len = r.t1 - r.t0;
      for (let t = r.t0 + CELL * Math.SQRT1_2; t < r.t1; t += CELL * Math.SQRT2) {
        if (t - r.t0 > len + 1e-6) break;
        const c: P = [r.a[0] + r.u[0] * t, r.a[1] + r.u[1] * t]; // a cell centre on the line (halfway between its corners)
        const i = Math.floor(c[0] / CELL);
        const j = Math.floor(c[1] / CELL);
        if (at(f, i, j) !== WALK) continue;
        const bi = Math.floor((c[0] - r.n[0] * 0.5) / CELL);
        const bj = Math.floor((c[1] - r.n[1] * 0.5) / CELL);
        const cls = at(f, bi, bj);
        f.cls[j * NX + i] = cls === WALK ? EMPTY : cls;
        f.kind[j * NX + i] = cls === WALK ? "" : kindAt(f, bi, bj);
      }
    }
  });
}

/**
 * Whether the grid's edge on side (di, dj) of cell (i, j), the cell its wall would face, is one of the steps along a
 * line this module builds straight: the edge within 0.3 m of the line, between the run's ends, and the cell on the
 * run's side of it (or on it). The shell skips those edges.
 */
export function diagEdge(fi: number, i: number, j: number, di: number, dj: number, out: boolean): boolean {
  const c: P = [(i + 0.5) * CELL, (j + 0.5) * CELL];
  const m: P = [c[0] + (di * CELL) / 2, c[1] + (dj * CELL) / 2];
  const half: P = [(dj * CELL) / 2, (di * CELL) / 2]; // along the edge
  for (const r of runsOn(fi)) {
    if (r.out !== out) continue;
    const across = dot(sub(m, r.a), r.n);
    if (Math.abs(across) > 0.3) continue;
    const e0 = dot(sub([m[0] - half[0], m[1] - half[1]], r.a), r.u);
    const e1 = dot(sub([m[0] + half[0], m[1] + half[1]], r.a), r.u);
    if (Math.min(e0, e1) < r.t0 - 0.01 || Math.max(e0, e1) > r.t1 + 0.01) continue;
    if (dot(sub(c, r.a), r.n) < -0.01) continue;
    return true;
  }
  return false;
}

/** Whether cell (i, j) on floor index fi lies in a hall floored exactly here (its centre inside or on the edge), and
 *  whether its ceiling is built here too. */
export function diagFloor(fi: number, i: number, j: number): { floor: boolean; ceiling: boolean } {
  const x = (i + 0.5) * CELL;
  const y = (j + 0.5) * CELL;
  for (const h of FLOORED) {
    if (!h.floors.includes(fi + 1)) continue;
    if (inPoly(x, y, h.pts) || onEdge(x, y, h.pts)) return { floor: true, ceiling: EXACT_CEILING.has(fi + 1) };
  }
  return { floor: false, ceiling: false };
}
function onEdge(x: number, y: number, pts: P[]) {
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k];
    const b = pts[(k + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u: P = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const t = dot([x - a[0], y - a[1]], u);
    const d = Math.abs((x - a[0]) * u[1] - (y - a[1]) * u[0]);
    if (d < 0.01 && t > -0.01 && t < len + 0.01) return true;
  }
  return false;
}

/** Where the units of the fronts rules' extra faces stand along a run: [t0, t1, top] (top above the floor, Infinity: to the ceiling). */
function openings(floor: number, r: Run): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const rule of FRONTS) {
    if (!rule.inset || !rule.bay || !rule.floors.includes(floor)) continue;
    for (const e of rule.extra ?? []) {
      if (e.floor !== floor) continue;
      for (const b of extraBays(e, rule.bay)) {
        const off = b.face.map((p) => Math.abs(dot(sub(p as P, r.a), r.n)));
        if (off[0] > 0.05 || off[1] > 0.05) continue;
        const [s0, s1] = b.face.map((p) => dot(sub(p as P, r.a), r.u)).sort((p, q) => p - q);
        if (s1 <= r.t0 + 0.01 || s0 >= r.t1 - 0.01) continue;
        out.push([s0, s1, rule.top ?? Infinity]);
      }
    }
  }
  return out.sort((p, q) => p[0] - q[0]);
}

/** A vertical strip of plane along a run, from t0 to t1, h0 to h1 (m above the floor's base y0), facing the run's n. */
function strip(mat: string, r: Run, t0: number, t1: number, y0: number, h0: number, h1: number) {
  if (t1 - t0 < 1e-3 || h1 - h0 < 1e-3) return;
  const p = (t: number): P => [r.a[0] + r.u[0] * t, r.a[1] + r.u[1] * t];
  facedQuad(geo(mat), T(p(t0), y0 + h0), T(p(t1), y0 + h0), T(p(t1), y0 + h1), T(p(t0), y0 + h1), [r.n[0], 0, -r.n[1]]);
}

/** A flat band along a run from t0 to t1, from the line to `w` into its open floor, at height y, facing `up`. */
function band(mat: string, r: Run, t0: number, t1: number, w: number, y: number, up: boolean) {
  const p = (t: number, s: number): P => [r.a[0] + r.u[0] * t + r.n[0] * s, r.a[1] + r.u[1] * t + r.n[1] * s];
  facedQuad(geo(mat), T(p(t0, 0), y), T(p(t1, 0), y), T(p(t1, w), y), T(p(t0, w), y), [0, up ? 1 : -1, 0]);
}

/** A convex polygon, flat at height y, facing up or down. */
function flat(mat: string, pts: P[], y: number, up: boolean) {
  for (let k = 1; k + 1 < pts.length; k++) facedQuad(geo(mat), T(pts[0], y), T(pts[k], y), T(pts[k + 1], y), T(pts[k + 1], y), [0, up ? 1 : -1, 0]);
}

/** Whether plan point (x, y) is inside or on one of the polygons floored here on floor index fi. */
function floored(fi: number, x: number, y: number) {
  return FLOORED.some((h) => h.floors.includes(fi + 1) && (inPoly(x, y, h.pts) || onEdge(x, y, h.pts)));
}

/**
 * Where a floored polygon's edge is open (no wall: the diagonal hall's mouth onto the west hall, x 27 to 33), the cells
 * it cuts in two have their centre on it: the shell leaves their floor (and on floor 1 their ceiling) to this module,
 * which floors only the polygon's half. Their other half, a triangle (the corner off the polygon and the two on the
 * edge), gets the hall's own floor and ceiling here, so the two floors meet on a straight line.
 */
function halfCells(fi: number) {
  const f = floors[fi];
  const y0 = fi * FLOOR_H;
  for (let j = 0; j < f.cls.length / NX; j++)
    for (let i = 0; i < NX; i++) {
      if (at(f, i, j) !== WALK || !diagFloor(fi, i, j).floor) continue;
      const corners: P[] = [[i * CELL, j * CELL], [(i + 1) * CELL, j * CELL], [(i + 1) * CELL, (j + 1) * CELL], [i * CELL, (j + 1) * CELL]];
      const off = corners.map((c) => !floored(fi, c[0], c[1]));
      if (off.filter(Boolean).length !== 1) continue;
      const k = off.indexOf(true);
      const tri: P[] = [corners[(k + 3) % 4], corners[k], corners[(k + 1) % 4]];
      flat("floors", tri, y0, true);
      const kind = kindAt(f, i, j);
      if (EXACT_CEILING.has(fi + 1)) flat(kind === "foodcourt" ? "ceiling_smooth" : "ceilings", tri, y0 + ceilFor(kind), false);
    }
}

export function buildDiag() {
  floors.forEach((_, fi) => {
    const floor = fi + 1;
    const y0 = fi * FLOOR_H;
    for (const h of FLOORED) {
      if (!h.floors.includes(floor)) continue;
      flat("floor_diag", h.pts, y0, true);
      if (EXACT_CEILING.has(floor)) flat("ceiling_diag", h.pts, y0 + ceilFor("hall"), false);
    }
    halfCells(fi);
    for (const r of runsOn(fi)) {
      if (r.out) {
        strip("walls", r, r.t0, r.t1, y0, 0, FLOOR_H);
        continue;
      }
      const ceil = ceilFor(r.kind);
      if (LINES[r.line].door) {
        // the side exit: the doors (a kit piece) fill the opening to the ceiling; a barrier keeps people in, and the
        // façade over the opening goes on up a floor outside
        strip("barrier", r, r.t0, r.t1, y0, 0, ceil);
        strip("walls", { ...r, n: [-r.n[0], -r.n[1]] }, r.t0, r.t1, y0, SIDE_EXIT.top, FLOOR_H);
        continue;
      }
      let t = r.t0;
      for (const [s0, s1, top] of openings(floor, r)) {
        strip("walls", r, t, Math.max(t, s0), y0, 0, ceil);
        if (top < ceil) strip("walls", r, Math.max(s0, r.t0), Math.min(s1, r.t1), y0, top, ceil);
        t = Math.max(t, s1);
      }
      strip("walls", r, t, r.t1, y0, 0, ceil);
      if (!EXACT_CEILING.has(floor)) band(r.kind === "foodcourt" ? "ceiling_smooth" : "ceilings", r, r.t0, r.t1, 0.75, y0 + ceil, false);
    }
  });
  // the courtyard outside the side exit (seen through its glass), paved: walled in by floor 2's secret hallway, which
  // goes round it on the outside of the building, the blocks and their outer faces (shell.mts, outerFace)
  for (const pts of SIDE_EXIT.courtyard) flat("floor_garage", pts, SIDE_EXIT.fi * FLOOR_H - 0.02, true);
}
