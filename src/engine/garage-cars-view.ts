import * as THREE from "three";
import { CAR_PAINT, CAR_TYPES, VAN_PAINT, type CarType } from "./garage-cars";
import type { Box, Car } from "./garage-gen";
import { styleBlockout } from "./materials";
import { GARAGE_AO } from "./garage-ao";

// The parked cars of the garage views (garage-view.ts): the kit pieces car_<type>.glb (scripts/kit/cars.mts), loaded
// once and shared by every garage and strip view. Each view draws its cars as instanced copies of the shared geometry,
// one instanced mesh per type, material and level (near or far), the paint colour per car; each frame `lod` sends every
// car to near, far or not drawn (behind the camera, or past the fog). Number plates are a merged mesh per view, drawn
// from one shared texture of made-up Costa Rican plates.

interface Part {
  geo: THREE.BufferGeometry;
  material: THREE.Material;
  paint: boolean;
}
interface Model {
  near: Part[];
  far: Part[];
  /** The car's centre (its own frame) and radius, for culling. */
  center: THREE.Vector3;
  radius: number;
}

const models = new Map<CarType, Model>();
const roots: THREE.Object3D[] = [];

/** Copies an attribute into plain floats (the kit files may store them quantized). */
function floats(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
  return new THREE.BufferAttribute(out, a.itemSize);
}

/** The mesh's geometry in the piece's own frame (its node transform baked in), with only what the shaders use. */
function bake(mesh: THREE.Mesh, root: THREE.Object3D): THREE.BufferGeometry {
  const src = mesh.geometry;
  const g = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "_wear"]) {
    const a = src.getAttribute(name);
    if (a) g.setAttribute(name, floats(a));
  }
  if (src.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array as ArrayLike<number>), 1));
  const rel = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
  g.applyMatrix4(rel);
  return g;
}

/** Hands the loaded car pieces to every garage view made from now on (missing ones fall back to the plain boxes). */
export function setGarageCars(pieces: Partial<Record<CarType, THREE.Object3D | null>>, detail: boolean) {
  for (const [type, root] of Object.entries(pieces) as [CarType, THREE.Object3D | null][]) {
    if (!root) continue;
    root.updateMatrixWorld(true);
    const near: Part[] = [];
    const far: Part[] = [];
    const box = new THREE.Box3();
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const material = o.material as THREE.Material;
      if (o.name === "collider" || material.name === "barrier") return; // the collision box (the garage has its own)
      const geo = bake(o, root);
      const paint = material.name === "car_paint";
      // the paint is tinted per car by the instance colour, which multiplies the material's
      if (paint) (material as THREE.MeshStandardMaterial).color.setRGB(1, 1, 1);
      // tinted glass: the flashlight shows the seats behind it
      if (material.name === "car_glass") Object.assign(material, { transparent: true, opacity: 0.62, depthWrite: false });
      const isFar = o.name.endsWith("_far");
      (isFar ? far : near).push({ geo, material, paint });
      if (!isFar) {
        geo.computeBoundingBox();
        box.union(geo.boundingBox!);
      }
    });
    if (!near.length) continue;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    models.set(type, { near, far, center: sphere.center, radius: sphere.radius });
    roots.push(root);
  }
  styleGarageCars(detail);
}

/** The cars' surface detail (wear, dust, orange peel), on or off with the quality preset. */
export function styleGarageCars(detail: boolean) {
  for (const root of roots) {
    styleBlockout(root, detail, { light: false }); // (the garage has its own light: garage-view.ts)
    // at the garage's ambient level, like the rest of it (garage-view.ts); styleBlockout sets the shader hook afresh each time
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.Material;
      const before = m.onBeforeCompile.bind(m);
      const key = m.customProgramCacheKey.bind(m);
      m.onBeforeCompile = (sh, r) => {
        before(sh, r);
        sh.fragmentShader = sh.fragmentShader.replace("#include <aomap_fragment>", `#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= ${GARAGE_AO.AMBIENT.toFixed(3)};\nreflectedLight.indirectSpecular *= ${GARAGE_AO.AMBIENT.toFixed(3)};`);
      };
      m.customProgramCacheKey = () => `${key()}-garage`;
      m.needsUpdate = true;
    });
  }
}

export const hasGarageCars = () => models.size > 0;

/** Near cars within this distance (m), none past `draw`; set from the quality preset. */
export const carLod = { near: 24, draw: 70 };
const HYSTERESIS = 1.5;

