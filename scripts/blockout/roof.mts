import { FLOOR_H } from "./config.mts";
import { type V3, Geo, geo, addTo, latheGeo, tubeGeo, facedQuad, boxGeo } from "./geo.mts";

// The roof over the atriums and the floor 3 halls around them (reference photos atrium_roof-truss-ceiling,
// atrium_upper-floors-from-center-1/2, atrium_third-floor-edge, stairs_southern-tower-and-elevators-from-ground).
//
// - Over each atrium void, a glazed pyramid: grey translucent panels on glazing bars and purlins, carried by eight
//   rafters (four hips, four down the middle of the faces) that meet in a round hub at the top, a drum with a
//   spider of curved bars inside it and scalloped plates between the rafters' feet.
// - Around it, over the floor 3 halls, a white sloped soffit: it rises from just over the storefronts (ROOF.low) to
//   the glazing's foot at the atrium edge (ROOF.eave), with a row of slot lights down it. Its corners are mitred.
// - The rafters bend at the glazing's foot and carry on, steeper, under the soffit down to the hall walls, with a
//   spotlight can at each end; a plate truss runs under the foot of the glazing along the atrium edges (not on the
//   towers' side, where the sealed towers carry it).
//
// One height function, roofAt, describes the whole underside: the shell's walls that go up to the roof follow it
// (scripts/blockout/walls.mts), so nothing shows between a wall and the roof.
//
// Plan coordinates are meters, x east, y north; three.js: x = plan x, z = -plan y, y up.

const F3 = 2 * FLOOR_H; // the floor 3 floor
/** The roofed area (the floor 3 halls open to the roof, shell.mts OPEN_X / OPEN_Y) and the roof's heights. */
export const ROOF = {
  x0: 45,
  x1: 84,
  y0: 45,
  y1: 159,
  low: F3 + 5, // the soffit's low edge, against the hall walls, about a metre over the storefronts' sign bands
  eave: F3 + 8.5, // the glazing's foot, along the atrium edges
  rise: 8, // the pyramid's apex over the eave
  band: 6, // the soffit's width: the halls'
};
type Side = "N" | "S" | "E" | "W";
type Rect = { x0: number; x1: number; y0: number; y1: number };
/** The glazed pyramids, one per atrium void (the plan's atrium boxes, the towers' ends included). `truss`: the edges with an eave truss. */
export const GLAZED: (Rect & { id: string; truss: Side[] })[] = [
  { id: "atrium_a", x0: 51, x1: 78, y0: 51, y1: 105, truss: ["W", "E", "N"] },
  { id: "atrium_b", x0: 51, x1: 78, y0: 123, y1: 159, truss: ["W", "E", "S"] },
];
const SLOPE = (ROOF.eave - ROOF.low) / ROOF.band; // the soffit's fall (about 30 degrees)

const mid = (g: Rect) => ({ cx: (g.x0 + g.x1) / 2, cy: (g.y0 + g.y1) / 2, hx: (g.x1 - g.x0) / 2, hy: (g.y1 - g.y0) / 2 });
const inside = (g: Rect, x: number, y: number) => x >= g.x0 && x <= g.x1 && y >= g.y0 && y <= g.y1;
/** How far (x, y) is outside g, measured square (so the soffit's corners are mitred). */
const away = (g: Rect, x: number, y: number) => Math.max(g.x0 - x, x - g.x1, g.y0 - y, y - g.y1, 0);
/** The glazing's height over (x, y), inside g: one apex over the middle, so the long sides of a long atrium are flatter. */
function pyramid(g: Rect, x: number, y: number) {
  const { cx, cy, hx, hy } = mid(g);
  return ROOF.eave + ROOF.rise * (1 - Math.max(Math.abs(x - cx) / hx, Math.abs(y - cy) / hy));
}

/** The underside of the roof over plan point (x, y): the glazing over an atrium, the soffit elsewhere (flat at ROOF.low once it is down). */
export function roofAt(x: number, y: number): number {
  for (const g of GLAZED) if (inside(g, x, y)) return pyramid(g, x, y);
  let h = ROOF.low;
  for (const g of GLAZED) h = Math.max(h, ROOF.eave - SLOPE * away(g, x, y));
  return h;
}

// ---- small vector helpers (three.js coordinates)
const P = (x: number, y: number, h: number): V3 => [x, h, -y];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
const lerp = (a: V3, b: V3, t: number): V3 => add(a, mul(sub(b, a), t));

