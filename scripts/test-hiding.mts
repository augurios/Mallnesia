// Hiding test: runs the game's own hiding module (src/engine/hiding.ts) for exact scenarios, and checks the spots the
// real props give. Run: npm run test:hiding   (the props check needs npm run assets)
import { existsSync, readFileSync } from "node:fs";
import { COUNTER, Hiding, HIDING, TABLE, headingToYaw, spotsFromProps, yawToHeading, type HidingSpot } from "../src/engine/hiding.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

// A table at (10, 20) lying east-west on floor 0.
const spot: HidingSpot = { id: "t", floor: 0, x: 10, y: 20, ax: 1, ay: 0, shape: TABLE };
const east = 0; // plan heading east
const west = Math.PI;

// yaw and heading convert both ways
for (const h of [0, 1, -2, 3]) check(`yaw/heading round trip ${h}`, near(Math.atan2(Math.sin(yawToHeading(headingToYaw(h)) - h), Math.cos(yawToHeading(headingToYaw(h)) - h)), 0));
check("yaw 0 looks north", near(yawToHeading(0), Math.PI / 2));

{
  const h = new Hiding([spot]);
  // east end entry is at (11.2, 20); standing there, looking west at the table, is usable
  const a = h.usable(11.6, 20, 0, west);
  check("usable from the east end, looking at the table", a?.end === 1);
  check("usable from the west end", h.usable(8.4, 20, 0, east)?.end === -1);
  check("not usable looking away", h.usable(11.6, 20, 0, east) === null);
  check("not usable from the side", h.usable(10, 21.6, 0, -Math.PI / 2) === null);
  check("not usable from far", h.usable(14, 20, 0, west) === null);
  check("not usable on another floor", h.usable(11.6, 20, 1, west) === null);

  // crawl in
  h.enter(a!, 11.6, 20, headingToYaw(west));
  check("entering: not hidden yet", h.state === "entering" && !h.hidden);
  let pose = h.update(HIDING.ENTER_TIME * 0.6, 0);
  check("hidden past halfway through", h.hidden && pose !== null);
  check("busy: nothing else usable", h.usable(11.6, 20, 0, west) === null);
  pose = h.update(HIDING.ENTER_TIME, 0);
  check("in", h.state === "in" && pose!.crouch === 1);
  check("in, under the table toward the east end", near(pose!.x, 10 + TABLE.inside) && near(pose!.y, 20));
  check("looking out of the east end", near(yawToHeading(pose!.yaw), east, 1e-6));
  check("cannot leave while crawling in", (() => {
    const g = new Hiding([spot]);
    g.enter(g.usable(11.6, 20, 0, west)!, 11.6, 20, 0);
    return !g.leave();
  })());

  // the head turns, within limits
  const lim = (TABLE.lookYaw * Math.PI) / 180;
  const face = pose!.yaw;
  pose = h.update(0.016, face + 0.3);
  check("a small turn is allowed", near(pose!.yaw, face + 0.3));
  pose = h.update(0.016, face + 3);
  check("a big turn stops at the limit", near(pose!.yaw, face + lim));
  pose = h.update(0.016, face - 3);
  check("and the other way", near(pose!.yaw, face - lim));
  check("still hidden while looking around", h.hidden);

  // crawl out
  check("leaves with E", h.leave());
  check("leaving: hidden for the first half only", h.hidden && h.state === "leaving");
  pose = h.update(HIDING.LEAVE_TIME * 0.6, 1);
  check("hidden ends midway out", !h.hidden);
  pose = h.update(HIDING.LEAVE_TIME, 1);
  check("out again", h.state === "out" && !h.active);
  check("ends at the entry point, standing", near(pose!.x, 10 + TABLE.gate) && near(pose!.y, 20) && pose!.crouch === 0);
  check("then update gives nothing", h.update(0.016, 0) === null);
}

{
  // entering from the player's side with the view pointing the wrong way: the view turns to look out
  const h = new Hiding([spot]);
  h.enter(h.usable(8.4, 20, 0, east)!, 8.4, 20, headingToYaw(east)); // west end, looking east (into the table)
  let pose = h.update(0.016, headingToYaw(east));
  for (let i = 0; i < 100; i++) pose = h.update(0.016, pose!.yaw); // the game feeds the pose's yaw back each frame
  check("view ends looking out of the west end", h.state === "in" && near(Math.cos(yawToHeading(pose!.yaw)), -1, 1e-3), `${yawToHeading(pose!.yaw).toFixed(3)}`);
  h.reset();
  check("reset drops the hide", h.state === "out" && !h.hidden);
}

