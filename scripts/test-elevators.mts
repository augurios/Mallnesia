// Elevator test: runs the game's own elevator module (src/engine/elevators.ts, elevators-geom.ts) through exact scenarios:
// calling a car, its doors, riding, the mall's wrong-floor pick, the lying indicator, the mall-run cars and the
// collision; and checks the shafts agree with the landings the props place. Run: npm run test:elevators
// (the props check needs npm run assets)
import { existsSync, readFileSync } from "node:fs";
import { Elevators, ELEVATOR, pickDestination, type Body, type Dest, type ElevatorEvent } from "../src/engine/elevators.ts";
import { SHAFTS, CAR, EL, CALL, toLocal, toPlan } from "../src/engine/elevators-geom.ts";
import { rng } from "../src/engine/rng.ts";
import { resolveGarage } from "../src/engine/garage-gen.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;
/** A set of elevators with every car lit (the scenarios below are about calls and rides, not the power). */
const lit = (e: Elevators) => ((e.alwaysOn = true), e);

// the frame conversions go both ways, and the hall is in front of every landing
for (const s of SHAFTS) {
  const [x, y] = toPlan(s, 1.3, -0.4);
  const [lx, lz] = toLocal(s, x, y);
  check(`${s.id}: frame round trip`, near(lx, 1.3) && near(lz, -0.4));
  const [, hy] = toPlan(s, 1, 0);
  check(`${s.id}: the hall is ${s.tower === "a" ? "south" : "north"} of the landing`, s.tower === "a" ? hy < s.y : hy > s.y);
}

/** Runs the elevators for `secs`, collecting the events. */
const run = (e: Elevators, body: Body, secs: number, sanity = 1, canRun?: (c: never, f: number) => boolean) => {
  const out: ElevatorEvent[] = [];
  for (let t = 0; t < secs; t += 1 / 30) out.push(...e.update(1 / 30, body, sanity, canRun as never));
  return out;
};
const kinds = (ev: ElevatorEvent[]) => ev.map((v) => v.kind);
const shaft = SHAFTS[0];
const at = (lx: number, lz: number, floor: number): Body => {
  const [x, y] = toPlan(shaft, lx, lz);
  return { where: "mall", floor, x, y };
};
const hall = (floor: number) => at(1.0, CALL.z - 0.1, floor);
const inside = (floor: number) => at((CAR.x0 + CAR.x1) / 2, 0, floor);
const headingTo = (b: Body, lx: number, lz: number) => {
  const [x, y] = toPlan(shaft, lx, lz);
  return Math.atan2(y - b.y, x - b.x);
};

{
  // call panel reach: in front, facing it
  const e = lit(new Elevators(rng(1)));
  e.runs = false;
  const b = hall(0);
  check("the call panel is usable from the hall, facing it", e.callInReach(b, headingTo(b, CALL.x, CALL.z)) === e.cars[0]);
  check("not looking away", e.callInReach(b, headingTo(b, CALL.x, CALL.z) + Math.PI) === null);
  check("not from 3 m off", e.callInReach(at(3, CALL.z, 0), headingTo(at(3, CALL.z, 0), CALL.x, CALL.z)) === null);
  check("not from inside the car", e.callInReach(inside(0), 0) === null);

  // the car starts on floor 1 (shaft 0): called there, it opens at once; called on floor 3, it travels first
  const c = e.cars[0];
  check("car 0 starts on floor 1", c.floor === 0);
  let ev = e.call(c, 0);
  ev.push(...run(e, b, 2));
  check("called where it is: the doors open", c.door === 1 && kinds(ev).includes("doors"), kinds(ev).join(","));
  ev = run(e, b, ELEVATOR.HOLD + ELEVATOR.DOOR_TIME + 0.5);
  check("they close by themselves after the hold", c.door === 0);

  // a body in the doorway keeps them open
  e.call(c, 0);
  run(e, b, 2);
  const door = at(EL.leaf, 0, 0);
  run(e, door, ELEVATOR.HOLD + 3);
  check("they never close on someone in the doorway", c.door > 0.5);
  run(e, b, ELEVATOR.DOOR_TIME + 3);
  check("and close once the doorway is clear", c.door === 0);

  // called from floor 3: it travels 2 floors, counting, then chimes and opens
  ev = e.call(c, 2);
  const shown = new Set<string>();
  for (let t = 0; t < 2 * ELEVATOR.PER_FLOOR + 3; t += 1 / 30) {
    ev.push(...e.update(1 / 30, hall(2), 1));
    shown.add(c.display);
  }
  check("called from floor 3: it comes and opens", c.floor === 2 && c.door > 0.5, `floor ${c.floor + 1}`);
  check("the indicator counted up", shown.has("▲2") && shown.has("3"), [...shown].join(" "));
  check("with a chime", kinds(ev).includes("chime"));
}

