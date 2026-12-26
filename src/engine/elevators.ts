// The elevators (cards "Rideable elevators", "Elevator car interior", "Wrong-floor elevator → the office level"; design
// decided by Augusto, 2026-12-14). No DOM and no Three.js: scripts/test-elevators.mts runs exactly this code.
//
// Four cars in the mall, one per shaft (elevators-geom.ts: SHAFTS), each at one floor at a time. At a landing, E at the
// call panel calls the car: if it is there its doors open, else it comes (2.5 s a floor; the indicators count) and
// opens with a chime. Inside, the player looks at a button and presses E: 1, 2 and 3 are the floors, 4 and S the
// sealed levels (they ride, but always somewhere wrong; Augusto, 2026-12-16), open and close, the alarm. The doors close and the car rides; while they are shut
// the ride is faked: the car (and the player in it) is simply moved to where it is going, halfway through, and the
// doors open there. The car looks the same everywhere and is closed all round, so nothing gives it away.
//
// The mall picks where the doors open (`pickDestination`): 40% of rides to 1, 2 or 3 at full sanity, rising to 70% at
// empty, go wrong (Augusto, 2026-12-16: lowered from 90%-97%, now that 4 and S always go wrong): a third of those open onto the office level, a third onto the parking garage
// (each has a car docked in a wall: `dock`), a third onto another mall floor. In the office level the docked car is dead:
// its buttons and panel do nothing, that level has its own way out. In a garage (Augusto, 2026-12-14) the car the player
// arrived in still works while they stay inside it: they may try for another floor, and the mall picks again (the floor,
// another mall floor, the office level, or a deeper garage). Once they step out of it, it is dead like the office one.
//
// The cars are dark at night (Augusto, 2026-12-14): no indicators, no call lamps, no light, and a dark one's call panel
// does nothing ("No responde"; now and then it wakes a few seconds later, as if it had heard). Every so often the mall
// wakes one: it flickers on, stays lit a while, and goes dark again once it is idle. A woken car sometimes comes and
// opens its doors by itself (the mall-run cars, below, wake the car they send).
//
// While the player is not looking, the mall also runs empty cars: one arrives at a landing on the player's floor, out
// of view, with a chime, opens, and closes again after a while. Below 35% sanity the indicators lie now and then
// during a ride (impossible floors flash up before the real one).
import { CAR, EL, CALL, SHAFTS, toLocal, toPlan, type CarButton, type LandingPlace } from "./elevators-geom.ts";

export const ELEVATOR = {
  /** Seconds for the doors to open or close, and how long they stay open (a call, a ride's arrival; a mall-run car). */
  DOOR_TIME: 1.3,
  HOLD: 7,
  RUN_HOLD: 10,
  /** The ride: seconds to start moving, per floor travelled, and to stop. */
  START: 1.5,
  PER_FLOOR: 2.5,
  STOP: 1.2,
  /** The wrong-floor chance for 1, 2 and 3 at full sanity and at empty (linear between), and how the wrong rides split.
   *  4 and S (levels the mall does not have) always go wrong (Augusto, 2026-12-16). */
  WRONG: [0.4, 0.7] as [number, number],
  SPLIT: { offices: 1, garage: 1, floor: 1 },
  /** How many floors' worth a ride to the office level or the garage lasts. */
  AWAY_FLOORS: { offices: 4, garage: 3 },
  /** Reach of the call panel (m) and its facing cone. (The car's buttons are pressed on the panel menu: E anywhere in the car.) */
  CALL_REACH: 1.4,
  CALL_CONE: Math.cos((65 * Math.PI) / 180),
  /** The doors block until they are this far open. */
  BLOCKS_BELOW: 0.8,
  /** Mall-run cars: seconds to the first and between the next (divided by the sanity tempo), and how far the landing is (m). */
  RUN_FIRST: [25, 50] as [number, number],
  RUN_EVERY: [40, 90] as [number, number],
  RUN_DIST: [8, 30] as [number, number],
  /** The lying indicator: below this sanity, each step of a ride's count may flash a lie first, with this chance. */
  LIE_BELOW: 0.35,
  LIE_CHANCE: 0.4,
  LIES: ["4", "5", "S", "13", "P", "P-12", "0", "-"],
  /** Power: seconds to the first wake and between wakes (divided by the sanity tempo), how long a woken car stays lit once
   *  idle, the flicker as it comes on, and a dark car's call: the chance it wakes anyway, and after how long. */
  WAKE_FIRST: [8, 20] as [number, number],
  WAKE_EVERY: [20, 45] as [number, number],
  ON_FOR: [45, 110] as [number, number],
  FLICK: 0.8,
  CALL_WAKE: 0.35,
  CALL_WAKE_AFTER: [1.5, 5] as [number, number],
};

