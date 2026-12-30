// Where shop fronts go, shared by the blockout (which leaves the wall open where a unit stands in it) and by
// scripts/build-props.mts (which places the pieces). The rules are in docs/floorplans/props.json:
//   fronts:  runs of wall between open floor and a shop block, lined with bays. An `inset` rule's bays stand inside the
//            block, their face on the wall's line (the food court restaurants): the blockout draws no wall where
//            they stand, and a plain wall on what is left of the run. Its `bay` (m) is the pieces' width, so the
//            blockout can lay out the bays without building them (build-props checks it).
//   islands: a piece standing on a whole solid block, served from every side (the floor 2 dessert kiosks): the blockout
//            leaves every side of the block open up to `top` (m above the floor) and walls the rest up to the ceiling.
import { readFileSync } from "node:fs";
import { PLANS, CELL, NX, NY, WALK, SOLIDC } from "./config.mts";
import { type Floor, at, kindAt } from "./grid.mts";
import { isZone } from "./towers.mts";

/** `deal`: instead of drawing by weight for each bay, the pieces (a name may be listed more than once) are shuffled once
 *  with the seed and dealt out one per bay, across all the rule's floors, so each turns up once; when they run out, the
 *  last one listed fills the rest. */
/** `cycle`: the pieces are shuffled with the seed and dealt one per bay; when they run out they are shuffled again,
 *  and a piece never follows itself, so every piece turns up about as often and two neighbours never match (the
 *  stores). A name listed more than once turns up that much more often.
 *  `depth` (inset rules, m): how far the units reach into the block. A bay is left as plain wall where the block
 *  behind it is shallower than that, where a unit facing the other way could meet it (the block is less than twice
 *  that deep and open floor lies past it), or where it would run into a unit already laid out (a block's corner). */
/** `top` (inset rules, m): how high the units stand; the blockout walls the rest of the opening up to the ceiling (the
 *  stores, 3.5 m, in the food courts' 4.2 m halls). Default: the units reach the ceiling. */
export type Fronts = { pieces: string[]; weights?: number[]; floors: number[]; seed: number; shops?: string[]; kinds?: string[]; minRun?: number; deal?: boolean; cycle?: boolean; inset?: boolean; bay?: number; depth?: number; top?: number; extra?: Extra[] };
/** An inset rule's bays on a face that is not along the grid (the food court's diagonal corner, the diagonal hall): the
 *  face's two ends. As many bays as fit stand along it, centred, in order from its first end; the units face the open
 *  floor, and the rest of the face is plain wall. `piece`: this piece in each of its bays, instead of one dealt (the
 *  closed unit in the west hall's corner). */
export type Extra = { floor: number; face: [[number, number], [number, number]]; piece?: string };
export type Island = { piece: string; floor: number; box: [number, number, number, number]; top: number };

const data = JSON.parse(readFileSync(`${PLANS}/props.json`, "utf8")) as { fronts?: Fronts[]; islands?: Island[] };
export const FRONTS = data.fronts ?? [];
export const ISLANDS = data.islands ?? [];
export const DOORS = (JSON.parse(readFileSync(`${PLANS}/secret_doors.json`, "utf8")) as { doors: { floor: number; x: number; y: number; axis: "x" | "y"; width: number; leaves?: number }[] }).doors;

const STEPS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** A straight run of wall: open cells along `line` (a column when dx is set, else a row), cells start..end (exclusive)
 *  along it, each with a shop cell beside it at (dx, dy). */
export type Run = { dx: number; dy: number; line: number; start: number; end: number };

export function frontRuns(f: Floor, rule: Fronts): Run[] {
  const shops = new Set(rule.shops ?? ["shop"]);
  const kinds = new Set(rule.kinds ?? ["hall", "foodcourt"]);
  const face = (i: number, j: number, dx: number, dy: number) =>
    at(f, i, j) === WALK && kinds.has(kindAt(f, i, j)) && !isZone(kindAt(f, i, j)) && at(f, i + dx, j + dy) === SOLIDC && shops.has(kindAt(f, i + dx, j + dy));
  const runs: Run[] = [];
  for (const [dx, dy] of STEPS) {
    const lines = dx ? NX : NY;
    const len = dx ? NY : NX;
    for (let line = 0; line < lines; line++) {
      let start = -1;
      for (let s = 0; s <= len; s++) {
        const [i, j] = dx ? [line, s] : [s, line];
        const on = s < len && face(i, j, dx, dy);
        if (on && start < 0) start = s;
        if (on || start < 0) continue;
        runs.push({ dx, dy, line, start, end: s });
        start = -1;
      }
    }
  }
  return runs;
}

/** The wall's plane along a run (plan meters: x for a column, y for a row). */
export const runEdge = ({ dx, dy, line }: Run) => ((dx || dy) > 0 ? (line + 1) * CELL : line * CELL);

