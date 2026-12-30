// The cleaning storeroom on floor 1 (decided by Augusto, 2026-12-29; dressing approved the same day): one kit piece,
// `closet_room`, that dresses the whole 2.5 x 2 m room in its own frame (src/engine/closet.ts, CLOSET: the room's
// middle; local x east, z south, y up). Placed by the SE bathrooms' fixtures (docs/floorplans/baths.json).
//
//   south wall (z = +1): two steel shelving units (Poly Haven) stocked with cleaning products, boxes, paper towels,
//                        bin-bag rolls, rags and rubber boots; the mop sink in the corner, its faucet, splash plate and
//                        hose on the wall
//   floor:               the yellow mop bucket with its wringer, the mop standing in its grey water
//   east wall (x = +1.25): the cleaning cart, its yellow bag, bottles and rolls on its shelves
//   west wall (x = -1.25): a broom rail (a wooden broom clipped to it), a push broom and a dustpan leaning on the wall,
//                        the plunger, and the night cleaner's log on its clipboard on a nail (the `limpieza` note)
//
// The doorway is in the north wall, x -0.75 to 0.25; the door swings in along the west wall, so the north-west corner
// stays clear. The shelves, bottles, boxes, boots, brooms, dustpan, plunger and clipboard are CC0 Poly Haven models
// (imported by ./import-polyhaven.mts into ./polyhaven/, Spanish labels painted on); the sink, bucket, mop and cart are
// modeled here. Collision is one box per thing that stands on the floor (`solids`).

import { Geo, type V3, addTo } from "../blockout/geo.mts";
import { band, boltHead, cap, loft, oriented, placed, roundedLoop, softBox, tubePath, turned as lathe } from "./soft.mts";
import { importedGeo } from "./imported.mts";
import type { Piece } from "./pieces.mts";
import { CLOSET_LOG } from "../../src/engine/closet.ts";
import { closetLogSvg } from "./closet-papers.mts";

// ---- helpers ---------------------------------------------------------------------------------------------------

const part = (piece: Piece, material: string, g: Geo) => {
  addTo((piece.parts[material] ??= new Geo()), g);
  if (piece.coarse) addTo((piece.coarse[material] ??= new Geo()), g);
};
/** A small detail: drawn near, left out of the far version (the piece has `coarse`). */
const fine = (piece: Piece, material: string, g: Geo) => addTo((piece.parts[material] ??= new Geo()), g);
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const SMALL = { r: 0.008, e: 0.006, steps: 1, corner: 2 };
const TINY = { r: 0.003, e: 0.003, steps: 1, corner: 1 };
/** oriented() mirrors what it turns: wind the triangles back (as pieces.mts's orient). */
function orient(g: Geo, n: V3, at: V3): Geo {
  const out = oriented(g, n, at);
  for (let i = 0; i < out.idx.length; i += 3) [out.idx[i + 1], out.idx[i + 2]] = [out.idx[i + 2], out.idx[i + 1]];
  return out;
}
/** The surface turned inside out (an inner wall built with band(), which faces away from the middle). */
function flipped(g: Geo): Geo {
  const out = new Geo();
  out.pos.push(...g.pos);
  out.nrm.push(...g.nrm.map((v) => -v));
  for (let i = 0; i < g.idx.length; i += 3) out.idx.push(g.idx[i], g.idx[i + 2], g.idx[i + 1]);
  if (g.uv) out.uv = g.uv.slice();
  return out;
}
type M3 = [number, number, number, number, number, number, number, number, number];
const mul = (a: M3, b: M3): M3 => {
  const o = new Array(9).fill(0) as M3;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return o;
};
const rotX = (a: number): M3 => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
const rotY = (a: number): M3 => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
const rotZ = (a: number): M3 => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
/** A copy of g turned by the rotation m (positions and normals; its texture coordinates kept), then moved by t. */
function xf(g: Geo, m: M3, t: V3): Geo {
  const out = new Geo();
  const ap = (p: number[], i: number, move: boolean) => {
    const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
    return [m[0] * x + m[1] * y + m[2] * z + (move ? t[0] : 0), m[3] * x + m[4] * y + m[5] * z + (move ? t[1] : 0), m[6] * x + m[7] * y + m[8] * z + (move ? t[2] : 0)];
  };
  for (let i = 0; i < g.pos.length; i += 3) {
    out.pos.push(...ap(g.pos, i, true));
    out.nrm.push(...ap(g.nrm, i, false));
  }
  out.idx.push(...g.idx);
  if (g.uv) out.uv = g.uv.slice();
  return out;
}
/** Adds a copy of an imported model to its textured part (one part per source file). */
function put(piece: Piece, name: string, src: Geo, m: M3, t: V3) {
  piece.textured![name] = `${PH}/${name}.glb`;
  addTo((piece.parts[name] ??= new Geo()), xf(src, m, t));
}

