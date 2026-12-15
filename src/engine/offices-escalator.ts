import * as THREE from "three";
import { STRAY, STRAY_LEN, strayLine, type StrayEscalator } from "./offices-gen";

// The stray escalators of the office level (offices-gen.ts: `strayEscalator`): a stopped mall escalator standing in a
// room where it has no business, climbing into the ceiling or sinking through the floor. Drawn in the mall escalators'
// language (scripts/blockout/escalators.mts, escalators-view.ts) but in an older, 90s finish: cream enamel balustrade
// panels instead of glass, grey cladding with panel seams, stainless skirts, black rubber handrails looping round the
// newels, aluminium steps with yellow edges, a ribbed floor plate with its yellow comb, a red stop button and a dead
// direction light. Only the part below the ceiling (or above the floor) is built; the cut is out of sight.
//
// Geometry comes out as indexed BufferGeometries with the attributes of the office view's merged meshes (position,
// normal, uv, color, `_m`), so they join a chunk's walls (lit by the same bake) or its small parts.

type RGB = [number, number, number];
/** The `_m` codes of offices-view.ts (paint, metal, glass, teal, vinyl). */
const M = { PAINT: 0, METAL: 1, VINYL: 4 } as const;
const TREAD: RGB = [0.24, 0.25, 0.26];
const YELLOW: RGB = [0.62, 0.43, 0.06];
const STEEL: RGB = [0.66, 0.66, 0.65];
const ENAMEL: RGB = [0.74, 0.7, 0.6];
const CLAD: RGB = [0.5, 0.5, 0.47];
const SEAM: RGB = [0.22, 0.22, 0.21];
const SOFFIT: RGB = [0.34, 0.34, 0.32];
const RUBBER: RGB = [0.045, 0.045, 0.05];
const RED: RGB = [0.62, 0.05, 0.04];
const DARK: RGB = [0.06, 0.06, 0.06];

/** Cross-section, across (v) from the centre line and up (h) from the step line. */
const SKIRT_V = 0.51;
const SKIRT_H = 0.12;
const BAL_IN = 0.56; // the balustrade panel's faces
const BAL_OUT = 0.6;
const BAL_TOP = 0.95;
const DECK_H = 0.2; // the outer decking
const RAIL_V = 0.58;
const NEWEL_U = 0.75; // the newel's centre, in from each end
const NEWEL_R = 0.42; // the handrail's turn
const PLATE_H = 0.062;
const LIFT = 0.05; // the treads above the step line
const T = 0.38; // tread depth

type V3 = [number, number, number];

/** Collects quads in the escalator's frame (u along, v across, h up) and writes them in three.js coordinates. */
class Builder {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  mat: number[] = [];
  idx: number[] = [];
  constructor(private e: StrayEscalator) {}

  /** three.js point of (u, v, h). */
  P(u: number, v: number, h: number): V3 {
    const { ox, oy, dx, dy, z0 } = this.e;
    const x = ox + dx * u - dy * v;
    const y = oy + dy * u + dx * v;
    return [x, z0 + h, -y];
  }
  /** three.js direction of (u, v, h). */
  D(u: number, v: number, h: number): V3 {
    const { dx, dy } = this.e;
    return [dx * u - dy * v, h, -(dy * u + dx * v)];
  }

