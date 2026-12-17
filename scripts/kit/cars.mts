// The garage's parked cars, as kit pieces (car_<type>.glb): the kinds in the reference photos (reference/photos/garage_*.jpg):
// a small hatchback, a compact sedan, a compact crossover with black cladding, a big boxy 4x4 with its spare wheel on
// the back door, an old compact pickup with chrome bumpers and a pipe rack over its bed, and the recurring minivan.
// Sizes and plate places are shared with the game (src/engine/garage-cars.ts).
//
// A body is one smooth loft: a cross-section ring (22 points: sills, a slight bulge to the shoulder, the belt line,
// the glasshouse leaning in to the roof) at each station along the car, its heights read off three side-profile
// curves (the roof and hood line, the belt line, the sills), its plan rounded at the corners. The wheel arches lift
// the lower ring. Everything that lies on the body (glass and its black seals, cladding, shut lines) is a patch cut
// from the same surface and set a few millimetres off it, so it follows every curve. The paint is one material that
// the game tints per car (garage-view.ts); wear is baked like every kit piece (scripts/kit/wear.mts).
// Frame: nose along +x, y up, z across (the two sides are mirror images).
import { Geo, type V3, addTo } from "../blockout/geo.mts";
import { cap, loft, oriented, placed, softBox, tubePath, turned, warped } from "./soft.mts";
import { CAR_TYPES, type CarType } from "../../src/engine/garage-cars.ts";
import type { Piece } from "./pieces.mts";

type Pt = [number, number];

interface Spec {
  type: CarType;
  /** The body's ends (x of the tail and the nose); the plan's width is the type's. */
  x0: number;
  x1: number;
  /** Side profile, tail to nose: the roof and hood line, the belt line (the top of the doors), the sills and bumpers. */
  top: Pt[];
  belt: Pt[];
  bottom: Pt[];
  /** The roof's half width as a share of the body's (how much the glasshouse leans in). */
  roofIn: number;
  /** Plan corner radius at the nose and the tail. */
  cornerF: number;
  cornerR: number;
  /** Axle x positions, tyre radius and width, and the rim's radius. */
  wheels: [number, number];
  tyreR: number;
  tyreW: number;
  rimR: number;
  /** Alloy rims with five spokes, or pressed steel ones with slots and a hubcap. */
  steel?: boolean;
  /** The windscreen (from its foot to its top) and the back window (from its top to its foot), x. */
  screen: Pt;
  back: Pt;
  /** Side windows, each [front x, rear x]. */
  panes: Pt[];
  /** Vertical shut lines (door edges), x, and the door handles, x. */
  shuts: number[];
  handles: number[];
  /** Black plastic cladding along the sills and round the arches (crossovers). */
  cladding?: boolean;
  /** Roof rails: "black" or "silver". */
  rails?: "black" | "silver";
  /** Headlamps and tail lamps: centre height, height, width across (z), and how far round the corner they wrap. */
  head: { y: number; h: number; w: number };
  tail: { y: number; h: number; w: number };
  /** The grille's band on the front face (y range) and its half width. */
  grille: { y0: number; y1: number; hw: number };
  /** Chrome bumpers (old cars) instead of body-coloured ones. */
  chromeBumpers?: boolean;
  /** The nose and the tail bowed in plan (m, at the corners) and raked back (m per m of height, about the plate's height). */
  bow: [front: number, rear: number];
  rake: [front: number, rear: number];
}

const L = (t: CarType) => CAR_TYPES[t].l;

