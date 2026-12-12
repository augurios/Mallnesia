// The escalators between Atrium A and Atrium B (decided by Augusto, 2026-12-12): two up/down pairs in the plan's
// a_escalators strip (x 51 to 78, y 105 to 111). Each pair is a cross: its up and down escalators start at opposite
// ends, so seen from the side they make an X. The 2->3 pair stands right above the 1->2 pair, the same way round, so
// each escalator runs parallel to the one 5 m below or above it: every up one climbs west to east, every down one
// rises from east to west. Going up, a rider steps off at the floor 2 east landing and walks back west to the next
// one (going down, the same from the floor 2 east landing back to the west). Landings 3 m deep at both ends of floors
// 2 and 3; the trusses fill the rest (x 54 to 75), so the climb is a gentle one (about 18 degrees). One definition for
// everything that has to agree on them: the blockout paints their cells and builds the static parts
// (scripts/blockout/escalators.mts), the nav data links the floors through them (scripts/build-nav.mts), and the game
// moves their steps and carries the player (src/engine/escalators.ts). No three.js here.
//
// Each escalator is described in its own frame: u runs along it from the foot end of its truss (0) to the top end
// (ESC.length), h is the height above its lower floor, v runs across it from its centre line.

const BASE = {
  rise: 5, // one floor
  /** Truss length, newel end to newel end: x 54 to 75. */
  length: 21,
  /** From each end of the truss to the comb, where the steps come out of (and go into) the floor: the floor plate. */
  plate: 1.6,
  rLow: 1.0, // radius of the curve where the steps start to climb
  rTop: 1.5, // and of the one where they level out at the top
  stepW: 1.0, // tread width (a 1000 mm escalator)
  /** Step spacing along the path the step noses follow. */
  pitch: 0.4,
  /** Tread depth, front edge (the nose, toward the top) back to the riser. */
  tread: 0.38,
  /** Flat steps between each comb and the curve up (three, the usual). */
  flatSteps: 3,
  /** The steps' treads on the flats stand this far above the floor slab (so they never share its plane)... */
  lift: 0.05,
  /** ...and the floor plates a little higher, so a step sliding under the comb never shares the plate's plane. */
  plateH: 0.062,
  speed: 0.5, // m/s along the path, when running
  /** Seconds to get up to speed or to stop (soft start). */
  ease: 1.5,
  /** One escalator, deck edge to deck edge (each has its own truss), and the gap between the two of a pair. */
  unitW: 1.6,
  interdeck: 0.2,
  /** Balustrade cross-section, from the centre line (v) and above the step line (h). */
  skirtV: 0.51, // the stainless skirt panels, just outside the steps
  skirtH: 0.12,
  glassV: 0.575, // the glass balustrade
  glassH0: 0.15,
  glassH1: 0.96,
  railH: 1.0, // top of the handrail above the step line
  /** The handrail turns round the newel at each end: a half circle of this radius, centred this far in from the end. */
  newelR: 0.45,
  newelU: 0.75,
  /** Depth of the truss under the step line. */
  trussD: 1.1,
};

/**
 * The incline's angle: the one that fills the truss with the flats and curves given (the truss length is set by the
 * landings, the angle follows from it).
 */
function solveAngle(): number {
  const r = BASE.rLow + BASE.rTop;
  const run = BASE.length - 2 * BASE.plate - 2 * BASE.flatSteps * BASE.pitch;
  const total = (a: number) => r * Math.sin(a) + (BASE.rise - r * (1 - Math.cos(a))) / Math.tan(a);
  let lo = 0.1;
  let hi = 1.0;
  for (let k = 0; k < 60; k++) {
    const m = (lo + hi) / 2;
    if (total(m) > run) lo = m;
    else hi = m;
  }
  return lo;
}
const ANGLE = solveAngle();

export const ESC = {
  ...BASE,
  /** Incline angle (about 18 degrees: gentler than the usual 30, the trusses are long). */
  angle: ANGLE,
  /** How far the riser hangs below its tread: one step's rise on the incline, and a little more. */
  riser: BASE.pitch * Math.sin(ANGLE) + 0.015,
};

/** The plan strip they stand in, and their x range (the trusses). */
export const ESC_STRIP = { x0: 51, x1: 78, y0: 105, y1: 111 };
export const ESC_X = [54, 75] as const;

/** A pair's lane: the cells its two trusses take (painted as the zone "esczone" on the floors it touches). The two
 *  pairs share one lane, one above the other. */
export interface EscLane {
  /** 0-based lower floor: the pair runs from it to the floor above. */
  lower: number;
  y0: number;
  y1: number;
}
export const ESC_LANES: EscLane[] = [
  { lower: 0, y0: 106, y1: 110 }, // 1->2, a metre clear of the atrium and of the cross-corridor
  { lower: 1, y0: 106, y1: 110 }, // 2->3, right above it
];

export interface Escalator {
  id: string;
  /** 0-based lower floor. */
  lower: number;
  /** Plan y of the centre line. */
  y: number;
  /** Plan x of the truss's foot end (u = 0). */
  footX: number;
  /** +1: it climbs toward +x (east); -1: toward -x (west). */
  dir: 1 | -1;
  /** Which way its steps go when it runs: +1 up, -1 down. */
  run: 1 | -1;
}

