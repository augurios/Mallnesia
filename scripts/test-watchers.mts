// Watchers test: the stand-still-when-seen, creep-when-not behavior (src/engine/watchers.ts), in made-up rooms and
// on the real mall. Run: npm run test:watchers   (the mall check needs npm run assets)
import { existsSync, readFileSync } from "node:fs";
import { NavGrid, type NavData } from "../src/engine/nav.ts";
import { FEED, FeedWatchers, WATCH, Watchers, seatsFromProps, targetCount, watcherDrain, type FeedContext, type WatchContext } from "../src/engine/watchers.ts";
import { CAMERAS } from "../src/engine/security.ts";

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
function arena(nx: number, ny: number): NavGrid {
  const walk = new Uint8Array(nx * ny);
  const opaque = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const border = i === 0 || j === 0 || i === nx - 1 || j === ny - 1;
      walk[j * nx + i] = border ? 0 : 1;
      opaque[j * nx + i] = border ? 1 : 0;
    }
  return new NavGrid(nx, ny, 1, [{ walk, opaque }]);
}
const nav = arena(80, 40);
const ctx = (over: Partial<WatchContext> = {}): WatchContext => ({ nav, px: 10.5, py: 20.5, floor: 0, sanity: 0.1, observed: () => false, ...over });

check("drain grows as the player gets closer, like the girl's", watcherDrain(WATCH.SEEN_RANGE) === WATCH.DRAIN_FAR && Math.abs(watcherDrain(WATCH.STOP_DISTANCE) - WATCH.DRAIN_NEAR) < 1e-12 && watcherDrain(5) > watcherDrain(15) * 2);
check("one that has crept up to its stop distance costs the most", WATCH.NEAR_DIST >= WATCH.STOP_DISTANCE);
check("counts by sanity: none when calm, more as it falls", targetCount(1) === 0 && targetCount(0.7) === 1 && targetCount(0.5) === 2 && targetCount(0.3) === 3 && targetCount(0.05) === 4);

