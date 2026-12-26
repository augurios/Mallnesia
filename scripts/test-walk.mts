// Walk test: loads the built GLB and walks a simulated player through it with the same collision and
// ground code the game runs (src/engine/walk.ts). Run: npm run test:walk   (after npm run blockout)
//
//   1. the three stair sets can be climbed from floor 1 to floor 3 (the sealed set's gate holds), and the food court
//      stairs from floor 2 to 3 (you walk under them on floor 2; the fence and the opening's rail hold);
//   2. nothing lets the player walk off an atrium edge or stair side, or into a solid block;
//   3. every placed prop (a table set) stops the player, from all four sides;
//   4. the false wall into the office level (src/engine/false-wall.ts) is drawn but never stops the player.
// The second is the check that would have caught chunked meshes losing their collision.
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { Walk, FLOOR_HEIGHT } from "../src/engine/walk.ts";
import { STAGE, STAGE_H, STAGE_FOOT } from "../src/engine/stage.ts";
import { buildProps, type PropsManifest } from "../src/engine/props.ts";
import { CELL, NX, NY, WALK, HOLE, SOLIDC, OUT } from "./blockout/config.mts";
import { plans, floors, at, kindAt } from "./blockout/grid.mts";
import { paintGrid } from "./blockout/paint.mts";
import { PIECES } from "./kit/pieces.mts";
import { FALSE_WALL, crossedFalseWall } from "../src/engine/false-wall.ts";
import { NavGrid, type NavData } from "../src/engine/nav.ts";
import { Elevators } from "../src/engine/elevators.ts";
import { resolveGarage } from "../src/engine/garage-gen.ts";

const SPEED = 3.2;
const DT = 1 / 60;

const buf = readFileSync(OUT);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(ab as ArrayBuffer, "");
const player = new THREE.Vector3();
const walk = new Walk(player);
const manifest = JSON.parse(readFileSync("public/models/props.json", "utf8")) as PropsManifest;
const props = await buildProps(manifest, async (url) => {
  const file = readFileSync(url.replace("./", "public/"));
  // textures are left out (Node has no image decoder, and walking needs only the shapes): the shop front's shutter has some
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({ name: "no_textures", loadTexture: () => Promise.resolve(null as unknown as THREE.Texture) }));
  return (await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, "")).scene;
});
walk.load(gltf.scene, props.colliders);
if (!walk.ready) throw new Error(`${OUT} has no collision or ground geometry`);
paintGrid(); // the same grid the builder emitted the GLB from

const floorOf = () => Math.min(2, Math.max(0, Math.floor((player.y + 0.6) / FLOOR_HEIGHT)));
// The shafts' doorways are open in the blockout: the elevators' own collision (elevators.ts, every door shut, as the game
// adds it after the blockout's) closes them.
const elevators = new Elevators();
const elevCollide = () => {
  const [x, y] = resolveGarage(elevators.boxes("mall", floorOf()), player.x, -player.z, 0.35);
  player.x = x;
  player.z = -y;
};
const place = (x: number, y: number, h: number) => {
  player.set(x, h, -y); // plan y is north, three.js z is -y
  walk.fallSpeed = 0;
};
const settle = () => {
  for (let k = 0; k < 30; k++) walk.followGround(DT, floorOf());
};

/** Walks toward plan point (x, y) at walking speed. Stops when it arrives, when it stops making progress, or at the time limit. */
function walkTo(x: number, y: number, maxSeconds = 20) {
  let still = 0;
  for (let t = 0; t < maxSeconds; t += DT) {
    const dx = x - player.x;
    const dz = -y - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.1) return true;
    const px = player.x;
    const pz = player.z;
    const s = Math.min(SPEED * DT, dist);
    player.x += (dx / dist) * s;
    player.z += (dz / dist) * s;
    walk.collide();
    elevCollide();
    walk.followGround(DT, floorOf());
    still = Math.hypot(player.x - px, player.z - pz) < s * 0.2 ? still + 1 : 0;
    if (still > 40) return false;
  }
  return false;
}