const SPECS: Record<CarType, Spec> = {
  // a small five-door hatchback (the photos' Picanto): short nose, upright tail, big glass
  hatch: {
    type: "hatch",
    bow: [0.09, 0.05],
    rake: [0.1, 0.05],
    x0: -L("hatch") / 2,
    x1: L("hatch") / 2,
    top: [[-1.8, 0.92], [-1.77, 1.12], [-1.7, 1.33], [-1.6, 1.44], [-1.25, 1.49], [0.22, 1.48], [0.5, 1.28], [0.82, 1.0], [1.3, 0.88], [1.66, 0.8], [1.8, 0.66]],
    belt: [[-1.8, 0.92], [-1.74, 0.98], [-1.5, 1.0], [0.82, 0.95], [1.3, 0.88], [1.66, 0.8], [1.8, 0.66]],
    bottom: [[-1.8, 0.38], [-1.68, 0.27], [-1.4, 0.2], [1.3, 0.19], [1.66, 0.25], [1.8, 0.34]],
    roofIn: 0.8,
    cornerF: 0.4,
    cornerR: 0.24,
    wheels: [-1.17, 1.22],
    tyreR: 0.28,
    tyreW: 0.17,
    rimR: 0.18,
    screen: [0.8, 0.26],
    back: [-1.62, -1.75],
    panes: [[0.74, 0.0], [-0.06, -0.74], [-0.8, -1.48]],
    shuts: [0.86, -0.02, -0.82],
    handles: [-0.2, -0.95],
    head: { y: 0.74, h: 0.13, w: 0.3 },
    tail: { y: 0.92, h: 0.2, w: 0.2 },
    grille: { y0: 0.42, y1: 0.6, hw: 0.36 },
  },
  // a compact sedan (the photos' Accent): a three-box shape, the trunk lid level with the belt
  sedan: {
    type: "sedan",
    bow: [0.11, 0.07],
    rake: [0.14, 0.1],
    x0: -L("sedan") / 2,
    x1: L("sedan") / 2,
    top: [[-2.19, 0.84], [-2.1, 0.94], [-1.75, 0.99], [-1.25, 1.01], [-0.95, 1.2], [-0.55, 1.42], [0.3, 1.46], [0.62, 1.26], [0.98, 0.98], [1.6, 0.86], [2.05, 0.74], [2.19, 0.6]],
    belt: [[-2.19, 0.84], [-2.1, 0.94], [-1.75, 0.99], [-1.25, 1.0], [0.98, 0.95], [1.6, 0.86], [2.05, 0.74], [2.19, 0.6]],
    bottom: [[-2.19, 0.36], [-1.98, 0.25], [-1.6, 0.2], [1.6, 0.18], [2.0, 0.24], [2.19, 0.32]],
    roofIn: 0.78,
    cornerF: 0.46,
    cornerR: 0.3,
    wheels: [-1.33, 1.27],
    tyreR: 0.3,
    tyreW: 0.19,
    rimR: 0.19,
    screen: [0.95, 0.34],
    back: [-0.58, -1.2],
    panes: [[0.86, 0.04], [-0.03, -0.72], [-0.78, -1.08]],
    shuts: [0.94, 0.0, -0.84],
    handles: [-0.18, -1.0],
    head: { y: 0.71, h: 0.12, w: 0.34 },
    tail: { y: 0.86, h: 0.13, w: 0.34 },
    grille: { y0: 0.44, y1: 0.6, hw: 0.4 },
  },
  // a compact crossover (the photos' Raize and CR-V): high sills, black cladding round the arches, roof rails
  suv: {
    type: "suv",
    bow: [0.1, 0.06],
    rake: [0.12, 0.05],
    x0: -L("suv") / 2,
    x1: L("suv") / 2,
    top: [[-2.1, 0.98], [-2.06, 1.22], [-1.98, 1.44], [-1.82, 1.58], [-1.4, 1.62], [0.36, 1.6], [0.66, 1.36], [0.96, 1.08], [1.6, 0.98], [2.0, 0.88], [2.1, 0.74]],
    belt: [[-2.1, 0.98], [-1.98, 1.06], [-1.4, 1.08], [0.96, 1.03], [1.6, 0.98], [2.0, 0.88], [2.1, 0.74]],
    bottom: [[-2.1, 0.44], [-1.92, 0.3], [-1.5, 0.24], [1.5, 0.23], [1.92, 0.3], [2.1, 0.42]],
    roofIn: 0.8,
    cornerF: 0.44,
    cornerR: 0.3,
    wheels: [-1.28, 1.3],
    tyreR: 0.33,
    tyreW: 0.21,
    rimR: 0.21,
    screen: [0.92, 0.4],
    back: [-1.84, -2.0],
    panes: [[0.84, 0.06], [0.0, -0.8], [-0.86, -1.66]],
    shuts: [0.92, 0.02, -0.86],
    handles: [-0.16, -1.02],
    cladding: true,
    rails: "black",
    head: { y: 0.86, h: 0.1, w: 0.38 },
    tail: { y: 1.05, h: 0.16, w: 0.26 },
    grille: { y0: 0.5, y1: 0.76, hw: 0.42 },
  },
  // a big old 4x4 (the photos' Montero): boxy, upright, tall glass, silver rails, the spare wheel on the back door
  "4x4": {
    type: "4x4",
    bow: [0.05, 0.03],
    rake: [0.04, 0.0],
    x0: -L("4x4") / 2 + 0.2,
    x1: L("4x4") / 2,
    top: [[-2.175, 1.1], [-2.16, 1.5], [-2.12, 1.76], [-2.0, 1.84], [0.62, 1.85], [0.86, 1.52], [1.14, 1.18], [1.9, 1.08], [2.3, 0.98], [2.375, 0.84]],
    belt: [[-2.175, 1.1], [-2.12, 1.15], [1.14, 1.13], [1.9, 1.08], [2.3, 0.98], [2.375, 0.84]],
    bottom: [[-2.175, 0.5], [-2.02, 0.37], [-1.7, 0.31], [1.6, 0.3], [2.1, 0.38], [2.375, 0.47]],
    roofIn: 0.87,
    cornerF: 0.22,
    cornerR: 0.18,
    wheels: [-1.36, 1.38],
    tyreR: 0.37,
    tyreW: 0.25,
    rimR: 0.21,
    screen: [1.1, 0.64],
    back: [-2.02, -2.15],
    panes: [[1.02, 0.24], [0.16, -0.72], [-0.8, -1.96]],
    shuts: [1.1, 0.2, -0.76],
    handles: [0.0, -0.96],
    cladding: true,
    rails: "silver",
    head: { y: 0.92, h: 0.15, w: 0.34 },
    tail: { y: 0.8, h: 0.22, w: 0.12 },
    grille: { y0: 0.64, y1: 0.9, hw: 0.5 },
  },
  // an old compact pickup (the photos' white Hilux): a single cab, a bed open on top, chrome bumpers, steel wheels
  pickup: {
    type: "pickup",
    bow: [0.04, 0.01],
    rake: [0.03, 0.0],
    x0: -L("pickup") / 2,
    x1: L("pickup") / 2,
    top: [[-2.25, 0.6], [-0.3, 0.6], [-0.299, 1.48], [-0.24, 1.58], [-0.12, 1.62], [0.42, 1.62], [0.7, 1.36], [0.98, 1.1], [1.7, 1.0], [2.18, 0.94], [2.25, 0.8]],
    belt: [[-2.25, 0.98], [-0.3, 0.98], [-0.299, 1.03], [0.98, 1.05], [1.7, 1.0], [2.18, 0.94], [2.25, 0.8]],
    bottom: [[-2.25, 0.52], [-2.12, 0.42], [-1.7, 0.36], [1.6, 0.33], [2.06, 0.38], [2.25, 0.44]],
    roofIn: 0.86,
    cornerF: 0.18,
    cornerR: 0.06,
    wheels: [-1.42, 1.3],
    tyreR: 0.32,
    tyreW: 0.2,
    rimR: 0.18,
    steel: true,
    screen: [0.95, 0.46],
    back: [0, 0], // the cab's back window is set on its back wall (see below)
    panes: [[0.86, -0.2]],
    shuts: [0.96, -0.26],
    handles: [-0.12],
    head: { y: 0.82, h: 0.14, w: 0.26 },
    tail: { y: 0.8, h: 0.26, w: 0.1 },
    grille: { y0: 0.6, y1: 0.86, hw: 0.56 },
    chromeBumpers: true,
  },
  // the recurring minivan: a generic nineties people carrier, one box with a short sloping nose, a sliding door
  van: {
    type: "van",
    bow: [0.09, 0.05],
    rake: [0.14, 0.04],
    x0: -L("van") / 2,
    x1: L("van") / 2,
    top: [[-2.35, 0.98], [-2.33, 1.4], [-2.28, 1.66], [-2.16, 1.79], [-1.7, 1.82], [0.92, 1.8], [1.36, 1.44], [1.74, 1.1], [2.14, 0.98], [2.3, 0.88], [2.35, 0.76]],
    belt: [[-2.35, 0.98], [-2.25, 1.05], [1.74, 1.04], [2.14, 0.98], [2.3, 0.88], [2.35, 0.76]],
    bottom: [[-2.35, 0.44], [-2.15, 0.3], [-1.8, 0.24], [1.7, 0.23], [2.15, 0.3], [2.35, 0.42]],
    roofIn: 0.84,
    cornerF: 0.36,
    cornerR: 0.26,
    wheels: [-1.5, 1.46],
    tyreR: 0.31,
    tyreW: 0.2,
    rimR: 0.18,
    steel: true,
    screen: [1.7, 0.98],
    back: [-2.18, -2.32],
    panes: [[1.64, 0.76], [0.66, -0.46], [-0.54, -2.08]],
    shuts: [1.74, 0.7, -0.5],
    handles: [0.46, -0.3],
    rails: "black",
    head: { y: 0.84, h: 0.14, w: 0.36 },
    tail: { y: 1.0, h: 0.34, w: 0.14 },
    grille: { y0: 0.55, y1: 0.72, hw: 0.46 },
  },
};

