import * as THREE from "three";

// The mall opens, closes and slams its own doors; the player uses the secret-hallway doors with E (not the garage door
// or the cleaning storeroom's, `mallOnly`: only the mall moves those). Doors come from the
// blockout GLB (see scripts/blockout/doors.mts): a root node per door with one pivot node per leaf. A door with a `lock`
// (the security office's, f3_security) stays shut until the player holds its key (`unlock`): the mall never opens it
// while locked, and once unlocked it is like the others. Its leaves are kit pieces put on the pivots (`dressLeaves`).

const OPEN_ANGLE = THREE.MathUtils.degToRad(100);
const SLOW_SPEED = 1 / 2.4; // fraction of the swing per second
const SLAM_SPEED = 1 / 0.22;
const BLOCKS_BELOW = 0.35; // a door this far open (or less) still blocks the player
const THICKNESS = 0.1; // collision half-thickness
const REACH = 1.4; // the player can use a door when this close to it (meters from the door surface)
const REACH_CONE = Math.cos(THREE.MathUtils.degToRad(70)); // ...and when looking roughly toward it
const SEEN_DISTANCE = 25; // a door in view and closer than this is "being watched"
const KEEP_CLEAR = 2.5; // never change state with the player this close, so it can't clip them
const CHANGE_EVERY: [number, number] = [20, 50]; // seconds between the mall's changes, per door
const FIRST_CHANGE: [number, number] = [6, 20];
const SLAM_CHANCE = 0.5; // when an open door closes by itself

export interface DoorEvents {
  /** A door started to swing slowly (hinge creak). Position is the door centre in world meters. */
  onCreak(x: number, y: number, z: number): void;
  /** A door hit its frame hard. */
  onSlam(x: number, y: number, z: number): void;
  /** The player tried a door only the mall can move (`kind` "mall"), or one locked with a key they do not hold ("key"). */
  onLocked(x: number, y: number, z: number, kind: "mall" | "key"): void;
}

interface Door {
  id: string;
  floor: number; // 0-based
  x: number;
  y: number; // mid-height, world meters
  z: number;
  axis: "x" | "y";
  half: number;
  /** Only the mall can move this door; the player's use fails. */
  locked: boolean;
  /** The key that opens it (null: none needed, or already unlocked). While set, nobody opens it, not even the mall. */
  lock: string | null;
  /** The key it was built locked with (`relock` puts it back). */
  key: string | null;
  leaves: { node: THREE.Object3D; sign: number }[];
  angle: number; // 0 closed .. 1 open
  target: number;
  speed: number;
  slamming: boolean;
  timer: number;
}

const rand = ([a, b]: [number, number]) => a + Math.random() * (b - a);
const smooth = (t: number) => t * t * (3 - 2 * t);

export class Doors {
  private doors: Door[] = [];
  private frustum = new THREE.Frustum();
  private point = new THREE.Vector3();
  auto = true;
  /** Clock speed of the mall's own door changes: 1 is normal, more when sanity is low (set by the runtime). */
  tempo = 1;

  private events: DoorEvents;

  constructor(events: DoorEvents) {
    this.events = events; // (a plain field, so node can run this file for scripts/test-doors.mts)
  }

  /** Finds the door nodes in a loaded scene. */
  load(scene: THREE.Object3D) {
    scene.traverse((o) => {
      if (typeof o.userData.door !== "string" || o.userData.leaf) return;
      const leaves = o.children.filter((c) => c.userData.leaf).map((c) => ({ node: c, sign: c.userData.sign as number }));
      this.doors.push({
        id: o.userData.door,
        floor: o.userData.floor,
        x: o.position.x,
        y: o.position.y + 1.2,
        z: o.position.z,
        axis: o.userData.axis,
        half: o.userData.width / 2,
        locked: o.userData.leadsTo === "garage" || o.userData.mallOnly === true, // (the garage door, the storeroom's)
        lock: typeof o.userData.lock === "string" ? o.userData.lock : null,
        key: typeof o.userData.lock === "string" ? o.userData.lock : null,
        leaves,
        angle: 0,
        target: 0,
        speed: SLOW_SPEED,
        slamming: false,
        timer: rand(FIRST_CHANGE),
      });
    });
  }

