import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { watcherOpacity, type Watcher, type WatcherLook } from "./watchers";
import { FLOOR_HEIGHT } from "./walk";
import { stageLift } from "./stage";

// How the watchers look: ordinary people in what anyone wears to a mall (a woman in a mauve tee and jeans, a man in an
// olive jacket, a young man in a dark red hoodie with the hood up, and the guard himself, cap and badge, without his
// flashlight: what lets a watcher pass for him on a camera feed), and every one of them without a face: skin pulled
// smooth over where the eyes, nostrils and mouth should be. The models are public/models/watchers/<look>.glb (MPFB, CC0;
// built by scripts/watchers/build.sh), fetched by `load` once the game is ready; until they arrive, or if they fail,
// stand-ins made of a few primitives are drawn instead.
// They are lit like any object, so in the dark they are only what the flashlight shows. They hold perfectly still in a
// held pose (`stand`, or `sit45`/`sit50` on a seat that high); the head faces the player (a sitter's turns on the neck)
// and, held in the flashlight's beam, slowly tilts over (`Watcher.tilt`). A hint the player came close to dissolves
// (`watcherOpacity`): every material is dithered by its opacity (`alphaHash`), always on, so it stays in the opaque
// pass and no shader changes when one fades.

export const WATCHER_LOOKS: WatcherLook[] = ["shopper", "jacket", "hoodie", "guardlike"];
export const watcherUrl = (look: WatcherLook) => `./models/watchers/${look}.glb`;

/** How far the head goes over in the beam (radians): a roll to one side, the chin a little down. */
const TILT_ROLL = 0.24;
const TILT_PITCH = 0.08;
/** How much of a turn toward the player the neck takes (the head the rest). */
const NECK_SHARE = 0.4;

