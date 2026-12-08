// The shadow's breath: when each breath comes, how long its parts last and how hard it is, by what the shadow is
// doing. No DOM and no Web Audio here, so scripts/test-shadow-voice.mts runs the exact rules the game runs; audio.ts
// makes the sound. Every number is a first guess for Augusto to tune by ear.
//
// It has no legs, so no footsteps: it is heard by its breathing, which nothing else in the game (or the score) does.
// It is a heavy, grunting breath (Augusto: a regular grunt breathing, not a call): an unvoiced in-breath (a soft
// hiss that rises, holds and fades), then an out-breath that starts with a short voiced grunt ("huh", a low voice
// falling in pitch) and tails off in a duller hiss. Broad noise only: no narrow bands, no fast wobble (both made it
// sound like a bird). What is wrong about it is the pace: far too slow while it stalks (a breath every 6.5 s), and
// it quickens as the shadow closes in: calm (stalking), alert (investigating or searching), hunting.

export type ShadowMood = "calm" | "alert" | "hunting";

export interface BreathShape {
  /** Seconds from this breath's start to the next one's. */
  period: number;
  /** The in-breath, the still moment after it, and the out-breath (seconds). */
  inhale: number;
  hold: number;
  exhale: number;
  /** Peak levels of the in-breath's hiss and the out-breath's. */
  inLevel: number;
  outLevel: number;
  /** The grunt at the start of the out-breath: its level and how long it lasts (s). */
  grunt: number;
  gruntTime: number;
  /** The grunt's voice pitch, falling from `gruntFrom` to `gruntTo` (Hz: a low human voice). */
  gruntFrom: number;
  gruntTo: number;
  /** How bright the hiss is (its low-pass, Hz): the in-breath, and the out-breath at its start. */
  inBright: number;
  outBright: number;
}

export const SHADOW_VOICE: Record<ShadowMood, Omit<BreathShape, "period"> & { period: number; jitter: number }> = {
  calm: { period: 6.5, jitter: 0.6, inhale: 2.0, hold: 0.2, exhale: 2.6, inLevel: 0.45, outLevel: 0.6, grunt: 0.22, gruntTime: 0.35, gruntFrom: 105, gruntTo: 82, inBright: 3400, outBright: 2500 },
  alert: { period: 3.4, jitter: 0.35, inhale: 1.0, hold: 0.1, exhale: 1.5, inLevel: 0.55, outLevel: 0.7, grunt: 0.3, gruntTime: 0.28, gruntFrom: 115, gruntTo: 88, inBright: 3700, outBright: 2700 },
  hunting: { period: 1.35, jitter: 0.12, inhale: 0.42, hold: 0.04, exhale: 0.72, inLevel: 0.7, outLevel: 0.85, grunt: 0.42, gruntTime: 0.2, gruntFrom: 128, gruntTo: 95, inBright: 4000, outBright: 3000 },
};

/**
 * Where it is must be heard. Ears place a sound by its direct path and by its highs (above ~2 kHz); the room's echo
 * comes from everywhere and lows come from nowhere. So: the hiss keeps its highs (`inBright`/`outBright` above), its
 * send into the room is a fraction of other sounds' (`WET_SCALE`), and the rumble under it is kept low.
 */
export const SHADOW_SPACE = {
  /** Its send into the mall's reverb, times the usual one (reverb.ts). */
  WET_SCALE: 0.3,
  /** The rumble's level (it cannot be placed, so it only adds weight), and while hunting. */
  RUMBLE: 0.25,
  RUMBLE_HUNTING: 0.5,
};

/** The second vocal tone against the first: a hair apart, for a rough throat (not a chord). */
export const THROAT_DETUNE = 1.012;

/** The shadow's mood from its brain's state (shadow.ts). */
export function moodOf(state: string): ShadowMood {
  if (state === "hunting") return "hunting";
  if (state === "investigating" || state === "searching") return "alert";
  return "calm";
}

/** The next breath at this mood. `random` gives 0 to 1; the period wanders by up to `jitter` either way. */
export function nextBreath(mood: ShadowMood, random: () => number = Math.random): BreathShape {
  const m = SHADOW_VOICE[mood];
  const { jitter, ...shape } = m;
  return { ...shape, period: m.period + (random() * 2 - 1) * jitter };
}

/**
 * Whether a breath already planned should be cut short because the mood just got more urgent: true when the next
 * breath is further off than a whole period of the new mood (a hunt must be heard at once, not after a slow breath).
 */
export function cutShort(secondsToNext: number, mood: ShadowMood): boolean {
  return secondsToNext > SHADOW_VOICE[mood].period;
}
