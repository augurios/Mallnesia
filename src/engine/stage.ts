// The stage under the floor 3 cinema food stand (reference/other photos/cinema-food-stand-*): the stand and the queue
// in front of it sit on a platform of polished black granite, three steps above the concourse, with white tiled steps
// along its front, and on into the two short hallways to the cinemas' doors. One definition for everything that has to agree on it: the blockout builds the platform and the
// steps (scripts/blockout/stage.mts), the props placed on it are lifted onto it (scripts/build-props.mts), and the
// people who walk there (the guard, the shadow, the girl, the watchers) stand on it instead of sinking into it.

export const STAGE = {
  floor: 2, // 0-based: plan floor 3
  x0: 42, // the whole cinema front (the plan's cinema_lobby), wall to wall
  x1: 90,
  edge: 164.4, // plan y of the platform's front edge (the top step's nose): 2 m into the north hall's side of the concourse
  back: 171, // and of its back, the stand's block and the cinemas
  rise: 0.15, // per step
  steps: 3, // risers from the concourse up to the platform
  tread: 0.32,
  /** A gap in the steps in the middle, where the ticket kiosk stands on the concourse against the platform's face. */
  notch: [65, 67] as [number, number],
  /** The hallways to the cinemas' doors, either side of the stand (the plan's cinema_hall boxes): floored at the
   *  platform's height, x0, x1, y0, y1. */
  halls: [
    [48, 54, 171, 177],
    [78, 84, 171, 177],
  ] as [number, number, number, number][],
};

/** The platform's height above the concourse (0.45 m). */
export const STAGE_H = STAGE.rise * STAGE.steps;
/** Plan y of the bottom step's nose: the steps take up the strip from here to STAGE.edge. */
export const STAGE_FOOT = STAGE.edge - STAGE.tread * (STAGE.steps - 1);

/**
 * How far above its floor the ground is at plan (x, y) on floor `floor` (0-based): the platform's height on it, the
 * tread's on a step, 0 everywhere else. `smooth` gives a ramp over the steps instead (for people walking up them, who
 * would otherwise jump a riser at a time).
 */
export function stageLift(floor: number, x: number, y: number, smooth = false): number {
  const s = STAGE;
  if (floor !== s.floor) return 0;
  if (s.halls.some(([x0, x1, y0, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) return STAGE_H;
  if (x < s.x0 || x > s.x1 || y > s.back) return 0;
  if (y >= s.edge) return STAGE_H;
  if (x > s.notch[0] && x < s.notch[1]) return 0;
  const foot = STAGE_FOOT - s.tread; // where the bottom riser starts if ramped
  if (y < (smooth ? foot : STAGE_FOOT)) return 0;
  if (smooth) return (STAGE_H * (y - foot)) / (s.edge - foot);
  return s.rise * (1 + Math.floor((y - STAGE_FOOT) / s.tread));
}