{
  // riding: step in, press 2, the doors shut, the car is moved halfway, opens on floor 2
  const e = lit(new Elevators(rng(2)));
  e.runs = false;
  e.force = "right"; // (exact scenario: the right floor; the odds are checked below)
  const c = e.cars[0];
  e.call(c, 0);
  run(e, hall(0), 2);
  const b = inside(0);
  const ev = e.press(b, "2", 1);
  check("a floor button clicks and lights", kinds(ev).includes("click") && c.lit === "2");
  check("the pick is the floor pressed", e.ride?.dest.kind === "floor" && e.ride.dest.floor === 1);
  let swapped: ElevatorEvent | null = null;
  const all: ElevatorEvent[] = [];
  const counted = new Set<string>();
  for (let t = 0; t < 12; t += 1 / 30) {
    for (const v of e.update(1 / 30, b, 1)) {
      all.push(v);
      if (v.kind === "swap") {
        swapped = v;
        b.floor += v.floors; // the runtime moves the player
      }
    }
    counted.add(c.display);
  }
  check("the doors shut before it starts", all.findIndex((v) => v.kind === "doors") < all.findIndex((v) => v.kind === "start"));
  check("the player is moved one floor up, halfway", swapped?.kind === "swap" && swapped.floors === 1);
  check("it opens on floor 2 with a chime", c.floor === 1 && c.door === 1 && kinds(all).includes("chime") && kinds(all).includes("stop"));
  check("the ride is over", e.ride === null && c.lit === null);
  check("its display went 1 → ▲2 → 2", counted.has("1") && counted.has("▲2") && counted.has("2"), [...counted].join(" "));
  check("pressing the floor it is on opens the doors", (e.press(b, "2", 1), !e.ride && c.doorTarget === 1));

  // 4 and S ride (always somewhere wrong)
  e.force = null;
  const rideDest = () => (e.ride as { dest: Dest } | null)?.dest;
  const wrongOf = (floor: number) => { const d = rideDest(); return !!d && !(d.kind === "floor" && d.floor === floor); };
  check("4 rides", kinds(e.press(b, "4", 1)).includes("click") && wrongOf(2), JSON.stringify(rideDest()));
  e.ride = null;
  c.lit = null;
  check("S rides", kinds(e.press(b, "S", 1)).includes("click") && wrongOf(0), JSON.stringify(rideDest()));
  e.ride = null;
  c.lit = null;

  // stepping out after pressing: the car leaves empty and opens on that floor for nobody
  e.press(b, "3", 1);
  e.ride!.dest = { kind: "floor", floor: 2 };
  const outside = at(1.2, 0, 1);
  run(e, outside, 2 * ELEVATOR.PER_FLOOR + ELEVATOR.HOLD);
  check("stepping out before the doors shut: it goes without the player", e.ride === null && c.floor === 2, `floor ${c.floor + 1}`);
}

{
  // the mall's pick: odds over many rolls
  const r = rng(42);
  const avail = { offices: true, garage: true };
  const tally = (sanity: number) => {
    const n = 20000;
    let wrong = 0;
    const kinds = { offices: 0, garage: 0, floor: 0 };
    for (let i = 0; i < n; i++) {
      const d = pickDestination(1, 0, sanity, r, avail);
      if (d.kind === "floor" && d.floor === 1) continue;
      wrong++;
      kinds[d.kind]++;
    }
    return { wrong: wrong / n, ...kinds, of: wrong };
  };
  const full = tally(1);
  const empty = tally(0);
  check("40% wrong at full sanity", near(full.wrong, 0.4, 0.015), full.wrong.toFixed(3));
  check("70% wrong at empty", near(empty.wrong, 0.7, 0.015), empty.wrong.toFixed(3));
  const sealedRight = Array.from({ length: 2000 }, () => pickDestination(2, 0, 1, r, avail, null, true)).filter((d) => d.kind === "floor" && d.floor === 2).length;
  check("4 and S always go wrong, even at full sanity", sealedRight === 0, `${sealedRight} right of 2000`);
  const forced = pickDestination(0, 1, 1, r, avail, "right", true);
  check("even with ?elev=right", !(forced.kind === "floor" && forced.floor === 0));
  check("a third of the wrong rides open onto the offices", near(empty.offices / empty.of, 1 / 3, 0.02), (empty.offices / empty.of).toFixed(3));
  check("a third onto the garage", near(empty.garage / empty.of, 1 / 3, 0.02), (empty.garage / empty.of).toFixed(3));
  check("a wrong floor is never the one pressed", Array.from({ length: 500 }, () => pickDestination(2, 0, 0, r, avail, "floor")).every((d) => d.kind === "floor" && d.floor !== 2));
  check("without the other levels, a wrong ride is a floor", Array.from({ length: 500 }, () => pickDestination(2, 0, 0, r, { offices: false, garage: false }, "wrong")).every((d) => d.kind === "floor"));
  check("forcing works", pickDestination(1, 0, 0, r, avail, "offices").kind === "offices" && pickDestination(1, 0, 0, r, avail, "garage").kind === "garage" && pickDestination(1, 0, 0, r, avail, "right").kind === "floor");
}