// ---- the imported models ---------------------------------------------------------------------------------------

const PH = "scripts/kit/polyhaven";
const FILES = ["closet_shelves", "bleach_bottle", "spray_cleaner", "cleaner_bottle", "cleaner_5l", "gallon_bottle", "drain_cleaner", "broom_plastic", "broom_plastic_bristles", "broom_wood", "broom_wood_bristles", "dustpan", "plunger", "rubber_boots", "cardboard_box", "clipboard"] as const;
const SRC = Object.fromEntries(await Promise.all(FILES.map(async (f) => [f, await importedGeo(`${PH}/${f}.glb`)] as const))) as Record<(typeof FILES)[number], Geo>;
const I: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** The shelving unit's shelf tops (closet_shelves.glb: 0.59 wide, 0.5 deep, 2.14 tall), and its half sizes. */
const SHELF_Y = [0.13, 0.64, 1.15, 1.65, 2.14];
const SH = { hx: 0.297, hz: 0.251, h: 2.14 };

// ---- the room ----------------------------------------------------------------------------------------------------

/** Inner half sizes of the room (x along the east-west walls, z north-south). */
const R = { hx: 1.25, hz: 1.0 };

function closetRoom(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: R.hx - 0.05, hz: R.hz - 0.05, h: 2.2 }, radius: 0.45, textured: {}, coarse: {}, draw: 16, solids: [], navSolids: true };
  const solid = (x0: number, x1: number, z0: number, z1: number, h: number) => piece.solids!.push({ x0, x1, z0, z1, h });
  const r = rng(29);

  // the shelving: two units against the south wall, their fronts facing north (-z), stocked
  const shelfZ = R.hz - SH.hz - 0.005;
  const units = [-0.9, -0.25];
  for (const x of units) {
    put(piece, "closet_shelves", SRC.closet_shelves, I, [x, 0, shelfZ]);
    solid(x - SH.hx, x + SH.hx, shelfZ - SH.hz, R.hz, SH.h);
  }
  const at = (u: number, k: number, dx: number, dz = 0): V3 => [units[u] + dx, SHELF_Y[k] + 0.002, shelfZ + dz];
  // the west unit: bottles in rows, a box on its upper shelf, the jugs at the foot
  for (const [dx, dz, yaw] of [[-0.21, -0.06, 0.2], [-0.11, 0.05, -0.15], [-0.01, -0.08, 0.05]] as const) put(piece, "bleach_bottle", SRC.bleach_bottle, rotY(Math.PI + yaw), at(0, 2, dx, dz));
  for (const [dx, dz, yaw] of [[0.12, -0.05, 0.4], [0.23, 0.07, -0.3]] as const) put(piece, "spray_cleaner", SRC.spray_cleaner, rotY(Math.PI / 2 + yaw), at(0, 2, dx, dz));
  for (const [dx, dz, yaw] of [[-0.19, -0.07, 0.1], [-0.06, 0.04, -0.25]] as const) put(piece, "cleaner_bottle", SRC.cleaner_bottle, rotY(Math.PI + yaw), at(0, 1, dx, dz));
  for (const [dx, dz, yaw] of [[0.13, -0.08, 0.15], [0.17, 0.08, -0.4]] as const) put(piece, "drain_cleaner", SRC.drain_cleaner, rotY(Math.PI + yaw), at(0, 1, dx, dz));
  put(piece, "cardboard_box", SRC.cardboard_box, rotY(Math.PI / 2 + 0.04), at(0, 3, 0, -0.03));
  for (const [dx, yaw] of [[-0.14, 0.1], [0.12, -0.2]] as const) put(piece, "cleaner_5l", SRC.cleaner_5l, rotY(Math.PI + yaw), at(0, 0, dx, -0.04));
  // the east unit: a box on top, paper towels, bin-bag rolls and rags, the gallons, the boots on the bottom shelf
  put(piece, "cardboard_box", SRC.cardboard_box, rotY(Math.PI / 2 - 0.06), at(1, 4, 0.01, 0.0));
  for (const [dx, dz] of [[-0.13, -0.04], [0.13, 0.02]] as const) paperTowels(piece, at(1, 3, dx, dz));
  for (const [dz, dy] of [[-0.12, 0], [-0.01, 0], [-0.065, 0.1]] as const) binBags(piece, [units[1] - 0.12, SHELF_Y[2] + 0.002 + 0.05 + dy, shelfZ + dz]);
  rags(piece, at(1, 2, 0.15, -0.02), r);
  for (const [dx, dz, yaw] of [[-0.18, -0.05, 0.3], [-0.03, 0.06, -0.1]] as const) put(piece, "gallon_bottle", SRC.gallon_bottle, rotY(Math.PI + yaw), at(1, 1, dx, dz));
  put(piece, "cleaner_5l", SRC.cleaner_5l, rotY(Math.PI - 0.25), at(1, 1, 0.16, -0.03));
  // the boots stand at the shelf's front, toes out (their file has them side by side at x 0.3, toes toward -z)
  put(piece, "rubber_boots", SRC.rubber_boots, rotY(0.1), [units[1] - 0.3 * Math.cos(0.1), SHELF_Y[0] + 0.002, shelfZ - 0.04]);

  // the mop sink, in the south-east corner, against the south wall
  mopSink(piece, [0.83, 0, R.hz]);
  solid(0.55, 1.11, R.hz - 0.58, R.hz, 0.3);
  // the bucket, between the shelves and the sink, the mop in it
  mopBucket(piece, [0.27, 0, 0.52], -0.12);
  solid(0.27 - 0.24, 0.27 + 0.24, 0.52 - 0.19, 0.52 + 0.19, 0.6);
  // the cart along the east wall
  cart(piece, [R.hx - 0.25, 0, -0.36]);
  solid(R.hx - 0.5, R.hx, -0.89, 0.17, 1.0);
  // the west wall: the rail, the brooms, the dustpan, the plunger, the log
  brooms(piece);
  solid(-R.hx, -R.hx + 0.6, -0.26, 0.46, 1.2);
  theLog(piece);
  // the far version (past the props' LOD distance, seen only through the doorway): the shelving, the boxes, the paper
  // towels' and the modeled things' coarse shapes; the small stock goes
  piece.far = { ...piece.coarse!, closet_shelves: piece.parts.closet_shelves, cardboard_box: piece.parts.cardboard_box };
  piece.coarse = undefined;
  return piece;
}

