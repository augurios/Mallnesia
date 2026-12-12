// The shadow: the one threat that can catch the player (CLAUDE.md, "Threats" and "Failure"). This is its brain only:
// no DOM, no Three.js, so scripts/test-shadow.mts runs the exact code the game runs. How it looks is shadow-view.ts.
//
// It is the mall's own manifestation, not a creature that lives somewhere: it appears out of sight, wanders near the
// player, and vanishes again. It stays on one floor; when the player changes floor the mall simply moves it.
//
//   absent -> stalking -> investigating -> hunting -> searching -> (vanishes) -> absent
//
// How it finds the player (the player's whole defence is being quiet, hidden and out of sight with the flashlight off):
//   - sight: a clear line, inside its view, within SIGHT_DARK meters, or SIGHT_LIGHT with the flashlight on;
//   - noise: heard through walls within NOISE_WALK / NOISE_RUN meters, by how fast the player moves;
//   - hidden players are seen and heard only from a step away (`HIDDEN_RANGE`): the hiding spots card sets `hidden`.
//     That makes it suspicious (it sniffs around the spot) but never starts or keeps a hunt going, since a hidden
//     player cannot be caught: otherwise it would stand by the spot forever and the player could never come out.
// Outside a hunt it has only so long left (`linger`) before the mall takes it back, however often it turns to look.
// Noticing builds `awareness` (0 to 1) rather than flipping at once, so there is a moment to react.
// Every number below is a first guess to tune by playing.
//
// Until its legend is awake (legends.ts) it comes only as a hint (`omen`): far off, standing still and facing the
// player, sensing and catching nothing; the moment the player walks toward it or points the flashlight at it, it is
// gone. The director brings a hint whenever `awake` is false; scripted spawns (`forced`) always bring the real one.

import type { NavGrid, Pt } from "./nav";
import { OMEN, Omen } from "./legends.ts";

export const SHADOW = {
  // speeds, meters per second (the player walks at 3.2 and runs at 7)
  STALK_SPEED: 1.3,
  INVESTIGATE_SPEED: 2.3,
  HUNT_SPEED: 5.2,
  SEARCH_SPEED: 2.2,
  TURN_RATE: 5, // radians per second
  // senses
  SIGHT_DARK: 5,
  SIGHT_LIGHT: 35,
  VIEW_ANGLE: (200 * Math.PI) / 180, // full width of the cone it sees in while not hunting
  NOISE_WALK: 7,
  NOISE_RUN: 14,
  RUN_SPEED_ABOVE: 5, // the player counts as running above this speed
  WALK_SPEED_ABOVE: 0.5, // and as standing still below this one
  HIDDEN_RANGE: 1.5,
  HIDDEN_AWARE_MAX: 0.9, // a hidden player can make it suspicious, never sure
  NOTICE_CLOSE: 2.5, // seen this close it knows at once
  AWARE_DECAY: 0.2, // per second with nothing to notice
  SUSPICIOUS_AT: 0.35, // awareness that turns a wander into going to look
  // hunting
  CATCH_DISTANCE: 1.1,
  LOSE_AFTER: 6, // seconds without a sight or a sound before a hunt turns into a search
  SEARCH_TIME: 14,
  REPATH_EVERY: 0.35,
  // its comings and goings
  FIRST_SPAWN: 45, // seconds after the game starts
  SPAWN_GAP: [80, 140] as [number, number],
  AFTER_LOST_GAP: [60, 100] as [number, number],
  AFTER_CAUGHT_GAP: [60, 90] as [number, number],
  AFTER_FLOOR_CHANGE_GAP: [20, 35] as [number, number],
  SPAWN_DISTANCE: [22, 40] as [number, number],
  FORCED_SPAWN_DISTANCE: [12, 18] as [number, number],
  STALK_LIFETIME: 50, // seconds it wanders (outside a hunt) before the mall takes it back
  LINGER_ON_STIMULUS: 8, // a fresh sign of a player in the open gives it at least this long to go and look
  FADE_TIME: 1.6, // seconds to appear or to dissolve
} as const;

export type ShadowState = "absent" | "stalking" | "investigating" | "hunting" | "searching";
export type ShadowEvent = "appeared" | "noticed" | "lost" | "vanished" | "caught";