// ---- profile curves ---------------------------------------------------------------------------------

/** A smooth curve through the points (monotone cubic: it never overshoots between them), flat beyond the ends. */
function curve(pts: Pt[]): (x: number) => number {
  const n = pts.length;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const d = xs.slice(0, -1).map((x, i) => (ys[i + 1] - ys[i]) / (xs[i + 1] - x));
  const m = xs.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// ---- the body -------------------------------------------------------------------------------------

interface Body {
  spec: Spec;
  hw0: number;
  /** The right half of the cross-section at x: 12 points, from the bottom's middle (0) round to the roof's middle (11). */
  right(x: number): V3[];
  stations: number[];
  top: (x: number) => number;
  belt: (x: number) => number;
  bottom: (x: number) => number;
  halfWidth: (x: number) => number;
  /** How high the wheel arch is at x (or -Infinity away from the wheels), and its radius. */
  arch: (x: number) => number;
  archR: number;
  /** Bows and rakes the nose and the tail (every point of the body and what is fixed to it; not the wheels). */
  bend: (p: V3) => V3;
}

/** Index of the right half's points: 0 bottom middle, 1 inner sill, 2..4 the sill's rounded corner, 5 the side's
 *  middle, 6 the shoulder, 7 the belt, 8..10 the roof's edge, 11 the roof's middle. */
const BELT = 7;
const ROOF_EDGE = 10;

function makeBody(spec: Spec): Body {
  const size = CAR_TYPES[spec.type];
  const hw0 = size.w / 2 - 0.035; // the mirrors stand out of this
  const top0 = curve(spec.top);
  const belt = curve(spec.belt);
  const bottom = curve(spec.bottom);
  const top = (x: number) => Math.max(top0(x), spec.type === "pickup" ? 0 : belt(x)); // (the pickup's bed is below its rails)
  const archR = spec.tyreR + 0.06;
  const arch = (x: number) => {
    let y = -Infinity;
    for (const wx of spec.wheels) {
      const dx = x - wx;
      if (Math.abs(dx) <= archR) y = Math.max(y, spec.tyreR - 0.01 + Math.sqrt(archR * archR - dx * dx));
    }
    return y;
  };
  const halfWidth = (x: number) => {
    // a little narrower at the nose, the corners rounded in plan
    let hw = hw0 - 0.025 * Math.max(0, (x - spec.x0) / (spec.x1 - spec.x0) - 0.5);
    const rf = spec.cornerF;
    const rr = spec.cornerR;
    if (x > spec.x1 - rf) hw += -rf + Math.sqrt(Math.max(0, rf * rf - (x - (spec.x1 - rf)) ** 2));
    if (x < spec.x0 + rr) hw += -rr + Math.sqrt(Math.max(0, rr * rr - (spec.x0 + rr - x) ** 2));
    return hw;
  };
  const right = (x: number): V3[] => {
    const hw = halfWidth(x);
    const yb = bottom(x);
    const yl = belt(x);
    const yt = top(x);
    const glass = Math.max(0, yt - yl);
    const g = Math.min(1, glass / 0.3);
    const topHalf = hw * (0.955 + (spec.roofIn - 0.955) * g);
    const e2 = Math.min(0.07, glass / 3); // the roof edge's radius
    const r1 = Math.min(0.1, (yl - yb) / 4); // the sill's
    const lift = arch(x);
    const low = (p: V3): V3 => (p[1] < lift ? [p[0], lift, p[2]] : p);
    const crown = 0.012 + 0.012 * g;
    return [
      [x, yb, 0],
      low([x, yb, Math.max(0, hw - 0.34)]),
      low([x, yb, hw - r1 - 0.03]),
      low([x, yb + r1 * (1 - Math.SQRT1_2), hw - 0.03 - r1 * (1 - Math.SQRT1_2)]),
      low([x, yb + r1, hw - 0.03]),
      low([x, (yb + yl) / 2 - 0.02, hw + 0.01]),
      [x, yl - 0.05, hw + 0.004],
      [x, yl, hw - 0.022],
      [x, yt - e2, topHalf + e2 * 0.3],
      [x, yt - e2 * 0.3, topHalf - e2 * 0.15],
      [x, yt, topHalf - e2 * 0.7],
      [x, spec.type === "pickup" && yt < yl ? yt : yt + crown, 0],
    ];
  };
  // stations: an even run, every profile key point, and close rings round the wheel arches and glass edges
  const xs = new Set<number>();
  for (let x = spec.x0; x < spec.x1; x += 0.2) xs.add(x);
  xs.add(spec.x1);
  for (const p of [...spec.top, ...spec.belt, ...spec.bottom]) xs.add(p[0]);
  for (let k = 1; k <= 3; k++) {
    // the rounded plan corners
    xs.add(spec.x1 - spec.cornerF * (1 - Math.cos((k * Math.PI) / 8)));
    xs.add(spec.x0 + spec.cornerR * (1 - Math.cos((k * Math.PI) / 8)));
  }
  for (const wx of spec.wheels) for (const f of [1.004, 1, 0.86, 0.5, 0, -0.5, -0.86, -1, -1.004]) xs.add(wx + archR * f);
  for (const p of [spec.screen, spec.back, ...spec.panes]) for (const x of p) if (x) xs.add(x);
  const stations = [...xs].filter((x) => x >= spec.x0 - 1e-9 && x <= spec.x1 + 1e-9).sort((a, b) => a - b);
  const kept: number[] = [];
  for (const x of stations) if (!kept.length || x - kept[kept.length - 1] > 0.01 || x === spec.x1) kept.push(x);
  if (kept[kept.length - 2] !== undefined && spec.x1 - kept[kept.length - 2] < 0.01) kept.splice(kept.length - 2, 1);
  const size2 = CAR_TYPES[spec.type];
  const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const bend = ([x, y, z]: V3): V3 => {
    const u = z / hw0;
    const tf = ease((x - (spec.x1 - 0.8)) / 0.8);
    const tr = ease((spec.x0 + 0.8 - x) / 0.8);
    return [x - (spec.bow[0] * u * u + spec.rake[0] * (y - size2.plateFront.y)) * tf + (spec.bow[1] * u * u + spec.rake[1] * (y - size2.plateRear.y)) * tr, y, z];
  };
  return { spec, hw0, right, stations: kept, top, belt, bottom, halfWidth, arch, archR, bend };
}

const mirror = (p: V3): V3 => [p[0], p[1], -p[2]];
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** The body's skin: one closed loft, capped at the nose and the tail. */
function skin(b: Body): Geo {
  const rings = b.stations.map((x) => {
    const r = b.right(x);
    return [...r, ...r.slice(1, 11).reverse().map(mirror)].map(b.bend);
  });
  const mid: V3 = [(b.spec.x0 + b.spec.x1) / 2, 0.7, 0];
  const g = loft(rings, true, mid);
  addTo(g, cap(rings[rings.length - 1], [1, 0, 0]));
  addTo(g, cap(rings[0].slice().reverse(), [-1, 0, 0]));
  return g;
}

/**
 * A patch on the body: rows at the stations from xa to xb, each row the points `across(right half, x)` gives,
 * lifted `d` off the surface (along its normal). For glass, seals, cladding and shut lines.
 */
function patch(b: Body, xa: number, xb: number, across: (r: V3[], x: number) => V3[], d: number): Geo | null {
  const lo = Math.min(xa, xb);
  const hi = Math.max(xa, xb);
  const xs = [lo, ...b.stations.filter((x) => x > lo + 0.004 && x < hi - 0.004), hi];
  const grid = xs.map((x) => across(b.right(x), x).map(b.bend));
  const R = grid.length;
  const C = grid[0].length;
  if (R < 2 || C < 2) return null;
  const axis = (x: number): V3 => [x, 0.75, 0];
  const out = grid.map((row, r) =>
    row.map((p, c) => {
      let n = cross(sub(grid[Math.min(r + 1, R - 1)][c], grid[Math.max(r - 1, 0)][c]), sub(row[Math.min(c + 1, C - 1)], row[Math.max(c - 1, 0)]));
      if (Math.hypot(...n) < 1e-10) n = sub(p, axis(p[0]));
      n = unit(n);
      const away = sub(p, axis(p[0]));
      if (n[0] * away[0] + n[1] * away[1] + n[2] * away[2] < 0) n = [-n[0], -n[1], -n[2]];
      return [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d] as V3;
    }),
  );
  return loft(out, false, axis((lo + hi) / 2));
}

/** Points along the right half between ring points k and k + 1, at the given fractions. */
const along = (r: V3[], k: number, fs: number[]) => fs.map((f) => lerp3(r[k], r[k + 1], f));
/** Points from the right half's edge to the middle, continued down the left half: a row right across the roof. */
const both = (toMiddle: V3[]) => [...toMiddle.map(mirror), ...toMiddle.slice(0, -1).reverse()];

const add = (piece: Piece, m: string, g: Geo | null) => {
  if (g) addTo((piece.parts[m] ??= new Geo()), g);
};
const sides = (g: Geo | null): Geo | null => {
  if (!g) return null;
  const out = new Geo();
  addTo(out, g);
  // the mirror, its faces turned back the right way round
  const m = new Geo();
  for (let i = 0; i < g.pos.length; i += 3) {
    m.pos.push(g.pos[i], g.pos[i + 1], -g.pos[i + 2]);
    m.nrm.push(g.nrm[i], g.nrm[i + 1], -g.nrm[i + 2]);
  }
  for (let i = 0; i < g.idx.length; i += 3) m.idx.push(g.idx[i], g.idx[i + 2], g.idx[i + 1]);
  addTo(out, m);
  return out;
};

// ---- the wheels -----------------------------------------------------------------------------------

/** A wheel standing on the floor at (x, z), its outer face toward `side` (+1 or -1 in z). */
function wheel(piece: Piece, s: Spec, x: number, z: number, side: number, y = s.tyreR) {
  const R = s.tyreR;
  const w = s.tyreW;
  const rim = s.rimR;
  const n: V3 = [0, 0, side];
  const at: V3 = [x, y, z];
  // the tyre: a rounded tread, bulging sidewalls, the bead tucked in at the rim
  const tyre = turned(0, 0, [[rim + 0.012, -w / 2 + 0.012], [R - 0.06, -w / 2 - 0.004], [R - 0.02, -w / 2 + 0.018], [R, -w / 2 + 0.05], [R, w / 2 - 0.05], [R - 0.02, w / 2 - 0.018], [R - 0.06, w / 2 + 0.004], [rim + 0.012, w / 2 - 0.012]], 18);
  add(piece, "car_trim", oriented(tyre, n, at));
  // the rim's face: a lip, a dished face down to the hub, the hubcap or centre cap
  const face = w / 2 - 0.035;
  const rimG = turned(0, 0, [[rim + 0.012, w / 2 - 0.012], [rim, w / 2 - 0.022], [rim * 0.9, face], [rim * 0.42, face + 0.006], [0.065, face + 0.016], [0.05, face + 0.026], [0, face + 0.03]], 18);
  add(piece, "car_metal", oriented(rimG, n, at));
  // the dark openings between spokes (alloys: five wide ones) or the steel wheel's slots
  const holes = new Geo();
  const count = s.steel ? 8 : 5;
  const r0 = s.steel ? rim * 0.62 : rim * 0.46;
  const r1 = s.steel ? rim * 0.8 : rim * 0.86;
  const span = s.steel ? 0.34 : 0.78; // of the angle between two openings
  for (let k = 0; k < count; k++) {
    const a0 = ((k + (1 - span) / 2) / count) * Math.PI * 2;
    const a1 = ((k + (1 + span) / 2) / count) * Math.PI * 2;
    const steps = 4;
    for (let q = 0; q < steps; q++) {
      const u0 = a0 + ((a1 - a0) * q) / steps;
      const u1 = a0 + ((a1 - a0) * (q + 1)) / steps;
      const hAt = (r: number) => face + 0.006 * (1 - (r - rim * 0.42) / (rim * 0.48)) + 0.003;
      const p = (r: number, a: number): V3 => [Math.cos(a) * r, hAt(r), Math.sin(a) * r];
      holes.quadN(p(r0, u0), p(r0, u1), p(r1, u1), p(r1, u0), [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]);
    }
  }
  add(piece, "car_trim", oriented(holes, n, at));
  // wheel nuts round the hub
  const nuts = new Geo();
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    addTo(nuts, placed(turned(0, 0, [[0.012, 0], [0.012, 0.01], [0.006, 0.014], [0, 0.014]], 6), 0, Math.cos(a) * 0.085, face + 0.004, Math.sin(a) * 0.085));
  }
  add(piece, "car_metal", oriented(nuts, n, at));
}

