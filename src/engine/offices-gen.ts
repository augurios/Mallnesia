// The office level ("las oficinas"): the mall's office tower as an endless maze of white office corridors, built where
// the player walks. Inspired by the real tower's atrium (stacked galleries, teal railings, round balcony pods at the
// corners) and by the idea of the backrooms reference's Level 0, a deterministic infinite maze streamed in chunks (rebuilt
// here, not copied). No DOM and no Three.js, so scripts/test-offices.mts runs the exact code the game runs.
//
// The world is cut into 24 m chunks of 3 x 3 cells (8 m). Every wall edge between two cells is decided from the seed and
// its own coordinates, so a chunk is the same every time and two chunks always agree on the border they share:
//   - inside a chunk, a random spanning tree over its 9 cells (so all of them connect) plus a few extra openings (loops);
//   - on a chunk border, the middle cell's edge is always open (so every chunk connects to its four neighbours) and the
//     other two are open now and then.
// An open edge is either fully open (the corridor goes on) or a wall with a doorway. Now and then a chunk has a light well:
// a void in the middle of one cell with a railing around it and a round pod at one corner, where the same floor repeats
// above and below (the view draws the copies). The player walks one floor; the well's railing stops a fall.
// Plan coordinates as elsewhere: x east, y north, meters. The arrival is the west end of chunk (0, 0)'s first cell, with a
// solid wall behind the player, facing east.

import { hash, rng, unit } from "./rng.ts";
import { CAR, DOCK_HOLE, EL, type LandingPlace } from "./elevators-geom.ts";
import type { OfficeRoom } from "./security.ts";

export const OFFICES = {
  /** The default seed (fixed, like the garage's; ?offseed=random or a number changes it). */
  SEED: 1995,
  CHUNK: 24,
  GRID: 3,
  CELL: 8,
  /** Floor to ceiling, and floor to floor (the slab between storeys is the difference). */
  HEIGHT: 3,
  STOREY: 3.6,
  WALL: 0.2,
  /** A doorway in a wall: its width and height. */
  DOOR: 1.6,
  DOOR_H: 2.3,
  /** Chance an inside edge the spanning tree left shut is opened anyway (loops). */
  LOOP: 0.3,
  /** Chance a border edge other than the middle one is open. */
  BORDER_OPEN: 0.35,
  /** Chance an open edge has no wall at all (else a wall with a doorway). */
  FULL_OPEN: 0.45,
  /** Chance a chunk has a light well, the side of its square void, and how many storeys the view stacks above and below. */
  WELL: 0.35,
  VOID: 4.4,
  STACK: 4,
  /** The railing's thickness around a void (also its collision). */
  RAIL: 0.06,
  /** Fluorescent panels: chance one is on, flickering, else dead. */
  LIGHT_ON: 0.42,
  LIGHT_FLICKER: 0.13,
  /** Chunks within LOAD of the player's chunk are built; past DROP they are dropped. */
  LOAD: 2,
  DROP: 3,
} as const;

export type Rect = { x0: number; x1: number; y0: number; y1: number };
export type EdgeKind = "wall" | "door" | "open";
/** A wall edge: a vertical one (`axis` "y": along y, at x = x0) or a horizontal one (`axis` "x": along x, at y = y0). */
export interface Seg {
  axis: "x" | "y";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  kind: EdgeKind;
  /** For a doorway: where its gap starts and ends, in meters from the edge's start (x0, y0). */
  gap?: [number, number];
  /** The elevator dock's wall (ELEVATOR_DOCK): the doorway cut for the car, in meters from the edge's start, up to DOCK_HOLE_TOP. */
  dock?: [number, number];
}
export type LightState = "on" | "flicker" | "dead";
/** A ceiling panel, on storey `storey` (0 is the player's; others are the copies seen through a well). */
export interface OfficeLight {
  x: number;
  y: number;
  storey: number;
  state: LightState;
  /** The panel's long side runs along x (else along y). */
  alongX: boolean;
}
/** An office front on one face of a wall: a frosted glass window and a door, decor only (they never open). */
export interface Front {
  /** The face's start point, its unit direction along the wall, and its normal into the room. */
  ax: number;
  ay: number;
  dx: number;
  dy: number;
  nx: number;
  ny: number;
  /** Meters along the face. */
  glass: [number, number];
  door: [number, number];
  /** Which face of which wall it is on (`faceKey`). */
  face: string;
}
export interface Well {
  /** The cell the well is in, and its void. */
  cell: Rect;
  hole: Rect;
  /** The round pod at one corner of the void (centre, radius). */
  pod: { x: number; y: number; r: number };
}
export interface OfficeChunk {
  cx: number;
  cy: number;
  /** The edges this chunk owns and draws: its inside edges and its west and south borders (the others belong to its neighbours). */
  segs: Seg[];
  /** What the player collides with: wall pieces (with the doorway gaps) and the railed voids. */
  boxes: Rect[];
  /** What blocks sight: the wall pieces only (a railed void is seen across). */
  sight: Rect[];
  wells: Well[];
  lights: OfficeLight[];
  fronts: Front[];
  /** The elevator dock's shaft, behind its wall (only in the chunk that owns the dock's wall): drawn as these slabs. */
  shaft: Rect[];
  /** Stray escalators standing in its rooms (`strayEscalator`): decor with no collision. */
  escalators: StrayEscalator[];
  /** Its cells that can hold the copy of the security office (`secRoomAt`). */
  rooms: SecRoomCell[];
  /** The faces (`faceKey`) of the walls it owns that look into one of those rooms: bare (no office front, no extinguisher, never the exit door). */
  roomFaces: Set<string>;
}

