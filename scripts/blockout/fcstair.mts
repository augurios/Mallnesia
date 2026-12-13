import { CELL, NX, NY, FLOOR_H, FOODCOURT_CEIL_H, RAIL_H, WALK, HOLE } from "./config.mts";
import { plans, floors, inPoly } from "./grid.mts";
import { type V3, type Geo, geo, addTo, facedQuad, boxGeo } from "./geo.mts";
import { postRail } from "./rail.mts";
import { TOWERS, ST, towerPt } from "./towers.mts";

// ---- the food court stairs -----------------------------------------------------------------------
// Between the floor 2 and floor 3 food courts (reference/photos/stairs_southern-to-foodcourt.jpg, taken from the top on
// floor 3 looking north). The same dog-leg as the towers (towers.mts, the `fc_stairs` entry of towers.json, same frame:
// u north from the hall end, v east): up the west lane from the floor 2 food court to a round landing half a floor up,
// then back up the east lane to the floor 3 food court, foot and top both at the south end. The look is the photo's,
// not the towers': solid flights of white porcelain treads with a black anti-slip strip behind each nose, tiled risers,
// a taupe curb along both sides of each flight and round the landing's edge, and glass on short stainless spigot posts
// with the handrail on brackets. Underneath it is open: on floor 2 you walk under the second flight and the landing; a
// glass fence keeps people out from under the first flight, too low to pass (its taupe sides block the lowest part).
// The flights stand in an opening of the floor 3 food court (the `fc_opening` polygon of floor 3), tight round them: a D
// 30 cm clear of the flights and the landing, straight on the south where the floor 3 landing ends, round to the north,
// with a white fascia and a posted glass rail.
// The shell leaves the rectangle round the opening (WELL) to this file on both floors: on floor 2 it draws only the
// floor (no ceiling), on floor 3 nothing; here go floor 2's ceiling and floor 3's floor round the opening (smooth to its
// curve), floor 3's ceiling over it, and the fascia.

type P2 = [number, number];
const T = TOWERS.find((t) => t.well);
/** Floor index of the stairs' foot (floor 2). */
export const WELL_FI = (T?.floor ?? 2) - 1;
const D: P2[] = ((plans[WELL_FI + 1]?.polygons.find((p) => p.id === "fc_opening")?.points ?? []) as P2[]);
const MARGIN = 1; // the rectangle the shell leaves to this file reaches this far past the opening (and the stair box)
const snap = (v: number, up: boolean) => (up ? Math.ceil(v / CELL) : Math.floor(v / CELL)) * CELL;
const xs = [...D.map((q) => q[0]), ...(T ? [T.box.x0, T.box.x1] : [])];
const ys = [...D.map((q) => q[1]), ...(T ? [T.box.y0] : [])];
/** The rectangle round the opening: plan x0, x1, y0, y1. */
export const WELL = D.length ? [snap(Math.min(...xs) - MARGIN, false), snap(Math.max(...xs) + MARGIN, true), snap(Math.min(...ys), false), snap(Math.max(...ys) + MARGIN, true)] : [0, 0, 0, 0];
const inRect = (x: number, y: number) => x > WELL[0] && x < WELL[1] && y > WELL[2] && y < WELL[3];

/** Whether the shell leaves cell (i, j) of floor index fi to this file (no ceiling on floor 2; no floor or ceiling on floor 3, no edges). */
export const inWell = (fi: number, i: number, j: number) => D.length > 0 && (fi === WELL_FI || fi === WELL_FI + 1) && inRect((i + 0.5) * CELL, (j + 0.5) * CELL);

