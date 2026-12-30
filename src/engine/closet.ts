// The cleaning storeroom on floor 1 (decided by Augusto, 2026-12-29): the 3 x 3 m block at the south end of the SE
// bathrooms' entry hall, hollowed out (`cleaning_closet` in docs/floorplans/build_floorplans.py: x 96.5 to 99, y 30.5
// to 32.5 inside), its door one only the mall opens (f1_closet in docs/floorplans/secret_doors.json). Everything in it is
// one kit piece, `closet_room` (scripts/kit/closet.mts), placed at the room's middle, unturned, by the SE bathrooms'
// fixtures (docs/floorplans/baths.json). The night cleaner's log (the `limpieza` note, notes.ts) hangs on a clipboard on
// its west wall. No DOM and no Three.js: the kit build and the game both read this.

/** The piece's origin (plan meters) and floor (0-based). Its frame: local x = plan x - x (east), local z = y - plan y
 *  (south), as every unturned kit piece. */
export const CLOSET = { floor: 0, x: 97.75, y: 31.5 };

/** The log on its clipboard, in the piece's frame: the page's middle (x on the board's face, `h` above the floor), its
 *  size, and the board's middle (the clipboard hangs from a nail on the west wall, its face looking east, +x). */
export const CLOSET_LOG = { x: -1.2405, h: 1.47, z: -0.05, w: 0.205, hgt: 0.27 };

/** Where the log is in plan meters, `h` above the floor, and the plan heading its face looks along (east). */
export function closetLog(): { x: number; y: number; h: number; facing: number } {
  return { x: CLOSET.x + CLOSET_LOG.x, y: CLOSET.y - CLOSET_LOG.z, h: CLOSET_LOG.h, facing: 0 };
}
