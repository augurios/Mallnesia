import { CELL } from "./config.mts";
import { type V3, geo } from "./geo.mts";
import { glassRail } from "./rail.mts";
import { roofAt } from "./roof.mts";

export type Dir = "N" | "S" | "E" | "W";
export interface Edge {
  dir: Dir; // side of the cell the wall sits on; the wall faces into the cell
  i: number;
  j: number;
  mat: "walls" | "wall_orange" | "bath_tile" | "glass" | "rails" | "elev" | "barrier" | "slab" | "falsewall"; // wall_orange: the cinema's orange walls; bath_tile: the bathrooms' tiled walls; barrier: collision only, not drawn; slab: the edge of a floor structure; falsewall: drawn like a wall, no collision (src/engine/false-wall.ts)
  y0: number;
  h: number;
  /** rails only: a stainless handrail on the walking side (the atrium edges), the same balustrade as the stairs and the garden pit */
  hand?: boolean;
  /** The wall goes up to the roof (scripts/blockout/roof.mts) from y0: its top follows the roof's slopes, and h is unused. */
  roof?: boolean;
}

export function wallRuns(edges: Edge[]) {
  const groups = new Map<string, Edge[]>();
  for (const e of edges) {
    const line = e.dir === "N" || e.dir === "S" ? e.j : e.i;
    const key = `${e.dir}|${line}|${e.mat}|${e.y0}|${e.roof ? "roof" : e.h}|${e.hand ? 1 : 0}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(e);
  }
  for (const list of groups.values()) {
    const horizontal = list[0].dir === "N" || list[0].dir === "S";
    list.sort((a, b) => (horizontal ? a.i - b.i : a.j - b.j));
    let start = 0;
    for (let k = 1; k <= list.length; k++) {
      const prev = list[k - 1];
      const cur = list[k];
      const contiguous = cur && (horizontal ? cur.i === prev.i + 1 : cur.j === prev.j + 1);
      if (contiguous) continue;
      emitWall(list[start], prev, horizontal);
      start = k;
    }
  }
}

export function emitWall(first: Edge, last: Edge, horizontal: boolean) {
  const { dir, mat, y0, h } = first;
  let pA: [number, number]; // plan coords of the two bottom endpoints
  let pB: [number, number];
  let n: V3;
  if (horizontal) {
    const planY = (dir === "N" ? first.j + 1 : first.j) * CELL;
    pA = [first.i * CELL, planY];
    pB = [(last.i + 1) * CELL, planY];
    n = dir === "N" ? [0, 0, 1] : [0, 0, -1]; // N-edge wall faces south (plan -y = three +z)
  } else {
    const planX = (dir === "E" ? first.i + 1 : first.i) * CELL;
    pA = [planX, first.j * CELL];
    pB = [planX, (last.j + 1) * CELL];
    n = dir === "E" ? [-1, 0, 0] : [1, 0, 0];
  }
  // Order endpoints so (B - A) = up x n, which gives counter-clockwise winding seen from n.
  const t: V3 = [n[2], 0, -n[0]]; // up(0,1,0) x n
  const a: V3 = [pA[0], y0, -pA[1]];
  const b: V3 = [pB[0], y0, -pB[1]];
  const dot = (b[0] - a[0]) * t[0] + (b[2] - a[2]) * t[2];
  const [s, e] = dot >= 0 ? [a, b] : [b, a];
  if (first.hand) {
    glassRail(s, e, [n[0], n[2]]); // the walking side is the cell the wall faces
    return;
  }
  if (first.roof) {
    // up to the roof, cell by cell: its top follows the slopes (a little past them, so no seam shows under the roof)
    const steps = Math.round(Math.hypot(e[0] - s[0], e[2] - s[2]) / CELL);
    for (let k = 0; k < steps; k++) {
      const p = (t: number): V3 => [s[0] + (e[0] - s[0]) * t, y0, s[2] + (e[2] - s[2]) * t];
      const a = p(k / steps);
      const b = p((k + 1) / steps);
      const ta = roofAt(a[0], -a[2]) + 0.03;
      const tb = roofAt(b[0], -b[2]) + 0.03;
      if (ta <= y0 && tb <= y0) continue;
      geo(mat).quad(a, b, [b[0], Math.max(tb, y0), b[2]], [a[0], Math.max(ta, y0), a[2]], n);
    }
    return;
  }
  const top = y0 + h;
  geo(mat).quad(s, e, [e[0], top, e[2]], [s[0], top, s[2]], n);
}