export type Where = "mall" | "offices" | "garage";
export type Dest = { kind: "floor"; floor: number } | { kind: "offices" } | { kind: "garage" };
/** Debug (?elev=): forces the mall's pick. */
export type Force = "right" | "wrong" | "offices" | "garage" | "floor" | null;

export interface Car {
  id: string;
  /** Where the car's landing is (for a mall car, its shaft's landing on every floor). */
  place: LandingPlace;
  where: Where;
  /** The mall floor (0-based) the car stands at; a dock's is 0. */
  floor: number;
  /** The doors: 0 shut, 1 open; where they are going; seconds left before they close by themselves. */
  door: number;
  doorTarget: 0 | 1;
  hold: number;
  /** Going empty to a floor (a call, a mall-run car). */
  travel: { from: number; to: number; t: number; dur: number; run: boolean } | null;
  /** Buttons and panel do nothing (a docked car once the player has stepped out of it, or the office level's). */
  dead: boolean;
  /** What its indicators show (the floor, or a count while moving; ▲ or ▼ in front while moving). */
  display: string;
  /** The car's lit button (the floor it is going to), and per floor whether the landing's call lamp is lit. */
  lit: CarButton | null;
  calls: boolean[];
  /** Lit (the indicators, the call lamps, the car's light; it answers calls) or dark; seconds left lit once idle; seconds
   *  of flicker left as it comes on; seconds until a dark car wakes (after a call), or -1. */
  power: boolean;
  powerLeft: number;
  flick: number;
  wakeIn: number;
}

export interface Ride {
  car: Car;
  from: number;
  pressed: number;
  dest: Dest;
  /** Ridden from a garage's dock (the player stayed in the car they arrived in): `from` is -1, below floor 1. */
  fromDock: boolean;
  /** Seconds since the doors shut, the whole ride's length (doors shut to stopped), when the car is moved. */
  t: number;
  dur: number;
  swapAt: number;
  swapped: boolean;
  /** The count shown on the way (one entry per step), and a lie to flash at the start of each step (or null). */
  steps: string[];
  lies: (string | null)[];
  arrow: string;
}

export type ElevatorEvent =
  | { kind: "chime" | "doors" | "start" | "stop" | "click" | "dead" | "alarm"; car: Car }
  /** Halfway through a ride: the runtime moves the player (and, for the office level or the garage, puts them in the dock). */
  | { kind: "swap"; ride: Ride; car: Car; floors: number };

