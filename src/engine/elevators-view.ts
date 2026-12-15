import * as THREE from "three";
import { CAR, CAR_BUTTONS, CAR_INDICATOR, CALL, COP_FACE, EL, LANDING_INDICATOR, SHAFTS, type LandingPlace } from "./elevators-geom.ts";
import type { Car, Elevators, Where } from "./elevators.ts";

// The elevators' look (elevators.ts has the rules): the cars behind the landings, the leaves sliding open, the floor
// indicators lit over every door and inside the cars, the call lamps and the lit button in a car, the car's light, and
// the car docked in the office level or the garage with its landing there. The mall's landings themselves are props
// (`elevator_landing`). Pieces come from scripts/kit/pieces.mts (elevator_car, elevator_leaf, ...), one InstancedMesh per
// material for the cars and for the leaves, so all of them cost a few draw calls. The cars are only drawn while they
// can be seen: their doors open, or the player inside.

const FLOOR_HEIGHT = 5; // walk.ts
/** The car's ceiling light: one point light, moved to the car the player is in or near (always in the scene, so
 *  turning it off and on never changes the number of lights, which would recompile every shader). */
const LIGHT = { color: 0xfff0d2, intensity: 2.2, distance: 4.5, near: 6 };
const LED = "#ff7a1c"; // the indicators' amber segments
const LAMP = 0xffd9a0; // a lit button's ring

/** Loads a kit piece's scene, or null if it is missing. */
export type PieceLoader = (name: string) => Promise<THREE.Object3D | null>;

export interface ElevatorsView {
  group: THREE.Group;
  /** The car light (added to the scene at load, before the warm-up). */
  light: THREE.PointLight;
  /** Loads the pieces; until then nothing is drawn (the game works the same). */
  load(piece: PieceLoader): Promise<void>;
  /** The dock's landing piece and leaves for a level (the garage's look, or the office tower's). */
  dockLook(style: "garage" | "office"): void;
  /** Shows one of everything (for the shader warm-up), until `update` next runs or the returned function hides it again. */
  wake(): () => void;
  /** Draws the cars, leaves, indicators and lamps for this frame. `where`: the area shown; `inCar`: the car the player is in. */
  update(where: Where, inCar: Car | null, eye: THREE.Vector3): void;
}

/** One indicator: a small plane with its own canvas, redrawn only when its text changes. */
class Indicator {
  readonly mesh: THREE.Mesh;
  private ctx: CanvasRenderingContext2D | null;
  private tex: THREE.CanvasTexture | null;
  private text = "\u0000";
  constructor(w: number, h: number) {
    const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
    if (canvas) {
      canvas.width = 128;
      canvas.height = Math.round((128 * h) / w);
    }
    this.ctx = canvas?.getContext("2d") ?? null;
    this.tex = canvas ? new THREE.CanvasTexture(canvas) : null;
    if (this.tex) this.tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    this.mesh.renderOrder = 2;
  }
  set(text: string) {
    if (text === this.text || !this.ctx || !this.tex) return;
    this.text = text;
    const { canvas } = this.ctx;
    const c = this.ctx;
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (text) {
      // a dot-matrix look: the text drawn bold, then cut into rows of dots by clearing thin lines
      c.fillStyle = LED;
      c.shadowColor = LED;
      c.shadowBlur = 6;
      c.font = `bold ${Math.round(canvas.height * 0.78)}px "Courier New", monospace`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
      c.shadowBlur = 0;
      c.globalCompositeOperation = "destination-out";
      for (let y = 0; y < canvas.height; y += 4) c.fillRect(0, y, canvas.width, 1);
      for (let x = 0; x < canvas.width; x += 4) c.fillRect(x, 0, 1, canvas.height);
      c.globalCompositeOperation = "source-over";
    }
    this.tex.needsUpdate = true;
  }
}