const { CHUNK, GRID, CELL } = OFFICES;
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** The chunk a global cell index belongs to. */
const chunkOf = (g: number) => Math.floor(g / GRID);

/** Where the player arrives: chunk (0, 0), the west end of its first cell, a solid wall behind, facing east (heading 0). */
export const ARRIVAL = { x: OFFICES.WALL / 2 + 0.7, y: CELL / 2, heading: 0 };

// The elevator dock (card "Wrong-floor elevator → the office level"): a wrong ride can open onto the office level, out of
// an elevator in a wall near the arrival (elevators.ts docks its car here). The wall west of the cell south of the arrival
// cell (global cell 0, -1) is always shut and has the landing on its east face, the car's doorway cut through it, and a
// plaster shaft round the car in the cell behind it (-1, -1). Neither face of that wall gets an office front or the exit
// door, and neither cell a light well; the panel that would hang over the shaft is left out.
export const DOCK_CELL = { gx: 0, gy: -1 };
/** The dock's landing: on the wall's east face, facing east (the landing's +x is plan +x at yaw 0). */
export const ELEVATOR_DOCK: LandingPlace = { x: DOCK_CELL.gx * CELL + OFFICES.WALL / 2 + EL.hx, y: DOCK_CELL.gy * CELL + CELL / 2, yaw: 0 };
/** The doorway's top (elevators-geom.ts: DOCK_HOLE). */
export const DOCK_HOLE_TOP = DOCK_HOLE.top;
const isDockEdge = (axis: "x" | "y", gx: number, gy: number) => axis === "y" && gx === DOCK_CELL.gx && gy === DOCK_CELL.gy;
/** The shaft round the car: the back and the two sides (open toward the doorway, so it does not hide the car). */
export function dockShaftRects(): Rect[] {
  const x0 = ELEVATOR_DOCK.x + CAR.x1 - CAR.wall - 0.15;
  const x1 = DOCK_CELL.gx * CELL - OFFICES.WALL / 2;
  const y = ELEVATOR_DOCK.y;
  const hz = CAR.hz + CAR.wall;
  const t = 0.2;
  return [
    { x0, x1: x0 + 0.15, y0: y - hz - t, y1: y + hz + t },
    { x0: x0 + 0.15, x1, y0: y - hz - t, y1: y - hz },
    { x0: x0 + 0.15, x1, y0: y + hz, y1: y + hz + t },
  ];
}

// The inside edges of one chunk that are open: "v<i>,<j>" is the edge west of cell (i, j) (i = 1 or 2), "h<i>,<j>" the
// edge south of it (j = 1 or 2). Cached: every edge query of the chunk needs it.
const mazes = new Map<string, Set<string>>();
function maze(seed: number, cx: number, cy: number): Set<string> {
  const key = `${seed}:${cx}:${cy}`;
  const hit = mazes.get(key);
  if (hit) return hit;
  const rand = rng(hash(seed, cx, cy, 1));
  const open = new Set<string>();
  const seen = new Set<number>();
  const stack = [Math.floor(rand() * GRID * GRID)];
  seen.add(stack[0]);
  while (stack.length) {
    const c = stack[stack.length - 1];
    const i = c % GRID;
    const j = Math.floor(c / GRID);
    const next: [number, string][] = [];
    if (i > 0 && !seen.has(c - 1)) next.push([c - 1, `v${i},${j}`]);
    if (i < GRID - 1 && !seen.has(c + 1)) next.push([c + 1, `v${i + 1},${j}`]);
    if (j > 0 && !seen.has(c - GRID)) next.push([c - GRID, `h${i},${j}`]);
    if (j < GRID - 1 && !seen.has(c + GRID)) next.push([c + GRID, `h${i},${j + 1}`]);
    if (!next.length) {
      stack.pop();
      continue;
    }
    const [n, edge] = next[Math.floor(rand() * next.length)];
    open.add(edge);
    seen.add(n);
    stack.push(n);
  }
  for (let j = 0; j < GRID; j++)
    for (let i = 1; i < GRID; i++) {
      if (rand() < OFFICES.LOOP) open.add(`v${i},${j}`);
      if (rand() < OFFICES.LOOP) open.add(`h${j},${i}`);
    }
  if (cx === 0 && cy === 0) open.add("v1,0"); // the arrival cell opens east: the player faces a way on
  if (mazes.size > 2000) mazes.clear();
  mazes.set(key, open);
  return open;
}

/**
 * Whether an edge is open, and how: `axis` "y" is the vertical edge on the line x = gx * CELL beside cell row gy; "x"
 * the horizontal edge on the line y = gy * CELL beside cell column gx. The same answer from both sides of any border.
 */
