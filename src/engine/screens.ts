// Screens that turn on by themselves: a food court TV or a cinema menu screen, off for the night, comes on while the
// player is not looking at it. Static hisses from it, or it shows a frozen picture, and it lights the room a little,
// so the player notices a glow at the edge of their view or hears it behind them. Once they have looked at it for a
// moment it cuts off with a click; left alone, it goes off by itself after a while. It is the mall doing it: more
// often as sanity drops. No DOM and no Three.js, so scripts/test-screens.mts runs the exact code the game runs.

export const SCREENS = {
  /** Seconds until the first one, then between them (random in the range), at full sanity. */
  FIRST: [70, 140] as [number, number],
  GAP: [80, 170] as [number, number],
  /** Gap divided by (1 + RATE_PER_SHIFT * the mall's shift level, 0 to 3): lower sanity, more often. */
  RATE_PER_SHIFT: 0.6,
  /** The screen is this far from the player (meters, straight line), on their floor. */
  MIN_DIST: 6,
  MAX_DIST: 28,
  /** How long it stays on if nobody looks (seconds, random in the range). */
  ON: [14, 24] as [number, number],
  /** Seconds of being looked at before it cuts off. */
  WATCHED: 1.4,
  /** Sanity lost the first time the player sees it on. */
  SIGHT: 0.03,
  /** The chance it shows a frozen picture instead of static, plus this much per shift level. */
  FROZEN: 0.3,
  FROZEN_PER_SHIFT: 0.1,
  /** Seconds the picture takes to come up (a flash, then a flicker settling). */
  WARM: 0.7,
};

/** A screen in the mall: its centre (plan x, y and height above the floor's level), its floor, the plan heading its face
 *  looks toward (radians, atan2(y, x)), how far it tilts down (radians), and its size (meters). */
export interface ScreenSpot {
  x: number;
  y: number;
  z: number;
  floor: number;
  heading: number;
  tilt: number;
  width: number;
  height: number;
}

/**
 * Where the screens are on each kit piece (scripts/kit/pieces.mts), in the piece's own frame (x forward, y up, z to
 * the side; the face looks along +x, tilted down by `tilt`). Keep in step with the pieces.
 */
const TV_PIVOT = [0.655, 3.3]; // foodcourtColumn: the tilt head (x, y); the set's screen centre before the tilt is 0.1046 m in front, 4 mm up
const TV_TILT = 0.1;
const tvCentre = (): [number, number] => {
  const [dx, dy] = [0.1046, 0.004];
  const [c, s] = [Math.cos(-TV_TILT), Math.sin(-TV_TILT)];
  return [TV_PIVOT[0] + dx * c - dy * s, TV_PIVOT[1] + dx * s + dy * c];
};
const [TVX, TVY] = tvCentre();
export const SCREEN_PLACES: Record<string, { x: number; y: number; z: number; tilt: number; width: number; height: number }[]> = {
  foodcourt_column_tv: [{ x: TVX, y: TVY, z: 0, tilt: TV_TILT, width: 1.434, height: 0.806 }],
  // cinemaCounter: the two menu screens in the fascia
  cinema_counter_popcorn: [-1.5, 1.5].map((z) => ({ x: 1.252, y: 3.2, z, tilt: 0, width: 1.07, height: 0.57 })),
  cinema_counter_drinks: [-1.5, 1.5].map((z) => ({ x: 1.252, y: 3.2, z, tilt: 0, width: 1.07, height: 0.57 })),
};

/** Every screen in the mall, from the placed pieces (flat [x, height, -y, yaw] groups, as in props.json). */
export function screenSpots(instances: Record<string, number[]>, floorHeight: number): ScreenSpot[] {
  const out: ScreenSpot[] = [];
  for (const [name, places] of Object.entries(SCREEN_PLACES)) {
    const flat = instances[name] ?? [];
    for (let i = 0; i + 3 < flat.length; i += 4) {
      const [wx, wy, wz, yaw] = [flat[i], flat[i + 1], flat[i + 2], flat[i + 3]];
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      for (const p of places) {
        // three.js turns (x, z) by yaw: x' = x c + z s, z' = -x s + z c; plan y = -z
        const sx = wx + p.x * c + p.z * s;
        const sz = wz - p.x * s + p.z * c;
        const floor = Math.round(wy / floorHeight);
        // z is above the floor: the piece may stand higher (the cinema stand, on its stage)
        out.push({ x: sx, y: -sz, z: p.y + wy - floor * floorHeight, floor, heading: yaw, tilt: p.tilt, width: p.width, height: p.height });
      }
    }
  }
  return out;
}