let failures = 0;
const check = (ok: boolean, what: string, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `  (${detail})` : ""}`);
};

// ---- 1. stairs -------------------------------------------------------------------------------------
type StairBox = { x0: number; y0: number; y1: number };
const stairs: { id: string; hall: "S" | "N"; vOff: number; sealed: boolean; tops: number; from?: number }[] = [
  { id: "a_stairs", hall: "S", vOff: 0, sealed: true, tops: 2 },
  { id: "b_stairs", hall: "N", vOff: 0, sealed: true, tops: 2 },
  { id: "b_center_stair", hall: "S", vOff: 1.5, sealed: false, tops: 2 },
  { id: "fc_stairs", hall: "S", vOff: 0, sealed: false, tops: 1, from: 1 }, // the food court stairs: floor 2 to 3 only
];
for (const s of stairs) {
  const box = plans.flatMap((p) => p.boxes).find((b) => b.id === s.id) as StairBox;
  const from = s.from ?? 0;
  // Tower frame: u from the hall end (0) toward the atrium, v east from the stair's west edge.
  const pt = (u: number, v: number): [number, number] => [box.x0 + s.vOff + v, s.hall === "S" ? box.y0 + u : box.y1 - u];
  // Hall end, up the west lane to the round landing, across, back along the east lane to the hall end.
  const lap = [pt(5.5, 1.5), pt(6.4, 1.5), pt(6.4, 4.5), pt(1.0, 4.5), pt(-1.5, 4.5)];
  const [sx, sy] = pt(-1.5, 1.5);
  place(sx, sy, from * FLOOR_HEIGHT);
  settle();
  for (let f = from + 1; f <= from + s.tops; f++) {
    const results = lap.map(([x, y]) => walkTo(x, y));
    const want = f * FLOOR_HEIGHT;
    check(results.every(Boolean) && Math.abs(player.y - want) < 0.3, `${s.id}: floor ${f} to ${f + 1}`, `ended at y ${player.y.toFixed(2)}, wanted ${want}`);
    if (f < from + s.tops) {
      // Back to the foot of the west lane for the next lap.
      walkTo(...pt(-1.5, 1.5));
    }
  }
  if (s.sealed) {
    // The way up to the future floor 4 is shut: walking up the west lane from floor 3 stops at the gate.
    place(...pt(-1.5, 1.5), 2 * FLOOR_HEIGHT);
    settle();
    walkTo(...pt(5.5, 1.5), 10);
    check(player.y < 2 * FLOOR_HEIGHT + 0.7, `${s.id}: the gate to floor 4 holds`, `reached y ${player.y.toFixed(2)}`);
  }
  if (s.id === "fc_stairs") {
    const h = from * FLOOR_HEIGHT;
    // floor 2: you walk under the landing and the second flight, from the north to the south end
    place(...pt(10.5, 4.5), h);
    settle();
    const under = walkTo(...pt(0.5, 4.5));
    check(under && Math.abs(player.y - h) < 0.02, "fc_stairs: walk under the landing and the second flight", `ended at y ${player.y.toFixed(2)}`);
    // ...but not under the first: from the west, at its high end (the fence) and its low end (its taupe side)
    for (const u of [5, 2.6]) {
      place(...pt(u, -2), h);
      settle();
      walkTo(...pt(u, 1.5), 6);
      const v = player.x - box.x0 - s.vOff;
      check(v < 0 && Math.abs(player.y - h) < 0.02, `fc_stairs: kept from under the first flight at u ${u}`, `stopped at v ${v.toFixed(2)}, y ${player.y.toFixed(2)}`);
    }
    // floor 3: the opening's rail holds, from the north and from the west
    for (const [from3, to3] of [[pt(13.5, 3), pt(6, 3)], [pt(5, -7.5), pt(5, 3)]] as const) {
      place(...from3, h + FLOOR_HEIGHT);
      settle();
      walkTo(...to3, 8);
      check(Math.abs(player.y - h - FLOOR_HEIGHT) < 0.02, `fc_stairs: the opening's rail holds (from ${from3.map((n) => n.toFixed(1)).join(", ")})`, `stopped at (${player.x.toFixed(2)}, ${(-player.z).toFixed(2)}), y ${player.y.toFixed(2)}`);
    }
  }
  if (s.id === "a_stairs") {
    // The flights down to the future lower level are shut too: walking down the east lane from floor 1 stops at
    // the bar gate on the hall-end landing.
    place(...pt(-1.5, 4.5), 0);
    settle();
    walkTo(...pt(5.5, 4.5), 10);
    const reach = -player.z - box.y0; // how far into the tower (u)
    check(player.y > -0.1 && reach < 1.5, `${s.id}: the gate down to the lower level holds`, `y ${player.y.toFixed(2)}, u ${reach.toFixed(2)}`);
  }
}