{
  // a ride to the office level: up past the top floor; at the swap the runtime moves the ride into the dock
  const e = lit(new Elevators(rng(5)));
  e.runs = false;
  e.avail = { offices: true, garage: true };
  e.force = "offices";
  const c = e.cars[0];
  e.call(c, 0);
  run(e, hall(0), 2);
  const b = inside(0);
  e.press(b, "3", 1);
  check("forced: the ride goes to the offices", e.ride?.dest.kind === "offices");
  check("its count goes up past 3", e.ride!.steps.includes("4") && e.ride!.steps.at(-1) !== "3", e.ride!.steps.join(" "));
  const dock = e.dock("offices", { x: 0.18, y: 4, yaw: 0 }, "");
  let moved = false;
  for (let t = 0; t < 20 && e.ride; t += 1 / 30)
    for (const v of e.update(1 / 30, moved ? { where: "offices", floor: 0, x: -0.95, y: 4 } : b, 1))
      if (v.kind === "swap") {
        e.transferToDock(dock);
        moved = true;
      }
  run(e, { where: "offices", floor: 0, x: -0.8, y: 4 }, 2);
  check("it opens in the dock", moved && dock.door === 1);
  check("the mall car stays where it left, shut", c.floor === 0 && c.door === 0);
  check("the dock's buttons are dead", kinds(e.press({ where: "offices", floor: 0, x: -0.95, y: 4 }, "2", 1)).join() === "dead");
  check("the dock's panel is dead", kinds(e.call(dock, 0)).join() === "dead");
  run(e, { where: "offices", floor: 0, x: -0.95, y: 4 }, 15);
  check("its doors never shut the player in", dock.door === 1);
  run(e, { where: "offices", floor: 0, x: 3, y: 4 }, 12);
  check("they shut once the player has stepped out", dock.door === 0);
  // the way back: into the same mall car, doors opening
  const back = e.returnTo(c, 0);
  run(e, inside(0), 2);
  check("back in the car they rode, the doors open with a chime", kinds(back).includes("chime") && c.door === 1);
}

