// The elusive exits (CLAUDE.md, "Finding an elusive exit"): each exit is seen first, then earned, and each has a rule the
// player has to learn from the notes and from how the mall behaves. Any one of them wins. Exits fade as sanity drops, so
// the player needs enough composure to find them. No DOM and no Three.js, so scripts/test-exits.mts runs the exact code
// the game runs.
//
// Built so far:
//   - THE GARAGE: answer the payphone (it rings, the way to go), then the roll-up gate rises and a ramp climbs to the
//     street (garage-gen.ts has the gate and the ramp; the runtime runs the stages).
//   - THE MAIN DOORS: seen from the atrium railing, far below. The way down always leads somewhere else; the way that
//     works makes no sense: go UP when the exit is below. Rule (in code, hinted in the "puerta" note): after seeing the
//     doors from the atrium on floor 2 or 3, taking the stairs down to floor 1 puts the player somewhere else, and taking
//     the stairs up from floor 2 to floor 3 puts them in the lobby with the doors open.
//   - Not built yet: the service dock (the third; see the card).

export type ExitId = "garage" | "main";

/** Ids stored in `progress.exits` (saved): what the player has seen or opened. */
export const EXIT_FLAGS = {
  mainSeen: "main_seen",
  mainOpen: "main_open",
  garageSeen: "garage_seen",
  garageOpen: "garage_open",
} as const;

/** The main doors (plan meters, floor 1), and how close the player must come to walk out. */
export const MAIN_DOORS = [
  { x: 74.5, y: 7 },
  { x: 79.5, y: 13 },
];
export const MAIN_ZONE_R = 2.4;
/** Where the player stands when the mall brings them to the lobby with the doors open, and which way they face. */
export const LOBBY_ARRIVAL = { x: 76, y: 15 };

/** The south railing of atrium A (the `atrium_a` void of the plans starts at y = 51; the walkway along its south edge is at 44 to 58), from which the main doors are seen far below. */
const RAILING = { x0: 51, x1: 78, y0: 44, y1: 58 };

/**
 * The main doors count as seen when the player stands at the south railing of atrium A on floor 2 or 3 (0-based floor 1 or 2), looking south toward them (within 50 degrees). `heading` is the plan heading.
 */
export function seesMainDoors(floor: number, x: number, y: number, heading: number): boolean {
  if (floor < 1) return false;
  if (x < RAILING.x0 || x > RAILING.x1 || y < RAILING.y0 || y > RAILING.y1) return false;
  const south = -Math.PI / 2;
  const d = Math.atan2(Math.sin(heading - south), Math.cos(heading - south));
  return Math.abs(d) < (50 * Math.PI) / 180;
}

export type StairResult = "elsewhere" | "open" | null;

/**
 * The rule of the main doors, applied when the player changes floor on foot (`from` and `to` are 0-based floors) and has
 * seen the doors: going down to floor 1 leads elsewhere; going up from floor 2 to floor 3 opens the doors.
 */
export function mainDoorsRule(from: number, to: number, seen: boolean, open: boolean): StairResult {
  if (!seen || open) return null;
  if (to === 0 && from >= 1) return "elsewhere";
  if (from === 1 && to === 2) return "open";
  return null;
}

/** Whether the player is at the main doors. */
export const atMainDoors = (x: number, y: number) => MAIN_DOORS.some((d) => Math.hypot(d.x - x, d.y - y) <= MAIN_ZONE_R);

/**
 * How much of an exit the player can still make out, 0 to 1, by sanity: full above 0.6, gone below 0.1. An exit with
 * less than `EXIT_MIN` of it left cannot be used: the composure to find it is gone.
 */
export const exitVisibility = (sanity: number) => Math.max(0, Math.min(1, (sanity - 0.1) / 0.5));
export const EXIT_MIN = 0.15;