/** A loaded glTF, as GLTFLoader returns it (only what is used here). */
export interface WatcherGltf {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

const POOL = 6; // up to four around the player and two on the security feeds (FeedWatchers)

export interface WatchersView {
  object: THREE.Object3D;
  /** True once the models are in and prepared (or failed, and the stand-ins stay). */
  readonly ready: boolean;
  /** Fetches the four models, once. `prepare` gets each ready before it is used (compiles, uploads its textures). */
  load(prepare?: (model: THREE.Object3D) => Promise<void>): Promise<void>;
  update(list: Watcher[], seconds: number): void;
  dispose(): void;
}

/** One way of drawing a person in a pool slot: a stand-in, or a copy of a look's model. */
interface Body {
  object: THREE.Object3D;
  setOpacity(opacity: number): void;
  /** Poses it for the watcher this frame (seat, head turn, tilt). */
  pose(w: Watcher): void;
  dispose(): void;
}

export function createWatchersView(fetchModel?: (url: string) => Promise<WatcherGltf>): WatchersView {
  const root = new THREE.Group();
  root.name = "watchers";
  const standIns = createStandIns();
  const protos = new Map<WatcherLook, WatcherGltf>();
  // the copy of each look that was warmed up at load: kept (disposing it would release its compiled programs) and
  // given to the first slot that shows that look
  const spares = new Map<WatcherLook, Body>();
  let ready = !fetchModel;
  let loading: Promise<void> | null = null;
  let disposed = false;

  interface Slot {
    person: THREE.Group; // placed and turned each frame
    standIn: Body;
    models: Partial<Record<WatcherLook, Body>>;
    current: Body | null;
  }
  const slots: Slot[] = Array.from({ length: POOL }, () => {
    const person = new THREE.Group();
    person.visible = false;
    root.add(person);
    return { person, standIn: standIns.make(), models: {}, current: null };
  });

  const bodyFor = (slot: Slot, look: WatcherLook): Body => {
    const proto = protos.get(look);
    if (!proto) return slot.standIn;
    let body = slot.models[look];
    if (!body) {
      body = spares.get(look) ?? createModelBody(proto);
      spares.delete(look);
      slot.models[look] = body;
    }
    return body;
  };
  const bound = new Map<number, number>(); // watcher id -> pool slot, so a watcher keeps its person (and its look) while it lives

  return {
    object: root,
    get ready() {
      return ready;
    },
    load(prepare) {
      loading ??= (async () => {
        try {
          if (!fetchModel) return;
          const loaded = await Promise.all(WATCHER_LOOKS.map(async (look) => [look, await fetchModel(watcherUrl(look))] as const));
          if (disposed) return;
          for (const [look, gltf] of loaded) {
            // one copy of each, set up as every copy will be, gets the programs compiled and the textures uploaded
            const warm = createModelBody(gltf);
            await prepare?.(warm.object);
            spares.set(look, warm);
            if (disposed) return;
            protos.set(look, gltf);
          }
        } catch (err) {
          console.warn("watcher models failed to load; using the stand-ins", err);
          protos.clear();
        } finally {
          ready = true;
        }
      })();
      return loading;
    },
    update(list, seconds) {
      const used = new Set<number>();
      for (const w of list) {
        let k = bound.get(w.id);
        if (k === undefined) {
          k = slots.findIndex((_, i) => !used.has(i) && ![...bound.values()].includes(i));
          if (k < 0) continue; // more watchers than people: the extras are simply not drawn
          bound.set(w.id, k);
        }
        used.add(k);
        const slot = slots[k];
        const body = bodyFor(slot, w.look);
        if (slot.current !== body) {
          if (slot.current) slot.person.remove(slot.current.object);
          slot.person.add(body.object);
          slot.current = body;
        }
        if (body === slot.standIn) standIns.dress(body, w);
        slot.person.visible = true;
        body.setOpacity(watcherOpacity(w));
        slot.person.position.set(w.x, w.floor * FLOOR_HEIGHT + stageLift(w.floor, w.x, w.y, true), -w.y);
        slot.person.rotation.y = w.facing;
        // a sitter keeps its own size, so its feet stay on the floor and its seat under it
        slot.person.scale.setScalar(w.seat ? 1 : w.height);
        // a very slow sway; frozen ones stand perfectly still
        slot.person.rotation.z = w.frozen ? 0 : 0.012 * Math.sin(seconds * 0.8 + w.id);
        body.pose(w);
      }
      for (const [id, k] of [...bound]) {
        if (!used.has(k) || !list.some((w) => w.id === id)) {
          bound.delete(id);
          slots[k].person.visible = false;
        }
      }
    },
    dispose() {
      disposed = true;
      for (const slot of slots) for (const body of Object.values(slot.models)) body?.dispose();
      for (const body of spares.values()) body.dispose();
      standIns.dispose();
      root.removeFromParent();
    },
  };
}

// ---- the models ---------------------------------------------------------------------------------------------------

const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _p = new THREE.Quaternion();
const _d = new THREE.Quaternion();
const _axis = new THREE.Vector3();
const _fwd = new THREE.Vector3();

/** Turns a bone by `delta`, a rotation given in world space, about its own pivot. `parentWorld`: its parent's world rotation. */
function turnBone(bone: THREE.Object3D, parentWorld: THREE.Quaternion, delta: THREE.Quaternion) {
  // local' = parent^-1 * delta * parent * local
  _p.copy(parentWorld).invert().multiply(delta).multiply(parentWorld);
  bone.quaternion.premultiply(_p);
}

/** A copy of a look's model (its own skeleton and materials, the geometry and textures shared with the others). */
function createModelBody(gltf: WatcherGltf): Body {
  const model = cloneSkinned(gltf.scene);
  model.rotation.y = Math.PI / 2; // the model faces +z; a watcher faces local +x
  const object = new THREE.Group();
  object.add(model);
  const mats: THREE.MeshStandardMaterial[] = [];
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false; // skinned: the bind-pose bounds do not follow the pose
    const m = (mesh.material as THREE.MeshStandardMaterial).clone(); // its own opacity
    m.alphaHash = true;
    m.transparent = false;
    m.depthWrite = true;
    mesh.material = m;
    mats.push(m);
  });
  const mixer = new THREE.AnimationMixer(model);
  const clips = new Map(gltf.animations.map((a) => [a.name, a]));
  let neck: THREE.Object3D | undefined;
  let head: THREE.Object3D | undefined;
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone && o.name === "neck_01") neck = o;
    if ((o as THREE.Bone).isBone && o.name === "head") head = o;
  });
  const base = { neck: new THREE.Quaternion(), head: new THREE.Quaternion() };
  let pose = "";
  const setPose = (name: string) => {
    if (name === pose) return;
    const clip = clips.get(name) ?? clips.get("stand");
    if (!clip) return;
    mixer.stopAllAction();
    mixer.clipAction(clip).reset().play();
    mixer.update(0); // a held pose: written once
    if (neck) base.neck.copy(neck.quaternion);
    if (head) base.head.copy(head.quaternion);
    pose = name;
  };
  setPose("stand");
  return {
    object,
    setOpacity(opacity) {
      for (const m of mats) m.opacity = opacity;
    },
    pose(w) {
      setPose(w.seat ? (w.seat.height > 0.475 ? "sit50" : "sit45") : "stand");
      if (!neck || !head) return;
      neck.quaternion.copy(base.neck);
      head.quaternion.copy(base.head);
      const turn = w.headTurn ?? 0;
      const tilt = w.tilt ?? 0;
      if (turn === 0 && tilt === 0) return;
      object.updateWorldMatrix(true, true);
      // the turn toward the player, about the world's up: part on the neck, the rest on the head
      neck.parent!.getWorldQuaternion(_q);
      turnBone(neck, _q, _d.setFromAxisAngle(UP, turn * NECK_SHARE));
      _q.multiply(neck.quaternion); // the head's parent (the neck) as it is now
      // then the head: the rest of the turn, and the tilt about where it now looks (eased in and out)
      _d.setFromAxisAngle(UP, turn * (1 - NECK_SHARE));
      if (tilt > 0) {
        const e = tilt * tilt * (3 - 2 * tilt);
        const heading = (object.parent?.rotation.y ?? 0) + turn;
        _fwd.set(Math.cos(heading), 0, -Math.sin(heading));
        const side = w.id % 2 ? 1 : -1;
        _d.premultiply(_p.setFromAxisAngle(_fwd, side * TILT_ROLL * e));
        _d.premultiply(_p.setFromAxisAngle(_axis.crossVectors(_fwd, UP).normalize(), -TILT_PITCH * e));
      }
      turnBone(head, _q, _d);
    },
    dispose() {
      mixer.stopAllAction();
      mats.forEach((m) => m.dispose()); // the geometry and textures belong to the loaded model, shared by every copy
    },
  };
}

