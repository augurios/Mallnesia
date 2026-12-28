// Security test: the cameras, the console and the lying feeds (src/engine/security.ts), on the real mall.
// Run: npm run test:security   (the placement check needs npm run assets)
import { existsSync, readFileSync } from "node:fs";
import { CAMERAS, CONSOLE, MALL_ROOM, Monitoring, SECURITY, consoleInReach, consoleOf, copyCamera, dressing, inRoom, roomDrawn, ROOM_CULL, roomPoint, roomSolids, type OfficeRoom } from "../src/engine/security.ts";
import { OFFICES, secRoomAt, secRoomFrame } from "../src/engine/offices-gen.ts";
import { PLAYER_RADIUS } from "../src/engine/walk.ts";
import { NavGrid, type NavData } from "../src/engine/nav.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};

const m = new Monitoring();
check("starts closed on the first camera", !m.active && m.index === 0);
m.next();
check("next camera", m.index === 1);
m.prev();
m.prev();
check("previous wraps around", m.index === CAMERAS.length - 1);
for (let i = 0; i < CAMERAS.length; i++) m.next();
check("a full turn comes back", m.index === CAMERAS.length - 1);

check("calm: a feed never lies", Array.from({ length: 2000 }, (_, t) => new Monitoring().shown(0.9, t)).every((i) => i === 0));
{
  const lies = (sanity: number) => {
    let n = 0;
    const total = 4000;
    for (let w = 0; w < total; w++) {
      const mm = new Monitoring();
      mm.index = w % CAMERAS.length;
      if (mm.shown(sanity, w * SECURITY.LIE_WINDOW + 1) !== mm.index) n++;
    }
    return n / total;
  };
  const mid = lies(0.3);
  const low = lies(0);
  check("lower sanity, more lies", low > mid && mid > 0, `${(mid * 100).toFixed(0)}% at 0.3, ${(low * 100).toFixed(0)}% at 0`);
  check("but never always: the truth is still there most of the time", low < 0.75);
  const mm = new Monitoring();
  const a = mm.shown(0.1, 13.2);
  check("a lie holds for its whole window", [13.3, 14, 16, 17.9].every((t) => mm.shown(0.1, t) === a));
  check("a lie is another camera, never the same index twice over", Array.from({ length: 500 }, (_, w) => {
    const q = new Monitoring();
    q.index = 2;
    const s = q.shown(0, w * SECURITY.LIE_WINDOW);
    return s >= 0 && s < CAMERAS.length;
  }).every(Boolean));
  check("static grows as sanity falls", Monitoring.glitch(1) === 0 && Monitoring.glitch(0.3) > 0.4 && Monitoring.glitch(0) === 1);
}
{
  const ex = Math.cos(CONSOLE.facing);
  const ey = Math.sin(CONSOLE.facing);
  const px = CONSOLE.x + ex * 1.4;
  const py = CONSOLE.y + ey * 1.4;
  check("the console is usable from its front, looking at it", consoleInReach(px, py, CONSOLE.floor, Math.atan2(CONSOLE.y - py, CONSOLE.x - px)));
  check("not looking at it", !consoleInReach(px, py, CONSOLE.floor, Math.atan2(py - CONSOLE.y, px - CONSOLE.x)));
  check("not from far", !consoleInReach(CONSOLE.x + ex * 4, CONSOLE.y + ey * 4, CONSOLE.floor, Math.atan2(-ey, -ex)));
  check("not from another floor", !consoleInReach(px, py, CONSOLE.floor + 1, Math.atan2(CONSOLE.y - py, CONSOLE.x - px)));
}
check("camera ids and labels are unique", new Set(CAMERAS.map((c) => c.id)).size === CAMERAS.length && new Set(CAMERAS.map((c) => c.label)).size === CAMERAS.length);
check("the cameras hang under the ceiling (3.5 m), clear of the near plane, so a feed never sees between floors", SECURITY.HEIGHT <= 3.5 - 0.3 && SECURITY.HEIGHT > 2.2);
check("cameras cover all three floors", new Set(CAMERAS.map((c) => c.floor)).size === 3);