export function edgeKind(seed: number, axis: "x" | "y", gx: number, gy: number): EdgeKind {
  const line = axis === "y" ? gx : gy; // the grid line the edge is on
  const along = axis === "y" ? gy : gx; // which cell along it
  let open: boolean;
  if (mod(line, GRID) === 0) {
    // a chunk border: the middle always open, the arrival's back wall always shut, the rest now and then
    if (axis === "y" && gx === 0 && gy === 0) open = false;
    else if (isDockEdge(axis, gx, gy)) open = false;
    else open = mod(along, GRID) === 1 || unit(seed, axis === "y" ? 11 : 12, gx, gy) < OFFICES.BORDER_OPEN;
  } else {
    const cx = chunkOf(gx);
    const cy = chunkOf(gy);
    const i = gx - cx * GRID;
    const j = gy - cy * GRID;
    open = maze(seed, cx, cy).has(axis === "y" ? `v${i},${j}` : `h${i},${j}`);
  }
  if (!open) return "wall";
  if (axis === "y" && gx === 1 && gy === 0) return "open"; // in front of the arrival: a corridor, not a doorway
  return unit(seed, axis === "y" ? 21 : 22, gx, gy) < OFFICES.FULL_OPEN ? "open" : "door";
}

/** The doorway's gap along an edge (meters from its start), fixed by the edge. */
export function doorGap(seed: number, axis: "x" | "y", gx: number, gy: number): [number, number] {
  const a = 1.2 + unit(seed, axis === "y" ? 31 : 32, gx, gy) * (CELL - 2.4 - OFFICES.DOOR);
  return [a, a + OFFICES.DOOR];
}

/** Whether a global cell holds a light well, and where its void and pod are. */
export function wellOf(seed: number, gx: number, gy: number): Well | null {
  const cx = chunkOf(gx);
  const cy = chunkOf(gy);
  const rand = rng(hash(seed, cx, cy, 7));
  if (rand() >= OFFICES.WELL) return null;
  let k = Math.floor(rand() * GRID * GRID);
  if (cx === 0 && cy === 0 && k === 0) k = 4; // never in the arrival cell
  if (cx === 0 && cy === -1 && k === 6) k = 4; // nor in front of the elevator dock (cell 0, -1)
  if (cx === -1 && cy === -1 && k === 8) k = 4; // nor round its shaft (cell -1, -1)
  if (gx - cx * GRID !== k % GRID || gy - cy * GRID !== Math.floor(k / GRID)) return null;
  const x0 = gx * CELL;
  const y0 = gy * CELL;
  const m = (CELL - OFFICES.VOID) / 2;
  const hole = { x0: x0 + m, x1: x0 + CELL - m, y0: y0 + m, y1: y0 + CELL - m };
  // the pod: a round balcony hung in one corner of the void, touching both its sides
  const corner = Math.floor(rand() * 4);
  const r = 0.95;
  const px = corner % 2 ? hole.x1 - r : hole.x0 + r;
  const py = corner >= 2 ? hole.y1 - r : hole.y0 + r;
  return { cell: { x0, x1: x0 + CELL, y0, y1: y0 + CELL }, hole, pod: { x: px, y: py, r } };
}

/** The ceiling panels of one cell on one storey (two per cell; in a well cell they hang over the walkway). The storeys seen
 * through a well are the same floor repeated, panels included: a panel is on, flickering or dead on every storey alike. */
export function cellLights(seed: number, gx: number, gy: number, storey: number, well: Well | null): OfficeLight[] {
  const cxm = gx * CELL + CELL / 2;
  const cym = gy * CELL + CELL / 2;
  const off = well ? (CELL + OFFICES.VOID) / 4 : 2; // the walkway's middle, or a quarter of the room
  const spots = [
    { x: cxm - off, y: cym },
    { x: cxm + off, y: cym },
  ];
  // the elevator dock's shaft stands where the second panel of the cell behind it would hang
  if (gx === DOCK_CELL.gx - 1 && gy === DOCK_CELL.gy) spots.pop();
  const dark = storey === 0 && !well && !!secRoomAt(seed, gx, gy); // a room that can hold the security office copy: dark, like the original
  return spots.map((s, k) => {
    const u = unit(seed, 41 + k, gx * 31, gy);
    const state: LightState = dark ? "dead" : u < OFFICES.LIGHT_ON ? "on" : u < OFFICES.LIGHT_ON + OFFICES.LIGHT_FLICKER ? "flicker" : "dead";
    return { x: s.x, y: s.y, storey, state, alongX: false };
  });
}

/** A wall edge as collision boxes: whole, or in two pieces either side of its doorway. Each runs WALL/2 past its ends to close the corners. */
export function segBoxes(s: Seg): Rect[] {
  const h = OFFICES.WALL / 2;
  const cut = s.kind === "door" ? s.gap : s.dock;
  const pieces: [number, number][] = cut ? [[-h, cut[0]], [cut[1], CELL + h]] : [[-h, CELL + h]];
  return pieces.map(([a, b]) =>
    s.axis === "y" ? { x0: s.x0 - h, x1: s.x0 + h, y0: s.y0 + a, y1: s.y0 + b } : { x0: s.x0 + a, x1: s.x0 + b, y0: s.y0 - h, y1: s.y0 + h },
  );
}