// ---- stock -------------------------------------------------------------------------------------------------------

/** A jumbo roll of paper towel standing on its end, its cardboard core showing, the end sheet hanging loose. */
function paperTowels(piece: Piece, [x, y, z]: V3) {
  const h = 0.25;
  const R0 = 0.115;
  part(piece, "cloth_white", lathe(x, z, [[0.03, y], [R0 - 0.006, y], [R0, y + 0.006], [R0, y + h - 0.006], [R0 - 0.006, y + h], [0.03, y + h]], 20));
  fine(piece, "cream", lathe(x, z, [[0.024, y + h + 0.001], [0.03, y + h + 0.001], [0.03, y - 0.001], [0.024, y - 0.001]], 14));
  // the tail: a sheet hanging down the side
  const tail = new Geo();
  const n: V3 = [1, 0, 0];
  tail.quadN([x + R0 + 0.001, y + h - 0.01, z - 0.05], [x + R0 + 0.001, y + h - 0.01, z + 0.05], [x + R0 + 0.012, y + h - 0.16, z + 0.05], [x + R0 + 0.012, y + h - 0.16, z - 0.05], n, n, n, n);
  fine(piece, "cloth_white", tail);
}
/** A roll of black bin bags lying on its side along z. */
function binBags(piece: Piece, [x, y, z]: V3) {
  const g = lathe(0, 0, [[0.012, -0.15], [0.045, -0.15], [0.05, -0.145], [0.05, 0.145], [0.045, 0.15], [0.012, 0.15]], 14);
  part(piece, "cloth_black", xf(g, rotX(Math.PI / 2), [x, y, z]));
}
/** A stack of folded cleaning rags, a little untidy. */
function rags(piece: Piece, [x, y, z]: V3, r: () => number) {
  const colours = ["cloth_blue", "cloth_white", "cloth_blue", "cloth_khaki"];
  for (let k = 0; k < 4; k++) {
    const g = softBox(-0.1, 0.1, 0, 0.022, -0.075, 0.075, { r: 0.012, e: 0.008, steps: 2, corner: 2 });
    part(piece, colours[k], placed(g, (r() - 0.5) * 0.4, x + (r() - 0.5) * 0.02, y + k * 0.022, z + (r() - 0.5) * 0.02));
  }
}

// ---- the mop sink ----------------------------------------------------------------------------------------------

/** A floor mop sink of cast stone with a raised rim, its drain, a brushed splash plate on the wall, the service faucet
 *  (two cross-handled valves, a spout with a hose thread and a pail hook) and a red hose hanging from it into the basin.
 *  `at`: the middle of its back edge, on the wall. Faces -z (into the room). */
