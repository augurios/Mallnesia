// ---- The atriums' floor 1: ride-ons, planters, a promo stand, totems, speakers, bins ----------------------------
// Asked for by Augusto (2026-12-29): Atrium A's middle (between the play area and the escalators) and Atrium B's east
// side "still feel too empty". He chose, from the reference photos (reference/photos):
// - hall_atrium-side-below-second-floor: a row of plush animal ride-ons (husky, corgi, fox in a ranger hat, a lion),
//   the electric walking kind: a plush animal over a steel frame, a caster under each paw, a seat, handlebars, pedals,
//   a key pod. Parked for the night, switched off (one still charging: its red light on);
// - stairs_center-curved-from-third-floor: a tall grey round planter with a broad-leaf plant (the plant is Poly Haven's
//   calathea_orbifolia_01, CC0, imported by ./import-polyhaven.mts);
// - atrium_third-floor-looking-down: a promo stand by a bridge column: an inflatable mascot (deflated at night, its
//   blower off), a feather flag, a PA speaker on a tripod, a grey upholstered bench;
// - stairs_southern-tower-and-elevators-from-ground: a tall portrait LED screen and a backlit poster totem (off);
// - stairs_southern-tower-and-elevators-from-ground and atrium_upper-floors-from-center-1/2: black PA speakers clamped
//   to the columns;
// - atrium_upper-floors-from-ground: a round bin with a domed flap lid. (The night cleaner's wet-floor sign left in
//   Atrium A is the bathrooms' own, bath_wet_floor in ./pieces.mts.)
// Names and printed art are in ./atrium-floor-art.mts (all invented). Placed by docs/floorplans/props.json.
import { Geo, type V3, addTo } from "../blockout/geo.mts";
import { band, boltHead, cap, cord, loft, oriented, placed, softBox, tubePath, turned as lathe, warped } from "./soft.mts";
import { importedGeo } from "./imported.mts";
import type { Piece } from "./pieces.mts";
import { ledPanelSvg, LED_PANEL_PX, posterPhoneSvg, posterPlaySvg, flagSvg, rideStickerSvg, RIDE_STICKER_PX } from "./atrium-floor-art.mts";

// ---- the small helpers (as in ./atrium-b.mts, kept here so this module stands on its own) ------------------------

const part = (piece: Piece, material: string, g: Geo) => {
  addTo((piece.parts[material] ??= new Geo()), g);
  if (piece.coarse) addTo((piece.coarse[material] ??= new Geo()), g);
};
/** A small detail: drawn near, left out of the far version (the piece has `coarse`). */
const fine = (piece: Piece, material: string, g: Geo) => addTo((piece.parts[material] ??= new Geo()), g);
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const TINY = { r: 0.003, e: 0.003, steps: 1, corner: 1 };
const SMALL = { r: 0.008, e: 0.006, steps: 1, corner: 2 };
/** oriented() mirrors what it turns: wind the triangles back (as pieces.mts's orient). */
function orient(g: Geo, n: V3, at: V3): Geo {
  const out = oriented(g, n, at);
  for (let i = 0; i < out.idx.length; i += 3) [out.idx[i + 1], out.idx[i + 2]] = [out.idx[i + 2], out.idx[i + 1]];
  return out;
}
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** A ball (a lathe), squashed by (sx, sy, sz). */
const ball = (c: V3, r: number, n = 10, s: V3 = [1, 1, 1]): Geo => {
  const prof: [number, number][] = [];
  for (let k = 0; k <= n; k++) {
    const a = -Math.PI / 2 + (Math.PI * k) / n;
    prof.push([Math.max(1e-4, Math.cos(a) * r), Math.sin(a) * r]);
  }
  return warped(lathe(0, 0, prof, n + 4), ([x, y, z]) => [c[0] + x * s[0], c[1] + y * s[1], c[2] + z * s[2]]);
};
/** A ring round the axis `n` at `at`: tube radius `a` round a circle of radius `R`. */
const torus = (R: number, a: number, n: V3, at: V3, sides = 24, around = 8): Geo => {
  const prof: [number, number][] = [];
  for (let k = 0; k <= around; k++) {
    const t = (k / around) * Math.PI * 2;
    prof.push([R + a * Math.cos(t), a * Math.sin(t)]);
  }
  return orient(lathe(0, 0, prof, sides), n, at);
};
function pictureQuad(piece: Piece, name: string, doc: string, [tl, tr, br, bl]: V3[], n: V3) {
  (piece.parts[name] ??= new Geo()).quadN(tl, tr, br, bl, n, n, n, n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  (piece.images ??= {})[name] = doc;
}
/** Moves every part of a finished piece by (dx, 0, dz): to centre it on its collider. */
function shift(piece: Piece, dx: number, dz = 0) {
  for (const set of [piece.parts, piece.coarse ?? {}]) for (const k of Object.keys(set)) set[k] = placed(set[k], 0, dx, 0, dz);
}

// ---- value noise in space (lumps in plush, creases in a slumped inflatable) ---------------------------------------

const hash3 = (i: number, j: number, k: number) => {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise3 = ([x, y, z]: V3) => {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const s = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [s(x - i), s(y - j), s(z - k)];
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (di: number, dj: number, dk: number) => hash3(i + di, j + dj, k + dk);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
};

// ---- soft bodies: blobs skinned by region ------------------------------------------------------------------------

/** A frame for a blob: its x along `fx`, its z square to `fx` and `hint`, its y the third. */
type Frame = { x: V3; y: V3; z: V3 };
const frame = (fx: V3, hint: V3 = [0, 1, 0]): Frame => {
  const x = unit(fx);
  const z = unit(cross(x, hint));
  return { x, y: cross(z, x), z };
};
/** Pushes a quad whose facing is decided from its diagonals (a pole row's quads have one edge of zero length). */
function quadD(g: Geo, p: V3[], n: V3[]) {
  const dn = cross(sub(p[2], p[0]), sub(p[3], p[1]));
  const avg = n.reduce((a, b) => add(a, b), [0, 0, 0] as V3);
  const base = g.pos.length / 3;
  for (let k = 0; k < 4; k++) {
    g.pos.push(...p[k]);
    g.nrm.push(...n[k]);
  }
  if (dot(dn, avg) >= 0) g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  else g.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
}
type Blob = {
  c: V3;
  r: V3;
  f?: Frame;
  rows?: number;
  around?: number;
  /** Scales the cross-section along the blob's x (from -1 at its back pole to 1 at its front): an ear's taper. */
  taper?: (ux: number) => number;
  /** How lumpy, as a share of the radius. */
  bump?: number;
  /** The material of each quad, from its direction out of the blob's centre (world) and its point. */
  mat: (d: V3, p: V3) => string;
  /** Left out of the far version. */
  small?: boolean;
};
/** An ellipsoid skinned in quads, each quad going to the material `mat` names: plush with its markings. */
function blob(piece: Piece, b: Blob) {
  const f = b.f ?? frame([1, 0, 0]);
  const rows = b.rows ?? 14;
  const around = b.around ?? 18;
  const bump = b.bump ?? 0.025;
  const pts: V3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const th = (Math.PI * i) / rows;
    const ux = -Math.cos(th);
    const s = Math.sin(th) * (b.taper ? b.taper(ux) : 1);
    const row: V3[] = [];
    for (let j = 0; j < around; j++) {
      const ph = (Math.PI * 2 * j) / around;
      const loc: V3 = [b.r[0] * ux, b.r[1] * s * Math.cos(ph), b.r[2] * s * Math.sin(ph)];
      let p = add(b.c, add(add(mul(f.x, loc[0]), mul(f.y, loc[1])), mul(f.z, loc[2])));
      if (bump) {
        const k = 1 + bump * (noise3(mul(p, 9)) - 0.5) * 2 + bump * 0.5 * (noise3(mul(p, 23)) - 0.5);
        p = add(b.c, mul(sub(p, b.c), k));
      }
      row.push(p);
    }
    pts.push(row);
  }
  const at = (i: number, j: number) => pts[Math.min(rows, Math.max(0, i))][(j + around) % around];
  const nrm = (i: number, j: number): V3 => {
    let n = cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)));
    if (Math.hypot(...n) < 1e-10) n = sub(at(i, j), b.c);
    n = unit(n);
    return dot(n, sub(at(i, j), b.c)) < 0 ? mul(n, -1) : n;
  };
  const N = pts.map((row, i) => row.map((_, j) => nrm(i, j)));
  const geos: Record<string, Geo> = {};
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < around; j++) {
      const j1 = (j + 1) % around;
      const q = [pts[i][j], pts[i][j1], pts[i + 1][j1], pts[i + 1][j]];
      const mid = mul(q.reduce((a, c) => add(a, c), [0, 0, 0] as V3), 0.25);
      const m = b.mat(unit(sub(mid, b.c)), mid);
      quadD((geos[m] ??= new Geo()), q, [N[i][j], N[i][j1], N[i + 1][j1], N[i + 1][j]]);
    }
  for (const [m, g] of Object.entries(geos)) (b.small ? fine : part)(piece, m, g);
}
const solid = (m: string) => () => m;

// ---- the animal ride-ons ---------------------------------------------------------------------------------------