/** One chunk: its edges, collision, wells, lights and office fronts. Pure and deterministic: the same seed and chunk always give the same answer. */
export function officeChunk(seed: number, cx: number, cy: number): OfficeChunk {
  const segs: Seg[] = [];
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) {
      const gx = cx * GRID + i;
      const gy = cy * GRID + j;
      // the edge west of this cell (on the chunk's west border when i = 0) and the one south of it
      const v = edgeKind(seed, "y", gx, gy);
      if (v !== "open")
        segs.push({
          axis: "y",
          x0: gx * CELL,
          y0: gy * CELL,
          x1: gx * CELL,
          y1: (gy + 1) * CELL,
          kind: v,
          gap: v === "door" ? doorGap(seed, "y", gx, gy) : undefined,
          dock: isDockEdge("y", gx, gy) ? [CELL / 2 - DOCK_HOLE.half, CELL / 2 + DOCK_HOLE.half] : undefined,
        });
      const hk = edgeKind(seed, "x", gx, gy);
      if (hk !== "open") segs.push({ axis: "x", x0: gx * CELL, y0: gy * CELL, x1: (gx + 1) * CELL, y1: gy * CELL, kind: hk, gap: hk === "door" ? doorGap(seed, "x", gx, gy) : undefined });
    }
  const shaft = segs.some((s) => s.dock) ? dockShaftRects() : [];
  const sight = [...segs.flatMap(segBoxes), ...shaft];
  const boxes = [...sight];
  const wells: Well[] = [];
  const lights: OfficeLight[] = [];
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) {
      const gx = cx * GRID + i;
      const gy = cy * GRID + j;
      const well = wellOf(seed, gx, gy);
      if (well) {
        wells.push(well);
        const r = OFFICES.RAIL;
        boxes.push({ x0: well.hole.x0 - r, x1: well.hole.x1 + r, y0: well.hole.y0 - r, y1: well.hole.y1 + r });
        for (let k = -OFFICES.STACK; k <= OFFICES.STACK; k++) lights.push(...cellLights(seed, gx, gy, k, well));
      } else lights.push(...cellLights(seed, gx, gy, 0, null));
    }
  // the faces that look into a room that can hold the security office's copy: left bare for its dressing
  const roomFaces = new Set<string>();
  for (const s of segs)
    for (const side of [1, -1]) {
      const [fx, fy] = faceCell(s, side);
      if (secRoomAt(seed, fx, fy)) roomFaces.add(faceKey(s, side));
    }
  // office fronts: on the faces of whole walls, now and then (both faces of a wall are rooms)
  const fronts: Front[] = [];
  for (const s of segs) {
    if (s.kind !== "wall" || s.dock) continue;
    const gx = Math.round(s.x0 / CELL);
    const gy = Math.round(s.y0 / CELL);
    for (const side of [1, -1]) {
      if (roomFaces.has(faceKey(s, side))) continue;
      if (unit(seed, s.axis === "y" ? 51 : 53, gx * 2 + (side > 0 ? 1 : 0), gy) >= 0.6) continue;
      const nx = s.axis === "y" ? side : 0;
      const ny = s.axis === "x" ? side : 0;
      const dx = s.axis === "x" ? 1 : 0;
      const dy = s.axis === "y" ? 1 : 0;
      const off = OFFICES.WALL / 2 + 0.01;
      const flip = unit(seed, 55, gx * 2 + (side > 0 ? 1 : 0), gy + (s.axis === "x" ? 7919 : 0)) < 0.5; // door left or right of the glass
      const glass: [number, number] = flip ? [3.3, 7.1] : [0.9, 4.7];
      const door: [number, number] = flip ? [1.4, 2.5] : [5.5, 6.6];
      fronts.push({ ax: s.x0 + nx * off, ay: s.y0 + ny * off, dx, dy, nx, ny, glass, door, face: faceKey(s, side) });
    }
  }
  const stray = strayEscalator(seed, cx, cy, wells.length > 0);
  const rooms: SecRoomCell[] = [];
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) {
      const r = secRoomAt(seed, cx * GRID + i, cy * GRID + j);
      if (r) rooms.push(r);
    }
  return { cx, cy, segs, boxes, sight, wells, lights, fronts, shaft, escalators: stray ? [stray] : [], rooms, roomFaces };
}

// The copy of the security office (asked for by Augusto, 2026-12-27: "in the office maze, a security room the same as the
// original, with working monitors"): one each visit, in a room 1 to 3 chunks from the arrival, dressed like the floor 3
// office (security.ts, security-view.ts). The rooms that can hold it are dead ends that are already closed rooms: three
// whole walls and one doorway, no light well, no stray escalator, never the arrival's or the elevator dock's, and the room
// beyond the doorway plain too (the copy's CAM 8 hangs from its ceiling, looking back in). Half of those qualify, by the
// seed. They are dark (their panels are dead) and their inner faces are bare, every visit: the one dressed this visit
// is picked among them (`pickSecRoom`); the others are just empty dark rooms.
export const SEC_ROOM = {
  /** Chance a dead-end room qualifies. */
  CHANCE: 0.5,
  /** Chunk distance (Chebyshev) from the arrival when picked (1 to 3 was too far to find: Augusto's playtest, 2026-12-27). */
  MIN: 1,
  MAX: 2,
  /** The mall keeps it findable, like the exit door: once the player is more than STRAY chunks from it, it moves to a
   *  room MOVE_MIN to MOVE_MAX chunks from them that they cannot see. */
  STRAY: 3,
  MOVE_MIN: 1,
  MOVE_MAX: 2,
} as const;