{
  const w = new Watchers(seeded(1));
  for (let t = 0; t < 30 && w.list.length === 0; t += 0.1) w.update(0.1, ctx());
  check("they appear when sanity is low, out of sight, in range", w.list.length >= 1);
  const spawned = w.list[0];
  const d = Math.hypot(spawned.x - 10.5, spawned.y - 20.5);
  check("at a distance (18 to 40 m), on the floor", d >= WATCH.SPAWN_MIN - 1 && d <= WATCH.SPAWN_MAX + 1 && spawned.floor === 0, `${d.toFixed(1)} m`);
  const calm = new Watchers(seeded(1));
  for (let t = 0; t < 120; t += 0.1) calm.update(0.1, ctx({ sanity: 1 }));
  check("awake, one at full sanity (the legend is on: legends.ts)", calm.list.length === 1);
}
{
  // unobserved: it creeps closer, and stops short of the player
  const w = new Watchers(seeded(2));
  w.list.push({ id: 1, x: 40.5, y: 20.5, floor: 0, facing: Math.PI, look: "shopper", height: 1, frozen: false, seen: false, path: [], repath: 0 });
  let minD = Infinity;
  const start = Math.hypot(40.5 - 10.5, 0);
  for (let t = 0; t < 60; t += 1 / 30) {
    w.update(1 / 30, ctx({ sanity: 0.5 })); // 2 wanted: one more will spawn too, that is fine
    minD = Math.min(minD, ...w.list.filter((x) => x.id === 1).map((x) => Math.hypot(x.x - 10.5, x.y - 20.5)));
  }
  const first = w.list.find((x) => x.id === 1)!;
  const end = Math.hypot(first.x - 10.5, first.y - 20.5);
  check("not observed: it comes closer", end < start - 15, `${start.toFixed(1)} -> ${end.toFixed(1)} m`);
  check("and stops short of the player, never touching", minD >= WATCH.STOP_DISTANCE - 0.05 && end <= WATCH.STOP_DISTANCE + 0.3, `${minD.toFixed(2)} m`);
  check("it faces the player", Math.abs(Math.sin(first.facing - Math.atan2(20.5 - first.y, 10.5 - first.x))) < 1e-6);
}
{
  // observed: frozen exactly where it was
  const w = new Watchers(seeded(3));
  w.list.push({ id: 1, x: 30.5, y: 20.5, floor: 0, facing: Math.PI, look: "jacket", height: 1, frozen: false, seen: false, path: [], repath: 0 });
  for (let t = 0; t < 20; t += 1 / 30) w.update(1 / 30, ctx({ sanity: 0.5, observed: (x) => x === 30.5 }));
  const f = w.list.find((x) => x.id === 1)!;
  check("observed: it does not move at all", f.x === 30.5 && f.y === 20.5 && f.frozen);
  check("and costs sanity while in view", f.seen && w.drain >= WATCH.DRAIN_FAR - 1e-12, `${w.drain.toFixed(4)}/s`);
  check("seen once: one first-sight jolt, not one per frame", w.takeFirstSights() === 1 && w.takeFirstSights() === 0);
  // looked at, then not: it moves again
  for (let t = 0; t < 5; t += 1 / 30) w.update(1 / 30, ctx({ sanity: 0.5 }));
  const g = w.list.find((x) => x.id === 1)!;
  check("the moment the player looks away it moves again", g.x < 30.5 - 2);
}
{
  // the flashlight on one: its head tilts over, slowly, only while lit and watched; straight again once unwatched
  const w = new Watchers(seeded(9));
  w.list.push({ id: 1, x: 30.5, y: 20.5, floor: 0, facing: Math.PI, look: "hoodie", height: 1, frozen: false, seen: false, path: [], repath: 0 });
  const watched = (lit: boolean) => ctx({ sanity: 0.5, observed: (x) => x === 30.5, lit: () => lit });
  for (let t = 0; t < 1; t += 1 / 30) w.update(1 / 30, watched(false));
  const one = w.list.find((x) => x.id === 1)!;
  check("watched but not lit: the head stays straight", (one.tilt ?? 0) === 0);
  for (let t = 0; t < WATCH.TILT_TIME / 2; t += 1 / 30) w.update(1 / 30, watched(true));
  const half = one.tilt ?? 0;
  check("in the beam: it tilts, slowly", half > 0.35 && half < 0.65, half.toFixed(2));
  for (let t = 0; t < WATCH.TILT_TIME; t += 1 / 30) w.update(1 / 30, watched(true));
  check("all the way over, and no further", one.tilt === 1);
  for (let t = 0; t < 1; t += 1 / 30) w.update(1 / 30, watched(false));
  check("the beam moved off: it stays tilted while watched", one.tilt === 1);
  w.update(1 / 30, ctx({ sanity: 0.5 }));
  check("unwatched: straight again", one.tilt === 0);
}
{
  // standing and watched: the body holds still, only the head follows the player (as far as a neck turns)
  const w = new Watchers(seeded(11));
  w.list.push({ id: 1, x: 30.5, y: 20.5, floor: 0, facing: Math.PI, look: "shopper", height: 1, frozen: false, seen: false, path: [], repath: 0 });
  const at = (px: number, py: number, seen: boolean) => ctx({ px, py, sanity: 0.5, observed: (x) => seen && x === 30.5 });
  w.update(1 / 30, at(10.5, 20.5, true));
  const s = w.list.find((x) => x.id === 1)!;
  check("watched, player ahead: facing them, head straight", s.facing === Math.PI && Math.abs(s.headTurn ?? 0) < 1e-6);
  w.update(1 / 30, at(25.5, 15.5, true)); // the player walks round to its side (45 degrees off)
  check("the player moves: the body stays put", s.facing === Math.PI);
  check("and the head follows them", Math.abs((s.headTurn ?? 0) - Math.PI / 4) < 1e-6, (s.headTurn ?? 0).toFixed(3));
  w.update(1 / 30, at(35.5, 15.5, true)); // behind its shoulder: further than a neck turns
  check("no further than a neck turns", Math.abs(Math.abs(s.headTurn ?? 0) - WATCH.HEAD_TURN) < 1e-6);
  w.update(1 / 30, at(35.5, 15.5, false));
  const toPlayer = Math.atan2(15.5 - s.y, 35.5 - s.x);
  check("unwatched: it turns to face the player whole", Math.abs(Math.sin(s.facing - toPlayer)) < 1e-6 && s.headTurn === 0);
}
{
  // the alternating gaze: a player who keeps glancing never lets one reach them faster than the unobserved time allows
  const w = new Watchers(seeded(4));
  w.list.push({ id: 1, x: 50.5, y: 20.5, floor: 0, facing: Math.PI, look: "hoodie", height: 1, frozen: false, seen: false, path: [], repath: 0 });
  let moved = 0;
  let last = 50.5;
  for (let t = 0; t < 20; t += 1 / 30) {
    const watching = Math.floor(t) % 2 === 0; // looks for 1 s, away for 1 s
    w.update(1 / 30, ctx({ sanity: 0.5, observed: (x) => watching && x > 0 }));
    const cur = w.list.find((x) => x.id === 1)!.x;
    if (watching && cur !== last) moved += Math.abs(cur - last);
    last = cur;
  }
  check("while watched it never moves, even when the gaze keeps coming and going", moved < 1e-9);
}
{
  // sanity recovers: the extras go (when unseen), changing floor takes them away
  const w = new Watchers(seeded(5));
  for (let t = 0; t < 120; t += 0.1) w.update(0.1, ctx({ sanity: 0.1 }));
  const many = w.list.length;
  for (let t = 0; t < 5; t += 0.1) w.update(0.1, ctx({ sanity: 1 }));
  check("they leave when sanity recovers, down to one", many >= 3 && w.list.length === 1, `${many} -> ${w.list.length}`);
  for (let t = 0; t < 60; t += 0.1) w.update(0.1, ctx({ sanity: 0.1 }));
  const before = w.list.length;
  w.update(0.1, ctx({ sanity: 0.1, floor: 1 }));
  check("a floor change takes them away", before > 0 && w.list.every((x) => x.floor === 1));
  const off = new Watchers(seeded(6));
  off.enabled = false;
  for (let t = 0; t < 60; t += 0.1) off.update(0.1, ctx());
  check("disabled: none", off.list.length === 0);
}