// The electric walking kind (hall_atrium-side-below-second-floor): a plush animal the size of a big dog over a steel
// frame, a caster wheel in a black boot under each paw, a black vinyl seat on its back, chrome handlebars through its
// neck with rubber grips, pedals each side of the belly, and on its neck, behind the head, the key pod: the key switch,
// a red horn button, the charge light and the coin sticker. It faces +x. Parked for the night with the keys pulled,
// except the one left charging (its light on).
type Beast = "husky" | "corgi" | "fox" | "lion";
const OX = -0.06; // moves the animal back so it is centred on its collider (the head reaches farther than the tail)

function rideOn(kind: Beast): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.66, hz: 0.29, h: 1.15 }, radius: 0.72, refine: 0.25 };
  const fur = { husky: "plush_grey", corgi: "plush_tan", fox: "plush_orange", lion: "plush_gold" }[kind];
  const W = "plush_white";
  const r = rng({ husky: 11, corgi: 23, fox: 37, lion: 53 }[kind]);
  // ---- the body: torso, chest, head, snout
  blob(piece, {
    c: [-0.02, 0.58, 0], r: [0.42, 0.205, 0.2], f: frame([Math.cos(0.06), Math.sin(0.06), 0]), rows: 26, around: 34,
    mat: (d) => (kind === "husky" ? (d[1] < -0.05 ? W : fur) : kind === "lion" ? fur : d[1] < -0.45 ? W : fur),
  });
  blob(piece, {
    c: [0.29, 0.69, 0], r: [0.2, 0.235, 0.185], f: frame([Math.cos(0.95), Math.sin(0.95), 0]), rows: 22, around: 30,
    mat: (d) => (kind !== "lion" && d[0] > 0.35 && d[1] < 0.55 ? W : fur),
  });
  const head: V3 = [0.44, 0.94, 0];
  blob(piece, {
    c: head, r: [0.165, 0.155, 0.162], rows: 24, around: 32,
    mat: (d) => {
      if (kind === "husky") return (d[0] > 0.5 && d[1] < 0.45) || d[1] < -0.25 || (d[0] > 0.62 && Math.abs(d[2]) > 0.18 && d[1] > 0.2 && d[1] < 0.55) ? W : fur;
      if (kind === "corgi") return (d[0] > 0.3 && Math.abs(d[2]) < 0.16) || (d[0] > 0.35 && d[1] < -0.1) || d[1] < -0.45 ? W : fur;
      if (kind === "fox") return d[1] < 0.0 && d[0] > 0.05 ? W : fur;
      return fur;
    },
  });
  const sn = { husky: 0.12, corgi: 0.12, fox: 0.15, lion: 0.09 }[kind];
  const snout: V3 = [0.56 + sn * 0.45, 0.88, 0];
  blob(piece, {
    c: snout, r: [sn, kind === "lion" ? 0.085 : 0.07, kind === "lion" ? 0.1 : 0.085], f: frame([Math.cos(-0.12), Math.sin(-0.12), 0]), rows: 14, around: 20,
    mat: (d) => (kind === "fox" ? (d[1] < 0.35 ? W : fur) : kind === "lion" ? (d[1] < 0.2 ? W : fur) : W),
  });
  // the nose, the mouth's seam, the eyes (glossy black: they catch the flashlight)
  const tip: V3 = [snout[0] + sn * 0.96, snout[1] + 0.012, 0];
  part(piece, "tv_plastic", ball(tip, 0.028, 8, [0.8, 0.75, 1.1]));
  fine(piece, "tv_plastic", tubePath([[tip[0] - 0.01, tip[1] - 0.03, 0], [tip[0] - 0.035, tip[1] - 0.06, 0.03], [tip[0] - 0.09, tip[1] - 0.055, 0.06]], 0.004, 0.003, 5, 3));
  fine(piece, "tv_plastic", tubePath([[tip[0] - 0.01, tip[1] - 0.03, 0], [tip[0] - 0.035, tip[1] - 0.06, -0.03], [tip[0] - 0.09, tip[1] - 0.055, -0.06]], 0.004, 0.003, 5, 3));
  for (const s of [-1, 1]) {
    const eye: V3 = [0.555, 0.985, s * 0.082];
    part(piece, "display", ball(eye, 0.027, 10, [0.8, 1, 1]));
    fine(piece, kind === "husky" ? "plush_white" : "tv_plastic", torus(0.028, 0.006, unit([0.8, 0.1, s * 0.6]), add(eye, [-0.006, 0, s * -0.004]), 16, 6)); // the eye's rim
  }
  // ---- the ears
  const ear = {
    husky: { len: 0.17, w: 0.068, out: 0.3, back: -0.2, inner: "cloth_pink" },
    corgi: { len: 0.27, w: 0.09, out: 0.42, back: -0.12, inner: "cloth_pink" },
    fox: { len: 0.23, w: 0.078, out: 0.45, back: -0.15, inner: W },
    lion: { len: 0.085, w: 0.06, out: 0.75, back: -0.1, inner: "plush_brown" },
  }[kind];
  for (const s of [-1, 1]) {
    const base: V3 = [0.42, 1.04, s * 0.085];
    const ax = unit([ear.back, 1, s * ear.out]);
    const ef = frame(ax, [1, 0, 0]);
    blob(piece, {
      c: add(base, mul(ax, ear.len / 2)), r: [ear.len / 2, 0.028, ear.w], f: ef, rows: 10, around: 12, taper: (u) => Math.pow((1 - u) / 2, 0.55) * 1.35,
      mat: (_d, p) => (kind === "fox" && dot(sub(p, base), ax) > ear.len * 0.72 ? "plush_grey" : fur),
    });
    blob(piece, { c: add(add(base, mul(ax, ear.len * 0.46)), mul(ef.y, 0.016)), r: [ear.len * 0.36, 0.012, ear.w * 0.62], f: ef, rows: 8, around: 10, taper: (u) => Math.pow((1 - u) / 2, 0.55) * 1.3, mat: solid(ear.inner), small: true });
  }
  // ---- the haunches and shoulders the legs come out of
  for (const s of [-1, 1]) {
    blob(piece, { c: [-0.3, 0.55, s * 0.105], r: [0.15, 0.15, 0.1], rows: 12, around: 16, mat: (d) => (kind === "husky" && d[1] < -0.1 ? W : fur) });
    blob(piece, { c: [0.26, 0.55, s * 0.105], r: [0.11, 0.14, 0.095], rows: 12, around: 16, mat: (d) => (kind === "husky" && d[1] < 0.1 ? W : kind !== "lion" && d[0] > 0.6 ? W : fur) });
  }
  // ---- the legs: plush tubes over the frame's posts, a paw, a black boot with a caster wheel under it
  for (const [x, z] of [[0.27, 0.118], [0.27, -0.118], [-0.31, 0.12], [-0.31, -0.12]] as const) {
    const legM = kind === "husky" ? W : fur;
    part(piece, legM, tubePath([[x, 0.52, z], [x + 0.01, 0.32, z * 1.04], [x + 0.02, 0.13, z * 1.06]], 0.078, 0.06, 12, 4));
    blob(piece, { c: [x + 0.05, 0.11, z * 1.06], r: [0.09, 0.055, 0.068], rows: 8, around: 12, mat: solid(kind === "lion" || kind === "fox" ? fur : W) });
    for (const t of [-1, 0, 1]) fine(piece, "tv_plastic", tubePath([[x + 0.12, 0.13, z * 1.06 + t * 0.025], [x + 0.135, 0.095, z * 1.06 + t * 0.025]], 0.003, 0.002, 4, 1)); // the toes' stitching
    const bz = z * 1.06;
    part(piece, "tv_plastic", softBox(x - 0.04, x + 0.14, 0.05, 0.075, bz - 0.06, bz + 0.06, { r: 0.03, e: 0.012, steps: 2, corner: 2 })); // the boot
    fine(piece, "steel", softBox(x + 0.025, x + 0.075, 0.03, 0.052, bz - 0.03, bz + 0.03, TINY)); // the caster's fork
    part(piece, "car_rubber", orient(lathe(0, 0, [[0, -0.011], [0.026, -0.011], [0.03, -0.007], [0.03, 0.007], [0.026, 0.011], [0, 0.011]], 14), [0, 0, 1], [x + 0.05, 0.03, bz]));
    fine(piece, "chrome", orient(lathe(0, 0, [[0, -0.013], [0.008, -0.013], [0.008, 0.013], [0, 0.013]], 8), [0, 0, 1], [x + 0.05, 0.03, bz]));
  }
  // ---- the tail
  if (kind === "husky") {
    part(piece, fur, tubePath([[-0.4, 0.66, 0], [-0.52, 0.78, 0.0], [-0.52, 0.91, 0.04], [-0.42, 0.93, 0.07]], 0.065, 0.04, 12, 5));
    blob(piece, { c: [-0.4, 0.925, 0.075], r: [0.06, 0.045, 0.045], rows: 8, around: 10, mat: solid(W) });
  } else if (kind === "corgi") {
    blob(piece, { c: [-0.47, 0.67, 0], r: [0.09, 0.07, 0.07], f: frame([-0.8, 0.6, 0]), rows: 8, around: 12, mat: solid(fur) });
  } else if (kind === "fox") {
    part(piece, fur, tubePath([[-0.4, 0.6, 0], [-0.56, 0.5, 0.03], [-0.66, 0.38, 0.09]], 0.075, 0.09, 12, 5));
    blob(piece, { c: [-0.71, 0.32, 0.11], r: [0.1, 0.08, 0.08], f: frame([-0.5, -0.8, 0.2]), rows: 8, around: 12, mat: solid(W) });
  } else {
    part(piece, fur, tubePath([[-0.42, 0.62, 0], [-0.55, 0.5, 0.02], [-0.6, 0.33, 0.06]], 0.025, 0.02, 8, 5));
    blob(piece, { c: [-0.61, 0.29, 0.065], r: [0.06, 0.05, 0.05], f: frame([0, -1, 0.1], [1, 0, 0]), rows: 8, around: 10, mat: solid("plush_brown") });
  }
  // ---- the lion's mane: tufts all round the back of the head, a crest over the top
  if (kind === "lion") {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const c: V3 = [0.38 - 0.02 * Math.cos(a), head[1] + Math.cos(a) * 0.17, Math.sin(a) * 0.17];
      blob(piece, { c, r: [0.075, 0.085 + r() * 0.02, 0.085], f: frame([-0.5, 0, 0].map((v, i) => v + [0, Math.cos(a), Math.sin(a)][i] * 0.8) as V3, [1, 0, 0]), rows: 8, around: 10, bump: 0.08, mat: solid("plush_brown") });
    }
    for (let k = 0; k < 4; k++) blob(piece, { c: [0.3 - k * 0.07, 1.0 - k * 0.07, 0], r: [0.08, 0.07, 0.07], rows: 8, around: 10, bump: 0.08, mat: solid("plush_brown") });
  }
  // ---- the fox's ranger hat (between its ears) and green bandana; the husky's red collar with its tag
  if (kind === "fox") {
    const hat = (g: Geo) => orient(g, unit([-0.25, 1, 0]), [0.43, 1.06, 0]);
    part(piece, "cloth_green", hat(lathe(0, 0, [[0.0, 0.0], [0.19, 0.0], [0.205, 0.012], [0.2, 0.02], [0.17, 0.012], [0.1, 0.016]], 24))); // the brim
    part(piece, "cloth_green", hat(warped(lathe(0, 0, [[0.12, 0.01], [0.118, 0.09], [0.105, 0.125], [0.05, 0.14], [0, 0.12]], 24), ([x, y, z]) => [x, y - 0.035 * Math.exp(-(z * z) / 0.002) * (y / 0.14), z]))); // the crown, pinched
    part(piece, "leather_brown", hat(lathe(0, 0, [[0.12, 0.016], [0.122, 0.04], [0.12, 0.045]], 24))); // the band
    part(piece, "cloth_green", torus(0.15, 0.026, unit([0.6, 0.8, 0]), [0.37, 0.82, 0], 22, 8));
    blob(piece, { c: [0.47, 0.74, 0], r: [0.04, 0.09, 0.08], f: frame([0.4, -1, 0], [1, 0, 0]), rows: 8, around: 10, mat: solid("cloth_green") }); // its knot's flap
  }
  if (kind === "husky") {
    part(piece, "cloth_red", torus(0.148, 0.018, unit([0.6, 0.8, 0]), [0.37, 0.82, 0], 24, 6));
    fine(piece, "gold", orient(lathe(0, 0, [[0, -0.003], [0.022, -0.003], [0.022, 0.003], [0, 0.003]], 12), [1, 0, 0], [0.47, 0.72, 0]));
    fine(piece, "chrome", torus(0.009, 0.0025, [0, 0, 1], [0.468, 0.745, 0], 10, 4));
  }
  // ---- the seat: black vinyl over foam, sunk into the plush, a welt round it
  const seat = (g: Geo) => warped(g, ([x, y, z]) => [x, y + 0.035 * Math.cos(x * 4) - 0.06 * (z / 0.14) ** 2, z]);
  part(piece, "leather_black", seat(softBox(-0.24, 0.1, 0.72, 0.775, -0.14, 0.14, { r: 0.07, e: 0.02, steps: 2, corner: 3, crown: 0.012 })));
  fine(piece, "leather_black", seat(band(-0.07, 0, 0.17, 0.14, 0.07, cord(0.002, 0.775, 0.006, 4), 3)));
  // ---- the handlebars, through the neck
  part(piece, "chrome", tubePath([[0.3, 0.86, -0.27], [0.3, 0.86, 0.27]], 0.012, 0.012, 10, 1));
  for (const s of [-1, 1]) {
    const grip: [number, number][] = [[0.016, 0], [0.019, 0.01]];
    for (let k = 0; k < 6; k++) grip.push([0.019, 0.014 + k * 0.016], [0.0175, 0.022 + k * 0.016]);
    grip.push([0.019, 0.11], [0.02, 0.118], [0.012, 0.122], [0, 0.122]);
    part(piece, "car_rubber", orient(lathe(0, 0, grip, 12), [0, 0, s], [0.3, 0.86, s * 0.2]));
    fine(piece, "chrome", orient(lathe(0, 0, [[0.016, 0], [0.021, 0.004], [0.021, 0.012], [0.016, 0.016]], 12), [0, 0, s], [0.3, 0.86, s * 0.185])); // the collar where it leaves the plush
  }
  // ---- the pedals, either side of the belly
  part(piece, "steel", tubePath([[0.04, 0.36, -0.27], [0.04, 0.36, 0.27]], 0.011, 0.011, 8, 1));
  for (const s of [-1, 1]) {
    const crank: V3 = [0.04 + s * 0.05, 0.31, s * 0.27];
    fine(piece, "steel", tubePath([[0.04, 0.36, s * 0.27], crank], 0.01, 0.01, 6, 1));
    part(piece, "car_rubber", softBox(crank[0] - 0.05, crank[0] + 0.05, crank[1] - 0.014, crank[1] + 0.014, s > 0 ? crank[2] : crank[2] - 0.09, s > 0 ? crank[2] + 0.09 : crank[2], { r: 0.008, e: 0.006, steps: 1, corner: 2 }));
    for (let k = 0; k < 4; k++) fine(piece, "steel", softBox(crank[0] - 0.045 + k * 0.03, crank[0] - 0.04 + k * 0.03, crank[1] + 0.013, crank[1] + 0.017, s > 0 ? crank[2] + 0.01 : crank[2] - 0.08, s > 0 ? crank[2] + 0.08 : crank[2] - 0.01, TINY)); // treads
  }
  // ---- the key pod on the neck, behind the head: the key switch, the horn button, the charge light, the sticker
  const pod = (g: Geo) => placed(warped(g, ([x, y, z]) => [x * Math.cos(0.5) - y * Math.sin(0.5), x * Math.sin(0.5) + y * Math.cos(0.5), z]), 0, 0.235, 0.9, 0);
  part(piece, "tv_plastic", pod(softBox(-0.045, 0.045, -0.02, 0.035, -0.07, 0.07, { r: 0.018, e: 0.012, steps: 2, corner: 2 })));
  fine(piece, "chrome", pod(lathe(0.0, -0.035, [[0, 0.035], [0.014, 0.035], [0.014, 0.043], [0.011, 0.046], [0, 0.046]], 12))); // the key switch
  fine(piece, "candy_red", pod(lathe(0.0, 0.03, [[0, 0.035], [0.012, 0.035], [0.012, 0.042], [0.008, 0.047], [0, 0.048]], 12))); // the horn
  const charging = kind === "corgi";
  fine(piece, charging ? "led_red" : "tv_plastic", pod(lathe(0.025, 0.0, [[0, 0.035], [0.005, 0.035], [0.005, 0.04], [0, 0.042]], 8)));
  if (charging) {
    // left charging: the key in, its tag hanging, the charger's lead plugged into the pod and run to the floor
    fine(piece, "chrome", pod(softBox(-0.004, 0.004, 0.046, 0.075, -0.042, -0.028, TINY)));
    fine(piece, "key_tag", pod(softBox(-0.02, 0.02, 0.06, 0.068, -0.075, -0.045, TINY)));
    part(piece, "tv_plastic", tubePath([[0.2, 0.88, 0.07], [0.16, 0.8, 0.2], [0.1, 0.5, 0.26], [0.05, 0.05, 0.3], [-0.2, 0.012, 0.36], [-0.6, 0.012, 0.32]], 0.0045, 0.0045, 5, 4));
  }
  // the sticker on the pod's back (the rider's side): x along the pod's back face, which looks back and up
  {
    const [sw, sh] = [0.06, (0.06 * RIDE_STICKER_PX[1]) / RIDE_STICKER_PX[0]];
    const P = (u: number, v: number): V3 => {
      const [x, y] = [-0.0455, -0.01 + v];
      return [x * Math.cos(0.5) - y * Math.sin(0.5) + 0.235, x * Math.sin(0.5) + y * Math.cos(0.5) + 0.9, u];
    };
    const n: V3 = [-Math.cos(0.5), -Math.sin(0.5), 0];
    pictureQuad(piece, "pic_ride_sticker", rideStickerSvg(), [P(sw / 2, sh + 0.005), P(-sw / 2, sh + 0.005), P(-sw / 2, 0.005), P(sw / 2, 0.005)], n);
  }
  shift(piece, OX);
  return piece;
}

