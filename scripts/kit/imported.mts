// Geometry from an imported model (scripts/kit/polyhaven/, written by scripts/kit/import-polyhaven.mts) for a kit
// piece to fit and place like its own parts. The model keeps its own textured material: a piece lists the part in
// `textured` with the file, and scripts/build-props.mts copies that material into the piece file instead of making
// one from the palette (and leaves the part out of the wear bake: its textures already carry the wear).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { Geo } from "../blockout/geo.mts";

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** Every primitive of the file as one Geo, in the file's own frame, with its texture coordinates (TEXCOORD_0). */
export async function importedGeo(file: string): Promise<Geo> {
  const doc = await io.read(file);
  const g = new Geo();
  g.uv = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION")!.getArray()!;
      const nrm = prim.getAttribute("NORMAL")!.getArray()!;
      const uv = prim.getAttribute("TEXCOORD_0")?.getArray();
      const base = g.pos.length / 3;
      for (let i = 0; i < pos.length; i += 3) {
        const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
        g.pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
        const [a, b, c] = [nrm[i], nrm[i + 1], nrm[i + 2]];
        g.nrm.push(m[0] * a + m[4] * b + m[8] * c, m[1] * a + m[5] * b + m[9] * c, m[2] * a + m[6] * b + m[10] * c); // no scale in these files
      }
      for (let i = 0; i < pos.length / 3; i++) g.uv.push(uv ? uv[i * 2] : 0, uv ? uv[i * 2 + 1] : 0);
      const idx = prim.getIndices()?.getArray();
      if (idx) for (const k of idx) g.idx.push(base + k);
      else for (let k = 0; k < pos.length / 3; k++) g.idx.push(base + k);
    }
  }
  return g;
}