function mopSink(piece: Piece, [x, , zw]: V3) {
  const hx = 0.28;
  const hz = 0.29;
  const cz = zw - hz;
  const H = 0.28;
  const RIM = 0.05;
  // outer wall up to the rim, rounded over
  part(piece, "basin_stone", band(x, cz, hx, hz, 0.06, [[-0.006, 0], [0, 0.012], [0, H - 0.02], [-0.008, H - 0.002], [-0.02, H + 0.006], [-RIM + 0.012, H + 0.006], [-RIM + 0.002, H - 0.004]]));
  // the inner wall, down to the basin's floor, sloping a little toward the drain
  part(piece, "basin_stone", flipped(band(x, cz, hx - RIM, hz - RIM, 0.04, [[0, H - 0.004], [-0.004, H - 0.03], [-0.012, 0.09], [-0.03, 0.065]])));
  const floorRing = roundedLoop(x, cz, hx - RIM - 0.03, hz - RIM - 0.03, 0.03, 3).map(([px, pz]): V3 => [px, 0.065, pz]);
  part(piece, "basin_stone", cap(floorRing, [0, 1, 0], [x, 0.058, cz]));
  // the drain: a brushed grate in a ring, dark below
  fine(piece, "brushed", lathe(x, cz, [[0, 0.06], [0.05, 0.06], [0.052, 0.066], [0.044, 0.068], [0, 0.064]], 18));
  for (let k = -2; k <= 2; k++) fine(piece, "interior", softBox(x - 0.035, x + 0.035, 0.0665, 0.0675, cz + k * 0.014 - 0.003, cz + k * 0.014 + 0.003, TINY));
  // grime: a dark tide line inside, and a little dirty water at the bottom
  fine(piece, "water_dirty", cap(roundedLoop(x, cz, hx - RIM - 0.045, hz - RIM - 0.045, 0.03, 3).map(([px, pz]): V3 => [px, 0.071, pz]), [0, 1, 0], [x, 0.071, cz]));
  // the splash plate on the wall behind and to the sides, screwed on
  const wz = zw - 0.002;
  part(piece, "brushed", softBox(x - hx - 0.02, x + hx + 0.02, H - 0.02, 1.02, wz - 0.002, wz, { r: 0.004, e: 0.0015, steps: 1, corner: 2 }));
  for (const sx of [-1, 1]) for (const yy of [H + 0.03, 0.62, 0.98]) fine(piece, "brushed", orient(boltHead(0.004, false), [0, 0, -1], [x + sx * (hx - 0.005), yy, wz - 0.002]));
  // the faucet: two valve bodies out from the wall, joined by a bar, the spout from its middle
  const fy = 0.86;
  const fz = wz - 0.002;
  for (const sx of [-1, 1]) {
    const vx = x + sx * 0.1;
    fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.032, 0], [0.032, 0.004], [0.02, 0.01], [0, 0.01]], 14), [0, 0, -1], [vx, fy, fz]));
    part(piece, "chrome", tubePath([[vx, fy, fz], [vx, fy, fz - 0.06]], 0.013, 0.013, 10, 1));
    part(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.02, 0], [0.022, 0.03], [0.016, 0.05], [0, 0.05]], 12), [0, 1, 0], [vx, fy, fz - 0.07]));
    // the cross handle on top, its four arms, a red or blue button
    const hy = fy + 0.05;
    for (let a = 0; a < 4; a++) {
      const ang = (a * Math.PI) / 2 + 0.3 * sx;
      fine(piece, "chrome", tubePath([[vx, hy + 0.012, fz - 0.07], [vx + Math.cos(ang) * 0.04, hy + 0.016, fz - 0.07 + Math.sin(ang) * 0.04]], 0.005, 0.0065, 6, 2));
    }
    fine(piece, sx < 0 ? "pvc_red" : "pvc_blue", lathe(vx, fz - 0.07, [[0, hy + 0.012], [0.01, hy + 0.012], [0.009, hy + 0.024], [0, hy + 0.026]], 10));
  }
  part(piece, "chrome", tubePath([[x - 0.1, fy, fz - 0.07], [x + 0.1, fy, fz - 0.07]], 0.014, 0.014, 10, 2));
  const spout: V3[] = [[x, fy, fz - 0.07], [x, fy - 0.01, fz - 0.14], [x, fy - 0.06, fz - 0.18], [x, fy - 0.13, fz - 0.19]];
  part(piece, "chrome", tubePath(spout, 0.012, 0.011, 10, 4));
  part(piece, "brushed", lathe(x, fz - 0.19, [[0.012, fy - 0.13], [0.016, fy - 0.13], [0.016, fy - 0.165], [0.012, fy - 0.165]], 12)); // the hose thread
  // the vacuum breaker on the spout, and the pail hook below it
  fine(piece, "chrome", lathe(x, fz - 0.14, [[0, fy], [0.016, fy], [0.016, fy + 0.04], [0.01, fy + 0.05], [0, fy + 0.05]], 12));
  fine(piece, "chrome", tubePath([[x, fy - 0.03, fz - 0.17], [x, fy - 0.05, fz - 0.23], [x, fy - 0.02, fz - 0.25]], 0.004, 0.004, 6, 3));
  // the hose: from the thread, a loop down over the rim and into the basin
  const hose: V3[] = [[x, fy - 0.165, fz - 0.19], [x + 0.02, fy - 0.35, fz - 0.22], [x + 0.1, H + 0.04, fz - 0.33], [x + 0.18, H + 0.02, fz - 0.42], [x + 0.12, 0.16, fz - 0.4], [x + 0.02, 0.09, fz - 0.34], [x - 0.08, 0.085, fz - 0.26], [x - 0.12, 0.09, fz - 0.16]];
  part(piece, "pvc_red", tubePath(hose, 0.011, 0.011, 8, 6));
  // a scrubbing brush left on the rim
  const bx = x - hx + 0.06;
  const by = H + 0.006;
  const bz = cz - hz + 0.1;
  part(piece, "wood_light", placed(softBox(-0.07, 0.07, 0, 0.03, -0.03, 0.03, SMALL), 0.5, bx, by + 0.02, bz));
  fine(piece, "cream", placed(softBox(-0.065, 0.065, 0, 0.02, -0.026, 0.026, TINY), 0.5, bx, by, bz));
}

