// ---- Atrium B's floor and bridge: two island kiosks, the donut kiosk, the cafe and the ottomans ------------------
// Asked for by Augusto (2026-12-28): "populate Atrium B" from the reference photos (reference/photos), with the donut
// kiosk and its cafe on the floor 2 bridge and new island kiosks on floor 1 (not the play area or the floor 3 box
// kiosks; the jeweller's island and the tech kiosk of the same photos already stand in Atrium A). From:
// - atrium_upper-floors-from-ground: a walk-in watch and sunglasses kiosk under the bridge (a printed sign band over
//   steel-framed glass showcases, a low counter of watches with a sunglasses tower on it, printed side panels);
// - stairs_center-curved-from-third-floor: an octagonal showcase island at the foot of the center stair (violet bands
//   top and bottom, white-framed glass cases of boxed electronics, a white lid, the staff door at one end);
// - atrium_upper-floors-from-ground and atrium_third-floor-looking-down: the donut kiosk on the bridge (counters round
//   a pastry case, a white rounded canopy band, menu boards hung under it, a black box on top with a big donut on it,
//   an inflatable donut leaning on it) and folding bistro tables round it.
// The bistro set and the ottoman are Poly Haven models (CC0: outdoor_table_chair_set_01, Ottoman_01; imported by
// ./import-polyhaven.mts into ./polyhaven/). Names and printed art are in ./atrium-b-art.mts (all invented). Closed
// for the night: lights off, the gates padlocked, what was left in the cases. Placed by docs/floorplans/props.json.
import { Geo, type V3, addTo } from "../blockout/geo.mts";
import { band, boltHead, cap, cord, loft, oriented, placed, roundedLoop, softBox, tubePath, turned as lathe, warped } from "./soft.mts";
import { importedGeo } from "./imported.mts";
import type { Piece } from "./pieces.mts";
import { pulsoBandSvg, pulsoPosterSvg, uvStripSvg, UV_STRIP_PX, voltioTopSvg, voltioBaseSvg, donasBandSvg, donasMenuSvg, donasCounterSvg } from "./atrium-b-art.mts";

// ---- the small helpers (the same as in ./pieces.mts, kept here so this module stands on its own) -----------------