/** The player, for the elevators: where they are (plan meters), their floor, and which area. */
export interface Body {
  where: Where;
  floor: number;
  x: number;
  y: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const label = (f: number) => String(f + 1);
const between = ([a, b]: [number, number], r: () => number) => a + (b - a) * r();

/** The mall's pick for a ride: the floor pressed, or a wrong one (see the top of this file). */
export function pickDestination(pressed: number, from: number, sanity: number, rand: () => number, avail: { offices: boolean; garage: boolean }, force: Force = null, sealed = false): Dest {
  const right: Dest = { kind: "floor", floor: pressed };
  if (sealed && (force === "right" || force === null)) force = "wrong"; // 4 and S: never where they say
  if (force === "right") return right;
  const wrongFloor = (): Dest => {
    const others = [0, 1, 2].filter((f) => f !== pressed && f !== from);
    const pool = others.length ? others : [0, 1, 2].filter((f) => f !== pressed);
    return { kind: "floor", floor: pool[Math.floor(rand() * pool.length) % pool.length] };
  };
  if (force === "offices") return avail.offices ? { kind: "offices" } : wrongFloor();
  if (force === "garage") return avail.garage ? { kind: "garage" } : wrongFloor();
  if (force === "floor") return wrongFloor();
  const [lo, hi] = ELEVATOR.WRONG;
  if (force !== "wrong" && rand() >= lo + (hi - lo) * (1 - clamp01(sanity))) return right;
  const { offices, garage, floor } = ELEVATOR.SPLIT;
  const options: [Dest | null, number][] = [
    [avail.offices ? { kind: "offices" } : null, offices],
    [avail.garage ? { kind: "garage" } : null, garage],
    [null, floor],
  ];
  const total = options.reduce((t, [d, w], k) => t + (d || k === 2 ? w : 0), 0);
  let roll = rand() * total;
  for (const [d, w] of options.slice(0, 2)) {
    if (!d) continue;
    if (roll < w) return d;
    roll -= w;
  }
  return wrongFloor();
}

/** Rectangles in plan meters (for resolveGarage). */
export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** A rectangle in a landing's frame to plan meters (the landings are all turned by quarter turns). */
function planRect(p: LandingPlace, lx0: number, lx1: number, lz0: number, lz1: number): Rect {
  const a = toPlan(p, lx0, lz0);
  const b = toPlan(p, lx1, lz1);
  return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) };
}

export class Elevators {
  /** The mall's four cars, in SHAFTS' order. */
  readonly cars: Car[];
  /** The car docked in the office level or the garage (placed by `dock`), or null. */
  dockCar: Car | null = null;
  /** The mall car the player last rode out of the mall (a ride from a garage's dock comes back into it). */
  dockHome: Car | null = null;
  ride: Ride | null = null;
  /** Mall-run cars on or off (debug ?elevrun=off), and their clock speed (more at low sanity, like the doors). */
  runs = true;
  tempo = 1;
  force: Force = null;
  /** Which levels a wrong ride may open onto (the runtime sets them once they are built). */
  avail = { offices: false, garage: false };
  private runTimer: number;
  private rand: () => number;

  constructor(rand: () => number = Math.random) {
    this.rand = rand;
    this.cars = SHAFTS.map((s, k) => ({
      id: s.id,
      place: s,
      where: "mall" as Where,
      floor: k % 3, // spread over the floors at the start (the first is at floor 1)
      door: 0,
      doorTarget: 0 as 0 | 1,
      hold: 0,
      travel: null,
      dead: false,
      display: label(k % 3),
      lit: null,
      calls: [false, false, false],
      power: false,
      powerLeft: 0,
      flick: 0,
      wakeIn: -1,
    }));
    this.runTimer = between(ELEVATOR.RUN_FIRST, rand);
    this.wakeTimer = between(ELEVATOR.WAKE_FIRST, rand);
  }

  /** Debug and tests (?elevpower=on): every car always lit. */
  alwaysOn = false;
  private wakeTimer: number;

  /** What a car's indicators show now: nothing while dark, flickering as it comes on. */
  shown(c: Car): string {
    if (!this.lit(c)) return "";
    return c.flick > 0 && Math.floor(c.flick * 14) % 2 === 0 ? "" : c.display;
  }

  /** Whether a car is lit (a dock always is: the level's own light). */
  lit(c: Car): boolean {
    return c.power || c.dead || c.where !== "mall" || this.alwaysOn;
  }

  /** The mall wakes a car: it flickers on and stays lit a while. */
  wake(c: Car) {
    c.wakeIn = -1;
    c.powerLeft = Math.max(c.powerLeft, between(ELEVATOR.ON_FOR, this.rand));
    if (c.power) return;
    c.power = true;
    c.flick = ELEVATOR.FLICK;
  }

  /** Puts the dead dock car in a level (its landing's place there), doors shut, showing `display`. */
  dock(where: Exclude<Where, "mall">, place: LandingPlace, display: string): Car {
    this.dockCar = { id: `dock_${where}`, place, where, floor: 0, door: 0, doorTarget: 0, hold: 0, travel: null, dead: true, display, lit: null, calls: [false, false, false], power: true, powerLeft: 0, flick: 0, wakeIn: -1 };
    return this.dockCar;
  }

