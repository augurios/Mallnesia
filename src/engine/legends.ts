// The legends' cycles (CLAUDE.md, "Threats"): every threat is in the mall from the start, but only as a hint; reading
// its note wakes it fully. The mall shows each visitor something different: until the player knows the story, it only
// hints at it, and once they know, it commits. So the note is the payoff that explains what the player already met,
// not an on-switch they could learn to avoid.
//
//   hint  (asleep): the girl in white and the shadow are seen far away and are gone the moment the player walks toward
//                   them or points the flashlight at them; a watcher is one still, far figure that could be anyone.
//   awake         : the full behavior (girl.ts, shadow.ts, watchers.ts).
//
// What wakes one, for good (saved in `progress.legends`):
//   - its note was read (the shadow also needs SHADOW_GATE of exploration: the player must have had time to learn to
//     hide and to keep the light off before the one threat that can catch them starts hunting);
//   - or the backup: enough exploration (guard-rounds.ts, `Exploration.score`), so a player who skips notes still
//     meets every legend.
// And while sanity is below PANIC_BELOW every legend is awake (not for good: it goes back to hints when sanity
// recovers, at each threat's next appearance).
//
// No DOM and no Three.js, so scripts/test-legends.mts runs the exact code the game runs. Every number is a first guess
// for Augusto to tune by playing.

export type Legend = "watchers" | "girl" | "shadow";
export const LEGEND_IDS: Legend[] = ["watchers", "girl", "shadow"];

export const AWAKE = {
  /** The note that wakes each legend (notes.ts ids). */
  NOTE: { watchers: "miradas", girl: "dulceria", shadow: "sombra" } as Record<Legend, string>,
  /** The backup: exploration score at which it wakes even with its note unread (the guard returns at 60). */
  BACKUP: { watchers: 70, girl: 100, shadow: 140 } as Record<Legend, number>,
  /** The shadow's note wakes it only once the player has explored this much. */
  SHADOW_GATE: 60,
  /** Below this sanity every legend is awake. */
  PANIC_BELOW: 0.5,
};

/** Whether `legend` wakes for good with these notes read at this exploration score. */
export function wakes(legend: Legend, notesRead: readonly string[], score: number): boolean {
  if (score >= AWAKE.BACKUP[legend]) return true;
  if (!notesRead.includes(AWAKE.NOTE[legend])) return false;
  return legend !== "shadow" || score >= AWAKE.SHADOW_GATE;
}

/** Which legends are awake. `woken` is the saved list (`progress.legends`); `force` is the ?legends= debug switch. */
export class Legends {
  woken: Legend[] = [];
  force: "awake" | "asleep" | null = null;

  /** Wakes the legends whose note or backup is reached. Returns the ones that woke now. */
  update(notesRead: readonly string[], score: number): Legend[] {
    const now = LEGEND_IDS.filter((l) => !this.woken.includes(l) && wakes(l, notesRead, score));
    this.woken.push(...now);
    return now;
  }

  /** Whether `legend` behaves fully now. `always` is a moment when the mall throws everything (the walk out with the guard). */
  awake(legend: Legend, sanity: number, always = false): boolean {
    if (this.force) return this.force === "awake";
    return always || sanity < AWAKE.PANIC_BELOW || this.woken.includes(legend);
  }

  /** Loads the saved list (unknown ids are dropped). */
  load(saved: readonly string[]) {
    this.woken = LEGEND_IDS.filter((l) => saved.includes(l));
  }
}

export const OMEN = {
  /** How far a hint stands from the player when it appears (m). */
  GIRL_DIST: [18, 30] as [number, number],
  SHADOW_DIST: [20, 32] as [number, number],
  /** Walking this many meters closer than where it was first seen makes it go. */
  APPROACH: 3,
  /** And it never lets the player within this distance (m). */
  NEAR: 12,
  /** Past this distance it is gone. */
  LEAVE_DIST: 45,
  /** Never seen in this long (s), it is gone too. */
  LIFETIME: 40,
  /** The flashlight's bright middle: within this many radians of where it points, and in its reach, the hint goes. */
  BEAM_HALF_ANGLE: 0.3,
  /** Seconds to fade out when it goes: faster than a normal leave, it is simply not there anymore. */
  FADE_OUT: 0.45,
};

/** Whether a point `distance` away, `offAxis` radians off where the flashlight points, is in its bright middle. */
export function inBeam(on: boolean, distance: number, offAxis: number, reach: number): boolean {
  return on && distance <= reach && Math.abs(offAxis) <= OMEN.BEAM_HALF_ANGLE;
}

/** A hint's leave rule: it goes the moment it is lit, approached or left far behind, or when nobody saw it in time. */
export class Omen {
  private t = 0;
  private seen = false;
  private ref = Infinity;
  get wasSeen() {
    return this.seen;
  }
  /** Advances it. `inView`: the player sees it now; `lit`: in the flashlight's beam. Returns true when it must go. */
  update(dt: number, distance: number, inView: boolean, lit: boolean): boolean {
    this.t += dt;
    if (inView && !this.seen) {
      this.seen = true;
      this.ref = distance;
    }
    if (lit || distance < OMEN.NEAR || distance > OMEN.LEAVE_DIST) return true;
    if (this.seen && distance < this.ref - OMEN.APPROACH) return true;
    return !this.seen && this.t > OMEN.LIFETIME;
  }
}