  get count() {
    return this.doors.length;
  }

  /** Swings a door open or shut by name (scripted events call this). */
  open(id: string) {
    const d = this.doors.find((x) => x.id === id);
    if (d) this.swing(d, 1, false);
  }
  close(id: string) {
    const d = this.doors.find((x) => x.id === id);
    if (d) this.swing(d, 0, false);
  }
  slam(id: string) {
    const d = this.doors.find((x) => x.id === id);
    if (d) this.swing(d, 0, true);
  }

  /** The door the player could use from here (close enough and facing it), if any. */
  usable(x: number, z: number, floor: number, yaw: number): { id: string; locked: boolean; lock: string | null } | null {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    let best: Door | null = null;
    let bestD = Infinity;
    for (const d of this.doors) {
      if (d.floor !== floor) continue;
      const hx = d.axis === "x" ? d.half : THICKNESS;
      const hz = d.axis === "x" ? THICKNESS : d.half;
      const dx = Math.max(d.x - hx, Math.min(x, d.x + hx)) - x;
      const dz = Math.max(d.z - hz, Math.min(z, d.z + hz)) - z;
      const dist = Math.hypot(dx, dz);
      if (dist > REACH || dist >= bestD) continue;
      if (dist > 1e-6 && (dx * fx + dz * fz) / dist < REACH_CONE) continue;
      bestD = dist;
      best = d;
    }
    return best ? { id: best.id, locked: best.locked, lock: best.lock } : null;
  }

  /** How open a door is, 0 closed to 1 open (0 for an id that does not exist). */
  angleOf(id: string): number {
    return this.doors.find((d) => d.id === id)?.angle ?? 0;
  }

  /** The player pressed E at a door: it toggles, unless it is locked. */
  use(id: string) {
    const d = this.doors.find((x) => x.id === id);
    if (!d) return;
    if (d.locked) this.events.onLocked(d.x, d.y, d.z, "mall");
    else if (d.lock) this.events.onLocked(d.x, d.y, d.z, "key");
    else this.swing(d, d.target === 1 ? 0 : 1, false);
  }

  /** Unlocks a door locked with a key (the player used the key on it). */
  unlock(id: string) {
    const d = this.doors.find((x) => x.id === id);
    if (d) d.lock = null;
  }

  /** Every door built locked with `key` is locked and shut again at once (a load: the key opens it again with E). */
  relock(key: string) {
    for (const d of this.doors)
      if (d.key === key) {
        d.lock = key;
        this.setAngle(d, 0);
      }
  }

  /** Debug (screenshots, where time stands still): a door fully open at once, with no swing and no sound. */
  openNow(id: string) {
    const d = this.doors.find((x) => x.id === id);
    if (d) this.setAngle(d, 1);
  }

  /** Where a door is (world meters, mid-height), for sounds. */
  where(id: string): { x: number; y: number; z: number } | null {
    const d = this.doors.find((x) => x.id === id);
    return d ? { x: d.x, y: d.y, z: d.z } : null;
  }

  /**
   * Puts a kit piece on each leaf that asks for one (a steel door: extras `kit`, `kitAt`, `kitYaw`, `kitMirror`, written
   * by scripts/blockout/write.mts), in place of its plain leaf. `load` gives the piece's scene (or null: the plain leaf
   * stays); `style` gives it the game's surfaces.
   */
  async dressLeaves(load: (name: string) => Promise<THREE.Object3D | null>, style?: (o: THREE.Object3D) => void) {
    const jobs: Promise<void>[] = [];
    for (const d of this.doors)
      for (const leaf of d.leaves) {
        const u = leaf.node.userData as { kit?: string; kitAt?: number[]; kitYaw?: number; kitMirror?: boolean };
        if (!u.kit) continue;
        jobs.push(
          load(u.kit).then((src) => {
            if (!src) return;
            const o = src.clone(true);
            o.traverse((m) => {
              if (!(m instanceof THREE.Mesh)) return;
              if ((m.material as THREE.Material).name === "barrier" || m.name.endsWith("_far")) m.visible = false; // (its collider; the near version only: a door is seen close)
            });
            o.position.fromArray(u.kitAt ?? [0, 0, 0]);
            o.rotation.y = u.kitYaw ?? 0;
            if (u.kitMirror) o.scale.x = -1;
            style?.(o);
            leaf.node.add(o);
            if (leaf.node instanceof THREE.Mesh) leaf.node.geometry = new THREE.BufferGeometry(); // the plain leaf goes
          }),
        );
      }
    await Promise.all(jobs);
  }