/** A world matrix for something placed in a landing's frame at (lx, y, lz), turned `turn` more about y. */
function frameMatrix(p: LandingPlace, h: number, lx: number, y: number, lz: number, turn = 0, out = new THREE.Matrix4()): THREE.Matrix4 {
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  // three.js: world x = lx cos + lz sin, world z = -lx sin + lz cos; the landing stands at (x, h, -y)
  out.makeRotationY(p.yaw + turn);
  out.setPosition(p.x + lx * c + lz * s, h + y, -p.y - lx * s + lz * c);
  return out;
}

/** Past this distance (m) a car or a leaf is drawn with its far version. */
const LOD = 12;

/** Instanced copies of a piece, near and far versions: each frame begin(), add() the ones drawn, end(). Only those are drawn. */
class Copies {
  private near: THREE.InstancedMesh[] = [];
  private far: THREE.InstancedMesh[] = [];
  private n = [0, 0];
  constructor(root: THREE.Object3D, max: number, group: THREE.Group) {
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || (o.material as THREE.Material).name === "barrier") return;
      const inst = new THREE.InstancedMesh(o.geometry, o.material, max);
      inst.name = `elevator:${o.name}`;
      inst.frustumCulled = false;
      inst.count = 0;
      inst.visible = false;
      group.add(inst);
      (o.name.endsWith("_far") ? this.far : this.near).push(inst);
    });
  }
  begin() {
    this.n = [0, 0];
  }
  add(mx: THREE.Matrix4, far: boolean) {
    const k = far && this.far.length ? 1 : 0;
    for (const inst of k ? this.far : this.near) inst.setMatrixAt(this.n[k], mx);
    this.n[k]++;
  }
  /** One copy of each, near and far (the warm-up compiles them). */
  wake() {
    for (const inst of [...this.near, ...this.far]) {
      inst.count = 1;
      inst.visible = true;
    }
  }
  end() {
    for (const [k, list] of [this.near, this.far].entries())
      for (const inst of list) {
        inst.count = this.n[k];
        inst.visible = this.n[k] > 0;
        if (this.n[k]) inst.instanceMatrix.needsUpdate = true;
      }
  }
}