{
  // The cinema counter: a bay at (66, 169.795) facing south (yaw -90: local +x is plan south), on floor 2. Over it from
  // the concourse anywhere along it, crouched in the staff aisle behind it, facing the back wall (north).
  const c: HidingSpot = { id: "c", floor: 2, x: 66, y: 169.795, ax: 0, ay: -1, shape: COUNTER };
  const north = Math.PI / 2;
  const h = new Hiding([c]);
  const front = c.y - COUNTER.gate; // the entry line, in front of the counter
  const a = h.usable(67.5, front - 0.3, 2, north);
  check("counter: usable from the concourse, along the counter where the player stands", a !== null && near(a.along, 1.5));
  check("counter: the way in is where the player stands", a !== null && near(h.gate(a)[0], 67.5) && near(h.gate(a)[1], front));
  check("counter: clamped to the span near its ends", near(h.usable(66 + COUNTER.span + 0.3, front, 2, north)?.along ?? NaN, COUNTER.span));
  check("counter: not usable past its end", h.usable(66 + 3.9, front, 2, north) === null);
  check("counter: not from behind", h.usable(66, c.y + COUNTER.gate, 2, -north) === null);
  check("counter: not looking away", h.usable(66, front, 2, -north) === null);
  // the vault: the eye clears the counter's top (1.05 m, from 0.57 to 1.22 m in front of the bay's centre) both ways
  const EYE = 1.65;
  const eyeAt = (p: { crouch: number; eye: number; lift: number }) => EYE - p.crouch * (EYE - p.eye) + p.lift;
  let lowest = Infinity;
  h.enter(a!, 67.5, front - 0.3, headingToYaw(north));
  let pose = h.update(0, headingToYaw(north));
  for (let i = 0; i < 200 && h.state === "entering"; i++) {
    pose = h.update(HIDING.ENTER_TIME / 100, pose!.yaw);
    const dx = c.y - pose!.y; // how far in front of the bay's centre
    if (dx > 0.5 && dx < 1.3) lowest = Math.min(lowest, eyeAt(pose!));
  }
  check("counter: going over, the eye stays well above the top", lowest > 1.3, `lowest ${lowest.toFixed(2)} m`);
  check("counter: in, crouched behind it at the inside point", h.state === "in" && pose!.crouch === 1 && near(pose!.x, 67.5) && near(pose!.y, c.y - COUNTER.inside));
  check("counter: hidden eye below the top", eyeAt(pose!) < 1.0, `${eyeAt(pose!).toFixed(2)} m`);
  check("counter: facing the back wall (north)", near(Math.sin(yawToHeading(pose!.yaw)), 1, 1e-6));
  const lim = (COUNTER.lookYaw * Math.PI) / 180;
  pose = h.update(0.016, pose!.yaw + 3);
  check("counter: the head turns far enough to look along the aisle", near(pose!.yaw, headingToYaw(north) + lim) && lim > Math.PI / 2);
  h.leave();
  lowest = Infinity;
  for (let i = 0; i < 200 && h.state === "leaving"; i++) {
    pose = h.update(HIDING.LEAVE_TIME / 100, headingToYaw(north));
    const dx = c.y - pose!.y;
    if (dx > 0.5 && dx < 1.3) lowest = Math.min(lowest, eyeAt(pose!));
  }
  check("counter: coming back over, the eye stays well above the top", lowest > 1.3, `lowest ${lowest.toFixed(2)} m`);
  check("counter: out at the way in, standing", h.state === "out" && near(pose!.x, 67.5) && near(pose!.y, front) && pose!.crouch === 0);
}

{
  // spots from props: deterministic, on the right floor, about the chance asked for
  const inst: number[] = [];
  for (let i = 0; i < 400; i++) inst.push(i, i % 2 ? 5 : 0, -i, 0.5);
  const a = spotsFromProps({ table_set: inst, bench_red: inst }, 5);
  const b = spotsFromProps({ table_set: inst, bench_red: inst }, 5);
  check("same spots every time", JSON.stringify(a) === JSON.stringify(b));
  check("only the hideable pieces count", a.every((s) => s.id.startsWith("table_set#")));
  check("about 30 percent of tables", a.length > 90 && a.length < 150, `${a.length} of 400`);
  check("floor from the height", a.every((s) => s.floor === (Number(s.id.split("#")[1]) % 2 ? 1 : 0)));
  check("axis is the piece's heading", a.every((s) => near(s.ax, Math.cos(0.5)) && near(s.ay, Math.sin(0.5))));
  check("plan y is minus z", a.every((s) => near(s.y, Number(s.id.split("#")[1]))));
}

if (existsSync("public/models/props.json")) {
  const manifest = JSON.parse(readFileSync("public/models/props.json", "utf8")) as { instances: Record<string, number[]> };
  const spots = spotsFromProps(manifest.instances, 5);
  const tables = (manifest.instances.table_set?.length ?? 0) / 4;
  const under = spots.filter((s) => s.id.startsWith("table_set#"));
  console.log(`     ${under.length} of ${tables} tables are hiding spots; by floor: ${[0, 1, 2].map((f) => under.filter((s) => s.floor === f).length).join(", ")}`);
  check("the real mall has hiding spots", spots.length >= 5);
  check("on the food court floors", spots.some((s) => s.floor === 1) && spots.some((s) => s.floor === 2));
  const counters = spots.filter((s) => s.id.startsWith("cinema_counter_"));
  check("every bay of the cinema counter is one, on floor 3", counters.length === 4 && counters.every((s) => s.floor === 2), `${counters.length}`);
  check("the counter's ways in face the concourse (south)", counters.every((s) => near(s.ax, 0, 1e-3) && near(s.ay, -1, 1e-3)));
}

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