// ---- the mop bucket --------------------------------------------------------------------------------------------

/** A yellow mop bucket on castors with a side-press wringer, half full of grey water, the mop standing in it. Its long
 *  axis along x, the wringer at +x. `turn` about y. */
function mopBucket(piece: Piece, at: V3, turn: number) {
  const g: Record<string, Geo> = {};
  const add = (m: string, x: Geo, isFine = false) => addTo((g[`${isFine ? "f:" : ""}${m}`] ??= new Geo()), x);
  const hx = 0.2;
  const hz = 0.15;
  const y0 = 0.08;
  const H = 0.4;
  // the tub: tapered walls, a rolled lip, the inside, the water
  add("caution", band(0, 0, hx, hz, 0.06, [[-0.03, y0], [-0.025, y0 + 0.01], [-0.012, H - 0.06], [0, H - 0.03], [0.012, H - 0.02], [0.014, H], [0.004, H + 0.008], [-0.008, H + 0.006]]));
  add("caution", flipped(band(0, 0, hx, hz, 0.06, [[-0.008, H + 0.006], [-0.016, H - 0.02], [-0.04, y0 + 0.03]])));
  add("caution", cap(roundedLoop(0, 0, hx - 0.03, hz - 0.03, 0.05, 3).map(([px, pz]): V3 => [px, y0, pz]), [0, -1, 0], [0, y0, 0]));
  add("water_dirty", cap(roundedLoop(0, 0, hx - 0.02, hz - 0.022, 0.05, 3).map(([px, pz]): V3 => [px, 0.27, pz]), [0, 1, 0], [0, 0.27, 0]));
  // moulded ribs round the outside, and the castors under the corners
  for (const yy of [0.15, 0.24]) add("caution", band(0, 0, hx - 0.03 + (yy - y0) * 0.08, hz - 0.03 + (yy - y0) * 0.08, 0.05, [[0, yy - 0.006], [0.005, yy - 0.003], [0.005, yy + 0.003], [0, yy + 0.006]]), true);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const [cx, cz] = [sx * (hx - 0.05), sz * (hz - 0.04)];
      add("steel", softBox(cx - 0.018, cx + 0.018, 0.045, y0 + 0.002, cz - 0.012, cz + 0.012, TINY));
      add("esc_rubber", xf(lathe(0, 0, [[0, -0.012], [0.03, -0.012], [0.035, -0.006], [0.035, 0.006], [0.03, 0.012], [0, 0.012]], 14), rotX(Math.PI / 2), [cx, 0.035, cz]));
    }
  // the wringer: a yellow housing across the +x end, its press plate, the lever up and over
  const wx0 = hx - 0.16;
  const wx1 = hx + 0.01;
  for (const sz of [-1, 1]) add("caution", softBox(wx0, wx1, H - 0.02, H + 0.2, sz * (hz - 0.005) - 0.012, sz * (hz - 0.005) + 0.012, SMALL));
  add("caution", softBox(wx1 - 0.025, wx1, H - 0.02, H + 0.18, -hz, hz, SMALL));
  add("caution", softBox(wx0, wx0 + 0.02, H + 0.02, H + 0.07, -hz, hz, SMALL));
  add("alu", softBox(wx0 + 0.04, wx0 + 0.055, H + 0.03, H + 0.19, -hz + 0.03, hz - 0.03, TINY));
  for (let k = 0; k < 5; k++) add("alu", softBox(wx1 - 0.03, wx1 - 0.026, H + 0.03, H + 0.17, -hz + 0.04 + k * 0.055, -hz + 0.05 + k * 0.055, TINY), true);
  add("steel", tubePath([[wx1 - 0.01, H + 0.19, -hz + 0.01], [wx1 + 0.03, H + 0.36, -hz + 0.02], [wx1 - 0.02, H + 0.62, -hz + 0.03]], 0.011, 0.011, 8, 4));
  add("cart_grey", tubePath([[wx1 - 0.015, H + 0.56, -hz + 0.03], [wx1 - 0.04, H + 0.7, -hz + 0.03]], 0.017, 0.017, 10, 2));
  // the carrying bail across the other end
  add("steel", tubePath([[-hx + 0.02, H - 0.01, -hz - 0.012], [-hx + 0.03, H + 0.12, -hz + 0.02], [-hx + 0.03, H + 0.15, 0], [-hx + 0.03, H + 0.12, hz - 0.02], [-hx + 0.02, H - 0.01, hz + 0.012]], 0.004, 0.004, 6, 4), true);
  // the mop: an aluminium handle from the water up to lean on the wringer's lever, its clamp, strings floating
  const foot: V3 = [-0.05, 0.22, 0.03];
  const top: V3 = [0.2, 1.42, -0.08];
  add("alu", tubePath([foot, top], 0.012, 0.012, 10, 1));
  add("cart_grey", tubePath([[top[0] - (top[0] - foot[0]) * 0.12, top[1] - (top[1] - foot[1]) * 0.12, top[2] - (top[2] - foot[2]) * 0.12], top], 0.016, 0.016, 10, 1));
  add("cart_grey", lathe(top[0], top[2], [[0, top[1]], [0.016, top[1]], [0.01, top[1] + 0.012], [0, top[1] + 0.014]], 10));
  // the strings: a loose wet clump round the handle's foot, each one wavy and sinking as it goes out
  const rr = rng(71);
  for (let k = 0; k < 40; k++) {
    const a = rr() * Math.PI * 2;
    const len = 0.06 + rr() * 0.12;
    const wig = 0.012 + rr() * 0.02;
    const ph = rr() * 6;
    const pts: V3[] = [];
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      const d = 0.015 + t * len;
      const side = Math.sin(t * 7 + ph) * wig * t; // the string wanders off its line
      const px = foot[0] + 0.02 + Math.cos(a) * d - Math.sin(a) * side;
      const pz = foot[2] + Math.sin(a) * d + Math.cos(a) * side;
      pts.push([px, 0.277 - t * t * 0.014 + Math.sin(t * 5 + ph) * 0.002, pz]);
    }
    // only strings that stay in the tub
    if (pts.every(([px, , pz]) => Math.abs(px) < hx - 0.035 && Math.abs(pz) < hz - 0.035)) add("mop_cotton", tubePath(pts, 0.0065, 0.005, 5, 3), true);
  }
  add("mop_cotton", lathe(foot[0] + 0.02, foot[2], [[0, 0.262], [0.035, 0.262], [0.04, 0.278], [0.02, 0.29], [0, 0.29]], 12));
  for (const [key, geo] of Object.entries(g)) {
    const isFine = key.startsWith("f:");
    const m = isFine ? key.slice(2) : key;
    (isFine ? fine : part)(piece, m, placed(geo, turn, at[0], at[1], at[2]));
  }
}

