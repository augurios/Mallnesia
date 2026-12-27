import { FLOOR_H } from "./config.mts";
import { type V3, geo, facedQuad, prismGeo, addTo } from "./geo.mts";
import { SHUTTER_RUNS, SHUTTER, offsetLine, shutterBays } from "../../src/engine/shutters-geom.ts";

// The south front's roll-down shutters (src/engine/shutters-geom.ts), the parts that never move: the game draws the
// curtains (src/engine/shutters-view.ts). The line is the real outline; the grid stops 0.3 m short of it (grid.mts) and
// leaves no glass along it (shell.mts), so this fills the floor and the ceiling up to it, straight.
//
//   the bulkhead   a plaster box along the ceiling, BULK deep, from the ceiling down to the curtains' head: the coil
//                  boxes are inside it. Its underside stops SLOT short of the line, a dark slot the curtain comes down
//                  through (a brush seal at its edge, the hood's dark steel behind it); an aluminium angle on its lower
//                  edge; a framed access hatch with a key lock over each bay (the motor's).
//   posts, guides  a dark steel post between bays and at each corner (turned to the corner's bisector), galvanised
//                  guide channels either side of it that the curtains run in, and a guide on the wall at each end.
//   sill           a brushed threshold along the line, the curtains' bottom bars rest on it.
//   barrier        the collision plane on the line, floor to ceiling.
//   fills          the floor from 1 m inside the line out to the street side (seen through the holes), the ceiling from
//                  the bulkhead back to 1 m inside the line, and outside a canopy (the balcony's underside) over floors
//                  1 and 2. The fills lie in the same planes as the grid's own floors and ceilings: their surfaces are
//                  shaded by world position, so where they overlap nothing shows.

type P = [number, number];
const T = (p: P, h: number): V3 => [p[0], h, -p[1]];
const UP: V3 = [0, 1, 0];
const DOWN: V3 = [0, -1, 0];

/** Horizontal strips between two polylines at height h, facing n. */
function band(mat: string, A: P[], B: P[], h: number, n: V3) {
  const g = geo(mat);
  for (let k = 0; k + 1 < A.length; k++) facedQuad(g, T(A[k], h), T(A[k + 1], h), T(B[k + 1], h), T(B[k], h), n);
}