/** A triangle facing down (the roof is only seen from below). */
function triDown(g: Geo, a: V3, b: V3, c: V3) {
  let n = unit(cross(sub(b, a), sub(c, a)));
  if (n[1] > 0) n = mul(n, -1);
  facedQuad(g, a, b, c, c, n);
}
/** A triangle seen from both sides (thin plates). */
function triBoth(g: Geo, a: V3, b: V3, c: V3) {
  const n = unit(cross(sub(b, a), sub(c, a)));
  facedQuad(g, a, b, c, c, n);
  facedQuad(g, a, b, c, c, mul(n, -1));
}

/**
 * A straight member whose top edge runs along a-b and which hangs below it, in the vertical plane through a-b
 * (w across, d deep, edges chamfered by c). `center`: a-b is its axis instead of its top.
 */
function beam(g: Geo, a: V3, b: V3, w: number, d: number, c = 0, center = false) {
  const dir = unit(sub(b, a));
  let side = cross(dir, [0, 1, 0]);
  side = len(side) < 1e-6 ? [1, 0, 0] : unit(side);
  let up = unit(cross(side, dir));
  if (up[1] < 0) up = mul(up, -1);
  const hw = w / 2;
  const top = center ? d / 2 : 0;
  const prof: [number, number][] = c > 0
    ? [[-hw, top], [hw, top], [hw, top - d + c], [hw - c, top - d], [-hw + c, top - d], [-hw, top - d + c]]
    : [[-hw, top], [hw, top], [hw, top - d], [-hw, top - d]];
  const at = (p: V3, [s, v]: [number, number]) => add(p, add(mul(side, s), mul(up, v)));
  const n = prof.length;
  const pc = [prof.reduce((s, q) => s + q[0], 0) / n, prof.reduce((s, q) => s + q[1], 0) / n];
  for (let k = 0; k < n; k++) {
    const p0 = prof[k];
    const p1 = prof[(k + 1) % n];
    let ns = p1[1] - p0[1];
    let nv = -(p1[0] - p0[0]);
    if (ns * ((p0[0] + p1[0]) / 2 - pc[0]) + nv * ((p0[1] + p1[1]) / 2 - pc[1]) < 0) {
      ns = -ns;
      nv = -nv;
    }
    facedQuad(g, at(a, p0), at(b, p0), at(b, p1), at(a, p1), unit(add(mul(side, ns), mul(up, nv))));
  }
  for (const [p, s] of [[a, -1], [b, 1]] as [V3, number][])
    for (let k = 1; k < n - 1; k++) facedQuad(g, at(p, prof[0]), at(p, prof[k]), at(p, prof[k + 1]), at(p, prof[k + 1]), mul(dir, s));
}

// Members (w across, d deep), and how far their top sits under the surface they carry.
const BAR = { w: 0.035, d: 0.05, gap: 0.01 }; // glazing bars, down the slope between the panels
const PURLIN = { w: 0.09, d: 0.17, gap: 0.012 }; // purlins, level rings round the pyramid
const RAFTER = { w: 0.46, d: 0.62, c: 0.06, gap: 0.016 }; // the eight main rafters
const BAR_STEP = 1.8; // panel width
const PURLIN_STEP = 2.2; // purlin spacing up the longest face, at most
const HUB = { r: 1.35, h: 1.1 }; // the drum the rafters meet in
const TRUSS = { depth: 1.5, chord: 0.22, web: 0.15, panel: 3 };