// ---- the cleaning cart -----------------------------------------------------------------------------------------

/** A janitor's cart of grey moulded plastic along a wall: a deck on four castors, two shelves between corner posts at
 *  the north end, a yellow vinyl bag on a steel hoop at the south end, a push handle, and what lives on it. `at`: its
 *  middle on the floor; its length along z, its back to the wall at +x. */
function cart(piece: Piece, [x, , z]: V3) {
  const hx = 0.235;
  const L = 0.52; // half length
  const M = { r: 0.02, e: 0.012, steps: 2, corner: 2 };
  const z0 = z - L;
  const z1 = z + L;
  const zs = z - 0.02; // where the shelves end and the bag begins
  // the deck, with a lip, on castors
  part(piece, "cart_grey", softBox(x - hx, x + hx, 0.1, 0.16, z0, z1, M));
  part(piece, "cart_grey", band(x, z, hx - 0.01, L - 0.01, 0.02, [[0, 0.16], [0.004, 0.165], [0.004, 0.185], [-0.006, 0.19], [-0.012, 0.18]]));
  for (const sx of [-1, 1])
    for (const zz of [z0 + 0.06, z1 - 0.06]) {
      const cx = x + sx * (hx - 0.06);
      part(piece, "steel", softBox(cx - 0.02, cx + 0.02, 0.06, 0.1, zz - 0.015, zz + 0.015, TINY));
      part(piece, "esc_rubber", xf(lathe(0, 0, [[0, -0.014], [0.04, -0.014], [0.045, -0.006], [0.045, 0.006], [0.04, 0.014], [0, 0.014]], 14), rotX(Math.PI / 2), [cx, 0.045, zz]));
      fine(piece, "chrome", xf(lathe(0, 0, [[0, -0.016], [0.012, -0.016], [0.012, 0.016], [0, 0.016]], 8), rotX(Math.PI / 2), [cx, 0.045, zz]));
    }
  // the corner posts and the two shelves above the deck at the north end
  for (const sx of [-1, 1]) for (const zz of [z0 + 0.03, zs - 0.03]) part(piece, "cart_grey", softBox(x + sx * (hx - 0.03) - 0.022, x + sx * (hx - 0.03) + 0.022, 0.16, 0.98, zz - 0.022, zz + 0.022, SMALL));
  for (const yy of [0.55, 0.94]) {
    part(piece, "cart_grey", softBox(x - hx, x + hx, yy, yy + 0.035, z0, zs, M));
    part(piece, "cart_grey", band(x, (z0 + zs) / 2, hx - 0.012, (zs - z0) / 2 - 0.012, 0.02, [[0, yy + 0.035], [0.003, yy + 0.04], [0.003, yy + 0.06], [-0.008, yy + 0.065], [-0.012, yy + 0.055]]));
  }
  // the push handle at the north end
  part(piece, "cart_grey", tubePath([[x - hx + 0.03, 0.9, z0 + 0.01], [x - hx + 0.03, 1.02, z0 - 0.06], [x + hx - 0.03, 1.02, z0 - 0.06], [x + hx - 0.03, 0.9, z0 + 0.01]], 0.016, 0.016, 10, 4));
  // the bag's hoop and its two posts, the bag hanging in it, its rolled top over the hoop, a zip down the front
  const bz = (zs + z1) / 2;
  const bhz = (z1 - zs) / 2 - 0.02;
  const hoop = roundedLoop(x, bz, hx - 0.02, bhz, 0.06, 3).map(([px, pz]): V3 => [px, 0.96, pz]);
  part(piece, "steel", tubePath([...hoop, hoop[0]], 0.009, 0.009, 8, 1));
  for (const sx of [-1, 1]) part(piece, "steel", tubePath([[x + sx * (hx - 0.03), 0.18, z1 - 0.03], [x + sx * (hx - 0.03), 0.96, z1 - 0.03]], 0.01, 0.01, 8, 1));
  const ring = (yy: number, out: number) => roundedLoop(x, bz, hx - 0.03 + out, bhz - 0.01 + out, 0.07, 3).map(([px, pz]): V3 => [px, yy, pz]);
  part(piece, "pvc_yellow", loft([ring(0.2, -0.03), ring(0.3, 0.0), ring(0.55, 0.012), ring(0.8, 0.005), ring(0.93, 0.0), ring(0.965, 0.012), ring(0.975, 0.02), ring(0.95, 0.026), ring(0.9, 0.026)], true, [x, 0.6, bz]));
  part(piece, "pvc_yellow", cap(ring(0.2, -0.03), [0, -1, 0]));
  part(piece, "cloth_black", cap(ring(0.86, -0.02), [0, 1, 0])); // the black liner inside, full
  fine(piece, "cart_grey", softBox(x - hx - 0.006, x - hx + 0.002, 0.25, 0.9, bz - 0.004, bz + 0.004, TINY));
  // what lives on it: on the top tray two sprays and a bottle and a roll of bags, on the shelf a paper towel roll and the drain cleaner
  put(piece, "spray_cleaner", SRC.spray_cleaner, rotY(-Math.PI / 2 + 0.4), [x - 0.08, 0.977, z0 + 0.12]);
  put(piece, "spray_cleaner", SRC.spray_cleaner, rotY(-Math.PI / 2 - 0.2), [x + 0.06, 0.977, z0 + 0.2]);
  put(piece, "cleaner_bottle", SRC.cleaner_bottle, rotY(-Math.PI / 2 + 0.9), [x - 0.1, 0.977, z0 + 0.33]);
  binBags(piece, [x + 0.08, 0.977 + 0.05, z0 + 0.38]);
  paperTowels(piece, [x - 0.02, 0.587, z0 + 0.17]);
  put(piece, "drain_cleaner", SRC.drain_cleaner, rotY(-Math.PI / 2 + 0.2), [x + 0.06, 0.587, z0 + 0.38]);
}