// ---- the big round planter ----------------------------------------------------------------------------------------

// From stairs_center-curved-from-third-floor: a tall grey pot, wider at the top, a deep band round its rim, a broad-leaf
// plant in dark soil. Painted the columns' grey. The plant is the Poly Haven scan, twice (the big one and a smaller turn
// of it, for a fuller pot); a few dead leaves dropped on the soil, a white stone or two.
const CALATHEA_FILE = "scripts/kit/polyhaven/calathea.glb";
const CALATHEA = await (async () => {
  const g = await importedGeo(CALATHEA_FILE);
  // the scan stands where it stood in its file (x near -1): move its foot's middle to the origin
  let [x0, x1, z0, z1, y0] = [Infinity, -Infinity, Infinity, -Infinity, Infinity];
  for (let i = 0; i < g.pos.length; i += 3) {
    x0 = Math.min(x0, g.pos[i]);
    x1 = Math.max(x1, g.pos[i]);
    y0 = Math.min(y0, g.pos[i + 1]);
    z0 = Math.min(z0, g.pos[i + 2]);
    z1 = Math.max(z1, g.pos[i + 2]);
  }
  return placed(g, 0, -(x0 + x1) / 2, -y0, -(z0 + z1) / 2);
})();
const scaled = (g: Geo, s: number) => warped(g, ([x, y, z]) => [x * s, y * s, z * s]);