/** The bays along a run, centred on it, as [from, to] along the run in meters. An inset rule's bays start on a cell
 *  edge (the blockout opens the wall cell by cell). */
export function runBays(run: Run, rule: Fronts, width: number): [number, number][] {
  const length = (run.end - run.start) * CELL;
  if (length < (rule.minRun ?? 0) - 1e-6) return []; // a run shorter than the rule's minRun stays plain wall
  const n = Math.floor(length / width + 1e-6);
  const spare = (length - n * width) / 2;
  const from = run.start * CELL + (rule.inset ? Math.floor(spare / CELL + 1e-6) * CELL : spare);
  return Array.from({ length: n }, (_, k) => [from + k * width, from + (k + 1) * width]);
}

/** A secret door in this stretch of wall, or in the wall just past its ends: no bay there. */
export const bayOverDoor = (floor: number, run: Run, a0: number, a1: number) => {
  const edge = runEdge(run);
  return DOORS.some((d) => d.floor === floor && (run.dx ? Math.abs(d.x - edge) < 2 && d.y > a0 - 1.5 && d.y < a1 + 1.5 : Math.abs(d.y - edge) < 2 && d.x > a0 - 1.5 && d.x < a1 + 1.5));
};

/** One bay of a rule along a run: from a0 to a1 along it (m), and why it was left out (null: a unit stands there). */
export type Bay = { run: Run; a0: number; a1: number; drop: string | null };

/** The plan rectangle a bay's unit fills: from the wall's line `depth` into the block (or out of it, `out` = 1). */
function bayRect(run: Run, a0: number, a1: number, depth: number, out = -1): [number, number, number, number] {
  const edge = runEdge(run);
  const far = edge + out * (run.dx || run.dy) * depth;
  const [lo, hi] = [Math.min(edge, far), Math.max(edge, far)];
  return run.dx ? [lo, a0, hi, a1] : [a0, lo, a1, hi];
}

/** Is the block behind a bay deep enough for its units (see Fronts.depth)? Checked along every cell of the bay. */
function bayFits(f: Floor, rule: Fronts, run: Run, a0: number, a1: number, depth: number): boolean {
  const shops = new Set(rule.shops ?? ["shop"]);
  const need = Math.ceil(depth / CELL - 1e-6);
  for (let c = Math.round(a0 / CELL); c < Math.round(a1 / CELL); c++) {
    let t = 0;
    for (;;) {
      const s = t + 1;
      const [i, j] = run.dx ? [run.line + run.dx * s, c] : [c, run.line + run.dy * s];
      if (at(f, i, j) !== SOLIDC || !shops.has(kindAt(f, i, j))) break;
      t++;
      if (t >= 2 * need) break;
    }
    if (t < need) return false;
    if (t < 2 * need) {
      const s = t + 1;
      const [i, j] = run.dx ? [run.line + run.dx * s, c] : [c, run.line + run.dy * s];
      if (at(f, i, j) === WALK) return false; // a unit on the far side could meet this one
    }
  }
  return true;
}

const LAYOUTS = new WeakMap<Fronts, Map<number, Bay[]>>();
/** Every bay of a rule on one floor, in the order the units are dealt, with why each bay left out was (shared by the
 *  blockout, which opens the wall where a unit stands, and by scripts/build-props.mts, which places them). */
export function frontLayout(floor: number, f: Floor, rule: Fronts, width: number): Bay[] {
  const byFloor = LAYOUTS.get(rule) ?? new Map<number, Bay[]>();
  LAYOUTS.set(rule, byFloor);
  const known = byFloor.get(floor);
  if (known) return known;
  const out: Bay[] = [];
  const taken: [number, number, number, number][] = [];
  for (const run of frontRuns(f, rule))
    for (const [a0, a1] of runBays(run, rule, width)) {
      let drop: string | null = null;
      if (bayOverDoor(floor, run, a0, a1)) drop = "over a secret door";
      else if (rule.inset && rule.depth) {
        const r = bayRect(run, a0, a1, rule.depth);
        if (!bayFits(f, rule, run, a0, a1, rule.depth)) drop = "block too shallow";
        else if (taken.some((t) => r[0] < t[2] - 1e-6 && r[2] > t[0] + 1e-6 && r[1] < t[3] - 1e-6 && r[3] > t[1] + 1e-6)) drop = "into another unit";
        else taken.push(r);
      }
      out.push({ run, a0, a1, drop });
    }
  byFloor.set(floor, out);
  return out;
}

/** An extra bay's face: its start, the unit vector along it, the unit vector out toward the open floor, its middle. */
export function extraFace(f: Floor, e: Extra) {
  const [[ax, ay], [bx, by]] = e.face;
  const len = Math.hypot(bx - ax, by - ay);
  const u: [number, number] = [(bx - ax) / len, (by - ay) / len];
  const mid: [number, number] = [(ax + bx) / 2, (ay + by) / 2];
  const left: [number, number] = [-u[1], u[0]];
  const probe = (s: number) => at(f, Math.floor((mid[0] + s * left[0] * 0.75) / CELL), Math.floor((mid[1] + s * left[1] * 0.75) / CELL)) === WALK;
  const n: [number, number] = probe(1) && !probe(-1) ? left : probe(-1) && !probe(1) ? [-left[0], -left[1]] : (() => { throw new Error(`props.json: extra bay at (${mid}): no open floor on just one side`); })();
  return { a: [ax, ay] as [number, number], u, n, mid, len };
}