if (existsSync("public/models/nav.json")) {
  const nav = NavGrid.fromData(JSON.parse(readFileSync("public/models/nav.json", "utf8")) as NavData);
  check("every camera hangs over open floor", CAMERAS.every((c) => nav.walkable(c.floor, c.x, c.y)), CAMERAS.filter((c) => !nav.walkable(c.floor, c.x, c.y)).map((c) => c.id).join(","));
  const reach = (c: (typeof CAMERAS)[number]) => {
    let d = 0;
    const a = (c.heading * Math.PI) / 180;
    while (d < 80 && nav.sees(c.floor, c.x, c.y, c.x + Math.cos(a) * (d + 2), c.y + Math.sin(a) * (d + 2))) d += 2;
    return d;
  };
  // c8 watches the guard's office door from close by; every other camera looks down a long view
  const office8 = CAMERAS.find((c) => c.id === "c8");
  const wide = CAMERAS.filter((c) => c !== office8);
  check("every camera but the office's looks down a long view (20 m or more)", wide.every((c) => reach(c) >= 20), wide.map((c) => `${c.id}:${reach(c)}`).join(" "));
  check(
    "the office camera sees the console through the doorway, and it is in the picture",
    !!office8 &&
      nav.sees(office8.floor, office8.x, office8.y, CONSOLE.x, CONSOLE.y + Math.sin(CONSOLE.facing) * (CONSOLE.hy + 0.2)) &&
      Math.abs(Math.atan2(Math.sin(Math.atan2(CONSOLE.y - office8.y, CONSOLE.x - office8.x) - (office8.heading * Math.PI) / 180), Math.cos(Math.atan2(CONSOLE.y - office8.y, CONSOLE.x - office8.x) - (office8.heading * Math.PI) / 180))) < (SECURITY.FOV * Math.PI) / 360,
  );
  // the desk stands against the office wall: its footprint and the floor beside and in front of it must be open
  const fx = Math.cos(CONSOLE.facing);
  const fy = Math.sin(CONSOLE.facing);
  let free = true;
  for (let along = -CONSOLE.hx - 0.3; along <= CONSOLE.hx + 0.3; along += 0.25)
    for (let out = -CONSOLE.hy + 0.05; out <= CONSOLE.hy + 0.3; out += 0.25)
      if (!nav.walkable(CONSOLE.floor, CONSOLE.x + fx * out - fy * along, CONSOLE.y + fy * out + fx * along)) free = false;
  check("the console and the floor around its front are open", free);
  check("the player's spot in front of it is open", nav.walkable(CONSOLE.floor, CONSOLE.x + Math.cos(CONSOLE.facing) * 1.4, CONSOLE.y + Math.sin(CONSOLE.facing) * 1.4));
}

// the console stands inside the guard's office on floor 3 (docs/floorplans, security_office)
const plan = JSON.parse(readFileSync(`docs/floorplans/floor${CONSOLE.floor + 1}_plan.json`, "utf8")) as { boxes: { id: string; x0: number; x1: number; y0: number; y1: number }[] };
const office = plan.boxes.find((b) => b.id === "security_office");
const inOffice = (x: number, y: number) => !!office && x > office.x0 && x < office.x1 && y > office.y0 && y < office.y1;
check(
  "the console is inside the security office, all four corners",
  [-1, 1].every((a) => [-1, 1].every((b) => inOffice(CONSOLE.x + Math.cos(CONSOLE.facing) * CONSOLE.hy * b - Math.sin(CONSOLE.facing) * CONSOLE.hx * a, CONSOLE.y + Math.sin(CONSOLE.facing) * CONSOLE.hy * b + Math.cos(CONSOLE.facing) * CONSOLE.hx * a))),
);
check("the office has its doorway on the north hall", plan.boxes.some((b) => b.id === "security_office_door" && office && b.y0 === office.y1 && b.y1 === 159));

