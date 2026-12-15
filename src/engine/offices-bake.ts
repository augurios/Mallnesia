// The office level's baked light, per chunk (pure: no DOM, no three.js; tested by scripts/test-offices.mts).
//
// Our version of the backrooms reference's baked lighting, on a plan map instead of per vertex: for each chunk a small
// image (4 texels per meter) holds, per texel of floor plan,
//   R  ambient occlusion: soft darkening near walls, in corners and around the wells' curbs,
//   G  the light of the steady ceiling panels,
//   B  the light of the flickering panels of group 0,
//   A  the same for group 1,
// with each panel's light stopped by the walls between it and the texel (a ray on the wall raster), so a room lights
// its own floor and spills only through its doorways. The view composes the chunks around the player into one texture
// that the floors, walls and ceilings sample (offices-view.ts): floors at their own spot, walls a little out from
// their face, so a wall picks up the light and the corners of the floor in front of it. The flicker groups get their
// level from a uniform each frame. Panels stay where offices-gen puts them, snapped to the 60 cm ceiling grid.
//
// The storeys seen through a well repeat the same floor (offices-gen.cellLights), so one plan map serves them all.

import { DOCK_CELL, OFFICES, cellLights, doorGap, dockShaftRects, edgeKind, segBoxes, wellOf, type LightState, type Rect, type Seg } from "./offices-gen.ts";

export const BAKE = {
  /** Texels per meter. */
  RES: 4,
  /** How far past the chunk the walls are rastered (for the blur and the light rays that start outside). */
  MARGIN: 6,
  /** A panel's light: the falloff's spread (meters) and where it ends. */
  SPREAD: 2.3,
  REACH: 5.5,
  /** The blur radius of the occlusion (texels, two box passes) and its strength. */
  BLUR: 3,
  AO: 2.4,
  /** Light is stored halved (two overlapping panels stay under 1). */
  LIGHT_SCALE: 2,
  /** The wells' curbs count this much toward the occlusion (they are low; the railing above lets light through). */
  CURB_OCC: 0.45,
  /** The curb's width around a void (offices-view draws it; the floor stops at it). */
  CURB: 0.15,
} as const;

const { CHUNK, CELL, GRID } = OFFICES;
/** Texels on a side of one chunk's tile. */
export const TILE = CHUNK * BAKE.RES;

/** Where a panel really hangs: centred on a ceiling tile across, its middle on a grid line along (the 60 cm grid). */
export const panelSpot = (x: number, y: number) => ({ x: Math.round((x - 0.3) / 0.6) * 0.6 + 0.3, y: Math.round(y / 0.6) * 0.6 });

/** Which flicker group a flickering panel is in, by place (so the copies on the other storeys flicker with it). */
export function flickerGroup(x: number, y: number): 0 | 1 {
  const h = Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(y * 10), 19349663);
  return ((h >>> 3) & 1) as 0 | 1;
}

/** The wall edge west (axis "y") or south (axis "x") of a global cell, if it has a wall. */
export function edgeSeg(seed: number, axis: "x" | "y", gx: number, gy: number): Seg | null {
  const kind = edgeKind(seed, axis, gx, gy);
  if (kind === "open") return null;
  const x0 = gx * CELL;
  const y0 = gy * CELL;
  return { axis, x0, y0, x1: axis === "x" ? x0 + CELL : x0, y1: axis === "y" ? y0 + CELL : y0, kind, gap: kind === "door" ? doorGap(seed, axis, gx, gy) : undefined };
}

export interface BakedTile {
  cx: number;
  cy: number;
  /** TILE x TILE texels, RGBA, row j = plan y (cy * CHUNK + (j + 0.5) / RES), column i = plan x. */
  data: Uint8Array;
}

