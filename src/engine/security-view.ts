import * as THREE from "three";
import { type Camera, type OfficeRoom, SECURITY, consoleOf, dressing, roomHeading, roomPoint, roomSolids } from "./security";
import { FLOOR_HEIGHT } from "./walk";

// The guard's office: the security console (a metal office desk against the back wall, three small CRTs on it facing
// the way the player stands, the outer two angled in, a plastic chair pulled out to one side) and the office's dressing
// (security.ts, `dressing`: lockers, rack, recorder, cork board, clock, calendar, key cabinet, breaker panel, water
// dispenser, boxes, and what lies on the desk), plus the CCTV camera of the office's CAM 8. One view dresses one room:
// the floor 3 office, or its copy in the office level (`setRoom` moves it to the room the copy is in this visit; its
// camera then hangs from the ceiling). The console's models are CC0 from Poly Haven (public/models/security/, imported
// by scripts/security/import.mts), and so is most of the dressing; the rest are kit pieces (public/models/kit/sec_*,
// scripts/kit/pieces.mts). Until they arrive a few primitives stand in for the console, so it always works. The CRT has
// no screen material of its own, so a plane over each screen carries the glow: a dull green that flickers, more as sanity
// falls. The wall clock runs (the monitors' clock), and the recorder's REC light blinks. `colliders()` and `solids()`
// are plain boxes (the desk and what stands on the floor) for the walk collision; the chair at the desk has none.

export interface SecurityView {
  object: THREE.Object3D;
  /** World-space collision boxes (positions only) for the walk BVH: the desk and the dressing that stands on the floor. */
  colliders(): THREE.BufferGeometry[];
  /** Moves the office into another room (the copy in the office level, a new room each visit), with its CAM 8. */
  setRoom(room: OfficeRoom, camera: Camera): void;
  /** Fetches the models and swaps them in for the stand-in. `prepare` warms the new model up before it shows; `style` gives the kit pieces the game's surfaces. */
  load(prepare?: (model: THREE.Object3D) => Promise<void> | void, style?: (model: THREE.Object3D) => void): Promise<void>;
  /** `clock`: the time the wall clock shows, in seconds since midnight; below CLOCK_BACKWARDS `sanity` its second hand ticks backwards. */
  update(seconds: number, glitch: number, clock: number, sanity: number): void;
  /** Near or far models by the camera's distance (meters); nothing at all past `drawDistance` (in the fog, like the kit
   *  pieces), nor while `seen` is false (the room cannot be seen: security.ts, `roomDrawn`). */
  lod(camera: THREE.Camera, distance: number, drawDistance: number, seen?: boolean): void;
  dispose(): void;
}

/** A loaded glTF, as GLTFLoader returns it (only what is used here). */
export interface SecurityGltf {
  scene: THREE.Object3D;
}

const FILE_URL = (name: string) => `./models/security/${name}.glb`;
const KIT_URL = (name: string) => `./models/kit/${name}.glb`;
const FAR_SUFFIX = "_far";

/** The desk top's height (m): the Poly Haven desk is 0.79 m tall. */
const DESK_TOP = 0.7875;
/**
 * The three CRTs in the console's frame (+x = the way the screens face, z along the desk): set back from the front
 * edge, the middle one straight and the outer two turned in toward the player's spot.
 */
const CRTS: { x: number; z: number; turn: number }[] = [
  { x: -0.12, z: -0.62, turn: -0.35 },
  { x: -0.14, z: 0, turn: 0 },
  { x: -0.12, z: 0.62, turn: 0.35 },
];
/** The chair: on the player's side, pulled out and turned a little, clear of the spot in front (1.4 m out). */
const CHAIR = { x: 1.0, z: 0.85, turn: 0.5 };
/** The glow plane over a CRT's screen, in the model's own frame (front = +z). */
const SCREEN = { x: -0.012, y: 0.258, z: 0.124, w: 0.3, h: 0.225 };
/** The CCTV camera's lens in its model's frame (front = +z): the eye sits just in front of it. */
const LENS = { y: 0.09, z: 0.394 };
/** The wall clock's hands (public/models/security/clock.glb), and how long each takes to go round (s). */
const HANDS: [string, number][] = [
  ["wall_clock_hours_hand", 12 * 3600],
  ["wall_clock_minute_hand", 3600],
  ["wall_clock_second_hand", 60],
];
/** The copy's light spill (see `spills`): green patches on the floor, in the room (`ry` a share of its depth) and outside
 *  its doorway (`ry` meters past the door wall), `size` meters across. */