{
  // a ride to a garage: the car the player arrives in keeps working while they stay in it (Augusto, 2026-12-14)
  const e = lit(new Elevators(rng(9)));
  e.runs = false;
  e.avail = { offices: true, garage: true };
  e.force = "garage";
  const c = e.cars[0];
  e.call(c, 0);
  run(e, hall(0), 2);
  e.press(inside(0), "2", 1);
  const place = { x: 0.18, y: 4, yaw: 0 };
  const inDock: Body = { where: "garage", floor: 0, x: -0.95, y: 4 };
  let dock = e.dock("garage", place, "");
  let moved = false;
  for (let t = 0; t < 20 && e.ride; t += 1 / 30)
    for (const v of e.update(1 / 30, moved ? inDock : inside(0), 1))
      if (v.kind === "swap") {
        e.transferToDock(dock, true);
        moved = true;
      }
  run(e, inDock, 2);
  check("it opens in the garage's dock", moved && dock.door === 1);
  check("it remembers the mall car it came from", e.dockHome === c);
  e.force = "right";
  check("still inside, its buttons work", !dock.dead && kinds(e.press(inDock, "3", 1)).includes("click") && e.ride?.fromDock === true);
  check("a ride from it climbs out of the parking levels", e.ride!.steps[0] === "P1" && e.ride!.steps.at(-1) === "3", e.ride!.steps.join(" "));
  // the mall picks a floor: the runtime moves the ride back into the mall car
  e.ride!.dest = { kind: "floor", floor: 2 };
  let back = false;
  for (let t = 0; t < 30 && e.ride; t += 1 / 30)
    for (const v of e.update(1 / 30, back ? inside(2) : inDock, 1))
      if (v.kind === "swap") {
        check("the swap from a dock moves no floors itself", v.floors === 0);
        e.transferToCar(c, 2);
        back = true;
      }
  run(e, inside(2), 2);
  check("it arrives in the mall car at the floor picked, doors open", back && c.floor === 2 && c.door === 1);
  // again into a garage, then out of the car: dead
  e.force = "garage";
  e.press(inside(2), "1", 1);
  dock = e.dock("garage", place, "");
  moved = false;
  for (let t = 0; t < 30 && e.ride; t += 1 / 30)
    for (const v of e.update(1 / 30, moved ? inDock : inside(2), 1))
      if (v.kind === "swap") {
        e.transferToDock(dock, true);
        moved = true;
      }
  run(e, { where: "garage", floor: 0, x: 3, y: 4 }, 1);
  check("once the player steps out, the garage's car is dead", dock.dead);
  check("and stepping back in, its buttons stay dead", kinds(e.press(inDock, "2", 1)).join() === "dead");
  // from a garage, a wrong ride to a garage goes deeper
  const d2 = e.dock("garage", place, "");
  d2.dead = false;
  e.force = "garage";
  e.press(inDock, "2", 1);
  const deeper = e.ride as Elevators["ride"]; // read afresh: press() replaced the ride TypeScript narrowed above
  check("a ride from a garage to another garage goes down", deeper?.dest.kind === "garage" && deeper.steps.join() === "P3,P4", deeper?.steps.join());
}

{
  // the garage ride counts down into the parking levels; the lying indicator lies only at low sanity
  const e = lit(new Elevators(rng(6)));
  e.runs = false;
  e.avail = { offices: true, garage: true };
  e.force = "garage";
  const c = e.cars[1]; // starts on floor 2
  const [x, y] = toPlan(c.place, -0.9, 0);
  e.press({ where: "mall", floor: 1, x, y }, "1", 1);
  check("the garage ride counts down past the ground floor", e.ride!.steps.includes("S") || e.ride!.steps.some((s) => s.startsWith("P")), e.ride!.steps.join(" "));
  check("no lies at full sanity", e.ride!.lies.every((l) => l === null));
  let lies = 0;
  let steps = 0;
  for (let i = 0; i < 300; i++) {
    const e2 = lit(new Elevators(rng(100 + i)));
    e2.runs = false;
    e2.force = "right";
    const c2 = e2.cars[0];
    e2.press(at(-0.9, 0, 0), "3", 0.1);
    lies += e2.ride!.lies.filter(Boolean).length;
    steps += e2.ride!.lies.length;
    void c2;
  }
  check("below 35% sanity the count lies now and then", lies / steps > 0.25 && lies / steps < 0.55, (lies / steps).toFixed(2));
}

{
  // mall-run cars: only where the runtime allows (out of view), never the player's own car, never while riding
  const e = lit(new Elevators(rng(7)));
  const b = hall(1);
  let asked = 0;
  const ev = run(e, b, 120, 1, ((c: { id: string }, f: number) => (asked++, f === 1 && c.id === "b_e")) as never);
  const target = e.cars.find((c) => c.id === "b_e")!;
  check("an empty car arrives at a landing it was allowed", asked > 0 && ev.some((v) => v.kind === "chime" && v.car === target));
  check("no other car ran", e.cars.filter((c) => c !== target).every((c) => c.floor === lit(new Elevators(rng(7))).cars[e.cars.indexOf(c)].floor));
  const e2 = lit(new Elevators(rng(8)));
  const ev2 = run(e2, b, 200, 1, (() => false) as never);
  check("nothing runs where the runtime says no", !ev2.some((v) => v.kind === "chime"));
}

{
  // collision: shut doors block the doorway; open, a body walks in; inside, the walls hold it
  const e = lit(new Elevators(rng(9)));
  e.runs = false;
  const c = e.cars[0];
  const step = (b: Body, dx: number, dy: number) => {
    for (let k = 0; k < 60; k++) {
      [b.x, b.y] = resolveGarage(e.boxes("mall", b.floor), b.x + dx / 60, b.y + dy / 60, 0.35);
    }
  };
  // walk straight into the shaft from the hall: toward the car is plan +y for tower A
  const b = at(0.8, 0, 0);
  step(b, 0, 2.5);
  check("the shut doors block the way in", toLocal(c.place, b.x, b.y)[0] > EL.leaf);
  e.call(c, 0);
  run(e, b, 2);
  step(b, 0, 2.5);
  const [lx] = toLocal(c.place, b.x, b.y);
  check("open, the player walks in and stops at the back wall", lx < CAR.x0 - 0.4 && lx > CAR.x1, lx.toFixed(2));
  step(b, 3, 0);
  check("the side walls hold", Math.abs(toLocal(c.place, b.x, b.y)[1]) < CAR.hz);
  check("on another floor the doorway is shut", e.boxes("mall", 1).length > 0 && e.boxes("mall", 1).length < e.boxes("mall", 0).length);
}