  /** Every car in an area (the mall's four, or the dock). */
  carsIn(where: Where): Car[] {
    if (where === "mall") return this.cars;
    return this.dockCar && this.dockCar.where === where ? [this.dockCar] : [];
  }

  /** The car the body stands in (inside its walls, at its floor), or null. */
  carOf(b: Body): Car | null {
    for (const c of this.carsIn(b.where)) {
      if (c.where === "mall" && c.floor !== b.floor) continue;
      const [lx, lz] = toLocal(c.place, b.x, b.y);
      if (lx < EL.leaf - EL.leafT && lx > CAR.x1 - 0.05 && Math.abs(lz) < CAR.hz + 0.05) return c;
    }
    return null;
  }

  /** Whether the body is in the leaves' way (its circle over the line they close on), so the doors must not close. */
  inDoorway(c: Car, b: Body, radius = 0.36): boolean {
    if (b.where !== c.where || (c.where === "mall" && b.floor !== c.floor)) return false;
    const [lx, lz] = toLocal(c.place, b.x, b.y);
    return lx + radius > EL.leaf - EL.leafT && lx - radius < EL.leaf && Math.abs(lz) < EL.door + radius * 0.5;
  }

  /** The call panel the body can use: within reach, in front of it on the hall side, looking toward it (heading: plan radians). */
  callInReach(b: Body, heading: number): Car | null {
    if (b.where !== "mall") {
      const c = this.dockCar && this.dockCar.where === b.where ? this.dockCar : null;
      return c && this.panelSeen(c, b, heading) ? c : null;
    }
    return this.cars.find((c) => this.panelSeen(c, b, heading)) ?? null;
  }

  private panelSeen(c: Car, b: Body, heading: number): boolean {
    const [lx] = toLocal(c.place, b.x, b.y);
    if (lx < EL.hx) return false;
    const [px, py] = toPlan(c.place, CALL.x, CALL.z);
    const d = Math.hypot(px - b.x, py - b.y);
    if (d > ELEVATOR.CALL_REACH) return false;
    return ((px - b.x) * Math.cos(heading) + (py - b.y) * Math.sin(heading)) / Math.max(d, 1e-6) > ELEVATOR.CALL_CONE;
  }

  /** E at a landing's call panel on floor `floor`. */
  call(c: Car, floor: number, events: ElevatorEvent[] = []): ElevatorEvent[] {
    if (c.dead) {
      events.push({ kind: "dead", car: c });
      return events;
    }
    if (!this.lit(c)) {
      // dark: nothing; but now and then it wakes a moment later, as if it had heard
      events.push({ kind: "dead", car: c });
      if (c.wakeIn < 0 && this.rand() < ELEVATOR.CALL_WAKE) c.wakeIn = between(ELEVATOR.CALL_WAKE_AFTER, this.rand);
      return events;
    }
    events.push({ kind: "click", car: c });
    if (this.ride?.car === c) return events; // (riding: the player is inside it, not at a landing)
    c.calls[floor] = true;
    if (c.travel) {
      // already coming: it opens here when it arrives, if this is where it is going; else it comes back after
      if (c.travel.to !== floor) c.travel.run = false;
      return events;
    }
    if (c.floor === floor) {
      this.open(c, ELEVATOR.HOLD, events, false);
      c.calls[floor] = false;
    } else this.send(c, floor, false);
    return events;
  }