function planterRound(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.6, hz: 0.6, h: 1.05 }, radius: 0.66, textured: { calathea: CALATHEA_FILE } };
  const top = 0.98;
  // the pot: a shadow gap at the foot, the body flaring up, a reveal, the deep rim band, the lip rolled in
  part(piece, "column", lathe(0, 0, [[0, 0.0], [0.43, 0.0], [0.43, 0.035], [0.455, 0.04], [0.465, 0.06], [0.5, 0.3], [0.535, 0.55], [0.56, 0.76], [0.556, 0.77], [0.556, 0.79], [0.58, 0.795], [0.592, 0.81], [0.596, 0.84], [0.596, 0.94], [0.59, 0.965], [0.575, top], [0.55, top + 0.004], [0.535, top - 0.01], [0.535, 0.9], [0, 0.9]], 48));
  fine(piece, "column", lathe(0, 0, [[0.5975, 0.86], [0.601, 0.866], [0.601, 0.874], [0.5975, 0.88]], 48)); // a bead round the band
  // the soil, heaped a little at the middle and cracked dry, and what lies on it
  const r = rng(404);
  const soilY = 0.905;
  const soil: [number, number][] = [];
  for (let k = 0; k <= 6; k++) soil.push([0.535 * (1 - k / 6), soilY + 0.03 * Math.sin((Math.PI / 2) * (k / 6))]);
  part(piece, "soil", warped(lathe(0, 0, soil, 40), ([x, y, z]) => [x, y + 0.008 * (noise3([x * 14, 0, z * 14]) - 0.5), z]));
  for (let k = 0; k < 4; k++) {
    const [a, d] = [r() * Math.PI * 2, 0.2 + r() * 0.28];
    fine(piece, "stone", ball([Math.cos(a) * d, soilY + 0.012, Math.sin(a) * d], 0.026 + r() * 0.012, 6, [1.2, 0.55, 0.9]));
  }
  for (let k = 0; k < 5; k++) {
    // dead leaves: dry, curled, brown
    const [a, d] = [r() * Math.PI * 2, 0.18 + r() * 0.3];
    const [cx, cz] = [Math.cos(a) * d, Math.sin(a) * d];
    const yaw = r() * Math.PI * 2;
    const leaf = new Geo();
    const L = 0.1 + r() * 0.06;
    const rows: V3[][] = [];
    for (let i = 0; i <= 5; i++) {
      const s = i / 5;
      const w = Math.sin(Math.PI * Math.pow(s, 0.8)) * L * 0.32;
      rows.push([-1, 0, 1].map((t): V3 => [s * L - L / 2, soilY + 0.03 + 0.012 * Math.abs(t) + 0.01 * Math.sin(s * 3), t * w]));
    }
    addTo(leaf, loft(rows, false, [0, soilY - 1, 0]));
    fine(piece, "leather_brown", placed(leaf, yaw, cx, 0, cz));
  }
  // the plant: the scan, big, and a smaller turn of it leaning out the other way
  const p = (piece.parts.calathea = new Geo());
  addTo(p, placed(scaled(CALATHEA, 2.3), 0.4, 0.04, soilY, -0.04));
  addTo(p, placed(scaled(CALATHEA, 1.7), 2.9, -0.18, soilY + 0.01, 0.17));
  return piece;
}

// ---- the LED totem ----------------------------------------------------------------------------------------------

// From stairs_southern-tower-and-elevators-from-ground (the tall screen beside the play area): a portrait LED screen in a
// black steel cabinet on a plinth, a printed panel under the screen. Off at night: the screen a black mirror, the
// standby light on. Its face looks +x, its width along z.
function totemLed(): Piece {
  const [hw, d, H] = [0.58, 0.09, 2.42];
  const piece: Piece = { parts: {}, collider: { hx: 0.3, hz: 0.66, h: H }, radius: 0.75, coarse: {} };
  // the plinth: a black steel box, chamfered, on four levelling feet
  part(piece, "tv_plastic", softBox(-0.28, 0.28, 0.025, 0.14, -0.64, 0.64, { r: 0.02, e: 0.015, steps: 2, corner: 2 }));
  part(piece, "steel", softBox(-0.26, 0.26, 0.14, 0.155, -0.62, 0.62, SMALL));
  for (const x of [-0.2, 0.2]) for (const z of [-0.56, 0.56]) fine(piece, "chrome", lathe(x, z, [[0, 0], [0.03, 0], [0.03, 0.008], [0.008, 0.012], [0.008, 0.025], [0, 0.025]], 12));
  // the cabinet
  part(piece, "tv_plastic", softBox(-d, d, 0.155, H - 0.05, -hw, hw, { r: 0.015, e: 0.012, steps: 2, corner: 2 }));
  part(piece, "alu", softBox(-d - 0.004, d + 0.004, H - 0.05, H, -hw - 0.004, hw + 0.004, { r: 0.02, e: 0.018, steps: 3, corner: 2 })); // the cap
  // the bezel round the screen and the screen itself (dark glass)
  const [s0, s1, sw] = [0.5, H - 0.12, hw - 0.05];
  for (const [y0, y1, z0, z1] of [[s0 - 0.03, s0, -sw - 0.03, sw + 0.03], [s1, s1 + 0.03, -sw - 0.03, sw + 0.03], [s0, s1, -sw - 0.03, -sw], [s0, s1, sw, sw + 0.03]] as const)
    part(piece, "tv_plastic", softBox(d - 0.002, d + 0.012, y0, y1, z0, z1, TINY));
  part(piece, "display", softBox(d - 0.004, d + 0.004, s0, s1, -sw, sw, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  fine(piece, "led_red", orient(lathe(0, 0, [[0, 0], [0.004, 0], [0.004, 0.003], [0, 0.004]], 8), [1, 0, 0], [d + 0.012, s0 - 0.015, sw - 0.02])); // standby
  // the printed panel under the screen, in a thin frame
  const [p0, p1] = [0.2, s0 - 0.05];
  const pw = ((p1 - p0) * LED_PANEL_PX[0]) / LED_PANEL_PX[1] / 2;
  part(piece, "alu", softBox(d - 0.002, d + 0.008, p0 - 0.012, p1 + 0.012, -Math.min(pw, sw) - 0.012, Math.min(pw, sw) + 0.012, TINY));
  const pz = Math.min(pw, sw);
  pictureQuad(piece, "pic_led_panel", ledPanelSvg(), [[d + 0.0085, p1, pz], [d + 0.0085, p1, -pz], [d + 0.0085, p0, -pz], [d + 0.0085, p0, pz]], [1, 0, 0]);
  // the back: louvred vents top and bottom, the service door with two locks, the rating plate
  for (const [y0, n] of [[0.32, 6], [H - 0.42, 6]] as const)
    for (let k = 0; k < n; k++) fine(piece, "steel", softBox(-d - 0.012, -d + 0.002, y0 + k * 0.045, y0 + k * 0.045 + 0.02, -hw + 0.1, hw - 0.1, TINY));
  part(piece, "steel", softBox(-d - 0.006, -d + 0.002, 0.7, H - 0.6, -hw + 0.08, hw - 0.08, SMALL));
  for (const y of [1.1, H - 1.0]) {
    fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.014, 0], [0.014, 0.01], [0.006, 0.012], [0, 0.012]], 10), [-1, 0, 0], [-d - 0.006, y, hw - 0.14]));
    fine(piece, "tv_plastic", softBox(-d - 0.02, -d - 0.016, y - 0.007, y + 0.007, hw - 0.142, hw - 0.138, TINY)); // the keyway
  }
  fine(piece, "sign", softBox(-d - 0.009, -d - 0.006, 0.55, 0.62, -0.1, 0.06, TINY));
  for (const z of [-hw + 0.12, hw - 0.12]) for (const y of [0.74, H - 0.64]) fine(piece, "chrome", orient(boltHead(0.005, false), [-1, 0, 0], [-d - 0.006, y, z]));
  // the power lead: out of the plinth's back, along the floor to a floor box
  fine(piece, "tv_plastic", tubePath([[-0.25, 0.06, 0.3], [-0.32, 0.008, 0.33], [-0.6, 0.006, 0.4], [-0.9, 0.006, 0.38]], 0.006, 0.006, 5, 4));
  part(piece, "chrome", softBox(-1.0, -0.86, 0, 0.008, 0.31, 0.45, TINY));
  return piece;
}