/** Vertical strips along a polyline from h0 to h1, facing the run's inside (or its outside with `out`). */
function wall(mat: string, L: P[], h0: number, h1: number, out = false) {
  const g = geo(mat);
  for (let k = 0; k + 1 < L.length; k++) {
    const [a, b] = [L[k], L[k + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nin: P = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const s = out ? -1 : 1;
    facedQuad(g, T(a, h0), T(b, h0), T(b, h1), T(a, h1), [s * nin[0], 0, -s * nin[1]]);
  }
}

/** A box in a frame at plan point c: `t` along d, `s` along d's left normal, `h` up. */
function frameBox(mat: string, c: P, d: P, t0: number, t1: number, s0: number, s1: number, h0: number, h1: number) {
  const n: P = [-d[1], d[0]];
  const at = (t: number, s: number): P => [c[0] + d[0] * t + n[0] * s, c[1] + d[1] * t + n[1] * s];
  const ring = [at(t0, s0), at(t1, s0), at(t1, s1), at(t0, s1)];
  addTo(geo(mat), prismGeo([...ring.map((p) => T(p, h0)), ...ring.map((p) => T(p, h1))]));
}

/** The two flanges of a guide channel, along d from t0 to t1 (the curtain runs between them, on the line). */
function guide(c: P, d: P, t0: number, t1: number, y0: number, h1: number) {
  for (const s of [1, -1]) frameBox("alu", c, d, t0, t1, s * 0.02, s * 0.026, y0, h1);
  frameBox("alu", c, d, t0, t0 + 0.006, -0.026, 0.026, y0, h1); // its web, against the post
}

const unit = (v: P): P => {
  const l = Math.hypot(v[0], v[1]);
  return [v[0] / l, v[1] / l];
};

export function buildShutters() {
  for (const run of SHUTTER_RUNS) {
    const y0 = run.fi * FLOOR_H;
    const head = y0 + run.head;
    const ceil = y0 + run.ceil;
    const top = head + SHUTTER.over + 0.03; // the hood's inside top, over the curtain's top edge
    const line = run.pts;
    const bulk = offsetLine(run, SHUTTER.bulk);
    const slot = offsetLine(run, SHUTTER.slot);
    const hood = offsetLine(run, -0.06);

    // the bulkhead: its face, its underside, the slot's dark inside (the hood's back plate, its top, the slot's side)
    wall("walls", bulk, head, ceil + 0.02);
    band("walls", slot, bulk, head, DOWN);
    wall("steel", hood, head - 0.02, ceil);
    band("steel", hood, slot, top, DOWN);
    wall("steel", slot, head, top, true);
    // the aluminium angle on its lower edge, and the brush seal along the slot (a black strip hanging a little below it)
    const lip = offsetLine(run, SHUTTER.bulk + 0.003);
    wall("alu", lip, head - 0.002, head + 0.03);
    band("alu", offsetLine(run, SHUTTER.bulk - 0.03), lip, head - 0.002, DOWN);
    wall("steel", offsetLine(run, SHUTTER.slot - 0.004), head - 0.022, head, true);
    band("steel", offsetLine(run, SHUTTER.slot - 0.012), slot, head - 0.022, DOWN);

    // the barrier, the sill
    wall("barrier", line, y0, ceil);
    band("brushed", offsetLine(run, -0.05), offsetLine(run, 0.06), y0 + 0.006, UP);
    wall("brushed", offsetLine(run, 0.06), y0, y0 + 0.006);

    // the fills: floor (inside and out), ceiling (inside), and the canopy over the street side on floors 1 and 2
    const fcourt = run.fi > 0;
    band("floors", offsetLine(run, -2.4), offsetLine(run, 1.0), y0, UP);
    band(fcourt ? "ceiling_smooth" : "ceilings", offsetLine(run, SHUTTER.bulk - 0.02), offsetLine(run, 1.0), ceil, DOWN);
    if (run.fi < 2) {
      const canopy = y0 + 4.6;
      band("ceilings", offsetLine(run, -2.4), hood, canopy, DOWN);
      wall("walls", offsetLine(run, -2.4), canopy, y0 + FLOOR_H + 0.25, true);
    }

    // the posts at the corners, turned to the bisector, with a guide on each side
    for (let k = 1; k + 1 < line.length; k++) {
      const dIn = unit([line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]]);
      const dOut = unit([line[k + 1][0] - line[k][0], line[k + 1][1] - line[k][1]]);
      const e = unit([dIn[0] + dOut[0], dIn[1] + dOut[1]]);
      frameBox("steel", line[k], e, -0.07, 0.07, -0.07, 0.07, y0, head);
      guide(line[k], dOut, 0.06, 0.11, y0, head);
      guide(line[k], [-dIn[0], -dIn[1]], 0.06, 0.11, y0, head);
    }
    // a guide on the wall at each end, on a steel backing post
    for (const [p, q] of [[line[0], line[1]], [line[line.length - 1], line[line.length - 2]]] as [P, P][]) {
      const d = unit([q[0] - p[0], q[1] - p[1]]);
      const side = p === line[0] ? 1 : -1; // the inside is on the left of the run's own direction
      const [s0, s1] = side > 0 ? [-0.05, 0.07] : [-0.07, 0.05];
      frameBox("steel", p, d, 0, 0.06, s0, s1, y0, head);
      guide(p, d, 0.06, 0.1, y0, head);
    }
  }

  // between bays on a side: a post with a guide either side; over each bay, the motor's access hatch in the bulkhead
  const bays = shutterBays();
  for (let k = 0; k < bays.length; k++) {
    const b = bays[k];
    const y0 = b.fi * FLOOR_H;
    const head = y0 + b.head;
    const ceil = y0 + b.ceil;
    const d = unit([b.b[0] - b.a[0], b.b[1] - b.a[1]]);
    const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
    const next = bays[k + 1];
    if (next && next.fi === b.fi && next.a[0] === b.b[0] && next.a[1] === b.b[1]) {
      const dn = unit([next.b[0] - next.a[0], next.b[1] - next.a[1]]);
      if (Math.abs(dn[0] - d[0]) < 1e-6 && Math.abs(dn[1] - d[1]) < 1e-6) {
        frameBox("steel", b.b, d, -0.05, 0.05, -0.05, 0.07, y0, head);
        guide(b.b, d, 0.05, 0.1, y0, head);
        guide(b.b, [-d[0], -d[1]], 0.05, 0.1, y0, head);
      }
    }
    // the hatch: a plaster panel standing 6 mm proud of the bulkhead's face in a dark shadow gap, a key lock on its right
    const tc = Math.min(0.75, L / 2);
    const h0 = head + 0.1;
    const h1 = ceil - 0.1;
    if (h1 - h0 < 0.2) continue;
    const s = SHUTTER.bulk;
    frameBox("steel", b.a, d, tc - 0.27, tc + 0.27, s - 0.002, s + 0.002, h0 - 0.008, h1 + 0.008);
    frameBox("walls", b.a, d, tc - 0.26, tc + 0.26, s - 0.002, s + 0.006, h0, h1);
    frameBox("brushed", b.a, d, tc + 0.17, tc + 0.2, s + 0.006, s + 0.012, (h0 + h1) / 2 - 0.015, (h0 + h1) / 2 + 0.015);
    frameBox("steel", b.a, d, tc + 0.182, tc + 0.188, s + 0.012, s + 0.013, (h0 + h1) / 2 - 0.008, (h0 + h1) / 2 + 0.008);
  }
}
