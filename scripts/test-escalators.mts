// Escalator test: loads the built GLB and runs the game's own walking (src/engine/walk.ts) and escalator code
// (src/engine/escalators.ts) on the escalators between the atriums. Run: npm run test:escalators   (after npm run assets)
//
//   1. stopped, they are stairs: floor 1 to 3 up the up ones, and back down the down ones;
//   2. running, they carry: standing still at the foot of an up one ends on the floor above, at the top of a down one
//      on the floor below, set down on the plate past the comb;
//   3. nobody walks off them: not sideways off the steps, not off the landings into the void, not into a truss;
//   4. the mall never switches one that is being watched or that the player is at.
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { Walk, FLOOR_HEIGHT } from "../src/engine/walk.ts";
import { ESC, ESC_U, ESCALATORS, escPlan, walkAt, type Escalator } from "../src/engine/escalators-def.ts";
import { Escalators, runningWanted } from "../src/engine/escalators.ts";
import { OUT } from "./blockout/config.mts";

const SPEED = 3.2;
const DT = 1 / 60;

const buf = readFileSync(OUT);
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, "");
const player = new THREE.Vector3();
const walk = new Walk(player);
walk.load(gltf.scene);
if (!walk.ready) throw new Error(`${OUT} has no collision or ground geometry`);