  /** E on a button of the car the body stands in. */
  press(b: Body, id: CarButton, sanity: number, events: ElevatorEvent[] = []): ElevatorEvent[] {
    const c = this.carOf(b);
    if (!c) return events;
    if (id === "alarm") {
      events.push({ kind: "alarm", car: c });
      return events;
    }
    if (c.dead) {
      events.push({ kind: "dead", car: c });
      return events;
    }
    events.push({ kind: "click", car: c });
    if (this.ride) {
      if (id === "open" && !this.ride.swapped && this.ride.t === 0) this.cancelRide(c, events); // still shutting: open again
      return events;
    }
    if (id === "open") return this.open(c, ELEVATOR.HOLD, events, false), events;
    if (id === "close") {
      c.hold = 0;
      return events;
    }
    // 4 and S are levels the mall does not have: they always ride somewhere wrong. As a floor they count as the nearest
    // real one (3 or 1): that is the floor a garage ride lands on, the one the office level's exit returns to.
    const sealed = id === "4" || id === "S";
    const floor = id === "4" ? 2 : id === "S" ? 0 : Number(id) - 1;
    const fromDock = c.where !== "mall";
    if (floor === c.floor && !fromDock && !sealed) return this.open(c, ELEVATOR.HOLD, events, false), events;
    c.lit = id;
    c.hold = 0; // the doors close now; the ride starts once they are shut
    this.ride = {
      car: c,
      from: fromDock ? -1 : c.floor,
      pressed: floor,
      dest: { kind: "floor", floor },
      fromDock,
      t: 0,
      dur: 0,
      swapAt: 0,
      swapped: false,
      steps: [],
      lies: [],
      arrow: "",
    };
    this.ride.dest = pickDestination(floor, c.floor, sanity, this.rand, this.avail, this.force, sealed);
    this.plan(this.ride, sanity);
    return events;
  }

  /** The ride's timing and the count on its indicators. */
  private plan(r: Ride, sanity: number) {
    const from = r.from;
    let steps: string[];
    if (r.fromDock && r.dest.kind === "garage") {
      // deeper still
      steps = ["P3", "P4"];
      r.arrow = "▼";
    } else if (r.fromDock) {
      // up out of the parking levels, then as from below floor 1
      steps = ["P1", "S"];
      if (r.dest.kind === "floor") for (let f = 0; f <= r.dest.floor; f++) steps.push(label(f));
      else for (let f = 0; steps.length < 2 + ELEVATOR.AWAY_FLOORS.offices || f <= 3; f++) steps.push(label(f));
      r.arrow = "▲";
    } else if (r.dest.kind === "floor") {
      const to = r.dest.floor;
      const dir = Math.sign(to - from);
      steps = [];
      for (let f = from + dir; dir > 0 ? f <= to : f >= to; f += dir) steps.push(label(f));
      r.arrow = dir > 0 ? "▲" : "▼";
    } else if (r.dest.kind === "offices") {
      // up, past the top floor, into floors the mall does not have
      steps = [];
      for (let f = from + 1; steps.length < ELEVATOR.AWAY_FLOORS.offices || f <= 3; f++) steps.push(label(f));
      r.arrow = "▲";
    } else {
      // down, past the ground floor, into the parking levels
      steps = [];
      for (let f = from - 1; f >= 0; f--) steps.push(label(f));
      steps.push("S", "P1", "P2");
      steps = steps.slice(0, Math.max(ELEVATOR.AWAY_FLOORS.garage, from + 1));
      r.arrow = "▼";
    }
    r.steps = steps;
    r.lies = steps.map(() => (sanity < ELEVATOR.LIE_BELOW && this.rand() < ELEVATOR.LIE_CHANCE ? ELEVATOR.LIES[Math.floor(this.rand() * ELEVATOR.LIES.length)] : null));
    const travel = ELEVATOR.PER_FLOOR * steps.length;
    r.dur = ELEVATOR.START + travel + ELEVATOR.STOP;
    r.swapAt = ELEVATOR.START + travel / 2;
  }

  private cancelRide(c: Car, events: ElevatorEvent[]) {
    this.ride = null;
    c.lit = null;
    this.open(c, ELEVATOR.HOLD, events, false);
  }

  /** Doors open (with the chime when it has just arrived). */
  private open(c: Car, hold: number, events: ElevatorEvent[], chime: boolean) {
    if (chime) events.push({ kind: "chime", car: c });
    if (c.doorTarget !== 1) events.push({ kind: "doors", car: c });
    c.doorTarget = 1;
    c.hold = Math.max(c.hold, hold);
  }