// ---- the backlit poster totem -------------------------------------------------------------------------------------

// From stairs_southern-tower-and-elevators-from-ground (the phone ad beside the screen): a double-sided lightbox, a
// poster each face in a snap frame, on a weighted oval base. Off at night. Faces +x and -x, width along z.
function totemPoster(): Piece {
  const [hw, d, H] = [0.47, 0.055, 2.18];
  const piece: Piece = { parts: {}, collider: { hx: 0.24, hz: 0.52, h: H }, radius: 0.6 };
  // the base: an oval steel plate with a rounded edge, rubber under it, the foot block the box stands in
  part(piece, "steel", warped(lathe(0, 0, [[0, 0.004], [0.5, 0.004], [0.515, 0.012], [0.516, 0.022], [0.505, 0.032], [0.49, 0.036], [0, 0.036]], 36), ([x, y, z]) => [x * 0.44, y, z * 1.02]));
  part(piece, "car_rubber", warped(lathe(0, 0, [[0, 0], [0.49, 0], [0.49, 0.004], [0, 0.004]], 36), ([x, y, z]) => [x * 0.44, y, z * 1.02]));
  part(piece, "alu", softBox(-0.1, 0.1, 0.036, 0.11, -hw + 0.05, hw - 0.05, { r: 0.04, e: 0.02, steps: 2, corner: 2 }));
  // the box and its snap frames: a rounded aluminium profile round each face, mitred at the corners
  part(piece, "alu", softBox(-d, d, 0.11, H, -hw, hw, { r: 0.03, e: 0.02, steps: 3, corner: 2 }));
  const [y0, y1, w] = [0.2, H - 0.08, hw - 0.06];
  for (const s of [-1, 1]) {
    const x = s * (d + 0.001);
    for (const [a, b] of [[[y0 - 0.03, -w - 0.03], [y0, w + 0.03]], [[y1, -w - 0.03], [y1 + 0.03, w + 0.03]], [[y0, -w - 0.03], [y1, -w]], [[y0, w], [y1, w + 0.03]]] as [[number, number], [number, number]][])
      part(piece, "alu", softBox(Math.min(x, x + s * 0.012), Math.max(x, x + s * 0.012), a[0], b[0], a[1], b[1], { r: 0.006, e: 0.005, steps: 2, corner: 1 }));
    for (const [yy, zz] of [[y0 - 0.015, -w - 0.015], [y0 - 0.015, w + 0.015], [y1 + 0.015, -w - 0.015], [y1 + 0.015, w + 0.015]] as const)
      fine(piece, "steel", softBox(Math.min(x, x + s * 0.0125), Math.max(x, x + s * 0.0125), yy - 0.001, yy + 0.001, zz - 0.022, zz + 0.022, TINY)); // the mitre lines
    // the clear cover over the poster, the poster under it
    const px = s * (d + 0.004);
    const doc = s > 0 ? posterPhoneSvg() : posterPlaySvg();
    const name = s > 0 ? "pic_poster_phone" : "pic_poster_play";
    if (s > 0) pictureQuad(piece, name, doc, [[px, y1, w], [px, y1, -w], [px, y0, -w], [px, y0, w]], [1, 0, 0]);
    else pictureQuad(piece, name, doc, [[px, y1, -w], [px, y1, w], [px, y0, w], [px, y0, -w]], [-1, 0, 0]);
    part(piece, "shop_glass", softBox(Math.min(px, px + s * 0.002), Math.max(px, px + s * 0.002), y0, y1, -w, w, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  }
  // the top: a cap with the screws that hold the lamps' tray, the lead out of the foot
  part(piece, "alu", softBox(-d - 0.006, d + 0.006, H - 0.012, H + 0.012, -hw - 0.006, hw + 0.006, { r: 0.02, e: 0.012, steps: 2, corner: 2 }));
  for (const z of [-0.3, 0, 0.3]) fine(piece, "chrome", orient(boltHead(0.005, false), [0, 1, 0], [0, H + 0.012, z]));
  fine(piece, "tv_plastic", tubePath([[0.0, 0.06, hw - 0.04], [0.02, 0.01, hw + 0.05], [0.1, 0.006, hw + 0.4], [0.06, 0.006, hw + 0.8]], 0.005, 0.005, 5, 4));
  return piece;
}

// ---- the PA speaker clamped to a column -------------------------------------------------------------------------

// From stairs_southern-tower-and-elevators-from-ground and atrium_upper-floors-from-center-1/2: a black speaker box on
// a yoke, on an arm from a steel strap clamped round the column (radius 0.3 m, its axis at the origin), aimed out (+x)
// and down at the atrium floor. Its cable runs up the column, clipped. Hangs overhead (no collider).
const COL_R = 0.3;
function columnSpeaker(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.8, hz: 0.3, h: 0.5 }, radius: 0.9, overhead: true };
  const yc = 3.25;
  // the strap clamp: a band round the column, its two ears bolted together at the back
  part(piece, "steel", lathe(0, 0, [[COL_R + 0.001, yc + 0.05], [COL_R + 0.006, yc + 0.052], [COL_R + 0.006, yc + 0.108], [COL_R + 0.001, yc + 0.11]], 40));
  part(piece, "steel", lathe(0, 0, [[COL_R + 0.001, yc - 0.11], [COL_R + 0.006, yc - 0.108], [COL_R + 0.006, yc - 0.052], [COL_R + 0.001, yc - 0.05]], 40));
  for (const y of [yc + 0.08, yc - 0.08]) {
    for (const s of [-1, 1]) fine(piece, "steel", softBox(-COL_R - 0.05, -COL_R + 0.005, y - 0.028, y + 0.028, s * 0.006, s * 0.012, TINY));
    fine(piece, "chrome", orient(lathe(0, 0, [[0, -0.02], [0.005, -0.02], [0.005, 0.02], [0, 0.02]], 8), [0, 0, 1], [-COL_R - 0.03, y, 0]));
    for (const s of [-1, 1]) fine(piece, "chrome", orient(boltHead(0.006), [0, 0, s], [-COL_R - 0.03, y, s * 0.012]));
  }
  // the plate on the column's face and the arm out of it
  part(piece, "steel", softBox(COL_R - 0.004, COL_R + 0.012, yc - 0.13, yc + 0.13, -0.07, 0.07, SMALL));
  for (const y of [yc - 0.1, yc + 0.1]) for (const z of [-0.045, 0.045]) fine(piece, "chrome", orient(boltHead(0.005), [1, 0, 0], [COL_R + 0.012, y, z]));
  part(piece, "steel", softBox(COL_R + 0.012, 0.6, yc - 0.025, yc + 0.025, -0.025, 0.025, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  // the yoke round the box, the box on its pivots, tilted down
  const tilt = 0.32;
  const bx = 0.68;
  const by = yc - 0.16;
  part(piece, "steel", tubePath([[0.6, yc, 0], [0.62, yc + 0.02, 0]], 0.03, 0.03, 10, 1));
  for (const s of [-1, 1]) part(piece, "steel", softBox(bx - 0.03, bx + 0.03, by - 0.04, yc + 0.02, s * 0.19, s * 0.2 + (s > 0 ? 0.006 : -0.006), SMALL));
  part(piece, "steel", softBox(bx - 0.03, bx + 0.03, yc + 0.01, yc + 0.03, -0.2, 0.2, SMALL));
  const box = (g: Geo) => placed(warped(g, ([x, y, z]) => [x * Math.cos(tilt) + y * Math.sin(tilt), -x * Math.sin(tilt) + y * Math.cos(tilt), z]), 0, bx, by, 0);
  // the cabinet: wider at the front, a rounded rear, the grille's frame
  const ring = (x: number, hy: number, hz: number, rr = 0.03): V3[] => {
    const out: V3[] = [];
    for (const [cy, cz, a0] of [[hy - rr, hz - rr, 0], [-hy + rr, hz - rr, Math.PI / 2], [-hy + rr, -hz + rr, Math.PI], [hy - rr, -hz + rr, Math.PI * 1.5]] as const)
      for (let q = 0; q <= 3; q++) {
        const a = a0 + (Math.PI / 2) * (q / 3);
        out.push([x, cy + Math.cos(a) * rr, cz + Math.sin(a) * rr]);
      }
    return out;
  };
  const rings = [ring(-0.14, 0.2, 0.15), ring(-0.1, 0.235, 0.175), ring(0.12, 0.26, 0.18), ring(0.14, 0.26, 0.18)];
  part(piece, "tv_plastic", box(loft(rings, true, [0, 0, 0])));
  part(piece, "tv_plastic", box(cap(rings[0].slice().reverse(), [-1, 0, 0], [-0.14, 0, 0])));
  part(piece, "net_black", box(cap(rings[3], [1, 0, 0], [0.141, 0, 0])));
  // the grille's mesh, pressed into a shallow dome, and its badge
  fine(piece, "net_black", box(warped(softBox(0.13, 0.145, -0.23, 0.23, -0.155, 0.155, TINY), ([x, y, z]) => [x + 0.008 * (1 - (y / 0.23) ** 2) * (1 - (z / 0.155) ** 2), y, z])));
  fine(piece, "chrome", box(softBox(0.152, 0.156, -0.21, -0.19, 0.06, 0.13, TINY)));
  // the pivots' knobs either side
  for (const s of [-1, 1]) fine(piece, "tv_plastic", orient(lathe(0, 0, [[0, 0], [0.028, 0], [0.03, 0.012], [0.022, 0.022], [0, 0.024]], 12), [0, 0, s], [bx, by, s * 0.206]));
  // the cable: out of the box's back, a loop, to the column, up it in clips to the floor above
  const cab = (p: V3[]) => fine(piece, "tv_plastic", tubePath(p, 0.006, 0.006, 5, 4));
  cab([[bx - 0.16, by + 0.06, 0.05], [bx - 0.2, by - 0.1, 0.1], [0.45, yc - 0.12, 0.12], [COL_R + 0.03, yc, 0.11], [COL_R + 0.012, yc + 0.3, 0.1], [COL_R * 0.95, 4.9, COL_R * 0.32]]);
  for (let y = yc + 0.4; y < 4.8; y += 0.45) fine(piece, "steel", softBox(COL_R - 0.004, COL_R + 0.022, y, y + 0.02, 0.085, 0.13, TINY));
  return piece;
}

// ---- the round bin with a domed flap lid ------------------------------------------------------------------------

// From atrium_upper-floors-from-ground (the dark bin by the column): a round bin of dark grey steel, a foot ring, a
// chrome band, a domed lid with a swing flap at its front (+x), the liner's edge showing under the lid.
function binDome(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.23, hz: 0.23, h: 1.02 }, radius: 0.3 };
  part(piece, "steel", lathe(0, 0, [[0, 0.012], [0.19, 0.012], [0.205, 0.03], [0.212, 0.06], [0.212, 0.8], [0.206, 0.81], [0.206, 0.83], [0, 0.83]], 40));
  part(piece, "car_rubber", lathe(0, 0, [[0.17, 0], [0.198, 0], [0.205, 0.008], [0.2, 0.014], [0.17, 0.014]], 40));
  part(piece, "chrome", lathe(0, 0, [[0.2125, 0.44], [0.216, 0.445], [0.216, 0.495], [0.2125, 0.5]], 40));
  fine(piece, "steel", lathe(0, 0, [[0.212, 0.08], [0.215, 0.085], [0.215, 0.1], [0.212, 0.105]], 40)); // a rolled bead near the foot
  fine(piece, "tv_plastic", lathe(0, 0, [[0.205, 0.81], [0.213, 0.825], [0.209, 0.845], [0.204, 0.84]], 40)); // the liner's edge
  // the lid: a rim, the dome, the swing flap at its front: a patch of the dome's own shell, hinged at its top, pushed
  // in a little at the bottom, a dark gap round it
  const dome: [number, number][] = [[0.216, 0.83], [0.222, 0.84], [0.222, 0.86], [0.2, 0.87], [0.17, 0.93], [0.12, 0.975], [0.06, 0.995], [0, 1.0]];
  part(piece, "steel", lathe(0, 0, dome, 40));
  const domeR = (y: number) => {
    for (let k = 3; k < dome.length - 1; k++) {
      const [[r0, y0], [r1, y1]] = [dome[k], dome[k + 1]];
      if (y >= y0 && y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
    return 0.2;
  };
  const patch = (a0: number, a1: number, y0: number, y1: number, out: number, push: number) => {
    const rows: V3[][] = [];
    for (let i = 0; i <= 6; i++) {
      const y = y0 + ((y1 - y0) * i) / 6;
      const sink = push * (1 - i / 6); // the flap swings in at the bottom, from its hinge at the top
      rows.push(Array.from({ length: 9 }, (_, j): V3 => {
        const a = a0 + ((a1 - a0) * j) / 8;
        const rr = domeR(y) + out - sink;
        return [Math.cos(a) * rr, y, Math.sin(a) * rr];
      }));
    }
    return loft(rows, false, [0, 0.8, 0]);
  };
  part(piece, "tv_plastic", patch(-0.56, 0.56, 0.872, 0.962, 0.0015, 0)); // the gap round it
  part(piece, "steel", patch(-0.5, 0.5, 0.878, 0.956, 0.003, 0.012)); // the flap
  fine(piece, "chrome", tubePath(Array.from({ length: 7 }, (_, j): V3 => {
    const a = -0.5 + j / 6;
    return [Math.cos(a) * (domeR(0.958) + 0.005), 0.958, Math.sin(a) * (domeR(0.958) + 0.005)];
  }), 0.0035, 0.0035, 6, 2)); // its hinge pin
  return piece;
}

// ---- the promo stand: the deflated mascot, the feather flag, the PA on its tripod, the bench ----------------------

// From atrium_third-floor-looking-down: by a bridge column, a juice brand's stand (all invented: "Naranjín"). At night
// the mascot's blower is off and it lies slumped in a heap against the column, strapped to it; its head fallen
// forward, one arm out on the floor. The column is at local (-COL_D, 0): the stand is placed that far from it.
const COL_D = 0.95;
function promoMascot(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.62, hz: 0.7, h: 0.75 }, radius: 0.8, refine: 0.3 };
  const O = "pvc_orange";
  const Wh = "pvc_white";
  // the heap of slack vinyl: lumps of the body and legs, creased, a white belt band across it
  const heap = (x: number, z: number) => {
    const body = 0.42 * Math.exp(-((x + 0.12) ** 2 / 0.2 + z ** 2 / 0.24)) + 0.12 * Math.exp(-((x - 0.15) ** 2 / 0.05 + (z + 0.05) ** 2 / 0.08));
    const legs = Math.max(0.13 * Math.exp(-((x - 0.3) ** 2 / 0.03 + (z - 0.3) ** 2 / 0.02)), 0.12 * Math.exp(-((x - 0.25) ** 2 / 0.03 + (z + 0.33) ** 2 / 0.025)));
    const crease = 0.03 * Math.sin(x * 21 + z * 9) * Math.sin(z * 17 - x * 5) + 0.025 * (noise3([x * 6, 0, z * 6]) - 0.5);
    return Math.max(body, legs) + crease * Math.min(1, (body + legs) * 6);
  };
  const N = 30;
  const [x0, x1, z0, z1] = [-0.62, 0.62, -0.66, 0.66];
  const pts: V3[][] = [];
  for (let i = 0; i <= N; i++)
    pts.push(Array.from({ length: N + 1 }, (_, j): V3 => {
      const [x, z] = [x0 + ((x1 - x0) * i) / N, z0 + ((z1 - z0) * j) / N];
      return [x, 0.004 + heap(x, z), z];
    }));
  const geos: Record<string, Geo> = {};
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const q = [pts[i][j], pts[i + 1][j], pts[i + 1][j + 1], pts[i][j + 1]];
      if (Math.max(...q.map((p) => p[1])) < 0.009) continue;
      const [mx, mz] = [(q[0][0] + q[2][0]) / 2, (q[0][2] + q[2][2]) / 2];
      const m = Math.abs(mx - 0.08 - 0.12 * mz) < 0.045 ? Wh : O;
      const n = q.map(([x, , z]): V3 => unit([-(heap(x + 0.01, z) - heap(x - 0.01, z)) / 0.02, 1, -(heap(x, z + 0.01) - heap(x, z - 0.01)) / 0.02]));
      quadD((geos[m] ??= new Geo()), q, n);
    }
  for (const [m, g] of Object.entries(geos)) part(piece, m, g);
  // the head, fallen back against the column: a big crumpled ball, its white face looking up and out
  const hc: V3 = [-0.22, 0.6, 0.06];
  const hf = frame([0.62, 0.75, 0.2], [1, 0, 0]);
  blob(piece, {
    c: hc, r: [0.26, 0.3, 0.28], f: hf, rows: 16, around: 22, bump: 0.07,
    mat: (d) => (dot(d, hf.x) > 0.45 ? Wh : O),
  });
  const face = (u: number, v: number): V3 => {
    const dir = unit(add(add(mul(hf.x, 1), mul(hf.y, v)), mul(hf.z, u)));
    return add(hc, mul(dir, 0.27));
  };
  // (the face's up is -hf.y: toward the column)
  for (const u of [-0.32, 0.32]) part(piece, "tv_plastic", orient(warped(lathe(0, 0, [[0, 0], [0.045, 0], [0.045, 0.008], [0, 0.012]], 14), ([x, y, z]) => [x * 0.75, y, z]), unit(add(hf.x, mul(hf.y, 0.25))), face(u, -0.25)));
  part(piece, "tv_plastic", tubePath([-0.3, -0.15, 0, 0.15, 0.3].map((u) => face(u, 0.12 + 0.2 * (1 - (u / 0.3) ** 2))), 0.013, 0.013, 6, 3)); // the smile
  // one arm out on the floor, its white glove open
  part(piece, O, tubePath([[0.1, 0.28, 0.42], [0.35, 0.14, 0.55], [0.62, 0.06, 0.6]], 0.085, 0.065, 12, 5));
  blob(piece, { c: [0.72, 0.05, 0.62], r: [0.11, 0.05, 0.1], f: frame([1, -0.05, 0.2]), rows: 10, around: 14, bump: 0.05, mat: solid(Wh) }); // the glove
  for (let k = 0; k < 3; k++) blob(piece, { c: [0.83, 0.035, 0.57 + k * 0.05], r: [0.05, 0.03, 0.025], f: frame([1, 0, 0.1 * (k - 1)]), rows: 6, around: 8, mat: solid(Wh), small: true }); // its fingers
  blob(piece, { c: [0.7, 0.04, 0.73], r: [0.045, 0.03, 0.03], f: frame([0.3, 0, 1]), rows: 6, around: 8, mat: solid(Wh), small: true }); // and thumb
  // the blower at its back: a blue drum fan on a frame, its wire guard, the hose into the heap, the lead to the floor
  const bl: V3 = [-0.42, 0, -0.5];
  part(piece, "kiosk_blue", orient(lathe(0, 0, [[0, -0.09], [0.15, -0.09], [0.16, -0.08], [0.16, 0.08], [0.15, 0.09], [0, 0.09]], 20), [0, 0, 1], add(bl, [0, 0.2, 0])));
  for (let k = -3; k <= 3; k++) fine(piece, "chrome", tubePath([add(bl, [k * 0.04, 0.2 - Math.sqrt(0.0225 - (k * 0.04) ** 2), -0.095]), add(bl, [k * 0.04, 0.2 + Math.sqrt(0.0225 - (k * 0.04) ** 2), -0.095])], 0.0025, 0.0025, 4, 1));
  fine(piece, "chrome", torus(0.15, 0.004, [0, 0, 1], add(bl, [0, 0.2, -0.095]), 20, 4));
  for (const s of [-1, 1]) part(piece, "steel", tubePath([add(bl, [s * 0.13, 0.02, -0.06]), add(bl, [s * 0.14, 0.1, -0.06]), add(bl, [s * 0.14, 0.1, 0.06]), add(bl, [s * 0.13, 0.02, 0.06])], 0.012, 0.012, 6, 2));
  fine(piece, "steel", tubePath([add(bl, [-0.1, 0.36, 0]), add(bl, [0, 0.39, 0]), add(bl, [0.1, 0.36, 0])], 0.01, 0.01, 6, 3)); // the handle
  part(piece, O, tubePath([add(bl, [0, 0.2, 0.09]), add(bl, [0.05, 0.15, 0.25]), [-0.2, 0.12, -0.18]], 0.09, 0.1, 12, 5));
  fine(piece, "tv_plastic", tubePath([add(bl, [0.12, 0.12, 0]), add(bl, [0.25, 0.01, -0.06]), [0.1, 0.006, -0.68], [0.5, 0.006, -0.68]], 0.005, 0.005, 5, 4));
  // the strap: from a D-ring on the heap round the column and back, its ratchet buckle
  const ry = 0.32;
  const loop: V3[] = [];
  for (let k = 0; k <= 16; k++) {
    const a = (-0.42 + (k / 16) * 0.84) * Math.PI * 2 + Math.PI;
    loop.push([-COL_D + Math.cos(a) * (COL_R + 0.006), ry + 0.02, Math.sin(a) * (COL_R + 0.006)]);
  }
  fine(piece, "cloth_yellow", tubePath([[-0.3, 0.3, -0.18], loop[0]], 0.012, 0.012, 4, 1));
  fine(piece, "cloth_yellow", tubePath(loop, 0.012, 0.012, 4, 1));
  fine(piece, "cloth_yellow", tubePath([loop[loop.length - 1], [-0.3, 0.3, 0.18]], 0.012, 0.012, 4, 1));
  fine(piece, "steel", softBox(-0.36, -0.28, 0.26, 0.33, -0.05, 0.05, SMALL)); // the ratchet
  return piece;
}