let failures = 0;
const check = (ok: boolean, what: string, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `  (${detail})` : ""}`);
};

const floorOf = () => Math.min(2, Math.max(0, Math.floor((player.y + 0.6) / FLOOR_HEIGHT)));
const place = (x: number, y: number, h: number) => {
  player.set(x, h, -y);
  walk.fallSpeed = 0;
  for (let k = 0; k < 30; k++) walk.followGround(DT, floorOf());
};
const byId = (id: string) => ESCALATORS.find((e) => e.id === id)!;
const at = (e: Escalator, u: number, v = 0) => escPlan(e, u, v);

/** One frame the way the game runs it: the player's own step, the escalators' carry, collision, the ground. */
let maxDrop = 0;
function frame(esc: Escalators | null, vx: number, vy: number) {
  player.x += vx * DT;
  player.z -= vy * DT;
  walk.collide();
  const c = esc?.carry(player.x, -player.z, player.y, DT);
  if (c) {
    player.x += c[0];
    player.z -= c[1];
    walk.collide();
  }
  const before = player.y;
  walk.followGround(DT, floorOf());
  maxDrop = Math.max(maxDrop, before - player.y);
}

/** Walks toward plan (x, y). True when it gets there. */
function walkTo(x: number, y: number, maxSeconds = 20, esc: Escalators | null = null) {
  let still = 0;
  for (let t = 0; t < maxSeconds; t += DT) {
    const dx = x - player.x;
    const dy = y + player.z;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.1) return true;
    const px = player.x;
    const pz = player.z;
    const s = Math.min(SPEED, dist / DT);
    frame(esc, (dx / dist) * s, (dy / dist) * s);
    still = Math.hypot(player.x - px, player.z - pz) < s * DT * 0.2 ? still + 1 : 0;
    if (still > 40) return false;
  }
  return false;
}

// ---- 1. stopped: walked like stairs ---------------------------------------------------------------------------------
{
  maxDrop = 0;
  const up12 = byId("esc_12_up");
  const up23 = byId("esc_23_up");
  const down23 = byId("esc_23_down");
  const down12 = byId("esc_12_down");
  place(...at(up12, -1.5), 0);
  const a = walkTo(...at(up12, ESC.length + 1.2));
  check(a && Math.abs(player.y - FLOOR_HEIGHT) < 0.2, "stopped: up esc_12_up, floor 1 to 2", `y ${player.y.toFixed(2)}`);
  // each pair is a cross: 2->3 up starts right beside where 1->2 up arrives (floor 2 east landing)
  const turn = walkTo(...at(up23, -1.2));
  check(turn && Math.abs(player.y - FLOOR_HEIGHT) < 0.2, "stopped: floor 2 east landing, from 1->2 up to 2->3 up", `y ${player.y.toFixed(2)}`);
  const b = walkTo(...at(up23, ESC.length + 1.2));
  check(b && Math.abs(player.y - 2 * FLOOR_HEIGHT) < 0.2, "stopped: up esc_23_up, floor 2 to 3", `y ${player.y.toFixed(2)}`);
  // floor 3: arrived at the west end, the down one leaves from the east end (along the cross-corridor)
  walkTo(52.5, 113);
  walkTo(76.5, 113);
  walkTo(...at(down23, ESC.length + 1.2));
  const c = walkTo(...at(down23, -1.2));
  check(c && Math.abs(player.y - FLOOR_HEIGHT) < 0.2, "stopped: down esc_23_down, floor 3 to 2", `y ${player.y.toFixed(2)}`);
  // and 1->2 down leaves the floor 2 west landing, where 2->3 down arrives
  walkTo(...at(down12, ESC.length + 1.2));
  const d = walkTo(...at(down12, -1.5));
  check(d && Math.abs(player.y) < 0.2, "stopped: down esc_12_down, floor 2 to 1", `y ${player.y.toFixed(2)}`);
  check(maxDrop < 0.45, "stopped: never a fall on the way", `largest drop in one frame ${maxDrop.toFixed(2)} m`);
}

// ---- 2. running: they carry ---------------------------------------------------------------------------------------------
{
  const esc = new Escalators(() => 0.5);
  esc.mode = "on";
  const ctx = { sanity: 1, watched: () => false, near: () => false };
  for (const e of ESCALATORS) {
    maxDrop = 0;
    const up = e.run > 0;
    const startU = up ? ESC_U[0] - 0.6 : ESC_U[5] + 0.6;
    const [sx, sy] = at(e, startU);
    place(sx, sy, e.lower * FLOOR_HEIGHT + (up ? 0 : FLOOR_HEIGHT));
    // step onto the first moving step, then stand still
    walkTo(...at(e, up ? ESC_U[0] + 0.3 : ESC_U[5] - 0.3), 3, esc);
    for (let t = 0; t < 45; t += DT) {
      esc.update(DT, ctx);
      frame(esc, 0, 0);
    }
    const want = (e.lower + (up ? 1 : 0)) * FLOOR_HEIGHT;
    const v = (-player.z - e.y) * e.dir;
    const u = (player.x - e.footX) * e.dir;
    const onPlate = up ? u > ESC_U[5] && u < ESC.length : u < ESC_U[0] && u > 0;
    check(Math.abs(player.y - want - ESC.plateH) < 0.1 && onPlate && Math.abs(v) < 0.4, `running: standing on ${e.id} ends on the ${up ? "top" : "bottom"} plate`, `y ${player.y.toFixed(2)}, u ${u.toFixed(2)}, v ${v.toFixed(2)}`);
    check(maxDrop < 0.45, `running: ${e.id} never drops the rider`, `largest drop ${maxDrop.toFixed(2)} m`);
  }
  // walking up a running down escalator is hard work, but it gets you there
  const e = byId("esc_12_down");
  place(...at(e, -1.2), 0);
  esc.update(DT, ctx);
  let arrived = false;
  for (let t = 0; t < 30 && !arrived; t += DT) {
    esc.update(DT, ctx);
    const [tx, ty] = at(e, ESC.length + 1.2);
    const dx = tx - player.x;
    const dy = ty + player.z;
    const d = Math.hypot(dx, dy);
    if (d < 0.2) arrived = true;
    else frame(esc, (dx / d) * SPEED, (dy / d) * SPEED);
  }
  check(arrived && Math.abs(player.y - FLOOR_HEIGHT) < 0.2, "running: walking up a down escalator still gets there", `y ${player.y.toFixed(2)}`);
}

// ---- 3. nobody walks off them -------------------------------------------------------------------------------------------
{
  // sideways off the steps, halfway up each one, to both sides: the glass holds
  for (const e of ESCALATORS) {
    for (const side of [-1, 1]) {
      const u = (ESC_U[2] + ESC_U[3]) / 2;
      place(...at(e, u), e.lower * FLOOR_HEIGHT + walkAt(u));
      const [tx, ty] = at(e, u, side * 3);
      walkTo(tx, ty, 3);
      const v = (-player.z - e.y) * e.dir;
      check(Math.abs(v) < ESC.glassV && Math.abs(player.y - (e.lower * FLOOR_HEIGHT + walkAt(u))) < 0.3, `${e.id}: the glass holds on the ${side > 0 ? "left" : "right"}`, `v ${v.toFixed(2)}, y ${player.y.toFixed(2)}`);
    }
  }
  // off the landings into the void, straight out from each landing at every y that is not a plate level with it
  const edges: [string, number, number, number, number, number][] = [
    ["floor 2 east landing, over 1->2 down's foot", 76.5, 103.9, 66, 103.9, 1],
    ["floor 2 east landing, between the 1->2 pair", 76.5, 104.8, 66, 104.8, 1],
    ["floor 2 east landing, under 2->3 down's top", 76.5, 109.1, 66, 109.1, 1],
    ["floor 2 east landing, by the cross-corridor", 76.5, 110.3, 66, 110.3, 1],
    ["floor 2 east landing, south edge", 76.5, 102.7, 66, 102.7, 1],
    ["floor 2 west landing, over 1->2 up's foot", 52.5, 105.7, 62, 105.7, 1],
    ["floor 2 west landing, under 2->3 up's top", 52.5, 107.3, 62, 107.3, 1],
    ["floor 2 west landing, between the 2->3 pair", 52.5, 108.2, 62, 108.2, 1],
    ["floor 2 west landing, south edge", 52.5, 104.3, 52.5, 96, 1],
    ["floor 3 west landing, over 2->3 down's foot", 52.5, 109.1, 62, 109.1, 2],
    ["floor 3 west landing, over the 1->2 lane", 52.5, 104.3, 62, 104.3, 2],
    ["floor 3 east landing, over 2->3 up's foot", 76.5, 107.3, 66, 107.3, 2],
    ["floor 3 east landing, over the 1->2 lane", 76.5, 104.3, 66, 104.3, 2],
    // off an open plate's side, at its corner with the landing
    ["floor 2 east, off 1->2 up's plate to the south", 75.6, 105.3, 73.5, 103.8, 1],
    ["floor 2 west, off 1->2 down's plate to the north", 53.4, 104.3, 55.5, 105.6, 1],
    ["floor 2 west, off 2->3 down's plate to the south", 53.4, 108.7, 55.5, 107.4, 1],
    ["floor 3 west, off 2->3 up's plate to the south", 53.4, 106.9, 55.5, 105.2, 2],
    ["floor 3 west, off 2->3 up's plate to the north", 53.4, 107.7, 55.5, 109.0, 2],
    ["floor 3 east, off 2->3 down's plate to the south", 75.6, 108.7, 73.5, 107.4, 2],
  ];
  for (const [what, x0, y0, x1, y1, fl] of edges) {
    place(x0, y0, fl * FLOOR_HEIGHT);
    walkTo(x1, y1, 6);
    check(Math.abs(player.y - fl * FLOOR_HEIGHT) < 0.2, `${what}: the edge holds`, `ended at (${player.x.toFixed(1)}, ${(-player.z).toFixed(1)}) y ${player.y.toFixed(2)}`);
  }
  // floor 1: under the 2->3 pair is open atrium floor; the 1->2 trusses stop you where they are low
  place(50, 108.3, 0);
  check(walkTo(76, 108.3, 12) && Math.abs(player.y) < 0.1, "floor 1: walk under the 2->3 pair", `ended at x ${player.x.toFixed(1)}, y ${player.y.toFixed(2)}`);
  for (const x of [57, 60, 63]) {
    place(x, 100, 0);
    walkTo(x, 108, 6);
    const y = -player.z;
    check(y < 104.9 && Math.abs(player.y) < 0.1, `floor 1: the 1->2 trusses stop you at x ${x}`, `ended at y ${y.toFixed(2)}, h ${player.y.toFixed(2)}`);
  }
}

// ---- 4. the mall only switches what nobody watches ----------------------------------------------------------------------
{
  let t = 0;
  let seed = 7;
  const esc = new Escalators(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  let flipsWatched = 0;
  let flips = 0;
  const watchedId = "esc_12_up";
  const nearId = "esc_23_down";
  for (; t < 3600; t += 0.5) {
    const sanity = 0.5 + 0.5 * Math.sin(t / 400); // it wanders over the hour
    for (const f of esc.update(0.5, { sanity, watched: (e) => e.id === watchedId, near: (e) => e.id === nearId })) {
      flips++;
      if (f.e.id === watchedId || f.e.id === nearId) flipsWatched++;
    }
  }
  check(flips > 10 && flipsWatched === 0, "auto: the mall switches them, never one watched or at the player", `${flips} switches, ${flipsWatched} watched`);
  check(runningWanted(1) === 1 && runningWanted(0.3) === 3, "auto: about one runs at full sanity, three below half", `${runningWanted(1)} and ${runningWanted(0.3)}`);
  const fresh = new Escalators();
  check(fresh.states.every((s) => !s.on && s.speed === 0), "auto: all stopped when the game starts");
}

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
