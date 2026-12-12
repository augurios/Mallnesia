// Legends test: the threats' cycles (src/engine/legends.ts): what wakes each legend, the hints' leave rule, and the
// hint modes of the girl, the shadow and the watchers, run on made-up rooms. Run: npm run test:legends
import { AWAKE, Legends, OMEN, Omen, inBeam, wakes } from "../src/engine/legends.ts";
import { Apparition, pickOmenSpot } from "../src/engine/girl.ts";
import { Shadow, type PlayerSense } from "../src/engine/shadow.ts";
import { WATCH, Watchers, type WatchContext } from "../src/engine/watchers.ts";
import { NavGrid } from "../src/engine/nav.ts";
import { NOTES, HIDE_NOTES } from "../src/engine/notes.ts";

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
/** A room of 1 m cells with a solid border; `wall(i, j)` marks more solid cells. */
function arena(nx: number, ny: number, wall: (i: number, j: number) => boolean = () => false): NavGrid {
  const walk = new Uint8Array(nx * ny);
  const opaque = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const solid = i === 0 || j === 0 || i === nx - 1 || j === ny - 1 || wall(i, j);
      walk[j * nx + i] = solid ? 0 : 1;
      opaque[j * nx + i] = solid ? 1 : 0;
    }
  return new NavGrid(nx, ny, 1, [{ walk, opaque }]);
}

// --- what wakes them ---
const noteIds = [...NOTES, ...HIDE_NOTES].map((n) => n.id);
check("every legend's note exists", Object.values(AWAKE.NOTE).every((id) => noteIds.includes(id)));
check("asleep at the start", !wakes("girl", [], 0) && !wakes("watchers", [], 0) && !wakes("shadow", [], 0));
check("the girl's note wakes her", wakes("girl", [AWAKE.NOTE.girl], 0) && !wakes("watchers", [AWAKE.NOTE.girl], 0));
check("the watchers' note wakes them", wakes("watchers", [AWAKE.NOTE.watchers], 0));
check("the shadow's note alone is not enough", !wakes("shadow", [AWAKE.NOTE.shadow], AWAKE.SHADOW_GATE - 1));
check("with enough exploration it is", wakes("shadow", [AWAKE.NOTE.shadow], AWAKE.SHADOW_GATE));
check("the backup wakes each one with no note", (["watchers", "girl", "shadow"] as const).every((l) => wakes(l, [], AWAKE.BACKUP[l]) && !wakes(l, [], AWAKE.BACKUP[l] - 1)));
check("backups come in order: watchers, the girl, then the shadow", AWAKE.BACKUP.watchers < AWAKE.BACKUP.girl && AWAKE.BACKUP.girl < AWAKE.BACKUP.shadow);
{
  const l = new Legends();
  const first = l.update([AWAKE.NOTE.girl], 0);
  const again = l.update([AWAKE.NOTE.girl], 0);
  check("waking is reported once", first.join() === "girl" && again.length === 0);
  check("woken stays awake at full sanity", l.awake("girl", 1) && !l.awake("shadow", 1));
  check("below half sanity every legend is awake", l.awake("shadow", AWAKE.PANIC_BELOW - 0.01) && l.awake("watchers", AWAKE.PANIC_BELOW - 0.01));
  check("and back to hints when it recovers", !l.awake("shadow", AWAKE.PANIC_BELOW + 0.01));
  check("the walk out with the guard wakes them all", l.awake("shadow", 1, true));
  l.force = "asleep";
  check("?legends=asleep keeps even a woken one a hint", !l.awake("girl", 0.1, true));
  l.force = "awake";
  check("?legends=awake wakes all", l.awake("shadow", 1));
  const loaded = new Legends();
  loaded.load(["shadow", "bogus"]);
  check("a saved list loads (unknown ids dropped)", loaded.woken.join() === "shadow");
}

