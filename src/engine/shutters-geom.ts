// The south front's steel roll-down shutters (asked by Augusto, 2026-12-26): at night the mall closes its street side
// with perforated shutters, the floor 1 entrance (and its two main doors) and the food court's edge onto the balcony on
// floors 2 and 3, so only a little of the street's light and the night beyond shows through their small holes. Shared
// by the blockout (scripts/blockout/: the grid stops at the shutter line, the glass there is left out, and the static
// parts are built: the bulkhead the curtains roll up into, the posts and guides, the sill, the collision plane, the
// floor and ceiling filled up to the line) and the game (shutters-view.ts: the curtains, the light through them, and
// the main doors' two bays, which roll up while the player holds them in sight: exits.ts). No DOM and no Three.js.
//
// Plan meters (x east, y north). The line is the real outline (the plan's polygons), not the 0.5 m grid, so the
// diagonal is straight: the grid's stair-stepped edge is pushed back behind it (`shutterDepth`) and hidden.

import { MAIN_DOORS } from "./exits.ts";

type P = [number, number];

/** One straight run of shutters on a floor (0-based), corner to corner along the outline, the building's inside on
 *  its left (the polygons wind counter-clockwise). Its ends stand against a wall (the west block, the bank, the
 *  south-east corner's restaurant). */
export interface ShutterRun {
  fi: number;
  pts: P[];
  /** The room's ceiling over it (m above the floor) and the curtains' head (the bulkhead's underside). */
  ceil: number;
  head: number;
  /** The direction of the wall each end stands against (its line through the end point). */
  ends: [P, P];
}

// Floor 1: the entrance lobby's glass front, (57, 1) to the bank's corner (84, 18), with the main doors on the diagonal.
// Floors 2 and 3: the food court's edge onto the balcony (the same line), to the south-east corner's restaurant at Q.
const SOUTH: P[] = [[57, 1], [66, 0.5], [72, 4]];
const DIAG: [P, P] = [[72, 4], [82, 16]];
/** The main doors' bays (m along the diagonal, centred on each door): SHUTTER.door. */
const DOOR_BAY = 3.0;
const sub = (p: P, q: P): P => [p[0] - q[0], p[1] - q[1]];
const len = (v: P) => Math.hypot(v[0], v[1]);
const lerp = (p: P, q: P, t: number): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

/**
 * The kiosk between the two main doors (photo entrance_kiosk-and-folding-glass-wall; the multitienda, props.json): a
 * square set corner-on to the diagonal front, its two side corners on the line where the doors' bays end (the folded
 * glass of each door stacks against it), half of it in the lobby and half out past the line. The shutters run round
 * its two street-side faces (the apex `out`), so the doors' bays keep their place. `rot` is its pieces.mts facing
 * (local +x, degrees, 0 east, 90 north): one of the two faces toward the lobby.
 */
export const ENTRANCE_KIOSK = (() => {
  const [a, b] = DIAG;
  const L = len(sub(b, a));
  const d: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const along = (m: { x: number; y: number }) => (m.x - a[0]) * d[0] + (m.y - a[1]) * d[1];
  const [t0, t1] = [along(MAIN_DOORS[0]) + DOOR_BAY / 2, along(MAIN_DOORS[1]) - DOOR_BAY / 2];
  const sw = lerp(a, b, t0 / L);
  const ne = lerp(a, b, t1 / L);
  const half = (t1 - t0) / 2;
  const c = lerp(a, b, (t0 + t1) / 2 / L);
  const out: P = [c[0] + d[1] * half, c[1] - d[0] * half]; // the right of a -> b: the street
  const deg = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
  return { sw, out, ne, x: c[0], y: c[1], rot: deg + 45, leg: half * Math.SQRT2 };
})();

export const SHUTTER_RUNS: ShutterRun[] = [
  { fi: 0, pts: [...SOUTH, ENTRANCE_KIOSK.sw, ENTRANCE_KIOSK.out, ENTRANCE_KIOSK.ne, DIAG[1], [84, 18]], ceil: 3.5, head: 2.9, ends: [[0, 1], [0, 1]] },
  // (the corner's restaurant face runs from Q at the diagonal's angle: docs/floorplans/build_floorplans.py, SE_CORNER)
  ...[1, 2].map((fi): ShutterRun => ({ fi, pts: [...SOUTH, [78.71, 12.05], [81.12, 10.04]], ceil: 4.2, head: 3.3, ends: [[0, 1], [0.64, 0.7682]] })),
];

export const SHUTTER = {
  /** The bulkhead's depth into the room from the line: the box the curtain rolls up into. */
  bulk: 0.25,
  /** The slot the curtain comes down through, between the line and the bulkhead's soffit. */
  slot: 0.04,
  /** How far the curtain goes on up past the head, inside the bulkhead (out of sight). */
  over: 0.2,
  /** Widest bay between two posts. */
  maxBay: 4.8,
  /** The main doors' bays (m along the diagonal, centred on each door). */
  door: DOOR_BAY,
  /** A slat's height (the corrugation's period; two staggered rows of holes in each). */
  slat: 0.1,
};

