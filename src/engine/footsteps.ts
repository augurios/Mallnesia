// How each of the player's footsteps differs from the last, so one sample never sounds like a machine. No DOM and no
// Web Audio here, so scripts/test-footsteps.mts runs the exact rules the game runs; audio.ts plays the result. Every
// number is a first guess for Augusto to tune by ear.
//
// A real run is uneven in a few ways at once, and each is here:
//   - the two feet are not the same: one lands a little heavier (FOOT_BIAS);
//   - the force wanders over a few strides, harder then easier (DRIFT), instead of jumping at random each step;
//   - each step has its own small random difference on top (SPREAD);
//   - now and then a foot lands light, on the ball, softer and duller (LIGHT_CHANCE).
// All of it grows with the effort: a walk stays even, a sprint is the most uneven.

export const FOOTSTEPS = {
  /** Base level at a standstill-slow walk, and how much more a full sprint adds (times effort squared). */
  LEVEL_BASE: 0.14,
  LEVEL_RUN: 0.44,
  /** Low-pass at a slow walk, and how much a sprint opens it (Hz, times effort squared). */
  CUTOFF_BASE: 1700,
  CUTOFF_RUN: 10000,
  /** The heavier foot is this much louder at a sprint (fraction). */
  FOOT_BIAS: 0.12,
  /** How far the force wanders over a few strides at a sprint (fraction), and how much each step keeps of the last. */
  DRIFT: 0.15,
  DRIFT_KEEP: 0.65,
  /** Each step's own random difference (fraction, either way): at a walk, and added at a sprint. */
  SPREAD_WALK: 0.1,
  SPREAD_RUN: 0.16,
  /** Chance at a sprint of a light step, and how it sounds (level and cutoff times this). */
  LIGHT_CHANCE: 0.14,
  LIGHT_LEVEL: 0.55,
  LIGHT_CUTOFF: 0.6,
  /** Playback speed: random range, and how much lower at a sprint (a heavier foot). */
  RATE_SPREAD: 0.12,
  RATE_RUN_DROP: 0.03,
  /** Each step's own random difference in brightness (fraction, either way). */
  CUTOFF_SPREAD: 0.15,
};

/** What carries from one step to the next: which foot lands, and where the wandering force is. */
export interface StrideState {
  foot: 0 | 1;
  drift: number;
}

export const newStride = (): StrideState => ({ foot: 0, drift: 0 });

/** One step at this effort (0 slow walk to 1 sprint): its level, speed and cutoff, and the state for the next step. */
export function nextStep(effort: number, state: StrideState, random: () => number = Math.random): { gain: number; rate: number; cutoff: number; light: boolean; state: StrideState } {
  const f = FOOTSTEPS;
  const k = Math.max(0, Math.min(1, effort));
  const k2 = k * k;
  const r = () => random() * 2 - 1; // -1 to 1
  const drift = state.drift * f.DRIFT_KEEP + r() * (1 - f.DRIFT_KEEP);
  const foot: 0 | 1 = state.foot === 0 ? 1 : 0;
  const light = random() < f.LIGHT_CHANCE * k2;
  let gain = (f.LEVEL_BASE + f.LEVEL_RUN * k2) * (1 + (foot === 0 ? f.FOOT_BIAS : 0) * k) * (1 + drift * f.DRIFT * k) * (1 + r() * (f.SPREAD_WALK + f.SPREAD_RUN * k));
  let cutoff = (f.CUTOFF_BASE + f.CUTOFF_RUN * k2) * (1 + r() * f.CUTOFF_SPREAD);
  if (light) {
    gain *= f.LIGHT_LEVEL;
    cutoff *= f.LIGHT_CUTOFF;
  }
  const rate = 1 - f.RATE_SPREAD / 2 + random() * f.RATE_SPREAD - k * f.RATE_RUN_DROP + (light ? 0.03 : 0);
  return { gain: Math.max(0, gain), rate, cutoff, light, state: { foot, drift } };
}
