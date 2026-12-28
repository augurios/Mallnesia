// The garage's baked ambient occlusion (pure: no DOM, no three.js), on a plan map like the office level's
// (offices-bake.ts). Per texel of floor plan (GARAGE_AO.RES texels a metre):
//   R  what the floor sees: walls, columns, the booth and the parked cars (a car leaves a dark patch under and around it),
//   G  what the slab sees: walls and columns only (they reach it; cars and the booth do not),
// each the blurred cover of those footprints, turned into a darkening (255 = open). garage-view.ts samples it on the
// floor at its own spot, on walls and columns a little out from their face, on the slab over its spot.
//
// Column 0 is also the mall's parking strip (stripPart): its texels are baked from the full layout's column-0 pieces
// only (no gap walls, the west wall whole), the same rule in the strip and in the garage, so the two look the same and
// the swap between them stays invisible.

import type { Box, GarageLayout } from "./garage-gen.ts";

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
} as const;

export interface GarageAO {
  /** Plan point of texel (0, 0)'s corner, and the map's size in texels. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** w x h texels, RGBA (B and A unused), row j = plan y. */
  data: Uint8Array;
}

/** What each kind of piece counts toward the cover of the floor (R) and of the slab (G). */
const FLOOR_KINDS: Partial<Record<Box["kind"], number>> = { wall: 1, column: 1, booth: 1, car: GARAGE_AO.CAR, van: GARAGE_AO.CAR };
const CEIL_KINDS: Partial<Record<Box["kind"], number>> = { wall: 1, column: 1 };

/** Bakes the occlusion of `layout` (the full one: a strip's view passes the garage it was cut from). A few milliseconds. */
export function bakeGarageAO(layout: Pick<GarageLayout, "cell" | "width" | "depth" | "boxes">): GarageAO {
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
  return { x0, y0, w, h, data };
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