// --- a hint's leave rule ---
{
  const o = new Omen();
  check("stays while watched from afar", !o.update(0.1, 25, true, false) && !o.update(5, 24, true, false));
  check("walking toward it makes it go", o.update(0.1, 25 - OMEN.APPROACH - 0.1, true, false));
  check("lit, it goes", new Omen().update(0.1, 25, true, true));
  check("too close, it goes", new Omen().update(0.1, OMEN.NEAR - 0.5, false, false));
  check("left far behind, it goes", new Omen().update(0.1, OMEN.LEAVE_DIST + 1, false, false));
  const unseen = new Omen();
  let gone = false;
  for (let t = 0; t < OMEN.LIFETIME + 1 && !gone; t += 0.5) gone = unseen.update(0.5, 25, false, false);
  check("never found, it goes after its lifetime", gone);
  check("the beam: only its bright middle, only in reach, only when on", inBeam(true, 20, 0.1, 30) && !inBeam(true, 20, 0.6, 30) && !inBeam(true, 35, 0.1, 30) && !inBeam(false, 20, 0.1, 30));
}

// --- the girl as a hint ---
{
  const nav = arena(80, 80);
  const spot = pickOmenSpot(nav, 0, 40.5, 40.5, 0, seeded(3));
  const d = spot ? Math.hypot(spot.x - 40.5, spot.y - 40.5) : 0;
  check("her hint stands far off, out of the view", spot !== null && d >= OMEN.GIRL_DIST[0] - 0.01 && d <= OMEN.GIRL_DIST[1] + 0.01 && Math.abs(Math.atan2(spot.y - 40.5, spot.x - 40.5)) > 1, `${d.toFixed(1)} m`);
  const a = new Apparition("corridor", { x: 65, y: 40, facing: Math.PI }, seeded(1), true);
  for (let t = 0; t < 2; t += 0.1) a.update(0.1, 24.5, true);
  check("far off, she stays (past where a full apparition would leave)", !a.leaving && a.wasSeen);
  a.update(0.1, 20, true);
  check("walking toward her: she is gone", a.leaving);
  let fade = 0;
  for (; fade < 3 && !a.done; fade += 0.05) a.update(0.05, 20, false);
  check("quickly", a.done && fade <= OMEN.FADE_OUT + 0.1, `${fade.toFixed(2)} s`);
  const b = new Apparition("corridor", { x: 65, y: 40, facing: Math.PI }, seeded(1), true);
  for (let t = 0; t < 1; t += 0.1) b.update(0.1, 24.5, false);
  b.update(0.1, 24.5, true, true);
  check("the flashlight on her: she is gone", b.leaving);
  const full = new Apparition("corridor", { x: 65, y: 40, facing: Math.PI }, seeded(1));
  full.update(0.1, 10, true, true);
  check("awake, the light does not send her away", !full.leaving);
}

// --- the shadow as a hint ---
{
  const nav = arena(80, 80);
  const s = new Shadow(nav, seeded(4));
  s.awake = false;
  const me = (extra: Partial<PlayerSense> = {}): PlayerSense => ({ x: 40.5, y: 40.5, floor: 0, speed: 0, flashlightOn: false, hidden: false, ...extra });
  check("asleep, the director brings a hint", s.spawn(me()) && s.omen !== null);
  const d = s.distanceTo(me());
  check("far off, in sight", d >= OMEN.SHADOW_DIST[0] - 0.01 && d <= OMEN.SHADOW_DIST[1] + 0.01 && nav.sees(0, s.x, s.y, 40.5, 40.5), `${d.toFixed(1)} m`);
  const at = [s.x, s.y];
  const events: string[] = [];
  for (let t = 0; t < 10; t += 0.1) events.push(...s.update(0.1, me({ speed: 6.5, flashlightOn: false, seesIt: true })));
  check("it stands still, senses nothing, never hunts (running, in sight)", s.x === at[0] && s.y === at[1] && !events.includes("noticed") && s.state === "stalking");
  check("it faces the player", Math.abs(Math.atan2(40.5 - s.y, 40.5 - s.x) - s.facing) < 1e-6);
  const close = me({ x: 40.5 + (s.x - 40.5) * 0.2, y: 40.5 + (s.y - 40.5) * 0.2, seesIt: true });
  s.update(0.1, close);
  s.update(0.05, close);
  check("walking toward it: it dissolves", s.state === "stalking" && s.fade < 1);
  for (let t = 0; t < 1; t += 0.05) events.push(...s.update(0.05, me()));
  check("and is gone, fast", s.state === "absent" && events.includes("vanished") && s.omen === null);
  const lit = new Shadow(nav, seeded(5));
  lit.awake = false;
  lit.spawn(me());
  for (let t = 0; t < 2; t += 0.1) lit.update(0.1, me({ seesIt: true }));
  lit.update(0.1, me({ seesIt: true, lightsIt: true, flashlightOn: true }));
  for (let t = 0; t < 1; t += 0.05) lit.update(0.05, me({ flashlightOn: true }));
  check("the flashlight on it: gone", lit.state === "absent");
  // the real one comes out of sight: a room with a wall to hide behind
  const walled = arena(80, 80, (i, j) => i === 52 && j > 3);
  const forced = new Shadow(walled, seeded(6));
  forced.awake = false;
  check("a scripted spawn (the escort, the debug key) is the real one", forced.spawn(me(), true) && forced.omen === null);
  const woken = new Shadow(walled, seeded(7));
  check("awake, the director brings the real one", woken.spawn(me()) && woken.omen === null);
}