const MID = (ESC_LANES[0].y0 + ESC_LANES[0].y1) / 2;
const OFF = (ESC.unitW + ESC.interdeck) / 2; // each escalator's centre line from the lane's
/** In each pair the up one is on the north (cross-corridor) side, the down one on the atrium side. */
export const ESCALATORS: Escalator[] = [
  { id: "esc_12_up", lower: 0, y: MID + OFF, footX: ESC_X[0], dir: 1, run: 1 },
  { id: "esc_12_down", lower: 0, y: MID - OFF, footX: ESC_X[1], dir: -1, run: -1 },
  { id: "esc_23_up", lower: 1, y: MID + OFF, footX: ESC_X[0], dir: 1, run: 1 },
  { id: "esc_23_down", lower: 1, y: MID - OFF, footX: ESC_X[1], dir: -1, run: -1 },
];

/** v of the escalator's side that faces the other one of its pair (+1 or -1). */
export function innerSide(e: Escalator): 1 | -1 {
  return (Math.sign(MID - e.y) * e.dir) as 1 | -1;
}

// ---- the path the step noses follow: flat, a curve up, the incline, a curve over, flat -------------------------------
const A = ESC.angle;
const ARC_LOW_U = ESC.rLow * Math.sin(A);
const ARC_LOW_H = ESC.rLow * (1 - Math.cos(A));
const ARC_TOP_U = ESC.rTop * Math.sin(A);
const ARC_TOP_H = ESC.rTop * (1 - Math.cos(A));
const INCLINE_H = ESC.rise - ARC_LOW_H - ARC_TOP_H;
const INCLINE_U = INCLINE_H / Math.tan(A);
/** Flat run of steps between each comb and its curve. */
const FLAT = (ESC.length - 2 * ESC.plate - ARC_LOW_U - ARC_TOP_U - INCLINE_U) / 2;
/** u at the breakpoints: bottom comb, curve start, incline start, incline end, curve end, top comb. */
export const ESC_U = (() => {
  const u0 = ESC.plate;
  const u1 = u0 + FLAT;
  const u2 = u1 + ARC_LOW_U;
  const u3 = u2 + INCLINE_U;
  const u4 = u3 + ARC_TOP_U;
  return [u0, u1, u2, u3, u4, u4 + FLAT] as const;
})();
const SEG = [FLAT, ESC.rLow * A, INCLINE_H / Math.sin(A), ESC.rTop * A, FLAT];
/** Length of the path from comb to comb. */
export const ESC_PATH_LEN = SEG.reduce((a, b) => a + b, 0);

/** The step nose at distance s along the path from the bottom comb: [u, h]. Past either comb it runs on flat (under the plates). */
export function pathAt(s: number): [number, number] {
  const [, u1, u2, , u4] = ESC_U;
  if (s < SEG[0]) return [ESC_U[0] + s, 0];
  s -= SEG[0];
  if (s < SEG[1]) {
    const t = s / ESC.rLow;
    return [u1 + ESC.rLow * Math.sin(t), ESC.rLow * (1 - Math.cos(t))];
  }
  s -= SEG[1];
  if (s < SEG[2]) return [u2 + s * Math.cos(A), ARC_LOW_H + s * Math.sin(A)];
  s -= SEG[2];
  if (s < SEG[3]) {
    const p = A - s / ESC.rTop;
    return [u4 - ESC.rTop * Math.sin(p), ESC.rise - ESC.rTop * (1 - Math.cos(p))];
  }
  s -= SEG[3];
  return [u4 + s, ESC.rise];
}

/** Height of the step line (the noses) above u, from 0 at the foot to ESC.rise at the top. */
export function lineAt(u: number): number {
  const [, u1, u2, u3, u4] = ESC_U;
  if (u <= u1) return 0;
  if (u <= u2) return ESC.rLow * (1 - Math.cos(Math.asin(Math.min(1, (u - u1) / ESC.rLow))));
  if (u <= u3) return ARC_LOW_H + (u - u2) * Math.tan(A);
  if (u <= u4) return ESC.rise - ESC.rTop * (1 - Math.cos(Math.asin(Math.min(1, (u4 - u) / ESC.rTop))));
  return ESC.rise;
}

/** What a foot stands on at u: the treads, smoothed (the tread over u has its nose between u and u + tread). */
export function walkAt(u: number): number {
  return lineAt(Math.min(ESC.length, u + ESC.tread / 2)) + ESC.lift;
}

/** Plan point of (u, v) on an escalator; v is to the left of the way up. */
export function escPlan(e: Escalator, u: number, v: number): [number, number] {
  return [e.footX + e.dir * u, e.y + e.dir * v];
}

/** u and v of a plan point on an escalator. */
export function escLocal(e: Escalator, x: number, y: number): [number, number] {
  return [(x - e.footX) * e.dir, (y - e.y) * e.dir];
}

/** The escalator whose steps or plates a player at plan (x, y), feet at height `feet`, stands on, with its u; or null. */
export function escalatorAt(x: number, y: number, feet: number): { e: Escalator; u: number } | null {
  for (const e of ESCALATORS) {
    const [u, v] = escLocal(e, x, y);
    if (u < 0 || u > ESC.length || Math.abs(v) > ESC.skirtV) continue;
    if (Math.abs(feet - (e.lower * ESC.rise + walkAt(u))) > 0.35) continue;
    return { e, u };
  }
  return null;
}