// ---- number plates: white, a blue band across the top with "COSTA RICA", black characters (made up, never real)
const PLATE_COLS = 8;
const PLATE_ROWS = 8;
let plateTexture: THREE.CanvasTexture | null = null;
function plates(): THREE.CanvasTexture {
  if (plateTexture) return plateTexture;
  const W = 128;
  const H = 64;
  const c = document.createElement("canvas");
  c.width = W * PLATE_COLS;
  c.height = H * PLATE_ROWS;
  const g = c.getContext("2d")!;
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const letters = "BCDFGHJKLMNPRSTVWXYZ";
  for (let k = 0; k < PLATE_COLS * PLATE_ROWS; k++) {
    const x = (k % PLATE_COLS) * W;
    const y = Math.floor(k / PLATE_COLS) * H;
    const dirt = 205 + Math.floor(r() * 40);
    g.fillStyle = `rgb(${dirt},${dirt},${dirt - 8})`;
    g.fillRect(x + 2, y + 2, W - 4, H - 4);
    g.fillStyle = "#1f3f8f";
    g.fillRect(x + 2, y + 2, W - 4, 12);
    g.fillStyle = "#e9e9e4";
    g.font = "bold 9px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("COSTA RICA", x + W / 2, y + 8.5);
    const text =
      r() < 0.55
        ? `${letters[Math.floor(r() * letters.length)]}${letters[Math.floor(r() * letters.length)]}${letters[Math.floor(r() * letters.length)]}-${String(Math.floor(r() * 1000)).padStart(3, "0")}`
        : String(100000 + Math.floor(r() * 899999));
    g.fillStyle = "#141414";
    g.font = "bold 34px sans-serif";
    g.fillText(text, x + W / 2, y + 40, W - 14);
    g.strokeStyle = "rgba(20,20,20,0.6)";
    g.lineWidth = 2;
    g.strokeRect(x + 3, y + 3, W - 6, H - 6);
    // road grime from the bottom up
    const grad = g.createLinearGradient(0, y + H, 0, y + H * 0.4);
    grad.addColorStop(0, `rgba(60,50,40,${0.25 + r() * 0.35})`);
    grad.addColorStop(1, "rgba(60,50,40,0)");
    g.fillStyle = grad;
    g.fillRect(x + 2, y + 2, W - 4, H - 4);
  }
  plateTexture = new THREE.CanvasTexture(c);
  plateTexture.colorSpace = THREE.SRGBColorSpace;
  plateTexture.anisotropy = 4;
  return plateTexture;
}

export interface CarsView {
  group: THREE.Group;
  /** Near, far or not drawn, for every car, as seen by `camera` (its matrices up to date). */
  lod(camera: THREE.Camera): void;
  dispose(): void;
}

const placeMatrix = (c: Car, out: THREE.Matrix4) => out.makeRotationY(c.heading).setPosition(c.x, 0, -c.y);

/** Whether the plan segment (ax, ay)-(bx, by) passes through the box (slab test). */
function crosses(b: Box, ax: number, ay: number, bx: number, by: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  if (Math.abs(dx) < 1e-9) {
    if (ax <= b.x0 || ax >= b.x1) return false;
  } else {
    let a = (b.x0 - ax) / dx;
    let c = (b.x1 - ax) / dx;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
    if (t0 >= t1) return false;
  }
  if (Math.abs(dy) < 1e-9) return ay > b.y0 && ay < b.y1;
  let a = (b.y0 - ay) / dy;
  let c = (b.y1 - ay) / dy;
  if (a > c) [a, c] = [c, a];
  return Math.max(t0, a) < Math.min(t1, c);
}

/**
 * The cars of one layout, or null when no car pieces are loaded. `parent` is the view's group: the cars are placed
 * in its frame. `walls`: the layout's walls (floor to slab), in its plan frame: a car none of whose centre and two ends
 * can be seen past them is not drawn.
 */