  /** Debug: act on the door nearest to the player on the same floor. Returns its id. */
  nearest(x: number, z: number, floor: number): string | null {
    let best: Door | null = null;
    let bestD = Infinity;
    for (const d of this.doors) {
      if (d.floor !== floor) continue;
      const dist = Math.hypot(d.x - x, d.z - z);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best?.id ?? null;
  }

  private setAngle(d: Door, angle: number) {
    d.angle = d.target = angle;
    d.slamming = false;
    const swing = smooth(angle) * OPEN_ANGLE;
    for (const leaf of d.leaves) leaf.node.rotation.y = leaf.sign * swing;
  }

  private swing(d: Door, target: number, slam: boolean) {
    if (slam && d.angle > 0) {
      d.target = 0;
      d.speed = SLAM_SPEED;
      d.slamming = true;
      return;
    }
    if (d.target === target || (target === 0 && d.angle === 0) || (target === 1 && d.angle === 1)) return;
    d.target = target;
    d.speed = SLOW_SPEED;
    d.slamming = false;
    this.events.onCreak(d.x, d.y, d.z);
  }

  /** Keeps the player out of closed (or nearly closed) doors. Mutates x and z. */
  collide(p: { x: number; z: number }, radius: number, floor: number) {
    for (const d of this.doors) {
      if (d.floor !== floor || d.angle > BLOCKS_BELOW) continue;
      const hx = d.axis === "x" ? d.half : THICKNESS;
      const hz = d.axis === "x" ? THICKNESS : d.half;
      const cx = Math.max(d.x - hx, Math.min(p.x, d.x + hx));
      const cz = Math.max(d.z - hz, Math.min(p.z, d.z + hz));
      const dx = p.x - cx;
      const dz = p.z - cz;
      const dist = Math.hypot(dx, dz);
      if (dist >= radius) continue;
      if (dist < 1e-6) {
        // Centre is inside the box (a door closed on the player): leave across the thin side.
        if (d.axis === "x") p.z = d.z + (p.z >= d.z ? 1 : -1) * (hz + radius);
        else p.x = d.x + (p.x >= d.x ? 1 : -1) * (hx + radius);
      } else {
        p.x = cx + (dx / dist) * radius;
        p.z = cz + (dz / dist) * radius;
      }
    }
  }

  /**
   * Advances animations and the mall's own door changes. `projView` is the camera's
   * projection * view matrix; a door in that frustum and within SEEN_DISTANCE counts as watched
   * (walls are ignored for now), and the mall only moves doors the player isn't watching.
   */
  update(dt: number, player: { x: number; z: number }, floor: number, projView: THREE.Matrix4) {
    this.frustum.setFromProjectionMatrix(projView);
    for (const d of this.doors) {
      if (d.angle !== d.target) {
        const dir = Math.sign(d.target - d.angle);
        d.angle = Math.max(0, Math.min(1, d.angle + dir * d.speed * dt));
        if (d.angle === d.target) {
          if (d.slamming) this.events.onSlam(d.x, d.y, d.z);
          d.slamming = false;
        }
        const swing = smooth(d.angle) * OPEN_ANGLE;
        for (const leaf of d.leaves) leaf.node.rotation.y = leaf.sign * swing;
      }

      if (!this.auto || d.lock) continue; // (a locked door: the mall leaves it shut)
      d.timer -= dt * this.tempo;
      if (d.timer > 0 || d.angle !== d.target) continue;
      const near = Math.hypot(d.x - player.x, d.z - player.z);
      const seen = d.floor === floor && near < SEEN_DISTANCE && this.frustum.containsPoint(this.point.set(d.x, d.y, d.z));
      if (seen || (d.floor === floor && near < KEEP_CLEAR)) continue; // try again next frame
      d.timer = rand(CHANGE_EVERY);
      if (d.target === 0) this.swing(d, 1, false);
      else this.swing(d, 0, Math.random() < SLAM_CHANCE);
    }
  }
}