  /** A quad a b c d (in order round it) in the frame, made to face along `n` (in the frame); `uvScale` meters per repeat. */
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, color: RGB, m: number) {
    const pts = [a, b, c, d].map((p) => this.P(...p));
    const N = this.D(...n);
    const l = Math.hypot(...N) || 1;
    const nn: V3 = [N[0] / l, N[1] / l, N[2] / l];
    const e1 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]];
    const e2 = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const flip = cr[0] * nn[0] + cr[1] * nn[1] + cr[2] * nn[2] < 0;
    const base = this.pos.length / 3;
    // texture: planar, from whichever two axes the face is least turned away from (2 m per repeat, like the walls)
    const ax = Math.abs(nn[0]) > Math.abs(nn[2]) ? 2 : 0;
    const up = Math.abs(nn[1]) > 0.7;
    for (const p of pts) {
      this.pos.push(...p);
      this.nrm.push(...nn);
      this.uv.push(up ? p[0] / 2 : p[ax] / 2, up ? p[2] / 2 : p[1] / 2);
      this.col.push(...color);
      this.mat.push(m);
    }
    if (flip) this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    else this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** An axis-aligned box in the frame (u0..u1, v0..v1, h0..h1), all six faces. */
  box(u0: number, u1: number, v0: number, v1: number, h0: number, h1: number, c: RGB, m: number) {
    this.quad([u0, v0, h1], [u1, v0, h1], [u1, v1, h1], [u0, v1, h1], [0, 0, 1], c, m);
    this.quad([u0, v0, h0], [u1, v0, h0], [u1, v1, h0], [u0, v1, h0], [0, 0, -1], c, m);
    this.quad([u0, v0, h0], [u1, v0, h0], [u1, v0, h1], [u0, v0, h1], [0, -1, 0], c, m);
    this.quad([u0, v1, h0], [u1, v1, h0], [u1, v1, h1], [u0, v1, h1], [0, 1, 0], c, m);
    this.quad([u0, v0, h0], [u0, v1, h0], [u0, v1, h1], [u0, v0, h1], [-1, 0, 0], c, m);
    this.quad([u1, v0, h0], [u1, v1, h0], [u1, v1, h1], [u1, v0, h1], [1, 0, 0], c, m);
  }

  /** A band at constant v along the step line, from h0 to h1 above it, over the samples, facing `side` (+-1 in v). */
  band(us: number[], v: number, h0: number, h1: number, side: number, c: RGB, m: number) {
    for (let k = 0; k + 1 < us.length; k++) {
      const a = us[k];
      const b = us[k + 1];
      const la = strayLine(a);
      const lb = strayLine(b);
      this.quad([a, v, la + h0], [b, v, lb + h0], [b, v, lb + h1], [a, v, la + h1], [0, side, 0], c, m);
    }
  }

  /** A strip at h above the step line from v0 to v1 along the samples, facing up (or down). */
  strip(us: number[], v0: number, v1: number, h: number, c: RGB, m: number, down = false) {
    for (let k = 0; k + 1 < us.length; k++) {
      const a = us[k];
      const b = us[k + 1];
      const la = strayLine(a) + h;
      const lb = strayLine(b) + h;
      // the strip's normal is square to the slope (up, leaning back down the climb)
      const s = (lb - la) / Math.max(1e-6, b - a);
      const n: V3 = down ? [s, 0, -1] : [-s, 0, 1];
      this.quad([a, v0, la], [b, v0, lb], [b, v1, lb], [a, v1, la], n, c, m);
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("_m", new THREE.Float32BufferAttribute(this.mat, 1));
    g.setIndex(this.idx);
    return g;
  }
}

/** The handrail's path in (u, h) between u0 and u1, looping round the newel at each real end it reaches. */
function railPath(u0: number, u1: number, foot: boolean, top: boolean): [number, number][] {
  const pts: [number, number][] = [];
  const n = 12;
  const R = NEWEL_R;
  const loop = (cu: number, base: number, from: number, to: number) => {
    for (let k = 0; k <= n; k++) {
      const a = from + ((to - from) * k) / n;
      pts.push([cu + R * Math.cos(a), base + STRAY.RAIL_H - R + R * Math.sin(a)]);
    }
  };
  if (foot) {
    pts.push([NEWEL_U + 0.12, STRAY.RAIL_H - 2 * R + 0.02]); // into the deck under the newel
    loop(NEWEL_U, 0, 1.5 * Math.PI, 0.5 * Math.PI); // bottom, out past the newel, top
  }
  const a = foot ? NEWEL_U + 0.1 : u0;
  const b = top ? STRAY_LEN - NEWEL_U - 0.1 : u1;
  for (let u = a; u < b; u += 0.15) pts.push([u, strayLine(u) + STRAY.RAIL_H]);
  pts.push([b, strayLine(b) + STRAY.RAIL_H]);
  if (top) {
    loop(STRAY_LEN - NEWEL_U, STRAY.RISE, 0.5 * Math.PI, -0.5 * Math.PI);
    pts.push([STRAY_LEN - NEWEL_U - 0.12, STRAY.RISE + STRAY.RAIL_H - 2 * R + 0.02]);
  }
  return pts;
}