/** Underside of the soffit: planar facets over a grid cut at every line where its slope changes, each cell split on the diagonal that keeps both halves flat. */
function buildSoffit() {
  const g = geo("soffit");
  const xs = new Set([ROOF.x0, ROOF.x1]);
  const ys = new Set([ROOF.y0, ROOF.y1]);
  const clampX = (v: number) => Math.min(ROOF.x1, Math.max(ROOF.x0, v));
  const clampY = (v: number) => Math.min(ROOF.y1, Math.max(ROOF.y0, v));
  for (const r of GLAZED)
    for (const s of [0, ROOF.band]) {
      xs.add(clampX(r.x0 - s));
      xs.add(clampX(r.x1 + s));
      ys.add(clampY(r.y0 - s));
      ys.add(clampY(r.y1 + s));
    }
  const X = [...xs].sort((a, b) => a - b);
  const Y = [...ys].sort((a, b) => a - b);
  let worst = 0;
  for (let a = 0; a + 1 < X.length; a++)
    for (let b = 0; b + 1 < Y.length; b++) {
      const [x0, x1, y0, y1] = [X[a], X[a + 1], Y[b], Y[b + 1]];
      if (GLAZED.some((r) => inside(r, (x0 + x1) / 2, (y0 + y1) / 2))) continue;
      const c = [P(x0, y0, roofAt(x0, y0)), P(x1, y0, roofAt(x1, y0)), P(x1, y1, roofAt(x1, y1)), P(x0, y1, roofAt(x0, y1))];
      const hc = roofAt((x0 + x1) / 2, (y0 + y1) / 2);
      // split on the diagonal whose middle matches the surface's
      const d02 = Math.abs((c[0][1] + c[2][1]) / 2 - hc);
      const d13 = Math.abs((c[1][1] + c[3][1]) / 2 - hc);
      const tris = d02 <= d13 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
      for (const t of tris) {
        triDown(g, c[t[0]], c[t[1]], c[t[2]]);
        // check: the surface inside the triangle is the triangle's plane
        const m = [0, 1, 2].map((k) => (c[t[0]][k] + c[t[1]][k] + c[t[2]][k]) / 3);
        worst = Math.max(worst, Math.abs(m[1] - roofAt(m[0], -m[2])));
      }
    }
  if (worst > 0.01) console.warn(`roof: the soffit's facets miss the surface by up to ${worst.toFixed(3)} m`);
}

/** The slot lights down the soffit (off at night: a pale diffuser in a dark trim), a row along each atrium edge that has soffit in front of it. */
function buildSlotLights() {
  const lens = geo("lamp");
  const trim = geo("lamp_trim");
  const quadOn = (gg: Geo, cx: number, cy: number, along: [number, number], l: number, w: number, drop: number) => {
    const across: [number, number] = [-along[1], along[0]];
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => {
      const x = cx + along[0] * (s * l) / 2 + across[0] * (t * w) / 2;
      const y = cy + along[1] * (s * l) / 2 + across[1] * (t * w) / 2;
      return P(x, y, roofAt(x, y) - drop);
    });
    triDown(gg, pts[0], pts[1], pts[2]);
    triDown(gg, pts[0], pts[2], pts[3]);
  };
  for (const r of GLAZED)
    for (const side of ["W", "E", "S", "N"] as Side[]) {
      const horiz = side === "S" || side === "N";
      const out = side === "W" ? -1 : side === "E" ? 1 : side === "S" ? -1 : 1;
      const edge = side === "W" ? r.x0 : side === "E" ? r.x1 : side === "S" ? r.y0 : r.y1;
      const bound = side === "W" ? ROOF.x0 : side === "E" ? ROOF.x1 : side === "S" ? ROOF.y0 : ROOF.y1;
      const width = Math.min(ROOF.band, Math.abs(bound - edge));
      if (width < 3) continue;
      const d = edge + (out * width) / 2; // the row runs down the middle of the band
      const [s0, s1] = horiz ? [r.x0, r.x1] : [r.y0, r.y1];
      const n = Math.max(1, Math.round((s1 - s0 - 3) / 4.5));
      const along: [number, number] = horiz ? [0, 1] : [1, 0]; // the slots point down the slope
      for (let k = 0; k <= n; k++) {
        const s = s0 + 1.5 + ((s1 - s0 - 3) * k) / n;
        const [cx, cy] = horiz ? [s, d] : [d, s];
        quadOn(trim, cx, cy, along, 1.5, 0.24, 0.006);
        quadOn(lens, cx, cy, along, 1.36, 0.12, 0.014);
      }
    }
}