/** A room that can hold the copy: its cell, the wall its doorway is in (W, E, S or N), the doorway's gap along that edge (m from its start). */
export interface SecRoomCell {
  gx: number;
  gy: number;
  door: "W" | "E" | "S" | "N";
  gap: [number, number];
}

/** The cell a wall face looks into: `side` +1 east or north of the edge, -1 west or south. */
export const faceCell = (s: Pick<Seg, "axis" | "x0" | "y0">, side: number): [number, number] =>
  s.axis === "y" ? [Math.round(s.x0 / CELL) + (side > 0 ? 0 : -1), Math.round(s.y0 / CELL)] : [Math.round(s.x0 / CELL), Math.round(s.y0 / CELL) + (side > 0 ? 0 : -1)];

/** Whether a cell is in a stray escalator's way or holds a light well. */
function busyCell(seed: number, gx: number, gy: number): boolean {
  if (wellOf(seed, gx, gy)) return true;
  const cx = chunkOf(gx);
  const cy = chunkOf(gy);
  let hasWell = false;
  for (let j = 0; j < GRID && !hasWell; j++) for (let i = 0; i < GRID && !hasWell; i++) hasWell = !!wellOf(seed, cx * GRID + i, cy * GRID + j);
  const stray = strayEscalator(seed, cx, cy, hasWell);
  if (!stray) return false;
  const a = stray.area;
  return a.x0 < (gx + 1) * CELL && a.x1 > gx * CELL && a.y0 < (gy + 1) * CELL && a.y1 > gy * CELL;
}

const secRooms = new Map<string, SecRoomCell | null>();
/** Whether a cell can hold the copy of the security office, and where its doorway is. Pure and cached. */
export function secRoomAt(seed: number, gx: number, gy: number): SecRoomCell | null {
  const key = `${seed}:${gx}:${gy}`;
  const hit = secRooms.get(key);
  if (hit !== undefined) return hit;
  const found = ((): SecRoomCell | null => {
    if ((gx === 0 && gy === 0) || (gx === DOCK_CELL.gx && gy === DOCK_CELL.gy) || (gx === DOCK_CELL.gx - 1 && gy === DOCK_CELL.gy)) return null;
    if (unit(seed, 71, gx, gy) >= SEC_ROOM.CHANCE) return null;
    const edges: [SecRoomCell["door"], "x" | "y", number, number][] = [
      ["W", "y", gx, gy],
      ["E", "y", gx + 1, gy],
      ["S", "x", gx, gy],
      ["N", "x", gx, gy + 1],
    ];
    const kinds = edges.map(([, axis, ex, ey]) => (isDockEdge(axis, ex, ey) ? "dock" : edgeKind(seed, axis, ex, ey)));
    if (kinds.filter((k) => k === "door").length !== 1 || kinds.filter((k) => k === "wall").length !== 3) return null;
    const k = kinds.indexOf("door");
    const [door, axis, ex, ey] = edges[k];
    if (busyCell(seed, gx, gy)) return null;
    const beyond = { W: [gx - 1, gy], E: [gx + 1, gy], S: [gx, gy - 1], N: [gx, gy + 1] }[door];
    if (busyCell(seed, beyond[0], beyond[1])) return null;
    return { gx, gy, door, gap: doorGap(seed, axis, ex, ey) };
  })();
  if (secRooms.size > 20000) secRooms.clear();
  secRooms.set(key, found);
  return found;
}

/**
 * A room's frame for the office's layout (security.ts, `OfficeRoom`): the inner rectangle, ry from the wall opposite the
 * doorway toward it, rx along that back wall, turned (or mirrored) so the doorway is on its right half seen from the
 * desk, as in the original.
 */
export function secRoomFrame(r: SecRoomCell): OfficeRoom {
  const h = OFFICES.WALL / 2;
  const x0 = r.gx * CELL + h;
  const x1 = (r.gx + 1) * CELL - h;
  const y0 = r.gy * CELL + h;
  const y1 = (r.gy + 1) * CELL - h;
  const mid = (r.gap[0] + r.gap[1]) / 2;
  const [vx, vy] = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] }[r.door];
  const p = { N: { x: r.gx * CELL + mid, y: y1 }, S: { x: r.gx * CELL + mid, y: y0 }, E: { x: x1, y: r.gy * CELL + mid }, W: { x: x0, y: r.gy * CELL + mid } }[r.door];
  const W = CELL - OFFICES.WALL;
  const corners = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x0, y: y1 },
    { x: x1, y: y1 },
  ];
  let best: OfficeRoom | null = null;
  for (const [ux, uy] of [
    [vy, -vx],
    [-vy, vx],
  ]) {
    // the origin: the inner corner on the back wall at the -rx end
    const o = corners.reduce((a, c) => (c.x * ux + c.y * uy + (c.x * vx + c.y * vy) * 1e3 < a.x * ux + a.y * uy + (a.x * vx + a.y * vy) * 1e3 ? c : a));
    const rx = (p.x - o.x) * ux + (p.y - o.y) * uy;
    const room: OfficeRoom = { ox: o.x, oy: o.y, ux, uy, vx, vy, W, D: W, door: [rx - OFFICES.DOOR / 2, rx + OFFICES.DOOR / 2], floor: 0, wall: OFFICES.WALL };
    if (rx >= W / 2) return room;
    best = room;
  }
  return best!;
}

