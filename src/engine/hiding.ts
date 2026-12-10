// Hiding spots: the player presses E next to one, crawls in, and while hidden the shadow notices them only from a
// step away (shadow.ts, `hidden`). No DOM and no Three.js, so scripts/test-hiding.mts runs the exact code the game runs.
//
// A spot is a piece the player can get under or behind. Two kinds so far: the food court table, crouched under from
// either end, looking out along the table; and the cinema food stand's counter, vaulted over from the concourse
// anywhere along it, crouched in the staff aisle behind it, facing the counter. Spots come from the placed props (the
// same positions the pieces are drawn at), so there is no second list to keep in step; `HIDEABLE` says which pieces
// count, how many, and how each is got into (its `HideShape`). More kinds (abandoned cars) add a rule here.
//
// Plan coordinates throughout (meters, x east, y north). Headings are plan angles (atan2(y, x)); the camera's yaw is
// converted at the edges (see `yawToHeading`).

export interface HidingSpot {
  id: string;
  /** 0-based floor. */
  floor: number;
  /** Centre of the piece. */
  x: number;
  y: number;
  /** Unit vector along the piece's local x: the ways in are at its ends (`shape.ends`). */
  ax: number;
  ay: number;
  shape: HideShape;
}

/** How a kind of piece is got into, along its local x axis (the spot's `ax`, `ay`). */
export interface HideShape {
  /** The ends that are ways in: +1 (local +x) and/or -1. */
  ends: (1 | -1)[];
  /** The entry point's distance from the centre along the axis (outside the piece's collider). */
  gate: number;
  /** Where the player ends up, from the centre toward the entry end. */
  inside: number;
  /** How far either side of the axis (along local z) the player may go in: 0 only on the axis; a counter, anywhere along it. */
  span: number;
  /** Eye height (meters above the floor) when fully hidden. */
  eye: number;
  /** How far (degrees) the head turns either side of straight out while hidden. */
  lookYaw: number;
  /** Pitch limits (radians) while hidden. */
  pitchUp: number;
  pitchDown: number;
  /** Over the piece rather than under it: the player stays upright until past it, with a small lift at the top. */
  vault?: boolean;
  /** Hidden facing into the piece (the way they were going: a counter's back wall), not out of the way in. */
  faceIn?: boolean;
}

export interface HideRule {
  /** Chance (0 to 1) that a placed piece of this kind is a hiding spot. */
  chance: number;
  seed: number;
  shape: HideShape;
}

/** Under a food court table, from either end, looking out along it (its long axis is the piece's local x). */
export const TABLE: HideShape = { ends: [1, -1], gate: 1.2, inside: 0.28, span: 0, eye: 0.55, lookYaw: 65, pitchUp: 1.0, pitchDown: -0.7 };
/** Behind the cinema food stand's counter (scripts/kit/pieces.mts, `CS`: a 2.4 m deep bay, its front at local +x, the
 *  counter from 0.62 to 1.2 and 1.05 tall, the staff aisle behind it): over the counter from the concourse anywhere along
 *  the bay but its last 40 cm, crouched in the aisle facing the back counter (the way they were going), head free to look along the aisle. */
export const COUNTER: HideShape = { ends: [1], gate: 1.85, inside: 0.18, span: 2.6, eye: 0.8, lookYaw: 105, pitchUp: 1.1, pitchDown: -0.8, vault: true, faceIn: true };

/** Which kit pieces can be hidden in, how common it is, and how. */
export const HIDEABLE: Record<string, HideRule> = {
  table_set: { chance: 0.3, seed: 7, shape: TABLE },
  cinema_counter_popcorn: { chance: 1, seed: 11, shape: COUNTER },
  cinema_counter_drinks: { chance: 1, seed: 13, shape: COUNTER },
};

export const HIDING = {
  /** The player can start hiding from this close to the entry point... */
  REACH: 1.1,
  /** ...when looking roughly toward the table (half angle, degrees). */
  REACH_CONE: 70,
  /** Seconds to crawl in and out. */
  ENTER_TIME: 0.8,
  LEAVE_TIME: 0.6,
  /** A vault's lift (meters) over the top, at the middle of the move. */
  VAULT_LIFT: 0.15,
  /** How fast the view turns toward straight out while crawling in (1/s). */
  TURN_RATE: 6,
};

