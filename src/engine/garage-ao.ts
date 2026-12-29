// The garage's baked ambient occlusion (pure: no DOM, no three.js), on a plan map like the office level's
// (offices-bake.ts). Per texel of floor plan (GARAGE_AO.RES texels a metre):
//   R  what the floor sees: walls, columns, the booth and the parked cars (a car leaves a dark patch under and around it),
//   G  what the slab sees: walls and columns only (they reach it; cars and the booth do not),
// each the blurred cover of those footprints, turned into a darkening (255 = open). garage-view.ts samples it on the
// floor at its own spot, on walls and columns a little out from their face, on the slab over its spot.
//
// The tubes' light goes in two more maps, per texel the floor's irradiance from the working tubes:
//   R  the steady ones, G B A  the flickering ones of flicker groups 0, 1 and 2 (`tubeGroup`; the view scales each
// by its group's level every frame). A tube is a point at its own height (`tubeHeight`); its light falls off as h / r^3
// (cosine over distance squared) and faster (`FALLOFF`), stopped by walls and columns (they reach the slab). `light` (the floor) is also
// stopped by a car or the booth where the ray passes under its top, so cars cast shadows and the floor under them stays
// dark; `wallLight` (walls, columns, the slab) is not, or a car's shadow at a wall's foot would climb the whole wall.
// Both are blurred a little (`BLUR`): a tube is 1.2 m long, not a point, so shadows are soft. They replaced the flat
// light pools.
//
// Column 0 is also the mall's parking strip (stripPart): its texels are baked from the full layout's column-0 pieces
// and tubes only (no gap walls, the west wall whole), the same rule in the strip and in the garage, so the two look the
// same and the swap between them stays invisible.

import { ceilingAt, type Box, type GarageLayout, type Light } from "./garage-gen.ts";

export const GARAGE_AO = {
  /** Texels per metre. */
  RES: 4,
  /** Rastered this far past the layout's edges (m), so the outer walls blur both ways. */
  MARGIN: 2,
  /** The blur radius (texels, two box passes): 1.25 m, broad enough to read in the dark. */
  BLUR: 5,
  /** How strongly cover darkens the floor (R) and the slab (G), and the darkest each gets. Calibrated on the floor: about
   *  0.6 at a wall's foot, 0.55 in an inside corner, 0.8 by a column, 0.5 along a car's flank, 0.3 under it. */
  FLOOR: 2.4,
  CEIL: 2.0,
  MIN: 0.2,
  /** A car (or the van) counts this much toward the cover: it is a large footprint, and light gets under it. */
  CAR: 0.45,
  /** The garage's share of the night's fill light (the hemisphere), everywhere, cars included; the flashlight is untouched
   *  (Augusto, 2026-12-28: darker). */
  AMBIENT: 0.65,
  /** And the painted walls and columns get this much of that again (they read too bright; Augusto, 2026-12-28). */
  WALL: 0.6,
} as const;

export const GARAGE_LIGHT = {
  /** A tube's strength: E = I h / r^3 (h / r)^FALLOFF, so about 1.7 right under a strip tube (3.1 m up), 0.6 under a
   *  tall one (5 m). */
  I: 16,
  /** Extra powers of the cosine: the light pools under its tube, with dark between (Augusto wants a dark garage: with
   *  plain h / r^3 a tube 5 m up lights its whole bay). */
  FALLOFF: 3,
  /** Its light ends here (m), faded out over the last 3 m. */
  REACH: 8,
  /** The map stores E / SCALE (two tubes overlapping stay under 1). */
  SCALE: 3,
  /** Blur radius of the light (texels, two box passes): soft shadows. */
  BLUR: 1,
} as const;

/** A tube's height (m): it hangs the same depth under any slab (garage-view.ts draws it 0.35 m under). */
export const tubeHeight = (layout: Pick<GarageLayout, "cell" | "height" | "lowHeight">, x: number) => ceilingAt(layout, x) - 0.35;
/** Which flicker group a flickering tube is in, by where it is (the strip and the garage flicker alike). */
export const tubeGroup = (l: { x: number; y: number }) => Math.floor(l.x / 3 + l.y / 3) % 3;