  /** Sends a car (empty) to a floor; `run`: a mall-run car (it opens there for longer, nobody waiting). */
  private send(c: Car, to: number, run: boolean) {
    c.travel = { from: c.floor, to, t: 0, dur: ELEVATOR.PER_FLOOR * Math.abs(to - c.floor) + 1, run };
    c.hold = 0;
  }

  /**
   * After a ride to the office level or the garage, the way back: the player is put inside this mall car at `floor`
   * (the floor they rode from), and its doors open with a chime.
   */
  returnTo(c: Car, floor: number, events: ElevatorEvent[] = []): ElevatorEvent[] {
    this.ride = null;
    c.travel = null;
    c.floor = floor;
    c.door = 0;
    c.lit = null;
    c.display = label(floor);
    c.power = true;
    c.flick = 0;
    c.powerLeft = Math.max(c.powerLeft, between(ELEVATOR.ON_FOR, this.rand));
    this.open(c, ELEVATOR.HOLD, events, true);
    return events;
  }

  /** A fail, a load: no ride, every door shut where it is. */
  reset() {
    this.ride = null;
    for (const c of [...this.cars, ...(this.dockCar ? [this.dockCar] : [])]) {
      if (c.where !== "mall") c.dead = true;
      c.door = 0;
      c.doorTarget = 0;
      c.hold = 0;
      c.lit = null;
      c.calls = [false, false, false];
      if (c.travel) c.floor = c.travel.to;
      c.travel = null;
      if (!c.dead) {
        c.display = label(c.floor);
        c.power = false; // dark again, as at the start
        c.powerLeft = 0;
        c.flick = 0;
        c.wakeIn = -1;
      }
    }
    this.wakeTimer = between(ELEVATOR.WAKE_FIRST, this.rand);
  }

  /** How much the car shakes now (0 to 1): on starting and stopping, a little all the way. */
  get sway(): number {
    const r = this.ride;
    if (!r || r.car.door > 0) return 0;
    if (r.t < ELEVATOR.START) return 0.4 + 0.6 * Math.sin((r.t / ELEVATOR.START) * Math.PI);
    if (r.t > r.dur - ELEVATOR.STOP) return 0.4 + 0.6 * Math.sin(((r.dur - r.t) / ELEVATOR.STOP) * Math.PI);
    return 0.35;
  }

  /** The hum's level (0 to 1): rising as it starts, falling as it stops. */
  get hum(): number {
    const r = this.ride;
    if (!r || r.car.door > 0) return 0;
    return clamp01(Math.min(r.t / ELEVATOR.START, (r.dur - r.t) / ELEVATOR.STOP));
  }