/** The handrail's section: (across, out) from its centre line, out 0 at the crown; a flattened C. */
const RAIL_SECTION: [number, number][] = [
  [0.04, -0.05], [0.042, -0.025], [0.034, -0.006], [0.014, 0], [-0.014, 0], [-0.034, -0.006], [-0.042, -0.025], [-0.04, -0.05],
];

function rail(b: Builder, path: [number, number][], v: number) {
  for (let k = 0; k + 1 < path.length; k++) {
    const [ua, ha] = path[k];
    const [ub, hb] = path[k + 1];
    const tl = Math.hypot(ub - ua, hb - ha) || 1;
    const nu = -(hb - ha) / tl; // in the (u, h) plane, away from the loop's inside
    const nh = (ub - ua) / tl;
    for (let i = 0; i + 1 < RAIL_SECTION.length; i++) {
      const [w0, o0] = RAIL_SECTION[i];
      const [w1, o1] = RAIL_SECTION[i + 1];
      const p = (u: number, h: number, w: number, o: number): V3 => [u + nu * o, v + w, h + nh * o];
      // the section edge's outward normal (across, out), then into the frame
      const sl = Math.hypot(w1 - w0, o1 - o0) || 1;
      const nw = (o1 - o0) / sl;
      const no = -(w1 - w0) / sl;
      const n: V3 = [nu * no, nw, nh * no];
      b.quad(p(ua, ha, w0, o0), p(ub, hb, w0, o0), p(ub, hb, w1, o1), p(ua, ha, w1, o1), n, RUBBER, M.VINYL);
    }
  }
}

/**
 * The geometry of one stray escalator: `main` (cladding, balustrades, decks, skirts, handrails, steps, plate) and
 * `fine` (seams, plate ribs, comb teeth, buttons: drawn only near the player).
 */