if (existsSync("public/models/nav.json")) {
  const real = NavGrid.fromData(JSON.parse(readFileSync("public/models/nav.json", "utf8")) as NavData);
  const w = new Watchers(seeded(9));
  const c: WatchContext = { nav: real, px: 62.5, py: 20.5, floor: 1, sanity: 0.1, observed: () => false };
  for (let t = 0; t < 40; t += 0.1) w.update(0.1, c);
  check("on the real mall they appear", w.list.length >= 1, `${w.list.length}`);
  check("on walkable floor", w.list.every((x) => real.walkable(1, x.x, x.y)));
  const before = w.list.map((x) => Math.hypot(x.x - c.px, x.y - c.py));
  for (let t = 0; t < 120; t += 1 / 30) w.update(1 / 30, c);
  const after = w.list.map((x) => Math.hypot(x.x - c.px, x.y - c.py));
  // on average (one may already stand at the stop distance after the first 40 s: then it cannot come closer)
  const mean = (d: number[]) => d.reduce((a, q) => a + q, 0) / d.length;
  check("and they close in, never within the stop distance", after.every((d) => d >= WATCH.STOP_DISTANCE - 0.1) && mean(after) < mean(before), `mean ${mean(before).toFixed(1)} -> ${mean(after).toFixed(1)} m, closest ${Math.min(...after).toFixed(1)} m`);
  check("still on walkable floor after walking", w.list.every((x) => real.walkable(1, x.x, x.y)));
}

{
  // seats from the props: a table set's four chairs face its middle; a bench's three places face away from its wall
  const seats = seatsFromProps({ table_set: [10, 5, -20, 0.3], bench_red: [30, 0, -5, Math.PI / 2] }, 5);
  const chairs = seats.filter((s) => s.floor === 1);
  check("a table set gives four seats, on its floor", chairs.length === 4 && chairs.every((s) => Math.abs(s.height - 0.45) < 1e-9));
  check("each chair faces the table", chairs.every((s) => Math.cos(s.heading - Math.atan2(20 - s.y, 10 - s.x)) > 0.9), chairs.map((s) => `${s.x.toFixed(2)},${s.y.toFixed(2)}`).join(" "));
  check("all within a meter of the table's middle", chairs.every((s) => Math.hypot(s.x - 10, s.y - 20) < 1));
  const bench = seats.filter((s) => s.floor === 0);
  // bench yaw PI/2 turns its +x (facing) to world -z, plan +y
  check("a bench gives three seats facing out", bench.length === 3 && bench.every((s) => Math.abs(Math.sin(s.heading) - 1) < 1e-6), bench.map((s) => s.heading.toFixed(2)).join(" "));

  // seated: never walks; changes seats only while unobserved, toward the player, never closer than HOP_MIN
  const row = Array.from({ length: 12 }, (_, k) => ({ x: 14.5 + k * 4, y: 20.5, floor: 0, heading: Math.PI, height: 0.45 }));
  const w = new Watchers(seeded(4));
  w.seats = row;
  const sitter = w.sit(row[row.length - 1]);
  const at0 = [sitter.x, sitter.y];
  for (let t = 0; t < 20; t += 1 / 30) w.update(1 / 30, ctx({ sanity: 1, observed: () => true }));
  check("seated and watched: it never moves", sitter.x === at0[0] && sitter.y === at0[1] && sitter.frozen);
  check("its head turns toward the player, its body stays with the seat", sitter.facing === Math.PI && Math.abs(sitter.headTurn ?? 1) < 1e-6);
  const visits = new Set<number>();
  let minD = Infinity;
  for (let t = 0; t < 60; t += 1 / 30) {
    const before = sitter.x;
    w.update(1 / 30, ctx({ sanity: 1 }));
    if (sitter.x !== before) visits.add(sitter.x);
    minD = Math.min(minD, Math.hypot(sitter.x - 10.5, sitter.y - 20.5));
  }
  check("unwatched: it changes seats, several times in a minute", visits.size >= 4, `${visits.size} seats`);
  check("always on a seat", row.some((s) => s === sitter.seat && s.x === sitter.x));
  check("and never closer than the hop minimum", minD >= WATCH.HOP_MIN - 1e-6, `${minD.toFixed(1)} m`);
  check("it ends up nearer the player than it started", Math.hypot(sitter.x - 10.5, 0) < Math.hypot(at0[0] - 10.5, 0) - 10, `${(at0[0] - 10.5).toFixed(0)} -> ${(sitter.x - 10.5).toFixed(0)} m`);
  const two = new Watchers(seeded(5));
  two.seats = row.slice(0, 3);
  const a1 = two.sit(row[1]);
  const a2 = two.sit(row[2]);
  for (let t = 0; t < 30; t += 1 / 30) two.update(1 / 30, ctx({ sanity: 1 }));
  check("two never share a seat", a1.seat !== a2.seat);
  // natural spawns: with seats around, some of them sit
  const many = new Watchers(seeded(6));
  many.seats = Array.from({ length: 40 }, (_, k) => ({ x: 30.5 + (k % 10) * 4, y: 6.5 + Math.floor(k / 10) * 9, floor: 0, heading: 0, height: 0.45 }));
  let seated = 0;
  let standing = 0;
  for (let run = 0; run < 30; run++) {
    many.clear();
    for (let t = 0; t < 30 && many.list.length === 0; t += 0.1) many.update(0.1, ctx({ sanity: 0.7 }));
    if (many.list[0]?.seat) seated++;
    else if (many.list[0]) standing++;
  }
  check("some new ones sit, most stand", seated >= 4 && standing >= seated, `${seated} sat, ${standing} stood`);
}