function edgeDist(x: number, y: number) {
  let d = Infinity;
  for (let k = 0; k < D.length; k++) {
    const [ax, ay] = D[k];
    const [bx, by] = D[(k + 1) % D.length];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return d;
}
/** Whether the plan point is open to the floor above: on floor 2, inside the opening or within `margin` of it. */
export const underOpening = (fi: number, x: number, y: number, margin = 0) => D.length > 0 && fi === WELL_FI && (inPoly(x, y, D) || edgeDist(x, y) < margin);
/** Whether the plan point is under floor 3's ceiling over the opening (overhead pieces may hang there). */
export const overOpening = (fi: number, x: number, y: number) => D.length > 0 && fi === WELL_FI + 1 && inRect(x, y);

export function paintWell() {
  if (!T || !D.length) return;
  const paint = (fi: number, i: number, j: number, cls: number, kind: string) => {
    floors[fi].cls[j * NX + i] = cls;
    floors[fi].kind[j * NX + i] = kind;
  };
  const cells = (x0: number, x1: number, y0: number, y1: number, fn: (i: number, j: number, x: number, y: number) => void) => {
    for (let j = Math.round(y0 / CELL); j < Math.round(y1 / CELL); j++)
      for (let i = Math.round(x0 / CELL); i < Math.round(x1 / CELL); i++) fn(i, j, (i + 0.5) * CELL, (j + 0.5) * CELL);
  };
  const b = T.box;
  for (const fi of [WELL_FI, WELL_FI + 1]) {
    // the plan's stair box is food court floor again (the stairs are built here, not walled)
    cells(b.x0, b.x1, b.y0, b.y1, (i, j) => paint(fi, i, j, WALK, "foodcourt"));
    // floor 3: the opening is a hole; round it, food court floor (the plan's polygon has no walkable kind)
    if (fi === WELL_FI + 1)
      cells(WELL[0], WELL[1], WELL[2], WELL[3], (i, j, x, y) => (inPoly(x, y, D) ? paint(fi, i, j, HOLE, "fcwell") : paint(fi, i, j, WALK, "foodcourt")));
  }
  // floor 2: under the first flight (the west lane past its foot) is a stair zone: no props, no guard path
  cells(b.x0 + T.vOff, b.x0 + T.vOff + ST.lane, b.y0 + ST.strip, b.y0 + ST.depth, (i, j) => paint(WELL_FI, i, j, WALK, "fcflight"));
  // floor 3: the second flight's top, in the opening, is a stair (walked down, not fallen from), like the towers' lanes
  cells(b.x0 + T.vOff + ST.lane, b.x0 + T.vOff + 2 * ST.lane, b.y0 + ST.strip, b.y0 + ST.depth, (i, j) => paint(WELL_FI + 1, i, j, WALK, "stairzone_o"));
}

// sizes (m)
const STEPS = 15;
const CURB = 0.2; // the taupe curb along each side of a lane...
const CURB_UP = 0.1; // ...stands this far above the nosing line
const DEEP = 0.45; // the flight's underside is this far below the nosing line
const LAND = 0.35; // the round landing's thickness
const RIM = 0.12; // the floor 3 rail stands this far back from the opening's edge

export function buildWell() {
  if (!T || !D.length) return;
  const base = WELL_FI * FLOOR_H;
  const P = (u: number, v: number, h: number) => towerPt(T, u, v, h);
  const W = (x: number, h: number, y: number): V3 => [x, h, -y]; // plan point to three.js
  /** World direction of +u (north) and +v (east), as (x, z). */
  const uDir: [number, number] = [P(1, 0, 0)[0] - P(0, 0, 0)[0], P(1, 0, 0)[2] - P(0, 0, 0)[2]];
  const vDir: [number, number] = [P(0, 1, 0)[0] - P(0, 0, 0)[0], P(0, 1, 0)[2] - P(0, 0, 0)[2]];
  const tread = geo("floor_step");
  const riser = geo("fc_riser");
  const strip = geo("stage_strip");
  const band = geo("stair_band");
  const under = geo("slab");
  /** A box in the frame: u0..u1, v0..v1, h0..h1. */
  const box = (g: Geo, u0: number, u1: number, v0: number, v1: number, h0: number, h1: number) => {
    const a = P(u0, v0, h0);
    const c = P(u1, v1, h1);
    addTo(g, boxGeo(Math.min(a[0], c[0]), Math.max(a[0], c[0]), h0, h1, Math.min(a[2], c[2]), Math.max(a[2], c[2])));
  };
  /** A face across the lane (constant u) from v0 to v1, h0 to h1, facing `dir` along u. */
  const across = (g: Geo, u: number, v0: number, v1: number, h0: number, h1: number, dir: number) =>
    facedQuad(g, P(u, v0, h0), P(u, v1, h0), P(u, v1, h1), P(u, v0, h1), [uDir[0] * dir, 0, uDir[1] * dir]);
  /** A face along the lane (constant v) through the frame points (u, h) a, b, c, d, facing `dir` along v. */
  const along = (g: Geo, v: number, q: [number, number][], dir: number) =>
    facedQuad(g, P(q[0][0], v, q[0][1]), P(q[1][0], v, q[1][1]), P(q[2][0], v, q[2][1]), P(q[3][0], v, q[3][1]), [vDir[0] * dir, 0, vDir[1] * dir]);
  const rail = (u0: number, v0: number, h0: number, u1: number, v1: number, h1: number, side: [number, number]) => postRail(P(u0, v0, h0), P(u1, v1, h1), side);
  const toV = (dir: number): [number, number] => [vDir[0] * dir, vDir[1] * dir];

  /**
   * One flight up the lane starting at v0, from (uS, hS) to (uE, hE): STEPS treads, the last one level with where it
   * arrives. The nosing line runs from the first nose (uS, hS + rise) to the last (uE - dir * t, hE), then flat.
   * `floorAt`: the floor under the flight's low end (its body goes down to it), or null (it hangs from the landing).
   */
  const flight = (v0: number, uS: number, hS: number, uE: number, hE: number, floorAt: number | null) => {
    const dir = Math.sign(uE - uS);
    const t = Math.abs(uE - uS) / STEPS;
    const rise = (hE - hS) / STEPS;
    const v1 = v0 + ST.lane;
    const lastNose = uE - dir * t;
    const nosing = (u: number) => {
      const f = Math.max(0, Math.min(1, ((u - uS) * dir) / ((lastNose - uS) * dir)));
      return hS + rise + f * (hE - hS - rise);
    };
    // treads, risers and strips, between the curbs
    const a = v0 + CURB;
    const b = v1 - CURB;
    for (let k = 0; k < STEPS; k++) {
      const u = uS + dir * k * t;
      const h = hS + (k + 1) * rise;
      facedQuad(tread, P(u, a, h), P(u + dir * t, a, h), P(u + dir * t, b, h), P(u, b, h), [0, 1, 0]);
      across(riser, u, a, b, h - rise, h, -dir);
      box(strip, u + dir * 0.03, u + dir * 0.07, a + 0.03, b - 0.03, h, h + 0.002);
    }
    // the body: its underside (white plaster, like the landings), from where it leaves the floor to the far end
    const low = (u: number) => nosing(u) - DEEP;
    const ends: [number, number] = [uS, uE];
    if (floorAt !== null) {
      // where the underside meets the floor: before that the body is solid down to it
      const f = (floorAt + DEEP - hS - rise) / (hE - hS - rise);
      ends[0] = uS + (lastNose - uS) * Math.max(0, f);
    } else across(band, uS, v0, v1, low(uS), nosing(uS) - rise, -dir); // the low end's face, hanging under the first riser
    facedQuad(under, P(ends[0], v0, low(ends[0])), P(lastNose, v0, low(lastNose)), P(lastNose, v1, low(lastNose)), P(ends[0], v1, low(ends[0])), [0, -1, 0]);
    facedQuad(under, P(lastNose, v0, low(lastNose)), P(uE, v0, low(uE)), P(uE, v1, low(uE)), P(lastNose, v1, low(lastNose)), [0, -1, 0]);
    // the curbs: outer face (the body's side, down to the underside or the floor), top, inner face down into the treads
    const bottom = (u: number) => (floorAt !== null ? Math.max(floorAt, low(u)) : low(u));
    const us = floorAt !== null && ends[0] > uS ? [uS, ends[0], lastNose, uE] : [uS, lastNose, uE];
    for (const [v, out] of [[v0, -1], [v1, 1]] as const) {
      const vi = v - out * CURB; // the curb's inner side
      for (let k = 0; k + 1 < us.length; k++) {
        const [p, q] = [us[k], us[k + 1]];
        along(band, v, [[p, bottom(p)], [q, bottom(q)], [q, nosing(q) + CURB_UP], [p, nosing(p) + CURB_UP]], out);
        const pa = P(p, v, nosing(p) + CURB_UP);
        const qa = P(q, v, nosing(q) + CURB_UP);
        facedQuad(band, pa, qa, P(q, vi, nosing(q) + CURB_UP), P(p, vi, nosing(p) + CURB_UP), [0, 1, 0]);
        along(band, vi, [[p, nosing(p) - rise], [q, nosing(q) - rise], [q, nosing(q) + CURB_UP], [p, nosing(p) + CURB_UP]], -out);
      }
      // the curb's ends: at the low end down to the floor (or the underside), at the high end to the underside
      across(band, uS, v, vi, bottom(uS), nosing(uS) + CURB_UP, -dir);
      across(band, uE, v, vi, low(uE), nosing(uE) + CURB_UP, dir);
      // the glass on the curb's middle, the handrail on the lane side
      const vm = v - (out * CURB) / 2;
      rail(uS, vm, nosing(uS) + CURB_UP, lastNose, vm, nosing(lastNose) + CURB_UP, toV(-out));
      rail(lastNose, vm, nosing(lastNose) + CURB_UP, uE, vm, nosing(uE) + CURB_UP, toV(-out));
    }
    return { nosing, low };
  };

  const mid = base + FLOOR_H / 2;
  const top = base + FLOOR_H;
  const first = flight(0, ST.strip, base, ST.depth, mid, base); // up the west lane from the floor 2 food court
  const second = flight(ST.lane, ST.depth, mid, ST.strip, top, null); // back up the east lane to the floor 3 food court
  // where each flight meets the landing their undersides are at different heights: close the step between them (the
  // first flight's is lower, seen from under the landing; the second's higher, seen from under that flight)
  const landUnder = mid - LAND;
  const h1 = first.low(ST.depth);
  if (h1 < landUnder) across(under, ST.depth, CURB, ST.lane - CURB, h1, landUnder, 1); // its curbs' ends close the rest
  const h2 = second.low(ST.depth);
  if (h2 > landUnder) across(under, ST.depth, ST.lane, 2 * ST.lane, landUnder, h2, -1);

  // The round landing over both lanes: straight for 0.5 m past the flights, then a half circle (as the towers').
  const r = ST.lane; // its radius: half its width
  const straight = ST.depth + 0.5;
  const outline = (inset: number): [number, number][] => {
    const pts: [number, number][] = [[ST.depth, inset], [straight, inset]];
    for (let k = 1; k < 24; k++) {
      const th = (k / 24) * Math.PI;
      pts.push([straight + (r - inset) * Math.sin(th), r - (r - inset) * Math.cos(th)]);
    }
    pts.push([straight, 2 * r - inset], [ST.depth, 2 * r - inset]);
    return pts;
  };
  const edge = outline(0);
  const inner = outline(CURB);
  const fan = (g: Geo, pts: [number, number][], h: number, up: boolean) => {
    for (let k = 1; k + 1 < pts.length; k++) {
      const [a, b, c] = [pts[0], pts[k], pts[k + 1]].map(([u, v]) => P(u, v, h));
      facedQuad(g, a, b, c, c, [0, up ? 1 : -1, 0]);
    }
  };
  fan(geo("floors"), inner, mid, true); // porcelain tiles, like the food court floor
  fan(under, edge, mid - LAND, false);
  for (let k = 0; k + 1 < edge.length; k++) {
    const [eu0, ev0] = edge[k];
    const [eu1, ev1] = edge[k + 1];
    const [iu0, iv0] = inner[k];
    const [iu1, iv1] = inner[k + 1];
    // outward normal of this stretch of the edge
    let nu = ev1 - ev0;
    let nv = -(eu1 - eu0);
    const l = Math.hypot(nu, nv) || 1;
    nu /= l;
    nv /= l;
    if (nu * ((eu0 + eu1) / 2 - straight) + nv * ((ev0 + ev1) / 2 - r) < 0) [nu, nv] = [-nu, -nv];
    const n: V3 = [uDir[0] * nu + vDir[0] * nv, 0, uDir[1] * nu + vDir[1] * nv];
    facedQuad(band, P(eu0, ev0, mid - LAND), P(eu1, ev1, mid - LAND), P(eu1, ev1, mid + CURB_UP), P(eu0, ev0, mid + CURB_UP), n); // the edge band
    facedQuad(band, P(eu0, ev0, mid + CURB_UP), P(eu1, ev1, mid + CURB_UP), P(iu1, iv1, mid + CURB_UP), P(iu0, iv0, mid + CURB_UP), [0, 1, 0]); // the curb's top
    facedQuad(band, P(iu0, iv0, mid), P(iu1, iv1, mid), P(iu1, iv1, mid + CURB_UP), P(iu0, iv0, mid + CURB_UP), [-n[0], 0, -n[2]]); // its inner face
    const [mu0, mv0] = [(eu0 + iu0) / 2, (ev0 + iv0) / 2];
    const [mu1, mv1] = [(eu1 + iu1) / 2, (ev1 + iv1) / 2];
    rail(mu0, mv0, mid + CURB_UP, mu1, mv1, mid + CURB_UP, [-n[0], -n[2]]);
  }
  // the curb's ends where the flights meet the landing (the lanes' own curbs go on from there)
  for (const v of [0, 2 * r - CURB]) across(band, ST.depth, v, v + CURB, mid - LAND, mid + CURB_UP, -1);
  // two (off) downlights in the landing's underside
  for (const lv of [1.6, 2 * r - 1.6]) {
    const c = P(straight + 0.6, lv, 0);
    const disc = Array.from({ length: 10 }, (_, i): [number, number] => [c[0] + 0.12 * Math.cos((i / 10) * 2 * Math.PI), c[2] + 0.12 * Math.sin((i / 10) * 2 * Math.PI)]);
    for (let k = 1; k + 1 < disc.length; k++)
      facedQuad(geo("lamp"), [disc[0][0], mid - LAND - 0.005, disc[0][1]], [disc[k][0], mid - LAND - 0.005, disc[k][1]], [disc[k + 1][0], mid - LAND - 0.005, disc[k + 1][1]], [disc[k + 1][0], mid - LAND - 0.005, disc[k + 1][1]], [0, -1, 0]);
  }

  // Floor 2: a glass fence round the floor under the first flight, from where its underside clears the fence (before
  // that its taupe sides, a collider, close it) to the landing, and across under the landing's edge.
  let uF = ST.depth;
  while (uF > ST.strip && first.low(uF - 0.05) - base > RAIL_H + 0.1) uF -= 0.05;
  rail(uF, -0.04, base, ST.depth + 0.04, -0.04, base, toV(-1));
  rail(uF, ST.lane + 0.04, base, ST.depth + 0.04, ST.lane + 0.04, base, toV(1));
  rail(ST.depth + 0.04, -0.04, base, ST.depth + 0.04, ST.lane + 0.04, base, [uDir[0], uDir[1]]);

  // ---- the opening in floor 3 ----
  const yCeil2 = base + FOODCOURT_CEIL_H; // floor 2's ceiling round the opening
  const yFloor3 = top;
  // floor 2's ceiling and floor 3's floor between the rectangle and the opening's edge: a quad strip from the opening's
  // centre outward, one ray per outline point and per rectangle corner
  const cx = D.reduce((a, q) => a + q[0], 0) / D.length;
  const cy = D.reduce((a, q) => a + q[1], 0) / D.length;
  const rectHit = (dx: number, dy: number): P2 => {
    let s = Infinity;
    if (dx > 0) s = Math.min(s, (WELL[1] - cx) / dx);
    if (dx < 0) s = Math.min(s, (WELL[0] - cx) / dx);
    if (dy > 0) s = Math.min(s, (WELL[3] - cy) / dy);
    if (dy < 0) s = Math.min(s, (WELL[2] - cy) / dy);
    return [cx + dx * s, cy + dy * s];
  };
  const dHit = (dx: number, dy: number): P2 => {
    let s = Infinity;
    for (let k = 0; k < D.length; k++) {
      const [ax, ay] = D[k];
      const [bx, by] = D[(k + 1) % D.length];
      const ex = bx - ax;
      const ey = by - ay;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const tt = ((ax - cx) * ey - (ay - cy) * ex) / den;
      const ss = ((ax - cx) * dy - (ay - cy) * dx) / den;
      if (tt > 0 && ss >= -1e-9 && ss <= 1 + 1e-9) s = Math.min(s, tt);
    }
    return [cx + dx * s, cy + dy * s];
  };
  const rays: { a: number; inner: P2; outer: P2 }[] = [];
  for (const q of D) rays.push({ a: Math.atan2(q[1] - cy, q[0] - cx), inner: q, outer: rectHit(q[0] - cx, q[1] - cy) });
  for (const c of [[WELL[0], WELL[2]], [WELL[1], WELL[2]], [WELL[1], WELL[3]], [WELL[0], WELL[3]]] as P2[])
    rays.push({ a: Math.atan2(c[1] - cy, c[0] - cx), inner: dHit(c[0] - cx, c[1] - cy), outer: c });
  rays.sort((p, q) => p.a - q.a);
  const floor3 = geo("floors");
  const ceil2 = geo("ceiling_smooth");
  for (let k = 0; k < rays.length; k++) {
    const p = rays[k];
    const q = rays[(k + 1) % rays.length];
    facedQuad(floor3, W(p.inner[0], yFloor3, p.inner[1]), W(q.inner[0], yFloor3, q.inner[1]), W(q.outer[0], yFloor3, q.outer[1]), W(p.outer[0], yFloor3, p.outer[1]), [0, 1, 0]);
    facedQuad(ceil2, W(p.inner[0], yCeil2, p.inner[1]), W(q.inner[0], yCeil2, q.inner[1]), W(q.outer[0], yCeil2, q.outer[1]), W(p.outer[0], yCeil2, p.outer[1]), [0, -1, 0]);
  }
  // floor 3's ceiling over the whole rectangle (the opening goes up no further)
  const yCeil3 = top + FOODCOURT_CEIL_H;
  facedQuad(geo("ceiling_smooth"), W(WELL[0], yCeil3, WELL[2]), W(WELL[1], yCeil3, WELL[2]), W(WELL[1], yCeil3, WELL[3]), W(WELL[0], yCeil3, WELL[3]), [0, -1, 0]);
  // the opening's fascia: white plaster from floor 2's ceiling up to floor 3's floor, facing into the opening
  const nrm = (k: number): P2 => {
    const [ax, ay] = D[k];
    const [bx, by] = D[(k + 1) % D.length];
    let nx = by - ay;
    let ny = -(bx - ax);
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    if (nx * ((ax + bx) / 2 - cx) + ny * ((ay + by) / 2 - cy) < 0) [nx, ny] = [-nx, -ny];
    return [nx, ny]; // outward
  };
  for (let k = 0; k < D.length; k++) {
    const [ax, ay] = D[k];
    const [bx, by] = D[(k + 1) % D.length];
    const [nx, ny] = nrm(k);
    facedQuad(under, W(ax, yCeil2, ay), W(bx, yCeil2, by), W(bx, yFloor3, by), W(ax, yFloor3, ay), [-nx, 0, ny]);
  }
  // the glass rail round it on floor 3, RIM back from the edge, the handrail on the floor side. It leaves a gap at the
  // top of the second flight (the east lane), whose own rails meet it.
  const vn = D.map((_, k) => {
    const [ax, ay] = nrm((k + D.length - 1) % D.length);
    const [bx, by] = nrm(k);
    const m = Math.hypot(ax + bx, ay + by) || 1;
    const c = Math.max(0.5, ((ax + bx) / m) * bx + ((ay + by) / m) * by);
    return [(ax + bx) / m / c, (ay + by) / m / c] as P2;
  });
  const railPt = (k: number): P2 => [D[k][0] + vn[k][0] * RIM, D[k][1] + vn[k][1] * RIM];
  const laneW = T.box.x0 + T.vOff + ST.lane; // the east lane's west and east edges (plan x)
  const laneE = laneW + ST.lane;
  for (let k = 0; k < D.length; k++) {
    const a = railPt(k);
    const b = railPt((k + 1) % D.length);
    const [nx, ny] = nrm(k);
    const side: [number, number] = [nx, -ny];
    // the straight south edge crosses the east lane: rail either side of it
    if (Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(D[k][1] - T.box.y0 - ST.strip) < 1e-6) {
      const [w, e] = a[0] < b[0] ? [a, b] : [b, a];
      postRail(W(w[0], yFloor3, w[1]), W(laneW, yFloor3, w[1]), side);
      postRail(W(laneE, yFloor3, w[1]), W(e[0], yFloor3, e[1]), side);
      continue;
    }
    postRail(W(a[0], yFloor3, a[1]), W(b[0], yFloor3, b[1]), side);
  }
}
