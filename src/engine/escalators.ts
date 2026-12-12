// The escalators' running state, and what it does to the player (src/engine/escalators-def.ts has the layout). The mall
// switches them on and off by itself, like the doors: stopped they are just stairs, running they hum, clack and carry
// whoever stands on them. A switch only happens while the escalator is not being watched and the player is not on it
// or about to step on, so the player hears one start or stop somewhere behind them and finds it changed (audio first).
// The lower the sanity, the more of them run. No DOM and no three.js here, so the escalator test
// (scripts/test-escalators.mts) runs exactly the code the game runs.

import { ESC, ESC_U, ESCALATORS, type Escalator, escalatorAt, escPlan, lineAt } from "./escalators-def.ts";

export const ESC_MODES = ["auto", "on", "off"] as const;
export type EscMode = (typeof ESC_MODES)[number];

/** Seconds between the mall's attempts at a switch (one escalator each time). */
const FLIP_EVERY: [number, number] = [40, 120];
/** When the one it picked is watched, or the player is at it, it tries again this soon (another one, maybe). */
const RETRY = 3;
/** Never switched with the player closer than this to either end, or on it. */
export const ESC_KEEP_CLEAR = 3;
/** Being watched: in view, and closer than this. */
export const ESC_SEEN_DISTANCE = 40;

/** How many of the four the mall wants running at this sanity (0 to 1): about one at full sanity, three below half. */
export function runningWanted(sanity: number): number {
  const share = sanity >= 0.5 ? 0.25 + (1 - sanity) * 0.5 : 0.75;
  return Math.round(share * ESCALATORS.length);
}

export interface EscState {
  e: Escalator;
  /** Whether it is switched on (its speed eases toward ESC.speed, or toward 0 when off). */
  on: boolean;
  /** Path speed now, m/s (always >= 0; the direction is e.run). */
  speed: number;
  /** How far its steps have moved along the path (m, signed by e.run): the steps and handrails are drawn from it. */
  phase: number;
}

/** A switch the mall made: for the start and stop sound. */
export interface EscFlip {
  e: Escalator;
  on: boolean;
}

export interface EscContext {
  sanity: number;
  /** Whether the player is looking at it now. */
  watched(e: Escalator): boolean;
  /** Whether the player is on it or near either end. */
  near(e: Escalator): boolean;
}

/** World points along an escalator (three.js: x, height, z): its two ends and its middle, for "is it in view". */
export function escPoints(e: Escalator): [number, number, number][] {
  return [0.1, 0.5, 0.9].map((t) => {
    const u = t * ESC.length;
    const [x, y] = escPlan(e, u, 0);
    return [x, e.lower * ESC.rise + lineAt(u) + 0.6, -y];
  });
}

/** Whether a player at plan (x, y), on 0-based floor `floor`, is on an escalator or within ESC_KEEP_CLEAR of one of its ends. */
export function nearEscalator(e: Escalator, x: number, y: number, floor: number): boolean {
  const foot = escPlan(e, 0, 0);
  const top = escPlan(e, ESC.length, 0);
  if (floor === e.lower && Math.hypot(x - foot[0], y - foot[1]) < ESC_KEEP_CLEAR + ESC.plate) return true;
  if (floor === e.lower + 1 && Math.hypot(x - top[0], y - top[1]) < ESC_KEEP_CLEAR + ESC.plate) return true;
  // on it: within its footprint, on either of the floors it joins
  const lo = Math.min(foot[0], top[0]);
  const hi = Math.max(foot[0], top[0]);
  return (floor === e.lower || floor === e.lower + 1) && x >= lo && x <= hi && Math.abs(y - e.y) < ESC.unitW / 2;
}

export class Escalators {
  readonly states: EscState[];
  /** "auto": the mall decides. "on" and "off" (debug, ?escalators=): all running or all stopped. */
  mode: EscMode = "auto";
  private timer: number;
  private readonly rnd: () => number;

  constructor(rnd: () => number = Math.random) {
    this.rnd = rnd;
    this.states = ESCALATORS.map((e) => ({ e, on: false, speed: 0, phase: 0 })); // the mall is closed: all stopped at first
    this.timer = this.next();
  }

  private next() {
    return FLIP_EVERY[0] + this.rnd() * (FLIP_EVERY[1] - FLIP_EVERY[0]);
  }

  state(e: Escalator): EscState {
    return this.states.find((s) => s.e === e)!;
  }

  /** Switches one on or off now (scripted events, tests). */
  set(e: Escalator, on: boolean) {
    this.state(e).on = on;
  }

  /** Advances the speeds and the steps, and lets the mall switch one. Returns the switches made this frame. */
  update(dt: number, ctx: EscContext): EscFlip[] {
    const flips: EscFlip[] = [];
    if (this.mode !== "auto") {
      const on = this.mode === "on";
      for (const s of this.states)
        if (s.on !== on) {
          s.on = on;
          flips.push({ e: s.e, on });
        }
    } else {
      this.timer -= dt;
      if (this.timer <= 0) {
        const running = this.states.filter((s) => s.on).length;
        const wanted = runningWanted(ctx.sanity);
        // fewer running than it wants: start one; more: stop one; just right: it still shuffles, one way or the other
        const start = running < wanted || (running === wanted && running < this.states.length && (running === 0 || this.rnd() < 0.5));
        const free = this.states.filter((s) => s.on !== start && !ctx.watched(s.e) && !ctx.near(s.e));
        if (free.length === 0) this.timer = RETRY;
        else {
          const s = free[Math.floor(this.rnd() * free.length)];
          s.on = start;
          flips.push({ e: s.e, on: start });
          this.timer = this.next();
        }
      }
    }
    const accel = (ESC.speed / ESC.ease) * dt;
    for (const s of this.states) {
      const target = s.on ? ESC.speed : 0;
      s.speed = s.speed < target ? Math.min(target, s.speed + accel) : Math.max(target, s.speed - accel);
      s.phase += s.speed * s.e.run * dt;
    }
    return flips;
  }

  /**
   * How far a player standing at plan (x, y), feet at height `feet`, is carried this frame: [dx, dy] in plan meters,
   * or null when they are not on moving steps. Only the steps carry; the floor plates at the ends do not, so a rider
   * is set down just past the comb.
   */
  carry(x: number, y: number, feet: number, dt: number): [number, number] | null {
    const at = escalatorAt(x, y, feet);
    if (!at || at.u < ESC_U[0] || at.u > ESC_U[5]) return null;
    const s = this.state(at.e);
    if (s.speed === 0) return null;
    const slope = (lineAt(at.u + 0.05) - lineAt(at.u - 0.05)) / 0.1;
    const du = (s.speed * s.e.run * dt) / Math.sqrt(1 + slope * slope); // the path's horizontal share
    return [s.e.dir * du, 0];
  }
}
