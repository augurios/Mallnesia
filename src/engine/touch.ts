// Touch controls (card "Mobile touch controls"): the maths behind a thumb stick for walking and a drag for looking. No DOM
// and no Three.js, so scripts/test-touch.mts runs the exact code the game runs. The on-screen pieces (the stick, the buttons)
// are in src/app/TouchControls.tsx; the runtime takes the numbers from here.

export const TOUCH = {
  /** The stick's reach (px): dragging this far is full speed. */
  STICK_RADIUS: 56,
  /** Below this fraction of the radius the stick does nothing, so a resting thumb never walks the player. */
  DEAD_ZONE: 0.16,
  /** Pulling the stick this far (fraction) or more runs. */
  RUN_AT: 0.92,
  /** Radians of turn per pixel dragged, before the sensitivity setting (mouse: 0.002 per count; fingers are coarser). */
  LOOK_PER_PX: 0.0042,
};

export interface StickValue {
  /** -1 to 1: forward is positive (the thumb moved up the screen). */
  forward: number;
  /** -1 to 1: right is positive. */
  strafe: number;
  /** The stick is pulled to the end: run. */
  run: boolean;
}

/** The stick from how far the thumb moved from where it first touched (screen px, y down). */
export function stickValue(dx: number, dy: number, radius: number = TOUCH.STICK_RADIUS): StickValue {
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { forward: 0, strafe: 0, run: false };
  const frac = Math.min(1, len / radius);
  if (frac < TOUCH.DEAD_ZONE) return { forward: 0, strafe: 0, run: false };
  // outside the dead zone the response starts at 0 and reaches 1 at the edge, so there is no jump when it wakes
  const scaled = (frac - TOUCH.DEAD_ZONE) / (1 - TOUCH.DEAD_ZONE);
  return { forward: (-dy / len) * scaled, strafe: (dx / len) * scaled, run: frac >= TOUCH.RUN_AT };
}

/** A look drag of (dx, dy) px as the yaw and pitch change (radians): the same signs as the mouse (drag right turns right, drag up looks up). */
export function lookDelta(dx: number, dy: number, sensitivity = 1): { yaw: number; pitch: number } {
  return { yaw: -dx * TOUCH.LOOK_PER_PX * sensitivity, pitch: -dy * TOUCH.LOOK_PER_PX * sensitivity };
}

/** Whether to show touch controls: a coarse pointer (a finger), or several touch points with a mobile browser. */
export function isTouchDevice(env: { coarsePointer: boolean; maxTouchPoints: number; mobileUA: boolean }): boolean {
  return env.coarsePointer || (env.maxTouchPoints > 1 && env.mobileUA);
}