// ---- a whole car ----------------------------------------------------------------------------------

export function carPiece(type: CarType): Piece {
  const s = SPECS[type];
  const b = makeBody(s);
  const size = CAR_TYPES[type];
  // (cut into a 0.5 m grid for the wear bake: the body is all quads, and a car needs no finer wear than that)
  const piece: Piece = { parts: {}, collider: { hx: size.l / 2, hz: size.w / 2, h: size.h }, radius: size.l / 2, refine: 0.5, farError: 0.015 };
  /** Something fixed to the body: bent with it at the nose and the tail. */
  const put = (m: string, g: Geo | null) => add(piece, m, g && warped(g, b.bend));
  add(piece, "car_paint", skin(b));

  // the glasshouse: a black seal round every pane, the glass a little inside it and lifted off it
  const glass = (xa: number, xb: number) => {
    // only where the glasshouse is tall enough to hold a pane
    const tall = (x: number) => b.top(x) - b.belt(x) > 0.1;
    let lo = Math.min(xa, xb);
    let hi = Math.max(xa, xb);
    while (lo < hi && !tall(lo)) lo += 0.01;
    while (hi > lo && !tall(hi)) hi -= 0.01;
    if (hi - lo < 0.12) return;
    add(piece, "car_trim", sides(patch(b, lo, hi, (r) => along(r, BELT, [0.0, 0.5, 1.0]), 0.004)));
    add(piece, "car_glass", sides(patch(b, lo + 0.035, hi - 0.035, (r) => along(r, BELT, [0.09, 0.5, 0.93]), 0.008)));
  };
  for (const [xa, xb] of s.panes) glass(xa, xb);
  // the windscreen and the back window, across the roof between the edges (the pillars stay body coloured); the seal's
  // width is measured along the surface, so a steep tailgate's window keeps its height
  const inward = (x: number, toward: number, d: number) => {
    const step = 0.002 * Math.sign(toward - x);
    let run = 0;
    let at = x;
    while (run < d && Math.abs(toward - at) > 0.004) {
      run += Math.hypot(step, b.top(at + step) - b.top(at));
      at += step;
    }
    return at;
  };
  const across = (fs: number[]) => (r: V3[]) => both([...along(r, ROOF_EDGE, fs), r[11]]);
  const roofGlass = (x0: number, x1: number) => {
    add(piece, "car_trim", patch(b, x0, x1, across([0.0, 0.35, 0.7]), 0.004));
    add(piece, "car_glass", patch(b, inward(x0, x1, 0.045), inward(x1, x0, 0.045), across([0.07, 0.4, 0.75]), 0.008));
  };
  roofGlass(s.screen[0], s.screen[1]);
  if (s.back[0] !== s.back[1]) roofGlass(s.back[0], s.back[1]);

  // shut lines: the doors' edges down the side, from the sill to the belt
  for (const x of s.shuts) add(piece, "car_trim", sides(patch(b, x - 0.004, x + 0.004, (r) => [r[3], r[4], r[5], r[6], r[7]], 0.003)));
  // the hood's and the boot's edges across the top (where the top is the belt: the hood, a trunk lid)
  const lid = (x: number) => add(piece, "car_trim", patch(b, x - 0.004, x + 0.004, (r) => both([r[7], r[8], r[9], r[10], r[11]]), 0.003));
  lid(s.screen[0] + 0.05);
  if (type === "sedan") lid(-1.28);
  // door handles: a chrome pull just under the belt, on each door's rear edge
  for (const x of s.handles)
    for (const side of [1, -1]) {
      const p = b.right(x)[6];
      put("car_metal", placed(softBox(-0.065, 0.065, -0.014, 0.014, -0.012, 0.016, { r: 0.012, e: 0.007, steps: 1, corner: 1 }), 0, x, p[1] - 0.06, side * (p[2] - 0.002)));
    }
  // mirrors: a body-coloured shell on a black stalk at the foot of the windscreen, its glass facing back
  {
    const x = s.screen[0] - 0.12;
    const r = b.right(x);
    const y = r[BELT][1] + 0.08;
    const z = r[BELT][2];
    for (const side of [1, -1]) {
      put("car_trim", placed(softBox(-0.05, 0.05, -0.03, 0.03, 0, 0.09, { r: 0.015, e: 0.012, steps: 1, corner: 2 }), 0, x, y, side > 0 ? z - 0.02 : -z - 0.07));
      put("car_paint", placed(softBox(-0.07, 0.07, -0.065, 0.065, 0, 0.19, { r: 0.05, e: 0.03, steps: 1, corner: 2 }), 0, x - 0.01, y + 0.02, side > 0 ? z + 0.05 : -z - 0.24));
      put("car_glass", placed(softBox(-0.075, -0.068, -0.05, 0.05, 0.012, 0.178, { r: 0.04, e: 0.003, steps: 1, corner: 2 }), 0, x - 0.01, y + 0.02, side > 0 ? z + 0.05 : -z - 0.24));
    }
  }
  // the arches: a lip round each (black cladding on the crossovers and the 4x4)
  for (const wx of s.wheels)
    for (const side of [1, -1]) {
      const pts: V3[] = [];
      for (let k = 0; k <= 8; k++) {
        const a = (k / 8) * Math.PI;
        const x = wx + Math.cos(a) * (b.archR + 0.01);
        pts.push([x, s.tyreR - 0.01 + Math.sin(a) * (b.archR + 0.01), side * (b.halfWidth(x) + (s.cladding ? 0.012 : -0.004))]);
      }
      put(s.cladding ? "car_trim" : "car_paint", tubePath(pts, s.cladding ? 0.04 : 0.018, undefined, 6, 1));
    }
  if (s.cladding) add(piece, "car_trim", sides(patch(b, s.x0 + 0.3, s.x1 - 0.3, (r) => [r[3], r[4], lerp3(r[4], r[5], 0.55)], 0.005)));

  // the front: a grille with bars and a badge, a lower intake, the lamps at the corners; at the back a bumper line,
  // reflectors, the exhaust
  const nose = s.x1;
  const g = s.grille;
  put("car_trim", softBox(nose - 0.06, nose + 0.012, g.y0, g.y1, -g.hw, g.hw, { r: 0.03, e: 0.012, steps: 2, corner: 2 }));
  for (let k = 1; k <= 2; k++) {
    const y = g.y0 + ((g.y1 - g.y0) * k) / 3;
    put(type === "4x4" || type === "pickup" ? "car_metal" : "car_trim", softBox(nose, nose + 0.02, y - 0.01, y + 0.01, -g.hw + 0.03, g.hw - 0.03, { r: 0.008, e: 0.006, steps: 1, corner: 1 }));
  }
  put("car_metal", oriented(turned(0, 0, [[0, 0], [0.045, 0], [0.045, 0.008], [0.035, 0.014], [0, 0.016]], 14), [1, 0, 0], [nose + 0.012, (g.y0 + g.y1) / 2, 0]));
  const yb = b.bottom(nose);
  put("car_trim", softBox(nose - 0.05, nose + 0.01, yb + 0.05, yb + 0.15, -g.hw * 0.8, g.hw * 0.8, { r: 0.03, e: 0.015, steps: 2, corner: 2 }));
  // lamps: a softened block set into each rounded corner, facing out of it, only its face standing proud
  const lamp = (front: boolean, l: { y: number; h: number; w: number }, m: string, proud: number) => {
    const rc = front ? s.cornerF : s.cornerR;
    const end = front ? s.x1 : s.x0;
    const phi = Math.min(0.9, (l.w / 2 + 0.02) / rc) * 0.55; // the angle round the corner the lamp's middle sits at
    for (const side of [1, -1]) {
      const cx = end - (front ? 1 : -1) * rc * (1 - Math.cos(phi));
      const cz = b.halfWidth(cx) - 0.004;
      // its middle: on the corner, a little in from where the plan rounds away, sunk so only `proud` stands out
      const zc = Math.min(cz, b.hw0 - rc + Math.sin(phi) * rc) - (l.w / 2) * Math.cos(phi) * 0.9;
      const nx = (front ? 1 : -1) * Math.cos(phi * 0.6);
      const nz = side * Math.sin(phi * 0.6);
      const blk = softBox(-0.03, 0.03, -l.h / 2, l.h / 2, -l.w / 2, l.w / 2, { r: 0.03, e: 0.02, steps: 1, corner: 2 });
      const yaw = Math.atan2(-nz, nx); // three.js: +x goes to (cos, -sin)
      put(m, placed(blk, yaw, cx - nx * (0.03 - proud), l.y, side * zc - nz * (0.03 - proud)));
    }
  };
  lamp(true, s.head, "car_metal", 0.006);
  lamp(true, { y: s.head.y, h: s.head.h * 0.86, w: s.head.w * 0.9 }, "car_glass", 0.012);
  lamp(false, s.tail, "car_lamp", 0.008);
  const tailX = s.x0;
  const ybr = b.bottom(tailX);
  put("car_trim", softBox(tailX - 0.012, tailX + 0.05, ybr + 0.04, ybr + 0.12, -b.halfWidth(tailX) + 0.05, b.halfWidth(tailX) - 0.05, { r: 0.03, e: 0.015, steps: 2, corner: 2 }));
  for (const side of [1, -1]) put("car_lamp", softBox(tailX - 0.016, tailX + 0.02, ybr + 0.14, ybr + 0.18, side * 0.5 - 0.07, side * 0.5 + 0.07, { r: 0.01, e: 0.006, steps: 1, corner: 1 }));
  // the exhaust: a dark pipe tucked up under the bumper, only its bright tip showing past it
  const yx = Math.max(0.26, ybr - 0.02);
  put("car_trim", tubePath([[tailX + 0.22, yx, -0.45], [tailX + 0.03, yx, -0.45]], 0.024, undefined, 8, 1));
  put("car_metal", tubePath([[tailX + 0.035, yx, -0.45], [tailX - 0.025, yx - 0.003, -0.45]], 0.027, 0.029, 10, 1));

  if (s.chromeBumpers) {
    // the old pickup's: a chrome bar across each end, wrapping round the corners
    for (const end of [1, -1]) {
      const x = end > 0 ? s.x1 : s.x0;
      const hw = b.hw0 - 0.02;
      const y = end > 0 ? 0.42 : 0.5;
      put("car_metal", tubePath([[x - end * 0.3, y, -hw], [x - end * 0.04, y, -hw + 0.06], [x + end * 0.035, y, -hw + 0.3], [x + end * 0.04, y, 0], [x + end * 0.035, y, hw - 0.3], [x - end * 0.04, y, hw - 0.06], [x - end * 0.3, y, hw]], 0.065, undefined, 8, 4));
    }
  }
  if (s.rails) {
    const m = s.rails === "silver" ? "car_metal" : "car_trim";
    const xa = s.screen[1] - 0.12;
    const xb = (s.back[0] || s.x0 + 0.4) + 0.12;
    for (const side of [1, -1]) {
      const y = (x: number) => b.top(x) + 0.06;
      const z = (x: number) => side * (b.right(x)[ROOF_EDGE][2] - 0.04);
      put(m, tubePath([[xa, y(xa) - 0.05, z(xa)], [xa - 0.08, y(xa), z(xa)], [(xa + xb) / 2, y((xa + xb) / 2), z((xa + xb) / 2)], [xb + 0.08, y(xb), z(xb)], [xb, y(xb) - 0.05, z(xb)]], 0.016, undefined, 6, 4));
      for (const x of [xa - 0.02, xb + 0.02]) put(m, softBox(x - 0.05, x + 0.05, y(x) - 0.08, y(x) - 0.01, z(x) - 0.02, z(x) + 0.02, { r: 0.012, e: 0.01, steps: 1, corner: 2 }));
    }
  }
  // wipers lying at the foot of the windscreen
  {
    const x = s.screen[0] - 0.05;
    const y = b.top(x) + 0.01;
    for (const z0 of [-0.45, 0.05]) put("car_trim", tubePath([[x + 0.02, y, z0], [x - 0.05, y + 0.03, z0 + 0.4]], 0.008, 0.006, 5, 1));
  }
  // an aerial on the hatchback, a fin on the sedan, a rear wiper on the hatchbacks
  if (type === "hatch") put("car_trim", tubePath([[-1.35, b.top(-1.35), 0], [-1.6, b.top(-1.35) + 0.2, 0]], 0.005, 0.003, 5, 1));
  if (type === "sedan") put("car_trim", placed(softBox(-0.09, 0.07, 0, 0.06, -0.03, 0.03, { r: 0.02, e: 0.02, steps: 2, corner: 2 }), 0, -0.5, b.top(-0.5) - 0.005, 0));
  if (type === "hatch" || type === "suv" || type === "van") {
    const x = (s.back[0] + s.back[1]) / 2;
    put("car_trim", tubePath([[x + 0.03, b.top(x) - 0.12, 0], [x - 0.02, b.top(x) + 0.02, -0.32]], 0.007, 0.006, 5, 1));
  }
  if (type === "4x4")
    // a side step under the doors
    for (const side of [1, -1]) put("car_trim", softBox(-0.7, 0.85, 0.34, 0.39, side > 0 ? b.hw0 - 0.08 : -b.hw0 - 0.06, side > 0 ? b.hw0 + 0.06 : -b.hw0 + 0.08, { r: 0.02, e: 0.015, steps: 1, corner: 2 }));
  if (type === "pickup") {
    // the cab's back window, the bed's ribbed floor, the tailgate's handle, and a black pipe rack over the bed
    put("car_trim", softBox(-0.309, -0.3, 1.08, 1.44, -0.52, 0.52, { r: 0.05, e: 0.003, steps: 1, corner: 3 }));
    put("car_glass", softBox(-0.314, -0.306, 1.1, 1.42, -0.49, 0.49, { r: 0.04, e: 0.002, steps: 1, corner: 3 }));
    for (let k = -3; k <= 3; k++) put("car_trim", softBox(-2.2, -0.36, 0.6, 0.62, k * 0.2 - 0.03, k * 0.2 + 0.03, { r: 0.01, e: 0.008, steps: 1, corner: 1 }));
    put("car_metal", softBox(s.x0 - 0.012, s.x0 + 0.005, 0.86, 0.9, -0.12, 0.12, { r: 0.015, e: 0.008, steps: 1, corner: 2 }));
    const rail = b.belt(-1) + 0.005;
    const hw = b.hw0 - 0.035;
    const post = (x: number, z: number, h: number): V3[] => [[x, rail, z], [x, rail + h, z]];
    for (const side of [1, -1]) {
      for (const x of [-0.42, -1.05, -1.65, -2.15]) put("car_trim", tubePath(post(x, side * hw, 0.62), 0.02, undefined, 6, 1));
      for (const h of [0.3, 0.62]) put("car_trim", tubePath([[-0.42, rail + h, side * hw], [-2.15, rail + h, side * hw]], 0.018, undefined, 6, 1));
    }
    put("car_trim", tubePath([[-0.42, rail + 0.62, -hw], [-0.42, rail + 0.72, -hw + 0.2], [-0.42, rail + 0.72, hw - 0.2], [-0.42, rail + 0.62, hw]], 0.022, undefined, 6, 3));
    put("car_trim", tubePath([[-2.15, rail + 0.62, -hw], [-2.15, rail + 0.62, hw]], 0.018, undefined, 6, 1));
  }
  if (type === "van") {
    // the sliding door's track along the side, a roof rack's two bars
    add(piece, "car_trim", sides(patch(b, s.shuts[2] - 0.6, s.shuts[2] - 0.02, (r) => [lerp3(r[6], r[7], 0.1), lerp3(r[6], r[7], 0.5)], 0.004)));
    for (const x of [-1.2, 0.4]) {
      const y = b.top(x) + 0.07;
      const hw = b.right(x)[ROOF_EDGE][2] - 0.04;
      put("car_trim", tubePath([[x, y, -hw], [x, y, hw]], 0.016, undefined, 6, 1));
    }
  }

  // the four wheels (not bent: they stand where the axles are)
  for (const wx of s.wheels) for (const side of [1, -1]) wheel(piece, s, wx, side * (b.hw0 - s.tyreW / 2 - 0.02), side);
  if (type === "4x4") {
    // the spare wheel on the back door, in a cover the body's colour
    const sx = b.bend([s.x0, 0.98, 0])[0] - s.tyreW / 2 - 0.02;
    const tyre = turned(0, 0, [[0.1, -s.tyreW / 2], [s.tyreR - 0.05, -s.tyreW / 2 - 0.01], [s.tyreR, -s.tyreW / 2 + 0.05], [s.tyreR, s.tyreW / 2 - 0.05], [s.tyreR - 0.05, s.tyreW / 2 + 0.01], [0.2, s.tyreW / 2 + 0.02], [0, s.tyreW / 2 + 0.03]], 20);
    add(piece, "car_trim", oriented(tyre, [-1, 0, 0], [sx, 0.98, 0]));
    add(piece, "car_paint", oriented(turned(0, 0, [[0, 0], [0.22, 0], [0.22, 0.006], [0, 0.012]], 20), [-1, 0, 0], [sx - s.tyreW / 2 - 0.03, 0.98, 0]));
  }
  return piece;
}

export const CAR_PIECES: Record<string, () => Piece> = Object.fromEntries((Object.keys(SPECS) as CarType[]).map((t) => [`car_${t}`, () => carPiece(t)]));