// ---- the garden pit in front of the south tower (floor 1): its rail stops you from every side ------------
{
  const pit = plans[0].polygons.find((p) => p.id === "garden_pit")!;
  const xs = pit.points.map((q) => q[0]);
  const ys = pit.points.map((q) => q[1]);
  const [px0, px1, py0, py1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const mid = (px0 + px1) / 2;
  const tries: [string, [number, number], [number, number]][] = [
    ["from the atrium (north)", [mid, py1 + 4], [mid, py0 + 2]],
    ["from the west", [px0 - 3, py0 + 3], [mid, py0 + 3]],
    ["from the east", [px1 + 3, py0 + 3], [mid, py0 + 3]],
    ["from the west kiosk spot", [px0 - 1, py0 - 2], [px0 + 3, py0 + 2]],
    ["from the east kiosk spot", [px1 + 1, py0 - 2], [px1 - 3, py0 + 2]],
  ];
  for (const [what, from, to] of tries) {
    place(from[0], from[1], 0);
    settle();
    walkTo(to[0], to[1], 10);
    const x = player.x;
    const y = -player.z;
    const inside = x > px0 && x < px1 && y > py0 && y < py1 && pit.points.length > 0;
    check(player.y > -0.1 && !inside, `garden pit: ${what}, the rail holds`, `stopped at (${x.toFixed(2)}, ${y.toFixed(2)}), y ${player.y.toFixed(2)}`);
  }
}

// ---- the false wall (src/engine/false-wall.ts): drawn on both sides, but it never stops the player; the nav grid --
// treats it as a wall (nobody walks or sees through), and walking into it from either side is what the runtime catches
{
  const { fi, x, y0, y1 } = FALSE_WALL;
  const y = (y0 + y1) / 2;
  place(x - 2, y, fi * FLOOR_HEIGHT);
  settle();
  const east = walkTo(x + 1.5, y, 5);
  check(east && player.x > x + 1, "false wall: walks through it from the hall", `stopped at x ${player.x.toFixed(2)}`);
  const west = walkTo(x - 2, y, 5);
  check(west && player.x < x - 1, "false wall: and back from the secret hallway", `stopped at x ${player.x.toFixed(2)}`);
  const faces = { east: 0, west: 0 };
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || (o.material as THREE.Material).name !== "falsewall") return;
    const n = o.geometry.attributes.normal;
    const p = o.geometry.attributes.position;
    for (let k = 0; k < n.count; k++) {
      if (Math.abs(p.getX(k) - x) > 1e-3 || p.getZ(k) > -y0 + 1e-3 || p.getZ(k) < -y1 - 1e-3) continue;
      if (n.getX(k) > 0.9) faces.east++;
      if (n.getX(k) < -0.9) faces.west++;
    }
  });
  check(faces.east > 0 && faces.west > 0, "false wall: drawn, facing both sides", `${faces.west} vertices facing the hall, ${faces.east} the secret hallway`);
  const nav = NavGrid.fromData(JSON.parse(readFileSync("public/models/nav.json", "utf8")) as NavData);
  check(!nav.sees(fi, x - 2, y, x + 2, y), "false wall: blocks sight on the nav grid");
  // straight through it is 4 m; any way round (the bathroom stub and the secret door) is far longer
  const route = nav.findPath(fi, x - 2, y, x + 2.5, y);
  let length = 0;
  route?.reduce(([ax, ay], [bx, by]) => ((length += Math.hypot(bx - ax, by - ay)), [bx, by]), [x - 2, y]);
  check(!route || length > 8, "false wall: nobody's path goes through it", route ? `the way round is ${length.toFixed(1)} m` : "no path");
  check(crossedFalseWall(fi, x - 0.5, x - 0.1, y) === 1 && crossedFalseWall(fi, x + 0.5, x + 0.1, y) === -1 && crossedFalseWall(fi, x - 0.5, x - 0.1, y0 - 0.5) === 0 && crossedFalseWall(fi - 1, x - 0.5, x - 0.1, y) === 0, "false wall: walking into it is caught, from either side, only along it and on its floor");
}