/** The feather flag: a printed sail on a bent fibreglass pole, a cross base with a water weight on it. The sail runs
 *  out from the pole toward -z; both faces printed. Stands at the origin. */
function promoFlag(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.3, hz: 0.3, h: 2.9 }, radius: 0.45 };
  // the cross base: four flat bars, rubber caps, the socket, a black water ring on it
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const end: V3 = [Math.cos(a) * 0.36, 0.018, Math.sin(a) * 0.36];
    part(piece, "steel", tubePath([[0, 0.03, 0], end], 0.016, 0.014, 6, 1));
    fine(piece, "car_rubber", ball(end, 0.022, 6, [1, 0.8, 1]));
  }
  part(piece, "steel", lathe(0, 0, [[0.03, 0.0], [0.03, 0.2], [0.022, 0.22], [0.016, 0.22]], 12));
  part(piece, "tv_plastic", lathe(0, 0, [[0.04, 0.03], [0.2, 0.03], [0.24, 0.05], [0.25, 0.09], [0.23, 0.12], [0.19, 0.13], [0.06, 0.13], [0.04, 0.12]], 24));
  fine(piece, "steel", orient(lathe(0, 0, [[0, 0], [0.015, 0], [0.015, 0.012], [0, 0.014]], 8), [0, 1, 0], [0.16, 0.13, 0.04])); // the ring's filler cap
  // the pole: a straight alloy foot, then fibreglass bending over toward -z
  const pole = (t: number): V3 => (t < 0.35 ? [0, 0.2 + t * (1.2 - 0.2) / 0.35, 0] : ((): V3 => {
    const u = (t - 0.35) / 0.65;
    return [0, 1.2 + 1.55 * Math.sin(u * Math.PI * 0.48), -0.62 * u ** 2.2];
  })());
  const path = Array.from({ length: 21 }, (_, k) => pole(k / 20));
  part(piece, "steel", tubePath(path.slice(0, 8), 0.012, 0.01, 8, 2));
  part(piece, "tv_plastic", tubePath(path.slice(7), 0.009, 0.006, 6, 2));
  // the sail: feather-shaped, its straight side sewn round the pole, swelling in the still air a little
  const R = 18;
  const C = 6;
  const s0 = 0.28;
  const rows: { p: V3; side: V3 }[] = [];
  for (let i = 0; i <= R; i++) {
    const t = s0 + ((1 - s0) * i) / R;
    const p = pole(t);
    const q = pole(Math.min(1, t + 0.01));
    const tan = unit(sub(q, pole(Math.max(0, t - 0.01))));
    rows.push({ p, side: unit(cross(tan, [1, 0, 0])) });
  }
  const width = (i: number) => {
    const u = i / R;
    return 0.7 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.95) * 0.5 + 0.2), 0.6) * (u > 0.75 ? Math.sqrt(Math.max(0, 1 - ((u - 0.75) / 0.25) ** 2)) : 1);
  };
  for (const face of [1, -1]) {
    const g = new Geo();
    g.uv = [];
    const P = (i: number, j: number): V3 => {
      const { p, side } = rows[i];
      const t = j / C;
      return add(add(p, mul(side, width(i) * t + 0.012)), [face * 0.0015 + 0.035 * Math.sin(Math.PI * t) * Math.sin((i / R) * 4 + 0.6), 0, 0]);
    };
    for (let i = 0; i < R; i++)
      for (let j = 0; j < C; j++) {
        const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
        const n: V3 = [face, 0, 0];
        const uv: [number, number][] = [[i / R, j / C], [(i + 1) / R, j / C], [(i + 1) / R, (j + 1) / C], [i / R, (j + 1) / C]].map(([u, v]) => [u, face > 0 ? v : 1 - v]) as [number, number][];
        g.quadN(q[0], q[1], q[2], q[3], n, n, n, n, uv);
      }
    addTo((piece.parts.pic_flag ??= new Geo()), g);
  }
  (piece.images ??= {}).pic_flag = flagSvg();
  // the sleeve's hem down the pole, and the cord tied off at the foot of the sail
  part(piece, "cloth_white", tubePath(path.slice(6), 0.016, 0.012, 8, 2));
  fine(piece, "cloth_black", tubePath([pole(s0), add(pole(s0), [0.02, -0.08, 0.01]), [0.01, 0.9, 0.0]], 0.003, 0.003, 4, 3));
  return piece;
}