/** The open cells' edges an extra bay stands in: those whose middle is on its face's line (the stepped edges of the
 *  grid's diagonal), between its ends. As "i:j:dx:dy" keys of the open cell. */
export function extraEdges(f: Floor, e: Extra): string[] {
  const { a, u, n, len } = extraFace(f, e);
  const out: string[] = [];
  const [x0, x1] = [Math.min(e.face[0][0], e.face[1][0]) - 1, Math.max(e.face[0][0], e.face[1][0]) + 1];
  const [y0, y1] = [Math.min(e.face[0][1], e.face[1][1]) - 1, Math.max(e.face[0][1], e.face[1][1]) + 1];
  for (let j = Math.floor(y0 / CELL); j <= Math.ceil(y1 / CELL); j++)
    for (let i = Math.floor(x0 / CELL); i <= Math.ceil(x1 / CELL); i++) {
      if (at(f, i, j) !== WALK) continue;
      for (const [dx, dy] of STEPS) {
        if (at(f, i + dx, j + dy) !== SOLIDC) continue;
        const [mx, my] = [(i + 0.5 + dx / 2) * CELL - a[0], (j + 0.5 + dy / 2) * CELL - a[1]];
        const along = mx * u[0] + my * u[1];
        const across = mx * n[0] + my * n[1];
        if (along > 0.05 && along < len - 0.05 && Math.abs(across) < 0.6) out.push(`${i}:${j}:${dx}:${dy}`);
      }
    }
  return out;
}

/** The bays along an extra face, each as an extra of its own (one bay long), centred on the face. */
export function extraBays(e: Extra, bay: number): Extra[] {
  const [[ax, ay], [bx, by]] = e.face;
  const len = Math.hypot(bx - ax, by - ay);
  const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
  const n = Math.floor(len / bay + 1e-3);
  const spare = (len - n * bay) / 2;
  const at = (s: number): [number, number] => [+(ax + ux * s).toFixed(3), +(ay + uy * s).toFixed(3)];
  return Array.from({ length: n }, (_, k) => ({ floor: e.floor, face: [at(spare + k * bay), at(spare + (k + 1) * bay)], piece: e.piece }));
}

/** For the blockout, per open cell's edge ("i:j:dx:dy", toward the solid cell): how high it stays open (m above the
 *  floor; Infinity: all the way up), or 0 for a plain wall: an inset rule's blocks are walled wherever no unit stands. */
export function openEdges(floor: number, f: Floor): Map<string, number> {
  const out = new Map<string, number>();
  for (const rule of FRONTS) {
    if (!rule.inset || !rule.floors.includes(floor)) continue;
    if (!rule.bay) throw new Error("props.json: an inset fronts rule needs its bay width");
    const layout = frontLayout(floor, f, rule, rule.bay);
    for (const run of frontRuns(f, rule)) {
      const open = new Set<number>();
      for (const b of layout) if (b.run.dx === run.dx && b.run.dy === run.dy && b.run.line === run.line && b.run.start === run.start && !b.drop) for (let c = Math.round(b.a0 / CELL); c < Math.round(b.a1 / CELL); c++) open.add(c);
      for (let s = run.start; s < run.end; s++) {
        const [i, j] = run.dx ? [run.line, s] : [s, run.line];
        out.set(`${i}:${j}:${run.dx}:${run.dy}`, open.has(s) ? rule.top ?? Infinity : 0);
      }
    }
    for (const e of rule.extra ?? []) {
      if (e.floor !== floor) continue;
      for (const key of extraEdges(f, e)) if (!out.has(key)) out.set(key, 0);
      for (const b of extraBays(e, rule.bay)) for (const key of extraEdges(f, b)) out.set(key, rule.top ?? Infinity);
    }
  }
  for (const isl of ISLANDS) {
    if (isl.floor !== floor) continue;
    const [x0, y0, x1, y1] = isl.box.map((v) => Math.round(v / CELL));
    for (let j = y0 - 1; j <= y1; j++)
      for (let i = x0 - 1; i <= x1; i++) {
        if (at(f, i, j) !== WALK) continue;
        for (const [dx, dy] of STEPS) {
          const [ni, nj] = [i + dx, j + dy];
          if (ni >= x0 && ni < x1 && nj >= y0 && nj < y1 && at(f, ni, nj) === SOLIDC) out.set(`${i}:${j}:${dx}:${dy}`, isl.top);
        }
      }
  }
  return out;
}