export function createElevatorsView(elev: Elevators): ElevatorsView {
  const group = new THREE.Group();
  group.name = "elevators";
  const light = new THREE.PointLight(LIGHT.color, 0, LIGHT.distance, 2);
  group.add(light);
  let cars: Copies | null = null;
  let leaves: Copies | null = null; // the mall's 12 landings' 24 leaves, then the dock's 2
  let garageLeaves: Copies | null = null;
  let dockLanding: { office: THREE.Object3D | null; garage: THREE.Object3D | null } = { office: null, garage: null };
  let dockStyle: "garage" | "office" = "office";
  const m = new THREE.Matrix4();
  // indicators: per shaft, one over each floor's landing and one in the car; the dock has the same pair
  const landingInd = SHAFTS.map(() => [0, 1, 2].map(() => new Indicator(LANDING_INDICATOR.w, LANDING_INDICATOR.h)));
  const carInd = [...SHAFTS, null].map(() => new Indicator(CAR_INDICATOR.w, CAR_INDICATOR.h));
  const dockInd = new Indicator(LANDING_INDICATOR.w, LANDING_INDICATOR.h);
  for (const i of [...landingInd.flat(), ...carInd, dockInd]) group.add(i.mesh);
  // lamps: a lit call button per landing, a lit button per car (a small glowing disc on the ring)
  const lampMat = new THREE.MeshBasicMaterial({ color: LAMP, toneMapped: false });
  const lampGeo = new THREE.CircleGeometry(0.017, 16);
  const callLamps = SHAFTS.map(() => [0, 1, 2].map(() => new THREE.Mesh(lampGeo, lampMat)));
  const carLamps = [...SHAFTS, null].map(() => new THREE.Mesh(lampGeo, lampMat));
  for (const l of [...callLamps.flat(), ...carLamps]) {
    l.visible = false;
    group.add(l);
  }
  /** Places a flat thing (an indicator, a lamp) in a landing's frame, facing the hall (+x) or into the car (-x). */
  const put = (o: THREE.Object3D, p: LandingPlace, h: number, lx: number, y: number, lz: number, intoCar: boolean) => {
    frameMatrix(p, h, lx, y, lz, intoCar ? -Math.PI / 2 : Math.PI / 2, m);
    o.matrixAutoUpdate = false;
    o.matrix.copy(m);
  };
  // the landings' indicators and call lamps never move
  SHAFTS.forEach((s, k) =>
    [0, 1, 2].forEach((f) => {
      put(landingInd[k][f].mesh, s, f * FLOOR_HEIGHT, LANDING_INDICATOR.x, LANDING_INDICATOR.y, 0, false);
      put(callLamps[k][f], s, f * FLOOR_HEIGHT, CALL.x + 0.0115, CALL.y + 0.07, CALL.z, false);
    }),
  );

  const carHeight = (c: Car) => (c.where === "mall" ? c.floor * FLOOR_HEIGHT : 0);
  const pos = new THREE.Vector3();
  /** Adds a copy placed by `mx`, near or far by its distance from the eye. */
  const addAt = (into: Copies, mx: THREE.Matrix4, eye: THREE.Vector3) => into.add(mx, pos.setFromMatrixPosition(mx).distanceTo(eye) > LOD);
  /** Both leaves of a car's doors at one landing (h: that floor's height; open 0..1). */
  const addLeaves = (p: LandingPlace, h: number, open: number, into: Copies, eye: THREE.Vector3) => {
    const w = EL.door / 2 + 0.0015;
    for (const s of [-1, 1]) addAt(into, frameMatrix(p, h, EL.leaf - EL.leafT / 2, 0, s * (w + 0.0015 + open * EL.door), s > 0 ? Math.PI : 0, m), eye);
  };

  return {
    group,
    light,
    async load(piece) {
      const [car, leaf, leafG, office, garage] = await Promise.all(["elevator_car", "elevator_leaf", "elevator_leaf_garage", "elevator_landing_office", "elevator_landing_garage"].map(piece));
      if (car) cars = new Copies(car, SHAFTS.length + 1, group);
      if (leaf) leaves = new Copies(leaf, SHAFTS.length * 3 * 2 + 2, group);
      if (leafG) garageLeaves = new Copies(leafG, 2, group);
      const keepNear = (o: THREE.Object3D | null) => {
        o?.traverse((n) => {
          if (n instanceof THREE.Mesh && (n.name.endsWith("_far") || (n.material as THREE.Material).name === "barrier")) n.visible = false;
        });
        if (o) {
          o.visible = false;
          group.add(o);
        }
        return o;
      };
      dockLanding = { office: keepNear(office), garage: keepNear(garage) };
    },
    dockLook(style) {
      dockStyle = style;
    },
    wake() {
      for (const c of [cars, leaves, garageLeaves]) c?.wake();
      const flat = [dockLanding.office, dockLanding.garage, ...landingInd.flat().map((i) => i.mesh), ...carInd.map((i) => i.mesh), dockInd.mesh, ...callLamps.flat(), ...carLamps];
      for (const o of flat) if (o) o.visible = true;
      return () => {
        for (const c of [cars, leaves, garageLeaves]) {
          c?.begin();
          c?.end();
        }
        for (const o of flat) if (o) o.visible = false;
      };
    },
    update(where, inCar, eye) {
      cars?.begin();
      leaves?.begin();
      garageLeaves?.begin();
      // the mall's cars and leaves (none outside the mall)
      elev.cars.forEach((c, k) => {
        const shown = where === "mall" && (c.door > 0.001 || inCar === c);
        if (cars && shown) addAt(cars, frameMatrix(c.place, carHeight(c), 0, 0, 0, 0, m), eye);
        for (let f = 0; f < 3; f++) {
          if (leaves && where === "mall") addLeaves(c.place, f * FLOOR_HEIGHT, c.floor === f ? c.door : 0, leaves, eye);
          landingInd[k][f].set(where === "mall" ? elev.shown(c) : ""); // (dark at night until the mall wakes the car)
          landingInd[k][f].mesh.visible = where === "mall";
          callLamps[k][f].visible = where === "mall" && c.calls[f] && elev.lit(c);
        }
        carInd[k].set(elev.shown(c));
        carInd[k].mesh.visible = shown;
        if (shown) put(carInd[k].mesh, c.place, carHeight(c), CAR_INDICATOR.x - 0.0125, CAR_INDICATOR.y, 0, true);
        const btn = c.lit ? CAR_BUTTONS.find((b) => b.id === c.lit) : null;
        carLamps[k].visible = shown && !!btn && elev.lit(c);
        if (btn) put(carLamps[k], c.place, carHeight(c), COP_FACE - 0.0105, btn.y, btn.z, true);
      });
      // the dock: its car, its leaves (the garage's own look), its landing, indicators and lamp
      const d = elev.dockCar && elev.dockCar.where === where ? elev.dockCar : null;
      const garageDock = !!d && dockStyle === "garage";
      if (cars && d && (d.door > 0.001 || inCar === d)) addAt(cars, frameMatrix(d.place, 0, 0, 0, 0, 0, m), eye);
      if (d && leaves && !garageDock) addLeaves(d.place, 0, d.door, leaves, eye);
      if (d && garageLeaves && garageDock) addLeaves(d.place, 0, d.door, garageLeaves, eye);
      for (const style of ["office", "garage"] as const) {
        const o = dockLanding[style];
        if (!o) continue;
        o.visible = !!d && dockStyle === style;
        if (d && o.visible) {
          o.matrixAutoUpdate = false;
          o.matrix.copy(frameMatrix(d.place, 0, 0, 0, 0, 0, m));
          o.updateMatrixWorld(true);
        }
      }
      const dc = carInd[SHAFTS.length];
      dc.mesh.visible = !!d && (d.door > 0.001 || inCar === d);
      dockInd.mesh.visible = !!d;
      if (d) {
        dc.set(d.display);
        dockInd.set(d.display);
        put(dc.mesh, d.place, 0, CAR_INDICATOR.x - 0.0125, CAR_INDICATOR.y, 0, true);
        put(dockInd.mesh, d.place, 0, LANDING_INDICATOR.x, LANDING_INDICATOR.y, 0, false);
      }
      const dl = carLamps[SHAFTS.length];
      const dbtn = d?.lit ? CAR_BUTTONS.find((b) => b.id === d.lit) : null;
      dl.visible = !!dbtn;
      if (d && dbtn) put(dl, d.place, 0, COP_FACE - 0.0105, dbtn.y, dbtn.z, true);
      cars?.end();
      leaves?.end();
      garageLeaves?.end();
      // the car light: in the car the player is in, or the nearest one with its doors open, within reach
      let lit: Car | null = inCar;
      if (!lit) {
        let best = LIGHT.near;
        for (const c of [...elev.carsIn(where)]) {
          if (c.door <= 0.001 || !elev.lit(c)) continue;
          const [x, , z] = [c.place.x, 0, -c.place.y];
          const dist = Math.hypot(x - eye.x, carHeight(c) + 1.5 - eye.y, z - eye.z);
          if (dist < best) {
            best = dist;
            lit = c;
          }
        }
      }
      if (lit && !elev.lit(lit)) lit = null; // a dark car has no light (the player is never in one: it wakes for them)
      if (lit) {
        frameMatrix(lit.place, carHeight(lit), (CAR.x0 + CAR.x1) / 2, CAR.h - 0.25, 0, 0, m);
        light.position.setFromMatrixPosition(m);
        light.intensity = LIGHT.intensity * (inCar === lit ? 1 : Math.max(lit.door, 0.15)) * (lit.flick > 0 && Math.floor(lit.flick * 14) % 2 === 0 ? 0.15 : 1);
      } else light.intensity = 0;
    },
  };
}