/** What the shadow can sense about the player. Plan coordinates (x east, y north). */
export interface PlayerSense {
  x: number;
  y: number;
  floor: number;
  /** Horizontal speed in meters per second. */
  speed: number;
  flashlightOn: boolean;
  hidden: boolean;
  /** For a hint only: whether the player sees it now, and whether it is in the flashlight's beam. */
  seesIt?: boolean;
  lightsIt?: boolean;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Shadow {
  state: ShadowState = "absent";
  x = 0;
  y = 0;
  floor = 0;
  /** Heading in plan radians (atan2 of dy, dx). */
  facing = 0;
  awareness = 0;
  /** 0 (not there) to 1 (fully there): how much of it shows, for fading in and out. */
  fade = 0;
  /** Set false (debug ?shadow=off) and it never appears on its own. */
  director = true;
  /** Whether its legend is awake (legends.ts): while false the director brings only hints. */
  awake = true;
  /** For a hint's spot: true where the player does not see it now (the runtime's camera check). */
  omenSpotOk: (x: number, y: number) => boolean = () => true;
  /** Set while it is a hint: its leave rule. */
  omen: Omen | null = null;

  private nav: NavGrid;
  private rand: () => number;
  private path: Pt[] = [];
  private spawnTimer: number = SHADOW.FIRST_SPAWN;
  private repath = 0;
  private lastKnown: Pt = [0, 0];
  private sinceStimulus = 0;
  private stateTime = 0;
  private pause = 0;
  private leaving = false;
  private noPath = 0;
  /** Seconds left outside a hunt before it leaves; frozen while it hunts. */
  private linger: number = SHADOW.STALK_LIFETIME;

  constructor(nav: NavGrid, rand: () => number = Math.random) {
    this.nav = nav;
    this.rand = rand;
  }

  private between = ([a, b]: readonly [number, number]) => a + this.rand() * (b - a);

  /** True while it hunts: manual saves are refused then (CLAUDE.md, "Save, load, and checkpoints"). */
  get hunting() {
    return this.state === "hunting";
  }

  distanceTo(p: { x: number; y: number }) {
    return Math.hypot(p.x - this.x, p.y - this.y);
  }

  /** True when the player, facing (fx, fy) in plan coordinates, has it in view: a clear line, near enough, in front. */
  visibleTo(p: PlayerSense, fx: number, fy: number, maxDistance = 35, halfAngle = 0.95): boolean {
    if (this.state === "absent" || this.fade < 0.3 || p.floor !== this.floor) return false;
    const d = this.distanceTo(p);
    if (d > maxDistance || !this.nav.sees(this.floor, p.x, p.y, this.x, this.y)) return false;
    if (d < 0.01) return true;
    const dot = ((this.x - p.x) * fx + (this.y - p.y) * fy) / d;
    return dot > Math.cos(halfAngle);
  }

  /**
   * Brings it in near the player, out of sight: the debug key, and what the director does when its timer runs out.
   * While its legend sleeps (`awake` false) an unforced spawn is a hint instead (`spawnOmen`).
   */
  spawn(p: PlayerSense, forced = false): boolean {
    if (!forced && !this.awake) return this.spawnOmen(p);
    const [min, max] = forced ? SHADOW.FORCED_SPAWN_DISTANCE : SHADOW.SPAWN_DISTANCE;
    const spot = this.nav.randomSpot(p.floor, p.x, p.y, min, max, this.rand, (x, y) => !this.nav.sees(p.floor, x, y, p.x, p.y));
    if (!spot) return false;
    this.appearAt(p.floor, spot[0], spot[1]);
    return true;
  }

  /** A hint: far off, in sight of the player (turning shows it) but where they do not look now; it stands and stares. */
  spawnOmen(p: PlayerSense): boolean {
    const [min, max] = OMEN.SHADOW_DIST;
    const spot = this.nav.randomSpot(p.floor, p.x, p.y, min, max, this.rand, (x, y) => this.nav.sees(p.floor, x, y, p.x, p.y) && this.omenSpotOk(x, y));
    if (!spot) return false;
    this.appearAt(p.floor, spot[0], spot[1], Math.atan2(p.y - spot[1], p.x - spot[0]));
    this.omen = new Omen();
    return true;
  }

  /** Puts it at an exact spot (a scripted scene, or a test), stalking. It fades in unless `instant`. */
  appearAt(floor: number, x: number, y: number, facing = this.rand() * Math.PI * 2 - Math.PI, instant = false): void {
    this.x = x;
    this.y = y;
    this.floor = floor;
    this.facing = facing;
    this.awareness = 0;
    this.fade = instant ? 1 : 0;
    this.leaving = false;
    this.omen = null;
    this.linger = SHADOW.STALK_LIFETIME;
    this.enter("stalking");
  }

  /** Makes it come (or come back) `seconds` from now, if the director is on. */
  scheduleSpawn(seconds: number): void {
    this.spawnTimer = seconds;
  }

  /** Takes it away at once, no dissolve (after a load or a restart); the director brings it back after `cooldown` seconds. */
  reset(cooldown: number): void {
    this.state = "absent";
    this.leaving = false;
    this.omen = null;
    this.fade = 0;
    this.awareness = 0;
    this.path = [];
    this.spawnTimer = cooldown;
  }

  /** Starts it dissolving. `cooldown` seconds must pass before the director brings it back. */
  vanish(cooldown: number): void {
    if (this.state === "absent") return;
    this.leaving = true;
    this.spawnTimer = cooldown;
    this.path = [];
  }

  private enter(state: ShadowState) {
    this.state = state;
    this.stateTime = 0;
    this.pause = 0;
    this.repath = 0;
    this.path = [];
    this.noPath = 0;
  }

  update(dt: number, p: PlayerSense): ShadowEvent[] {
    const events: ShadowEvent[] = [];
    if (dt <= 0) return events;

    if (this.state === "absent") {
      if (this.director) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          if (this.spawn(p)) events.push("appeared");
          else this.spawnTimer = 5; // no good spot right now: try again soon
        }
      }
      return events;
    }