// ---- the west wall -----------------------------------------------------------------------------------------------

/** The broom rail on the west wall with a wooden broom clipped to it, a push broom and a dustpan leaning on the wall,
 *  the plunger on the floor. */
function brooms(piece: Piece) {
  const wx = -R.hx;
  // the rail: a brushed strip on the wall, screwed, with three spring grips
  const ry = 1.42;
  // (it starts right of the clipboard, CLOSET_LOG, which hangs at its height)
  part(piece, "brushed", softBox(wx, wx + 0.012, ry - 0.025, ry + 0.025, 0.12, 0.5, { r: 0.003, e: 0.002, steps: 1, corner: 2 }));
  for (const zz of [0.14, 0.47]) fine(piece, "steel", orient(boltHead(0.004, false), [1, 0, 0], [wx + 0.012, ry, zz]));
  for (const zz of [0.2, 0.3, 0.41]) {
    part(piece, "esc_rubber", softBox(wx + 0.012, wx + 0.05, ry - 0.02, ry + 0.02, zz - 0.022, zz - 0.012, TINY));
    part(piece, "esc_rubber", softBox(wx + 0.012, wx + 0.05, ry - 0.02, ry + 0.02, zz + 0.012, zz + 0.022, TINY));
  }
  // the wooden broom, hung in the grip at z 0.3, its head turned along the wall, off the floor
  const wb: M3 = rotY(Math.PI / 2);
  const lift = 0.36;
  put(piece, "broom_wood", SRC.broom_wood, wb, [wx + 0.062, lift, 0.3]);
  put(piece, "broom_wood_bristles", SRC.broom_wood_bristles, wb, [wx + 0.062, lift, 0.3]);
  // the push broom, leaning on the wall: its file has it leaning toward -z, its top 0.52 m back; turned so it leans west
  const pb = rotY(Math.PI / 2);
  put(piece, "broom_plastic", SRC.broom_plastic, pb, [wx + 0.549, 0, -0.06]);
  put(piece, "broom_plastic_bristles", SRC.broom_plastic_bristles, pb, [wx + 0.549, 0, -0.06]);
  // the dustpan on its lip against the wall under the hung broom, its handle up (its file lies flat, the handle at -z)
  put(piece, "dustpan", SRC.dustpan, mul(rotY(Math.PI / 2), rotX(1.3)), [wx + 0.06, 0.172, 0.34]);
  // the plunger on the floor by the wall
  put(piece, "plunger", SRC.plunger, mul(rotY(0.6), rotZ(0.06)), [wx + 0.12, 0, 0.12]);
}

