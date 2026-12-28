// The security console and its monitors (CLAUDE.md, "Security room"): the player uses E at the console to look through
// the mall's cameras and scout other areas. The shadow can show up on a feed, so can the guard, and a watcher can pass
// for him. At low sanity the mall interferes: a feed shows a different camera than the one on its label. No DOM and no
// Three.js, so scripts/test-security.mts runs the exact code the game runs.
//
// The feeds are rendered by the game's own camera moved to the CCTV position (night vision), not a second render, so
// whatever is in the mall is on the feed. The console stands in the guard's office on floor 3, at the north end of the
// W1 N store block, against its south wall, its screens facing the open doorway on the north hall (decided by Augusto;
// the room is `security_office` in docs/floorplans/build_floorplans.py).

export interface Camera {
  id: string;
  label: string;
  /** 0-based floor. */
  floor: number;
  x: number;
  y: number;
  /** Plan heading it looks along, degrees. */
  heading: number;
  /** In the office level instead of the mall (the copy room's own CAM 8, `copyCamera`): x and y are office plan meters. */
  offices?: boolean;
  /** Its height above its floor and its tilt down, if not SECURITY.HEIGHT and SECURITY.TILT. */
  height?: number;
  tilt?: number;
}

/** Cameras at the places a guard would watch: the lobby, the atrium on each floor, the north hall, the food court, the office's own door. */
export const CAMERAS: Camera[] = [
  { id: "c1", label: "CAM 1 · ENTRADA", floor: 0, x: 66, y: 24, heading: 30 },
  { id: "c2", label: "CAM 2 · ATRIO A", floor: 0, x: 60, y: 90, heading: 255 },
  { id: "c3", label: "CAM 3 · PASILLO NORTE", floor: 0, x: 70, y: 140, heading: 225 },
  { id: "c4", label: "CAM 4 · COMIDAS", floor: 1, x: 60, y: 12, heading: 75 },
  { id: "c5", label: "CAM 5 · ATRIO", floor: 1, x: 48, y: 98, heading: 90 },
  { id: "c6", label: "CAM 6 · ATRIO", floor: 2, x: 48, y: 100, heading: 90 },
  { id: "c7", label: "CAM 7 · COMIDAS", floor: 2, x: 69, y: 19, heading: 135 },
  // outside the guard's office: on the north hall's far wall, looking through the open doorway at the desk, so the one
  // at the console is on this feed, and so is whatever comes down the hall to them
  { id: "c8", label: "CAM 8 · SEGURIDAD", floor: 2, x: 25.5, y: 164.5, heading: 253 },
];

// ---- the room -----------------------------------------------------------------------------------------------------
// The office is laid out in a frame of its own, so the same layout dresses the floor 3 office (11 x 8.5 m) and its copy
// in the office level (an 8 m maze room, `OfficeRoom` from the copy's cell): rx runs along the back wall, the one the
// desk stands against, ry from it toward the wall with the doorway, and rx is chosen so the doorway is on the right half
// as seen from the desk (in the original it is: x 23 to 25 of 15.5 to 26.5). A copy whose doorway is on the other half
// is dressed in a mirrored frame: the same things against the same walls, the other way round (the models themselves
// are never mirrored).

export interface OfficeRoom {
  /** Plan point of the frame's origin: the inner corner where the back wall meets the left wall (rx = 0). */
  ox: number;
  oy: number;
  /** Plan unit vectors of rx and ry. */
  ux: number;
  uy: number;
  vx: number;
  vy: number;
  /** Inner size: W along rx, D along ry (the door wall's inner face is at ry = D). */
  W: number;
  D: number;
  /** The doorway in the door wall, from rx = door[0] to door[1]. */
  door: [number, number];
  /** 0-based floor (0 in the office level). */
  floor: number;
  /** The wall's thickness, for what hangs outside the doorway (the copy's CAM 8). */
  wall: number;
}