    // Fading in and out (a hint is simply not there anymore: it goes faster).
    const fadeTime = this.leaving && this.omen ? OMEN.FADE_OUT : SHADOW.FADE_TIME;
    this.fade = Math.min(1, Math.max(0, this.fade + ((this.leaving ? -1 : 1) * dt) / fadeTime));
    if (this.leaving) {
      if (this.fade <= 0) {
        this.state = "absent";
        this.leaving = false;
        this.omen = null;
        this.awareness = 0;
        events.push("vanished");
      }
      return events; // while it dissolves it senses and catches nothing
    }

    // A hint stands and stares; it senses nothing and goes when approached, lit, left behind or never found.
    if (this.omen) {
      this.facing = Math.atan2(p.y - this.y, p.x - this.x);
      const seen = p.floor === this.floor && (p.seesIt ?? false) && this.fade > 0.3;
      if (p.floor !== this.floor || this.omen.update(dt, this.distanceTo(p), seen, p.floor === this.floor && (p.lightsIt ?? false))) this.vanish(this.between(SHADOW.SPAWN_GAP));
      return events;
    }

    // The player went to another floor: the mall takes it away and puts it somewhere else later.
    if (p.floor !== this.floor) {
      if (this.state === "hunting") events.push("lost");
      this.vanish(this.between(SHADOW.AFTER_FLOOR_CHANGE_GAP));
      return events;
    }

    this.stateTime += dt;
    const d = this.distanceTo(p);
    const hunting = this.state === "hunting";

    // --- senses ---
    const los = this.nav.sees(this.floor, this.x, this.y, p.x, p.y);
    let sightRange: number = p.flashlightOn ? SHADOW.SIGHT_LIGHT : SHADOW.SIGHT_DARK;
    if (p.hidden) sightRange = SHADOW.HIDDEN_RANGE;
    const toPlayer = Math.atan2(p.y - this.y, p.x - this.x);
    const inView = hunting || d < SHADOW.NOTICE_CLOSE || Math.abs(wrap(toPlayer - this.facing)) < SHADOW.VIEW_ANGLE / 2;
    const seen = los && inView && d < sightRange;
    let noiseRange: number = p.speed > SHADOW.RUN_SPEED_ABOVE ? SHADOW.NOISE_RUN : p.speed > SHADOW.WALK_SPEED_ABOVE ? SHADOW.NOISE_WALK : 0;
    if (p.hidden) noiseRange = d < SHADOW.HIDDEN_RANGE ? noiseRange : 0;
    const heard = d < noiseRange;

    if (seen || heard) {
      let gain = 0;
      if (seen) gain += 0.6 + 1.8 * (1 - d / sightRange);
      if (heard) gain += 0.5 + 1.0 * (1 - d / noiseRange);
      this.lastKnown = [p.x, p.y];
      if (p.hidden) {
        // Sensed in a hiding spot: suspicious, never sure, and it does not keep a hunt alive.
        this.awareness = Math.min(SHADOW.HIDDEN_AWARE_MAX, this.awareness + gain * dt);
        this.sinceStimulus += dt;
      } else {
        this.awareness = Math.min(1, this.awareness + gain * dt);
        if (seen && d < SHADOW.NOTICE_CLOSE) this.awareness = 1;
        this.sinceStimulus = 0;
        if (!hunting) this.linger = Math.max(this.linger, SHADOW.LINGER_ON_STIMULUS);
      }
    } else {
      this.awareness = Math.max(0, this.awareness - SHADOW.AWARE_DECAY * dt);
      this.sinceStimulus += dt;
    }