/** A room for the copy in a chunk `dmin` to `dmax` chunks (Chebyshev) from (cx, cy), at random, that `ok` accepts (the
 *  runtime's "out of sight" when the mall moves it); null if none was found. Without `ok`, unlucky draws fall back to
 *  the nearest chunk that has one, so there is always a copy. */
export function pickSecRoom(
  world: OfficeWorld,
  rand: () => number,
  cx: number,
  cy: number,
  dmin: number = SEC_ROOM.MIN,
  dmax: number = SEC_ROOM.MAX,
  tries = 80,
  ok?: (r: SecRoomCell) => boolean,
): SecRoomCell | null {
  for (let t = 0; t < tries; t++) {
    const d = dmin + Math.floor(rand() * (dmax - dmin + 1));
    const along = -d + Math.floor(rand() * (2 * d + 1));
    const side = Math.floor(rand() * 4);
    const [i, j] = d === 0 ? [0, 0] : side === 0 ? [d, along] : side === 1 ? [-d, along] : side === 2 ? [along, d] : [along, -d];
    const rooms = world.chunk(cx + i, cy + j).rooms.filter((r) => !ok || ok(r));
    if (rooms.length) return rooms[Math.floor(rand() * rooms.length)];
  }
  if (ok) return null;
  // (unlucky draws: the nearest chunk that has one)
  for (let d = dmin; d <= dmax + 3; d++)
    for (let j = -d; j <= d; j++)
      for (let i = -d; i <= d; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== d) continue;
        const rooms = world.chunk(cx + i, cy + j).rooms;
        if (rooms.length) return rooms[0];
      }
  return null;
}

// Stray escalators (asked for by Augusto, 2026-12-14): now and then a room holds a stopped mall escalator that has no
// business there, the mall bleeding into the offices. It stands along the room, either climbing from the floor straight
// into the ceiling or coming out of the floor and going down through it, as if the room had been cut through a mall
// storey. No collision (the player walks through it: weirder), not in the light (it neither blocks nor casts any), and
// never in a chunk with a light well (the storeys seen through a well would show where it goes). Its profile is the
// mall's language (escalators-def.ts) at a steeper 35 degrees, so the part below the ceiling fits in one 8 m room.
export const STRAY = {
  /** Chance a chunk with no light well has one (in one of its cells). */
  CHANCE: 0.22,
  /** Chance it is a down one (coming out of the floor) rather than an up one (going into the ceiling). */
  DOWN: 0.35,
  /** One mall storey: it rises past the office's ceiling. */
  RISE: 5,
  PLATE: 0.9,
  /** Flats between the comb and the curve (two steps). */
  FLAT: 0.8,
  R_LOW: 0.8,
  R_TOP: 1.2,
  ANGLE: (35 * Math.PI) / 180,
  PITCH: 0.4,
  /** The truss's depth under the step line (vertical), the handrail's top above it, and the half width outside the cladding. */
  TRUSS: 0.6,
  RAIL_H: 1.0,
  HALF: 0.8,
  /** From the wall's face to its end (the plate's edge). */
  END: 0.25,
  /** Across the room: along x it stands this far off the cell's middle line (clear of the panels, which hang on it); along y on it (between them). */
  LATERAL: 1.8,
} as const;

const SA = Math.sin(STRAY.ANGLE);
const CA = Math.cos(STRAY.ANGLE);
const S_U1 = STRAY.PLATE + STRAY.FLAT; // the low curve starts
const S_U2 = S_U1 + STRAY.R_LOW * SA; // the incline starts
const S_H2 = STRAY.R_LOW * (1 - CA);
const S_H3 = STRAY.RISE - STRAY.R_TOP * (1 - CA); // the incline ends
const S_U3 = S_U2 + (S_H3 - S_H2) / Math.tan(STRAY.ANGLE);
const S_U4 = S_U3 + STRAY.R_TOP * SA; // the top flat starts
/** Its length, end to end (plate edge to plate edge). */
export const STRAY_LEN = S_U4 + STRAY.FLAT + STRAY.PLATE;

/** The step line's height at u (from the foot end), above its lower floor: flat, a curve up, the incline, a curve over, flat. */
export function strayLine(u: number): number {
  if (u <= S_U1) return 0;
  if (u <= S_U2) return STRAY.R_LOW - Math.sqrt(Math.max(0, STRAY.R_LOW ** 2 - (u - S_U1) ** 2));
  if (u <= S_U3) return S_H2 + (u - S_U2) * Math.tan(STRAY.ANGLE);
  if (u <= S_U4) return STRAY.RISE - STRAY.R_TOP + Math.sqrt(Math.max(0, STRAY.R_TOP ** 2 - (S_U4 - u) ** 2));
  return STRAY.RISE;
}