/** The guard's office on floor 3 (`security_office` in docs/floorplans/build_floorplans.py): x 15.5 to 26.5, y 150 to 158.5, its 2 m doorway on the north hall at x 23 to 25. */
export const MALL_ROOM: OfficeRoom = { ox: 15.5, oy: 150, ux: 1, uy: 0, vx: 0, vy: 1, W: 11, D: 8.5, door: [7.5, 9.5], floor: 2, wall: 0.5 };

/** A room-frame point in plan meters. */
export const roomPoint = (r: OfficeRoom, rx: number, ry: number) => ({ x: r.ox + r.ux * rx + r.vx * ry, y: r.oy + r.uy * rx + r.vy * ry });
/** A room-frame direction as a plan heading (radians). */
export const roomHeading = (r: OfficeRoom, fx: number, fy: number) => Math.atan2(r.uy * fx + r.vy * fy, r.ux * fx + r.vx * fy);

/**
 * Drawing the office only when it can be seen (measured 2026-12-28: its ~150 draw calls and up to 300k triangles were
 * drawn through the walls from anywhere within the fog, even from the floor below). It is drawn while the eye is in it
 * (`MARGIN` m round it, the doorway's reveal included), or on its floor with the doorway on screen; with the door shut,
 * only from within `PEEK` m of it (a look through the door's wired-glass panels). `HEIGHT`: the doorway's (m).
 */
export const ROOM_CULL = { MARGIN: 0.4, PEEK: 6, HEIGHT: 2.3 };

/** Whether a plan point is in the room: its inner rectangle grown by `margin` m, or in its doorway's reveal. */
export function inRoom(r: OfficeRoom, x: number, y: number, margin = 0): boolean {
  const dx = x - r.ox;
  const dy = y - r.oy;
  const rx = dx * r.ux + dy * r.uy;
  const ry = dx * r.vx + dy * r.vy;
  if (rx >= -margin && rx <= r.W + margin && ry >= -margin && ry <= r.D + margin) return true;
  return rx >= r.door[0] - margin && rx <= r.door[1] + margin && ry >= r.D && ry <= r.D + r.wall + margin;
}

/** The doorway's opening: its four plan corners (inner face, then outer face). */
export const doorwayCorners = (r: OfficeRoom) => [roomPoint(r, r.door[0], r.D), roomPoint(r, r.door[1], r.D), roomPoint(r, r.door[0], r.D + r.wall), roomPoint(r, r.door[1], r.D + r.wall)];

/** Whether the office's inside is drawn this frame (see ROOM_CULL); `eye` is the camera's plan point and 0-based floor. */
export function roomDrawn(r: OfficeRoom, eye: { x: number; y: number; floor: number }, doorwayInView: boolean, doorShut: boolean): boolean {
  if (eye.floor !== r.floor) return false;
  if (inRoom(r, eye.x, eye.y, ROOM_CULL.MARGIN)) return true;
  if (!doorwayInView) return false;
  if (!doorShut) return true;
  const c = roomPoint(r, (r.door[0] + r.door[1]) / 2, r.D + r.wall);
  return Math.hypot(eye.x - c.x, eye.y - c.y) < ROOM_CULL.PEEK;
}

/** The desk's place in the room frame: against the back wall, in the middle of it. */
const DESK_RY = 0.56;

/** Where a room's console stands (plan meters), the way its screens face (plan heading), its footprint and floor. */
export interface ConsoleSpot {
  floor: number;
  x: number;
  y: number;
  /** The way the screens face (plan heading, radians). */
  facing: number;
  /** Footprint half sizes (the Poly Haven desk: 2 x 0.95 m): hx along the desk, hy across it. */
  hx: number;
  hy: number;
}
export function consoleOf(r: OfficeRoom): ConsoleSpot {
  const p = roomPoint(r, r.W / 2, DESK_RY);
  return { floor: r.floor, x: p.x, y: p.y, facing: roomHeading(r, 0, 1), hx: 1.0, hy: 0.48 };
}
/** The floor 3 console. The player works it from the `facing` side. */
export const CONSOLE = consoleOf(MALL_ROOM);

