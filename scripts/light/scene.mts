// The mall as the night-light bake sees it (scripts/build-light.mts): two ray-traceable meshes in world space, the
// blockout and the placed kit pieces, each triangle tagged with what a ray that meets it finds there:
//   SOLID   anything that stops the light (walls, slabs, the roof's steel, a table),
//   SKY     the atrium pyramids' glazing (roof_glass): the night sky's glow comes in through it,
//   STREET  the south front's shutters (src/engine/shutters-geom.ts, drawn by the game, not in the blockout): the
//           street's light comes in through their holes.
// Glass, the glass balustrades, water and the collision-only meshes are left out: light goes through them.
// Things that move (escalator steps, elevator cars, the loose chair) are not in either file, so they cast nothing.
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { MeshBVH } from "three-mesh-bvh";
import { MeshoptSimplifier } from "meshoptimizer";
import { OUT, FLOOR_H } from "../blockout/config.mts";
import { shutterBays } from "../../src/engine/shutters-geom.ts";

export const SOLID = 0;
export const SKY = 1;
export const STREET = 2;

/** How far a kit piece's bake copy may stray from its shape (m): the map's texels are 25 cm, its shadows softer still. */
const KIT_ERROR = 0.04;

/** Blockout materials light passes through (or that are never drawn). */
const CLEAR = new Set(["glass", "rails", "water", "barrier", "floor_ramp"]);

export interface LightScene {
  mall: MeshBVH;
  kit: MeshBVH;
  /** Per vertex of each mesh: its class (SOLID, SKY, STREET). A triangle's class is its first vertex's. */
  mallClass: Uint8Array;
  triangles: { mall: number; kit: number };
}

const toAB = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

/** Collects world-space triangles (positions only, unindexed) and a class per vertex. */
class Soup {
  pos: number[] = [];
  cls: number[] = [];
  private v = new THREE.Vector3();
  add(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, cls: number) {
    const p = geometry.attributes.position;
    const idx = geometry.index;
    const n = idx ? idx.count : p.count;
    for (let k = 0; k < n; k++) {
      this.v.fromBufferAttribute(p, idx ? idx.getX(k) : k).applyMatrix4(matrix);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.cls.push(cls);
    }
  }
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, cls: number) {
    for (const v of [a, b, c, a, c, d]) {
      this.pos.push(v.x, v.y, v.z);
      this.cls.push(cls);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(this.pos), 3));
    const count = this.pos.length / 3;
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: count }, (_, i) => i), 1));
    return g;
  }
}

const isClear = (m: THREE.Material) => {
  const s = m as THREE.MeshStandardMaterial;
  return CLEAR.has(m.name) || (s.transparent && s.opacity < 0.6);
};

/** A piece's parts as one welded mesh in its own frame, simplified to KIT_ERROR (thin parts under it pruned away). */
function simplified(parts: THREE.Mesh[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const weld = new Map<string, number>();
  const v = new THREE.Vector3();
  for (const o of parts) {
    const p = o.geometry.attributes.position;
    const index = o.geometry.index;
    const n = index ? index.count : p.count;
    for (let k = 0; k < n; k++) {
      v.fromBufferAttribute(p, index ? index.getX(k) : k).applyMatrix4(o.matrixWorld);
      const key = `${Math.round(v.x * 1000)},${Math.round(v.y * 1000)},${Math.round(v.z * 1000)}`;
      let at = weld.get(key);
      if (at === undefined) {
        at = pos.length / 3;
        weld.set(key, at);
        pos.push(v.x, v.y, v.z);
      }
      idx.push(at);
    }
  }
  const [out] = MeshoptSimplifier.simplify(Uint32Array.from(idx), Float32Array.from(pos), 3, 0, KIT_ERROR, ["ErrorAbsolute", "Prune"]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(pos), 3));
  g.setIndex(new THREE.BufferAttribute(out, 1));
  return g;
}