export function strayEscalatorGeos(e: StrayEscalator): { main: THREE.BufferGeometry; fine: THREE.BufferGeometry } {
  const b = new Builder(e);
  const f = new Builder(e);
  const foot = e.u0 <= 0; // the real ends inside the drawn part
  const top = e.u1 >= STRAY_LEN;
  const end0 = foot ? NEWEL_U - NEWEL_R + 0.05 : e.u0; // the truss and balustrades start at the newel; the plate runs on
  const end1 = top ? STRAY_LEN - NEWEL_U + NEWEL_R - 0.05 : e.u1;
  const us: number[] = [];
  for (let u = end0; u < end1; u += 0.12) us.push(u);
  us.push(end1);
  const balU0 = foot ? NEWEL_U : end0;
  const balU1 = top ? STRAY_LEN - NEWEL_U : end1;
  const bus = us.filter((u) => u > balU0 && u < balU1);
  bus.unshift(balU0);
  bus.push(balU1);

  for (const s of [-1, 1]) {
    // the truss: the cladding (outer face), the outer decking, the underside
    b.band(us, s * STRAY.HALF, -STRAY.TRUSS, DECK_H, s, CLAD, M.PAINT);
    b.strip(us, s * BAL_OUT, s * STRAY.HALF, DECK_H, STEEL, M.METAL);
    // the balustrade: an enamel panel (both faces and its top), the inner decking, the stainless skirt
    b.band(bus, s * BAL_OUT, DECK_H, BAL_TOP, s, ENAMEL, M.METAL);
    b.band(bus, s * BAL_IN, SKIRT_H, BAL_TOP, -s, ENAMEL, M.METAL);
    b.strip(bus, s * BAL_IN, s * BAL_OUT, BAL_TOP, ENAMEL, M.METAL);
    b.strip(us, s * SKIRT_V, s * BAL_IN, SKIRT_H, STEEL, M.METAL);
    b.band(us, s * SKIRT_V, -0.04, SKIRT_H, -s, STEEL, M.METAL);
    // panel seams on the cladding every 1.2 m, and the decking's joints
    for (let u = Math.ceil(end0 / 1.2) * 1.2; u < end1 - 0.1; u += 1.2) {
      const l = strayLine(u);
      f.quad([u - 0.006, s * (STRAY.HALF + 0.003), l - STRAY.TRUSS], [u + 0.006, s * (STRAY.HALF + 0.003), l - STRAY.TRUSS], [u + 0.006, s * (STRAY.HALF + 0.003), l + DECK_H], [u - 0.006, s * (STRAY.HALF + 0.003), l + DECK_H], [0, s, 0], SEAM, M.PAINT);
    }
    // the handrail, round the newel at each real end
    rail(b, railPath(e.u0, e.u1, foot, top), s * RAIL_V);
    // the balustrade's rounded end under each newel: a half disc on both faces and a rim
    const newel = (cu: number, base: number, out: number) => {
      const r = NEWEL_R - 0.05;
      const ch = base + STRAY.RAIL_H - NEWEL_R;
      const n = 10;
      for (let k = 0; k < n; k++) {
        const a0 = Math.PI / 2 + (out * Math.PI * k) / n;
        const a1 = Math.PI / 2 + (out * Math.PI * (k + 1)) / n;
        // out = +1 at the foot: the half disc opens toward -u (cos negative), away from the climb; -1 at the top
        const p = (a: number, v: number): V3 => [cu + r * Math.cos(a), v, ch + r * Math.sin(a)];
        const c = (v: number): V3 => [cu, v, ch];
        b.quad(c(s * BAL_OUT), p(a0, s * BAL_OUT), p(a1, s * BAL_OUT), c(s * BAL_OUT), [0, s, 0], ENAMEL, M.METAL);
        b.quad(c(s * BAL_IN), p(a0, s * BAL_IN), p(a1, s * BAL_IN), c(s * BAL_IN), [0, -s, 0], ENAMEL, M.METAL);
        const am = (a0 + a1) / 2;
        b.quad(p(a0, s * BAL_IN), p(a1, s * BAL_IN), p(a1, s * BAL_OUT), p(a0, s * BAL_OUT), [Math.cos(am), 0, Math.sin(am)], ENAMEL, M.METAL);
      }
    };
    if (foot) newel(NEWEL_U, 0, 1);
    if (top) newel(STRAY_LEN - NEWEL_U, STRAY.RISE, -1);
  }
  // the underside (only seen where it has left the floor)
  b.strip(us, -STRAY.HALF, STRAY.HALF, -STRAY.TRUSS, SOFFIT, M.PAINT, true);

  // at each real end: the truss's end face, the ribbed floor plate with its yellow comb, a stop button and a dead direction light
  const end = (uEnd: number, uIn: number, base: number, dir: number) => {
    // dir: +1 the steps lie toward +u from this end (the foot), -1 toward -u (the top)
    const capU = dir > 0 ? end0 : end1;
    for (const s of [-1, 1]) {
      const cap = (v0: number, v1: number, h1: number) =>
        b.quad([capU, v0, base - STRAY.TRUSS], [capU, v1, base - STRAY.TRUSS], [capU, v1, base + h1], [capU, v0, base + h1], [-dir, 0, 0], CLAD, M.PAINT);
      cap(s * SKIRT_V, s * BAL_IN, SKIRT_H);
      cap(s * BAL_IN, s * STRAY.HALF, DECK_H);
    }
    const pu0 = Math.min(uEnd, uIn);
    const pu1 = Math.max(uEnd, uIn);
    b.box(pu0, pu1, -STRAY.HALF + 0.02, STRAY.HALF - 0.02, base - 0.02, base + PLATE_H, STEEL, M.METAL);
    // ribs across the plate, and the comb where the steps come out
    for (let k = 1; k < 14; k++) {
      const u = pu0 + ((pu1 - pu0 - 0.1) * k) / 14 + (dir > 0 ? 0 : 0.1);
      f.box(u - 0.006, u + 0.006, -SKIRT_V + 0.02, SKIRT_V - 0.02, base + PLATE_H, base + PLATE_H + 0.004, SEAM, M.METAL);
    }
    const cu = uIn;
    b.box(Math.min(cu, cu - dir * 0.07), Math.max(cu, cu - dir * 0.07), -SKIRT_V, SKIRT_V, base + PLATE_H, base + PLATE_H + 0.014, YELLOW, M.PAINT);
    for (let k = 0; k < 20; k++) {
      const v = -SKIRT_V + 0.03 + (k * (2 * SKIRT_V - 0.06)) / 19;
      f.box(Math.min(cu, cu + dir * 0.05), Math.max(cu, cu + dir * 0.05), v - 0.008, v + 0.008, base + PLATE_H, base + PLATE_H + 0.008, YELLOW, M.PAINT);
    }
    // on the outer decking by the newel: the red stop button on its plate, and the direction light, dark
    const bu = dir > 0 ? NEWEL_U + 0.25 : STRAY_LEN - NEWEL_U - 0.25;
    f.box(bu - 0.06, bu + 0.06, 0.64, 0.76, base + DECK_H, base + DECK_H + 0.008, STEEL, M.METAL);
    f.box(bu - 0.025, bu + 0.025, 0.675, 0.725, base + DECK_H + 0.008, base + DECK_H + 0.03, RED, M.PAINT);
    f.box(bu - 0.035, bu + 0.035, -SKIRT_V - 0.004, -SKIRT_V + 0.001, base + 0.05, base + 0.095, DARK, M.PAINT);
  };
  if (foot) end(0, STRAY.PLATE, 0, 1);
  if (top) end(STRAY_LEN, STRAY_LEN - STRAY.PLATE, STRAY.RISE, -1);

  // the steps, stopped: level treads with yellow edges, each riser down to the tread below
  const hw = 0.5;
  for (let un = STRAY.PLATE + STRAY.PITCH; un <= STRAY_LEN - STRAY.PLATE + 1e-6; un += STRAY.PITCH) {
    if (un < e.u0 || un - T > e.u1) continue;
    const h = strayLine(un) + LIFT;
    const hb = strayLine(un - STRAY.PITCH) + LIFT; // the tread behind (lower) or level with it
    const ec = 0.04;
    b.box(un - T, un - ec, -hw + ec, hw - ec, h - 0.03, h, TREAD, M.METAL);
    b.box(un - ec, un, -hw, hw, h - 0.03, h, YELLOW, M.PAINT);
    b.box(un - T, un - ec, -hw, -hw + ec, h - 0.03, h, YELLOW, M.PAINT);
    b.box(un - T, un - ec, hw - ec, hw, h - 0.03, h, YELLOW, M.PAINT);
    if (h - hb > 0.04) b.quad([un - T, -hw, hb], [un - T, hw, hb], [un - T, hw, h - 0.03], [un - T, -hw, h - 0.03], [-1, 0, 0], TREAD, M.METAL);
    // the cleats: a few grooves along the tread
    for (let k = 1; k < 6; k++) {
      const v = -hw + ec + (k * (2 * hw - 2 * ec)) / 6;
      f.box(un - T + 0.01, un - ec - 0.01, v - 0.004, v + 0.004, h, h + 0.003, SEAM, M.METAL);
    }
  }
  return { main: b.geometry(), fine: f.geometry() };
}