export function createCarsView(cars: readonly Car[], parent: THREE.Object3D, walls: readonly Box[] = []): CarsView | null {
  if (!models.size || !cars.length) return null;
  const group = new THREE.Group();
  group.name = "garage-cars";
  const owned: { dispose(): void }[] = [];
  interface Bucket {
    cars: Car[];
    matrices: THREE.Matrix4[];
    near: THREE.InstancedMesh[];
    far: THREE.InstancedMesh[];
    model: Model;
    wasFar: Uint8Array;
  }
  const buckets: Bucket[] = [];
  const color = new THREE.Color();
  for (const [type, model] of models) {
    const list = cars.filter((c) => c.type === type);
    if (!list.length) continue;
    const matrices = list.map((c) => placeMatrix(c, new THREE.Matrix4()));
    const make = (parts: Part[]) =>
      parts.map((p) => {
        const inst = new THREE.InstancedMesh(p.geo, p.material, list.length);
        inst.frustumCulled = false; // culled per car in lod()
        if (p.paint)
          list.forEach((c, k) => inst.setColorAt(k, color.setHex(c.van ? VAN_PAINT : CAR_PAINT[c.paint % CAR_PAINT.length])));
        group.add(inst);
        owned.push({ dispose: () => inst.dispose() });
        return inst;
      });
    const b: Bucket = { cars: list, matrices, near: make(model.near), far: make(model.far), model, wasFar: new Uint8Array(list.length) };
    // until the first lod() every car is drawn near (the warm-up compiles them so), and none far
    for (const inst of b.near) {
      matrices.forEach((m, k) => inst.setMatrixAt(k, m));
      inst.count = list.length;
    }
    for (const inst of b.far) {
      inst.count = 0;
      inst.visible = false;
    }
    buckets.push(b);
  }

  // the plates, front and rear of every car (the van's too: it is a car someone parked)
  const tex = plates();
  const pos: number[] = [];
  const uv: number[] = [];
  const v = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  for (const c of cars) {
    const size = CAR_TYPES[c.type];
    placeMatrix(c, m4);
    const cell = c.plate % (PLATE_COLS * PLATE_ROWS);
    const u0 = (cell % PLATE_COLS) / PLATE_COLS;
    const v1 = 1 - Math.floor(cell / PLATE_COLS) / PLATE_ROWS;
    const v0 = v1 - 1 / PLATE_ROWS;
    const u1 = u0 + 1 / PLATE_COLS;
    for (const [p, dir] of [[size.plateFront, 1], [size.plateRear, -1]] as const) {
      const x = p.x + dir * 0.012;
      // facing out along +x (front) or -x (rear): the plate's right-hand side is -z at the front, +z at the back
      const corners = [
        [x, p.y - 0.075, 0.15 * dir, u0, v0],
        [x, p.y - 0.075, -0.15 * dir, u1, v0],
        [x, p.y + 0.075, -0.15 * dir, u1, v1],
        [x, p.y + 0.075, 0.15 * dir, u0, v1],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [cx, cy, cz, cu, cv] = corners[k];
        v.set(cx, cy, cz).applyMatrix4(m4);
        pos.push(v.x, v.y, v.z);
        uv.push(cu, cv);
      }
    }
  }
  const plateGeo = new THREE.BufferGeometry();
  plateGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  plateGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  plateGeo.computeVertexNormals();
  const plateMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  group.add(new THREE.Mesh(plateGeo, plateMat));
  owned.push(plateGeo, plateMat);
  parent.add(group);

  const frustum = new THREE.Frustum();
  const projView = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  const center = new THREE.Vector3();
  const sphere = new THREE.Sphere();
  const counts = [0, 0];
  const local = new THREE.Vector3();
  const inverse = new THREE.Matrix4();
  /** Whether walls hide all of the car from the eye at plan (ex, ey). */
  const hidden = (c: Car, ex: number, ey: number) => {
    const reach = c.l / 2 - 0.3;
    const hx = Math.cos(c.heading) * reach;
    const hy = Math.sin(c.heading) * reach;
    for (const [px, py] of [[c.x, c.y], [c.x + hx, c.y + hy], [c.x - hx, c.y - hy]]) {
      const x0 = Math.min(ex, px);
      const x1 = Math.max(ex, px);
      const y0 = Math.min(ey, py);
      const y1 = Math.max(ey, py);
      if (!walls.some((b) => b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1 && crosses(b, ex, ey, px, py))) return false;
    }
    return true;
  };
  return {
    group,
    lod(camera) {
      group.updateWorldMatrix(true, false); // (a garage just moved into place has not been drawn yet)
      frustum.setFromProjectionMatrix(projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      eye.setFromMatrixPosition(camera.matrixWorld);
      const world = group.matrixWorld;
      local.copy(eye).applyMatrix4(inverse.copy(world).invert()); // the eye in the layout's frame: plan (x, -z)
      for (const b of buckets) {
        counts[0] = counts[1] = 0;
        for (let k = 0; k < b.cars.length; k++) {
          center.copy(b.model.center).applyMatrix4(b.matrices[k]).applyMatrix4(world);
          const d = eye.distanceTo(center);
          if (d - b.model.radius > carLod.draw || !frustum.intersectsSphere(sphere.set(center, b.model.radius))) continue;
          if (walls.length && hidden(b.cars[k], local.x, -local.z)) continue;
          const far = b.far.length > 0 && d > carLod.near + (b.wasFar[k] ? 0 : HYSTERESIS);
          b.wasFar[k] = far ? 1 : 0;
          const lvl = far ? 1 : 0;
          const slot = counts[lvl]++;
          for (const inst of far ? b.far : b.near) {
            inst.setMatrixAt(slot, b.matrices[k]);
            if (inst.instanceColor) inst.setColorAt(slot, color.setHex(b.cars[k].van ? VAN_PAINT : CAR_PAINT[b.cars[k].paint % CAR_PAINT.length]));
          }
        }
        for (const [lvl, list] of [b.near, b.far].entries())
          for (const inst of list) {
            inst.count = counts[lvl];
            inst.visible = counts[lvl] > 0;
            if (counts[lvl]) {
              inst.instanceMatrix.needsUpdate = true;
              if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            }
          }
      }
    },
    dispose() {
      owned.forEach((d) => d.dispose());
      group.removeFromParent();
    },
  };
}