/** Up: where all of it (down to the truss's underside) has gone into the ceiling. Down: where all of it (up to the handrail) is under the floor. */
export const STRAY_UP_CUT = (() => {
  let u = 0;
  while (strayLine(u) - STRAY.TRUSS < OFFICES.HEIGHT + 0.05) u += 0.01;
  return u;
})();
export const STRAY_DOWN_CUT = (() => {
  let u = STRAY_LEN;
  while (strayLine(u) + STRAY.RAIL_H + 0.1 > STRAY.RISE) u -= 0.01;
  return u;
})();

/**
 * A stray escalator in its own frame: the plan point of its foot end (u = 0) and the unit direction it climbs, the height
 * of its lower floor (0, or minus its rise for a down one, whose top end is at the room's floor), and the part of it
 * that is drawn (u0 to u1: the rest is above the ceiling or under the floor). v runs to the left of the way up.
 */
export interface StrayEscalator {
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  z0: number;
  u0: number;
  u1: number;
  down: boolean;
  /** The plan rectangle the drawn part covers (with a margin): ceiling fittings are left out of it. */
  area: Rect;
}

/** The stray escalator of a chunk, if it has one. Never in a chunk with a light well, nor in the arrival's and the elevator dock's. */
export function strayEscalator(seed: number, cx: number, cy: number, hasWell: boolean): StrayEscalator | null {
  if (hasWell) return null;
  if ((cx === 0 && cy === 0) || (cx === 0 && cy === -1) || (cx === -1 && cy === -1)) return null;
  const rand = rng(hash(seed, cx, cy, 61));
  if (rand() >= STRAY.CHANCE) return null;
  const k = Math.floor(rand() * GRID * GRID);
  const gx = cx * GRID + (k % GRID);
  const gy = cy * GRID + Math.floor(k / GRID);
  const turn = Math.floor(rand() * 4); // which way it climbs: east, north, west, south
  const down = rand() < STRAY.DOWN;
  const side = rand() < 0.5 ? 1 : -1;
  const dx = [1, 0, -1, 0][turn];
  const dy = [0, 1, 0, -1][turn];
  const mx = gx * CELL + CELL / 2;
  const my = gy * CELL + CELL / 2;
  const reach = CELL / 2 - OFFICES.WALL / 2 - STRAY.END; // from the middle to the end's place
  // an up one starts at the wall behind it (its foot end); a down one has its top end at the wall it climbs toward
  const ex = mx + dx * (down ? reach : -reach);
  const ey = my + dy * (down ? reach : -reach);
  const lat = dx ? STRAY.LATERAL * side : 0; // along x: off the middle line; along y: on it
  const back = down ? STRAY_LEN : 0;
  const ox = ex - dx * back;
  const oy = ey - dy * back + lat;
  const [u0, u1] = down ? [STRAY_DOWN_CUT, STRAY_LEN] : [0, STRAY_UP_CUT];
  const m = STRAY.HALF + 0.1;
  const ax = [ox + dx * u0, ox + dx * u1];
  const ay = [oy + dy * u0, oy + dy * u1];
  const area = {
    x0: Math.min(...ax) - (dy ? m : 0.1),
    x1: Math.max(...ax) + (dy ? m : 0.1),
    y0: Math.min(...ay) - (dx ? m : 0.1),
    y1: Math.max(...ay) + (dx ? m : 0.1),
  };
  return { ox, oy, dx, dy, z0: down ? -STRAY.RISE : 0, u0, u1, down, area };
}

/** Names one face of a wall edge: `side` +1 faces east or north, -1 west or south. */
export const faceKey = (s: Pick<Seg, "axis" | "x0" | "y0">, side: number) => `${s.axis}:${s.x0}:${s.y0}:${side}`;

// The way out (card "Office level: exit door"): a door frame onto darkness with a lit SALIDA sign, in the middle of a
// whole wall's face that has no office front, placed at random each visit 2 to 3 chunks from the arrival. If the player
// strays more than 4 chunks from it, the mall moves it to a wall 2 chunks from them that they cannot see (so they can
// always find it eventually). Walking into it is the way out.
export const EXIT_DOOR = {
  /** The doorway's width and height. */
  W: 1.2,
  H: 2.2,
  /** How close to the face counts as walking through it (m, from the player's centre; the wall stops them at 0.35). */
  REACH: 0.45,
  /** Chunk distance (Chebyshev) from the arrival when placed; past STRAY from the player it moves to MOVE from them. */
  MIN: 2,
  MAX: 3,
  STRAY: 4,
  MOVE: 2,
} as const;

/** A spot for the exit door: the middle of a wall face, its normal into the room, and the chunk it is in. */
export interface ExitSpot {
  x: number;
  y: number;
  nx: number;
  ny: number;
  cx: number;
  cy: number;
}

