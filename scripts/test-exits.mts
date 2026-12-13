// Exits test: the main doors' rule (held only while watched, from far off), how exits fade with sanity, and where the
// doors are seen from (src/engine/exits.ts).
// Run: npm run test:exits   (the placement check needs npm run assets)
import { existsSync, readFileSync } from "node:fs";
import { EXIT_MIN, MAIN_DOORS, MAIN_NOTE, MAIN_SIGHT, MAIN_WATCH, MAIN_WATCH_START, MainDoorsWatch, atMainDoors, exitVisibility, mainDoorsDist } from "../src/engine/exits.ts";
import { NOTES } from "../src/engine/notes.ts";
import { NavGrid, type NavData } from "../src/engine/nav.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};

// the rule, step by step (1/60 s frames)
const step = (w: MainDoorsWatch, o: { live?: boolean; seen?: boolean; dist?: number; atDoors?: boolean }, seconds = 1 / 60) => {
  const events: string[] = [];
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
    const e = w.update(1 / 60, { live: true, seen: true, dist: 60, atDoors: false, ...o });
    if (e) events.push(e);
  }
  return events;
};
{
  const w = new MainDoorsWatch();
  check("before the note (not live) the doors are never held", step(w, { live: false }, 2).length === 0 && w.state === "idle");
  check("caught in sight too close does nothing", step(w, { dist: MAIN_WATCH.FAR - 1 }, 2).length === 0 && w.state === "idle");
  check("caught in sight from far off: held", step(w, {}).join() === "held" && w.state === "held");
  check("a flicker off screen is forgiven", step(w, { seen: false }, MAIN_WATCH.GRACE * 0.6).length === 0 && step(w, {}).length === 0 && w.state === "held");
  check("walking up while watching keeps them held, even close", step(w, { dist: 5 }, 3).length === 0 && w.state === "held");
  check("reaching them while held wins", step(w, { dist: 1, atDoors: true }).join() === "reached");
}
{
  const w = new MainDoorsWatch();
  step(w, {});
  check("looking away loses them: they slam shut", step(w, { seen: false, dist: 20 }, MAIN_WATCH.GRACE + 0.1).join() === "lost" && w.state === "shut");
  check("shut, they are dark", w.glow(20) === 0);
  check("and cannot be held again at once, nor won", step(w, { dist: 1, atDoors: true }, 1).length === 0);
  check("after a while they can be held again, but only from far off", step(w, { dist: 20 }, MAIN_WATCH.SHUT).length === 0 && w.state === "idle" && step(w, { dist: 40 }).join() === "held");
  check("losing the composure (not live) while held loses them", step(w, { live: false }).join() === "lost");
}
{
  const w = new MainDoorsWatch();
  check("idle: a faint light", w.glow(100) > 0.05 && w.glow(100) < 0.3);
  step(w, {});
  check("held: brighter, growing as the player nears", w.glow(MAIN_WATCH.FAR + 10) > 0.4 && w.glow(3) > w.glow(20) && w.glow(3) <= 1);
  check("distance is to the nearest door", Math.abs(mainDoorsDist(MAIN_DOORS[1].x, MAIN_DOORS[1].y + 10) - 10) < 1e-9);
}

check("at the doors", atMainDoors(MAIN_DOORS[0].x, MAIN_DOORS[0].y + 1) && atMainDoors(MAIN_DOORS[1].x - 1, MAIN_DOORS[1].y));
check("not far from them", !atMainDoors(72, 28));

check("exits are fully visible at good sanity", exitVisibility(1) === 1 && exitVisibility(0.6) === 1);
check("and fade away as sanity falls", exitVisibility(0.35) > 0.4 && exitVisibility(0.35) < 0.6 && exitVisibility(0.1) === 0 && exitVisibility(0) === 0);
check("below the minimum they cannot be used", exitVisibility(0.15) < EXIT_MIN && exitVisibility(0.3) > EXIT_MIN);

if (existsSync("public/models/nav.json")) {
  const nav = NavGrid.fromData(JSON.parse(readFileSync("public/models/nav.json", "utf8")) as NavData);
  check("each door's sight target is open floor", MAIN_SIGHT.every((p) => nav.walkable(0, p.x, p.y)));
  // the floor 1 east hall is the long sightline: the east door is seen down all of it
  const hall = [50, 80, 110, 140, 160].map((y) => ({ y, ok: nav.walkable(0, 81, y) && nav.sees(0, 81, y, MAIN_SIGHT[1].x, MAIN_SIGHT[1].y) }));
  check("the east door is seen down the whole east hall, from far enough to hold it", hall.every((h) => h.ok) && mainDoorsDist(81, 50) >= MAIN_WATCH.FAR, hall.filter((h) => !h.ok).map((h) => h.y).join(", "));
  check("the debug start spot is open floor in that sightline", nav.walkable(0, MAIN_WATCH_START.x, MAIN_WATCH_START.y) && nav.sees(0, MAIN_WATCH_START.x, MAIN_WATCH_START.y, MAIN_SIGHT[1].x, MAIN_SIGHT[1].y));
  const note = NOTES.find((n) => n.id === MAIN_NOTE);
  check("the rule's note lies on floor 1 in the sightline, far enough from the doors", !!note && note.floor === 0 && nav.sees(0, note.x, note.y, MAIN_SIGHT[1].x, MAIN_SIGHT[1].y) && mainDoorsDist(note.x, note.y) >= MAIN_WATCH.FAR);
  check("a walk from the far end of the hall reaches the doors", nav.findPath(0, 81, 150, MAIN_SIGHT[1].x, MAIN_SIGHT[1].y) !== null);
}

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
