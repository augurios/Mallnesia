import { readFileSync } from "node:fs";
import { PLANS, CELL, FLOOR_H, CEIL_H, WALK } from "./config.mts";
import { floors, at } from "./grid.mts";
import { geo, boxGeo } from "./geo.mts";

// ---- secret-hallway doors ------------------------------------------------------------------------
// Double doors from docs/floorplans/secret_doors.json (or a single leaf, `leaves: 1`: the storeroom's). Each door is a root node ("door_<id>", extras
// carry its placement) with one pivot node per leaf ("door_<id>_a/_b", extras.sign = which way +angle
// swings it). src/engine/doors.ts animates the pivots. A lintel above the leaves goes into "walls".

export const DOOR_T = 0.06; // leaf thickness
export const SWING: Record<string, [number, number]> = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }; // (x, z) in three.js coords

export interface DoorDef { id: string; floor: number; x: number; y: number; axis: "x" | "y"; width: number; swing: string; leadsTo?: string; lock?: string; style?: "steel" | "closet"; depth?: number; leaves?: 1 | 2; mallOnly?: boolean }
export const doorData = JSON.parse(readFileSync(`${PLANS}/secret_doors.json`, "utf8")) as { height: number; doors: DoorDef[] };


export function buildDoors() {
return doorData.doors.map((d) => {
  const fi = d.floor - 1;
  const half = d.width / 2;
  const [sx, sz] = SWING[d.swing];
  const y0 = fi * FLOOR_H;
  // The door line must sit on walkable cells on both sides, or it is in the wrong place.
  const along = d.axis === "x" ? [1, 0] : [0, 1];
  const across = d.axis === "x" ? [0, 1] : [1, 0];
  for (const off of [-half + CELL / 2, 0, half - CELL / 2])
    for (const side of [-CELL, CELL]) {
      const px = d.x + along[0] * off + across[0] * side;
      const py = d.y + along[1] * off + across[1] * side;
      if (at(floors[fi], Math.floor(px / CELL), Math.floor(py / CELL)) !== WALK)
        console.warn(`door ${d.id}: (${px}, ${py}) is not walkable; check its position`);
    }

  // Lintel: closes the gap between the leaves and the dropped ceiling.
  // Same thickness as the leaves, so their faces are flush and the closed door shows no step or seam.
  // A steel door (style steel, or the storeroom's closet) fills its doorway's reveal (`depth`): the lintel is as deep as
  // the wall, and a steel frame lines the opening (jambs and head, a stop bead each side of the leaves).
  const t = d.style ? (d.depth ?? DOOR_T) : DOOR_T;
  const lx = d.axis === "x" ? half : t / 2;
  const lz = d.axis === "x" ? t / 2 : half;
  const add = (name: string, g: ReturnType<typeof boxGeo>) => {
    const wg = geo(name);
    const base = wg.pos.length / 3;
    wg.pos.push(...g.pos);
    wg.nrm.push(...g.nrm);
    for (const k of g.idx) wg.idx.push(base + k);
  };
  add("walls", boxGeo(d.x - lx, d.x + lx, y0 + doorData.height + (d.style ? 0.06 : 0), y0 + CEIL_H, -d.y - lz, -d.y + lz));
  if (d.style) {
    const F = 0.06; // the frame's face width
    const ax = d.axis === "x";
    const box = (a0: number, a1: number, b0: number, b1: number, yA: number, yB: number) =>
      ax ? boxGeo(d.x + a0, d.x + a1, y0 + yA, y0 + yB, -d.y - b1, -d.y - b0) : boxGeo(d.x + b0, d.x + b1, y0 + yA, y0 + yB, -d.y - a1, -d.y - a0);
    const h = doorData.height;
    // jambs (inside the reveal, the whole depth) and the head
    for (const s of [-1, 1]) add("door_steel", box(s > 0 ? half - 0.012 : -half, s > 0 ? half : -half + 0.012, -t / 2, t / 2, 0, h + F));
    add("door_steel", box(-half, half, -t / 2, t / 2, h, h + F));
    // the casing on both faces: a flat band round the opening, proud of the wall
    for (const s of [-1, 1]) {
      const f = (s * t) / 2;
      const [b0, b1] = s > 0 ? [f, f + 0.012] : [f - 0.012, f];
      add("door_steel", box(-half - F, -half, b0, b1, 0, h + F));
      add("door_steel", box(half, half + F, b0, b1, 0, h + F));
      add("door_steel", box(-half - F, half + F, b0, b1, h, h + F));
    }
    // the stop bead the leaves close against (the door's own line)
    add("door_steel", box(-half, half, -DOOR_T / 2 - 0.016, -DOOR_T / 2, h - 0.03, h));
  }

  return { d, y0, half, sx, sz };
});
}
