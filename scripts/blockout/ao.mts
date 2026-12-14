import { mkdirSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { CELL, NX, NY, SOLIDC, EMPTY } from "./config.mts";
import { floors, kindAt, outsideMask } from "./grid.mts";
import { FALSE_WALL } from "../../src/engine/false-wall.ts";

// Baked ambient occlusion for floors and ceilings. The shell's floors are a few huge quads, so per-vertex AO
// would need the whole mall subdivided; a small map in plan space gives the same result at no geometry cost.
// One pixel per grid cell, the three floors stacked (floor 1 at the bottom), 255 = fully open. The shader
// (src/engine/materials.ts) samples it by world position and dims only the ambient light with it.
// Solid cells, and the enclosed gaps between rooms (walled in like solids), darken the cells around them with
// a falloff; holes and the outside do not, since they are open (the outside is glass).
export const AO_PATH = "public/models/ao.png";
const RADIUS = 5; // cells: 2.5 m
const STRENGTH = 0.8; // how dark a floor cell hard against a wall gets, at most
// The stair towers are enclosed wells with the treads in the middle of them, so a flight is dimmer than an open hall even away from the walls:
// this much occlusion is added on every stair-zone cell (on top of the walls' falloff). The stairs' own material samples this map (src/engine/materials.ts).
const STAIR_WELL = 0.22;
const STAIR_KINDS = new Set(["stairzone", "stairzone_o", "stair_landing", "stair_landing_o"]);

/** Occlusion per cell, 0 (open) to 1: the falloff-weighted share of solid cells within RADIUS. */
function occlusion(solid: Uint8Array): Float32Array {
  const out = new Float32Array(NX * NY);
  const taps: [number, number, number][] = [];
  let total = 0;
  for (let dj = -RADIUS; dj <= RADIUS; dj++)
    for (let di = -RADIUS; di <= RADIUS; di++) {
      const d = Math.hypot(di, dj);
      if (d > RADIUS) continue;
      const w = (1 - d / RADIUS) ** 2;
      taps.push([di, dj, w]);
      total += w;
    }
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      let sum = 0;
      for (const [di, dj, w] of taps) {
        const a = i + di;
        const b = j + dj;
        if (a >= 0 && b >= 0 && a < NX && b < NY && solid[b * NX + a]) sum += w;
      }
      out[j * NX + i] = sum / total;
    }
  return out;
}

function png(width: number, height: number, gray: Uint8Array): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "ascii");
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  const raw = Buffer.alloc((width + 1) * height); // each row starts with filter type 0
  for (let y = 0; y < height; y++) Buffer.from(gray.buffer, y * width, width).copy(raw, y * (width + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/**
 * The false wall (src/engine/false-wall.ts) stands between two floor cells, so the grid has no solid there. The cells
 * within reach of it on each side are baked again as if everything across it, along its span, were solid, so its foot
 * darkens like any wall's and it does not give itself away.
 */
function falseWallAO(solid: Uint8Array, occ: Float32Array) {
  const line = Math.round(FALSE_WALL.x / CELL); // cells i < line are west of it
  const j0 = Math.floor(FALSE_WALL.y0 / CELL);
  const j1 = Math.ceil(FALSE_WALL.y1 / CELL);
  for (const side of [-1, 1]) {
    const mask = solid.slice();
    for (let j = j0; j < j1; j++)
      for (let k = 0; k < RADIUS; k++) {
        const i = side < 0 ? line + k : line - 1 - k; // the far side, as seen from this one
        if (i >= 0 && i < NX) mask[j * NX + i] = 1;
      }
    const again = occlusion(mask);
    for (let j = Math.max(0, j0 - RADIUS); j < Math.min(NY, j1 + RADIUS); j++)
      for (let k = 0; k < RADIUS; k++) {
        const i = side < 0 ? line - 1 - k : line + k; // this side
        if (i >= 0 && i < NX && !solid[j * NX + i]) occ[j * NX + i] = Math.max(occ[j * NX + i], again[j * NX + i]);
      }
  }
}

/** Writes the map. Image row f * NY + j is floor f, plan row j (the texture is loaded with flipY off, so row 0 is v = 0). */
export function bakeAO() {
  const height = floors.length * NY;
  const gray = new Uint8Array(NX * height).fill(255);
  let darkest = 255;
  floors.forEach((f, fi) => {
    const solid = new Uint8Array(NX * NY);
    const outside = outsideMask(f);
    for (let c = 0; c < solid.length; c++) solid[c] = f.cls[c] === SOLIDC || (f.cls[c] === EMPTY && !outside[c]) ? 1 : 0;
    const occ = occlusion(solid);
    if (fi === FALSE_WALL.fi) falseWallAO(solid, occ);
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) {
        const well = STAIR_KINDS.has(kindAt(f, i, j)) ? STAIR_WELL : 0;
        const v = Math.round(255 * (1 - STRENGTH * Math.min(1, occ[j * NX + i] * 2 + well)));
        gray[(fi * NY + j) * NX + i] = v;
        if (v < darkest) darkest = v;
      }
  });
  mkdirSync("public/models", { recursive: true });
  const file = png(NX, height, gray);
  writeFileSync(AO_PATH, file);
  console.log(`ao: ${NX}x${height} px, ${(file.length / 1024).toFixed(0)} KB, darkest ${darkest}/255 (cell ${CELL} m)`);
}
