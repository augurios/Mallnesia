// The false wall (pure: no DOM, no Three.js; scripts/blockout and scripts/build-nav.mts import it too). The floor 3 north
// hall's east end opened straight into the secret hallway; a plaster wall now closes it, drawn on both sides like any
// wall (scripts/blockout/shell.mts, material `falsewall`) but with no collision: walking through it from either side
// enters the office level (runtime.ts), with no fade. The nav grid treats it as a wall (scripts/build-nav.mts), so the
// shadow, the guard and the rest never walk or see through it, and the baked occlusion darkens its foot like a wall's.

/** A wall along plan x = `x`, from y0 to y1, on floor index `fi` (0-based: 2 is floor 3). */
export const FALSE_WALL = { fi: 2, x: 108, y0: 159, y1: 165 } as const;

/** How far from the wall the player is put back when they leave the offices (they step out of it). */
export const FALSE_WALL_OUT = 0.7;
/**
 * The swap comes this far before the wall's plane: the camera's near plane (0.05 m, its corners about 0.09 m out on a wide
 * screen) would otherwise cut into the wall for a few frames and show what is behind it.
 */
export const FALSE_WALL_REACH = 0.12;

/** Whether the plan point is within the wall's span (along it). */
export const alongFalseWall = (y: number) => y > FALSE_WALL.y0 && y < FALSE_WALL.y1;

/**
 * Whether moving from x0 to (x1, y1) on floor index `fi` walked into the false wall (to within FALSE_WALL_REACH of it):
 * +1 going east (from the hall), -1 going west (from the secret hallway), 0 if not.
 */
export function crossedFalseWall(fi: number, x0: number, x1: number, y1: number): 1 | -1 | 0 {
  if (fi !== FALSE_WALL.fi || !alongFalseWall(y1)) return 0;
  const west = FALSE_WALL.x - FALSE_WALL_REACH;
  const east = FALSE_WALL.x + FALSE_WALL_REACH;
  if (x0 < west && x1 >= west) return 1;
  if (x0 > east && x1 <= east) return -1;
  return 0;
}

/**
 * Where the player steps back out of the wall into the mall: `side` -1 on the hall side (west of it, facing west), +1
 * on the secret hallway side. `y` is kept within the span, clear of its ends.
 */
export function falseWallExit(side: 1 | -1, y: number): { x: number; y: number; heading: number } {
  const clampY = Math.min(FALSE_WALL.y1 - 0.6, Math.max(FALSE_WALL.y0 + 0.6, y));
  return { x: FALSE_WALL.x + side * FALSE_WALL_OUT, y: clampY, heading: side < 0 ? Math.PI : 0 };
}