{
  // a car the player stands in never goes off empty (to a call waiting elsewhere): only a ride moves them
  const e = lit(new Elevators(rng(9)));
  e.runs = false;
  const c = e.cars[0];
  e.call(c, 0);
  run(e, hall(0), 2);
  c.calls[2] = true; // someone "called" it on floor 3
  run(e, inside(0), 15);
  check("with the player inside, the doors close but the car stays", c.door === 0 && !c.travel && c.floor === 0);
  run(e, at(4, 0, 0), 9);
  check("once they are out, it answers the waiting call", c.floor === 2 || !!c.travel, `floor ${c.floor} door ${c.door.toFixed(2)} ${JSON.stringify(c.travel)} ${c.calls}`);
}

{
  // power: the cars start dark; a dark car's call is dead (and may wake it a moment later); the mall wakes them; a lit
  // one goes dark once idle long enough, never with the player in it or its doors open
  const e = new Elevators(rng(11));
  const c = e.cars[0];
  check("the cars start dark, their indicators blank", e.cars.every((k) => !k.power && e.shown(k) === ""));
  let woke = 0;
  for (let i = 0; i < 200; i++) {
    const t = new Elevators(rng(300 + i));
    t.runs = false;
    const k = t.cars[0];
    const ev = t.call(k, k.floor);
    if (kinds(ev).join() !== "dead") throw new Error("a dark call must be dead");
    run(t, at(4, 0, 1), ELEVATOR.CALL_WAKE_AFTER[1] + 0.2);
    if (k.power) woke++;
  }
  check("a dark car's call is dead, but wakes it now and then", woke > 200 * ELEVATOR.CALL_WAKE * 0.6 && woke < 200 * ELEVATOR.CALL_WAKE * 1.4, `${woke} of 200`);
  e.runs = true;
  run(e, at(4, 0, 1), ELEVATOR.WAKE_FIRST[1] + 0.5);
  check("the mall wakes a car by itself", e.cars.some((k) => k.power));
  e.wake(c);
  check("waking flickers the indicator", c.flick > 0);
  run(e, at(4, 0, 1), ELEVATOR.FLICK + 0.1);
  check("then it shows its floor", e.shown(c) === String(c.floor + 1));
  e.runs = false;
  e.call(c, c.floor);
  run(e, inside(c.floor), ELEVATOR.ON_FOR[1] + 5);
  check("never dark with the player inside", c.power);
  run(e, at(4, 0, c.floor), ELEVATOR.HOLD + ELEVATOR.DOOR_TIME + ELEVATOR.ON_FOR[1] + 2);
  check("dark again once idle", !c.power && e.shown(c) === "");
  const r = new Elevators(rng(12));
  const ev = run(r, at(4, 0, 0), ELEVATOR.RUN_FIRST[1] + 1, 1, (() => true) as never);
  check("a mall-run car wakes the car it sends", r.cars.some((k) => k.power && (k.door > 0 || !!k.travel || kinds(ev).includes("chime"))));
}

// the shafts agree with the landings the props place (public/models/props.json, after npm run assets)
if (existsSync("public/models/props.json")) {
  const manifest = JSON.parse(readFileSync("public/models/props.json", "utf8")) as { instances: Record<string, number[]> };
  const flat = manifest.instances.elevator_landing ?? [];
  const placed: [number, number, number, number][] = [];
  for (let i = 0; i < flat.length; i += 4) placed.push([flat[i], flat[i + 1], -flat[i + 2], flat[i + 3]]);
  check("12 landings placed", placed.length === 12, `${placed.length}`);
  check("every landing is a shaft's, on every floor", SHAFTS.every((s) => [0, 5, 10].every((h) => placed.some(([x, y, py, yaw]) => near(x, s.x, 0.01) && near(py, s.y, 0.01) && near(y, h, 0.01) && near(yaw, s.yaw, 0.01)))));
}

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