// the security feeds: a couple on random cameras, never piled up, frozen while their feed is on screen
if (existsSync("public/models/nav.json")) {
  const real = NavGrid.fromData(JSON.parse(readFileSync("public/models/nav.json", "utf8")) as NavData);
  const f = new FeedWatchers(seeded(21));
  const c: FeedContext = { nav: real, cameras: CAMERAS, shown: 0, sanity: 0 };
  let most = 0;
  const camsUsed = new Set<number>();
  let inView = true;
  for (let t = 0; t < 240; t += 0.1) {
    c.shown = Math.floor(t / 7) % CAMERAS.length; // the player flicks through the cameras
    f.update(0.1, c);
    most = Math.max(most, f.list.length);
    for (const w of f.list) {
      const ci = f.cameraOf(w)!;
      camsUsed.add(ci);
      const cam = CAMERAS[ci];
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(w.y - cam.y, w.x - cam.x) - (cam.heading * Math.PI) / 180), Math.cos(Math.atan2(w.y - cam.y, w.x - cam.x) - (cam.heading * Math.PI) / 180)));
      if (w.floor !== cam.floor || !real.walkable(w.floor, w.x, w.y) || !real.sees(cam.floor, cam.x, cam.y, w.x, w.y) || off > FEED.CONE + 1e-6 || Math.hypot(w.x - cam.x, w.y - cam.y) < FEED.CLOSEST - 0.01) inView = false;
    }
  }
  check("feeds: at low sanity a couple appear, never more than two", most >= 1 && most <= FEED.MAX, `${most}`);
  check("feeds: each stands in its camera's view, on open floor, not too close to the lens", inView);
  check("feeds: they turn up on different cameras over time", camsUsed.size >= 3, `${camsUsed.size} cameras`);
  check("feeds: two never share a camera", new Set(f.list.map((w) => f.cameraOf(w))).size === f.list.length);
  // frozen while its feed is on screen
  const w0 = f.list[0];
  if (w0) {
    c.shown = f.cameraOf(w0)!;
    const at = [w0.x, w0.y];
    for (let t = 0; t < 60; t += 0.1) f.update(0.1, c);
    check("feeds: on screen it never moves, and it costs sanity", w0.x === at[0] && w0.y === at[1] && w0.frozen && f.drain >= WATCH.FEED_DRAIN - 1e-12);
  }
  const calm = new FeedWatchers(seeded(3));
  for (let t = 0; t < 60; t += 0.1) calm.update(0.1, { ...c, sanity: 1 });
  check("feeds: none when calm", calm.list.length === 0);
  f.clear();
  check("feeds: cleared when the player leaves the console", f.list.length === 0);
}

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