// --- the watchers as a hint ---
{
  const nav = arena(90, 50);
  const ctx = (over: Partial<WatchContext> = {}): WatchContext => ({ nav, px: 10.5, py: 25.5, floor: 0, sanity: 0.1, observed: () => false, ...over });
  const w = new Watchers(seeded(8));
  w.awake = false;
  let t = 0;
  for (; t < WATCH.HINT_GAP[1] + 10 && w.list.length === 0; t += 0.1) w.update(0.1, ctx());
  check("asleep, one far figure comes, even at low sanity (the runtime wakes them below half; here only the hint)", w.list.length === 1, `after ${t.toFixed(0)} s`);
  const one = w.list[0];
  const d0 = Math.hypot(one.x - 10.5, one.y - 25.5);
  check("far off", d0 >= WATCH.HINT_MIN - 1 && d0 <= WATCH.HINT_MAX + 1, `${d0.toFixed(1)} m`);
  const at = [one.x, one.y];
  let most = 0;
  for (let k = 0; k < 200; k++) {
    w.update(0.1, ctx({ observed: () => k < 100 }));
    most = Math.max(most, w.list.length);
  }
  check("it never moves, never more than one", w.list[0] === undefined || (w.list[0].x === at[0] && w.list[0].y === at[1]), `${most} at most`);
  check("never more than one", most === 1);
  const near = new Watchers(seeded(10));
  near.awake = false;
  for (let k = 0; k < (WATCH.HINT_GAP[1] + 10) * 10 && near.list.length === 0; k++) near.update(0.1, ctx());
  const h = near.list[0];
  near.update(0.1, ctx({ px: h.x + WATCH.HINT_NEAR + 1, py: h.y, observed: () => true }));
  const stayed = near.list.length === 1;
  near.update(0.1, ctx({ px: h.x + WATCH.HINT_NEAR - 1, py: h.y, observed: () => true }));
  const dissolving = near.list.length === 1 && h.fade !== undefined && !h.seen;
  for (let k = 0; k < 10; k++) near.update(0.1, ctx({ px: h.x + WATCH.HINT_NEAR - 1, py: h.y, observed: () => true }));
  check("walking up to it, even while looking at it: it dissolves, then it is gone", stayed && dissolving && near.list.length === 0);
  const life = new Watchers(seeded(9));
  life.awake = false;
  for (let k = 0; k < (WATCH.HINT_GAP[1] + WATCH.HINT_LIFE + 5) * 10; k++) life.update(0.1, ctx());
  check("unseen, it goes after a while (and another comes later)", life.list.length <= 1);
  life.awake = true;
  for (let k = 0; k < 200; k++) life.update(0.1, ctx({ sanity: 1 }));
  check("woken, they creep (at least one even at full sanity)", life.list.length >= 1);
}

if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log("legends: all checks passed");