export interface GarageAO {
  /** Plan point of texel (0, 0)'s corner, and the map's size in texels. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** w x h texels, RGBA (B and A unused), row j = plan y. */
  data: Uint8Array;
  /** w x h texels, RGBA: the tubes' light on the floor (steady, flicker groups 0 to 2), E / GARAGE_LIGHT.SCALE. */
  light: Uint8Array;
  /** The same, for the walls and the slab: not shaded by cars. */
  wallLight: Uint8Array;
}

/** What each kind of piece counts toward the cover of the floor (R) and of the slab (G). */
const FLOOR_KINDS: Partial<Record<Box["kind"], number>> = { wall: 1, column: 1, booth: 1, car: GARAGE_AO.CAR, van: GARAGE_AO.CAR };
const CEIL_KINDS: Partial<Record<Box["kind"], number>> = { wall: 1, column: 1 };

type BakeLayout = Pick<GarageLayout, "cell" | "width" | "depth" | "boxes" | "lights" | "height" | "lowHeight">;

/**
 * Bakes the occlusion and the tubes' light of `layout` (the full one: a strip's view passes the garage it was cut
 * from). `strip`: the light only over column 0 (all a strip shows). Some tens of milliseconds.
 */
export function bakeGarageAO(layout: BakeLayout, opts: { strip?: boolean } = {}): GarageAO {
  const { RES, MARGIN, BLUR } = GARAGE_AO;
  const C = layout.cell;
  const x0 = -MARGIN;
  const y0 = -MARGIN;
  const w = Math.ceil((layout.width + 2 * MARGIN) * RES);
  const h = Math.ceil((layout.depth + 2 * MARGIN) * RES);
  const N = w * h;
  // column 0's own pieces (the rule stripPart cuts the strip by), and everything
  const col0 = (b: Box) => b.x0 >= -0.4 && b.x1 <= C + 0.4;
  const raster = (boxes: Box[], kinds: Partial<Record<Box["kind"], number>>) => {
    const occ = new Float32Array(N);
    for (const b of boxes) {
      const v = kinds[b.kind];
      if (!v) continue;
      // a texel is covered if its centre is within half a texel of the box (a 35 cm wall is 1 to 2 texels thick)
      const i0 = Math.max(0, Math.ceil((b.x0 - x0) * RES - 1));
      const i1 = Math.min(w - 1, Math.floor((b.x1 - x0) * RES));
      const j0 = Math.max(0, Math.ceil((b.y0 - y0) * RES - 1));
      const j1 = Math.min(h - 1, Math.floor((b.y1 - y0) * RES));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) occ[j * w + i] = Math.max(occ[j * w + i], v);
    }
    return boxBlur(boxBlur(occ, w, h, BLUR), w, h, BLUR);
  };
  const strip = layout.boxes.filter(col0);
  const floorAll = raster(layout.boxes, FLOOR_KINDS);
  const ceilAll = raster(layout.boxes, CEIL_KINDS);
  const floor0 = raster(strip, FLOOR_KINDS);
  const ceil0 = raster(strip, CEIL_KINDS);
  const data = new Uint8Array(N * 4);
  const dark = (cover: number, k: number) => Math.round(Math.max(GARAGE_AO.MIN, Math.min(1, 1 - k * cover)) * 255);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const inStrip = x0 + (i + 0.5) / RES < C;
      data[k * 4] = dark((inStrip ? floor0 : floorAll)[k], GARAGE_AO.FLOOR);
      data[k * 4 + 1] = dark((inStrip ? ceil0 : ceilAll)[k], GARAGE_AO.CEIL);
      data[k * 4 + 2] = 255;
      data[k * 4 + 3] = 255;
    }

  // the tubes' light: column 0's texels from its own pieces and tubes, the rest from all of them
  const light = new Uint8Array(N * 4);
  const wallLight = new Uint8Array(N * 4);
  const iC = Math.min(w, Math.max(0, Math.round((C - x0) * RES))); // the first texel whose centre is past column 0
  const in0 = (l: Light) => l.x < C;
  bakeLight(layout, strip, layout.lights.filter(in0), 0, iC, { x0, y0, w, h }, light, wallLight);
  if (!opts.strip) bakeLight(layout, layout.boxes, layout.lights, iC, w, { x0, y0, w, h }, light, wallLight);
  return { x0, y0, w, h, data, light, wallLight };
}