  /**
   * One step. `body`: the player. `canRun(c, floor)`: whether a mall-run car may arrive at that landing now (out of the
   * player's view, within RUN_DIST; the runtime decides). `sanity`, 0 to 1. Returns what happened, for sound and the runtime.
   */
  update(dt: number, body: Body, sanity: number, canRun: (c: Car, floor: number) => boolean = () => false): ElevatorEvent[] {
    const events: ElevatorEvent[] = [];
    const speed = 1 / ELEVATOR.DOOR_TIME;
    const mine = this.carOf(body);
    for (const c of [...this.cars, ...(this.dockCar ? [this.dockCar] : [])]) {
      // a dead car never shuts the player in: its doors wait until they have stepped out
      if (c.dead && mine === c) c.hold = Math.max(c.hold, 1);
      // a garage's car works only while the player stays in the car they arrived in
      if (c.where !== "mall" && !c.dead && mine !== c && this.ride?.car !== c) c.dead = true;
      // power: a call it heard wakes it; lit, it stays lit while in use and goes dark once idle for long enough
      if (!c.dead && c.where === "mall") {
        if (c.wakeIn >= 0 && (c.wakeIn -= dt) <= 0) this.wake(c);
        c.flick = Math.max(0, c.flick - dt);
        const busy = mine === c || this.ride?.car === c || !!c.travel || c.door > 0 || c.doorTarget === 1 || c.calls.some((v) => v);
        if (c.power && !busy && (c.powerLeft -= dt) <= 0) {
          c.power = false;
          c.powerLeft = 0;
        }
      }
      // the doors: open until the hold runs out, then close unless someone is in the way
      if (c.doorTarget === 1 && c.door >= 1 && !(this.ride?.car === c && this.ride.t > 0)) {
        c.hold -= dt;
        if (c.hold <= 0) {
          c.doorTarget = 0;
          events.push({ kind: "doors", car: c });
        }
      }
      if (c.doorTarget === 0 && c.door > 0 && this.inDoorway(c, body)) {
        c.doorTarget = 1; // something in the doorway: they open again
        c.hold = 2;
        events.push({ kind: "doors", car: c });
      }
      c.door = Math.min(1, Math.max(0, c.door + (c.doorTarget ? speed : -speed) * dt));
      // going empty to a floor
      if (c.travel && c.travel.t === 0 && mine === c) c.travel = null; // the player stepped in before it left: it stays (they ride it with a button)
      if (c.travel && c.door === 0) {
        const t = c.travel;
        if (t.t === 0) c.doorTarget = 0;
        t.t += dt;
        const step = Math.min(Math.abs(t.to - t.from), Math.floor((t.t / t.dur) * (Math.abs(t.to - t.from) + 1)));
        const at = t.from + Math.sign(t.to - t.from) * step;
        c.display = (t.t < t.dur ? (t.to > t.from ? "▲" : "▼") : "") + label(at);
        if (t.t >= t.dur) {
          c.travel = null;
          c.floor = t.to;
          c.display = label(t.to);
          c.calls[t.to] = false;
          this.open(c, t.run ? ELEVATOR.RUN_HOLD : ELEVATOR.HOLD, events, true);
          // a call left waiting on another floor: it goes there next, once these doors have closed
          const waiting = c.calls.findIndex((v, f) => v && f !== t.to);
          if (waiting >= 0) c.hold = Math.min(c.hold, 4);
        }
      } else if (!c.travel && c.door === 0 && c.doorTarget === 0 && !c.dead && c.where === "mall" && this.ride?.car !== c && mine !== c) {
        // (never with the player inside: the car only moves them on a ride)
        const waiting = c.calls.findIndex((v, f) => v && f !== c.floor);
        if (waiting >= 0) this.send(c, waiting, false);
      }
    }
    // the ride
    const r = this.ride;
    if (r) {
      const c = r.car;
      if (r.t === 0 && c.door > 0) {
        if (!this.inDoorway(c, body)) c.doorTarget = 0; // shutting first
      } else if (r.t === 0 && this.carOf(body) !== c) {
        // the player stepped out before the doors shut: the car goes on without them
        this.ride = null;
        c.lit = null;
        c.calls[r.pressed] = true;
      } else {
        if (r.t === 0) events.push({ kind: "start", car: c });
        r.t += dt;
        const into = r.t - ELEVATOR.START;
        const travel = r.dur - ELEVATOR.START - ELEVATOR.STOP;
        if (into < 0) c.display = label(r.from);
        else if (into < travel) {
          const k = Math.min(r.steps.length - 1, Math.floor((into / travel) * r.steps.length));
          const inStep = (into / travel) * r.steps.length - k;
          c.display = r.arrow + (r.lies[k] && inStep < 0.45 ? r.lies[k] : r.steps[k]);
        } else c.display = r.steps[r.steps.length - 1];
        if (!r.swapped && r.t >= r.swapAt) {
          r.swapped = true;
          const floors = r.dest.kind === "floor" && !r.fromDock ? r.dest.floor - r.from : 0;
          if (r.dest.kind === "floor" && !r.fromDock) c.floor = r.dest.floor;
          events.push({ kind: "swap", ride: r, car: c, floors });
        }
        if (r.t >= r.dur) {
          const end = r.car; // the dock, after a ride to the office level or the garage (the runtime moved it)
          end.display = r.steps[r.steps.length - 1];
          end.lit = null;
          c.lit = null;
          this.ride = null;
          events.push({ kind: "stop", car: end });
          this.open(end, ELEVATOR.HOLD, events, true);
        }
      }
    }
    // the mall wakes a dark car now and then (anywhere: the player may see its lights come on)
    if (this.runs && body.where === "mall") {
      this.wakeTimer -= dt * this.tempo;
      if (this.wakeTimer <= 0) {
        this.wakeTimer = between(ELEVATOR.WAKE_EVERY, this.rand);
        const dark = this.cars.filter((c) => !c.power);
        if (dark.length) this.wake(dark[Math.floor(this.rand() * dark.length) % dark.length]);
      }
    }
    // the mall runs an empty car now and then, out of the player's sight (waking it)
    if (this.runs && body.where === "mall" && !r) {
      this.runTimer -= dt * this.tempo;
      if (this.runTimer <= 0) {
        this.runTimer = between(ELEVATOR.RUN_EVERY, this.rand);
        const free = this.cars.filter((c) => c !== mine && !c.travel && c.door === 0 && c.doorTarget === 0 && canRun(c, body.floor));
        if (free.length) {
          const c = free[Math.floor(this.rand() * free.length) % free.length];
          this.wake(c);
          if (c.floor === body.floor) this.open(c, ELEVATOR.RUN_HOLD, events, true);
          else this.send(c, body.floor, true);
        }
      }
    }
    return events;
  }