const REACH_COS = Math.cos((HIDING.REACH_CONE * Math.PI) / 180);
const smooth = (t: number) => t * t * (3 - 2 * t);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The camera yaw (three.js, rotation about y) as a plan heading, and back. Forward is (-sin yaw, cos yaw) in plan. */
export const yawToHeading = (yaw: number) => Math.atan2(Math.cos(yaw), -Math.sin(yaw));
export const headingToYaw = (heading: number) => Math.atan2(-Math.cos(heading), Math.sin(heading));

/** A tiny deterministic generator, so the same tables are hideable on every run. */
function hash(seed: number, i: number): number {
  let t = (seed * 0x9e3779b1 + i * 0x85ebca6b) | 0;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * The hiding spots among the placed props. `instances` is the props manifest: per piece, flat groups of
 * [x, height, -y, yaw] (see props.ts); `floorHeight` turns the height into a floor.
 */
export function spotsFromProps(instances: Record<string, number[]>, floorHeight: number, rules: Record<string, HideRule> = HIDEABLE): HidingSpot[] {
  const out: HidingSpot[] = [];
  for (const [piece, rule] of Object.entries(rules)) {
    const flat = instances[piece];
    if (!flat) continue;
    for (let i = 0; i + 3 < flat.length; i += 4) {
      const k = i / 4;
      if (hash(rule.seed, k) >= rule.chance) continue;
      const yaw = flat[i + 3];
      out.push({ id: `${piece}#${k}`, floor: Math.round(flat[i + 1] / floorHeight), x: flat[i], y: -flat[i + 2], ax: Math.cos(yaw), ay: Math.sin(yaw), shape: rule.shape });
    }
  }
  return out;
}

/** A spot, which end of it the player would use (+1 or -1 along its axis) and where along that end (meters along the
 *  piece's local z from its axis, within the shape's span). */
export interface Entry {
  spot: HidingSpot;
  end: 1 | -1;
  along: number;
}

export type HidingState = "out" | "entering" | "in" | "leaving";

/** Where the player is while a hide is under way: the position, how crouched (0 standing, 1 hidden), the eye height
 *  when fully crouched, any lift (a vault over a counter, meters) and the view yaw. */
export interface HidePose {
  x: number;
  y: number;
  crouch: number;
  eye: number;
  lift: number;
  yaw: number;
}

export class Hiding {
  state: HidingState = "out";
  spots: HidingSpot[];
  private entry: Entry | null = null;
  private from: [number, number] = [0, 0];
  private t = 0;
  private yaw = 0;

  constructor(spots: HidingSpot[] = []) {
    this.spots = spots;
  }

  /** Something is going on (crawling in, hidden or crawling out): the player does not walk. */
  get active() {
    return this.state !== "out";
  }

  /**
   * The shadow's rule applies: from halfway through crawling in until halfway through crawling out. The spot and end
   * in use are in `entry`.
   */
  get hidden() {
    return this.state === "in" || (this.state === "entering" && this.t > 0.5) || (this.state === "leaving" && this.t < 0.5);
  }

  get current(): Entry | null {
    return this.entry;
  }

  /** A point d along the spot's axis toward the entry's end, at the entry's place along the piece. */
  private at(e: Entry, d: number): [number, number] {
    const { x, y, ax, ay } = e.spot;
    return [x + e.end * ax * d - ay * e.along, y + e.end * ay * d + ax * e.along];
  }
  /** Where the player stands to go in, and comes out. */
  gate(e: Entry): [number, number] {
    return this.at(e, e.spot.shape.gate);
  }
  private inside(e: Entry): [number, number] {
    return this.at(e, e.spot.shape.inside);
  }
  /** The heading the hidden player faces: straight out of the spot, or into it for a `faceIn` shape. */
  private outHeading(e: Entry) {
    const s = e.spot.shape.faceIn ? -e.end : e.end;
    return Math.atan2(s * e.spot.ay, s * e.spot.ax);
  }

  /** The nearest way in the player can use now: close to an entry point, on its floor, looking toward the piece. */
  usable(x: number, y: number, floor: number, heading: number): Entry | null {
    if (this.active) return null;
    const hx = Math.cos(heading);
    const hy = Math.sin(heading);
    let best: Entry | null = null;
    let bestD = Infinity;
    for (const spot of this.spots) {
      if (spot.floor !== floor) continue;
      // across the axis, the player's own place, within the span
      const along = Math.max(-spot.shape.span, Math.min(spot.shape.span, -(x - spot.x) * spot.ay + (y - spot.y) * spot.ax));
      for (const end of spot.shape.ends) {
        const e: Entry = { spot, end, along };
        const [gx, gy] = this.gate(e);
        const d = Math.hypot(gx - x, gy - y);
        if (d > HIDING.REACH || d >= bestD) continue;
        const [cx, cy] = this.at(e, 0);
        const tx = cx - x;
        const ty = cy - y;
        const tl = Math.hypot(tx, ty);
        if (tl > 1e-6 && (tx * hx + ty * hy) / tl < REACH_COS) continue;
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  /** Starts crawling in from where the player stands, with the view as it is. */
  enter(e: Entry, x: number, y: number, yaw: number) {
    if (this.active) return;
    this.entry = e;
    this.from = [x, y];
    this.state = "entering";
    this.t = 0;
    this.yaw = yaw;
  }

  /** E again: crawl out. Only once fully in. */
  leave(): boolean {
    if (this.state !== "in" || !this.entry) return false;
    this.from = this.inside(this.entry);
    this.state = "leaving";
    this.t = 0;
    return true;
  }

  /** Drops any hide at once (a load, a respawn). */
  reset() {
    this.state = "out";
    this.entry = null;
    this.t = 0;
  }

  /**
   * Advances a hide. `yaw` is the camera yaw the mouse has produced this frame. Returns the pose to apply while a hide
   * is under way (including the frame it ends, standing at the exit point), or null when the player is walking.
   */
  update(dt: number, yaw: number): HidePose | null {
    const e = this.entry;
    if (this.state === "out" || !e) return null;
    const shape = e.spot.shape;
    const face = headingToYaw(this.outHeading(e));
    const base = { eye: shape.eye };
    if (this.state === "entering") {
      this.t = Math.min(1, this.t + dt / HIDING.ENTER_TIME);
      const to = this.inside(e);
      const k = smooth(this.t);
      // a vault stays upright until over the top, then crouches down behind it
      const c = shape.vault ? smooth(Math.max(0, (this.t - 0.6) / 0.4)) : k;
      // The view turns to look out of the spot as the player crawls in, the shorter way round.
      this.yaw += wrap(face - this.yaw) * (1 - Math.exp(-HIDING.TURN_RATE * dt));
      if (this.t >= 1) {
        this.state = "in";
        this.yaw = face;
      }
      return { ...base, x: this.from[0] + (to[0] - this.from[0]) * k, y: this.from[1] + (to[1] - this.from[1]) * k, crouch: c, lift: shape.vault ? HIDING.VAULT_LIFT * Math.sin(Math.PI * k) : 0, yaw: this.yaw };
    }
    if (this.state === "in") {
      const lim = (shape.lookYaw * Math.PI) / 180;
      const [x, y] = this.inside(e);
      this.yaw = face + Math.max(-lim, Math.min(lim, wrap(yaw - face)));
      return { ...base, x, y, crouch: 1, lift: 0, yaw: this.yaw };
    }
    // leaving: a vault stands up first, then goes over
    this.t = Math.min(1, this.t + dt / HIDING.LEAVE_TIME);
    const to = this.gate(e);
    const k = shape.vault ? smooth(Math.max(0, (this.t - 0.3) / 0.7)) : smooth(this.t);
    const c = shape.vault ? 1 - smooth(Math.min(1, this.t / 0.4)) : 1 - k;
    const pose = { ...base, x: this.from[0] + (to[0] - this.from[0]) * k, y: this.from[1] + (to[1] - this.from[1]) * k, crouch: c, lift: shape.vault ? HIDING.VAULT_LIFT * Math.sin(Math.PI * k) : 0, yaw };
    if (this.t >= 1) {
      this.state = "out";
      this.entry = null;
    }
    return pose;
  }
}