// the dressing (security.ts `dressing`): in the guard's office and in its copies in the office level (offices-gen.ts
// `secRoomFrame`, mirrored so the doorway is on the right half), everything stays inside the room, the solid pieces
// don't overlap and leave a walkable way from the doorway to the console, and nothing hangs in the doorway
function roomProblems(r: OfficeRoom): string[] {
  const out: string[] = [];
  // plan to room frame (the room's axes are orthonormal)
  const frame = (x: number, y: number) => ({ rx: (x - r.ox) * r.ux + (y - r.oy) * r.uy, ry: (x - r.ox) * r.vx + (y - r.oy) * r.vy });
  const solids = roomSolids(r).map((b) => {
    const a = frame(b.x0, b.y0);
    const c = frame(b.x1, b.y1);
    return { rx0: Math.min(a.rx, c.rx), rx1: Math.max(a.rx, c.rx), ry0: Math.min(a.ry, c.ry), ry1: Math.max(a.ry, c.ry) };
  });
  const e = 0.01;
  solids.forEach((b, i) => {
    if (b.rx0 < -e || b.rx1 > r.W + e || b.ry0 < -e || b.ry1 > r.D + e) out.push(`solid ${i} outside the room`);
    solids.forEach((o, j) => {
      if (j > i && b.rx0 < o.rx1 - e && o.rx0 < b.rx1 - e && b.ry0 < o.ry1 - e && o.ry0 < b.ry1 - e) out.push(`solids ${i} and ${j} overlap`);
    });
  });
  for (const d of dressing(r)) {
    if (d.rx < -e || d.rx > r.W + e || d.ry < -e || d.ry > r.D + e) out.push(`${d.model} outside the room`);
    if (d.ry > r.D - 0.7 && d.rx > r.door[0] - 0.3 && d.rx < r.door[1] + 0.3) out.push(`${d.model} in the doorway`);
  }
  // flood from just inside the doorway, a body of PLAYER_RADIUS on a 0.1 m grid, to the spot the console is worked from
  const step = 0.1;
  const nx = Math.round(r.W / step);
  const ny = Math.round(r.D / step);
  const open = (i: number, j: number) => {
    const x = i * step;
    const y = j * step;
    if (x < PLAYER_RADIUS || x > r.W - PLAYER_RADIUS || y < PLAYER_RADIUS || y > r.D - PLAYER_RADIUS) return false;
    return solids.every((b) => x < b.rx0 - PLAYER_RADIUS || x > b.rx1 + PLAYER_RADIUS || y < b.ry0 - PLAYER_RADIUS || y > b.ry1 + PLAYER_RADIUS);
  };
  const seen = new Uint8Array((nx + 1) * (ny + 1));
  const start = [Math.round((r.door[0] + r.door[1]) / 2 / step), Math.round((r.D - PLAYER_RADIUS - 0.05) / step)];
  const queue = open(start[0], start[1]) ? [start] : [];
  if (!queue.length) out.push("the doorway's inside is blocked");
  for (const [i, j] of queue) seen[j * (nx + 1) + i] = 1;
  while (queue.length) {
    const [i, j] = queue.pop()!;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]])
      if (a >= 0 && b >= 0 && a <= nx && b <= ny && !seen[b * (nx + 1) + a] && open(a, b)) {
        seen[b * (nx + 1) + a] = 1;
        queue.push([a, b]);
      }
  }
  const c = consoleOf(r);
  const stand = frame(c.x + Math.cos(c.facing) * 1.4, c.y + Math.sin(c.facing) * 1.4);
  if (!seen[Math.round(stand.ry / step) * (nx + 1) + Math.round(stand.rx / step)]) out.push("the console can't be reached from the doorway");
  return out;
}
{
  const p = roomProblems(MALL_ROOM);
  check("the guard's office: the dressing fits, and the console can be reached from the doorway", p.length === 0, p.join(", "));
  const frames: OfficeRoom[] = [];
  const sides = new Set<string>();
  for (let gy = -24; gy < 24 && frames.length < 60; gy++)
    for (let gx = -24; gx < 24 && frames.length < 60; gx++) {
      const cell = secRoomAt(OFFICES.SEED, gx, gy);
      if (cell) {
        frames.push(secRoomFrame(cell));
        sides.add(cell.door);
      }
    }
  check("there are copy rooms to test, with doorways on every side", frames.length >= 20 && sides.size === 4, `${frames.length} rooms, ${[...sides].join("")}`);
  const bad = frames.map((r) => roomProblems(r)).filter((q) => q.length);
  check("every copy: the dressing fits, and the console can be reached from the doorway", bad.length === 0, bad[0]?.join(", "));
  check("every copy's doorway is on the right half (the same side as the original's)", frames.every((r) => (r.door[0] + r.door[1]) / 2 >= r.W / 2));
  check("every copy is the whole cell, square", frames.every((r) => Math.abs(r.W - (OFFICES.CELL - OFFICES.WALL)) < 1e-9 && r.D === r.W));
  check("copies come mirrored and not (the doorway side picks the frame; the models themselves are never mirrored)", new Set(frames.map((r) => Math.sign(r.ux * r.vy - r.uy * r.vx))).size === 2);
  // the copy's CAM 8 hangs outside the doorway and sees the desk through it: its line to the desk crosses the door wall
  // inside the doorway, and it is under the office level's ceiling
  const sees = frames.every((r) => {
    const cam = copyCamera(r, OFFICES.HEIGHT);
    const desk = roomPoint(r, r.W / 2, 0.56);
    const fr = (x: number, y: number) => ({ rx: (x - r.ox) * r.ux + (y - r.oy) * r.uy, ry: (x - r.ox) * r.vx + (y - r.oy) * r.vy });
    const a = fr(cam.x, cam.y);
    const b = fr(desk.x, desk.y);
    const t = (a.ry - r.D) / (a.ry - b.ry);
    const at = a.rx + (b.rx - a.rx) * t;
    return a.ry > r.D + r.wall && at > r.door[0] + 0.1 && at < r.door[1] - 0.1 && (cam.height ?? 0) < OFFICES.HEIGHT && cam.label.startsWith("CAM 8");
  });
  check("every copy's CAM 8 sees the desk through its doorway", sees);
}

// Drawing the office only when it can be seen (roomDrawn): the floor 3 room, its door at x 23 to 25 on y 158.5 to 159
{
  const r = MALL_ROOM;
  const at = (x: number, y: number, floor = r.floor) => ({ x, y, floor });
  check("in the room: drawn, shut door or not, looking anywhere", roomDrawn(r, at(21, 153), false, true) && roomDrawn(r, at(24, 158.8), false, true));
  check("in the doorway's reveal counts as in the room", inRoom(r, 24, 158.9) && !inRoom(r, 22, 158.9) && !inRoom(r, 24, 160));
  check("another floor: never drawn", !roomDrawn(r, at(21, 153, r.floor - 1), true, false) && !roomDrawn(r, at(24, 162, r.floor + 1), true, false));
  check("in the hall, doorway off screen: not drawn", !roomDrawn(r, at(24, 162), false, false));
  check("door open, doorway on screen: drawn, from far too", roomDrawn(r, at(24, 162), true, false) && roomDrawn(r, at(60, 161), true, false));
  check("door shut, doorway on screen: drawn close (the glass), not from far", roomDrawn(r, at(24.6, 161.2), true, true) && !roomDrawn(r, at(24, 159 + ROOM_CULL.PEEK + 1), true, true));
}

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