  /** Moves the ride into the dock (after its `swap` event, for the office level or the garage): the mall car stays at the floor it left. */
  transferToDock(dock: Car, live = false) {
    const r = this.ride;
    if (!r) return;
    if (r.car.where === "mall") {
      this.dockHome = r.car;
      r.car.lit = null;
      r.car.display = label(r.car.floor);
    }
    dock.dead = !live; // a garage's: it works while the player stays in it
    dock.lit = live ? r.car.lit : null;
    r.car = dock;
    dock.door = 0;
    dock.doorTarget = 0;
    dock.display = r.steps[0] ?? dock.display;
  }

  /**
   * Moves a ride from a garage's dock back into a mall car (after its `swap` event, for a mall floor): the car is at
   * `floor`, shut, lit, and the ride ends there.
   */
  transferToCar(c: Car, floor: number) {
    const r = this.ride;
    if (!r) return;
    c.lit = r.car.lit;
    r.car.lit = null;
    r.car = c;
    c.floor = floor;
    c.travel = null;
    c.door = 0;
    c.doorTarget = 0;
    c.hold = 0;
    c.calls = [false, false, false];
    c.power = true;
    c.flick = 0;
    c.powerLeft = Math.max(c.powerLeft, between(ELEVATOR.ON_FOR, this.rand));
  }

  /**
   * Collision for the cars in an area, on a floor (plan rectangles): each car's walls and front returns where it stands,
   * and its doorway wherever its doors are not open (the leaves; on a mall floor the car is not at, they are shut).
   * A dock also gets its landing's cladding either side of the door (the mall's landings are props with their own).
   */
  boxes(where: Where, floor: number): Rect[] {
    const out: Rect[] = [];
    const t = CAR.wall;
    for (const c of this.carsIn(where)) {
      const p = c.place;
      const here = c.where !== "mall" || c.floor === floor;
      if (!here || c.door < ELEVATOR.BLOCKS_BELOW) out.push(planRect(p, EL.leaf - EL.leafT - 0.01, EL.leaf + 0.004, -EL.door - 0.06, EL.door + 0.06));
      if (here) {
        out.push(planRect(p, CAR.x1 - t, CAR.front, -CAR.hz - t, -CAR.hz));
        out.push(planRect(p, CAR.x1 - t, CAR.front, CAR.hz, CAR.hz + t));
        out.push(planRect(p, CAR.x1 - t, CAR.x1, -CAR.hz - t, CAR.hz + t));
        out.push(planRect(p, CAR.x0, CAR.front, -CAR.hz, -EL.door - 0.02));
        out.push(planRect(p, CAR.x0, CAR.front, EL.door + 0.02, CAR.hz));
      }
      if (c.where !== "mall") {
        const fo = EL.door + EL.frame;
        out.push(planRect(p, -EL.hx, EL.hx, -EL.hz, -fo), planRect(p, -EL.hx, EL.hx, fo, EL.hz));
      }
    }
    return out;
  }
}