// ---- the cinema stand's stage (src/engine/stage.ts): up its steps between the queue posts, and back down ----
{
  const top = STAGE.floor * FLOOR_HEIGHT + STAGE_H;
  place(61, STAGE_FOOT - 2, STAGE.floor * FLOOR_HEIGHT);
  settle();
  const up = walkTo(61, STAGE.edge + 1.2);
  check(up && Math.abs(player.y - top) < 0.02, "cinema stage: up the steps", `ended at y ${player.y.toFixed(2)}, wanted ${top.toFixed(2)}`);
  const down = walkTo(61, STAGE_FOOT - 2);
  check(down && Math.abs(player.y - STAGE.floor * FLOOR_HEIGHT) < 0.02, "cinema stage: back down", `ended at y ${player.y.toFixed(2)}`);
  // into each cinema's hallway: at the stage's height all the way, and its doors stop you
  for (const [x0, x1, , y1] of STAGE.halls) {
    const x = (x0 + x1) / 2;
    place(x, STAGE.edge + 1, top);
    settle();
    walkTo(x, y1 + 1, 10);
    const short = y1 + player.z; // how far short of the end wall (plan y = -z)
    check(Math.abs(player.y - top) < 0.02 && short > 0.3 && short < 0.8, `cinema hallway at x ${x}: walked in, stopped at the doors`, `y ${player.y.toFixed(2)}, ${short.toFixed(2)} m short of the wall`);
  }
}

// Pieces that hang above head height (no collider): nothing to walk into.
const OVERHEAD = new Set(Object.entries(PIECES).filter(([, make]) => { const p = make(); return p.overhead || p.decal; }).map(([n]) => n)); // and decals
// Each piece's collider, built once (making a piece builds all its geometry: far too slow to do per start cell).
const COLLIDERS = Object.fromEntries(Object.entries(PIECES).map(([n, make]) => [n, make().collider]));
// A start inside a prop's collider is not a place a player can be: the push-out can go the wrong way, into the wall behind it.
const insideProp = (x: number, y: number, floorY: number) =>
  Object.entries(manifest.instances).some(([name, flat]) => {
    if (OVERHEAD.has(name)) return false; // hangs above head height, no collider
    const { hx, hz } = COLLIDERS[name];
    for (let n = 0; n < flat.length; n += 4) {
      if (Math.round(flat[n + 1] / FLOOR_HEIGHT) !== Math.round(floorY / FLOOR_HEIGHT)) continue; // same floor (a piece on the cinema stage stands higher)
      const dx = x - flat[n];
      const dz = -y - flat[n + 2];
      const c = Math.cos(flat[n + 3]);
      const sn = Math.sin(flat[n + 3]);
      // yaw turns local x to (cos, -sin). On the box's face counts as inside: a player centred exactly on a face gets no
      // push from it (walk.ts ignores a zero distance), and collision never lets a real one get there (shop front bays can
      // end on a cell centre)
      if (Math.abs(dx * c - dz * sn) <= hx + 1e-6 && Math.abs(dx * sn + dz * c) <= hz + 1e-6) return true;
    }
    return false;
  });

// A start inside a column (the towers' round columns, the elevator piers) is not a place a player can be either, and how
// far the push-out moves it depends on the order of the triangles, so the 20 cm rule below can miss it: a level ray
// that crosses a column's sides an odd number of times started inside it.
const columns: THREE.Mesh[] = [];
gltf.scene.traverse((o) => {
  const m = o as THREE.Mesh;
  if (m.isMesh && (m.material as THREE.Material).name === "column") {
    (m.material as THREE.Material).side = THREE.DoubleSide; // count both faces (collision is already built)
    columns.push(m);
  }
});
gltf.scene.updateMatrixWorld(true);
const columnRay = new THREE.Raycaster();
const insideColumn = (x: number, y: number, h: number) => {
  columnRay.set(new THREE.Vector3(x, h + 1, -y), new THREE.Vector3(1, 0, 0.013).normalize());
  return columnRay.intersectObjects(columns, false).length % 2 === 1;
};