/** One bay: a curtain between two posts, from a to b along the line (the inside is on the left of a -> b). */
export interface ShutterBay {
  fi: number;
  a: P;
  b: P;
  head: number;
  ceil: number;
  /** The main door it closes (index in MAIN_DOORS), if it is one of the two that roll up. */
  door?: number;
}


/** The bays of every run: each side of a run split evenly into bays of at most `maxBay`, except where a main door
 *  stands on it, which gets a bay of its own centred on the door. */
export function shutterBays(): ShutterBay[] {
  const bays: ShutterBay[] = [];
  for (const run of SHUTTER_RUNS)
    for (let k = 0; k + 1 < run.pts.length; k++) {
      const [a, b] = [run.pts[k], run.pts[k + 1]];
      const L = len(sub(b, a));
      const d: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      // the doors on this side (only on floor 1): along-positions of their centres, if they lie on it
      const doors = run.fi === 0
        ? MAIN_DOORS.map((m, i) => ({ i, t: (m.x - a[0]) * d[0] + (m.y - a[1]) * d[1], off: Math.abs((m.x - a[0]) * d[1] - (m.y - a[1]) * d[0]) }))
            .filter((m) => m.off < 0.05 && m.t > SHUTTER.door / 2 - 1e-6 && m.t < L - SHUTTER.door / 2 + 1e-6) // (a door's bay ends at the entrance kiosk's corner)
            .sort((p, q) => p.t - q.t)
        : [];
      // the stretches between doors, split evenly
      const cuts: { t0: number; t1: number; door?: number }[] = [];
      let t = 0;
      for (const m of doors) {
        cuts.push({ t0: t, t1: m.t - SHUTTER.door / 2 });
        cuts.push({ t0: m.t - SHUTTER.door / 2, t1: m.t + SHUTTER.door / 2, door: m.i });
        t = m.t + SHUTTER.door / 2;
      }
      cuts.push({ t0: t, t1: L });
      for (const c of cuts) {
        if (c.t1 - c.t0 < 0.05) continue;
        const n = c.door !== undefined ? 1 : Math.ceil((c.t1 - c.t0) / SHUTTER.maxBay - 1e-6);
        for (let s = 0; s < n; s++) {
          const t0 = c.t0 + ((c.t1 - c.t0) * s) / n;
          const t1 = c.t0 + ((c.t1 - c.t0) * (s + 1)) / n;
          bays.push({ fi: run.fi, a: lerp(a, b, t0 / L), b: lerp(a, b, t1 / L), head: run.head, ceil: run.ceil, ...(c.door !== undefined ? { door: c.door } : {}) });
        }
      }
    }
  return bays;
}

/** The run's line moved `s` m inside (negative: outside), as a polyline: each side's offset line, met at the corners
 *  (mitred), and cut at the ends by the walls the run stands against. */
export function offsetLine(run: ShutterRun, s: number): P[] {
  const n = run.pts.length;
  const dir = (k: number): P => {
    const v = sub(run.pts[k + 1], run.pts[k]);
    const l = len(v);
    return [v[0] / l, v[1] / l];
  };
  const shifted = (k: number): P => {
    const d = dir(k);
    return [run.pts[k][0] - d[1] * s, run.pts[k][1] + d[0] * s];
  };
  // where the line through p along u meets the line through q along v
  const meet = (p: P, u: P, q: P, v: P): P => {
    const den = u[0] * v[1] - u[1] * v[0];
    const t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / den;
    return [p[0] + u[0] * t, p[1] + u[1] * t];
  };
  const out: P[] = [meet(shifted(0), dir(0), run.pts[0], run.ends[0])];
  for (let k = 1; k < n - 1; k++) out.push(meet(shifted(k - 1), dir(k - 1), shifted(k), dir(k)));
  out.push(meet(shifted(n - 2), dir(n - 2), run.pts[n - 1], run.ends[1]));
  return out;
}

/**
 * How far (x, y) is inside the shutter line on floor `fi` (m; negative: outside it, toward the street), or null when
 * it is not beside a run. Each side counts along its own length, a little past a corner shared with the next side
 * (`corner`), not past a run's ends (the walls they stand against).
 */
export function shutterDepth(fi: number, x: number, y: number, corner = 0.6): number | null {
  let best: number | null = null;
  for (const run of SHUTTER_RUNS) {
    if (run.fi !== fi) continue;
    for (let k = 0; k + 1 < run.pts.length; k++) {
      const [a, b] = [run.pts[k], run.pts[k + 1]];
      const L = len(sub(b, a));
      const d: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      const t = (x - a[0]) * d[0] + (y - a[1]) * d[1];
      const lo = k > 0 ? -corner : 0;
      const hi = k + 2 < run.pts.length ? L + corner : L;
      if (t < lo || t > hi) continue;
      const s = (y - a[1]) * d[0] - (x - a[0]) * d[1]; // the inside is on the left: (-dy, dx)
      if (best === null || Math.abs(s) < Math.abs(best)) best = s;
    }
  }
  return best;
}
