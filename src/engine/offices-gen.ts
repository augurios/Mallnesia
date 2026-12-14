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
}

const { CHUNK, GRID, CELL } = OFFICES;
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** The chunk a global cell index belongs to. */
const chunkOf = (g: number) => Math.floor(g / GRID);

/** Where the player arrives: chunk (0, 0), the west end of its first cell, a solid wall behind, facing east (heading 0). */
export const ARRIVAL = { x: OFFICES.WALL / 2 + 0.7, y: CELL / 2, heading: 0 };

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
  return spots.map((s, k) => {
    const u = unit(seed, 41 + k, gx * 31, gy);
    const state: LightState = u < OFFICES.LIGHT_ON ? "on" : u < OFFICES.LIGHT_ON + OFFICES.LIGHT_FLICKER ? "flicker" : "dead";
    return { x: s.x, y: s.y, storey, state, alongX: false };
  });
}

/** A wall edge as collision boxes: whole, or in two pieces either side of its doorway. Each runs WALL/2 past its ends to close the corners. */
export function segBoxes(s: Seg): Rect[] {
  const h = OFFICES.WALL / 2;
  const pieces: [number, number][] = s.kind === "door" && s.gap ? [[-h, s.gap[0]], [s.gap[1], CELL + h]] : [[-h, CELL + h]];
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
      if (v !== "open") segs.push({ axis: "y", x0: gx * CELL, y0: gy * CELL, x1: gx * CELL, y1: (gy + 1) * CELL, kind: v, gap: v === "door" ? doorGap(seed, "y", gx, gy) : undefined });
      const hk = edgeKind(seed, "x", gx, gy);
      if (hk !== "open") segs.push({ axis: "x", x0: gx * CELL, y0: gy * CELL, x1: (gx + 1) * CELL, y1: gy * CELL, kind: hk, gap: hk === "door" ? doorGap(seed, "x", gx, gy) : undefined });
    }
  const sight = segs.flatMap(segBoxes);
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
  // office fronts: on the faces of whole walls, now and then (both faces of a wall are rooms)
  const fronts: Front[] = [];
  for (const s of segs) {
    if (s.kind !== "wall") continue;
    const gx = Math.round(s.x0 / CELL);
    const gy = Math.round(s.y0 / CELL);
    for (const side of [1, -1]) {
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
  return { cx, cy, segs, boxes, sight, wells, lights, fronts };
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

/** The faces in a chunk that can take the exit door: both faces of each whole wall it owns, except those with an office front. */
export function exitFaces(c: OfficeChunk): ExitSpot[] {
  const taken = new Set(c.fronts.map((f) => f.face));
  const out: ExitSpot[] = [];
  for (const s of c.segs) {
    if (s.kind !== "wall") continue;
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
