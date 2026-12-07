// The mall's acoustics: an impulse response made in code (no recording, no license), for a ConvolverNode. An empty
// mall at night is a big room of hard surfaces (tile floors, glass shopfronts, concrete, the atrium's height): a long
// tail, a few early echoes off the nearest walls, and highs that die sooner than lows (air and soft shutters eat them).
// No DOM and no Web Audio here, so scripts/test-reverb.mts runs the exact code the game runs. Every number is a first
// guess for Augusto to tune by ear.

export const REVERB = {
  /** Length of the response, seconds. */
  SECONDS: 3.2,
  /** Time for the lows (below CROSSOVER) to fall 60 dB, seconds. */
  RT_LOW: 3.0,
  /** Time for the highs to fall 60 dB, seconds. */
  RT_HIGH: 1.9,
  /** Where lows and highs part, Hz. */
  CROSSOVER: 900,
  /** Silence before the tail starts, seconds (the time sound takes to reach a far wall and come back). */
  PRE_DELAY: 0.03,
  /** Early echoes off near walls: [seconds, level]. Each channel gets them slightly apart, so they spread. */
  EARLY: [
    [0.011, 0.5],
    [0.019, 0.38],
    [0.027, 0.33],
    [0.041, 0.26],
    [0.058, 0.2],
    [0.077, 0.15],
  ] as const,
  /** How much of a sound goes into the reverb at the reference distance (the send level). */
  WET: 0.32,
  /**
   * The player's own footsteps' send. Higher than WET: they are right at the ear, so the direct sound is loud and the
   * room has to be strong to be heard under it (and in an empty mall your own steps echoing is the point).
   */
  FOOTSTEP_WET: 0.8,
  /** Far sounds are mostly room: the send grows as the direct sound fades, up to this many times WET. */
  WET_FAR_MAX: 3,
  /** The reverb's return is band-limited: no rumble build-up, no fizz. Hz. */
  RETURN_HIGHPASS: 110,
  RETURN_LOWPASS: 6500,
};

/** A small seeded random stream (the same room every load). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The impulse response, one Float32Array per channel (stereo, the two decorrelated). */
export function mallImpulse(sampleRate: number, opts: Partial<typeof REVERB> = {}): Float32Array[] {
  const r = { ...REVERB, ...opts };
  const length = Math.floor(r.SECONDS * sampleRate);
  const pre = Math.floor(r.PRE_DELAY * sampleRate);
  const lpK = 1 - Math.exp((-2 * Math.PI * r.CROSSOVER) / sampleRate); // one-pole low-pass coefficient
  const kLow = -6.9078 / (r.RT_LOW * sampleRate); // ln(0.001) per sample
  const kHigh = -6.9078 / (r.RT_HIGH * sampleRate);
  const onset = Math.floor(0.012 * sampleRate); // the tail swells in, so it never clicks
  const tailFade = Math.floor(0.15 * sampleRate);
  return [0, 1].map((ch) => {
    const rand = rng(1995 + ch * 7919);
    const out = new Float32Array(length);
    let low = 0;
    for (let i = pre; i < length; i++) {
      const n = rand() * 2 - 1;
      low += (n - low) * lpK;
      const high = n - low;
      const j = i - pre;
      let v = low * Math.exp(kLow * j) * 2.2 + high * Math.exp(kHigh * j); // the low band is quieter after filtering: lift it
      if (j < onset) v *= j / onset;
      if (i > length - tailFade) v *= (length - i) / tailFade;
      out[i] = v * 0.35;
    }
    for (const [at, level] of r.EARLY) {
      const i = Math.floor((at * (1 + (ch ? 0.07 : -0.05))) * sampleRate);
      if (i < length) out[i] += level * (rand() < 0.5 ? -1 : 1);
    }
    return out;
  });
}

/**
 * The send level for a sound with this direct-path gain (the panner's distance gain, 1 at its reference distance):
 * the direct sound fades with distance but the room does not, so far sounds are mostly reverb.
 */
export function wetFor(directGain: number): number {
  const g = Math.max(1e-3, Math.min(1, directGain));
  return REVERB.WET * Math.min(REVERB.WET_FAR_MAX, 1 / Math.sqrt(g));
}

/** The panner's distance gain for the "inverse" model (Web Audio's formula), to feed `wetFor`. */
export function inverseGain(distance: number, ref: number, rolloff: number): number {
  const d = Math.max(distance, ref);
  return ref / (ref + rolloff * (d - ref));
}