// ---- the stand-ins -------------------------------------------------------------------------------------------------

const SKINS = [0xb98a69, 0xd2a582, 0x8c6246, 0xc49a78];

interface StandInLook {
  top: number;
  legs: number;
  cap: boolean;
  hood: boolean;
}
const STAND_IN_LOOKS: Record<WatcherLook, StandInLook> = {
  shopper: { top: 0x7a6a8c, legs: 0x2d3340, cap: false, hood: false },
  jacket: { top: 0x3f5a46, legs: 0x1d2024, cap: false, hood: false },
  hoodie: { top: 0x8a3b33, legs: 0x262a31, cap: false, hood: true },
  guardlike: { top: 0x1d2430, legs: 0x1d2430, cap: true, hood: false }, // like the guard's uniform (guard-view.ts)
};

/** Stand-ins built from a few primitives (legs, a jacket or shirt, a head, arms hanging), until the models are in. */
function createStandIns() {
  const geos: THREE.BufferGeometry[] = [];
  const allMats: THREE.Material[] = [];
  const g = <T extends THREE.BufferGeometry>(geo: T) => {
    geos.push(geo);
    return geo;
  };
  const legGeo = g(new THREE.CylinderGeometry(0.075, 0.062, 0.86, 8));
  const torsoGeo = g(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 10));
  const headGeo = g(new THREE.SphereGeometry(0.105, 12, 10));
  const armGeo = g(new THREE.CylinderGeometry(0.04, 0.034, 0.6, 7));
  const capGeo = g(new THREE.CylinderGeometry(0.108, 0.115, 0.07, 12));
  const brimGeo = g(new THREE.BoxGeometry(0.12, 0.012, 0.17));
  const hoodGeo = g(new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62));
  const shoeGeo = g(new THREE.BoxGeometry(0.26, 0.07, 0.11));

  interface StandIn extends Body {
    parts: Record<"top" | "legs" | "skin" | "cap" | "shoe", THREE.MeshStandardMaterial>;
    cap: THREE.Object3D;
    hood: THREE.Object3D;
    look?: WatcherLook;
  }

  const make = (): StandIn => {
    const body = new THREE.Group();
    const mat = (color: number) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, alphaHash: true });
      allMats.push(m);
      return m;
    };
    const parts = { top: mat(0xffffff), legs: mat(0xffffff), skin: mat(0xffffff), cap: mat(0x1d2430), shoe: mat(0x0c0e12) };
    // standing legs: hips at 0.9 m
    const stand = new THREE.Group();
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, parts.legs);
      leg.position.set(0, 0.47, side * 0.1);
      const shoe = new THREE.Mesh(shoeGeo, parts.shoe);
      shoe.position.set(0.06, 0.035, side * 0.1);
      stand.add(leg, shoe);
    }
    // sitting legs: the group sits at the hips (the seat's height), thighs forward along the seat, shins down to the
    // floor (their length is set to the seat's height in pose)
    const sit = new THREE.Group();
    const shins: THREE.Mesh[] = [];
    const sitShoes: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(legGeo, parts.legs);
      thigh.scale.y = 0.5;
      thigh.rotation.z = -Math.PI / 2;
      thigh.position.set(0.2, 0.07, side * 0.1);
      const shin = new THREE.Mesh(legGeo, parts.legs);
      const shoe = new THREE.Mesh(shoeGeo, parts.shoe);
      shins.push(shin);
      sitShoes.push(shoe);
      sit.add(thigh, shin, shoe);
    }
    // everything above the hips, built for standing (hips at 0.9 m); lowered as a whole to sit
    const upper = new THREE.Group();
    const torso = new THREE.Mesh(torsoGeo, parts.top);
    torso.scale.set(0.7, 1, 1.15);
    torso.position.y = 1.23;
    upper.add(torso);
    const arms: THREE.Group[] = [];
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group(); // each arm hangs from a shoulder pivot, so a sitter's can swing onto the lap
      shoulder.position.set(0, 1.5, side * 0.23);
      const arm = new THREE.Mesh(armGeo, parts.top);
      arm.position.y = -0.3;
      shoulder.add(arm);
      upper.add(shoulder);
      arms.push(shoulder);
    }
    // the head turns on the neck (a sitter's toward the player); cap and hood turn with it
    const neck = new THREE.Group();
    neck.position.set(0.01, 1.55, 0);
    const head = new THREE.Mesh(headGeo, parts.skin);
    head.scale.set(0.95, 1.15, 0.95);
    head.position.y = 0.11;
    neck.add(head);
    const cap = new THREE.Group();
    const crown = new THREE.Mesh(capGeo, parts.cap);
    crown.position.set(0, 0.19, 0);
    const brim = new THREE.Mesh(brimGeo, parts.cap);
    brim.position.set(0.09, 0.165, 0);
    cap.add(crown, brim);
    const hood = new THREE.Mesh(hoodGeo, parts.top);
    hood.position.set(-0.01, 0.11, 0);
    neck.add(cap, hood);
    upper.add(neck);
    body.add(stand, sit, upper);
    return {
      object: body,
      parts,
      cap,
      hood,
      setOpacity(opacity) {
        for (const m of Object.values(parts)) m.opacity = opacity;
      },
      pose(w) {
        const seat = w.seat;
        stand.visible = !seat;
        sit.visible = !!seat;
        if (seat) {
          const hips = seat.height;
          sit.position.y = hips;
          shins.forEach((shin, k) => {
            shin.scale.y = hips / 0.86;
            shin.position.set(0.42, -hips / 2, k === 0 ? -0.1 : 0.1);
          });
          sitShoes.forEach((shoe, k) => shoe.position.set(0.48, 0.035 - hips, k === 0 ? -0.1 : 0.1));
          upper.position.y = hips - 0.9;
          for (const arm of arms) arm.rotation.z = 0.6; // hands on the thighs
        } else {
          upper.position.y = 0;
          for (const arm of arms) arm.rotation.z = 0;
        }
        neck.rotation.y = w.headTurn ?? 0;
        const tilt = w.tilt ?? 0;
        neck.rotation.x = (w.id % 2 ? 1 : -1) * TILT_ROLL * tilt * tilt * (3 - 2 * tilt);
      },
      dispose() {},
    };
  };

  return {
    make,
    /** Dresses a stand-in for a watcher's look, the first time it shows that look. */
    dress(b: Body, w: Watcher) {
      const s = b as StandIn;
      if (s.look === w.look) return;
      s.look = w.look;
      const look = STAND_IN_LOOKS[w.look];
      s.parts.top.color.set(look.top);
      s.parts.legs.color.set(look.legs);
      s.parts.skin.color.set(SKINS[w.id % SKINS.length]);
      s.cap.visible = look.cap;
      s.hood.visible = look.hood;
    },
    dispose() {
      geos.forEach((geo) => geo.dispose());
      allMats.forEach((m) => m.dispose());
    },
  };
}