/** A PA speaker on a tripod stand, aimed +x: three legs with rubber feet, a telescoping post with its knob and pin,
 *  the cabinet (a handle on top, the grille, the input panel at the back), the lead coiled on the floor. */
function promoSpeaker(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.42, hz: 0.42, h: 2.0 }, radius: 0.55 };
  const hub = 0.62;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.3;
    const foot: V3 = [Math.cos(a) * 0.48, 0.02, Math.sin(a) * 0.48];
    part(piece, "tv_plastic", tubePath([[Math.cos(a) * 0.03, hub, Math.sin(a) * 0.03], foot], 0.013, 0.013, 8, 1));
    part(piece, "car_rubber", ball([foot[0], 0.018, foot[2]], 0.022, 6, [1.2, 0.8, 1.2]));
    fine(piece, "tv_plastic", tubePath([[Math.cos(a) * 0.03, hub - 0.3, Math.sin(a) * 0.03], [Math.cos(a) * 0.22, hub - 0.27, Math.sin(a) * 0.22]], 0.008, 0.008, 6, 1)); // the brace
  }
  part(piece, "tv_plastic", lathe(0, 0, [[0.03, hub - 0.35], [0.04, hub - 0.33], [0.04, hub + 0.05], [0.025, hub + 0.07]], 12)); // the hub
  part(piece, "tv_plastic", lathe(0, 0, [[0.019, hub], [0.019, 1.25], [0.024, 1.26], [0.024, 1.3], [0.015, 1.31]], 12));
  part(piece, "steel", lathe(0, 0, [[0.014, 1.3], [0.014, 1.5], [0.018, 1.51], [0.018, 1.55]], 12));
  fine(piece, "tv_plastic", tubePath([[0.024, 1.28, 0], [0.07, 1.28, 0]], 0.006, 0.006, 6, 1)); // the locking knob
  fine(piece, "tv_plastic", orient(lathe(0, 0, [[0, 0], [0.016, 0], [0.018, 0.015], [0.016, 0.03], [0, 0.03]], 10), [1, 0, 0], [0.07, 1.28, 0]));
  fine(piece, "chrome", tubePath([[0, 1.36, -0.03], [0, 1.36, 0.03]], 0.003, 0.003, 4, 1)); // the safety pin
  // the cabinet: a rounded box, narrower at the back
  const y0 = 1.55;
  const ring = (x: number, hy: number, hz: number, rr: number): V3[] => {
    const out: V3[] = [];
    for (const [cy, cz, a0] of [[hy - rr, hz - rr, 0], [-hy + rr, hz - rr, Math.PI / 2], [-hy + rr, -hz + rr, Math.PI], [hy - rr, -hz + rr, Math.PI * 1.5]] as const)
      for (let q = 0; q <= 3; q++) {
        const a = a0 + (Math.PI / 2) * (q / 3);
        out.push([x, y0 + 0.28 + cy + Math.cos(a) * rr, cz + Math.sin(a) * rr]);
      }
    return out;
  };
  const rings = [ring(-0.15, 0.24, 0.13, 0.05), ring(-0.12, 0.27, 0.16, 0.05), ring(0.13, 0.28, 0.185, 0.04), ring(0.15, 0.275, 0.18, 0.035)];
  part(piece, "tv_plastic", loft(rings, true, [0, y0 + 0.28, 0]));
  part(piece, "tv_plastic", cap(rings[0].slice().reverse(), [-1, 0, 0], [-0.15, y0 + 0.28, 0]));
  part(piece, "net_black", cap(rings[3], [1, 0, 0], [0.151, y0 + 0.28, 0]));
  fine(piece, "net_black", warped(softBox(0.14, 0.152, y0 + 0.03, y0 + 0.53, -0.16, 0.16, TINY), ([x, y, z]) => [x + 0.01 * (1 - ((y - y0 - 0.28) / 0.25) ** 2) * (1 - (z / 0.16) ** 2), y, z]));
  fine(piece, "chrome", softBox(0.158, 0.162, y0 + 0.06, y0 + 0.085, -0.06, 0.06, TINY)); // the badge
  part(piece, "tv_plastic", lathe(0, 0, [[0.034, y0 - 0.01], [0.034, y0 + 0.012], [0.028, y0 + 0.02], [0, y0 + 0.02]], 12)); // the pole cup
  // the handle in a recess on top
  fine(piece, "tv_plastic", tubePath([[-0.05, y0 + 0.555, -0.08], [-0.03, y0 + 0.6, -0.06], [-0.03, y0 + 0.6, 0.06], [-0.05, y0 + 0.555, 0.08]], 0.014, 0.014, 6, 3));
  // the back: the input panel with its jacks and switch, the power light (off)
  fine(piece, "steel", softBox(-0.156, -0.148, y0 + 0.08, y0 + 0.3, -0.09, 0.09, TINY));
  for (const z of [-0.05, 0, 0.05]) fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.011, 0], [0.011, 0.01], [0.007, 0.012], [0, 0.012]], 10), [-1, 0, 0], [-0.156, y0 + 0.24, z]));
  fine(piece, "tv_plastic", softBox(-0.165, -0.156, y0 + 0.12, y0 + 0.15, -0.07, -0.04, TINY));
  fine(piece, "tv_plastic", orient(lathe(0, 0, [[0, 0], [0.004, 0], [0, 0.004]], 8), [-1, 0, 0], [-0.156, y0 + 0.13, 0.05]));
  // the lead: down the post, round the hub, a loose coil on the floor
  const coil: V3[] = [];
  for (let k = 0; k <= 20; k++) {
    const a = (k / 20) * Math.PI * 3.6;
    coil.push([-0.35 + Math.cos(a) * (0.16 + k * 0.004), 0.006 + 0.004 * (k % 2), 0.32 + Math.sin(a) * (0.13 + k * 0.003)]);
  }
  fine(piece, "tv_plastic", tubePath([[-0.16, y0 + 0.2, 0.05], [-0.06, y0 - 0.1, 0.04], [-0.03, 1.0, 0.03], [-0.04, hub - 0.1, 0.05], [-0.15, 0.2, 0.2], [-0.25, 0.006, 0.3], ...coil], 0.0055, 0.0055, 5, 3));
  return piece;
}