/** One atrium's pyramid: glazing, bars, purlins, rafters, hub, eave truss. */
function buildPyramid(r: (typeof GLAZED)[number]) {
  const { cx, cy, hx, hy } = mid(r);
  const steel = geo("roof");
  const apexH = ROOF.eave + ROOF.rise;
  const apex = P(cx, cy, apexH);
  const corners: [number, number][] = [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];
  const at = (x: number, y: number, gap: number) => P(x, y, pyramid(r, x, y) - gap);

  // the panels
  const glass = geo("roof_glass");
  for (let k = 0; k < 4; k++) {
    const [a, b] = [corners[k], corners[(k + 1) % 4]];
    triDown(glass, P(a[0], a[1], ROOF.eave), P(b[0], b[1], ROOF.eave), apex);
  }

  // glazing bars down each face, from the foot to the hip (the hip rafter covers their ends)
  const bars = (span: [number, number], foot: number, toward: number, horiz: boolean) => {
    const L = span[1] - span[0];
    const n = Math.round(L / BAR_STEP);
    for (let k = 1; k < n; k++) {
      const s = span[0] + (L * k) / n;
      const ratio = horiz ? Math.abs(s - cx) / hx : Math.abs(s - cy) / hy;
      if (ratio < 0.02) continue; // the middle rafter is there
      const end = horiz ? cy + toward * hy * ratio : cx + toward * hx * ratio;
      const stop = end - toward * 0.25;
      if ((stop - foot) * toward <= 0.3) continue;
      const [a, b] = horiz ? [at(s, foot, BAR.gap), at(s, stop, BAR.gap)] : [at(foot, s, BAR.gap), at(stop, s, BAR.gap)];
      beam(steel, a, b, BAR.w, BAR.d);
    }
  };
  bars([r.x0, r.x1], r.y0, 1, true);
  bars([r.x0, r.x1], r.y1, -1, true);
  bars([r.y0, r.y1], r.x0, 1, false);
  bars([r.y0, r.y1], r.x1, -1, false);

  // purlins: level rings, each a rectangle round the pyramid (the foot's ring is the eave beam, bigger)
  const longest = Math.hypot(Math.max(hx, hy), ROOF.rise);
  const rings = Math.max(4, Math.ceil(longest / PURLIN_STEP));
  for (let k = 0; k < rings; k++) {
    const t = k / rings;
    const h = ROOF.eave + ROOF.rise * t;
    const [ex, ey] = [hx * (1 - t), hy * (1 - t)];
    if (Math.min(ex, ey) < HUB.r + 0.5) break; // the hub is there
    const ring = [P(cx - ex, cy - ey, h), P(cx + ex, cy - ey, h), P(cx + ex, cy + ey, h), P(cx - ex, cy + ey, h)];
    const [w, d] = k === 0 ? [0.28, 0.32] : [PURLIN.w, PURLIN.d];
    for (let s = 0; s < 4; s++) beam(steel, add(ring[s], [0, -PURLIN.gap, 0]), add(ring[(s + 1) % 4], [0, -PURLIN.gap, 0]), w, d);
  }

  // the eight rafters: from the hub to the foot (corners and the middles of the sides), then on down under the soffit
  const feet: { x: number; y: number; dir: [number, number] }[] = [];
  for (const [x, y] of corners) feet.push({ x, y, dir: [Math.sign(x - cx) / Math.SQRT2, Math.sign(y - cy) / Math.SQRT2] });
  feet.push({ x: r.x0, y: cy, dir: [-1, 0] }, { x: r.x1, y: cy, dir: [1, 0] }, { x: cx, y: r.y0, dir: [0, -1] }, { x: cx, y: r.y1, dir: [0, 1] });
  const lamp = geo("lamp");
  const hubRafters: { ang: number; bottom: (rr: number) => V3 }[] = [];
  for (const f of feet) {
    const plan: [number, number] = [f.x - cx, f.y - cy];
    const pl = Math.hypot(...plan);
    const u: [number, number] = [plan[0] / pl, plan[1] / pl];
    const startR = HUB.r - 0.05;
    const top = (rr: number) => at(cx + u[0] * rr, cy + u[1] * rr, RAFTER.gap);
    const foot = P(f.x, f.y, ROOF.eave - RAFTER.gap);
    // a little past the foot, so the bend is closed
    beam(steel, top(startR), lerp(top(startR), foot, 1 + 0.2 / (pl - startR)), RAFTER.w, RAFTER.d, RAFTER.c);
    // the rafter's underside near the hub (for the scalloped plates between the rafters)
    const down = (rr: number): V3 => {
      const p = top(rr);
      const q = top(rr + 0.5);
      const dir = unit(sub(q, p));
      let upv = unit(cross(unit(cross(dir, [0, 1, 0])), dir)); // as beam() frames it
      if (upv[1] < 0) upv = mul(upv, -1);
      return add(p, mul(upv, -RAFTER.d + 0.002));
    };
    hubRafters.push({ ang: Math.atan2(u[1], u[0]), bottom: down });
    // under the soffit, down to the hall wall (or as far as the soffit falls); none where the foot is on the outer wall
    let reach = ROOF.band * (f.dir[0] !== 0 && f.dir[1] !== 0 ? Math.SQRT2 : 1);
    if (f.dir[0] < 0) reach = Math.min(reach, (f.x - ROOF.x0) / -f.dir[0]);
    if (f.dir[0] > 0) reach = Math.min(reach, (ROOF.x1 - f.x) / f.dir[0]);
    if (f.dir[1] < 0) reach = Math.min(reach, (f.y - ROOF.y0) / -f.dir[1]);
    if (f.dir[1] > 0) reach = Math.min(reach, (ROOF.y1 - f.y) / f.dir[1]);
    if (reach < 1) continue;
    const ex = f.x + f.dir[0] * reach;
    const ey = f.y + f.dir[1] * reach;
    const end = P(ex, ey, roofAt(ex, ey) - RAFTER.gap);
    beam(steel, lerp(end, foot, 1 + 0.2 / reach), end, RAFTER.w, RAFTER.d, RAFTER.c);
    // a spotlight can under the end of the rafter (off), and a bearing plate where it meets the hall wall
    const back = 0.55 / reach;
    const can = lerp(end, foot, back);
    const cy0 = can[1] - RAFTER.d;
    addTo(steel, latheGeo(can[0], can[2], [[0.13, cy0 - 0.2], [0.14, cy0 - 0.04], [0.06, cy0], [0, cy0]], 12));
    addTo(lamp, latheGeo(can[0], can[2], [[0, cy0 - 0.205], [0.1, cy0 - 0.205]], 12));
    const onWallX = Math.abs(ex - ROOF.x0) < 1e-6 || Math.abs(ex - ROOF.x1) < 1e-6;
    const onWallY = Math.abs(ey - ROOF.y0) < 1e-6 || Math.abs(ey - ROOF.y1) < 1e-6;
    if (onWallX !== onWallY) {
      const t = 0.03;
      const sx = ex <= ROOF.x0 + 1e-6 ? 1 : -1;
      const sy = ey <= ROOF.y0 + 1e-6 ? 1 : -1;
      const [bx0, bx1] = onWallX ? [ex, ex + sx * t].sort((a, b) => a - b) : [ex - 0.34, ex + 0.34];
      const [by0, by1] = onWallY ? [ey, ey + sy * t].sort((a, b) => a - b) : [ey - 0.34, ey + 0.34];
      addTo(steel, boxGeo(bx0, bx1, end[1] - RAFTER.d - 0.25, end[1] + 0.02, -by1, -by0));
    }
  }

  // the hub: a drum closed at the top, a ring and a spider of arched bars inside it, a boss hanging in the middle
  const hTop = apexH - (ROOF.rise * HUB.r) / Math.min(hx, hy) - 0.04; // under the glazing all round its rim
  const hBot = hTop - HUB.h;
  addTo(steel, latheGeo(cx, -cy, [[HUB.r - 0.1, hBot], [HUB.r, hBot], [HUB.r, hTop], [HUB.r - 0.06, hTop + 0.05], [0, hTop + 0.05]], 32));
  addTo(steel, latheGeo(cx, -cy, [[0, hTop - 0.02], [HUB.r - 0.1, hTop - 0.02], [HUB.r - 0.1, hBot]], 32)); // its inside
  addTo(steel, latheGeo(cx, -cy, [[HUB.r + 0.05, hBot + 0.06], [HUB.r + 0.05, hBot - 0.06], [HUB.r - 0.14, hBot - 0.06], [HUB.r - 0.14, hBot + 0.01]], 32)); // bottom flange
  const ringR = 0.62;
  const ringH = hBot + 0.18;
  for (let k = 0; k < 24; k++) {
    const a0 = (k / 24) * 2 * Math.PI;
    const a1 = ((k + 1) / 24) * 2 * Math.PI;
    addTo(steel, tubeGeo(P(cx + ringR * Math.cos(a0), cy + ringR * Math.sin(a0), ringH), P(cx + ringR * Math.cos(a1), cy + ringR * Math.sin(a1), ringH), 0.035, 6));
  }
  for (let k = 0; k < 4; k++) {
    // an arched bar across the drum, dipping below it (the "compass" in the photos)
    const th = (k / 4) * Math.PI + Math.PI / 8;
    const pts: V3[] = [];
    for (let s = 0; s <= 12; s++) {
      const t = -1 + (2 * s) / 12;
      const rr = (HUB.r - 0.12) * t;
      pts.push(P(cx + rr * Math.cos(th), cy + rr * Math.sin(th), hBot + 0.1 - 0.38 * (1 - t * t)));
    }
    for (let s = 0; s + 1 < pts.length; s++) addTo(steel, tubeGeo(pts[s], pts[s + 1], 0.03, 6));
  }
  addTo(steel, latheGeo(cx, -cy, [[0, hBot - 0.52], [0.1, hBot - 0.48], [0.16, hBot - 0.36], [0.1, hBot - 0.26], [0.04, hBot - 0.22], [0.04, hTop - 0.02]], 12)); // the boss and its rod
  // scalloped plates between neighbouring rafters' undersides, round the drum
  hubRafters.sort((a, b) => a.ang - b.ang);
  const plates = geo("roof_plate");
  for (let k = 0; k < hubRafters.length; k++) {
    const A = hubRafters[k];
    const B = hubRafters[(k + 1) % hubRafters.length];
    const a1 = A.bottom(HUB.r - 0.02);
    const b1 = B.bottom(HUB.r - 0.02);
    const a2 = A.bottom(HUB.r + 1.1);
    const b2 = B.bottom(HUB.r + 1.1);
    const c = lerp(lerp(a1, b1, 0.5), lerp(a2, b2, 0.5), 0.25);
    const ctr = lerp(a1, b1, 0.5);
    const curve: V3[] = [];
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      curve.push(add(add(mul(a2, (1 - t) * (1 - t)), mul(c, 2 * t * (1 - t))), mul(b2, t * t)));
    }
    const outline = [a1, ...curve, b1];
    for (let s = 0; s + 1 < outline.length; s++) triBoth(plates, ctr, outline[s], outline[s + 1]);
  }

  // the eave truss: a plate truss (two chords, diagonals, gusset plates) under the glazing's foot along the atrium edges
  for (const side of r.truss) {
    const horiz = side === "S" || side === "N";
    const line = side === "W" ? r.x0 : side === "E" ? r.x1 : side === "S" ? r.y0 : r.y1;
    const [s0, s1] = horiz ? [r.x0, r.x1] : [r.y0, r.y1];
    const pt = (s: number, h: number) => (horiz ? P(s, line, h) : P(line, s, h));
    const topH = ROOF.eave - 0.36; // under the eave beam
    const botH = topH - TRUSS.depth;
    beam(steel, pt(s0, topH), pt(s1, topH), TRUSS.chord, TRUSS.chord);
    beam(steel, pt(s0, botH + TRUSS.chord), pt(s1, botH + TRUSS.chord), TRUSS.chord, TRUSS.chord);
    const n = Math.round((s1 - s0) / TRUSS.panel);
    const nodes: V3[] = [];
    for (let k = 0; k <= n; k++) {
      const s = s0 + ((s1 - s0) * k) / n;
      const hh = k % 2 === 0 ? topH - TRUSS.chord / 2 : botH + TRUSS.chord / 2;
      nodes.push(pt(s, hh));
      if (k === 0 || k === n) beam(steel, pt(s, topH), pt(s, botH), TRUSS.web, TRUSS.chord * 0.9, 0, false); // end posts
    }
    for (let k = 0; k < n; k++) beam(steel, nodes[k], nodes[k + 1], TRUSS.web, TRUSS.web, 0, true);
    // gusset plates where the diagonals meet the chords, a little proud of the members on both faces
    for (const node of nodes) {
      const w = 0.7;
      const hgt = 0.5;
      const [x0, x1] = horiz ? [node[0] - w / 2, node[0] + w / 2] : [node[0] - 0.13, node[0] + 0.13];
      const [z0, z1] = horiz ? [node[2] - 0.13, node[2] + 0.13] : [node[2] - w / 2, node[2] + w / 2];
      const up = node[1] > (topH + botH) / 2;
      addTo(steel, boxGeo(x0, x1, up ? node[1] - hgt + 0.11 : node[1] - 0.11, up ? node[1] + 0.11 : node[1] + hgt - 0.11, z0, z1));
    }
  }
}

export function buildRoof() {
  buildSoffit();
  buildSlotLights();
  for (const r of GLAZED) buildPyramid(r);
}