/**
 * What dresses the office (approved by Augusto, 2026-12-27): a model from public/models/security/ ("ph:<file>", Poly
 * Haven, its front +z) or a kit piece ("kit:<name>", scripts/kit/pieces.mts, its front +x), at a room-frame point,
 * `h` above the floor, its front turned to the room-frame direction `face` (radians from +ry, toward +rx). `solid`:
 * it stands on the floor and the player walks round it (half sizes along rx and ry). `tilt` turns it about its own
 * x axis first (the pens lie flat). `nodes`: only those parts of the file.
 */
export interface Dressing {
  model: string;
  rx: number;
  ry: number;
  h: number;
  face: number;
  solid?: [number, number];
  tilt?: number;
  nodes?: string[];
}

/** The rack's shelves: the tops of its four shelves (public/models/security/rack.glb). */
const SHELF = [0.43, 0.92, 1.41, 1.9];
const DESK_TOP = 0.7875;
const BACK = 0; // facing out of the back wall (+ry)
const LEFT = Math.PI / 2; // facing +rx, out of the left wall
const RIGHT = -Math.PI / 2;
const DOORWALL = Math.PI;

/** The office's dressing in a room's frame: the same things in the same places relative to its walls and doorway. */
export function dressing(r: OfficeRoom): Dressing[] {
  const { W, D } = r;
  const mid = W / 2;
  const rackX = mid + 1.75;
  const out: Dressing[] = [
    // the back wall: the clock over the monitors, the calendar to the left of the desk, the rack to its right (the
    // recorder on its second shelf, its cables down the back), a bin by the desk
    { model: "ph:clock", rx: mid, ry: 0, h: 2.2, face: BACK },
    { model: "kit:sec_calendar", rx: mid - 1.75, ry: 0.006, h: 0, face: BACK },
    { model: "ph:rack", rx: rackX, ry: 0.32, h: 0, face: BACK, solid: [0.47, 0.31] },
    { model: "kit:sec_dvr", rx: rackX, ry: 0.32, h: SHELF[1], face: BACK },
    { model: "ph:box", rx: rackX - 0.18, ry: 0.32, h: SHELF[0], face: LEFT + 0.08 },
    { model: "ph:torch", rx: rackX - 0.25, ry: 0.36, h: SHELF[2], face: BACK + 0.5 },
    { model: "ph:megaphone", rx: rackX + 0.18, ry: 0.3, h: SHELF[2], face: BACK - 0.35 },
    { model: "ph:first_aid", rx: rackX, ry: 0.32, h: SHELF[3], face: BACK + 0.04 },
    { model: "kit:bath_bin", rx: mid - 1.3, ry: 0.28, h: 0, face: BACK, solid: [0.18, 0.18] },
    // on the desk, in front of the monitors: the log on its clipboard, papers, pens, a pen cup, a sticky note, the thermos
    { model: "ph:clipboard", rx: mid - 0.55, ry: 0.86, h: DESK_TOP, face: BACK + 0.25 },
    { model: "ph:papers", rx: mid + 0.6, ry: 0.84, h: DESK_TOP, face: BACK - 0.12 },
    { model: "ph:notepad", rx: mid - 0.08, ry: 0.9, h: DESK_TOP, face: BACK + 0.1 },
    { model: "ph:pens", rx: mid + 0.2, ry: 0.9, h: DESK_TOP + 0.005, face: BACK + 1.4, tilt: -Math.PI / 2 },
    { model: "ph:sticky", rx: mid + 0.32, ry: 0.78, h: DESK_TOP + 0.001, face: BACK - 0.3 },
    { model: "ph:pencilcup", rx: mid + 0.9, ry: 0.7, h: DESK_TOP, face: BACK },
    { model: "ph:thermos", rx: mid - 0.9, ry: 0.66, h: DESK_TOP, face: BACK + 2.2 },
    // the left wall: the lockers (a box on top of them), the cork board, a stack of archive boxes in the corner
    { model: "kit:sec_lockers", rx: 0.225, ry: 1.82, h: 0, face: LEFT, solid: [0.225, 0.77] },
    { model: "ph:box", rx: 0.24, ry: 1.5, h: 1.852, face: LEFT - 0.1 },
    { model: "kit:sec_board", rx: 0.016, ry: D - 2.6, h: 0, face: LEFT },
    { model: "ph:box", rx: 0.3, ry: 0.42, h: 0, face: LEFT + 0.05, solid: [0.28, 0.24] },
    { model: "ph:box", rx: 0.31, ry: 0.4, h: 0.342, face: LEFT - 0.2 },
    // the right wall: the breaker panel, the plastic tub, the water dispenser, the key cabinet near the doorway
    { model: "ph:breakers", rx: W - 0.047, ry: 1.25, h: 1.5, face: RIGHT },
    { model: "ph:tub", rx: W - 0.33, ry: 2.5, h: 0, face: RIGHT, solid: [0.33, 0.46] },
    { model: "kit:sec_water", rx: W - 0.17, ry: D / 2, h: 0, face: RIGHT, solid: [0.17, 0.19] },
    { model: "kit:sec_keys", rx: W - 0.0425, ry: D - 1.25, h: 0, face: RIGHT },
    // the door wall: a spare chair against it, left of the doorway
    { model: "ph:chair", rx: r.door[0] - 1.1, ry: D - 0.32, h: 0, face: DOORWALL, solid: [0.3, 0.3] },
  ];
  return out;
}

