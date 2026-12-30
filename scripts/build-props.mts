// Builds the kit piece files and the placement list the game reads.
// Run: npm run props   (writes public/models/kit/<piece>.glb and public/models/props.json; ONLY=a,b rebuilds just
// those pieces' files, for working on them)
//
// Each piece file holds the piece (one node per material), its far version (the same materials, nodes named
// "<material>_far", see scripts/kit/lod.mts) and a "collider" node. src/engine/props.ts picks near or far per
// instance by distance; a file without "_far" nodes is drawn near at every distance.
//
// docs/floorplans/props.json says where pieces go; this checks each instance against the floor grid (it must
// stand on open floor with the aisle the rule asks for, away from secret doors) and bakes the survivors into
// public/models/props.json as flat arrays of [x, y, z, yaw] per piece, with y = the floor's height.
import sharp from "sharp";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { copyToDocument, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { PLANS, CELL, FLOOR_H, WALK, SOLIDC } from "./blockout/config.mts";
import { stageLift } from "../src/engine/stage.ts";
import { floors, plans, at, kindAt, inPoly } from "./blockout/grid.mts";
import { paintGrid } from "./blockout/paint.mts";
import { isZone } from "./blockout/towers.mts";
import { type Fronts, type Island, type Extra, FRONTS, ISLANDS, DOORS, frontRuns, frontLayout, runEdge, runBays, extraFace, extraEdges, extraBays } from "./blockout/fronts.mts";
import { overOpening, underOpening } from "./blockout/fcstair.mts";
import { makeMaterial } from "./blockout/write.mts";
import { Geo, addTo, boxGeo } from "./blockout/geo.mts";
import { PIECES } from "./kit/pieces.mts";
import { bakeWear, refine, refineQuads } from "./kit/wear.mts";
import { simplified } from "./kit/lod.mts";

const OUT_DIR = "public/models";
const KIT_DIR = `${OUT_DIR}/kit`;
const REFINE = 0.3; // longest edge on a kit piece before the wear bake (meters)
// The far version's error (meters). Keep in step with LOD distances in src/engine/quality.ts: 1 cm is under a
// pixel past about 8 m at 720p.
const FAR_ERROR = 0.01;

type Scatter = { piece: string; floors: number[]; area?: string; box?: [number, number, number, number]; spacing: [number, number]; jitter?: number; turn?: number; skip?: number; aisle?: number; seed: number; wall?: boolean; max?: number; kinds?: string[] };
/** `inWall`: it stands on a wall's line, half in it (the engaged columns at the restaurant rows' ends and corners): not
 *  checked against the floor or the shop fronts beside it, only counted, so the tables keep clear of it. */
type Place = { piece: string; floor: number; x: number; y: number; rot?: number; aisle?: number; beside?: boolean; lift?: number; inWall?: boolean; edge?: [number, number] };
/** Where a piece stands, in meters above the ground floor: its floor, plus the cinema stand's stage under it if its
 *  centre is on the stage (src/engine/stage.ts), unless `lift` says otherwise (a railing that runs down the steps). */
const standAt = (floor: number, x: number, y: number, lift?: number) => +((floor - 1) * FLOOR_H + (lift ?? stageLift(floor - 1, x, y))).toFixed(3);
const data = JSON.parse(readFileSync(`${PLANS}/props.json`, "utf8")) as { scatter: Scatter[]; place: Place[] }; // fronts and islands: FRONTS, ISLANDS
const doors = DOORS;

paintGrid(); // the grid the mall is built from, before anything is placed

// ---- the pieces -------------------------------------------------------------------------------------
mkdirSync(KIT_DIR, { recursive: true });
await MeshoptEncoder.ready;
const pieces = Object.fromEntries(Object.entries(PIECES).map(([name, make]) => [name, make()]));
// A piece that closes an opening in the blockout's walls (a store's room, a shop front) is drawn as far as the fog:
// culled nearer, it leaves a hole onto the night sky (the sky is not fogged).
for (const [name, p] of Object.entries(pieces))
  if ((p.closes || p.front) && p.draw !== undefined)
    throw new Error(`${name}: it closes an opening in a wall (closes/front), so it may not have a draw limit (draw: ${p.draw})`);
// What the game draws even past the fog (props.ts): what closes an opening, and an island with the sides round it.
const closing = new Set(Object.entries(pieces).flatMap(([name, p]) => (p.closes || p.island ? [name, ...(p.island?.sides.flat() ?? [])] : [])));
for (const name of closing) if (pieces[name]?.draw !== undefined) throw new Error(`${name}: it closes an opening in a wall, so it may not have a draw limit`);
// ONLY=a,b writes only those pieces' files (the rest are left as they are on disk); placement still covers every piece
const only = process.env.ONLY?.split(","); // ONLY=car_sedan,car_van rewrites just those kit files (the placement is written as always)
for (const [name, piece] of Object.entries(pieces)) {
  if (only && !only.includes(name)) continue;
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(name);
  const materials = new Map<string, ReturnType<typeof makeMaterial>>(); // near and far share one per material
  // a textured part keeps its imported model's own material (and its textures), copied in from the source file
  for (const [partName, file] of Object.entries(piece.textured ?? {})) {
    const src = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(file);
    const mat = src.getRoot().listMaterials()[0];
    if (!mat) throw new Error(`${file}: no material`);
    for (const ext of src.getRoot().listExtensionsUsed()) ext.dispose(); // specular and IOR tweaks: three.js does fine without them
    const copy = copyToDocument(doc, src, [mat]).get(mat) as ReturnType<typeof makeMaterial>; // with its textures
    // not metallic: the game has no environment map, and bare metal with nothing to reflect renders black
    // and a little darker: the clean galvanised texture is near white, and blows out in the flashlight
    materials.set(partName, copy.setMetallicFactor(0).setBaseColorFactor([0.62, 0.62, 0.62, 1]));
  }
  // a picture part: its SVG rendered to a JPEG, carried in the file as the part's own texture (a printed paper: matt)
  for (const [partName, svg] of Object.entries(piece.images ?? {})) {
    const jpg = await sharp(Buffer.from(svg)).flatten({ background: "#ffffff" }).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    const tex = doc.createTexture(partName).setImage(new Uint8Array(jpg)).setMimeType("image/jpeg");
    const m = doc.createMaterial(partName).setBaseColorTexture(tex).setMetallicFactor(0).setRoughnessFactor(0.55);
    // a "lit_" picture is a backlit sign, on all night (the side exit's SALIDA): it glows with its own picture
    if (partName.startsWith("lit_")) m.setEmissiveTexture(tex).setEmissiveFactor([0.85, 0.85, 0.85]);
    materials.set(partName, m);
  }
  const add = (nodeName: string, material: string, g: Geo, wear?: number[]) => {
    if (!materials.has(material)) materials.set(material, makeMaterial(doc, material));
    const prim = doc
      .createPrimitive()
      .setMaterial(materials.get(material)!)
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(g.pos)).setBuffer(buffer))
      .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(g.nrm)).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(g.idx)).setBuffer(buffer));
    // the bake's three numbers are all 0 to 1: one byte each (normalized, so the shader still reads 0 to 1) is a
    // quarter of the size of floats, and finer than the bake itself
    if (wear) prim.setAttribute("_WEAR", doc.createAccessor().setType("VEC3").setArray(Uint8Array.from(wear, (v) => Math.round(Math.min(1, Math.max(0, v)) * 255))).setNormalized(true).setBuffer(buffer));
    if (g.uv) {
      const uv = g.uv.slice(0, (g.pos.length / 3) * 2);
      while (uv.length < (g.pos.length / 3) * 2) uv.push(0);
      prim.setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(uv)).setBuffer(buffer));
    }
    scene.addChild(doc.createNode(nodeName).setMesh(doc.createMesh(nodeName).addPrimitive(prim)));
  };
  // Long edges split so the baked wear (scripts/kit/wear.mts) has points to sit on, then the wear itself.
  // Textured parts are not split and carry no wear (their textures have it), but they still shade the others.
  const names = Object.keys(piece.parts);
  const textured = (m: string) => !!piece.textured?.[m] || !!piece.images?.[m];
  // a piece with its own refine length (the large ones) is cut into even grids, so the wear on its long faces does not streak
  const split = (g: Geo) => (piece.refine ? refineQuads(g, piece.refine) : refine(g, REFINE));
  const parts = names.map((m) => (textured(m) ? piece.parts[m] : split(piece.parts[m])));
  const wear = bakeWear(parts, piece.wall ? -piece.collider.hx : undefined);
  // A piece with a coarse set (the piece without its fine details, scripts/kit/pieces.mts) gets its far version
  // from that, split and baked on its own: a material that is all fine detail has no far version.
  // A piece with its own far version (piece.far) has it drawn as it is, with only its wear baked.
  const farNames = piece.far ? Object.keys(piece.far) : piece.coarse ? names.filter((m) => textured(m) || piece.coarse![m]) : names;
  const farParts = piece.far ? farNames.map((m) => piece.far![m]) : piece.coarse ? farNames.map((m) => (textured(m) ? piece.parts[m] : split(piece.coarse![m]))) : parts;
  const farWear = piece.far || piece.coarse ? bakeWear(farParts, piece.wall ? -piece.collider.hx : undefined) : wear;
  names.forEach((m, k) => {
    piece.parts[m] = parts[k];
    add(m, m, parts[k], textured(m) ? undefined : wear[k]);
  });
  let farTris = 0;
  for (const [k, m] of farNames.entries()) {
    // a textured part's far version is the part itself: imported models are light already, and the simplifier would
    // cut across their texture seams
    const far = textured(m) || piece.far ? { g: farParts[k], wear: farWear[k] } : await simplified(farParts[k], farWear[k], piece.farError ?? FAR_ERROR);
    if (!far) continue; // the whole part is smaller than the error: the far version leaves it out
    add(`${m}_far`, m, far.g, textured(m) ? undefined : far.wear);
    farTris += far.g.idx.length / 3;
  }
  const { hx, hz, h } = piece.collider;
  if (!piece.overhead && !piece.decal && !piece.companion) {
    // the runtime keeps it for collision and never draws it
    const boxes = piece.solids ?? [{ x0: -hx, x1: hx, z0: -hz, z1: hz, h }];
    const solid = new Geo();
    for (const b of boxes) addTo(solid, boxGeo(b.x0, b.x1, 0, b.h, b.z0, b.z1));
    add("collider", "barrier", solid);
  }
  // Vertices are shared between neighbouring quads (the generators emit four per quad), then meshopt-compressed
  // like the mall: the runtime reads the positions back as plain floats for the colliders.
  await doc.transform(weld());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const bytes = await new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({ "meshopt.encoder": MeshoptEncoder }).writeBinary(doc);
  writeFileSync(`${KIT_DIR}/${name}.glb`, bytes);
  const tris = Object.values(piece.parts).reduce((t, g) => t + g.idx.length / 3, 0);
  console.log(`kit ${name}: ${(bytes.byteLength / 1024).toFixed(1)} KB, ${tris} triangles, far ${farTris}`);
}