// ---- 2. edges and solids ---------------------------------------------------------------------------
const N4: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const offending: Record<string, string[]> = { "walked off an edge": [], "walked into a solid": [] };
let tried = 0;
let skipped = 0;
for (let fi = 0; fi < 3; fi++) {
  const f = floors[fi];
  const h = fi * FLOOR_HEIGHT;
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      if (at(f, i, j) !== WALK) continue;
      const k = kindAt(f, i, j);
      if (k === "stairzone" || k === "stairzone_o" || k === "esczone") continue; // an open volume with no floor above the base (the escalators: scripts/test-escalators.mts checks their edges)
      for (const [di, dj] of N4) {
        const nc = at(f, i + di, j + dj);
        if (nc !== HOLE && nc !== SOLIDC) continue;
        if (nc === HOLE && fi === 0) continue; // floor 1 has no holes, only atrium floor
        const cx = (i + 0.5) * CELL;
        const cy = (j + 0.5) * CELL;
        if (insideProp(cx, cy, h) || insideColumn(cx, cy, h)) continue;
        tried++;
        place(cx, cy, h);
        walk.collide();
        elevCollide();
        settle();
        // Beside a wall the push-out is about 10 cm (14 in a corner). A start that is pushed 20 cm or more, or out of walkable
        // floor, was inside a pier or column stub (a cell half inside one), where a real player can't stand: skip it.
        if (Math.hypot(player.x - cx, player.z + cy) > 0.2 || at(f, Math.floor(player.x / CELL), Math.floor(-player.z / CELL)) !== WALK) {
          skipped++;
          continue;
        }
        // Three meters toward the neighbor: well past any edge the player could be standing at.
        walkTo(cx + di * 3, cy + dj * 3, 4);
        const pi = Math.floor(player.x / CELL);
        const pj = Math.floor(-player.z / CELL);
        const where = `floor ${fi + 1} cell (${cx}, ${cy}) toward ${di},${dj}`;
        if (nc === HOLE && (at(f, pi, pj) === HOLE || player.y < h - 0.6)) offending["walked off an edge"].push(where);
        if (nc === SOLIDC && at(f, pi, pj) === SOLIDC) offending["walked into a solid"].push(where);
      }
    }
}
for (const [what, list] of Object.entries(offending)) {
  check(list.length === 0, `${what}: ${list.length} of ${tried} attempts`, skipped ? `${skipped} starts skipped` : "");
  for (const w of list.slice(0, 8)) console.log(`     ${w}`);
  if (list.length > 8) console.log(`     ... and ${list.length - 8} more`);
}

// ---- 3. props --------------------------------------------------------------------------------------
const colliders = COLLIDERS;
let blocked = 0;
let propTries = 0;
const loose: string[] = [];
for (const [name, flat] of Object.entries(manifest.instances))
  for (let n = 0; n < flat.length && !OVERHEAD.has(name); n += 4) {
    const [px, py, pz] = [flat[n], flat[n + 1], flat[n + 2]];
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + 0.3; // not square to the table: also covers its corners
      const sx = px + Math.cos(a) * 2.2;
      const sz = pz + Math.sin(a) * 2.2;
      // a start that is not clear floor (a wall or pier close to the table) says nothing about the table
      if (at(floors[Math.round(py / 5)], Math.floor(sx / CELL), Math.floor(-sz / CELL)) !== WALK) continue;
      if (insideProp(sx, -sz, py)) continue; // nor does one inside another piece, or inside a deep one like the cinema counter
      propTries++;
      place(sx, -sz, py);
      settle();
      walkTo(px, -pz, 4);
      const d = Math.hypot(player.x - px, player.z - pz);
      // the player's sphere stops against the collider box: its short half side plus the radius, less a margin for corners and the turn
      // (an elevator landing's doorway is shut by the leaves just behind it, not by its collider: the body stays on the hall side)
      const stop = name.startsWith("elevator_landing") ? 0.35 - 0.15 : Math.min(colliders[name].hx, colliders[name].hz) + 0.35 - 0.15;
      if (d >= stop) blocked++;
      else loose.push(`${name} at (${px}, ${-pz}) height ${py} from side ${k}: got to ${d.toFixed(2)} m of its centre`);
    }
  }
check(propTries > 0 && blocked === propTries, `props: ${blocked} of ${propTries} approaches stopped`, `${Object.values(manifest.instances).reduce((t, f) => t + f.length / 4, 0)} instances`);
for (const w of loose.slice(0, 8)) console.log(`     ${w}`);

console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exitCode = failures ? 1 : 0;
