// The elusive exits (CLAUDE.md, "Finding an elusive exit"): each exit is seen first, then earned, and each has a rule the
// player has to learn from the notes and from how the mall behaves. Any one of them wins. Exits fade as sanity drops, so
// the player needs enough composure to find them. No DOM and no Three.js, so scripts/test-exits.mts runs the exact code
// the game runs.
//
// Built so far:
//   - (The garage's street exit, the payphone, gate and ramp, was removed by Augusto on 2026-12-27: the garage's booth now
//     holds the security office's key, and the way out is back into the mall. `garage_seen` and `garage_open` may sit in
//     older saves; nothing reads them.)
//   - THE MAIN DOORS: "don't take your eyes off them" (Augusto, 2026-12-13; it replaced "go up when the exit is below",
//     which was confusing). The mall only changes what nobody is watching, so the doors stay open only while the player
//     watches them. A faint strip of street light shows at them from far off, at the end of the floor 1 east hall (a
//     straight 150 m sightline). Once the "puerta" note is read, catching them in sight from at least `MAIN_WATCH.FAR`
//     away holds them: they ease open and their light grows as the player walks up. Looking away (off screen or behind
//     a wall) for more than `MAIN_WATCH.GRACE` loses them: they slam shut and go dark, and the player has to start again
//     from far off. Reaching them while held wins. `MainDoorsWatch` is the rule; the runtime says what is seen.
//   - Not built yet: the service dock (the third; see the card).

export type ExitId = "main";

/** Ids stored in `progress.exits` (saved): what the player has seen or opened. (`main_open`, from the old stair rule, may sit in older saves; nothing reads it.) */
export const EXIT_FLAGS = {
  /** The main doors were held in sight from afar at least once. */
  mainSeen: "main_seen",
} as const;

/** The main doors (plan meters, floor 1), and how close the player must come to walk out. */
export const MAIN_DOORS = [
  { x: 74.5, y: 7 },
  { x: 79.5, y: 13 },
];
export const MAIN_ZONE_R = 2.4;
/** The note that teaches the rule: until it is read the doors are only a faint light, never held. */
export const MAIN_NOTE = "puerta";
/** Each door's sight target: 1.2 m inside the lobby from the doorway (open floor; the doorway itself is wall on the nav grid). */
export const MAIN_SIGHT = MAIN_DOORS.map((d) => ({ x: d.x - (1.2 * 6) / Math.hypot(6, 5), y: d.y + (1.2 * 5) / Math.hypot(6, 5) }));
/** Where the debug ?exit=main puts the player: up the floor 1 east hall, 107 m from the east door, facing it. */
export const MAIN_WATCH_START = { x: 81, y: 120 };

export const MAIN_WATCH = {
  /** How far from the nearest door the player must be when they first catch the doors in sight (m). */
  FAR: 35,
  /** Seconds out of sight before the mall shuts them: a flicker at the screen's edge is forgiven, a look back is not. */
  GRACE: 0.35,
  /** Seconds the doors stay shut and dark after being lost, before they can be held again. */
  SHUT: 6,
};

export type MainDoorsState = "idle" | "held" | "shut";
export type MainDoorsEvent = "held" | "lost" | "reached" | null;

/**
 * The main doors' rule: idle (a faint light), held (watched since the player caught them from afar), shut (lost, for a
 * few seconds). `live` is whether the rule can run now (on floor 1, the note read, enough sanity, no escort); `seen`
 * whether a door is on screen and not behind a wall; `dist` the distance to the nearest door.
 */
export class MainDoorsWatch {
  state: MainDoorsState = "idle";
  private away = 0;
  private shutFor = 0;

  update(dt: number, o: { live: boolean; seen: boolean; dist: number; atDoors: boolean }): MainDoorsEvent {
    if (this.state === "shut") {
      this.shutFor -= dt;
      if (this.shutFor <= 0) this.state = "idle";
      return null;
    }
    if (this.state === "idle") {
      if (o.live && o.seen && o.dist >= MAIN_WATCH.FAR) {
        this.state = "held";
        this.away = 0;
        return "held";
      }
      return null;
    }
    this.away = o.seen ? 0 : this.away + dt;
    if (!o.live || this.away > MAIN_WATCH.GRACE) {
      this.state = "shut";
      this.shutFor = MAIN_WATCH.SHUT;
      return "lost";
    }
    return o.atDoors ? "reached" : null;
  }

  /** How bright the doors' street light is meant to be (0 to 1): faint while idle, growing as a held player nears, dark while shut. */
  glow(dist: number): number {
    if (this.state === "shut") return 0;
    if (this.state === "idle") return 0.07;
    return 0.6 + 0.4 * Math.max(0, Math.min(1, 1 - (dist - MAIN_ZONE_R) / MAIN_WATCH.FAR));
  }

  reset() {
    this.state = "idle";
    this.away = 0;
    this.shutFor = 0;
  }
}

/** Distance to the nearest main door (plan meters). */
export const mainDoorsDist = (x: number, y: number) => Math.min(...MAIN_DOORS.map((d) => Math.hypot(d.x - x, d.y - y)));

/** Whether the player is at the main doors. */
export const atMainDoors = (x: number, y: number) => MAIN_DOORS.some((d) => Math.hypot(d.x - x, d.y - y) <= MAIN_ZONE_R);

/**
 * How much of an exit the player can still make out, 0 to 1, by sanity: full above 0.6, gone below 0.1. An exit with
 * less than `EXIT_MIN` of it left cannot be used: the composure to find it is gone.
 */
export const exitVisibility = (sanity: number) => Math.max(0, Math.min(1, (sanity - 0.1) / 0.5));
export const EXIT_MIN = 0.15;