/** The promo stand's bench: a grey upholstered box seat, buttoned, piped round its top and foot, on a black plinth. */
function promoBench(): Piece {
  const [hx, hz, H] = [0.6, 0.24, 0.44];
  const piece: Piece = { parts: {}, collider: { hx, hz, h: H }, radius: 0.66, refine: 0.25 };
  part(piece, "tv_plastic", softBox(-hx + 0.03, hx - 0.03, 0.0, 0.05, -hz + 0.03, hz - 0.03, SMALL));
  part(piece, "cloth_grey", softBox(-hx, hx, 0.05, H - 0.02, -hz, hz, { r: 0.04, e: 0.03, steps: 3, corner: 2 }));
  for (const y of [H - 0.022, 0.06]) part(piece, "cloth_grey", band(0, 0, hx - 0.002, hz - 0.002, 0.04, cord(0.0015, y, 0.0055, 4), 2));
  // the top: puffed between the buttons, each button pulling a dimple into it
  const buttons: [number, number][] = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) buttons.push([-hx + 0.12 + i * 0.24, -0.08 + j * 0.16]);
  const top = (x: number, z: number) => {
    const edge = Math.max(0, 1 - (Math.abs(x) / (hx - 0.01)) ** 10) * Math.max(0, 1 - (Math.abs(z) / (hz - 0.01)) ** 6);
    let dimple = 0;
    for (const [bx, bz] of buttons) dimple = Math.max(dimple, Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / 0.0012));
    return H - 0.024 + 0.03 * edge - 0.022 * dimple * edge;
  };
  const [NX, NZ] = [60, 24];
  const g = new Geo();
  const P = (i: number, j: number): V3 => {
    const [x, z] = [-hx + 0.012 + ((2 * hx - 0.024) * i) / NX, -hz + 0.012 + ((2 * hz - 0.024) * j) / NZ];
    return [x, top(x, z), z];
  };
  const N = (i: number, j: number): V3 => {
    const [x, , z] = P(i, j);
    return unit([-(top(x + 0.004, z) - top(x - 0.004, z)) / 0.008, 1, -(top(x, z + 0.004) - top(x, z - 0.004)) / 0.008]);
  };
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) quadD(g, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], [N(i, j), N(i + 1, j), N(i + 1, j + 1), N(i, j + 1)]);
  part(piece, "cloth_grey", g);
  for (const [x, z] of buttons) fine(piece, "cloth_grey", lathe(x, z, [[0, top(x, z) - 0.002], [0.013, top(x, z) - 0.002], [0.015, top(x, z) + 0.002], [0.011, top(x, z) + 0.007], [0, top(x, z) + 0.008]], 10));
  // the seams down the long faces, where the panels join
  for (const s of [-1, 1]) for (const x of [-0.2, 0.2]) fine(piece, "cloth_grey", tubePath([[x, 0.08, s * (hz + 0.001)], [x, H - 0.05, s * (hz + 0.001)]], 0.003, 0.003, 4, 1));
  for (const x of [-hx + 0.08, hx - 0.08]) for (const z of [-hz + 0.08, hz - 0.08]) fine(piece, "chrome", lathe(x, z, [[0, 0], [0.02, 0], [0.02, 0.006], [0, 0.006]], 10));
  return piece;
}

export const ATRIUM_FLOOR_PIECES: Record<string, () => Piece> = {
  rideon_husky: () => rideOn("husky"),
  rideon_corgi: () => rideOn("corgi"),
  rideon_fox: () => rideOn("fox"),
  rideon_lion: () => rideOn("lion"),
  planter_round: planterRound,
  totem_led: totemLed,
  totem_poster: totemPoster,
  column_speaker: columnSpeaker,
  bin_dome: binDome,
  promo_mascot: promoMascot,
  promo_flag: promoFlag,
  promo_speaker: promoSpeaker,
  promo_bench: promoBench,
};
