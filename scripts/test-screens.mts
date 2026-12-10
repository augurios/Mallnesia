// Screens-on test: where the screens are, the timer, which one comes on, and when it goes off (src/engine/screens.ts).
// Run: npm run test:screens   (the checks on the real mall need npm run assets)
import { existsSync, readFileSync } from "node:fs";
import { SCREENS, SCREEN_PLACES, ScreenDirector, ScreenEvent, inFront, pickScreen, pickShow, screenSpots, type ScreenSpot } from "../src/engine/screens.ts";
import { NavGrid, type NavData } from "../src/engine/nav.ts";
import { PIECES } from "./kit/pieces.mts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const FLOOR_H = 5;

// The places in screens.ts are the kit pieces' own screens: the dark "display" glass around each place's centre.
for (const [name, places] of Object.entries(SCREEN_PLACES)) {
  const display = PIECES[name]().parts.display;
  for (const p of places) {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < display.pos.length; i += 3) {
      const v = [display.pos[i], display.pos[i + 1], display.pos[i + 2]];
      if (Math.abs(v[0] - p.x) > 0.2 || Math.abs(v[1] - p.y) > p.height || Math.abs(v[2] - p.z) > p.width) continue;
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], v[k]);
        hi[k] = Math.max(hi[k], v[k]);
      }
    }
    const c = lo.map((l, k) => (l + hi[k]) / 2);
    const off = Math.hypot(c[0] - p.x, c[1] - p.y, c[2] - p.z);
    check(`${name}: a screen place is on its screen`, off < 0.012, `${(off * 100).toFixed(1)} cm off`);
    check(`${name}: ... and its size`, Math.abs(hi[2] - lo[2] - p.width) < 0.02 && Math.abs((hi[1] - lo[1]) / Math.cos(p.tilt) - p.height) < 0.04, `${(hi[2] - lo[2]).toFixed(3)} x ${(hi[1] - lo[1]).toFixed(3)} m`);
  }
}

{
  // placing: a column TV turned to face north has its screen north of the column, facing north
  const spots = screenSpots({ foodcourt_column_tv: [10, FLOOR_H, -20, Math.PI / 2] }, FLOOR_H);
  const s = spots[0];
  check("a placed screen is in front of its piece, facing the piece's way", spots.length === 1 && Math.abs(s.x - 10) < 1e-6 && Math.abs(s.y - 20 - SCREEN_PLACES.foodcourt_column_tv[0].x) < 1e-6 && s.floor === 1 && Math.abs(s.heading - Math.PI / 2) < 1e-9, `${s.x.toFixed(2)}, ${s.y.toFixed(2)}`);
  check("in front of it counts, behind it does not", inFront(s, 10, 25) && !inFront(s, 10, 15));
}

{
  const d = new ScreenDirector(seeded(3));
  let t = 0;
  while (!d.update(0.1, 0) && t < 1000) t += 0.1;
  check("the first one comes after a while", t >= SCREENS.FIRST[0] - 0.2 && t <= SCREENS.FIRST[1] + 0.2, `${t.toFixed(1)} s`);
  const gaps = (shift: number) => {
    const g = new ScreenDirector(seeded(5));
    let n = 0;
    for (let k = 0; k < 36000; k++) if (g.update(0.1, shift)) n++;
    return n;
  };
  check("lower sanity, more often", gaps(3) > gaps(0) * 2, `${gaps(0)} vs ${gaps(3)} in an hour`);
  d.enabled = false;
  let any = false;
  for (let k = 0; k < 30000; k++) any ||= d.update(0.1, 3);
  check("off is off", !any);
}

{
  const e = new ScreenEvent(0, "static", () => 0);
  check("it comes on with a flash", e.level() === 1);
  let first = 0;
  for (let k = 0; k < 120; k++) if (e.update(1 / 60, false)) first++;
  check("unwatched it stays on", !e.done && e.level() > 0.7, e.level().toFixed(2));
  for (let k = 0; k < 30; k++) if (e.update(1 / 60, true)) first++;
  check("seen: the first look is reported once", first === 1 && e.seen);
  check("a short look does not cut it", !e.done);
  for (let k = 0; k < 120; k++) e.update(1 / 60, true);
  check("watched for a moment it cuts off", e.done && e.cut && e.level() === 0);
  const alone = new ScreenEvent(0, "static", () => 1);
  let t = 0;
  while (!alone.done && t < 100) {
    alone.update(0.1, false);
    t += 0.1;
  }
  check("left alone it goes off by itself", alone.done && !alone.cut && t <= SCREENS.ON[1] + 0.2, `${t.toFixed(1)} s`);
  const r = seeded(9);
  let frozen0 = 0;
  let frozen3 = 0;
  for (let k = 0; k < 4000; k++) {
    if (pickShow(0, r) === "frozen") frozen0++;
    if (pickShow(3, r) === "frozen") frozen3++;
  }
  check("mostly static at full sanity, more pictures as it drops", frozen0 < 2000 && frozen3 > frozen0, `${frozen0} vs ${frozen3} of 4000`);
}

if (existsSync("public/models/nav.json") && existsSync("public/models/props.json")) {
  const nav = NavGrid.fromData(JSON.parse(readFileSync("public/models/nav.json", "utf8")) as NavData);
  const instances = (JSON.parse(readFileSync("public/models/props.json", "utf8")) as { instances: Record<string, number[]> }).instances;
  const spots = screenSpots(instances, FLOOR_H);
  const per = (f: number) => spots.filter((s) => s.floor === f).length;
  check("the food courts' TVs and the cinema's menu screens are all there", per(1) >= 4 && per(2) >= 12, `floor 2: ${per(1)}, floor 3: ${per(2)}`);
  // 3 m in front (the cinema's are over its counter), or 4 m (one looks over the ticket kiosk by the stage)
  const faces = (s: ScreenSpot) => [3, 4].some((d) => nav.walkable(s.floor, s.x + Math.cos(s.heading) * d, s.y + Math.sin(s.heading) * d));
  const blind = spots.filter((s) => !faces(s));
  check("every screen faces open floor", blind.length === 0, blind.map((s) => `${s.x.toFixed(1)},${s.y.toFixed(1)}`).join(" "));
  check("the cinema's screens are on the stage, at the stand's fascia", spots.filter((s) => s.floor === 2 && s.y > 160).every((s) => Math.abs(s.z - 3.65) < 1e-6));
  // From the middle of the floor 2 food court, looking nowhere (every screen unseen): one in range, in front, comes on.
  const rand = seeded(11);
  const picks = new Set<number>();
  let none = 0;
  for (let k = 0; k < 200; k++) {
    const [px, py] = [62 + rand() * 18, 6 + rand() * 18];
    if (!nav.walkable(1, px, py)) continue;
    const i = pickScreen(spots, 1, px, py, () => true, (s) => nav.sees(1, px, py, s.x, s.y), rand);
    if (i < 0) {
      none++;
      continue;
    }
    picks.add(i);
    const s: ScreenSpot = spots[i];
    const d = Math.hypot(s.x - px, s.y - py);
    if (s.floor !== 1 || d < SCREENS.MIN_DIST || d > SCREENS.MAX_DIST || !inFront(s, px, py)) none += 1000;
  }
  check("in the food court one is always found, on the floor, in range, facing the player", none === 0, `${none} misses`);
  check("... and not always the same one", picks.size >= 3, `${picks.size} different`);
  check("a screen the player sees is never picked", pickScreen(spots, 1, 70, 15, () => false, () => true, rand) === -1);
} else console.log("skip the checks on the real mall (no public/models: npm run assets)");

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