export async function loadLightScene(): Promise<LightScene> {
  await MeshoptSimplifier.ready;
  const mall = new Soup();
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(toAB(readFileSync(OUT)), "");
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.Material;
    if (m.name === "roof_glass") mall.add(o.geometry, o.matrixWorld, SKY);
    else if (!isClear(m)) mall.add(o.geometry, o.matrixWorld, SOLID);
  });
  // the shutters' curtains: each bay a plane on the line, from the floor up to its head (above it the bulkhead, in the
  // blockout, stops the light). Plan y is north, so three's z is -y.
  for (const bay of shutterBays()) {
    const y0 = bay.fi * FLOOR_H;
    const y1 = y0 + bay.head;
    const a0 = new THREE.Vector3(bay.a[0], y0, -bay.a[1]);
    const b0 = new THREE.Vector3(bay.b[0], y0, -bay.b[1]);
    mall.quad(a0, b0, b0.clone().setY(y1), a0.clone().setY(y1), STREET);
  }

  // the kit pieces where props.json puts them, their far versions where they have one (the shapes, a centimetre off)
  const kit = new Soup();
  const manifest = JSON.parse(readFileSync("public/models/props.json", "utf8")) as { pieces: Record<string, string>; instances: Record<string, number[]> };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({ name: "no_textures", loadTexture: () => Promise.resolve(null as unknown as THREE.Texture) }));
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const mx = new THREE.Matrix4();
  for (const [name, url] of Object.entries(manifest.pieces)) {
    const flat = manifest.instances[name];
    if (!flat?.length) continue;
    const root = (await loader.parseAsync(toAB(readFileSync(url.replace("./", "public/"))), "")).scene;
    root.updateMatrixWorld(true);
    const near: THREE.Mesh[] = [];
    const far: THREE.Mesh[] = [];
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.Material;
      if (m.name === "barrier" || isClear(m)) return;
      (o.name.endsWith("_far") ? far : near).push(o);
    });
    // a material with no far version keeps its near one (every far node is named after its material)
    const farNames = new Set(far.map((o) => o.name.slice(0, -4)));
    const parts = [...far, ...near.filter((o) => !farNames.has(o.name))];
    const piece = simplified(parts);
    for (let i = 0; i < flat.length; i += 4) {
      q.setFromAxisAngle(up, flat[i + 3]);
      mx.compose(p.set(flat[i], flat[i + 1], flat[i + 2]), q, one);
      kit.add(piece, mx, SOLID);
    }
  }

  const mallGeom = mall.geometry();
  const kitGeom = kit.geometry();
  return {
    mall: new MeshBVH(mallGeom, {}),
    kit: new MeshBVH(kitGeom, {}),
    mallClass: Uint8Array.from(mall.cls),
    triangles: { mall: mall.pos.length / 9, kit: kit.pos.length / 9 },
  };
}

/** The scene in shared memory, for the bake's worker threads (built once, read by all). */
export interface SharedLightScene {
  mall: SharedBVH;
  kit: SharedBVH;
  mallClass: Uint8Array;
}
interface SharedBVH {
  position: Float32Array;
  index: Uint32Array;
  roots: ArrayBuffer[];
}

function shared<T extends Float32Array | Uint32Array | Uint8Array>(a: T): T {
  const s = new SharedArrayBuffer(a.byteLength);
  const out = new (a.constructor as new (b: SharedArrayBuffer) => T)(s);
  out.set(a);
  return out;
}
function shareBVH(bvh: MeshBVH): SharedBVH {
  const data = MeshBVH.serialize(bvh, { cloneBuffers: false });
  return {
    position: shared(bvh.geometry.attributes.position.array as Float32Array),
    index: shared(data.index as Uint32Array),
    roots: data.roots.map((r) => {
      const s = new SharedArrayBuffer(r.byteLength);
      new Uint8Array(s).set(new Uint8Array(r));
      return s as unknown as ArrayBuffer;
    }),
  };
}
function bvhFrom(s: SharedBVH): MeshBVH {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(s.position, 3));
  g.setIndex(new THREE.BufferAttribute(s.index, 1));
  return MeshBVH.deserialize({ version: 1, roots: s.roots, index: s.index, indirectBuffer: null } as unknown as Parameters<typeof MeshBVH.deserialize>[0], g, { setIndex: false });
}

export function shareLightScene(scene: LightScene): SharedLightScene {
  return { mall: shareBVH(scene.mall), kit: shareBVH(scene.kit), mallClass: shared(scene.mallClass) };
}
export function lightSceneFrom(s: SharedLightScene): LightScene {
  return { mall: bvhFrom(s.mall), kit: bvhFrom(s.kit), mallClass: s.mallClass, triangles: { mall: s.mall.index.length / 3, kit: s.kit.index.length / 3 } };
}