// ---- placement --------------------------------------------------------------------------------------
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0; // mulberry32
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const instances: Record<string, number[]> = {};
const counts: Record<string, { placed: number; dropped: Record<string, number> }> = {};
const placed: { floor: number; x: number; y: number; radius: number }[] = [];
/** The plan rectangle of every shop front placed, so no other piece stands in one. */
const fronts: { floor: number; x0: number; y0: number; x1: number; y1: number }[] = [];
/** The wall edges the shop fronts cover ("floor:i:j:dx:dy", from the hall cell), so no wall piece is set against one. */
const coveredEdges = new Set<string>();
/** `toWall` is the plan direction of the wall behind a wall piece: cells on or past its back plane are not checked. */
/** `beside`: it stands against a piece already placed (a tray stand against a column, an end panel against a shop
 *  front bay), so it may touch it. */
function tryPlace(name: string, floor: number, x: number, y: number, rotDeg: number, aisle: number, toWall?: [number, number], beside = false, lift?: number, back?: number): boolean {
  const tally = (counts[`${name} floor ${floor}`] ??= { placed: 0, dropped: {} });
  const drop = (why: string) => {
    tally.dropped[why] = (tally.dropped[why] ?? 0) + 1;
    return false;
  };
  const piece = pieces[name];
  if (!piece) throw new Error(`props.json: unknown piece "${name}" (known: ${Object.keys(pieces).join(", ")})`);
  const f = floors[floor - 1];
  if (piece.overhead || piece.decal) {
    // above head height: only the floor under it has to be open; it may hang over tables and benches
    // floor 3's ceiling also spans the opening round the food court stairs (scripts/blockout/fcstair.mts)...
    if (at(f, Math.floor(x / CELL), Math.floor(y / CELL)) !== WALK && !overOpening(floor - 1, x, y)) return drop("not over open floor");
    // ...and floor 2 has no ceiling under it
    if (underOpening(floor - 1, x, y, piece.radius)) return drop("under the food court opening");
    if (isZone(kindAt(f, Math.floor(x / CELL), Math.floor(y / CELL))) && !overOpening(floor - 1, x, y)) return drop("over a stair"); // open to the floor above
    // shop fronts reach the ceiling (the restaurants' fascias): nothing hangs into one
    const r = piece.radius;
    if (piece.overhead && fronts.some((b) => b.floor === floor && x > b.x0 - r && x < b.x1 + r && y > b.y0 - r && y < b.y1 + r)) return drop("over a shop front");
    (instances[name] ??= []).push(+x.toFixed(3), standAt(floor, x, y, lift), +(-y).toFixed(3), +((rotDeg * Math.PI) / 180).toFixed(4));
    tally.placed++;
    return true;
  }
  const r = piece.radius + aisle;
  for (let j = Math.floor((y - r) / CELL); j <= Math.ceil((y + r) / CELL); j++)
    for (let i = Math.floor((x - r) / CELL); i <= Math.ceil((x + r) / CELL); i++) {
      const cx = (i + 0.5) * CELL;
      const cy = (j + 0.5) * CELL;
      if (Math.hypot(cx - x, cy - y) > r) continue;
      if (toWall && (cx - x) * toWall[0] + (cy - y) * toWall[1] > (back ?? piece.collider.hx) - 0.05) continue; // the wall itself (or the edge behind an `edge` piece)
      if (at(f, i, j) !== WALK) return drop("not clear floor");
      if (isZone(kindAt(f, i, j))) return drop("near a stair");
    }
  // (3 m round a double door's swing; a single leaf, the storeroom's, only the circle its leaf sweeps round its hinge,
  // at the door line's low end)
  const nearDoor = (d: (typeof doors)[number]) => {
    if (d.leaves !== 1) return Math.hypot(d.x - x, d.y - y) < 3;
    const [hx, hy] = d.axis === "x" ? [d.x - d.width / 2, d.y] : [d.x, d.y - d.width / 2];
    return Math.hypot(hx - x, hy - y) < d.width + 0.1;
  };
  if (doors.some((d) => d.floor === floor && nearDoor(d))) return drop("near a secret door");
  if (!beside && placed.some((o) => o.floor === floor && Math.hypot(o.x - x, o.y - y) < o.radius + piece.radius)) return drop("on another piece");
  const reach = piece.radius + 0.1;
  if (!beside && fronts.some((b) => b.floor === floor && x > b.x0 - reach && x < b.x1 + reach && y > b.y0 - reach && y < b.y1 + reach)) return drop("against a shop front");
  placed.push({ floor, x, y, radius: piece.radius });
  for (const n of [name, ...(piece.with ?? [])]) (instances[n] ??= []).push(+x.toFixed(3), standAt(floor, x, y, lift), +(-y).toFixed(3), +((rotDeg * Math.PI) / 180).toFixed(4)); // z = -y
  tally.placed++;
  return true;
}

