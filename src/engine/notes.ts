// Readable notes (CLAUDE.md, "Interaction (E)"): papers lying about the mall that the player reads with E. No pickup,
// no inventory: the note stays where it is. Together they tell the backstory gradually and hint each exit's rule
// (legend 15). Which notes were read is saved (`progress.notesRead`). No DOM and no Three.js, so scripts/test-notes.mts
// runs the exact code the game runs. The words live in strings/es-CR.ts (`notes`), keyed by the ids here.
import { MALL_ROOM, boardNote } from "./security.ts";
import { CLOSET, closetLog } from "./closet.ts";

export interface Note {
  id: string;
  /** 0-based floor. */
  floor: number;
  /** Plan position (meters, x east, y north) on open floor, and the angle the paper lies at (radians). */
  x: number;
  y: number;
  yaw: number;
  /** A paper on a wall instead of the floor (part of a kit piece, which draws it): its height above the floor and the
   *  plan heading its face looks along. It is read from in front of it, looking at it. */
  wall?: { h: number; facing: number };
}

/** The night cleaner's log on its clipboard in the cleaning storeroom (closet.ts). */
function closetNote(): Note {
  const c = closetLog();
  return { id: "limpieza", floor: CLOSET.floor, x: c.x, y: c.y, yaw: 0, wall: { h: c.h, facing: c.facing } };
}

/** The guard's log pinned on a room's corkboard (security.ts, `boardNote`): the floor 3 office's, or its copy's in the office level. */
export function logNote(room: Parameters<typeof boardNote>[0]): Note {
  const b = boardNote(room);
  return { id: "sombra", floor: room.floor, x: b.x, y: b.y, yaw: 0, wall: { h: b.h, facing: b.facing } };
}

/**
 * Where the notes lie, in the order the player is likely to meet them: the closing notice at the start, the guard's
 * shift sheet, the story of the land and the worker, then the hints for each exit. Positions are open floor on the
 * navigation map (the test checks).
 */
export const NOTES: Note[] = [
  { id: "cierre", floor: 0, x: 66, y: 24, yaw: 0.4 },
  { id: "ronda", floor: 0, x: 80, y: 24, yaw: -0.3 },
  { id: "obra", floor: 0, x: 97, y: 60, yaw: 1.1 },
  { id: "peon", floor: 0, x: 60, y: 90, yaw: 2.4 },
  // the main doors' rule, at the north end of the floor 1 east hall: look up from it, and the doors' light is at the far end
  { id: "puerta", floor: 0, x: 81, y: 150, yaw: 0.9 },
  // the night cleaner's log (legend 7, the food court's night noises), on a clipboard on the west wall of the cleaning
  // storeroom beside the SE bathrooms (closet.ts; the closet_room kit piece draws it), whose door only the mall opens
  // (docs/floorplans/secret_doors.json, f1_closet). Out of reach from the entry hall while the door is shut.
  closetNote(),
  { id: "parqueo", floor: 1, x: 14, y: 90, yaw: -1.2 },
  { id: "servicio", floor: 2, x: 48, y: 100, yaw: 0.2 },
  { id: "miradas", floor: 2, x: 109, y: 155, yaw: 1.9 },
  // the guard's log, pinned on the security office's corkboard (where the feeds show the shadow): it wakes the shadow (legends.ts)
  logNote(MALL_ROOM),
];

export const NOTE_REACH = 1.6;
const REACH_CONE = Math.cos((60 * Math.PI) / 180);

/** The note the player could read now: on this floor, within reach, and looked at roughly (plan heading). */
export function noteInReach(notes: Note[], x: number, y: number, floor: number, heading: number): Note | null {
  const hx = Math.cos(heading);
  const hy = Math.sin(heading);
  let best: Note | null = null;
  let bestD = Infinity;
  for (const n of notes) {
    if (n.floor !== floor) continue;
    const dx = n.x - x;
    const dy = n.y - y;
    const d = Math.hypot(dx, dy);
    if (d > NOTE_REACH || d >= bestD) continue;
    if (n.wall) {
      // on a wall: from in front of it (not beside it or behind the wall), looking at it
      const out = -dx * Math.cos(n.wall.facing) - dy * Math.sin(n.wall.facing);
      if (out < 0.2 || (dx * hx + dy * hy) / d < WALL_REACH_COS) continue;
    } else if (d > 0.5 && (dx * hx + dy * hy) / d < REACH_COS(d)) continue;
    bestD = d;
    best = n;
  }
  return best;
}

const WALL_REACH_COS = Math.cos((40 * Math.PI) / 180);
// A paper on the floor is below eye level: standing right over it the cone is wide, farther off it is narrower.
const REACH_COS = (d: number) => (d < 0.9 ? -1 : REACH_CONE);

/**
 * Notes that open by themselves the first time the player hides at a kind of hiding spot (hiding.ts): the paper is part
 * of the piece (the memo taped inside the cinema's food stand, scripts/kit/pieces.mts), so it has no place of its own
 * and is never in reach on the floor. Read ones are saved with the others (`progress.notesRead`).
 */
export const HIDE_NOTES: { id: string; pieces: string[] }[] = [{ id: "dulceria", pieces: ["cinema_counter_popcorn", "cinema_counter_drinks"] }];

/** The note to open now that the player is hidden at the spot (ids are `<piece>#<n>`), or null: none there, or read. */
export function hideNote(spotId: string, read: string[]): string | null {
  const piece = spotId.split("#")[0];
  return HIDE_NOTES.find((n) => n.pieces.includes(piece) && !read.includes(n.id))?.id ?? null;
}