/** The night cleaner's log: a clipboard on a nail on the west wall, the page of the log clipped to it (CLOSET_LOG). */
function theLog(piece: Piece) {
  const wx = -R.hx;
  const { h, z, w, hgt } = CLOSET_LOG;
  // the clipboard file lies face up (+y), its clip at -z: stood up, its face east (+x), the clip at the top, its width along z
  const m: M3 = [0, 1, 0, 0, 0, -1, -1, 0, 0];
  // (the file's clip spans z -0.165 to -0.14, so stood up it is 0.14 to 0.165 above the file's origin: its foot just
  // over the page's top edge; the board's back at the wall)
  const ty = h + hgt / 2 - 0.01 - 0.14;
  put(piece, "clipboard", SRC.clipboard, m, [wx + 0.005, ty, z]);
  // the nail it hangs from, through the clip's ring
  fine(piece, "steel", orient(lathe(0, 0, [[0, 0], [0.003, 0], [0.003, 0.05], [0.0065, 0.05], [0.0065, 0.053], [0, 0.054]], 8), [1, 0, 0], [wx, ty + 0.17, z]));
  // the page under the clip, a sheet or two beneath it
  const px = CLOSET_LOG.x;
  const n: V3 = [1, 0, 0];
  const [y0, y1, z0, z1] = [h - hgt / 2, h + hgt / 2, z - w / 2, z + w / 2];
  const g = (piece.parts.pic_closet_log ??= new Geo());
  g.quadN([px, y1, z1], [px, y1, z0], [px, y0, z0], [px, y0, z1], n, n, n, n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  (piece.images ??= {}).pic_closet_log = closetLogSvg();
  fine(piece, "cloth_white", softBox(px - 0.0012, px - 0.0004, y0 + 0.004, y1 - 0.002, z0 + 0.004, z1 + 0.003, TINY));
}

export const CLOSET_PIECES: Record<string, () => Piece> = {
  closet_room: closetRoom,
};