const WALLS_NOT_FOR_PIECES = new Set(["elevator", "escalator", "intermittent", "machines", "stairs"]);
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** A wall rule: pieces stand against walls, picked from the open floor along them in a seeded random order. */
function placeAlongWalls(rule: Scatter, next: () => number, floor: number, [x0, y0, x1, y1]: [number, number, number, number], poly: { x: number; y: number }[] | undefined) {
  const piece = pieces[rule.piece];
  if (!piece?.wall) throw new Error(`props.json: "${rule.piece}" is not a wall piece`);
  const f = floors[floor - 1];
  const kinds = new Set(rule.kinds ?? ["hall", "foodcourt"]);
  const candidates: { x: number; y: number; w: [number, number] }[] = [];
  for (let j = Math.floor(y0 / CELL); j < Math.ceil(y1 / CELL); j++)
    for (let i = Math.floor(x0 / CELL); i < Math.ceil(x1 / CELL); i++) {
      const cx = (i + 0.5) * CELL;
      const cy = (j + 0.5) * CELL;
      if (at(f, i, j) !== WALK || !kinds.has(kindAt(f, i, j)) || isZone(kindAt(f, i, j))) continue;
      if (poly && !inPoly(cx, cy, poly.map((p) => [p.x, p.y] as [number, number]))) continue;
      for (const [dx, dy] of DIRS) {
        const nk = kindAt(f, i + dx, j + dy);
        if (at(f, i + dx, j + dy) !== SOLIDC || isZone(nk) || WALLS_NOT_FOR_PIECES.has(nk)) continue;
        if (coveredEdges.has(`${floor}:${i}:${j}:${dx}:${dy}`)) continue; // a shop front stands there
        // the piece's back goes against the wall: the cell edge, minus half its depth
        const edge = dx ? (dx > 0 ? (i + 1) * CELL : i * CELL) : dy > 0 ? (j + 1) * CELL : j * CELL;
        const depth = piece.collider.hx + 0.02;
        candidates.push(dx ? { x: edge - dx * depth, y: cy, w: [dx, 0] } : { x: cx, y: edge - dy * depth, w: [0, dy] });
      }
    }
  for (let k = candidates.length - 1; k > 0; k--) {
    const m = Math.floor(next() * (k + 1)); // seeded shuffle
    [candidates[k], candidates[m]] = [candidates[m], candidates[k]];
  }
  const mine: { x: number; y: number }[] = [];
  const gap = rule.spacing[0];
  for (const c of candidates) {
    if (mine.length >= (rule.max ?? Infinity)) break;
    if (mine.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < gap)) continue;
    const rot = (Math.atan2(-c.w[1], -c.w[0]) * 180) / Math.PI;
    if (tryPlace(rule.piece, floor, c.x, c.y, rot, rule.aisle ?? 0.9, c.w)) mine.push(c);
  }
}

