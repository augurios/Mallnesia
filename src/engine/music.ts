// The background score: three versions of the same piece (calm, uneasy, bad) that play in sync, and a mix that
// slides between them as sanity falls. No DOM and no Web Audio here, so scripts/test-music.mts runs the exact rules
// the game runs; audio.ts does the playing. Every number here is a first guess for Augusto to tune by playing.
//
// The files loop seamlessly: the last 6 s of each bounce were crossfaded into its opening (all three cut the same,
// so they stay the same length; originals 187.3 s, loops 181.3 s, 128 kbps).
//
// The shadow is found by ear (its rumble and breath, audio.ts), so while it is in the mall the score steps back.

/** The layers, calmest first. Same length, same piece: only the darkness changes. */
export const MUSIC_URLS = [
  "./soundtrack/darkAmbient1.mp3",
  "./soundtrack/darkAmbient2.mp3",
  "./soundtrack/darkAmbient3.mp3",
] as const;

export const MUSIC = {
  /** Overall level of the score under the sound effects (0 to 1). */
  VOLUME: 0.35,
  /** Each layer's own level on top of VOLUME, calmest first (Augusto: calm up 10% then down 8%, uneasy and worse up 20%). */
  LAYER_LEVEL: [1.012, 1.2, 1.2] as const,
  /**
   * Sanity at which each layer is the only one heard, calmest first. Between two of them the mix crossfades.
   * The calm layer holds while the screen shows no effects (sanity.ts, EFFECTS_BELOW).
   */
  POINTS: [0.7, 0.4, 0.15] as const,
  /** Seconds the mix takes to follow a change (a sudden drop in sanity slides, it does not jump). */
  MIX_TIME: 1.5,
  /** How far the score drops while the shadow is in the mall (fraction of its level), and while it hunts. */
  DUCK_PRESENT: 0.3,
  DUCK_HUNTING: 0.5,
  /** Seconds the duck takes to come in and to go back. */
  DUCK_TIME: 1.2,
  /** How often (s) the layers are checked against the lead. */
  SYNC_EVERY: 0.5,
  /** Keeping the layers together: within this (s) a layer is left alone. */
  SYNC_SLACK: 0.015,
  /** A layer further off than this (s) is moved at once (a stall while loading, the first start). */
  SYNC_JUMP: 0.25,
  /** Speed change (per second off) used to ease a layer back. */
  SYNC_GAIN: 0.5,
  /** Most an audible layer's speed is changed (0.004 is about 7 cents: not heard in this music). */
  SYNC_RATE_AUDIBLE: 0.004,
  /** Most a silent layer's speed is changed: nobody hears it, so it catches up fast. */
  SYNC_RATE_SILENT: 0.1,
  /** A layer quieter than this counts as silent. */
  AUDIBLE_ABOVE: 0.03,
};

/**
 * The gain of each layer at this sanity: an equal-power crossfade between the two layers around it, so the loudness
 * holds through the fade. Sums of squares are 1.
 */
export function layerGains(sanity: number, points: readonly number[] = MUSIC.POINTS): number[] {
  const gains = points.map(() => 0);
  if (sanity >= points[0]) gains[0] = 1;
  else if (sanity <= points[points.length - 1]) gains[points.length - 1] = 1;
  else {
    for (let i = 0; i < points.length - 1; i++) {
      const hi = points[i];
      const lo = points[i + 1];
      if (sanity <= hi && sanity >= lo) {
        const t = (hi - sanity) / (hi - lo); // 0 at the calmer layer, 1 at the darker
        gains[i] = Math.cos((t * Math.PI) / 2);
        gains[i + 1] = Math.sin((t * Math.PI) / 2);
        break;
      }
    }
  }
  return gains;
}

/** The level of each layer at this sanity: the crossfade times each layer's own level (before VOLUME). */
export function layerLevels(sanity: number): number[] {
  return layerGains(sanity).map((g, i) => g * MUSIC.LAYER_LEVEL[i]);
}

/** The score's level by the shadow: 1 when it is absent; `presence` is its fade in (0 to 1). */
export function duckLevel(presence: number, hunting: boolean): number {
  const p = Math.max(0, Math.min(1, presence));
  return 1 - p * (hunting ? MUSIC.DUCK_HUNTING : MUSIC.DUCK_PRESENT);
}

/**
 * How far a layer is from the lead, in seconds, the short way round the loop (a layer that has just looped is
 * slightly ahead, not a whole piece behind). Positive: the layer is ahead.
 */
export function loopOffset(layer: number, lead: number, duration: number): number {
  let d = layer - lead;
  if (duration > 0) {
    d %= duration;
    if (d > duration / 2) d -= duration;
    if (d < -duration / 2) d += duration;
  }
  return d;
}

/** What to do with a layer to keep it with the lead: move it now, or play it at this speed until the next check. */
export function syncAction(offset: number, audible: boolean): { seek: boolean; rate: number } {
  const off = Math.abs(offset);
  if (off <= MUSIC.SYNC_SLACK) return { seek: false, rate: 1 };
  if (off > MUSIC.SYNC_JUMP) return { seek: true, rate: 1 };
  // ahead: slow down; behind: speed up; by how far off it is, up to the limit
  const max = audible ? MUSIC.SYNC_RATE_AUDIBLE : MUSIC.SYNC_RATE_SILENT;
  return { seek: false, rate: 1 - Math.max(-max, Math.min(max, offset * MUSIC.SYNC_GAIN)) };
}