/** A plan rectangle (meters). */
export interface PlanRect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
/** The room-frame rectangle (rx0..rx1, ry0..ry1) in plan meters (the room's axes are always along x and y). */
export function roomRect(r: OfficeRoom, rx0: number, rx1: number, ry0: number, ry1: number): PlanRect {
  const a = roomPoint(r, rx0, ry0);
  const b = roomPoint(r, rx1, ry1);
  return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) };
}
/**
 * The guard's log (the `sombra` note, notes.ts) pinned on the corkboard (asked for by Augusto, 2026-12-27: it lay on
 * the office's floor), in the board piece's own frame (scripts/kit/pieces.mts, `sec_board`: z along the board, toward
 * the viewer's left; y up from the floor): where its middle is, its size and its turn in the board's plane.
 */
export const LOG_PAPER = { z: -0.035, y: 1.33, w: 0.16, h: 0.22, turn: -0.03 };
/** Where the pinned log is in a room, in plan meters (`h` above the floor), and the plan heading its face looks along. */
export function boardNote(r: OfficeRoom): { x: number; y: number; h: number; facing: number } {
  const b = dressing(r).find((d) => d.model === "kit:sec_board")!;
  const p = roomPoint(r, b.rx, b.ry);
  const h = roomHeading(r, Math.sin(b.face), Math.cos(b.face));
  // a kit piece turned to plan heading h has its local +z along (sin h, -cos h); the paper is 8 mm proud of its origin
  return { x: p.x + Math.sin(h) * LOG_PAPER.z + Math.cos(h) * 0.008, y: p.y - Math.cos(h) * LOG_PAPER.z + Math.sin(h) * 0.008, h: LOG_PAPER.y, facing: h };
}
/** What the player walks round in a room: the desk and every `solid` piece of the dressing, as plan rectangles. */
export function roomSolids(r: OfficeRoom): PlanRect[] {
  const out = [roomRect(r, r.W / 2 - 1.0, r.W / 2 + 1.0, DESK_RY - 0.48, DESK_RY + 0.48)];
  for (const d of dressing(r)) if (d.solid) out.push(roomRect(r, d.rx - d.solid[0], d.rx + d.solid[0], d.ry - d.solid[1], d.ry + d.solid[1]));
  return out;
}

/**
 * The copy room's own CAM 8 (decided by Augusto, 2026-12-27: in the copy, CAM 8 · SEGURIDAD shows the room the player
 * is in): hung from the ceiling of the room outside its doorway, 3.2 m past the door wall and a little to the doorway's
 * far side, looking back through the doorway at the desk (like the original's, across the north hall). Office plan
 * meters; `ceiling` is the office level's floor to ceiling.
 */