/** The faces in a chunk that can take the exit door: both faces of each whole wall it owns, except those with an office front or in a room that can hold the security office's copy. */
export function exitFaces(c: OfficeChunk): ExitSpot[] {
  const taken = new Set([...c.fronts.map((f) => f.face), ...c.roomFaces]);
  const out: ExitSpot[] = [];
  for (const s of c.segs) {
    if (s.kind !== "wall" || s.dock) continue;
    for (const side of [1, -1]) {
      if (taken.has(faceKey(s, side))) continue;
      const nx = s.axis === "y" ? side : 0;
      const ny = s.axis === "x" ? side : 0;
      const off = OFFICES.WALL / 2;
      const mx = s.axis === "x" ? s.x0 + CELL / 2 : s.x0;
      const my = s.axis === "y" ? s.y0 + CELL / 2 : s.y0;
      out.push({ x: mx + nx * off, y: my + ny * off, nx, ny, cx: c.cx, cy: c.cy });
    }
  }
  return out;
}

/**
 * A random exit spot in a chunk `dmin` to `dmax` chunks (Chebyshev) from (cx, cy), for which `ok` holds (e.g. out of
 * sight). Null if none was found in `tries` attempts.
 */
export function pickExit(world: OfficeWorld, rand: () => number, cx: number, cy: number, dmin: number, dmax: number, ok: (s: ExitSpot) => boolean = () => true, tries = 60): ExitSpot | null {
  for (let t = 0; t < tries; t++) {
    const d = dmin + Math.floor(rand() * (dmax - dmin + 1));
    // a chunk on the ring at distance d: a random side, a random place along it
    const along = -d + Math.floor(rand() * (2 * d + 1));
    const side = Math.floor(rand() * 4);
    const [i, j] = d === 0 ? [0, 0] : side === 0 ? [d, along] : side === 1 ? [-d, along] : side === 2 ? [along, d] : [along, -d];
    const faces = exitFaces(world.chunk(cx + i, cy + j));
    if (!faces.length) continue;
    const s = faces[Math.floor(rand() * faces.length)];
    if (ok(s)) return s;
  }
  return null;
}

/** Whether a player at (x, y), facing plan `heading`, is walking into the exit door: right at its face, near its middle, facing into it (not just passing along the wall). */
export function atExitDoor(s: ExitSpot, x: number, y: number, heading: number): boolean {
  const out = (x - s.x) * s.nx + (y - s.y) * s.ny; // distance in front of the face
  const lateral = Math.abs((x - s.x) * -s.ny + (y - s.y) * s.nx);
  const facing = -(Math.cos(heading) * s.nx + Math.sin(heading) * s.ny); // 1 looking straight into the doorway
  return out > -0.1 && out <= EXIT_DOOR.REACH && lateral <= EXIT_DOOR.W / 2 - 0.1 && facing > 0.5;
}

/** Whether the straight line between two plan points crosses none of the boxes (sight across the maze). */
export function lineClear(boxes: readonly Rect[], x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  for (const b of boxes) {
    // the slab method: the segment's parameter range inside the box on each axis
    let t0 = 0;
    let t1 = 1;
    for (const [p, d, lo, hi] of [
      [x0, dx, b.x0, b.x1],
      [y0, dy, b.y0, b.y1],
    ]) {
      if (Math.abs(d) < 1e-12) {
        if (p < lo || p > hi) {
          t0 = 2;
          break;
        }
        continue;
      }
      let a = (lo - p) / d;
      let c = (hi - p) / d;
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, c);
      if (t0 > t1) break;
    }
    if (t0 <= t1) return false;
  }
  return true;
}

/** The chunk a plan point is in. */
export const chunkAt = (x: number, y: number): [number, number] => [Math.floor(x / CHUNK), Math.floor(y / CHUNK)];

/** The chunks of one seed, built when first asked for and kept (a bounded cache), with the queries the runtime needs. */
export class OfficeWorld {
  private cache = new Map<string, OfficeChunk>();
  readonly seed: number;
  constructor(seed: number) {
    this.seed = seed;
  }

  chunk(cx: number, cy: number): OfficeChunk {
    const key = `${cx},${cy}`;
    let c = this.cache.get(key);
    if (!c) {
      if (this.cache.size > 400) this.cache.clear();
      c = officeChunk(this.seed, cx, cy);
      this.cache.set(key, c);
    }
    return c;
  }

  /** The collision boxes of the 3 x 3 chunks around a point (enough for anything the player can touch). */
  boxesNear(x: number, y: number): Rect[] {
    const [cx, cy] = chunkAt(x, y);
    const out: Rect[] = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) out.push(...this.chunk(cx + i, cy + j).boxes);
    return out;
  }

  /** The walls that block sight within `r` chunks of a point. */
  sightNear(x: number, y: number, r = 2): Rect[] {
    const [cx, cy] = chunkAt(x, y);
    const out: Rect[] = [];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) out.push(...this.chunk(cx + i, cy + j).sight);
    return out;
  }

  /** Whether a working panel on the player's storey is close enough overhead to count as light (for sanity). */
  litAt(x: number, y: number): boolean {
    const [cx, cy] = chunkAt(x, y);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++)
        for (const l of this.chunk(cx + i, cy + j).lights) if (l.storey === 0 && l.state === "on" && Math.hypot(l.x - x, l.y - y) < 3.2) return true;
    return false;
  }
}