/** Writes the light of `lights` into `out` (the floor) and `outWall` over texel columns [i0, i1), stopped by `boxes`. */
function bakeLight(layout: BakeLayout, boxes: Box[], lights: Light[], i0: number, i1: number, map: { x0: number; y0: number; w: number; h: number }, out: Uint8Array, outWall: Uint8Array) {
  if (i1 <= i0) return;
  const { RES } = GARAGE_AO;
  const { I, REACH, SCALE, BLUR, FALLOFF } = GARAGE_LIGHT;
  // lit a blur's width past the columns asked for, so the blur sees the same light at the edge either side
  const B = 2 * BLUR;
  const l0 = Math.max(0, i0 - B);
  const l1 = Math.min(map.w, i1 + B);
  const { x0, y0, w, h } = map;
  // walls and columns block every ray; cars and the booth those that pass under their top
  const solid = new Uint8Array(w * h);
  const top = new Float32Array(w * h);
  for (const b of boxes) {
    const full = b.kind === "wall" || b.kind === "column";
    if (!full && b.kind !== "car" && b.kind !== "van" && b.kind !== "booth") continue;
    const a0 = Math.max(0, Math.ceil((b.x0 - x0) * RES - 1));
    const a1 = Math.min(w - 1, Math.floor((b.x1 - x0) * RES));
    const c0 = Math.max(0, Math.ceil((b.y0 - y0) * RES - 1));
    const c1 = Math.min(h - 1, Math.floor((b.y1 - y0) * RES));
    // (a car's own footprint, not dilated: its shadow would grow by half a texel all round)
    for (let j = c0; j <= c1; j++)
      for (let i = a0; i <= a1; i++) {
        if (full) solid[j * w + i] = 1;
        else if (x0 + (i + 0.5) / RES > b.x0 && x0 + (i + 0.5) / RES < b.x1 && y0 + (j + 0.5) / RES > b.y0 && y0 + (j + 0.5) / RES < b.y1) top[j * w + i] = Math.max(top[j * w + i], b.top);
      }
  }
  const acc = new Float32Array(w * h * 4);
  const accW = new Float32Array(w * h * 4);
  const fade0 = REACH - 3;
  for (const l of lights) {
    if (l.state === "dead") continue;
    const band = l.state === "on" ? 0 : 1 + tubeGroup(l);
    const H = tubeHeight(layout, l.x);
    const lx = (l.x - x0) * RES; // in texels (continuous)
    const ly = (l.y - y0) * RES;
    const R = REACH * RES;
    const ia = Math.max(l0, Math.floor(lx - R));
    const ib = Math.min(l1 - 1, Math.ceil(lx + R));
    const ja = Math.max(0, Math.floor(ly - R));
    const jb = Math.min(h - 1, Math.ceil(ly + R));
    for (let j = ja; j <= jb; j++)
      for (let i = ia; i <= ib; i++) {
        const px = i + 0.5;
        const py = j + 0.5;
        const d = Math.hypot(px - lx, py - ly) / RES;
        if (d > REACH) continue;
        // along the ray from the floor point (t = 0) up to the tube (t = 1), a texel at a time: a wall or column stops
        // it for both maps, a car or the booth under whose top it passes only for the floor's
        const steps = Math.max(1, Math.ceil(d * RES));
        let wall = true;
        let floor = true;
        for (let s = 0; s < steps && wall; s++) {
          const t = s / steps;
          const k = Math.floor(py + (ly - py) * t) * w + Math.floor(px + (lx - px) * t);
          if (s > 0 && solid[k]) wall = floor = false;
          else if (top[k] > H * t) floor = false;
        }
        if (!wall) continue;
        const r2 = d * d + H * H;
        const fade = d < fade0 ? 1 : 1 - (d - fade0) / (REACH - fade0);
        const e = ((I * H * fade * fade) / (r2 * Math.sqrt(r2))) * Math.pow(H / Math.sqrt(r2), FALLOFF);
        accW[(j * w + i) * 4 + band] += e;
        if (floor) acc[(j * w + i) * 4 + band] += e;
      }
  }
  for (const [a, o] of [[acc, out], [accW, outWall]] as const) {
    const soft = blur4(a, w, h, BLUR, l0, l1);
    for (let j = 0; j < h; j++)
      for (let i = i0; i < i1; i++) {
        const k = (j * w + i) * 4;
        for (let c = 0; c < 4; c++) o[k + c] = Math.round(Math.min(1, soft[k + c] / SCALE) * 255);
      }
  }
}