export function copyCamera(r: OfficeRoom, ceiling: number): Camera {
  const dc = (r.door[0] + r.door[1]) / 2;
  const at = roomPoint(r, dc + 0.6, r.D + r.wall + 3.2);
  const desk = roomPoint(r, r.W / 2, DESK_RY);
  const height = ceiling - 0.3;
  const dist = Math.hypot(desk.x - at.x, desk.y - at.y);
  const heading = (Math.atan2(desk.y - at.y, desk.x - at.x) * 180) / Math.PI;
  return { id: "c8", label: "CAM 8 · SEGURIDAD", floor: 0, x: at.x, y: at.y, heading, offices: true, height, tilt: Math.atan2(height - 1.0, dist) };
}

export const SECURITY = {
  /** Camera height above its floor (m), and how far it tilts down (radians). Under the ceiling (3.5 m, CEIL_H in
   *  scripts/blockout/config.mts): a camera at the ceiling sees into the space between floors and the floor above. */
  HEIGHT: 3.1,
  TILT: 0.2,
  FOV: 82,
  /** The player can use the console from this close (m from its centre), looking toward it. */
  REACH: 2.0,
  /** Below this sanity a feed may show another camera than its label; the chance rises to MAX_LIE at sanity 0. */
  LIE_BELOW: 0.55,
  MAX_LIE: 0.55,
  /** The lie is decided once per window of this many seconds, so it holds long enough to read. */
  LIE_WINDOW: 6,
  /** Static on the picture, 0 to 1, by sanity (the picture itself blurs with the film look). */
  /** A shadow within this distance (m) of the player while they watch the feeds: a radio voice says to look behind. */
  WARN_DISTANCE: 20,
};

/** A small deterministic hash to 0..1 for a window number, so the same window always lies the same way. */
function hash(n: number): number {
  let t = (n * 0x9e3779b1) | 0;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export class Monitoring {
  active = false;
  /** The camera the player selected: its label is always what the screen says. */
  index = 0;
  private count: number;
  constructor(count: number = CAMERAS.length) {
    this.count = count;
  }
  enter() {
    this.active = true;
  }
  exit() {
    this.active = false;
  }
  next() {
    this.index = (this.index + 1) % this.count;
  }
  prev() {
    this.index = (this.index + this.count - 1) % this.count;
  }
  /** The chance (0 to 1) that the feed shows another camera than its label, at this sanity. */
  static lieChance(sanity: number): number {
    if (sanity >= SECURITY.LIE_BELOW) return 0;
    return SECURITY.MAX_LIE * (1 - sanity / SECURITY.LIE_BELOW);
  }
  /** The camera whose picture is on screen: the selected one, unless the mall is lying this window. `seconds` is a running clock. */
  shown(sanity: number, seconds: number): number {
    const window = Math.floor(seconds / SECURITY.LIE_WINDOW);
    if (hash(window * 31 + this.index) >= Monitoring.lieChance(sanity)) return this.index;
    const other = 1 + Math.floor(hash(window * 17 + this.index + 99) * (this.count - 1));
    return (this.index + other) % this.count;
  }
  /** Static on the picture, 0 to 1: more as sanity falls. */
  static glitch(sanity: number): number {
    return Math.max(0, Math.min(1, (0.6 - sanity) / 0.6));
  }
}

/** True when the player can use the console from here: close, and looking toward it (plan heading). `spot`: another room's console (the copy's in the office level). */
export function consoleInReach(x: number, y: number, floor: number, heading: number, spot: ConsoleSpot = CONSOLE): boolean {
  if (floor !== spot.floor) return false;
  const dx = spot.x - x;
  const dy = spot.y - y;
  const d = Math.hypot(dx, dy);
  if (d > SECURITY.REACH) return false;
  if (d < 0.8) return true;
  return (dx * Math.cos(heading) + dy * Math.sin(heading)) / d > Math.cos((60 * Math.PI) / 180);
}