const SPILL = {
  color: new THREE.Color(0.05, 0.32, 0.18),
  opacity: 0.75,
  patches: [
    { inRoom: true, ry: 0.36, size: 5 },
    { inRoom: false, ry: 2.0, size: 3.6 },
  ],
};
/** Below this sanity the second hand ticks backwards. */
const CLOCK_BACKWARDS = 0.3;

/** The plan heading of a room-frame facing (radians from +ry toward +rx). */
const faceHeading = (room: OfficeRoom, face: number) => roomHeading(room, Math.sin(face), Math.cos(face));

export function createSecurityView(fetchModel: ((url: string) => Promise<SecurityGltf>) | undefined, initialRoom: OfficeRoom, initialCamera: Camera): SecurityView {
  let room = initialRoom;
  let cam = initialCamera;
  const root = new THREE.Group();
  root.name = "security-office";
  const consoleRoot = new THREE.Group();
  consoleRoot.name = "security-console";
  root.add(consoleRoot);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const std = (color: number, rough = 0.8, metal = 0) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    mats.push(m);
    return m;
  };
  const box = (parent: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  // the screens' glow, shared by the stand-in and the models
  const screens: THREE.MeshBasicMaterial[] = CRTS.map(() => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.5, 0.28) });
    mats.push(m);
    return m;
  });
  const screenGeo = new THREE.PlaneGeometry(SCREEN.w, SCREEN.h);
  geos.push(screenGeo);

  // the stand-in: a desk, three boxy monitors, a chair (shown until the models arrive, or if they never do)
  const hx = 1.0;
  const hy = 0.48;
  const standIn = new THREE.Group();
  const desk = std(0x2b2f36, 0.7, 0.2);
  const top = std(0x1b1d22, 0.5, 0.1);
  box(standIn, hy * 2, 0.05, hx * 2, top, 0, DESK_TOP - 0.025, 0);
  box(standIn, hy * 2 - 0.1, DESK_TOP - 0.05, 0.06, desk, 0, (DESK_TOP - 0.05) / 2, -hx + 0.1);
  box(standIn, hy * 2 - 0.1, DESK_TOP - 0.05, 0.06, desk, 0, (DESK_TOP - 0.05) / 2, hx - 0.1);
  box(standIn, 0.06, DESK_TOP - 0.1, hx * 1.8, desk, -hy + 0.05, (DESK_TOP - 0.1) / 2 + 0.05, 0);
  const bezel = std(0x0d0e10, 0.6, 0.3);
  CRTS.forEach((c, k) => {
    const g = new THREE.Group();
    g.position.set(c.x, DESK_TOP, c.z);
    g.rotation.y = c.turn;
    box(g, 0.35, 0.41, 0.4, bezel, -0.05, 0.205, 0);
    const face = new THREE.Mesh(screenGeo, screens[k]);
    face.rotation.y = Math.PI / 2;
    face.position.set(0.126, SCREEN.y, -SCREEN.x);
    g.add(face);
    standIn.add(g);
  });
  const chairMat = std(0xb8b8b0, 0.6);
  const chairStandIn = new THREE.Group();
  chairStandIn.position.set(CHAIR.x, 0, CHAIR.z);
  chairStandIn.rotation.y = CHAIR.turn;
  box(chairStandIn, 0.5, 0.05, 0.5, chairMat, 0, 0.45, 0);
  box(chairStandIn, 0.05, 0.4, 0.5, chairMat, 0.25, 0.7, 0);
  standIn.add(chairStandIn);
  consoleRoot.add(standIn);

  // the dressing and the camera, once loaded: one object per `dressing(room)` entry, in that order
  let model: THREE.Group | null = null;
  const placedItems: THREE.Object3D[] = [];
  let cctv: THREE.Object3D | null = null;
  let cctvMount: THREE.Object3D[] = [];
  const poleMat = std(0x1c1d20, 0.6, 0.3);
  const poleGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 8);
  geos.push(poleGeo);
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.visible = false;
  root.add(pole);
  // the screens' light spilling out of the copy's dark room (findable: Augusto could not find it, 2026-12-27): a soft
  // green on its floor in front of the desk and on the corridor floor outside its doorway, unfogged so it shows down a
  // corridor like the exit's glow; it flickers with the screens. Only in the office level (the mall's office is on a lit hall).
  const spillTex = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const g = cv.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.45)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  })();
  const spillMat = new THREE.MeshBasicMaterial({ map: spillTex, color: SPILL.color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  mats.push(spillMat);
  const spillGeo = new THREE.PlaneGeometry(1, 1);
  spillGeo.rotateX(-Math.PI / 2);
  geos.push(spillGeo);
  const spills = SPILL.patches.map(() => {
    const m = new THREE.Mesh(spillGeo, spillMat);
    m.visible = false;
    m.renderOrder = 2;
    root.add(m);
    return m;
  });
  const nearFar: [THREE.Object3D[], THREE.Object3D[]] = [[], []];
  let showingFar = false;
  let hidden = false;
  const hands: { node: THREE.Object3D; base: number; period: number }[] = [];
  const recLights: THREE.Object3D[] = [];
  /** Registers a loaded copy's meshes for the LOD switch (and hides kit colliders): `_far` ones start hidden. */
  const track = (o: THREE.Object3D) =>
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      if ((m.material as THREE.Material).name === "barrier") {
        m.visible = false; // a kit piece's collider: the room's own boxes are the collision
        return;
      }
      const far = m.name.endsWith(FAR_SUFFIX);
      nearFar[far ? 1 : 0].push(m);
      m.visible = !far;
    });
  /** A copy of a loaded model placed in the console's frame; its front (+z) turned to face local `turn` from +x. */
  const inConsole = (source: THREE.Object3D, x: number, y: number, z: number, turn: number) => {
    const o = source.clone(true);
    o.position.set(x, y, z);
    o.rotation.y = Math.PI / 2 + turn; // +z (the model's front) to +x, then the turn
    track(o);
    return o;
  };

  /** Puts the console, the dressing and the camera where the room says. */
  const place = () => {
    const c = consoleOf(room);
    const base = room.floor * FLOOR_HEIGHT;
    consoleRoot.position.set(c.x, base, -c.y);
    // local +x is the way the screens face; the console is built facing +x then turned to the room's facing
    consoleRoot.rotation.y = c.facing;
    dressing(room).forEach((d, k) => {
      const o = placedItems[k];
      if (!o) return;
      const p = roomPoint(room, d.rx, d.ry);
      const heading = faceHeading(room, d.face);
      const [px, py] = [Math.cos(heading), Math.sin(heading)];
      o.position.set(p.x, base + d.h, -p.y);
      o.rotation.order = "YXZ";
      // a Poly Haven model's front is +z, a kit piece's +x
      o.rotation.set(d.tilt ?? 0, d.model.startsWith("kit:") ? Math.atan2(py, px) : Math.atan2(px, -py), 0);
    });
    const dc = (room.door[0] + room.door[1]) / 2;
    SPILL.patches.forEach((p, k) => {
      const at = roomPoint(room, p.inRoom ? room.W / 2 + (dc - room.W / 2) * 0.35 : dc, p.inRoom ? room.D * p.ry : room.D + room.wall + p.ry);
      spills[k].position.set(at.x, room.floor * FLOOR_HEIGHT + 0.012 + k * 0.002, -at.y);
      spills[k].scale.set(p.size, 1, p.size);
      spills[k].visible = !!cam.offices;
    });
    if (cctv) {
      // the lens just behind the eye, looking along the camera's heading and tilt
      const h = ((cam.heading * Math.PI) / 180) as number;
      const tilt = cam.tilt ?? SECURITY.TILT;
      const eye = new THREE.Vector3(cam.x, cam.floor * FLOOR_HEIGHT + (cam.height ?? SECURITY.HEIGHT), -cam.y);
      cctv.rotation.order = "YXZ";
      cctv.rotation.set(tilt, Math.atan2(Math.cos(h), -Math.sin(h)), 0);
      cctv.updateMatrix();
      const lens = new THREE.Vector3(0, LENS.y, LENS.z + 0.04).applyEuler(cctv.rotation);
      cctv.position.copy(eye).sub(lens);
      // in the office level it hangs from the ceiling on a pole (its wall bracket hidden); in the mall it is on a wall
      const hanging = !!cam.offices;
      for (const m of cctvMount) m.visible = !hanging && m.name.endsWith(FAR_SUFFIX) === showingFar;
      pole.visible = hanging;
      if (hanging) {
        const body = new THREE.Vector3(0, 0.16, 0.22).applyEuler(cctv.rotation).add(cctv.position);
        const ceiling = cam.floor * FLOOR_HEIGHT + (cam.height ?? SECURITY.HEIGHT) + 0.3;
        pole.position.set(body.x, (body.y + ceiling) / 2, body.z);
        pole.scale.set(1, Math.max(0.05, ceiling - body.y), 1);
      }
    }
    root.updateMatrixWorld(true);
  };
  place();

  return {
    object: root,
    colliders() {
      // every solid as a box 1.4 m high (positions only, world space)
      const base = room.floor * FLOOR_HEIGHT;
      return roomSolids(room).map((r) => {
        const g = new THREE.BoxGeometry(r.x1 - r.x0, 1.4, r.y1 - r.y0);
        g.translate((r.x0 + r.x1) / 2, base + 0.7, -(r.y0 + r.y1) / 2);
        const plain = new THREE.BufferGeometry();
        plain.setAttribute("position", g.attributes.position.clone());
        plain.setIndex(g.index!.clone());
        g.dispose();
        return plain;
      });
    },
    setRoom(next, camera) {
      room = next;
      cam = camera;
      place();
    },
    async load(prepare, style) {
      if (!fetchModel || model) return;
      const items = dressing(room);
      const urls = new Map<string, string>();
      for (const n of ["desk", "crt", "chair", "camera"]) urls.set(`ph:${n}`, FILE_URL(n));
      for (const d of items) urls.set(d.model, d.model.startsWith("kit:") ? KIT_URL(d.model.slice(4)) : FILE_URL(d.model.slice(3)));
      const loaded = new Map<string, THREE.Object3D>();
      try {
        await Promise.all([...urls].map(async ([key, url]) => loaded.set(key, (await fetchModel(url)).scene)));
      } catch (err) {
        console.error("Could not load the security office furniture; the stand-in stays", err);
        return;
      }
      // Glass with transmission (the wall clock's, from Poly Haven) makes three.js draw the whole scene a second time
      // every frame it is on screen, through the walls too (measured 2026-12-28: about twice the draw calls near the
      // office). Plain see-through glass instead: in the dark it looks the same.
      for (const scene of loaded.values())
        scene.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          for (const m of Array.isArray(o.material) ? o.material : [o.material])
            if (m instanceof THREE.MeshPhysicalMaterial && m.transmission > 0) {
              m.transmission = 0;
              m.transparent = true;
              m.opacity = Math.min(m.opacity, 0.2);
              m.depthWrite = false;
            }
        });
      const g = new THREE.Group();
      g.name = "security-office-models";
      // the console, in the console's frame
      const consoleModels = new THREE.Group();
      consoleModels.add(inConsole(loaded.get("ph:desk")!, 0, 0, 0, 0));
      CRTS.forEach((c, k) => {
        const crt = inConsole(loaded.get("ph:crt")!, c.x, DESK_TOP, c.z, c.turn);
        const face = new THREE.Mesh(screenGeo, screens[k]);
        face.position.set(SCREEN.x, SCREEN.y, SCREEN.z); // in the CRT's own frame: just in front of the glass
        crt.add(face);
        consoleModels.add(crt);
      });
      // the chair faces the desk: its front (+z) toward local -x
      consoleModels.add(inConsole(loaded.get("ph:chair")!, CHAIR.x, 0, CHAIR.z, Math.PI + CHAIR.turn));
      // the dressing, in the room (placed by `place`)
      for (const d of items) {
        const o = loaded.get(d.model)!.clone(true);
        o.name = d.model;
        track(o);
        g.add(o);
        placedItems.push(o);
      }
      // the clock's hands: each one's resting angle (clockwise from 12) read off its geometry
      const clock = placedItems[items.findIndex((d) => d.model === "ph:clock")];
      for (const [name, period] of HANDS)
        clock?.traverse((n) => {
          if (n.name !== name && n.name !== `${name}${FAR_SUFFIX}`) return;
          const mesh = n as THREE.Mesh;
          mesh.geometry.computeBoundingBox();
          const c = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
          hands.push({ node: n, base: Math.atan2(c.x, c.y), period });
        });
      // the recorder's REC light
      const dvr = placedItems[items.findIndex((d) => d.model === "kit:sec_dvr")];
      dvr?.traverse((n) => {
        if (n instanceof THREE.Mesh && (n.material as THREE.Material).name === "led_red") recLights.push(n);
      });
      // the CCTV camera of CAM 8
      cctv = loaded.get("ph:camera")!.clone(true);
      track(cctv);
      cctvMount = [];
      cctv.traverse((n) => {
        if (n.name.startsWith("security_camera_02_mount")) cctvMount.push(n);
      });
      g.add(cctv);
      g.add(consoleModels);
      g.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (!mats.includes(m)) mats.push(m);
        if (!geos.includes(o.geometry)) geos.push(o.geometry);
      });
      style?.(g);
      // the console's models go into the console's frame, the rest into the room's
      consoleModels.removeFromParent();
      place();
      // warmed up detached and visible (the compile skips hidden objects; the far meshes share the near materials)
      const warm = new THREE.Group();
      warm.add(g, consoleModels);
      await prepare?.(warm);
      root.add(g);
      consoleRoot.add(consoleModels);
      standIn.removeFromParent();
      model = g;
      place();
    },
    update(seconds, glitch, clock, sanity) {
      let sum = 0;
      screens.forEach((s, k) => {
        const flicker = 0.85 + 0.15 * Math.sin(seconds * (9 + k * 3.1)) * (1 + glitch * 2);
        s.color.setRGB(0.08 * flicker, 0.5 * flicker, 0.28 * flicker);
        sum += flicker;
      });
      spillMat.opacity = SPILL.opacity * (sum / screens.length);
      // the hands: the hour and minute sweep, the second hand ticks (backwards when the mall gets in)
      const backwards = sanity < CLOCK_BACKWARDS;
      for (const h of hands) {
        const t = h.period === 60 ? (backwards ? -Math.floor(seconds) : Math.floor(clock)) : clock;
        h.node.rotation.z = h.base - ((t % h.period) / h.period) * Math.PI * 2;
      }
      const on = seconds % 1.4 < 0.7;
      for (const l of recLights) l.visible = on && !showingFar;
    },
    lod(camera, distance, drawDistance, seen = true) {
      const d = camera.position.distanceTo(scratch.set(consoleRoot.position.x, consoleRoot.position.y, consoleRoot.position.z));
      const out = !seen || d > drawDistance + 8; // (8 m: about the office's reach from the desk)
      if (out !== hidden) {
        hidden = out;
        (model ?? standIn).visible = !out;
        consoleRoot.visible = !out;
        if (cctv) cctv.visible = !out;
      }
      if (!model) return;
      const far = d > distance;
      if (far === showingFar) return;
      showingFar = far;
      nearFar[0].forEach((o) => (o.visible = !far));
      nearFar[1].forEach((o) => (o.visible = far));
      if (cam.offices) for (const m of cctvMount) m.visible = false;
    },
    dispose() {
      geos.forEach((geo) => geo.dispose());
      mats.forEach((m) => {
        for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
        m.dispose();
      });
      root.removeFromParent();
    },
  };
}

const scratch = new THREE.Vector3();