/** Whether the plan point (px, py) is in front of the screen's face (it can be seen from there). */
export function inFront(s: ScreenSpot, px: number, py: number): boolean {
  return Math.cos(s.heading) * (px - s.x) + Math.sin(s.heading) * (py - s.y) > 0.3;
}

/** The timer that decides when the next screen comes on. */
export class ScreenDirector {
  enabled = true;
  private timer: number;
  private rand: () => number;
  constructor(rand: () => number = Math.random) {
    this.rand = rand;
    this.timer = this.between(SCREENS.FIRST);
  }
  private between([a, b]: [number, number]) {
    return a + this.rand() * (b - a);
  }
  /** Brings the next one forward (debug). */
  soon(seconds = 1) {
    this.timer = Math.min(this.timer, seconds);
  }
  /** `shift` is the mall's shift level from sanity (0 calm to 3 worst). Returns true when one is due. */
  update(dt: number, shift: number): boolean {
    if (!this.enabled) return false;
    this.timer -= dt;
    if (this.timer > 0) return false;
    this.timer = this.between(SCREENS.GAP) / (1 + SCREENS.RATE_PER_SHIFT * shift);
    return true;
  }
}

/**
 * Which screen comes on: on the player's floor, 6 to 28 m away, its face toward them, and not seen right now
 * (`unseen`). One the player could see by turning (`sees`: a clear line of sight) is preferred, so the glow and the
 * hiss lead them to it. -1 if there is none.
 */
export function pickScreen(
  spots: ScreenSpot[],
  floor: number,
  px: number,
  py: number,
  unseen: (s: ScreenSpot) => boolean,
  sees: (s: ScreenSpot) => boolean,
  rand: () => number,
): number {
  const ok: number[] = [];
  const open: number[] = [];
  spots.forEach((s, i) => {
    if (s.floor !== floor) return;
    const d = Math.hypot(s.x - px, s.y - py);
    if (d < SCREENS.MIN_DIST || d > SCREENS.MAX_DIST || !inFront(s, px, py) || !unseen(s)) return;
    ok.push(i);
    if (sees(s)) open.push(i);
  });
  const from = open.length ? open : ok;
  return from.length ? from[Math.floor(rand() * from.length)] : -1;
}

export type ScreenShow = "static" | "frozen";

/** One screen on: how bright it is, whether it has been seen, and when it goes off. */
export class ScreenEvent {
  readonly spot: number;
  readonly show: ScreenShow;
  /** Seconds since it came on. */
  time = 0;
  /** True once the player has seen it on (the sanity cost is taken once). */
  seen = false;
  /** True once it has gone off: by being watched (`cut`) or by itself. */
  done = false;
  cut = false;
  private watched = 0;
  private readonly onFor: number;
  constructor(spot: number, show: ScreenShow, rand: () => number = Math.random) {
    this.spot = spot;
    this.show = show;
    this.onFor = SCREENS.ON[0] + rand() * (SCREENS.ON[1] - SCREENS.ON[0]);
  }
  /** Advances it; `looking` says whether the player sees it now. Returns true the moment it is first seen. */
  update(dt: number, looking: boolean): boolean {
    if (this.done) return false;
    this.time += dt;
    let first = false;
    if (looking) {
      first = !this.seen;
      this.seen = true;
      this.watched += dt;
      if (this.watched >= SCREENS.WATCHED) {
        this.done = true;
        this.cut = true;
      }
    }
    if (this.time >= this.onFor) this.done = true;
    return first;
  }
  /** How bright the picture is, 0 to 1: a flash as it comes on, a flicker settling, then steady with a slight unsteadiness. */
  level(): number {
    if (this.done) return 0;
    const t = this.time;
    if (t < 0.08) return 1;
    if (t < SCREENS.WARM) return 0.55 + 0.4 * Math.abs(Math.sin(t * 61)) * (1 - t / SCREENS.WARM);
    return 0.82 + 0.06 * Math.sin(t * 13.7) * Math.sin(t * 3.1);
  }
}

/** Static or a frozen picture: more pictures as sanity drops. */
export function pickShow(shift: number, rand: () => number): ScreenShow {
  return rand() < SCREENS.FROZEN + SCREENS.FROZEN_PER_SHIFT * shift ? "frozen" : "static";
}