/** Bakes one chunk's tile. Deterministic; a few milliseconds. */
export function bakeChunk(seed: number, cx: number, cy: number): BakedTile {
  const { RES, MARGIN } = BAKE;
  const N = (CHUNK + 2 * MARGIN) * RES;
  const ox = cx * CHUNK - MARGIN;
  const oy = cy * CHUNK - MARGIN;
  const solid = new Uint8Array(N * N);
  const occ = new Float32Array(N * N);
  // a rect's texels: those whose centre lies within half a texel of it (a 20 cm wall on the 8 m grid is 2 texels thick)
  const raster = (r: Rect, fn: (k: number) => void) => {
    const i0 = Math.max(0, Math.ceil((r.x0 - ox) * RES - 1));
    const i1 = Math.min(N - 1, Math.floor((r.x1 - ox) * RES));
    const j0 = Math.max(0, Math.ceil((r.y0 - oy) * RES - 1));
    const j1 = Math.min(N - 1, Math.floor((r.y1 - oy) * RES));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * N + i);
  };
  // the walls and curbs of the cells around the chunk (one cell past its edges covers the margin)
  const g0x = cx * GRID - 1;
  const g0y = cy * GRID - 1;
  type Lamp = { x: number; y: number; state: LightState };
  const lamps: Lamp[] = [];
  for (let gy = g0y; gy <= g0y + GRID + 1; gy++)
    for (let gx = g0x; gx <= g0x + GRID + 1; gx++) {
      for (const axis of ["x", "y"] as const) {
        const s = edgeSeg(seed, axis, gx, gy);
        if (s)
          for (const b of segBoxes(s))
            raster(b, (k) => {
              solid[k] = 1;
              occ[k] = 1;
            });
      }
      if (gx === DOCK_CELL.gx && gy === DOCK_CELL.gy)
        for (const r of dockShaftRects())
          raster(r, (k) => {
            solid[k] = 1;
            occ[k] = 1;
          });
      const well = wellOf(seed, gx, gy);
      if (well) {
        const h = well.hole;
        const c = BAKE.CURB;
        const ring: Rect[] = [
          { x0: h.x0 - c, x1: h.x1 + c, y0: h.y0 - c, y1: h.y0 },
          { x0: h.x0 - c, x1: h.x1 + c, y0: h.y1, y1: h.y1 + c },
          { x0: h.x0 - c, x1: h.x0, y0: h.y0, y1: h.y1 },
          { x0: h.x1, x1: h.x1 + c, y0: h.y0, y1: h.y1 },
        ];
        for (const r of ring) raster(r, (k) => (occ[k] = Math.max(occ[k], BAKE.CURB_OCC)));
      }
      for (const l of cellLights(seed, gx, gy, 0, well)) if (l.state !== "dead") lamps.push({ ...panelSpot(l.x, l.y), state: l.state });
    }

  // occlusion: two box blurs (close to a gaussian), then darkening by how much solid is around
  const blurred = boxBlur(boxBlur(occ, N, BAKE.BLUR), N, BAKE.BLUR);

  // light, on the tile's texels only
  const T = TILE;
  const off = MARGIN * RES; // the tile's first texel in the raster
  const light = [new Float32Array(T * T), new Float32Array(T * T), new Float32Array(T * T)];
  const reach2 = BAKE.REACH * BAKE.REACH;
  const spread2 = BAKE.SPREAD * BAKE.SPREAD;
  const fade0 = BAKE.REACH - 1.5;
  for (const lamp of lamps) {
    const band = lamp.state === "on" ? 0 : 1 + flickerGroup(lamp.x, lamp.y);
    const lx = (lamp.x - ox) * RES; // in raster texels (continuous)
    const ly = (lamp.y - oy) * RES;
    const R = BAKE.REACH * RES;
    const i0 = Math.max(off, Math.floor(lx - R));
    const i1 = Math.min(off + T - 1, Math.ceil(lx + R));
    const j0 = Math.max(off, Math.floor(ly - R));
    const j1 = Math.min(off + T - 1, Math.ceil(ly + R));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5 - lx) / RES;
        const dy = (j + 0.5 - ly) / RES;
        const d2 = dx * dx + dy * dy;
        if (d2 > reach2) continue;
        if (!clear(solid, N, lx, ly, i + 0.5, j + 0.5)) continue;
        const q = 1 + d2 / spread2;
        const d = Math.sqrt(d2);
        const fade = d < fade0 ? 1 : 1 - (d - fade0) / (BAKE.REACH - fade0);
        light[band][(j - off) * T + (i - off)] += (fade * fade) / (q * q);
      }
  }

  const data = new Uint8Array(T * T * 4);
  for (let j = 0; j < T; j++)
    for (let i = 0; i < T; i++) {
      const k = j * T + i;
      const ao = Math.max(0, Math.min(1, 1 - BAKE.AO * blurred[(j + off) * N + (i + off)]));
      data[k * 4] = Math.round(ao * 255);
      for (let b = 0; b < 3; b++) data[k * 4 + 1 + b] = Math.round(Math.min(1, light[b][k] / BAKE.LIGHT_SCALE) * 255);
    }
  return { cx, cy, data };
}

/** Whether the straight line between two raster points (texel units) crosses no wall texel (half-texel steps). */
function clear(solid: Uint8Array, N: number, x0: number, y0: number, x1: number, y1: number): boolean {
  const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2);
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const i = Math.floor(x0 + (x1 - x0) * t);
    const j = Math.floor(y0 + (y1 - y0) * t);
    if (solid[j * N + i]) return false;
  }
  return true;
}

/** A separable box blur of radius r (texels), edges clamped. */
function boxBlur(src: Float32Array, N: number, r: number): Float32Array {
  const tmp = new Float32Array(N * N);
  const out = new Float32Array(N * N);
  const w = 2 * r + 1;
  for (let j = 0; j < N; j++) {
    let acc = 0;
    for (let i = -r - 1; i < r; i++) acc += src[j * N + Math.min(N - 1, Math.max(0, i))];
    for (let i = 0; i < N; i++) {
      acc += src[j * N + Math.min(N - 1, i + r)] - src[j * N + Math.max(0, i - r - 1)];
      tmp[j * N + i] = acc / w;
    }
  }
  for (let i = 0; i < N; i++) {
    let acc = 0;
    for (let j = -r - 1; j < r; j++) acc += tmp[Math.min(N - 1, Math.max(0, j)) * N + i];
    for (let j = 0; j < N; j++) {
      acc += tmp[Math.min(N - 1, j + r) * N + i] - tmp[Math.max(0, j - r - 1) * N + i];
      out[j * N + i] = acc / w;
    }
  }
  return out;
}

/** A baked value at a plan point inside a tile (nearest texel; tests and calibration). */
export function sampleTile(t: BakedTile, x: number, y: number): { ao: number; steady: number; flicker: [number, number] } {
  const i = Math.min(TILE - 1, Math.max(0, Math.floor((x - t.cx * CHUNK) * BAKE.RES)));
  const j = Math.min(TILE - 1, Math.max(0, Math.floor((y - t.cy * CHUNK) * BAKE.RES)));
  const k = (j * TILE + i) * 4;
  const L = (v: number) => (v / 255) * BAKE.LIGHT_SCALE;
  return { ao: t.data[k] / 255, steady: L(t.data[k + 1]), flicker: [L(t.data[k + 2]), L(t.data[k + 3])] };
}