    // --- what it does about it ---
    if (!hunting) {
      this.linger -= dt;
      if (this.linger <= 0) {
        this.vanish(this.between(SHADOW.AFTER_LOST_GAP));
        return events;
      }
    }
    if (this.awareness >= 1 && !hunting) {
      this.enter("hunting");
      this.awareness = 1;
      events.push("noticed");
    } else if (this.awareness >= SHADOW.SUSPICIOUS_AT && (this.state === "stalking" || this.state === "searching")) {
      this.enter("investigating");
    }

    switch (this.state) {
      case "stalking": {
        if (!this.path.length) this.wanderNear(p, 12, 32, dt);
        this.follow(dt, SHADOW.STALK_SPEED);
        break;
      }
      case "investigating": {
        if (this.awareness < SHADOW.SUSPICIOUS_AT * 0.5) {
          this.enter("stalking");
          break;
        }
        this.repath -= dt;
        if (this.repath <= 0 || !this.path.length) {
          this.repath = 0.8;
          this.goTo(this.lastKnown);
        }
        if (this.follow(dt, SHADOW.INVESTIGATE_SPEED) && this.distanceTo({ x: this.lastKnown[0], y: this.lastKnown[1] }) < 1.5) {
          // Got there and found nothing: look around a moment, then back to wandering.
          this.pause += dt;
          if (this.pause > 3) this.enter("stalking");
        }
        break;
      }
      case "hunting": {
        this.repath -= dt;
        if (this.repath <= 0) {
          this.repath = SHADOW.REPATH_EVERY;
          this.goTo(this.lastKnown);
        }
        this.follow(dt, SHADOW.HUNT_SPEED);
        if (d < SHADOW.CATCH_DISTANCE && !p.hidden && los) {
          events.push("caught");
          this.vanish(this.between(SHADOW.AFTER_CAUGHT_GAP));
        } else if (this.sinceStimulus > SHADOW.LOSE_AFTER) {
          events.push("lost");
          this.awareness = SHADOW.SUSPICIOUS_AT;
          this.linger = SHADOW.SEARCH_TIME;
          this.enter("searching");
        }
        break;
      }
      case "searching": {
        if (!this.path.length) {
          // Check where the player was last, then poke around within a few meters of it.
          this.pause += dt;
          if (this.pause > 2.5 || this.stateTime < 0.1) {
            this.pause = 0;
            const spot = this.stateTime < 0.1 ? this.lastKnown : this.nav.randomSpot(this.floor, this.lastKnown[0], this.lastKnown[1], 2, 9, this.rand);
            if (spot) this.goTo(spot);
          }
        }
        this.follow(dt, SHADOW.SEARCH_SPEED);
        break;
      }
    }
    return events;
  }

  private goTo(target: Pt) {
    const path = this.nav.findPath(this.floor, this.x, this.y, target[0], target[1]);
    if (path) {
      this.path = path;
      this.noPath = 0;
    } else {
      this.path = [];
      this.noPath++;
    }
  }

  private wanderNear(p: PlayerSense, min: number, max: number, dt: number) {
    this.pause += dt;
    if (this.pause < 1.5) return; // a beat between wanderings
    const spot = this.nav.randomSpot(this.floor, p.x, p.y, min, max, this.rand);
    if (spot) this.goTo(spot);
    this.pause = 0;
  }

  /** Walks the current path at `speed`. Returns true once the path is used up. */
  private follow(dt: number, speed: number): boolean {
    let step = speed * dt;
    while (this.path.length && step > 0) {
      const [tx, ty] = this.path[0];
      const dx = tx - this.x;
      const dy = ty - this.y;
      const dist = Math.hypot(dx, dy);
      const aim = Math.atan2(dy, dx);
      if (dist > 1e-6) this.facing = wrap(this.facing + Math.max(-SHADOW.TURN_RATE * dt, Math.min(SHADOW.TURN_RATE * dt, wrap(aim - this.facing))));
      if (dist <= step) {
        this.x = tx;
        this.y = ty;
        this.path.shift();
        step -= dist;
      } else {
        this.x += (dx / dist) * step;
        this.y += (dy / dist) * step;
        step = 0;
      }
    }
    return this.path.length === 0;
  }
}
