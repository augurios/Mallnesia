// The garage's parked cars, as kit pieces (car_<type>.glb): the kinds in the reference photos (reference/photos/garage_*.jpg):
// a small hatchback, a compact sedan, a compact crossover with black cladding, a big boxy 4x4 with its spare wheel on
// the back door, an old compact pickup with chrome bumpers and a pipe rack over its bed, and the recurring minivan.
// Sizes and plate places are shared with the game (src/engine/garage-cars.ts).
//
// The cars are modeled by script in Blender (scripts/cars/build_cars.py, see scripts/cars/README.md) and committed as
// scripts/cars/models/car_<type>.glb: one node per material ("car_paint", "car_glass", ...) and its far version
// ("car_paint_far", ...). This reads them as pieces: the near parts get the wear bake like every kit piece, and the far
// version is drawn as Blender made it (`far`: the simplifier would prune the thin glass and the wheels' faces, which
// left holes).
// Frame: nose along +x, y up, z across (the car's left, the driver's side, is -z).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { Geo } from "../blockout/geo.mts";
import { CAR_TYPES, type CarType } from "../../src/engine/garage-cars.ts";
import type { Piece } from "./pieces.mts";

const MODELS = new URL("../cars/models/", import.meta.url);
const MATERIALS = ["car_paint", "car_glass", "car_trim", "car_metal", "car_lamp", "car_interior"];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** The file's nodes as Geo, by node name. */
async function nodes(file: URL): Promise<Map<string, Geo>> {
  const doc = await io.read(file.pathname);
  const out = new Map<string, Geo>();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const name = node.getName();
    if (!MATERIALS.includes(name.replace(/_far$/, ""))) throw new Error(`${file.pathname}: unexpected node "${name}"`);
    const g = out.get(name) ?? new Geo();
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION")!.getArray()!;
      const nrm = prim.getAttribute("NORMAL")!.getArray()!;
      const at = g.pos.length / 3;
      for (let i = 0; i < pos.length; i += 3) {
        const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
        g.pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
        const [a, b, c] = [nrm[i], nrm[i + 1], nrm[i + 2]];
        g.nrm.push(m[0] * a + m[4] * b + m[8] * c, m[1] * a + m[5] * b + m[9] * c, m[2] * a + m[6] * b + m[10] * c);
      }
      const idx = prim.getIndices()?.getArray();
      if (idx) for (const k of idx) g.idx.push(at + k);
      else for (let k = 0; k < pos.length / 3; k++) g.idx.push(at + k);
    }
    out.set(name, g);
  }
  return out;
}

const TYPES = Object.keys(CAR_TYPES) as CarType[];
const FILES = new Map(await Promise.all(TYPES.map(async (t) => [t, await nodes(new URL(`car_${t}.glb`, MODELS))] as const)));

export function carPiece(type: CarType): Piece {
  const size = CAR_TYPES[type];
  const parts: Record<string, Geo> = {};
  const far: Record<string, Geo> = {};
  for (const [name, g] of FILES.get(type)!) (name.endsWith("_far") ? far : parts)[name.replace(/_far$/, "")] = g;
  // (triangles longer than 0.9 m split so the wear bake has points on the big panels; finer doubles the triangles)
  return { parts, far, collider: { hx: size.l / 2, hz: size.w / 2, h: size.h }, radius: size.l / 2, refine: 0.9 };
}

export const CAR_PIECES: Record<string, () => Piece> = Object.fromEntries(TYPES.map((t) => [`car_${t}`, () => carPiece(t)]));