/**
 * A fronts rule: every straight run of shop wall facing the open floor is lined with shop front bays, side by side,
 * centred on the run (what is left over at its ends stays plain wall). Each bay is one of `pieces`, picked by
 * `weights` with the seed. A bay that would cover a secret door is left out. Runs shorter than `minRun` (m) are skipped. Fronts are placed before anything
 * else, and nothing else may stand in one or against the wall behind it.
 */
function placeFronts(rule: Fronts) {
  const next = rng(rule.seed);
  const weights = rule.weights ?? rule.pieces.map(() => 1);
  const total = weights.reduce((a, b) => a + b, 0);
  const width = 2 * pieces[rule.pieces[0]].collider.hz; // every piece of a rule is one bay wide
  for (const name of rule.pieces) {
    const p = pieces[name];
    if (!p?.front) throw new Error(`props.json: "${name}" is not a shop front piece`);
    if (Math.abs(2 * p.collider.hz - width) > 1e-6) throw new Error(`props.json: the shop fronts of one rule must be the same width ("${name}")`);
  }
  if (rule.inset && Math.abs((rule.bay ?? 0) - width) > 1e-6) throw new Error(`props.json: an inset rule's bay must be its pieces' width (${width} m)`);
  // which piece the next bay gets: drawn by weight (one draw per bay, placed or not, so one bay never reshuffles the
  // rest), or dealt from the shuffled pieces
  let choose: () => string;
  if (rule.deal) {
    // as many cards as bays: the last piece listed (the vacant unit) makes up the difference, shuffled in with the rest
    const count = rule.floors.reduce((n, floor) => n + frontRuns(floors[floor - 1], rule).reduce((m, run) => m + runBays(run, rule, width).length, 0), 0) + (rule.extra ?? []).filter((e) => rule.floors.includes(e.floor) && !e.piece).reduce((n, e) => n + extraBays(e, width).length, 0);
    const deck = rule.pieces.slice();
    while (deck.length < count) deck.push(rule.pieces[rule.pieces.length - 1]);
    for (let k = deck.length - 1; k > 0; k--) {
      const j = Math.floor(next() * (k + 1));
      [deck[k], deck[j]] = [deck[j], deck[k]];
    }
    let dealt = 0;
    choose = () => deck[dealt++] ?? rule.pieces[rule.pieces.length - 1];
  } else if (rule.cycle) {
    // shuffled, dealt, shuffled again when they run out; never the same piece twice in a row
    const deck: string[] = [];
    let last = "";
    choose = () => {
      if (!deck.length) {
        deck.push(...rule.pieces);
        for (let k = deck.length - 1; k > 0; k--) {
          const j = Math.floor(next() * (k + 1));
          [deck[k], deck[j]] = [deck[j], deck[k]];
        }
        if (deck[deck.length - 1] === last) [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
      }
      let card = deck.pop()!;
      if (card === last && deck.length) [card, deck[deck.length - 1]] = [deck[deck.length - 1], card];
      last = card;
      return card;
    };
  } else
    choose = () => {
      const pick = next();
      let acc = 0;
      for (const [q, w] of weights.entries()) if (pick * total < (acc += w)) return rule.pieces[q];
      return rule.pieces[rule.pieces.length - 1];
    };
  // runs of wall along the line between a hall column (walls facing east or west) or row and the shop beside it
  for (const e of rule.extra ?? []) if (rule.floors.includes(e.floor)) for (const b of extraBays(e, width)) extraBay(b, choose);
  for (const floor of rule.floors) bays(floor, rule, width, choose);
}

/** An inset bay on a face off the grid (the food court's diagonal corner): the unit turned to face the open floor, its
 *  face on the face's line, and restaurant_apron, which covers the grid's steps in front of it (floor and ceiling). */
function extraBay(e: Extra, choose: () => string) {
  const f = floors[e.floor - 1];
  const { u, n, mid, len } = extraFace(f, e);
  const name = e.piece ?? choose();
  const piece = pieces[name];
  if (!piece) throw new Error(`props.json: extra bay at (${mid}): no piece "${name}"`);
  const { hx, hz } = piece.collider;
  if (Math.abs(len - 2 * hz) > 0.02) throw new Error(`props.json: extra bay at (${mid}) is ${len.toFixed(2)} m, its pieces ${2 * hz} m`);
  const [x, y] = [mid[0] - n[0] * hx, mid[1] - n[1] * hx];
  const corners = [-1, 1].flatMap((s) => [-1, 1].map((t) => [x + s * n[0] * hx + t * u[0] * hz, y + s * n[1] * hx + t * u[1] * hz]));
  fronts.push({ floor: e.floor, x0: Math.min(...corners.map((c) => c[0])), x1: Math.max(...corners.map((c) => c[0])), y0: Math.min(...corners.map((c) => c[1])), y1: Math.max(...corners.map((c) => c[1])) });
  for (const key of extraEdges(f, e)) coveredEdges.add(`${e.floor}:${key}`);
  const yaw = +Math.atan2(n[1], n[0]).toFixed(4);
  // the apron is a restaurant's (its granite and its band at the unit's height); a store's steps are covered by the blockout (diag.mts)
  const apron = name.startsWith("restaurant") ? ["restaurant_apron"] : [];
  for (const nm of [name, ...(piece.with ?? []), ...apron]) (instances[nm] ??= []).push(+x.toFixed(3), standAt(e.floor, x, y), +(-y).toFixed(3), yaw);
  (counts[`${name} floor ${e.floor}`] ??= { placed: 0, dropped: {} }).placed++;
}

/** The bays along one run of shop wall (scripts/blockout/fronts.mts lays them out, so the blockout opens the same ones). */
function bays(floor: number, rule: Fronts, width: number, choose: () => string) {
  for (const { run, a0, a1, drop } of frontLayout(floor, floors[floor - 1], rule, width)) {
    const { dx, dy, line } = run;
    const edge = runEdge(run); // the wall's plane
    if (drop && drop !== "over a secret door") {
      const tally = (counts[`${rule.pieces[0]} (rule) floor ${floor}`] ??= { placed: 0, dropped: {} });
      tally.dropped[drop] = (tally.dropped[drop] ?? 0) + 1;
      continue;
    }
    const name = choose();
    const piece = pieces[name];
    // the bay's centre line half a bay depth in front of the wall, or behind it for an inset rule (its face on the wall's line)
    const depth = 2 * piece.collider.hx + 0.005;
    const out = rule.inset ? -1 : 1; // which way the bay stands from the wall: toward the open floor, or into the block
    const across = edge - out * (dx || dy) * (piece.collider.hx + (rule.inset ? 0 : 0.005));
    const [x, y] = dx ? [across, (a0 + a1) / 2] : [(a0 + a1) / 2, across];
    const tally = (counts[`${name} floor ${floor}`] ??= { placed: 0, dropped: {} });
    if (drop) {
      tally.dropped["over a secret door"] = (tally.dropped["over a secret door"] ?? 0) + 1;
      continue;
    }
    const lo = Math.min(edge, edge - out * (dx || dy) * depth);
    const hi = Math.max(edge, edge - out * (dx || dy) * depth);
    fronts.push(dx ? { floor, x0: lo, x1: hi, y0: a0, y1: a1 } : { floor, x0: a0, x1: a1, y0: lo, y1: hi });
    for (let c = Math.floor(a0 / CELL); c < Math.ceil(a1 / CELL); c++) coveredEdges.add(dx ? `${floor}:${line}:${c}:${dx}:${dy}` : `${floor}:${c}:${line}:${dx}:${dy}`);
    const rot = (Math.atan2(-dy, -dx) * 180) / Math.PI;
    for (const n of [name, ...(piece.with ?? [])]) (instances[n] ??= []).push(+x.toFixed(3), standAt(floor, x, y), +(-y).toFixed(3), +((rot * Math.PI) / 180).toFixed(4)); // with the pieces drawn alongside it
    tally.placed++;
  }
}

/** An island (the dessert kiosks): its piece on the block's centre, and on each of its four sides the pieces its `island`
 *  lists, turned to face out, `reach` from the centre. Its box is a shop front: nothing stands against it. */
function placeIsland(isl: Island) {
  const piece = pieces[isl.piece];
  if (!piece?.island) throw new Error(`props.json: "${isl.piece}" is not an island piece`);
  if (Math.abs(piece.collider.h - isl.top) > 0.01) throw new Error(`props.json: island "${isl.piece}": top must be its height (${piece.collider.h} m)`);
  const [x0, y0, x1, y1] = isl.box;
  if (Math.abs(x1 - x0 - 2 * piece.collider.hx) > 0.01 || Math.abs(y1 - y0 - 2 * piece.collider.hz) > 0.01) throw new Error(`props.json: island "${isl.piece}": its box is not the piece's size`);
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const put = (name: string, x: number, y: number, rotDeg: number) => (instances[name] ??= []).push(+x.toFixed(3), standAt(isl.floor, x, y), +(-y).toFixed(3), +((rotDeg * Math.PI) / 180).toFixed(4));
  put(isl.piece, cx, cy, 0);
  const { sides, reach } = piece.island;
  for (const [k, [nx, ny]] of DIRS.entries()) for (const side of sides[k % sides.length]) put(side, cx + nx * reach, cy + ny * reach, (Math.atan2(ny, nx) * 180) / Math.PI);
  fronts.push({ floor: isl.floor, x0, x1, y0, y1 });
  const f = floors[isl.floor - 1];
  for (let j = Math.round(y0 / CELL) - 1; j <= Math.round(y1 / CELL); j++)
    for (let i = Math.round(x0 / CELL) - 1; i <= Math.round(x1 / CELL); i++)
      for (const [dx, dy] of DIRS) if (at(f, i, j) === WALK && at(f, i + dx, j + dy) === SOLIDC && inBox(i + dx, j + dy, isl.box)) coveredEdges.add(`${isl.floor}:${i}:${j}:${dx}:${dy}`);
  const tally = (counts[`${isl.piece} floor ${isl.floor}`] ??= { placed: 0, dropped: {} });
  tally.placed++;
}
/** How far a piece reaches from its origin along plan direction `u`, turned `rotDeg` (local x is plan (cos, sin), local
 *  z plan (sin, -cos), since plan y = -z): the back plane of a piece set against an `edge`. */
function halfAlong(name: string, rotDeg: number, [ux, uy]: [number, number]): number {
  const { hx, hz } = pieces[name].collider;
  const a = (rotDeg * Math.PI) / 180;
  return Math.abs(ux * Math.cos(a) + uy * Math.sin(a)) * hx + Math.abs(ux * Math.sin(a) - uy * Math.cos(a)) * hz;
}
const inBox = (i: number, j: number, [x0, y0, x1, y1]: [number, number, number, number]) => (i + 0.5) * CELL > x0 && (i + 0.5) * CELL < x1 && (j + 0.5) * CELL > y0 && (j + 0.5) * CELL < y1;

for (const rule of FRONTS) placeFronts(rule);
for (const isl of ISLANDS) placeIsland(isl);
// single pieces next (the food court columns), so the scattered ones keep clear of them
for (const p of data.place) {
  if (!p.inWall) {
    tryPlace(p.piece, p.floor, p.x, p.y, p.rot ?? 0, p.aisle ?? 0.9, p.edge, p.beside, p.lift, p.edge && halfAlong(p.piece, p.rot ?? 0, p.edge));
    continue;
  }
  const piece = pieces[p.piece];
  if (!piece) throw new Error(`props.json: unknown piece "${p.piece}"`);
  const f = floors[p.floor - 1];
  // it must face open floor: a probe just past its front, along its facing
  const a = ((p.rot ?? 0) * Math.PI) / 180;
  const reach = piece.radius + 0.1;
  if (at(f, Math.floor((p.x + Math.cos(a) * reach) / CELL), Math.floor((p.y + Math.sin(a) * reach) / CELL)) !== WALK) throw new Error(`props.json: in-wall ${p.piece} at (${p.x}, ${p.y}) floor ${p.floor} does not face open floor`);
  (counts[`${p.piece} floor ${p.floor}`] ??= { placed: 0, dropped: {} }).placed++;
  placed.push({ floor: p.floor, x: p.x, y: p.y, radius: piece.radius });
  (instances[p.piece] ??= []).push(+p.x.toFixed(3), standAt(p.floor, p.x, p.y), +(-p.y).toFixed(3), +a.toFixed(4));
}

// the bathrooms' fixtures (docs/floorplans/baths.json): single pieces like "place" entries, no aisle (the rooms are
// laid out by hand), on every floor the area is on unless the fixture lists its own
type BathFixture = { piece: string; x: number; y: number; rot?: number; floors?: number[] };
const baths = JSON.parse(readFileSync(`${PLANS}/baths.json`, "utf8")) as { areas: { floors: number[]; fixtures: BathFixture[] }[] };
for (const area of baths.areas)
  for (const fx of area.fixtures)
    for (const floor of fx.floors ?? area.floors) tryPlace(fx.piece, floor, fx.x, fx.y, fx.rot ?? 0, 0);

for (const rule of data.scatter) {
  const next = rng(rule.seed);
  for (const floor of rule.floors) {
    const poly = rule.area ? plans[floor - 1].polygons.find((p) => p.id === rule.area) : undefined;
    if (rule.area && !poly) throw new Error(`props.json: no polygon "${rule.area}" on floor ${floor}`);
    const pts = poly?.points ?? [];
    const [x0, y0, x1, y1] = rule.box ?? [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    if (rule.wall) {
      placeAlongWalls(rule, next, floor, [x0, y0, x1, y1], poly ? pts.map(([x, y]) => ({ x, y })) : undefined);
      continue;
    }
    for (let gy = y0 + rule.spacing[1] / 2; gy < y1; gy += rule.spacing[1])
      for (let gx = x0 + rule.spacing[0] / 2; gx < x1; gx += rule.spacing[0]) {
        // The random numbers are drawn for every grid spot, placed or not, so editing one rule's area never reshuffles the rest.
        const [skip, jx, jy, turn] = [next(), next(), next(), next()];
        const j = rule.jitter ?? 0;
        const x = gx + (jx * 2 - 1) * j;
        const y = gy + (jy * 2 - 1) * j;
        if (poly && !inPoly(x, y, pts)) continue;
        if (skip < (rule.skip ?? 0)) continue;
        tryPlace(rule.piece, floor, x, y, (turn * 2 - 1) * (rule.turn ?? 0), rule.aisle ?? 0.9);
      }
  }
}

writeFileSync(
  `${OUT_DIR}/props.json`,
  JSON.stringify({ note: "Generated by scripts/build-props.mts from docs/floorplans/props.json. Per piece: flat [x, y, z, yaw] groups; y is the floor's height, z = -plan y.", pieces: Object.fromEntries(Object.keys(pieces).map((n) => [n, `./models/kit/${n}.glb`])), instances, lod: Object.fromEntries(Object.entries(pieces).flatMap(([n, p]) => (p.lod ? [[n, p.lod]] : []))), draw: Object.fromEntries(Object.entries(pieces).flatMap(([n, p]) => (p.draw ? [[n, p.draw]] : []))), closes: [...closing] }),
);
for (const [what, t] of Object.entries(counts)) {
  const dropped = Object.entries(t.dropped).map(([why, n]) => `${n} ${why}`).join(", ");
  console.log(`${what}: ${t.placed} placed${dropped ? `, dropped: ${dropped}` : ""}`);
}