/** Two box blurs of radius r over the 4 channels, along both axes, columns [i0, i1) only (outside them counts as 0). */
function blur4(src: Float32Array, w: number, h: number, r: number, i0: number, i1: number): Float32Array {
  let cur = src;
  for (let pass = 0; pass < 2; pass++)
    for (const alongX of [true, false]) {
      const next = new Float32Array(w * h * 4);
      for (let j = 0; j < h; j++)
        for (let i = i0; i < i1; i++)
          for (let c = 0; c < 4; c++) {
            let sum = 0;
            for (let o = -r; o <= r; o++) {
              const ii = alongX ? i + o : i;
              const jj = alongX ? j : j + o;
              if (ii >= i0 && ii < i1 && jj >= 0 && jj < h) sum += cur[(jj * w + ii) * 4 + c];
            }
            next[(j * w + i) * 4 + c] = sum / (2 * r + 1);
          }
      cur = next;
    }
  return cur;
}

/** The tubes' light at a plan point (nearest texel; tests): [steady, group 0, group 1, group 2], as E; on the floor, or on walls. */
export function sampleGarageLight(ao: GarageAO, x: number, y: number, onWall = false): [number, number, number, number] {
  const i = Math.min(ao.w - 1, Math.max(0, Math.floor((x - ao.x0) * GARAGE_AO.RES)));
  const j = Math.min(ao.h - 1, Math.max(0, Math.floor((y - ao.y0) * GARAGE_AO.RES)));
  const k = (j * ao.w + i) * 4;
  const map = onWall ? ao.wallLight : ao.light;
  return [0, 1, 2, 3].map((c) => (map[k + c] / 255) * GARAGE_LIGHT.SCALE) as [number, number, number, number];
}

/** The baked values at a plan point (nearest texel; tests): [floor, slab], 1 = open. */
export function sampleGarageAO(ao: GarageAO, x: number, y: number): [number, number] {
  const i = Math.min(ao.w - 1, Math.max(0, Math.floor((x - ao.x0) * GARAGE_AO.RES)));
  const j = Math.min(ao.h - 1, Math.max(0, Math.floor((y - ao.y0) * GARAGE_AO.RES)));
  const k = (j * ao.w + i) * 4;
  return [ao.data[k] / 255, ao.data[k + 1] / 255];
}

/** A separable box blur of radius r (texels), edges clamped. */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const n = 2 * r + 1;
  for (let j = 0; j < h; j++) {
    let acc = 0;
    for (let i = -r - 1; i < r; i++) acc += src[j * w + Math.min(w - 1, Math.max(0, i))];
    for (let i = 0; i < w; i++) {
      acc += src[j * w + Math.min(w - 1, i + r)] - src[j * w + Math.max(0, i - r - 1)];
      tmp[j * w + i] = acc / n;
    }
  }
  for (let i = 0; i < w; i++) {
    let acc = 0;
    for (let j = -r - 1; j < r; j++) acc += tmp[Math.min(h - 1, Math.max(0, j)) * w + i];
    for (let j = 0; j < h; j++) {
      acc += tmp[Math.min(h - 1, j + r) * w + i] - tmp[Math.max(0, j - r - 1) * w + i];
      out[j * w + i] = acc / n;
    }
  }
  return out;
}