const part = (piece: Piece, material: string, g: Geo) => {
  addTo((piece.parts[material] ??= new Geo()), g);
  if (piece.coarse) addTo((piece.coarse[material] ??= new Geo()), g);
};
/** A small detail: drawn near, left out of the far version (the piece has `coarse`). */
const fine = (piece: Piece, material: string, g: Geo) => addTo((piece.parts[material] ??= new Geo()), g);
/** Only in the far version: a block standing for many small things (a shelf of boxes). */
const farOnly = (piece: Piece, m: string, g: Geo) => addTo((piece.coarse![m] ??= new Geo()), g);
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = <T,>(r: () => number, a: T[]): T => a[Math.floor(r() * a.length) % a.length];
const TINY = { r: 0.003, e: 0.003, steps: 1, corner: 1 };
const SMALL = { r: 0.008, e: 0.006, steps: 1, corner: 2 };
const FRAME = { r: 0.01, e: 0.008, steps: 2, corner: 2 };
const STOCK = { r: 0.004, e: 0.004, steps: 1, corner: 0, flatBottom: true };
const GLASS = { r: 0.002, e: 0.002, steps: 1, corner: 1 };
const BOXES = ["sign", "kick", "rest_blue", "rest_yellow", "rest_green", "rest_purple", "cloth_pink", "tv_plastic", "cloth_white", "cloth_black"];
/** oriented() mirrors what it turns: wind the triangles back (as pieces.mts's orient). */
function orient(g: Geo, n: V3, at: V3): Geo {
  const out = oriented(g, n, at);
  for (let i = 0; i < out.idx.length; i += 3) [out.idx[i + 1], out.idx[i + 2]] = [out.idx[i + 2], out.idx[i + 1]];
  return out;
}
const turnY = ([x, y, z]: V3, yaw: number, t: V3): V3 => [x * Math.cos(yaw) + z * Math.sin(yaw) + t[0], y + t[1], -x * Math.sin(yaw) + z * Math.cos(yaw) + t[2]];
/** The yaw (for placed) that turns a face frame's +x to the plan-local outward normal (nx, nz). */
const faceYaw = (nx: number, nz: number) => Math.atan2(-nz, nx);
function pictureQuad(piece: Piece, name: string, doc: string, [tl, tr, br, bl]: V3[], n: V3) {
  (piece.parts[name] ??= new Geo()).quadN(tl, tr, br, bl, n, n, n, n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  (piece.images ??= {})[name] = doc;
}
/** A picture on a face frame (face at x, outward +x, z along it), turned by yaw and moved by t. */
function framePic(piece: Piece, name: string, doc: string, yaw: number, t: V3, x: number, y0: number, y1: number, z0: number, z1: number) {
  const T = (p: V3) => turnY(p, yaw, t);
  pictureQuad(piece, name, doc, [T([x, y1, z1]), T([x, y1, z0]), T([x, y0, z0]), T([x, y0, z1])], turnY([1, 0, 0], yaw, [0, 0, 0]));
}
/** A picture on the face of a face frame (at x, outward +x, z along it), drawn through the frame's own `at`. */
function picAt(piece: Piece, name: string, doc: string, at: (g: Geo) => Geo, x: number, y0: number, y1: number, z0: number, z1: number) {
  const g = new Geo();
  g.quadN([x, y1, z1], [x, y1, z0], [x, y0, z0], [x, y0, z1], [1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  addTo((piece.parts[name] ??= new Geo()), at(g));
  (piece.images ??= {})[name] = doc;
}
/** A donut-shaped ring round the y axis: tube radius `a` round a circle of radius `R`, at height y. */
const torus = (R: number, a: number, y: number, sides = 20, around = 12, from = 0, to = Math.PI * 2): Geo => {
  const prof: [number, number][] = [];
  for (let k = 0; k <= around; k++) {
    const t = from + ((to - from) * k) / around;
    prof.push([R + a * Math.cos(t), y + a * Math.sin(t)]);
  }
  return lathe(0, 0, prof, sides);
};
/** A recessed downlight in a soffit at height y (off for the night). */
function downlight(piece: Piece, x: number, z: number, y: number) {
  fine(piece, "chrome", lathe(x, z, [[0.06, y - 0.002], [0.065, y - 0.004], [0.055, y - 0.006], [0, y - 0.006]], 14));
  fine(piece, "display", lathe(x, z, [[0, y - 0.0065], [0.045, y - 0.0065], [0.045, y - 0.007], [0, y - 0.007]], 12));
}
/** A box of stock on a shelf, in a face frame (x inward negative). */
const stockBox = (piece: Piece, r: () => number, at: (g: Geo) => Geo, xIn: number, y: number, z: number, w: number) => {
  const [h, d] = [0.08 + r() * 0.14, 0.06 + r() * 0.12];
  fine(piece, pick(r, BOXES), at(softBox(xIn - d, xIn, y, y + h, z, z + w, STOCK)));
};
/** A pair of sunglasses facing +x (in a face frame) at (x, y, z): two dark lenses, the bridge, the temples folded back. */
function sunglasses(piece: Piece, at: (g: Geo) => Geo, x: number, y: number, z: number, frame: string) {
  for (const s of [-1, 1]) {
    fine(piece, "display", at(orient(warped(lathe(0, 0, [[0, 0], [0.026, 0], [0.026, 0.004], [0, 0.005]], 10), ([px, py, pz]) => [px * 1.0, py, pz * 0.72]), [1, 0, 0], [x, y, z + s * 0.032])));
    fine(piece, frame, at(tubePath([[x, y + 0.016, z + s * 0.058], [x - 0.004, y + 0.018, z + s * 0.004]], 0.003, 0.003, 4, 1)));
    fine(piece, frame, at(tubePath([[x, y + 0.012, z + s * 0.058], [x - 0.09, y + 0.012, z + s * 0.054]], 0.0025, 0.0025, 4, 1)));
  }
}
/** A watch lying on a display step, its face up and tilted toward +x (a face frame): the strap's loop and the case. */
function watchOnStep(piece: Piece, at: (g: Geo) => Geo, x: number, y: number, z: number, strap: string, round: boolean) {
  fine(piece, strap, at(orient(lathe(0, 0, [[0.024, -0.011], [0.026, -0.009], [0.026, 0.009], [0.024, 0.011]], 12), [0, 0, 1], [x, y + 0.024, z])));
  const body = round ? lathe(0, 0, [[0, 0], [0.019, 0], [0.02, 0.004], [0.018, 0.009], [0, 0.01]], 14) : softBox(-0.017, 0.017, 0, 0.01, -0.02, 0.02, { r: 0.008, e: 0.003, steps: 1, corner: 2 });
  fine(piece, "tv_plastic", at(orient(body, [0.6, 1, 0], [x + 0.012, y + 0.046, z])));
}

// ---- the walk-in watch kiosk ("Pulso") ------------------------------------------------------------------------

// 4.4 by 2.6 m, its front (local +z) facing the atrium: dark grey steel posts, glass showcases, printed panels and a
// low counter round a small floor the vendor stands on, a waist-high gate (padlocked for the night) for the way in;
// over it all the printed sign band. Long side along x.
const PU = { hx: 2.2, hz: 1.3, base: 0.045, top: 2.35, head: 2.88, post: 0.05 };
type PulsoMod = "tall" | "counter" | "door" | "poster";

function pulsoModule(piece: Piece, at: (g: Geo) => Geo, z0: number, z1: number, kind: PulsoMod, r: () => number, k: number) {
  const { base, top } = PU;
  const P = (m: string, g: Geo) => part(piece, m, at(g));
  const F = (m: string, g: Geo) => fine(piece, m, at(g));
  // the post at the module's start, dark grey square tube with a foot plate and two bolts
  P("elev_grey", softBox(-0.05, 0, base, top, z0, z0 + 0.05, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  F("elev_grey", softBox(-0.065, 0.012, base, base + 0.008, z0 - 0.012, z0 + 0.062, TINY));
  for (const zz of [z0 - 0.002, z0 + 0.052]) F("chrome", orient(boltHead(0.004), [0, 1, 0], [-0.025, base + 0.008, zz]));
  const [g0, g1] = [z0 + 0.05, z1];
  if (kind === "poster") {
    // a printed board in an aluminium edge, plain laminate on its inside face
    P("alu", softBox(-0.04, 0, base, base + 0.06, g0, g1, SMALL));
    P("laminate", softBox(-0.035, -0.01, base + 0.06, top - 0.02, g0, g1, TINY));
    picAt(piece, `pic_pulso_poster_${k % 3}`, pulsoPosterSvg(k), at, -0.0095, base + 0.12, top - 0.06, g0 + 0.02, g1 - 0.02);
    for (const [y, z] of [[base + 0.09, g0 + 0.015], [base + 0.09, g1 - 0.015], [top - 0.04, g0 + 0.015], [top - 0.04, g1 - 0.015]] as const) F("chrome", orient(boltHead(0.005, false), [1, 0, 0], [-0.0095, y, z]));
    return;
  }
  if (kind === "door") {
    // the way in: open above a waist-high gate, its hasp padlocked for the night
    const [gy0, gy1] = [base + 0.05, 1.02];
    P("laminate", softBox(-0.045, -0.015, gy0, gy1, g0 + 0.03, g1 - 0.03, { r: 0.01, e: 0.006, steps: 1, corner: 2 }));
    P("elev_grey", softBox(-0.05, -0.01, gy1 - 0.035, gy1, g0 + 0.025, g1 - 0.025, SMALL)); // the gate's top rail
    for (const y of [gy0 + 0.1, gy1 - 0.12]) F("chrome", tubePath([[-0.012, y, g0 + 0.035], [-0.012, y + 0.08, g0 + 0.035]], 0.006, 0.006, 6, 1)); // hinges
    F("chrome", softBox(-0.012, -0.004, gy1 - 0.16, gy1 - 0.06, g1 - 0.05, g1 - 0.02, TINY)); // the hasp
    F("chrome", orient(lathe(0, 0, [[0.008, 0], [0.008, 0.004], [0.004, 0.006]], 8), [1, 0, 0], [-0.004, gy1 - 0.1, g1 + 0.01]));
    F("steel", softBox(0.002, 0.022, gy1 - 0.2, gy1 - 0.15, g1 - 0.055, g1 - 0.015, { r: 0.006, e: 0.004, steps: 1, corner: 2 })); // the padlock's body
    F("chrome", tubePath([[0.012, gy1 - 0.15, g1 - 0.045], [0.012, gy1 - 0.12, g1 - 0.045], [0.012, gy1 - 0.12, g1 - 0.025], [0.012, gy1 - 0.15, g1 - 0.025]], 0.003, 0.003, 5, 2));
    return;
  }
  if (kind === "tall") {
    // a tall glass showcase: grey plinth, alu stiles, glass front and sides, glass shelves of sunglasses and boxed watches
    const D = 0.42;
    P("elev_grey", softBox(-D + 0.01, -0.01, base, base + 0.12, g0 + 0.01, g1 - 0.01, SMALL));
    for (const z of [g0, g1 - 0.035]) P("alu", softBox(-0.04, -0.005, base + 0.12, top - 0.02, z, z + 0.035, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
    P("alu", softBox(-D, -0.005, top - 0.06, top - 0.02, g0, g1, SMALL));
    P("shop_glass", softBox(-0.024, -0.018, base + 0.12, top - 0.06, g0 + 0.035, g1 - 0.035, GLASS));
    P("laminate", softBox(-D, -D + 0.015, base + 0.12, top - 0.06, g0, g1, TINY)); // the back
    for (const y of [0.65, 1.05, 1.45, 1.85]) {
      P("shop_glass", softBox(-D + 0.02, -0.04, y - 0.008, y, g0 + 0.04, g1 - 0.04, GLASS));
      farOnly(piece, pick(r, BOXES), at(softBox(-0.3, -0.12, y, y + 0.08, g0 + 0.08, g1 - 0.08, STOCK)));
      if (y < 1.0) for (let z = g0 + 0.09; z < g1 - 0.08; z += 0.14) stockBox(piece, r, at, -0.12, y, z, 0.1);
      else for (let z = g0 + 0.1; z < g1 - 0.08; z += 0.14) if (r() < 0.8) sunglasses(piece, at, -0.08, y + 0.04, z, pick(r, ["tv_plastic", "gold", "cloth_white", "kick"]));
    }
    // the red "UV 400" strips down the stiles
    for (const [z0s, z1s] of [[g0 + 0.002, g0 + 0.033], [g1 - 0.033, g1 - 0.002]]) picAt(piece, "pic_pulso_uv", uvStripSvg(), at, -0.0045, 0.5, 0.5 + ((z1s - z0s) * UV_STRIP_PX[1]) / UV_STRIP_PX[0], z0s, z1s);
    return;
  }
  // a low counter: a grey kick, a white body in an alu frame, a glass case on top with stepped risers of watches;
  // a sunglasses tower stands on its far end
  const D = 0.52;
  const [kick, body, glassTop] = [0.12, 0.62, 0.98];
  P("elev_grey", softBox(-D + 0.03, -0.03, base, base + kick, g0 + 0.02, g1 - 0.02, SMALL));
  P("arcade_white", softBox(-D, 0, base + kick, body, g0, g1, SMALL));
  F("alu", softBox(-0.004, 0.004, body - 0.03, body, g0 + 0.01, g1 - 0.01, TINY));
  for (const z of [g0 + 0.02, (g0 + g1) / 2, g1 - 0.02]) F("alu", softBox(-0.004, 0.004, base + kick, body, z - 0.012, z + 0.012, TINY));
  for (const zz of [g0 + 0.3, g1 - 0.3]) F("chrome", orient(lathe(0, 0, [[0, 0], [0.01, 0], [0.01, 0.006], [0, 0.008]], 10), [1, 0, 0], [0.003, body - 0.08, zz])); // cupboard locks
  for (const z of [g0, g1 - 0.03]) P("alu", softBox(-D, 0, body, glassTop, z, z + 0.03, SMALL));
  P("alu", softBox(-D, 0, glassTop - 0.025, glassTop, g0, g1, SMALL));
  P("shop_glass", softBox(-0.02, -0.014, body, glassTop - 0.025, g0 + 0.03, g1 - 0.03, GLASS));
  P("shop_glass", softBox(-D + 0.02, -0.02, glassTop - 0.03, glassTop - 0.024, g0 + 0.03, g1 - 0.03, GLASS));
  // the risers inside: three velvet steps, a watch every so often (most went in the safe for the night)
  for (let s = 0; s < 3; s++) {
    const y = body + 0.02 + s * 0.08;
    const x0 = -D + 0.06 + s * 0.13;
    P("velvet", softBox(-D + 0.04, x0 + 0.12, body, y + 0.03, g0 + 0.04, g1 - 0.04, { r: 0.008, e: 0.006, steps: 1, corner: 2 }));
    for (let z = g0 + 0.1; z < g1 - 0.08; z += 0.11) if (r() < 0.45) watchOnStep(piece, at, x0 + 0.06, y + 0.03, z, pick(r, ["tv_plastic", "arcade_pink", "rest_blue", "cloth_white", "kick"]), r() < 0.3);
  }
  // the sunglasses tower on the counter's far end: a turned pole with four arms of hooks
  const tz = g1 - 0.25;
  const tx = -D / 2;
  F("tv_plastic", lathe(tx, tz, [[0, glassTop], [0.13, glassTop], [0.13, glassTop + 0.015], [0.02, glassTop + 0.03], [0.015, glassTop + 0.03]], 16));
  P("chrome", lathe(tx, tz, [[0.012, glassTop + 0.02], [0.012, glassTop + 0.95], [0, glassTop + 0.96]], 10));
  F("tv_plastic", lathe(tx, tz, [[0, glassTop + 0.96], [0.04, glassTop + 0.96], [0.04, glassTop + 0.99], [0, glassTop + 1.0]], 12));
  for (let q = 0; q < 4; q++) {
    const a = (q / 4) * Math.PI * 2 + 0.3;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    for (let row = 0; row < 4; row++) {
      const y = glassTop + 0.2 + row * 0.19;
      F("chrome", tubePath([[tx, y, tz], [tx + dx * 0.11, y, tz + dz * 0.11]], 0.003, 0.003, 4, 1));
      if (r() < 0.75) {
        const yawG = Math.atan2(-dz, dx);
        sunglasses(piece, (g) => at(placed(g, yawG, tx + dx * 0.12, 0, tz + dz * 0.12)), 0, y - 0.03, 0, pick(r, ["tv_plastic", "gold", "kick", "cloth_white"]));
      }
    }
  }
}

function kioskIslaPulso(): Piece {
  const { hx, hz, base, top, head } = PU;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: head + 0.02 }, radius: 2.5, refine: 0.6, farError: 0.05, coarse: {}, lod: 0.6 };
  const r = rng(5151);
  // the floor the vendor stands on: a grey laminate deck with an aluminium nosing all round
  part(piece, "store_floor", softBox(-hx + 0.02, hx - 0.02, 0, base, -hz + 0.02, hz - 0.02, TINY));
  part(piece, "alu", band(0, 0, hx - 0.02, hz - 0.02, 0.01, [[0, 0.002], [0.012, 0.004], [0.014, base - 0.004], [0, base]], 1));
  // the faces: front (+z, toward the atrium), back (-z), the east end (+x) and the west end (-x)
  const faces: [number, V3, number, [PulsoMod, number][]][] = [
    [faceYaw(0, 1), [0, 0, hz], 2 * hx, [["tall", 0.95], ["door", 0.9], ["counter", 1.6], ["poster", 0.95]]],
    [faceYaw(0, -1), [0, 0, -hz], 2 * hx, [["poster", 0.95], ["tall", 0.95], ["poster", 1.55], ["tall", 0.95]]],
    [faceYaw(1, 0), [hx, 0, 0], 2 * hz, [["counter", 1.65], ["tall", 0.95]]],
    [faceYaw(-1, 0), [-hx, 0, 0], 2 * hz, [["poster", 0.95], ["tall", 0.95], ["poster", 0.7]]],
  ];
  let k = 0;
  for (const [yaw, t, L, mods] of faces) {
    const at = (g: Geo) => placed(g, yaw, t[0], t[1], t[2]);
    let z = -L / 2;
    for (const [kind, w] of mods) {
      pulsoModule(piece, at, z, z + w, kind, r, k++);
      z += w;
    }
  }
  // the corner posts, full height, a little bigger than the module posts
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const [x, z] = [sx * (hx - 0.035), sz * (hz - 0.035)];
    part(piece, "elev_grey", softBox(x - 0.035, x + 0.035, base, head, z - 0.035, z + 0.035, { r: 0.01, e: 0.006, steps: 1, corner: 2 }));
  }
  // the sign band: printed faces between alu channels, a light grey return on top, the lid
  part(piece, "arcade_white", softBox(-hx, hx, top, head, -hz, hz, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
  for (const y of [top - 0.01, head - 0.03]) part(piece, "alu", band(0, 0, hx, hz, 0.01, [[0, y], [0.012, y + 0.004], [0.014, y + 0.036], [0, y + 0.04]], 1));
  for (const [yaw, t, L, long] of [[faceYaw(0, 1), [0, 0, hz + 0.0015], 2 * hx, true], [faceYaw(0, -1), [0, 0, -hz - 0.0015], 2 * hx, true], [faceYaw(1, 0), [hx + 0.0015, 0, 0], 2 * hz, false], [faceYaw(-1, 0), [-hx - 0.0015, 0, 0], 2 * hz, false]] as [number, V3, number, boolean][])
    framePic(piece, long ? "pic_pulso_long" : "pic_pulso_short", pulsoBandSvg(long), yaw, t, 0, top + 0.03, head - 0.03, -L / 2 + 0.07, L / 2 - 0.07);
  part(piece, "laminate", softBox(-hx + 0.05, hx - 0.05, top - 0.02, top, -hz + 0.05, hz - 0.05, TINY)); // the ceiling inside
  for (const x of [-1.2, 0, 1.2]) downlight(piece, x, 0, top - 0.02);
  // inside: a floor-standing sunglasses tower, a stool, the till on a little shelf against the back, a carton of stock
  const [cx, cz] = [-0.6, 0.0];
  part(piece, "tv_plastic", lathe(cx, cz, [[0, base], [0.24, base], [0.24, base + 0.03], [0.05, base + 0.06], [0.03, base + 0.06]], 16));
  part(piece, "chrome", lathe(cx, cz, [[0.018, base + 0.05], [0.018, 1.85], [0, 1.86]], 10));
  part(piece, "tv_plastic", lathe(cx, cz, [[0, 1.86], [0.06, 1.86], [0.06, 1.9], [0, 1.91]], 12));
  for (let q = 0; q < 6; q++) {
    const a = (q / 6) * Math.PI * 2;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    for (let row = 0; row < 7; row++) {
      const y = 0.55 + row * 0.18;
      fine(piece, "chrome", tubePath([[cx, y, cz], [cx + dx * 0.15, y, cz + dz * 0.15]], 0.003, 0.003, 4, 1));
      if (r() < 0.7) sunglasses(piece, (g) => placed(g, Math.atan2(-dz, dx), cx + dx * 0.16, 0, cz + dz * 0.16), 0, y - 0.03, 0, pick(r, ["tv_plastic", "gold", "kick", "cloth_white", "rest_blue"]));
    }
  }
  part(piece, "chrome", lathe(0.6, -0.4, [[0, base + 0.012], [0.19, base + 0.012], [0.19, base + 0.02], [0.03, base + 0.04], [0.025, base + 0.66], [0.16, base + 0.66], [0.16, base + 0.71], [0, base + 0.72]], 14));
  part(piece, "laminate", softBox(0.2, 1.1, 0.9, 0.93, -hz + 0.45, -hz + 0.85, SMALL)); // a shelf on brackets for the till
  for (const x of [0.3, 1.0]) fine(piece, "chrome", softBox(x - 0.01, x + 0.01, 0.7, 0.9, -hz + 0.45, -hz + 0.47, TINY));
  part(piece, "tv_plastic", softBox(0.4, 0.75, 0.93, 1.05, -hz + 0.5, -hz + 0.8, { r: 0.015, e: 0.01, steps: 2, corner: 2 })); // the till
  fine(piece, "display", softBox(0.45, 0.7, 1.05, 1.2, -hz + 0.52, -hz + 0.54, TINY));
  part(piece, "food_cream", softBox(-1.5, -1.05, base, base + 0.32, -0.75, -0.4, { r: 0.01, e: 0.008, steps: 1, corner: 2 }));
  part(piece, "laminate", softBox(-hx + 0.02, hx - 0.02, head - 0.01, head, -hz + 0.02, hz - 0.02, TINY)); // the lid
  return piece;
}

// ---- the violet showcase island ("Voltio") -----------------------------------------------------------------------

// An elongated octagon, 4.0 by 2.2 m with 0.55 m chamfers: on every face a white-framed glass case of boxed
// electronics, headphones and speakers between a violet plinth with the trades and a violet top band with the name;
// a white lid with a lip over it all; the staff door in the east end (+x). Closed all round, the stock behind glass.
const VO = { hx: 2.0, hz: 1.1, c: 0.55, plinth: 0.18, glassTop: 1.78, bandTop: 2.0, D: 0.44 };
const voltioVerts = (off = 0): [number, number][] => {
  const { hx, hz, c } = VO;
  const k = off * Math.tan(Math.PI / 8); // an outline grown by off keeps its chamfers at 45 degrees
  return [[-hx + c + k, -hz - off], [hx - c - k, -hz - off], [hx + off, -hz + c + k], [hx + off, hz - c - k], [hx - c - k, hz + off], [-hx + c + k, hz + off], [-hx - off, hz - c - k], [-hx - off, -hz + c + k]];
};
/** A profile run round the octagon (as band() round a box): (out, y) pairs. */
const voltioBand = (profile: [number, number][]) => loft(profile.map(([o, y]) => voltioVerts(o).map(([x, z]): V3 => [x, y, z])), true, [0, profile[0][1], 0]);

function voltioFace(piece: Piece, at: (g: Geo) => Geo, L: number, kind: "case" | "door", r: () => number) {
  const { plinth, glassTop, D } = VO;
  const P = (m: string, g: Geo) => part(piece, m, at(g));
  const F = (m: string, g: Geo) => fine(piece, m, at(g));
  const [z0, z1] = [-L / 2 + 0.03, L / 2 - 0.03];
  if (kind === "door") {
    // the staff door: light wood veneer in a white frame, a lever, its lock, three hinges
    P("arcade_white", softBox(-0.05, -0.005, plinth, glassTop, z0, z0 + 0.05, FRAME));
    P("arcade_white", softBox(-0.05, -0.005, plinth, glassTop, z1 - 0.05, z1, FRAME));
    P("wood_light", softBox(-0.04, -0.012, plinth + 0.01, glassTop - 0.01, z0 + 0.055, z1 - 0.055, { r: 0.01, e: 0.006, steps: 1, corner: 2 }));
    F("chrome", tubePath([[-0.006, 1.0, z1 - 0.12], [0.03, 1.0, z1 - 0.12], [0.034, 1.0, z1 - 0.24]], 0.008, 0.008, 8, 3));
    F("chrome", orient(lathe(0, 0, [[0, 0], [0.024, 0], [0.024, 0.006], [0.012, 0.01], [0, 0.01]], 12), [1, 0, 0], [-0.012, 1.0, z1 - 0.12]));
    F("chrome", orient(lathe(0, 0, [[0, 0], [0.011, 0], [0.011, 0.012], [0, 0.014]], 10), [1, 0, 0], [-0.012, 0.92, z1 - 0.12]));
    for (const y of [plinth + 0.2, 1.0, glassTop - 0.2]) F("chrome", tubePath([[-0.008, y - 0.05, z0 + 0.058], [-0.008, y + 0.05, z0 + 0.058]], 0.007, 0.007, 6, 1));
    return;
  }
  // the case: white stiles at the ends (a middle one on the long faces), the glass set into them, glass shelves
  const mid = L > 2 ? [0] : [];
  for (const z of [z0, z1 - 0.04, ...mid.map((m) => m - 0.02)]) P("arcade_white", softBox(-0.045, 0, plinth, glassTop, z, z + 0.04, { r: 0.008, e: 0.005, steps: 1, corner: 2 }));
  P("arcade_white", softBox(-D, 0, plinth, plinth + 0.04, z0, z1, SMALL)); // the deck's front rail
  P("arcade_white", softBox(-D, 0, glassTop - 0.05, glassTop, z0, z1, SMALL));
  P("laminate", softBox(-D, -D + 0.015, plinth, glassTop, z0, z1, TINY)); // the back, toward the core
  const panes = mid.length ? [[z0 + 0.04, -0.02], [0.02, z1 - 0.04]] : [[z0 + 0.04, z1 - 0.04]];
  for (const [a, b] of panes) {
    P("shop_glass", softBox(-0.026, -0.02, plinth + 0.04, glassTop - 0.05, a, b, GLASS));
    F("chrome", orient(lathe(0, 0, [[0, 0], [0.009, 0], [0.009, 0.006], [0, 0.008]], 10), [1, 0, 0], [-0.02, glassTop - 0.12, (a + b) / 2]));
  }
  F("led_strip", tubePath([[-0.08, glassTop - 0.06, z0 + 0.06], [-0.08, glassTop - 0.06, z1 - 0.06]], 0.006, 0.006, 6, 1));
  for (const y of [plinth + 0.04, 0.62, 1.04, 1.44]) {
    if (y > plinth + 0.05) {
      P("shop_glass", softBox(-D + 0.02, -0.035, y - 0.008, y, z0 + 0.04, z1 - 0.04, GLASS));
      for (const z of [z0 + 0.07, z1 - 0.07]) F("chrome", softBox(-D + 0.03, -D + 0.06, y - 0.02, y - 0.008, z - 0.006, z + 0.006, STOCK));
    }
    farOnly(piece, pick(r, BOXES), at(softBox(-0.32, -0.08, y, y + 0.16, z0 + 0.06, z1 - 0.06, STOCK)));
    // boxed earbuds and chargers, a speaker now and then, headphones on a stand
    for (let z = z0 + 0.07; z < z1 - 0.08;) {
      const q = r();
      if (q < 0.72) {
        const w = 0.07 + r() * 0.09;
        stockBox(piece, r, at, -0.07, y, z, w);
        z += w + 0.015;
      } else if (q < 0.86) {
        // a round speaker: a fabric drum with rubber caps
        const m = pick(r, ["tv_plastic", "rest_blue", "arcade_red", "cloth_black"]);
        F(m, orient(lathe(0, 0, [[0.045, -0.07], [0.05, -0.06], [0.05, 0.06], [0.045, 0.07]], 14), [0, 0, 1], [-0.16, y + 0.05, z + 0.08]));
        for (const s of [-1, 1]) F("tv_plastic", orient(lathe(0, 0, [[0, 0], [0.046, 0], [0.044, 0.008], [0, 0.01]], 14), [0, 0, s], [-0.16, y + 0.05, z + 0.08 + s * 0.07]));
        z += 0.17;
      } else {
        F("tv_plastic", lathe(-0.17, z + 0.07, [[0, y], [0.035, y], [0.035, y + 0.006], [0.008, y + 0.012], [0.008, y + 0.2], [0, y + 0.2]], 6));
        const m = pick(r, ["tv_plastic", "cloth_white", "rest_blue", "arcade_pink"]);
        const arc: V3[] = [];
        for (let q2 = 0; q2 <= 6; q2++) { const a = Math.PI * (q2 / 6); arc.push([-0.17, y + 0.13 + Math.sin(a) * 0.08, z + 0.07 - Math.cos(a) * 0.075]); }
        F(m, tubePath(arc, 0.008, 0.008, 5, 1));
        for (const s of [-1, 1]) F(m, orient(lathe(0, 0, [[0, 0], [0.035, 0], [0.04, 0.014], [0, 0.03]], 8), [0, 0, s], [-0.17, y + 0.12, z + 0.07 + s * 0.06]));
        z += 0.17;
      }
    }
  }
}

function kioskIslaVoltio(): Piece {
  const { hx, hz, plinth, glassTop, bandTop, D } = VO;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: bandTop + 0.06 }, radius: 2.2, refine: 0.6, farError: 0.05, coarse: {}, lod: 0.6 };
  const r = rng(6262);
  const V = voltioVerts();
  // the plinth and the top band: violet, set in from the glass a little, a white bead between them and the case
  part(piece, "volt_indigo", voltioBand([[-0.015, 0.004], [-0.004, 0.012], [0, 0.03], [0, plinth - 0.01], [-0.004, plinth]]));
  part(piece, "volt_indigo", voltioBand([[0, glassTop], [0.004, glassTop + 0.01], [0.004, bandTop - 0.01], [0, bandTop]]));
  fine(piece, "arcade_white", voltioBand(cord(0.002, glassTop + 0.004, 0.005, 4)));
  // the lid: white, a rounded lip over the band, the top a shade back
  part(piece, "arcade_white", voltioBand([[0.0, bandTop], [0.03, bandTop + 0.004], [0.04, bandTop + 0.018], [0.036, bandTop + 0.036], [0.02, bandTop + 0.044], [0, bandTop + 0.046]]));
  part(piece, "arcade_white", cap(voltioVerts(0).map(([x, z]): V3 => [x, bandTop + 0.046, z]), [0, 1, 0], [0, bandTop + 0.046, 0]));
  // the faces, each in its own frame; the east end (+x) is the staff door
  V.forEach(([ax, az], k) => {
    const [bx, bz] = V[(k + 1) % V.length];
    const L = Math.hypot(bx - ax, bz - az);
    const [nx, nz] = [(bz - az) / L, -(bx - ax) / L]; // the outline runs counter-clockwise in (x, -z): its right is out
    const yaw = faceYaw(nx, nz);
    const t: V3 = [(ax + bx) / 2, 0, (az + bz) / 2];
    const at = (g: Geo) => placed(g, yaw, t[0], t[1], t[2]);
    voltioFace(piece, at, L, k === 2 ? "door" : "case", r);
    const w = +L.toFixed(2);
    framePic(piece, `pic_voltio_top_${w}`, voltioTopSvg(L), yaw, t, 0.0055, glassTop + 0.014, bandTop - 0.014, -L / 2 + 0.02, L / 2 - 0.02);
    framePic(piece, `pic_voltio_base_${w}`, voltioBaseSvg(L), yaw, t, 0.0015, 0.035, plinth - 0.02, -L / 2 + 0.02, L / 2 - 0.02);
    // the corner post at the face's start
    part(piece, "arcade_white", lathe(ax, az, [[0.03, plinth], [0.03, glassTop]], 12));
  });
  // the core behind the cases (shelving for stock, never seen but through the glass): grey laminate
  part(piece, "laminate", softBox(-hx + D, hx - D, plinth, glassTop, -hz + D, hz - D, TINY));
  part(piece, "laminate", softBox(-hx + 0.4, hx - 0.4, 0.004, plinth, -hz + 0.4, hz - 0.4, TINY)); // clear of the chamfers
  return piece;
}

// ---- the donut kiosk on the bridge ("Donas Locas") ---------------------------------------------------------------

// 4.8 by 3.0 m, its front (local +z) on the bridge's walk: a pastry case on the front counter, the coffee station at
// the east end, the till and the staff's lift-up flap at the west end, a back counter with a drinks cooler and stacked
// boxes; four posts carry a rounded white canopy band (the name), menu boards hang under it, a black box on top holds
// a big donut. An inflatable donut leans on the west end. Grey wood-grain laminate, as in the photo.
const DN = { hx: 2.4, hz: 1.5, d: 0.6, kick: 0.1, counter: 0.95, menu0: 2.02, menu1: 2.36, band0: 2.42, band1: 2.97, r: 0.9 };

/** A donut lying on a tray, its icing on top: dough ring, icing cap with a wavy edge, a few sprinkles. */
function donut(piece: Piece, at: (g: Geo) => Geo, x: number, y: number, z: number, icing: string, r: () => number, R = 0.045, a = 0.022) {
  fine(piece, "food_bun", at(placed(torus(R, a, a, 14, 8), 0, x, y, z)));
  const ic = warped(torus(R, a * 1.07, a, 14, 6, 0.05, Math.PI - 0.05), ([px, py, pz]) => {
    const ang = Math.atan2(pz, px);
    return [px, py - (py < a + 0.006 ? 0.003 * (1 + Math.sin(ang * 7 + R * 100)) : 0), pz];
  });
  fine(piece, icing, at(placed(ic, 0, x, y, z)));
  for (let q = 0; q < 5; q++) {
    const ang = r() * Math.PI * 2;
    const d = R + (r() - 0.5) * a;
    const s = [x + Math.cos(ang) * d, y + 2 * a + 0.002, z + Math.sin(ang) * d] as V3;
    fine(piece, pick(r, ["candy_red", "candy_yellow", "candy_blue", "candy_green", "candy_white"]), at(tubePath([s, [s[0] + 0.008, s[1], s[2] + 0.004]], 0.0025, 0.0025, 4, 1)));
  }
}
/** A big donut standing on edge, facing n at p (the sign on the box, the inflatable): dough, icing, sprinkles. */
function bigDonut(piece: Piece, n: V3, p: V3, R: number, a: number, dough: string, icing: string, r: () => number) {
  part(piece, dough, orient(torus(R, a, 0, 28, 14), n, p));
  const ic = warped(torus(R, a * 1.06, 0, 28, 8, 0.15, Math.PI - 0.15), ([px, py, pz]) => {
    const ang = Math.atan2(pz, px);
    return [px, py - (py < a * 0.3 ? a * 0.18 * (1 + Math.sin(ang * 9)) : 0), pz];
  });
  part(piece, icing, orient(ic, n, p));
  for (let q = 0; q < 26; q++) {
    const ang = (q / 26) * Math.PI * 2 + r() * 0.2;
    const d = R + (r() - 0.5) * a * 1.1;
    const lift = a * 1.02;
    const s = turnLocal(n, p, [Math.cos(ang) * d, lift, Math.sin(ang) * d]);
    const e = turnLocal(n, p, [Math.cos(ang) * d + Math.cos(ang + 1.3) * a * 0.35, lift, Math.sin(ang) * d + Math.sin(ang + 1.3) * a * 0.35]);
    fine(piece, pick(r, ["candy_red", "candy_yellow", "candy_blue", "candy_green", "candy_white", "candy_purple"]), tubePath([s, e], a * 0.09, a * 0.09, 5, 1));
  }
}
/** A point in a frame built standing on +y (as oriented/orient do), turned so +y points along n, moved to at. */
const turnLocal = (n: V3, at: V3, p: V3): V3 => {
  const g = new Geo();
  g.pos.push(...p);
  g.nrm.push(0, 1, 0);
  const o = oriented(g, n, at);
  return [o.pos[0], o.pos[1], o.pos[2]];
};

/** One counter in a face frame (face at x = 0, out +x, z from -L/2 to L/2): kick, grey wood-grain body, a top with a
 *  rounded nose. `print` puts the printed front on it. */
function donasCounter(piece: Piece, at: (g: Geo) => Geo, L: number, print: boolean) {
  const { d, kick, counter } = DN;
  const [z0, z1] = [-L / 2, L / 2];
  part(piece, "steel", at(softBox(-d + 0.04, -0.04, 0.004, kick, z0 + 0.02, z1 - 0.02, SMALL)));
  part(piece, "wood_grey", at(softBox(-d, -0.01, kick, counter - 0.04, z0, z1, SMALL)));
  part(piece, "laminate", at(softBox(-d - 0.01, 0.03, counter - 0.04, counter, z0 - 0.01, z1 + 0.01, { r: 0.02, e: 0.018, steps: 3, corner: 2 })));
  fine(piece, "chrome", at(softBox(-0.012, 0.0, kick, kick + 0.02, z0 + 0.01, z1 - 0.01, TINY)));
  if (print) picAt(piece, `pic_donas_counter_${L.toFixed(1)}`, donasCounterSvg(L), at, 0.0015, kick + 0.02, counter - 0.06, z0 + 0.02, z1 - 0.02);
  else for (let k = 0; k < Math.round(L / 0.6); k++) {
    // plain fronts: a framed panel per 0.6 m (the laminate's grain runs across them)
    const [p0, p1] = [z0 + (k * L) / Math.round(L / 0.6) + 0.05, z0 + ((k + 1) * L) / Math.round(L / 0.6) - 0.05];
    fine(piece, "wood_grey", at(softBox(-0.012, 0.004, kick + 0.06, counter - 0.1, p0, p1, { r: 0.01, e: 0.005, steps: 1, corner: 2 })));
  }
}

function kioskDonas(): Piece {
  const { hx, hz, d, counter, menu0, menu1, band0, band1, r: cr } = DN;
  const piece: Piece = { parts: {}, collider: { hx: hx + 0.05, hz: hz + 0.05, h: band1 + 1.0 }, radius: 2.8, refine: 0.6, farError: 0.05, coarse: {}, lod: 0.6 };
  const r = rng(7373);
  part(piece, "store_floor", softBox(-hx + 0.05, hx - 0.05, 0, 0.012, -hz + 0.05, hz - 0.05, TINY));
  const front = (g: Geo) => placed(g, faceYaw(0, 1), 0, 0, hz);
  const back = (g: Geo) => placed(g, faceYaw(0, -1), 0, 0, -hz);
  const east = (g: Geo) => placed(g, faceYaw(1, 0), hx, 0, 0);
  const west = (g: Geo) => placed(g, faceYaw(-1, 0), -hx, 0, 0);
  // the counters: full length front and back, the ends between them (the flap in the west one)
  donasCounter(piece, front, 2 * hx, true);
  donasCounter(piece, back, 2 * hx, false);
  donasCounter(piece, east, 2 * hz - 2 * d, false);
  for (const [z0, z1] of [[-hz + d, -0.35], [0.35, hz - d]]) donasCounter(piece, (g) => west(placed(g, 0, 0, 0, (z0 + z1) / 2)), z1 - z0, false);
  // the flap: a lift-up top on a piano hinge over a swing door
  part(piece, "laminate", west(softBox(-d, 0.02, counter - 0.04, counter, -0.34, 0.34, { r: 0.015, e: 0.012, steps: 2, corner: 2 })));
  fine(piece, "chrome", west(tubePath([[-d + 0.02, counter + 0.002, -0.34], [0.0, counter + 0.002, -0.34]], 0.005, 0.005, 6, 1)));
  part(piece, "wood_grey", west(softBox(-0.05, -0.02, DN.kick + 0.01, counter - 0.06, -0.33, 0.33, { r: 0.01, e: 0.006, steps: 1, corner: 2 })));
  fine(piece, "chrome", west(orient(lathe(0, 0, [[0, 0], [0.012, 0], [0.012, 0.008], [0.006, 0.014], [0, 0.016]], 10), [1, 0, 0], [-0.02, 0.6, 0.27])));
  // the pastry case on the front counter: a curved glass front, glass top and two glass tiers; trays with what is left
  const [cz0, cz1] = [-1.6, 1.6];
  const caseFrame = (g: Geo) => front(g);
  // the curved front: from the counter's front edge up and back to the top, bulging out (a quarter ellipse)
  const glassRings = [cz0 + 0.03, cz1 - 0.03].map((z) => Array.from({ length: 9 }, (_, k): V3 => {
    const t = (k / 8) * (Math.PI / 2);
    return [-0.04 - 0.46 * (1 - Math.cos(t)), counter + 0.43 * Math.sin(t), z];
  }));
  part(piece, "shop_glass", caseFrame(loft(glassRings, false, [-0.5, counter + 0.05, 0])));
  part(piece, "shop_glass", caseFrame(softBox(-d + 0.02, -0.5, counter + 0.43, counter + 0.436, cz0 + 0.03, cz1 - 0.03, GLASS)));
  for (const z of [cz0, cz1 - 0.03]) part(piece, "alu", caseFrame(softBox(-d + 0.02, -0.03, counter, counter + 0.44, z, z + 0.03, SMALL))); // the end frames
  part(piece, "alu", caseFrame(softBox(-d + 0.02, -0.5, counter + 0.425, counter + 0.445, cz0, cz1, SMALL)));
  for (const y of [counter + 0.005, counter + 0.2]) {
    part(piece, y > counter + 0.1 ? "shop_glass" : "chrome", caseFrame(softBox(-d + 0.04, -0.1, y, y + 0.008, cz0 + 0.04, cz1 - 0.04, y > counter + 0.1 ? GLASS : TINY)));
    // trays: three or four per tier, mostly empty, a few donuts left in some
    for (let z = cz0 + 0.1; z < cz1 - 0.35; z += 0.42) {
      fine(piece, "alu", caseFrame(softBox(-0.45, -0.13, y + 0.008, y + 0.02, z, z + 0.36, { r: 0.01, e: 0.004, steps: 1, corner: 2 })));
      const left = r() < 0.5 ? Math.floor(r() * 4) : 0;
      for (let q = 0; q < left; q++) donut(piece, caseFrame, -0.37 + (q % 2) * 0.14, y + 0.02, z + 0.09 + Math.floor(q / 2) * 0.16, pick(r, ["food_pink", "rest_brown", "candy_white", "candy_yellow"]), r);
      if (r() < 0.4) fine(piece, "candy_white", caseFrame(softBox(-0.13, -0.11, y + 0.02, y + 0.08, z + 0.14, z + 0.22, TINY))); // a price card
    }
  }
  // the coffee station on the east counter: an espresso machine, the grinder, cups stacked on the warmer
  const ec = (g: Geo) => east(g);
  part(piece, "chrome", ec(softBox(-0.5, -0.1, counter, counter + 0.42, -0.4, 0.3, { r: 0.02, e: 0.015, steps: 2, corner: 2 })));
  part(piece, "tv_plastic", ec(softBox(-0.48, -0.12, counter + 0.42, counter + 0.47, -0.38, 0.28, SMALL)));
  for (const z of [-0.22, 0.1]) {
    fine(piece, "chrome", ec(lathe(-0.12, z, [[0, counter + 0.2], [0.04, counter + 0.2], [0.045, counter + 0.24], [0.03, counter + 0.27], [0, counter + 0.27]], 12)));
    fine(piece, "tv_plastic", ec(tubePath([[-0.08, counter + 0.21, z], [0.06, counter + 0.2, z + 0.02]], 0.012, 0.012, 6, 1))); // the portafilter's handle
  }
  fine(piece, "steel", ec(softBox(-0.3, -0.06, counter, counter + 0.03, -0.38, 0.28, TINY))); // the drip tray
  for (let q = 0; q < 6; q++) fine(piece, "china", ec(lathe(-0.28 + (q % 3) * 0.08, -0.15 + Math.floor(q / 3) * 0.1, [[0, counter + 0.47], [0.028, counter + 0.47], [0.036, counter + 0.54], [0.03, counter + 0.54]], 10)));
  part(piece, "tv_plastic", ec(lathe(-0.3, 0.5, [[0, counter], [0.08, counter], [0.08, counter + 0.3], [0.06, counter + 0.32], [0.09, counter + 0.5], [0, counter + 0.52]], 12)));
  // the till and the napkins on the west counter
  part(piece, "tv_plastic", west(softBox(-0.45, -0.12, counter, counter + 0.12, 0.45, 0.8, { r: 0.015, e: 0.01, steps: 2, corner: 2 })));
  fine(piece, "display", west(softBox(-0.42, -0.4, counter + 0.12, counter + 0.28, 0.5, 0.75, TINY)));
  fine(piece, "chrome", west(softBox(-0.35, -0.2, counter, counter + 0.12, -0.8, -0.65, SMALL)));
  // the back counter: a drinks cooler with a glass door, stacks of donut boxes, a roll of bags
  const bc = (g: Geo) => back(g);
  part(piece, "tv_plastic", bc(softBox(-d + 0.02, -0.02, counter, counter + 0.9, 0.8, 1.45, { r: 0.012, e: 0.01, steps: 2, corner: 2 })));
  part(piece, "shop_glass", bc(softBox(-0.03, -0.015, counter + 0.06, counter + 0.84, 0.85, 1.4, GLASS)));
  for (const y of [counter + 0.25, counter + 0.5, counter + 0.72]) for (let z = 0.88; z < 1.38; z += 0.07) fine(piece, pick(r, ["candy_red", "candy_orange", "candy_green", "rest_brown", "candy_white"]), bc(lathe(-0.12, z, [[0, y], [0.028, y], [0.028, y + 0.13], [0.012, y + 0.16], [0.012, y + 0.18], [0, y + 0.18]], 8)));
  for (let s = 0; s < 3; s++) {
    const z = -1.4 + s * 0.42;
    const n = 2 + Math.floor(r() * 5);
    for (let q = 0; q < n; q++) part(piece, q % 2 ? "candy_white" : "food_pink", bc(softBox(-0.48, -0.12, counter + q * 0.075, counter + q * 0.075 + 0.07, z, z + 0.32, { r: 0.004, e: 0.003, steps: 1, corner: 1 })));
  }
  // the four posts, chrome tubes from the counters' corners up to the canopy
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) part(piece, "chrome", lathe(sx * (hx - 0.12), sz * (hz - 0.12), [[0.035, counter], [0.035, band0], [0, band0 + 0.001]], 12));
  // the menu boards hung under the canopy on the long faces, three each, on short chains
  [front, back].forEach((at, side) => {
    for (let k = 0; k < 3; k++) {
      const [z0, z1] = [-2.1 + k * 1.4 + 0.03, -2.1 + (k + 1) * 1.4 - 0.03];
      part(piece, "arcade_white", at(softBox(-0.12, -0.1, menu0, menu1, z0, z1, { r: 0.005, e: 0.004, steps: 1, corner: 2 })));
      const n = side * 3 + k;
      const yaw = side ? faceYaw(0, -1) : faceYaw(0, 1);
      framePic(piece, `pic_donas_menu_${n}`, donasMenuSvg(n, z1 - z0), yaw, [0, 0, side ? -hz : hz], -0.0995, menu0 + 0.01, menu1 - 0.01, z0 + 0.01, z1 - 0.01);
      for (const z of [z0 + 0.1, z1 - 0.1]) fine(piece, "chrome", at(tubePath([[-0.11, menu1, z], [-0.11, band0, z]], 0.003, 0.003, 4, 1)));
    }
  });
  // the canopy: a white band round a rounded rectangle, a soffit with downlights, the top; its name on the straight runs
  const [chx, chz] = [hx + 0.05, hz + 0.05];
  part(piece, "arcade_white", band(0, 0, chx, chz, cr, [[0, band0], [0.018, band0 + 0.004], [0.022, band0 + 0.02], [0.022, band1 - 0.02], [0.018, band1 - 0.004], [0, band1]], 4));
  part(piece, "arcade_white", cap(roundedLoop(0, 0, chx, chz, cr, 4).map(([x, z]): V3 => [x, band1, z]), [0, 1, 0], [0, band1, 0]));
  part(piece, "arcade_white", cap(roundedLoop(0, 0, chx, chz, cr, 4).map(([x, z]): V3 => [x, band0, z]).reverse(), [0, -1, 0], [0, band0, 0]));
  for (const x of [-1.5, 0, 1.5]) for (const z of [-0.6, 0.6]) downlight(piece, x, z, band0);
  const runL = 2 * (chx - cr);
  const runS = 2 * (chz - cr);
  for (const [yaw, t, L, long] of [[faceYaw(0, 1), [0, 0, chz + 0.0235], runL, true], [faceYaw(0, -1), [0, 0, -chz - 0.0235], runL, true], [faceYaw(1, 0), [chx + 0.0235, 0, 0], runS, false], [faceYaw(-1, 0), [-chx - 0.0235, 0, 0], runS, false]] as [number, V3, number, boolean][])
    framePic(piece, long ? "pic_donas_long" : "pic_donas_short", donasBandSvg(long), yaw, t, 0, band0 + 0.03, band1 - 0.03, -L / 2 + 0.03, L / 2 - 0.03);
  // the black box on top, a big donut on both long faces
  part(piece, "mount", softBox(-0.8, 0.8, band1, band1 + 1.0, -0.28, 0.28, { r: 0.02, e: 0.015, steps: 2, corner: 2 }));
  for (const s of [-1, 1]) {
    bigDonut(piece, [0, 0, s], [0, band1 + 0.5, s * 0.3], 0.3, 0.12, "food_bun", "rest_brown", r);
    for (const [x, y] of [[-0.75, band1 + 0.05], [0.75, band1 + 0.05], [-0.75, band1 + 0.95], [0.75, band1 + 0.95]]) fine(piece, "chrome", orient(boltHead(0.006, false), [0, 0, s], [x, y, s * 0.281]));
  }
  // an inflatable donut, the size of a pool ring, leaning on the west counter
  const lean = 0.3;
  bigDonut(piece, [-Math.cos(lean), Math.sin(lean), 0.25], [-hx - 0.2, 0.55, 0.85], 0.36, 0.17, "pvc_yellow", "arcade_pink", r);
  return piece;
}

// ---- the bridge cafe's bistro sets and the floor 1 ottomans (Poly Haven, CC0) -----------------------------------

const CHAIR_FILE = "scripts/kit/polyhaven/cafe_chair.glb";
const TABLE_FILE = "scripts/kit/polyhaven/cafe_table.glb";
const OTTOMAN_FILE = "scripts/kit/polyhaven/ottoman.glb";
const CHAIR_SRC = await importedGeo(CHAIR_FILE);
const TABLE_SRC = await importedGeo(TABLE_FILE);
const OTTOMAN_SRC = await importedGeo(OTTOMAN_FILE);
// The file's chair stands turned (the set was laid out round its table): its seat's middle at (0.062, 0.665) and the
// back's at (0.118, 0.818), in the file's x and z. Here it is moved to the origin and turned to face +x, as the kit's
// chairs do. The table is a 0.69 m square, square to the axes, its middle at (-0.08, 0.072).
const CHAIR_FACE: [number, number] = [0.062 - 0.118, 0.665 - 0.818];
const CHAIR = placed(placed(CHAIR_SRC, 0, -0.062, 0, -0.665), Math.atan2(CHAIR_FACE[1], CHAIR_FACE[0]), 0, 0, 0);
const TABLE = placed(TABLE_SRC, 0, 0.08, 0, -0.072);
/** The bistro table with a folding chair either side (along x). `closed`: both chairs pushed in square, as the staff
 *  leave them for the night; otherwise one pushed back and turned, as if someone just got up. */
function cafeSet(closed: boolean): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.95, hz: 0.36, h: 0.78 }, radius: 1.0, textured: { cafe_table: TABLE_FILE, cafe_chair: CHAIR_FILE } };
  addTo((piece.parts.cafe_table ??= new Geo()), TABLE);
  for (const s of [-1, 1]) {
    const yaw = s < 0 ? 0 : Math.PI; // facing the table
    let g: Geo;
    if (closed) g = placed(CHAIR, yaw, s * 0.42, 0, 0); // pushed in, the seat's front under the table
    else if (s > 0) g = placed(CHAIR, yaw + 0.5, 0.78, 0, 0.12); // pushed back, turned away
    else g = placed(CHAIR, yaw, -0.5, 0, 0);
    addTo((piece.parts.cafe_chair ??= new Geo()), g);
  }
  return piece;
}

function ottoman(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.44, hz: 0.31, h: 0.46 }, radius: 0.55, textured: { ottoman: OTTOMAN_FILE } };
  addTo((piece.parts.ottoman ??= new Geo()), OTTOMAN_SRC);
  return piece;
}

export const ATRIUM_B_PIECES: Record<string, () => Piece> = {
  kiosk_isla_pulso: kioskIslaPulso,
  kiosk_isla_voltio: kioskIslaVoltio,
  kiosk_donas: kioskDonas,
  cafe_set: () => cafeSet(false),
  cafe_set_closed: () => cafeSet(true),
  ottoman,
};
