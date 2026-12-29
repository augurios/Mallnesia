// Kit pieces: small models repeated through the mall (generated here now, hand-modelled later: a piece is
// just a GLB with one node per material plus a "collider" node, so a hand-made file can replace a
// generated one without changing anything else). Each piece is built around its own origin: x and z centred,
// y = 0 on the floor, and is written to public/models/kit/<name>.glb by scripts/build-props.mts.
//
// Detail standard (docs/art_style_reference.md, "Kit piece detail standard"): the reference props have rounded
// edges, real profiles, ornament (moldings, framed panels, beads), hardware (bolts, hinges, escutcheons) and
// worn surfaces. So nothing here is a plain box: pieces are built from the soft primitives in ./soft.mts, every
// piece carries its hardware and moldings, and scripts/kit/wear.mts bakes where it is worn and dirty.
import { Geo, type V3, addTo, rockGeo, prismGeo, facedQuad } from "../blockout/geo.mts";
import { STAGE, STAGE_H, STAGE_FOOT } from "../../src/engine/stage.ts";
import { EL, CAR, COP, COP_FACE, CAR_BUTTONS, CALL, LANDING_INDICATOR, CAR_INDICATOR } from "../../src/engine/elevators-geom.ts";
import { band, boltHead, cap, cord, loft, oriented, plate, placed, rectPath, roundedLoop, softBox, type SoftBox, sweep, tubePath, turned as lathe, warped } from "./soft.mts";
import { importedGeo } from "./imported.mts";
import { POSTERS } from "./posters.mts";
import { BRANDS, type Brand, type Kitchen, fasciaSvg, signSvg, menuSvg, counterSvg, vacantFasciaSvg, vacantPaperSvg, sodaSvg, SIGN_PX, PAPER_PX, FASCIA_PX, PROMOS } from "./restaurants.mts";
import { MEMO, MEMO_SIZE } from "./memo.mts";
import { entrySvg, plaqueSvg, changerSvg, dryerSvg, wetFloorSvg } from "./bath-signs.mts";
import { type ClawStyle, CLAW_STYLES, clawMarqueeSvg, clawFrontSvg, clawSideSvg, clawDeckSvg, doubleMarqueeSvg, doubleFrontSvg, capsuleCardSvg, capsuleHeaderSvg, gumballStickerSvg, changerPanelSvg, rulesBannerSvg } from "./arcade.mts";
import { STORE_BRANDS, STORE_PROMOS, STORE_BOX_UV, PROMO_STORE_PX, RENT_PX, type StoreBrand, type Trade, storeFasciaSvg, storeVacantFasciaSvg, eyeChartSvg, rentSvg, multitiendaSvg } from "./stores.mts";
import { CAR_PIECES } from "./cars.mts";
import { playSignSvg, closedCardSvg, CLOSED_PX, jewelFasciaSvg, jewelCardSvg, JEWEL_CARD_PX, techHeaderSvg, repairSignSvg, REPAIR_PX } from "./playarea.mts";
import { salidaSvg } from "./exit-sign.mts";
import { ATRIUM_B_PIECES } from "./atrium-b.mts";
import { ATRIUM_FLOOR_PIECES } from "./atrium-floor.mts";
import { miniHeaderSvg } from "./atrium-floor-art.mts";
import { BOARD_SVG, boardUv, type BoardPaper, calendarSvg, keyIndexSvg, lockerLabelsSvg, dvrFaceSvg, logPageSvg, doorPlacardSvg, keyTagSvg } from "./security-papers.mts";
import { LOG_PAPER } from "../../src/engine/security.ts";

export interface Piece {
  /** Geometry by material name (see scripts/blockout/palette.mts), or by part name for a `textured` part. */
  parts: Record<string, Geo>;
  /** Collision box, centred on the origin: half width in x, half depth in z, and height. It is invisible. */
  collider: { hx: number; hz: number; h: number };
  /** Collision boxes in place of the one `collider` box (an elevator landing: either side of its doorway, which the game
   *  closes with its own leaves). `collider` still gives the piece's size for placement and the nav map. */
  solids?: { x0: number; x1: number; z0: number; z1: number; h: number }[];
  /** Placement keeps every cell within this radius of the origin walkable, plus the aisle the rule asks for. */
  radius: number;
  /** A piece that stands with its back (local -x) to a wall, front facing +x. The collider's hx is its half depth. */
  wall?: boolean;
  /** A shop front: placed only by a "fronts" rule, in bays along the shop walls (see scripts/build-props.mts). */
  front?: boolean;
  /** Parts drawn with an imported model's own textured material: part name -> the file it came from (scripts/kit/imported.mts). */
  textured?: Record<string, string>;
  /** Parts drawn with a picture: part name -> an SVG document, rendered to a JPEG at build time (scripts/build-props.mts) and
   *  carried in the piece file as the part's own texture, mapped by the part's uv (0,0 the picture's top left). Like
   *  `textured` parts they are left out of the wear bake and need no far version. For printed things (posters). */
  images?: Record<string, string>;
  /** Largest quad before the wear bake, meters: the piece is cut into even grids (refineQuads), not split at
   *  midpoints (refine, 0.3 m), which streaks the wear on long flat faces. For large pieces. */
  refine?: number;
  /** The far version's error, meters (default 0.01, see scripts/build-props.mts). Large pieces seen mostly from afar can take more. */
  farError?: number;
  /** Its share of the game's LOD distance (default 1): a store's fit-out, dense small stock seen through glass, goes
   *  to its far version at half the distance, so a hall of stores does not draw every shelf in it. */
  lod?: number;
  /** How far it is drawn at most, meters (default: as far as the fog). What is only seen through a shop's dark glass
   *  is not worth drawing from across the mall: every unit within the fog would be drawn, walls or not. */
  draw?: number;
  /** It closes an opening the blockout leaves in a wall for it (a store's room behind its front, a restaurant's
   *  shell): it may not have a `draw` limit (scripts/build-props.mts refuses one; shop fronts, `front`, count too), and
   *  the game draws it even past the fog (props.ts), since culled it would leave a hole onto the night sky, which the
   *  fog does not touch. An island and the sides drawn round it count too. */
  closes?: boolean;
  /** The piece without its fine details (see fine()), by material: when set, the far version is simplified from
   *  this instead of from `parts`. For large pieces seen mostly from afar, where small parts would cost most of it. */
  coarse?: Record<string, Geo>;
  /** A far version made with the piece (by material), drawn as it is: not simplified, only given its wear bake. For
   *  modeled pieces whose thin parts the simplifier would prune (the garage's cars, scripts/kit/cars.mts). */
  far?: Record<string, Geo>;
  /** Hangs above head height (a TV from the ceiling): it has no collider, blocks no floor or nav cells, and may hang
   *  over other pieces. Placed by "place" entries only. */
  overhead?: boolean;
  /** Lies flat on a surface (a sticker): like `overhead`, it has no collider and blocks no floor or nav cells. */
  decal?: boolean;
  /** Other pieces drawn at the same place and turn wherever this one is placed: parts many pieces share, downloaded
   *  and drawn once (the restaurants' shell, kitchen and equipment). */
  with?: string[];
  /** Drawn only with another piece (its `with`): never placed on its own, no collider (the other piece has it). */
  companion?: boolean;
  /** Stands on a whole solid block, served from all four sides (an "islands" entry in props.json): on each side the
   *  pieces of `sides` are drawn (side k gets sides[k % sides.length]), turned to face out (their +x), `reach` meters
   *  from its centre. */
  island?: { sides: string[][]; reach: number };
}

const part = (piece: Piece, material: string, g: Geo) => {
  addTo((piece.parts[material] ??= new Geo()), g);
  if (piece.coarse) addTo((piece.coarse[material] ??= new Geo()), g);
};
/** A small detail (screws, handles, beads, rails): drawn near, left out of a piece's far version when it has `coarse`. */
const fine = (piece: Piece, material: string, g: Geo) => addTo((piece.parts[material] ??= new Geo()), g);
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---- the food court chair -----------------------------------------------------------------------------

type Row = [x: number, y: number, halfWidth: number, wrap: number];

// A chair's side profile, front lip of the seat to the top of the back (chair faces +x). The seat is dished
// and the back rises from it in one piece, narrow at the waist and wider at the shoulders. `wrap` is how
// far the sides curl toward the sitter (0 = the seat: its sides curl up a little instead).
const SHELL: Row[] = [
  [0.23, 0.475, 0.2, 0],
  [0.2, 0.455, 0.215, 0],
  [0.1, 0.44, 0.225, 0],
  [0.0, 0.43, 0.225, 0],
  [-0.1, 0.435, 0.22, 0],
  [-0.18, 0.46, 0.2, 0.3],
  [-0.22, 0.52, 0.17, 0.7],
  [-0.245, 0.6, 0.165, 1],
  [-0.265, 0.7, 0.19, 1],
  [-0.28, 0.79, 0.215, 1],
  [-0.285, 0.86, 0.21, 1],
  [-0.275, 0.905, 0.16, 1],
  [-0.26, 0.925, 0.08, 1],
];

/** Catmull-Rom through the rows, `sub` points per span. */
function smooth(rows: Row[], sub: number): Row[] {
  const out: Row[] = [];
  for (let k = 0; k < rows.length - 1; k++) {
    const p = [rows[Math.max(k - 1, 0)], rows[k], rows[k + 1], rows[Math.min(k + 2, rows.length - 1)]];
    for (let q = 0; q < sub; q++) {
      const t = q / sub;
      out.push([0, 1, 2, 3].map((c) => 0.5 * (2 * p[1][c] + (-p[0][c] + p[2][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (-p[0][c] + 3 * p[1][c] - 3 * p[2][c] + p[3][c]) * t * t * t)) as Row);
    }
  }
  out.push(rows[rows.length - 1]);
  return out;
}

/** The molded shell of a chair: one curved plate with a real thickness, rolled rim at the sides. */
function shellGeo(): Geo {
  const smoothRows = smooth(SHELL, 2);
  // support rows and columns a centimetre or so in from the rim, as a modeller would add: they keep the rim's
  // baked wear (scripts/kit/wear.mts) on the rim instead of smearing it across the seat
  const lerp = (a: Row, b: Row, t: number) => a.map((v, k) => v + (b[k] - v) * t) as Row;
  const last = smoothRows.length - 1;
  const rows = [smoothRows[0], lerp(smoothRows[0], smoothRows[1], 0.35), ...smoothRows.slice(1, last), lerp(smoothRows[last], smoothRows[last - 1], 0.3), smoothRows[last]];
  const ts = [-1, -0.95, -0.66, -0.33, 0, 0.33, 0.66, 0.95, 1];
  const grid = rows.map(([x, y, w, wrap]) =>
    ts.map((t): V3 => [x + wrap * 0.075 * t * t, y + (1 - wrap) * 0.035 * t * t, t * w]),
  );
  return plate(grid, 0.005, [1, 1, 0]);
}

const SHELL_GEO = shellGeo();

/** A rubber foot cap. */
const foot = (x: number, z: number) => lathe(x, z, [[0, 0], [0.015, 0], [0.0172, 0.006], [0.0135, 0.026], [0, 0.026]], 6);

/** A food-court chair for one person, facing +x: a red molded shell on four grey tube legs joined by rails. */
function chair(into: Piece, yaw: number, tx: number, tz: number) {
  const at = (g: Geo) => placed(g, yaw, tx, 0, tz);
  part(into, "plastic", at(SHELL_GEO));
  for (const s of [-1, 1]) {
    const z = 0.19 * s;
    part(into, "chair_leg", at(tubePath([[0.215, 0.026, z * 1.08], [0.203, 0.22, z * 1.03], [0.19, 0.43, z]], 0.0125, 0.0125, 6, 2))); // front leg
    part(into, "chair_leg", at(tubePath([[-0.2, 0.026, z * 1.1], [-0.19, 0.24, z * 1.03], [-0.17, 0.43, z], [-0.2, 0.5, z * 0.95], [-0.225, 0.58, z * 0.9]], 0.0125, 0.0125, 6, 2))); // rear leg, up to the back
    part(into, "chair_leg", at(tubePath([[0.2, 0.3, z * 1.04], [-0.185, 0.3, z * 1.04]], 0.0095, 0.0095, 5, 1))); // side rail
    part(into, "steel", at(foot(0.215, z * 1.08)));
    part(into, "steel", at(foot(-0.2, z * 1.1)));
    // weld beads where the rail meets the legs
    for (const x of [0.2, -0.185]) part(into, "chair_leg", at(oriented(lathe(0, 0, [[0.0098, -0.006], [0.0135, -0.003], [0.0135, 0.003], [0.0098, 0.006]], 8), [1, 0, 0], [x - Math.sign(x) * 0.012, 0.3, z * 1.04])));
    // mounting tabs under the seat, each held to the shell by a dome-head screw on its outer face
    for (const x of [0.17, -0.15]) {
      part(into, "chair_leg", at(softBox(x - 0.03, x + 0.03, 0.418, 0.432, z - 0.016, z + 0.016, { r: 0.006, e: 0.003, steps: 1, corner: 2 })));
      part(into, "steel", at(oriented(boltHead(0.0045, false), [0, 0, s], [x, 0.425, z + s * 0.016])));
    }
    // the back is screwed to the rear legs where they rise behind it
    part(into, "steel", at(oriented(boltHead(0.005, false), [-1, 0, 0], [-0.226, 0.56, z * 0.91])));
  }
  part(into, "chair_leg", at(tubePath([[0.19, 0.4, -0.19], [0.19, 0.4, 0.19]], 0.009, 0.009, 5, 1))); // brace under the seat front
}

// ---- the table set --------------------------------------------------------------------------------------

/** A rectangular white table with a black edge, a square post and a black cross foot, two chairs on each long side. */
function tableSet(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.75, hz: 0.95, h: 1.3 }, radius: 1.3 };
  part(piece, "steel", softBox(-0.45, 0.45, 0.713, 0.752, -0.35, 0.35, { r: 0.05, e: 0.012, steps: 2, corner: 2 })); // the black edge band
  part(piece, "steel", band(0, 0, 0.45, 0.35, 0.05, cord(-0.001, 0.7325, 0.0035, 4), 2)); // its center ridge (a T-molding)
  part(piece, "laminate", softBox(-0.44, 0.44, 0.75, 0.7565, -0.34, 0.34, { r: 0.04, e: 0.002, steps: 1, corner: 2, flatBottom: true })); // the white top
  // under the top: a mounting plate, its four screws
  part(piece, "steel", softBox(-0.16, 0.16, 0.703, 0.714, -0.16, 0.16, { r: 0.02, e: 0.004, steps: 1, corner: 2 }));
  for (const [x, z] of [[-0.13, -0.13], [-0.13, 0.13], [0.13, -0.13], [0.13, 0.13]]) part(piece, "chair_leg", oriented(boltHead(0.006), [0, -1, 0], [x, 0.703, z]));
  part(piece, "steel", softBox(-0.05, 0.05, 0.07, 0.704, -0.105, 0.105, { r: 0.022, e: 0.01, steps: 2, corner: 2 })); // the post
  part(piece, "steel", band(0, 0, 0.05, 0.105, 0.022, [[0, 0.62], [0.006, 0.625], [0.006, 0.64], [0, 0.645]], 2)); // a collar near the top
  // the post's base flange, bolted down to the cross foot
  part(piece, "steel", softBox(-0.095, 0.095, 0.055, 0.075, -0.15, 0.15, { r: 0.03, e: 0.006, steps: 2, corner: 2 }));
  for (const [x, z] of [[-0.07, -0.12], [-0.07, 0.12], [0.07, -0.12], [0.07, 0.12]]) part(piece, "chair_leg", oriented(boltHead(0.0075), [0, 1, 0], [x, 0.075, z]));
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    // the cross foot: an arm that tapers a little and dips toward its ends
    const arm = softBox(-0.34, 0.34, 0.012, 0.055, -0.03, 0.03, { r: 0.012, e: 0.01, steps: 2, corner: 2 });
    part(piece, "steel", placed(warped(arm, ([x, y, z]) => [x, 0.012 + (y - 0.012) * (1 - 0.35 * Math.abs(x) / 0.34), z * (1 - 0.2 * Math.abs(x) / 0.34)]), a, 0, 0, 0));
    for (const end of [-1, 1]) {
      const ex = end * 0.31 * Math.cos(a);
      const ez = -end * 0.31 * Math.sin(a);
      // a levelling glide under each end: a grey disc on a threaded stem, with its lock nut on top of the arm
      part(piece, "chair_leg", lathe(ex, ez, [[0, 0], [0.024, 0], [0.026, 0.004], [0.02, 0.008], [0.006, 0.009], [0.006, 0.014], [0, 0.014]], 12));
      part(piece, "chair_leg", oriented(boltHead(0.008), [0, 1, 0], [ex, 0.04, ez]));
    }
  }
  for (const side of [-1, 1])
    for (const x of [-0.24, 0.24]) chair(piece, side > 0 ? Math.PI / 2 : -Math.PI / 2, x, side * 0.6);
  return piece;
}

// ---- the red padded bench -------------------------------------------------------------------------------

/** A red padded bench against a wall, like the one by the kiosks: a dark plinth, a puffy cushion and a leaning,
 *  rounded back, every cushion edge finished with a welt (piping) as upholstery is. */
function bench(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.28, hz: 0.92, h: 1.0 }, radius: 1.0, wall: true };
  part(piece, "steel", softBox(-0.235, 0.215, 0.085, 0.385, -0.875, 0.875, { r: 0.035, e: 0.014, steps: 3 })); // the plinth
  part(piece, "steel", softBox(-0.215, 0.185, 0.03, 0.09, -0.85, 0.85, { r: 0.03, e: 0.008, steps: 2 })); // the toe-kick, set back
  part(piece, "steel", band(-0.01, 0, 0.225, 0.875, 0.035, cord(0.001, 0.372, 0.005, 4))); // a bead under the cushion
  for (const x of [-0.17, 0.14]) for (const z of [-0.8, 0.8]) part(piece, "chair_leg", lathe(x, z, [[0, 0], [0.022, 0], [0.024, 0.006], [0.014, 0.01], [0.009, 0.012], [0.009, 0.034], [0, 0.034]], 10)); // levelling feet
  // the seat cushion, its front pulled into shallow wrinkles where the vinyl wraps under
  const seat = softBox(-0.27, 0.27, 0.38, 0.5, -0.905, 0.905, { r: 0.07, e: 0.045, steps: 4, corner: 4, crown: 0.025 });
  part(piece, "vinyl", warped(seat, ([x, y, z]) => {
    const front = Math.max(0, (x - 0.2) / 0.07) * Math.max(0, 1 - Math.abs(y - 0.42) / 0.05);
    return [x - front * 0.003 * (1 + Math.sin(z * 37 + Math.sin(z * 11) * 2)), y, z];
  }));
  part(piece, "vinyl", band(0, 0, 0.27, 0.905, 0.07, cord(-0.0005, 0.4555, 0.0055), 4)); // welt round the top seam
  part(piece, "vinyl", band(0, 0, 0.27, 0.905, 0.07, cord(-0.0005, 0.4245, 0.0055), 4)); // and the bottom seam
  // the back cushion: built upright, then leaned away from the sitter and curled a little at the ends; its welts
  // and the seam between its two panels are built upright too and bent the same way
  const lean = ([x, y, z]: V3): V3 => {
    const t = (y - 0.46) / 0.52;
    return [x - 0.2 - 0.09 * t * t + 0.035 * (z / 0.9) ** 2 * (0.4 + t), y, z];
  };
  part(piece, "vinyl", warped(softBox(-0.105, 0.105, 0.46, 0.98, -0.905, 0.905, { r: 0.08, e: 0.05, steps: 4, corner: 4, crown: 0.02 }), lean));
  const welt = (y0: number, y1: number) => {
    // a welt running round the cushion's face: down both ends and along the top
    const path: V3[] = [];
    for (let k = 0; k <= 8; k++) path.push([0.105, y0 + ((y1 - y0) * k) / 8, -0.83]);
    for (let k = 1; k < 16; k++) path.push([0.105, y1 + 0.004 * Math.sin((Math.PI * k) / 16), -0.83 + (1.66 * k) / 16]);
    for (let k = 8; k >= 0; k--) path.push([0.105, y0 + ((y1 - y0) * k) / 8, 0.83]);
    return path;
  };
  part(piece, "vinyl", warped(tubePath(welt(0.5, 0.93), 0.0055, 0.0055, 6, 1), lean));
  part(piece, "vinyl", warped(tubePath([[0.105, 0.74, -0.82], [0.107, 0.74, 0], [0.105, 0.74, 0.82]], 0.0035, 0.0035, 6, 4), lean)); // the stitched seam between the back's two panels
  part(piece, "steel", tubePath([[-0.17, 0.505, -0.86], [-0.17, 0.505, 0.86]], 0.004, 0.004, 5, 1)); // the crease where seat and back meet
  return piece;
}

// ---- the waste bin --------------------------------------------------------------------------------------

/** A round waste bin: a fluted dark body on a foot ring, a rolled rim, a grey band held by rivets, and a black
 *  liner folded over the edge. */
function bin(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.25, hz: 0.25, h: 1.0 }, radius: 0.3, wall: true };
  const body: [number, number][] = [
    [0, 0.004], [0.185, 0.004], [0.197, 0.012], [0.198, 0.03], [0.214, 0.042], [0.222, 0.06], [0.224, 0.09], [0.224, 0.2], [0.226, 0.38], [0.226, 0.46], [0.226, 0.55], [0.228, 0.75], [0.228, 0.78],
    [0.234, 0.805], [0.238, 0.83], [0.234, 0.855], [0.224, 0.866], [0.212, 0.862], [0.208, 0.84], [0.205, 0.55], [0.2, 0.06], [0, 0.06],
  ];
  // 24 shallow vertical flutes pressed into the outside, between the foot and the rim (built into the rings, so
  // the normals follow them)
  const sides = 96;
  const rings = body.map(([r, y], i): V3[] =>
    Array.from({ length: sides }, (_, k): V3 => {
      const a = (k / sides) * Math.PI * 2;
      const outside = i < 13 && y > 0.09 && y < 0.78;
      const fade = outside ? Math.min(1, (y - 0.09) / 0.03, (0.78 - y) / 0.03) : 0;
      const rr = r * (1 - 0.022 * fade * Math.max(0, Math.cos(a * 24)) ** 2);
      return [Math.cos(a) * rr, y, Math.sin(a) * rr];
    }),
  );
  part(piece, "steel", loft(rings, true, [0, 0.004, 0]));
  part(piece, "chair_leg", lathe(0, 0, [[0.2262, 0.4], [0.2296, 0.408], [0.2304, 0.43], [0.2296, 0.438], [0.2272, 0.445]], 48)); // the band
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + Math.PI / 24;
    part(piece, "chair_leg", oriented(boltHead(0.004, false), [Math.cos(a), 0, Math.sin(a)], [Math.cos(a) * 0.229, 0.4225, Math.sin(a) * 0.229])); // its rivets
  }
  part(piece, "steel", lathe(0, 0, [[0.209, 0.5], [0.21, 0.86], [0.222, 0.905], [0.236, 0.88], [0.245, 0.83]], 24)); // the liner, folded over the rim
  part(piece, "chair_leg", lathe(0, 0, [[0.19, 0], [0.205, 0], [0.207, 0.006], [0.2, 0.012], [0.19, 0.012]], 24)); // a rubber foot ring
  return piece;
}

// ---- the planter ---------------------------------------------------------------------------------------

/** One broad leaf: an oval blade with a pointed tip, a folded midrib, a wavy edge, arching up and over from its stalk. */
function blade(len: number, lift: number, droop: number, phase: number): Geo {
  const rows = 6;
  const cols = 5;
  const grid = Array.from({ length: rows }, (_, i): V3[] => {
    const s = i / (rows - 1);
    const w = Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 0.85) * len * 0.4;
    const x = s * len;
    const arch = lift * x - droop * x * x;
    return Array.from({ length: cols }, (_, c): V3 => {
      const t = (c / (cols - 1)) * 2 - 1;
      const wave = 0.014 * len * Math.sin(s * 13 + phase) * t * t; // ruffled margin
      return [x - Math.abs(t) * w * 0.12 * s, arch - Math.abs(t) * w * 0.28 + wave, t * w];
    });
  });
  return plate(grid, 0.002, [0, 1, 0]);
}

/** A concrete planter with white gravel, stones and a lush broad-leaf plant, set against a wall (as beside the kiosks). */
function planter(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.27, hz: 0.62, h: 1.0 }, radius: 0.75, wall: true };
  part(piece, "planter", softBox(-0.25, 0.25, 0.06, 0.45, -0.61, 0.61, { r: 0.05, e: 0.01, steps: 2 })); // the trough
  // the cornice: a cove under a projecting lip, a fillet and a rounded top edge, run all the way round
  part(piece, "planter", band(0, 0, 0.25, 0.61, 0.05, [[0, 0.43], [0.004, 0.432], [0.011, 0.438], [0.016, 0.446], [0.018, 0.452], [0.026, 0.453], [0.027, 0.458], [0.027, 0.49], [0.024, 0.498], [0.016, 0.502], [0, 0.502]]));
  // the plinth: a step out at the bottom with a chamfer, and a shadow gap under it
  part(piece, "planter", band(0, 0, 0.25, 0.61, 0.05, [[0, 0.075], [0.012, 0.068], [0.014, 0.06], [0.014, 0.03], [0.006, 0.026]]));
  part(piece, "planter", softBox(-0.235, 0.235, 0, 0.03, -0.595, 0.595, { r: 0.04, e: 0.006, steps: 1 }));
  // framed recessed panels on the long faces (one per bay) and the ends
  const frame: [number, number][] = [[-0.012, 0], [-0.009, 0.005], [-0.004, 0.007], [0, 0.005], [0.003, 0]];
  for (const sx of [-1, 1]) for (const z of [-0.3, 0.3]) part(piece, "planter", sweep(rectPath([sx * 0.25, 0.255, z], [0, 1, 0], [0, 0, 1], 0.13, 0.24, 0.02), [sx, 0, 0], frame));
  for (const sz of [-1, 1]) part(piece, "planter", sweep(rectPath([0, 0.255, sz * 0.61], [0, 1, 0], [1, 0, 0], 0.13, 0.17, 0.02), [0, 0, sz], frame));
  part(piece, "gravel", softBox(-0.25, 0.25, 0.45, 0.5, -0.61, 0.61, { r: 0.05, e: 0.014, steps: 3, crown: 0.012 }));
  const rnd = rng(7);
  const stones = (piece.parts.stone ??= new Geo());
  for (let i = 0; i < 16; i++) addTo(stones, rockGeo((rnd() * 2 - 1) * 0.19, 0.5, (rnd() * 2 - 1) * 0.55, 0.03 + rnd() * 0.035, 0.022 + rnd() * 0.02, 0.03 + rnd() * 0.03, rnd));
  const leaves = (piece.parts.garden ??= new Geo());
  const stalks = (piece.parts.garden_dark ??= new Geo());
  for (const z of [-0.4, 0, 0.4]) {
    const n = 9;
    for (let i = 0; i < n; i++) {
      // a clump: tall leaves in the middle, shorter ones leaning farther out, each on its own stalk
      const f = i / (n - 1);
      const a = i * 2.4 + rnd() * 0.5; // golden-angle spread
      const h = 0.46 - f * 0.3 + rnd() * 0.12;
      const lean = 0.04 + f * 0.2 + rnd() * 0.05;
      const base: V3 = [(rnd() - 0.5) * 0.08, 0.5, z + (rnd() - 0.5) * 0.08];
      const tip: V3 = [base[0] + Math.cos(a) * lean, base[1] + h, base[2] + Math.sin(a) * lean];
      const mid: V3 = [base[0] + Math.cos(a) * lean * 0.2, base[1] + h * 0.55, base[2] + Math.sin(a) * lean * 0.2];
      addTo(stalks, tubePath([base, mid, tip], 0.011, 0.006, 5, 2));
      const len = 0.3 + (1 - f) * 0.1 + rnd() * 0.1;
      const b = placed(blade(len, 0.5 + rnd() * 0.6, 1.2 + rnd() * 1.2, rnd() * 6), -a + (rnd() - 0.5) * 0.3, tip[0], tip[1], tip[2]);
      addTo(leaves, b);
    }
  }
  return piece;
}

// ---- the tray-return stand ------------------------------------------------------------------------------

/** One food-court tray: a shallow dish with a rim, nested stacks show their lips. */
function tray(y: number, z: number, spin = 0): Geo {
  const hx = 0.235;
  const hz = 0.17;
  const profile: [number, number][] = [[0.014, 0], [0.004, 0.002], [0, 0.009], [0, 0.023], [0.002, 0.028], [0.007, 0.029], [0.011, 0.025], [0.015, 0.011], [0.02, 0.008]];
  const rings = profile.map(([inset, dy]): V3[] => roundedLoop(0, 0, hx - inset, hz - inset, 0.04 - inset * 0.5, 2).map(([x, zz]): V3 => [x, y + dy, zz]));
  const g = loft(rings, true, [0, y + 0.015, 0]);
  addTo(g, cap(rings[rings.length - 1], [0, 1, 0], [0, y + 0.008, 0]));
  return placed(g, spin, 0, 0, z);
}

/** The food court's tray-return stand: a black cabinet on casters with two framed doors, a molded top, and
 *  stacks of red trays on it. */
function trayStand(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.32, hz: 0.5, h: 1.25 }, radius: 0.7, wall: true };
  part(piece, "steel", softBox(-0.3, 0.3, 0.11, 0.84, -0.47, 0.47, { r: 0.02, e: 0.01, steps: 2 })); // the cabinet
  // the top: an overhanging slab with an ogee edge, sitting on a bead
  part(piece, "steel", band(0, 0, 0.3, 0.47, 0.02, cord(0, 0.842, 0.006, 4)));
  part(piece, "steel", band(0, 0, 0.3, 0.47, 0.02, [[0, 0.848], [0.012, 0.85], [0.02, 0.856], [0.022, 0.864], [0.026, 0.872], [0.03, 0.876], [0.03, 0.881], [0.026, 0.885], [0, 0.885]]));
  part(piece, "steel", cap(roundedLoop(0, 0, 0.3, 0.47, 0.02).map(([x, z]): V3 => [x, 0.885, z]), [0, 1, 0]));
  part(piece, "steel", softBox(-0.27, 0.27, 0.07, 0.115, -0.44, 0.44, { r: 0.03, e: 0.01, steps: 2 })); // the kick plate
  part(piece, "chair_leg", band(0, 0, 0.3, 0.47, 0.02, [[-0.005, 0.105], [0.004, 0.108], [0.004, 0.125], [-0.005, 0.128]])); // a scuff strip round the bottom
  const panel: [number, number][] = [[-0.018, 0], [-0.016, 0.006], [-0.01, 0.009], [-0.004, 0.006], [0.0, 0.004], [0.004, 0]];
  for (const z of [-0.23, 0.23]) {
    // a door: a slab standing proud, a raised field framed by a molding, hinges on the outer edge
    part(piece, "steel", softBox(0.292, 0.306, 0.18, 0.8, z - 0.21, z + 0.21, { r: 0.012, e: 0.005, steps: 2 }));
    part(piece, "steel", softBox(0.3, 0.312, 0.25, 0.73, z - 0.14, z + 0.14, { r: 0.015, e: 0.006, steps: 2 })); // the raised field
    part(piece, "steel", sweep(rectPath([0.306, 0.49, z], [0, 1, 0], [0, 0, 1], 0.27, 0.17, 0.02), [1, 0, 0], panel));
    const hz = z + Math.sign(z) * 0.212;
    for (const y of [0.26, 0.72]) part(piece, "chair_leg", lathe(0.304, hz, [[0, -0.035], [0.006, -0.035], [0.007, -0.03], [0.007, 0.03], [0.006, 0.035], [0, 0.035]].map(([r, dy]): [number, number] => [r, y + dy]), 8)); // a barrel hinge
    const handleZ = Math.sign(z) * 0.05; // the handle sits by the middle seam
    part(piece, "chair_leg", tubePath([[0.308, 0.4, handleZ], [0.34, 0.41, handleZ], [0.34, 0.62, handleZ], [0.308, 0.63, handleZ]], 0.01, 0.01, 6, 3));
    for (const y of [0.4, 0.63]) part(piece, "chair_leg", oriented(lathe(0, 0, [[0, 0], [0.016, 0], [0.016, 0.004], [0.012, 0.007], [0, 0.007]], 10), [1, 0, 0], [0.306, y, handleZ])); // its roses
  }
  // the lock between the doors: an escutcheon plate with a dark keyhole
  part(piece, "chair_leg", oriented(softBox(-0.016, 0.016, 0, 0.004, -0.03, 0.03, { r: 0.012, e: 0.002, steps: 1 }), [1, 0, 0], [0.306, 0.7, 0]));
  part(piece, "steel", oriented(softBox(-0.003, 0.003, 0, 0.0045, -0.009, 0.009, { r: 0.003, e: 0.001, steps: 1 }), [1, 0, 0], [0.306, 0.7, 0]));
  // louvres on both ends
  for (const sz of [-1, 1])
    for (let k = 0; k < 6; k++) {
      const y = 0.6 + k * 0.03;
      part(piece, "steel", softBox(-0.15, 0.15, y, y + 0.012, Math.min(sz * 0.466, sz * 0.482), Math.max(sz * 0.466, sz * 0.482), { r: 0.005, e: 0.004, steps: 1 }));
    }
  // corner guards up the front edges
  for (const z of [-0.47, 0.47]) part(piece, "chair_leg", softBox(0.282, 0.304, 0.12, 0.84, z - 0.008, z + 0.008, { r: 0.006, e: 0.004, steps: 1 }));
  for (const [cx, cz] of [[-0.23, -0.4], [-0.23, 0.4], [0.23, -0.4], [0.23, 0.4]]) {
    const wheel = lathe(0, 0, [[0, -0.011], [0.03, -0.011], [0.034, -0.005], [0.034, 0.005], [0.03, 0.011], [0, 0.011]], 12);
    part(piece, "steel", warped(wheel, ([x, y, z]) => [x + cx, 0.036 - z, y + cz])); // the wheel, turned on its side
    part(piece, "chair_leg", softBox(cx - 0.02, cx + 0.02, 0.05, 0.1, cz - 0.03, cz + 0.03, { r: 0.008, e: 0.006, steps: 2 })); // the fork
    part(piece, "chair_leg", oriented(boltHead(0.007), [0, 0, 1], [cx, 0.036, cz + 0.03])); // the axle nut
  }
  for (const z of [-0.24, 0.24]) for (let k = 0; k < 7; k++) part(piece, "plastic", tray(0.885 + k * 0.013, z, (k % 2) * 0.02));
  return piece;
}

// ---- the loose chair ------------------------------------------------------------------------------------

/** One of the food court's chairs on its own, for the night-noise events (src/engine/night-noise.ts): it is never
 *  placed by docs/floorplans/props.json; the game loads it and tips it over, slides it, leaves it lying. Faces +x. */
function chairLoose(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.25, hz: 0.25, h: 0.9 }, radius: 0.5 };
  chair(piece, 0, 0, 0);
  return piece;
}

// ---- shop fronts ----------------------------------------------------------------------------------------

// One bay of shop front, set against a shop block's wall (back at local -x, the hall at +x), the wall running
// along z. Bays stand side by side along the block (scripts/build-props.mts, "fronts"), so a bay's ends are
// built to meet the next one: the pilasters stop 3 cm short of the bay's edge and their moldings reach just to it.
const SF = {
  hz: 2.25, // half the bay's width: 4.5 m, one and a half 3 m grid modules
  hx: 0.25, // half its depth: it stands 0.5 m out from the wall
  top: 3.47, // just under the 3.5 m ceiling
  head: 2.75, // the bulkhead's underside, the top of the opening
  open: 2.0, // half the opening between the pilasters
};

/** A straight molding along z from z0 to z1: `profile` points are (x, y), `inside` a point the surface faces away from. */
function run(profile: [number, number][], z0: number, z1: number, inside: [number, number]): Geo {
  return loft(profile.map(([x, y]): V3[] => [[x, y, z0], [x, y, z1]]), false, [inside[0], inside[1], (z0 + z1) / 2]);
}

// The shutter is Poly Haven's "rollershutter_door" (CC0, clean copy; scripts/kit/import-polyhaven.mts), 1.08 m
// wide and 2.4 m tall: a flat curtain between 5 cm guides with its hood box on top, the slats in its normal map. It
// is fitted to the opening by stretching the curtain and hood along the slats (where the stretch does not show)
// and moving the guides out unchanged, and 15% in height to meet the bulkhead.
const SHUTTER_FILE = "scripts/kit/polyhaven/rollershutter_door.glb";
const SHUTTER = await importedGeo(SHUTTER_FILE);

/** The shutter fitted to an opening `open` either side of the bay's centre and `head` high, its file's front plane
 *  (local z) moved to x = `at` (the shop fronts': hx - 0.3). */
function fittedShutter(open = SF.open, head = SF.head, at = SF.hx - 0.3): Geo {
  const inner = 0.495; // the curtain's half width in the file; the guides are outside it, to 0.54
  const shift = open - 0.54;
  const sxIn = (inner + shift) / inner;
  const sy = head / 2.4;
  const g = new Geo();
  g.uv = SHUTTER.uv!.slice();
  for (let i = 0; i < SHUTTER.pos.length; i += 3) {
    const [x, y, z] = [SHUTTER.pos[i], SHUTTER.pos[i + 1], SHUTTER.pos[i + 2]];
    const [nx, ny, nz] = [SHUTTER.nrm[i], SHUTTER.nrm[i + 1], SHUTTER.nrm[i + 2]];
    const curtain = Math.abs(x) <= inner;
    const wx = curtain ? x * sxIn : x + Math.sign(x) * shift;
    // the file faces +z with x along it; the bay faces +x with z along it: a quarter turn about y
    g.pos.push(z + at, y * sy, -wx);
    const n = [nz, ny / sy, -(curtain ? nx / sxIn : nx)];
    const l = Math.hypot(...n) || 1;
    g.nrm.push(n[0] / l, n[1] / l, n[2] / l);
  }
  g.idx = SHUTTER.idx.slice();
  return g;
}

// ---- the food court's restaurants -----------------------------------------------------------------------

// One restaurant per bay along the food courts' restaurant blocks (docs/floorplans/props.json: an inset "fronts" rule
// that deals every brand out once): a unit 4.5 m wide and 2 m deep standing in the block, its face on the block's wall
// line (the blockout leaves the wall open there, scripts/blockout/fronts.mts). A painted fascia up to the food court's 4.2 m ceiling with the
// brand's band and its sign (a lightbox standing off it, off for the night); a front counter wrapped in the brand's
// graphic under a granite top, three menu boards (lightboxes, off) hung over it; behind it the kitchen: quarry tiles,
// a subway-tiled back wall, a stainless back counter and the equipment the brand cooks with (GEAR). No shutter: the counters
// stand open at night, as food court counters do. The mall's partitions close each unit off from the next. The brands,
// their artwork and their menus are in ./restaurants.mts. Back at local -x (the block's wall), the food court at +x.
const RS = { hx: 1.0, hz: 2.25, top: 4.199, soffit: 2.9, c0: 0.3, c1: 0.95, cH: 1.0, wall: 0.045, bH: 0.94 };
const RS_IZ = RS.hz - 0.004 - RS.wall; // the partitions' inner faces

/** A picture part: quads of one SVG facing +x at x, each with its sub-rectangle of the picture (u0, v0, u1, v1; 0,0
 *  its top left). The viewer faces -x, so their left is +z. */
function picture(piece: Piece, name: string, doc: string, x: number, quads: { y0: number; y1: number; z0: number; z1: number; uv?: [number, number, number, number] }[]) {
  const g = (piece.parts[name] ??= new Geo());
  const n: V3 = [1, 0, 0];
  for (const { y0, y1, z0, z1, uv = [0, 0, 1, 1] } of quads) {
    const [u0, v0, u1, v1] = uv;
    g.quadN([x, y1, z1], [x, y1, z0], [x, y0, z0], [x, y0, z1], n, n, n, n, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  }
  (piece.images ??= {})[name] = doc;
}

/** A round ball (fruit, scoops), built from a lathe. */
const ball = (x: number, y: number, z: number, r: number, sides = 8) => lathe(x, z, [[0, y - r], [r * 0.7, y - r * 0.72], [r, y], [r * 0.7, y + r * 0.72], [0, y + r]], sides);

// A unit is drawn as four pieces at the same place, so that what they share is downloaded and drawn once: the shell
// (restaurant_shell: partitions, fascia; every unit, open or vacant), the kitchen every open unit has
// (restaurant_kitchen: floor, tiles, menu frames, the front counter's top and what stands on its ends), the equipment
// of its kind of food (restaurant_gear_<kitchen>: back counter, appliances, the counter's centre) and the brand's own
// piece (restaurant_<brand>: its pictures, sign box, counter body and coloured tiles), which is the one the "fronts" rule
// places: the others come with it (Piece.with) and have no collider of their own.
const companion = (): Piece => ({ parts: {}, collider: { hx: RS.hx, hz: RS.hz, h: RS.top }, radius: RS.hz, wall: true, companion: true, refine: 0.6, farError: 0.05, coarse: {} });

/** What every unit has, open or shut: the partitions at both ends, the fascia with its cornice and bead, the soffit's
 *  downlights (the fascia's picture is the brand's). */
function restaurantShell(): Piece {
  const piece = companion();
  piece.closes = true; // with the units beside it, it closes the run's opening in the block's wall
  const { hx, hz, top, soffit, wall } = RS;
  // Nothing may reach the bay's end line (z = ±hz): where a run of units stops at a wall that turns away (the sub
  // shop's north wall), that wall is on this line, and anything on it flickered against it (Augusto, 2026-12-14).
  const lim = hz - 0.001;
  for (const s of [-1, 1]) {
    const [z0, z1] = [s * (hz - 0.004), s * (hz - 0.004 - wall)].sort((a, c) => a - c);
    const inner = s > 0 ? z0 : z1; // the face toward the unit
    const [w0, w1] = [Math.max(-lim, z0 - 0.006), Math.min(lim, z1 + 0.006)]; // the trim: proud of the partition on the unit's side only
    part(piece, "steel", softBox(-hx, hx - 0.03, 0, 0.1, z0 + 0.004, z1 - 0.004, { r: 0.004, e: 0.004, steps: 1, corner: 1 })); // the plinth, set back
    part(piece, "shop_paint", softBox(-hx, hx, 0.1, soffit, z0, z1, { r: 0.008, e: 0.008, steps: 2, corner: 2 }));
    // a dado bead at counter height, the steel corner guard on the front edge screwed through, and its foot
    fine(piece, "shop_paint", softBox(-hx + 0.02, hx - 0.04, 1.18, 1.21, w0, w1, { r: 0.008, e: 0.007, steps: 2, corner: 2 }));
    part(piece, "brushed", softBox(hx - 0.035, hx + 0.008, 0.1, 2.0, Math.max(-lim, z0 - 0.005), Math.min(lim, z1 + 0.005), { r: 0.005, e: 0.004, steps: 2, corner: 2 }));
    for (let y = 0.25; y < 2.0; y += 0.35) fine(piece, "steel", oriented(boltHead(0.004, false), [0, 0, -s], [hx - 0.015, y, inner - s * 0.005]));
    fine(piece, "steel", softBox(hx - 0.04, hx + 0.012, 0.1, 0.13, Math.max(-lim, z0 - 0.008), Math.min(lim, z1 + 0.008), { r: 0.004, e: 0.003, steps: 1, corner: 1 }));
  }
  // the fascia: a painted box over the whole bay up to the ceiling, open at its ends (they are always hidden: by the
  // next unit's, or inside the wall the run stops at), a cornice along its top, an aluminium bead at its foot
  part(piece, "shop_paint", run([[-hx, soffit], [hx - 0.01, soffit], [hx, soffit + 0.01], [hx, top - 0.01], [hx - 0.01, top], [-hx, top]], -hz, hz, [0, (soffit + top) / 2]));
  const f = hx;
  part(piece, "shop_paint", run([[f, top - 0.08], [f + 0.012, top - 0.075], [f + 0.02, top - 0.06], [f + 0.03, top - 0.04], [f + 0.034, top - 0.02], [f + 0.034, top - 0.008], [f, top - 0.004]], -hz, hz, [hx - 0.05, top - 0.04]));
  part(piece, "alu", run(cord(f, soffit + 0.02, 0.014), -hz, hz, [hx - 0.02, soffit + 0.02]));
  // the soffit's downlights (off), over the counter and over the kitchen
  for (const z of [-1.5, 0, 1.5]) for (const x of [hx - 0.35, -hx + 0.55]) downlight(piece, x, soffit - 0.002, z);
  return piece;
}

/** The picture on the fascia's face (the brand's band, or the vacant unit's primer). */
const fasciaPicture = (piece: Piece, doc: string) => picture(piece, "pic_fascia", doc, RS.hx + 0.002, [{ y0: RS.soffit + 0.04, y1: RS.top - 0.085, z0: -RS.hz + 0.002, z1: RS.hz - 0.002 }]);

/** The brand's sign: an aluminium lightbox standing off the fascia, its acrylic face the picture, screws at its corners
 *  and the conduit that feeds it running up into the ceiling. */
function unitSign(piece: Piece, b: Brand, fw = 3.2, top = RS.top) {
  const { hx, soffit } = RS;
  const fh = (fw * SIGN_PX[1]) / SIGN_PX[0];
  const cy = (soffit + 0.04 + top - 0.085) / 2;
  part(piece, "alu", softBox(hx, hx + 0.11, cy - fh / 2 - 0.035, cy + fh / 2 + 0.035, -fw / 2 - 0.035, fw / 2 + 0.035, { r: 0.04, e: 0.02, steps: 2, corner: 3 }));
  picture(piece, "pic_sign", signSvg(b), hx + 0.1115, [{ y0: cy - fh / 2, y1: cy + fh / 2, z0: -fw / 2, z1: fw / 2 }]);
  for (const z of [-fw / 2 - 0.018, fw / 2 + 0.018]) for (const y of [cy - fh / 2 - 0.018, cy + fh / 2 + 0.018]) fine(piece, "chrome", oriented(boltHead(0.005, false), [1, 0, 0], [hx + 0.11, y, z]));
  if (top - cy - fh / 2 < 0.2) return; // no room above it for the conduit (a kiosk's low fascia)
  fine(piece, "alu", tubePath([[hx + 0.05, cy + fh / 2 + 0.03, fw / 2 - 0.25], [hx + 0.05, top, fw / 2 - 0.25]], 0.011, 0.011, 8, 1));
  for (const y of [cy + fh / 2 + 0.06, top - 0.1]) fine(piece, "steel", softBox(hx + 0.03, hx + 0.07, y - 0.01, y + 0.01, fw / 2 - 0.28, fw / 2 - 0.22, { r: 0.003, e: 0.002, steps: 1, corner: 1 })); // its straps
}

// ---- the kitchens' equipment (each against the back wall at -hx, or on one of the counters) ----

/** A floor fryer, one vat per 0.4 m: a stainless cabinet on legs, its vats of old oil with baskets hooked up to drain. */
function fryer(piece: Piece, z0: number, z1: number) {
  const x0 = -RS.hx + 0.03;
  const x1 = -RS.hx + 0.75;
  for (const x of [x0 + 0.06, x1 - 0.06]) for (const z of [z0 + 0.06, z1 - 0.06]) part(piece, "steel", lathe(x, z, [[0, 0], [0.026, 0], [0.026, 0.012], [0.018, 0.022], [0.018, 0.14], [0, 0.14]], 10));
  part(piece, "brushed", softBox(x0, x1, 0.14, 0.88, z0, z1, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "brushed", softBox(x0, x0 + 0.1, 0.88, 1.32, z0, z1, { r: 0.01, e: 0.008, steps: 2, corner: 2 })); // the flue box behind the vats
  const n = Math.max(1, Math.round((z1 - z0) / 0.4));
  const w = (z1 - z0) / n;
  for (let k = 0; k < n; k++) {
    const za = z0 + k * w;
    const zb = za + w;
    const cz = (za + zb) / 2;
    const cx = (x0 + 0.1 + x1) / 2;
    if (k > 0) fine(piece, "steel", softBox(x1 - 0.002, x1 + 0.002, 0.18, 0.74, za - 0.002, za + 0.002, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
    fine(piece, "chrome", tubePath([[x1, 0.66, za + 0.06], [x1 + 0.035, 0.66, za + 0.06], [x1 + 0.035, 0.66, zb - 0.06], [x1, 0.66, zb - 0.06]], 0.008, 0.008, 6, 3)); // the door's pull
    fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.022, 0], [0.022, 0.014], [0.016, 0.022], [0, 0.024]], 12), [1, 0, 0], [x1, 0.8, cz])); // the thermostat's knob
    part(piece, "brushed", band(cx, cz, 0.2, w / 2 - 0.06, 0.02, [[0, 0.875], [0.025, 0.885], [0.025, 0.9], [0, 0.905]], 2)); // the vat's rim
    part(piece, "display", softBox(cx - 0.2, cx + 0.2, 0.86, 0.872, za + 0.06, zb - 0.06, { r: 0.02, e: 0.003, steps: 1, corner: 2 })); // the oil, dark and still
    // the basket, hooked on the flue box to drain: two wire rings, the corner wires, the handle reaching forward
    const [bx0, bx1] = [x0 + 0.13, x0 + 0.43];
    const ring = (y: number) => [...rectPath([(bx0 + bx1) / 2, y, cz], [1, 0, 0], [0, 0, 1], (bx1 - bx0) / 2, w / 2 - 0.08, 0.012, 1)];
    for (const y of [0.98, 1.14]) { const r = ring(y); fine(piece, "chrome", tubePath([...r, r[0]], 0.004, 0.004, 5, 1)); }
    for (const [x, z] of [[bx0, za + 0.08], [bx1, za + 0.08], [bx0, zb - 0.08], [bx1, zb - 0.08]]) fine(piece, "chrome", tubePath([[x, 0.98, z], [x, 1.14, z]], 0.004, 0.004, 5, 1));
    part(piece, "chrome", tubePath([[bx1, 1.14, cz], [x1 - 0.1, 1.2, cz], [x1 + 0.05, 1.24, cz]], 0.007, 0.007, 6, 3));
    part(piece, "tv_plastic", tubePath([[x1 - 0.06, 1.225, cz], [x1 + 0.08, 1.25, cz]], 0.016, 0.016, 8, 1)); // its grip
  }
}

/** A stainless canopy hood over the hot equipment, baffle filters in its underside and a grease gutter round its lip. */
function hood(piece: Piece, z0: number, z1: number) {
  const x0 = -RS.hx;
  const x1 = -RS.hx + 1.05;
  const y0 = 2.3;
  part(piece, "brushed", softBox(x0, x1, y0, RS.soffit, z0, z1, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  part(piece, "brushed", run(cord(x1, y0 + 0.02, 0.016), z0 + 0.01, z1 - 0.01, [x1 - 0.06, y0 + 0.02])); // the gutter lip
  for (let z = z0 + 0.08; z < z1 - 0.05; z += 0.09) fine(piece, "alu", softBox(x0 + 0.18, x1 - 0.12, y0 - 0.014, y0, z - 0.035, z + 0.035, { r: 0.004, e: 0.004, steps: 1, corner: 1 })); // the baffles
  for (let z = z0 + 0.1; z < z1; z += 0.25) fine(piece, "steel", oriented(boltHead(0.004, false), [1, 0, 0], [x1 + 0.002, RS.soffit - 0.05, z])); // seam rivets
}

/** A double-deck pizza oven on its stand: two doors with long chrome handles and peep windows, dials on the side panel. */
function deckOven(piece: Piece, z0: number, z1: number) {
  const x0 = -RS.hx + 0.03;
  const x1 = -RS.hx + 0.82;
  for (const x of [x0 + 0.05, x1 - 0.05]) for (const z of [z0 + 0.05, z1 - 0.05]) part(piece, "steel", softBox(x - 0.02, x + 0.02, 0, 0.55, z - 0.02, z + 0.02, { r: 0.004, e: 0.003, steps: 1, corner: 1 }));
  part(piece, "steel", softBox(x0 + 0.03, x1 - 0.03, 0.16, 0.18, z0 + 0.03, z1 - 0.03, { r: 0.004, e: 0.003, steps: 1, corner: 1 })); // the stand's shelf
  part(piece, "brushed", softBox(x0, x1, 0.55, 1.62, z0, z1, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  const panel = z1 - 0.2; // the control panel on the right of the doors
  for (const [y0, y1] of [[0.62, 1.06], [1.12, 1.56]]) {
    part(piece, "steel", softBox(x1 - 0.01, x1 + 0.02, y0, y1, z0 + 0.04, panel - 0.02, { r: 0.01, e: 0.008, steps: 2, corner: 2 })); // the door
    part(piece, "display", softBox(x1 + 0.018, x1 + 0.024, y0 + 0.14, y0 + 0.28, (z0 + panel) / 2 - 0.15, (z0 + panel) / 2 + 0.15, { r: 0.01, e: 0.002, steps: 1, corner: 2 })); // its peep window
    part(piece, "chrome", tubePath([[x1 + 0.02, y1 - 0.06, z0 + 0.12], [x1 + 0.08, y1 - 0.06, z0 + 0.12], [x1 + 0.08, y1 - 0.06, panel - 0.1], [x1 + 0.02, y1 - 0.06, panel - 0.1]], 0.011, 0.011, 8, 3));
    for (const z of [panel + 0.06, panel + 0.14]) fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.026, 0], [0.026, 0.012], [0.018, 0.022], [0, 0.024]], 12), [1, 0, 0], [x1, (y0 + y1) / 2, z]));
    fine(piece, "display", oriented(lathe(0, 0, [[0, 0], [0.04, 0], [0.04, 0.006], [0, 0.006]], 16), [1, 0, 0], [x1, y1 - 0.1, panel + 0.1])); // its thermometer's dial
  }
  part(piece, "brushed", lathe(x0 + 0.2, (z0 + z1) / 2, [[0.08, 1.62], [0.08, RS.soffit - 0.62]], 14)); // the flue up into the hood
}

/** A two-burner wok range: a stainless body on legs, burner rings with woks on them, a swing faucet over them. */
function wokRange(piece: Piece, z0: number, z1: number) {
  const x0 = -RS.hx + 0.03;
  const x1 = -RS.hx + 0.8;
  for (const x of [x0 + 0.06, x1 - 0.06]) for (const z of [z0 + 0.06, z1 - 0.06]) part(piece, "steel", lathe(x, z, [[0, 0], [0.026, 0], [0.026, 0.012], [0.018, 0.022], [0.018, 0.12], [0, 0.12]], 10));
  part(piece, "brushed", softBox(x0, x1, 0.12, 0.82, z0, z1, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "steel", softBox(x0, x1 + 0.01, 0.82, 0.86, z0, z1, { r: 0.008, e: 0.006, steps: 2, corner: 2 })); // the top, black with heat
  part(piece, "brushed", softBox(x0, x0 + 0.06, 0.86, 1.4, z0, z1, { r: 0.008, e: 0.006, steps: 2, corner: 2 })); // the splash back
  const n = Math.max(1, Math.round((z1 - z0) / 0.55));
  for (let k = 0; k < n; k++) {
    const cz = z0 + ((k + 0.5) * (z1 - z0)) / n;
    const cx = (x0 + 0.06 + x1) / 2;
    part(piece, "steel", lathe(cx, cz, [[0.15, 0.86], [0.17, 0.86], [0.17, 0.92], [0.15, 0.93]], 20)); // the burner ring
    part(piece, "steel", lathe(cx, cz, [[0, 0.9], [0.06, 0.902], [0.12, 0.92], [0.17, 0.96], [0.2, 1.01], [0.205, 1.02], [0.198, 1.02], [0.19, 1.0], [0.16, 0.966], [0.11, 0.93], [0.05, 0.912], [0, 0.91]], 20)); // the wok
    part(piece, "steel", tubePath([[cx + 0.2, 1.0, cz], [cx + 0.42, 1.06, cz]], 0.012, 0.012, 6, 1)); // its handle
    fine(piece, "rest_brown", tubePath([[cx + 0.3, 1.035, cz], [cx + 0.42, 1.06, cz]], 0.017, 0.017, 8, 1));
    fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.024, 0], [0.024, 0.016], [0, 0.022]], 12), [1, 0, 0], [x1, 0.7, cz])); // the gas tap's knob
  }
  fine(piece, "chrome", tubePath([[x0 + 0.03, 1.3, (z0 + z1) / 2], [x0 + 0.2, 1.36, (z0 + z1) / 2], [x0 + 0.34, 1.3, (z0 + z1) / 2 + 0.05], [x0 + 0.4, 1.18, (z0 + z1) / 2 + 0.08]], 0.012, 0.012, 8, 4)); // the swing faucet
}

/** A drinks fountain on the back counter: a brushed cabinet with its dark panel, nozzles over a drip tray, a cup stack. */
function fountain(piece: Piece, z: number) {
  const [x0, x1, y0] = [-RS.hx + 0.05, -RS.hx + 0.55, RS.bH];
  const [z0, z1] = [z - 0.4, z + 0.4];
  part(piece, "brushed", softBox(x0, x1 - 0.12, y0, y0 + 0.75, z0, z1, { r: 0.015, e: 0.01, steps: 2, corner: 2 }));
  part(piece, "display", softBox(x1 - 0.13, x1 - 0.11, y0 + 0.42, y0 + 0.72, z0 + 0.04, z1 - 0.04, { r: 0.006, e: 0.002, steps: 1, corner: 2 }));
  part(piece, "brushed", softBox(x0 + 0.2, x1, y0, y0 + 0.05, z0, z1, { r: 0.01, e: 0.006, steps: 2, corner: 2 })); // the drip tray
  for (let zz = z0 + 0.06; zz < z1 - 0.04; zz += 0.05) fine(piece, "steel", softBox(x0 + 0.24, x1 - 0.04, y0 + 0.049, y0 + 0.052, zz - 0.006, zz + 0.006, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  for (let k = 0; k < 5; k++) {
    const zz = z0 + 0.12 + k * 0.14;
    fine(piece, "steel", oriented(lathe(0, 0, [[0, 0], [0.018, 0], [0.018, 0.05], [0.01, 0.07], [0, 0.07]], 10), [0, -1, 0], [x1 - 0.17, y0 + 0.4, zz]));
    fine(piece, "tv_plastic", softBox(x1 - 0.13, x1 - 0.1, y0 + 0.3, y0 + 0.38, zz - 0.03, zz + 0.03, { r: 0.006, e: 0.004, steps: 1, corner: 2 })); // the push lever
  }
  part(piece, "sign", lathe(-RS.hx + 0.3, z1 + 0.12, [[0, y0], [0.045, y0], [0.055, y0 + 0.36], [0.05, y0 + 0.36], [0, y0 + 0.36]], 14)); // a stack of cups
}

/** A conveyor oven on the back counter (subs, the broiler): a stainless tunnel on feet, the wire belt running out
 *  of both ends, a control panel with a dark readout. */
function conveyorOven(piece: Piece, z: number) {
  const [x0, x1, y0] = [-RS.hx + 0.06, -RS.hx + 0.6, RS.bH];
  for (const x of [x0 + 0.04, x1 - 0.04]) for (const zz of [z - 0.3, z + 0.3]) part(piece, "steel", lathe(x, zz, [[0, y0], [0.02, y0], [0.016, y0 + 0.05], [0, y0 + 0.05]], 8));
  part(piece, "brushed", softBox(x0, x1, y0 + 0.05, y0 + 0.44, z - 0.34, z + 0.34, { r: 0.02, e: 0.015, steps: 2, corner: 2 }));
  for (const s of [-1, 1]) part(piece, "interior", softBox(x0 + 0.06, x1 - 0.12, y0 + 0.1, y0 + 0.2, s > 0 ? z + 0.335 : z - 0.342, s > 0 ? z + 0.342 : z - 0.335, { r: 0.004, e: 0.002, steps: 1, corner: 1 })); // the tunnel's mouths
  for (let x = x0 + 0.07; x < x1 - 0.12; x += 0.03) part(piece, "steel", softBox(x - 0.004, x + 0.004, y0 + 0.1, y0 + 0.108, z - 0.5, z + 0.5, { r: 0.002, e: 0.002, steps: 1, corner: 1 })); // the belt's wires
  part(piece, "brushed", softBox(x1 - 0.12, x1, y0 + 0.05, y0 + 0.44, z + 0.34, z + 0.5, { r: 0.012, e: 0.01, steps: 2, corner: 2 })); // the control box
  fine(piece, "display", softBox(x1 - 0.004, x1 + 0.002, y0 + 0.3, y0 + 0.36, z + 0.37, z + 0.47, { r: 0.004, e: 0.001, steps: 1, corner: 1 }));
  for (const y of [y0 + 0.16, y0 + 0.22]) fine(piece, "tv_plastic", oriented(lathe(0, 0, [[0, 0], [0.016, 0], [0.016, 0.014], [0, 0.018]], 10), [1, 0, 0], [x1, y, z + 0.42]));
}

/** A rice cooker on the back counter: a white body, a brushed lid with its knob and steam vent, a handle. */
function riceCooker(piece: Piece, z: number) {
  const [x, y0] = [-RS.hx + 0.3, RS.bH];
  part(piece, "sign", lathe(x, z, [[0, y0], [0.17, y0], [0.19, y0 + 0.03], [0.19, y0 + 0.22], [0.17, y0 + 0.25], [0, y0 + 0.25]], 18));
  part(piece, "brushed", lathe(x, z, [[0, y0 + 0.245], [0.18, y0 + 0.245], [0.15, y0 + 0.29], [0.06, y0 + 0.31], [0, y0 + 0.31]], 18));
  fine(piece, "tv_plastic", lathe(x, z, [[0, y0 + 0.305], [0.025, y0 + 0.305], [0.022, y0 + 0.335], [0, y0 + 0.34]], 10));
  for (const s of [-1, 1]) fine(piece, "tv_plastic", tubePath([[x, y0 + 0.2, z + s * 0.19], [x, y0 + 0.22, z + s * 0.23], [x, y0 + 0.24, z + s * 0.19]], 0.008, 0.008, 6, 3));
  fine(piece, "display", oriented(softBox(-0.03, 0.03, 0, 0.004, -0.04, 0.04, { r: 0.008, e: 0.002, steps: 1, corner: 2 }), [1, 0, 0], [x + 0.19, y0 + 0.1, z]));
}

/** An espresso machine on the back counter: two group heads with their portafilters in, a steam wand, cups on top. */
function espresso(piece: Piece, z: number) {
  const [x0, x1, y0] = [-RS.hx + 0.05, -RS.hx + 0.56, RS.bH];
  part(piece, "brushed", softBox(x0, x1 - 0.18, y0, y0 + 0.5, z - 0.38, z + 0.38, { r: 0.03, e: 0.02, steps: 2, corner: 2 }));
  part(piece, "brushed", softBox(x0, x1, y0, y0 + 0.06, z - 0.38, z + 0.38, { r: 0.012, e: 0.01, steps: 2, corner: 2 })); // the drip tray
  part(piece, "kick", softBox(x1 - 0.19, x1 - 0.17, y0 + 0.36, y0 + 0.48, z - 0.36, z + 0.36, { r: 0.01, e: 0.006, steps: 1, corner: 2 })); // the red panel on its face
  for (const s of [-1, 1]) {
    const zz = z + s * 0.17;
    part(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.045, 0], [0.04, 0.06], [0.03, 0.08], [0, 0.08]], 14), [0, -1, 0], [x1 - 0.24, y0 + 0.3, zz])); // the group
    part(piece, "chrome", lathe(x1 - 0.24, zz, [[0, y0 + 0.17], [0.04, y0 + 0.17], [0.045, y0 + 0.22], [0, y0 + 0.22]], 14)); // the portafilter's basket
    part(piece, "tv_plastic", tubePath([[x1 - 0.2, y0 + 0.2, zz], [x1 + 0.04, y0 + 0.18, zz + s * 0.02]], 0.014, 0.016, 8, 1)); // its handle
  }
  fine(piece, "chrome", tubePath([[x1 - 0.18, y0 + 0.4, z + 0.33], [x1 - 0.1, y0 + 0.38, z + 0.36], [x1 - 0.08, y0 + 0.12, z + 0.37]], 0.006, 0.006, 6, 3)); // the steam wand
  for (let k = 0; k < 5; k++) fine(piece, "sign", lathe(x0 + 0.1, z - 0.28 + k * 0.13, [[0, y0 + 0.5], [0.03, y0 + 0.5], [0.042, y0 + 0.56], [0, y0 + 0.56]], 10)); // cups warming on top
}

/** A blender on the back counter: a black base, a glass jar with something pink left in it, its lid. */
function blender(piece: Piece, z: number) {
  const [x, y0] = [-RS.hx + 0.3, RS.bH];
  part(piece, "tv_plastic", softBox(x - 0.09, x + 0.09, y0, y0 + 0.14, z - 0.09, z + 0.09, { r: 0.03, e: 0.015, steps: 2, corner: 2 }));
  part(piece, "shop_glass", lathe(x, z, [[0.05, y0 + 0.14], [0.08, y0 + 0.17], [0.095, y0 + 0.4], [0.09, y0 + 0.4]], 12));
  part(piece, "food_pink", lathe(x, z, [[0, y0 + 0.15], [0.07, y0 + 0.17], [0.078, y0 + 0.22], [0, y0 + 0.22]], 12));
  part(piece, "tv_plastic", lathe(x, z, [[0, y0 + 0.395], [0.1, y0 + 0.395], [0.1, y0 + 0.42], [0, y0 + 0.43]], 12));
  fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.012, 0], [0.012, 0.008], [0, 0.01]], 8), [1, 0, 0], [x + 0.09, y0 + 0.07, z]));
}

/** A shawarma broiler on the back counter: the meat on its spit, the radiant panel behind it, a drip tray. */
function shawarma(piece: Piece, z: number) {
  const [x, y0] = [-RS.hx + 0.38, RS.bH];
  part(piece, "brushed", softBox(x - 0.18, x + 0.18, y0, y0 + 0.05, z - 0.18, z + 0.18, { r: 0.02, e: 0.012, steps: 2, corner: 2 })); // the tray
  part(piece, "brushed", softBox(-RS.hx + 0.04, -RS.hx + 0.12, y0, y0 + 0.82, z - 0.22, z + 0.22, { r: 0.015, e: 0.01, steps: 2, corner: 2 })); // the panel
  for (let y = y0 + 0.15; y < y0 + 0.75; y += 0.1) fine(piece, "lamp", softBox(-RS.hx + 0.12, -RS.hx + 0.125, y, y + 0.05, z - 0.16, z + 0.16, { r: 0.004, e: 0.001, steps: 1, corner: 1 })); // its burners (cold)
  part(piece, "chrome", lathe(x, z, [[0.012, y0 + 0.05], [0.012, y0 + 0.86], [0, y0 + 0.88]], 8)); // the spit
  part(piece, "food_meat", lathe(x, z, [[0, y0 + 0.1], [0.09, y0 + 0.1], [0.11, y0 + 0.18], [0.1, y0 + 0.26], [0.12, y0 + 0.34], [0.115, y0 + 0.44], [0.13, y0 + 0.52], [0.12, y0 + 0.62], [0.135, y0 + 0.7], [0.1, y0 + 0.75], [0, y0 + 0.76]], 14));
  fine(piece, "chrome", lathe(x, z, [[0, y0 + 0.76], [0.1, y0 + 0.76], [0.1, y0 + 0.775], [0, y0 + 0.78]], 12)); // the cap that holds it
}

/** The pass-through shelf under heat lamps, on the front counter, with wrapped orders left on it overnight. */
function heatShelf(piece: Piece, z0: number, z1: number) {
  const { c0, cH } = RS;
  for (const z of [z0 + 0.05, z1 - 0.05]) part(piece, "chrome", tubePath([[c0 + 0.3, cH, z], [c0 + 0.3, cH + 0.78, z]], 0.014, 0.014, 8, 1));
  part(piece, "brushed", softBox(c0 + 0.05, c0 + 0.55, cH + 0.3, cH + 0.33, z0, z1, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "brushed", softBox(c0 + 0.16, c0 + 0.44, cH + 0.74, cH + 0.8, z0, z1, { r: 0.015, e: 0.012, steps: 2, corner: 2 })); // the lamp bar
  for (let z = z0 + 0.35; z < z1 - 0.2; z += 0.6) {
    fine(piece, "brushed", oriented(lathe(0, 0, [[0.03, 0], [0.09, 0.1], [0.095, 0.1], [0.035, 0]], 14), [0, -1, 0], [c0 + 0.3, cH + 0.74, z]));
    fine(piece, "lamp", oriented(lathe(0, 0, [[0, 0.06], [0.07, 0.07], [0, 0.075]], 12), [0, -1, 0], [c0 + 0.3, cH + 0.74, z])); // the bulb, cold
  }
  const r = rng(97);
  for (let z = z0 + 0.15; z < z1 - 0.12; z += 0.16 + r() * 0.12) {
    const x = c0 + 0.12 + r() * 0.3;
    part(piece, r() < 0.5 ? "sign" : "rest_yellow", softBox(x - 0.06, x + 0.06, cH + 0.33, cH + 0.39, z - 0.06, z + 0.06, { r: 0.03, e: 0.02, steps: 2, corner: 2, crown: 0.01 })); // a wrapped order
  }
}

type Food = "tubs" | "rolls" | "pizza" | "chicken" | "pastry" | "fruit" | "bins";

/** A display case on the front counter: a brushed base, curved glass to the customer, sliding doors on the staff
 *  side, a lamp strip under its top, and what was left in it when the stand closed. */
function displayCase(piece: Piece, z0: number, z1: number, food: Food) {
  const { c0, c1, cH } = RS;
  const [xa, xb, y0, y1] = [c0 - 0.02, c1, cH, cH + 0.52];
  part(piece, "brushed", softBox(xa, xb, y0, y0 + 0.14, z0, z1, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  part(piece, "brushed", softBox(xa, xa + 0.24, y1 - 0.04, y1, z0, z1, { r: 0.012, e: 0.01, steps: 2, corner: 2 })); // the top
  fine(piece, "lamp", softBox(xa + 0.05, xa + 0.2, y1 - 0.045, y1 - 0.04, z0 + 0.05, z1 - 0.05, { r: 0.004, e: 0.001, steps: 1, corner: 1 }));
  // the curved front glass: a quarter ellipse from the base's front edge up to the top
  const [cx, cy, rx, ry] = [xa + 0.24, y0 + 0.14, xb - 0.02 - (xa + 0.24), y1 - 0.04 - (y0 + 0.14)];
  const curve = Array.from({ length: 9 }, (_, k): [number, number] => [cx + rx * Math.cos((k / 8) * (Math.PI / 2)), cy + ry * Math.sin((k / 8) * (Math.PI / 2))]);
  part(piece, "shop_glass", run(curve, z0 + 0.01, z1 - 0.01, [xa + 0.1, y0 + 0.2]));
  // the ends: glass panes the curve's shape, in aluminium frames
  for (const [z, s] of [[z0 + 0.008, -1], [z1 - 0.008, 1]] as const) {
    const ring: V3[] = [[xa, y0 + 0.14, z], ...curve.map(([x, y]): V3 => [x, y, z]), [xa, y1 - 0.04, z]];
    part(piece, "shop_glass", cap(s > 0 ? ring : ring.slice().reverse(), [0, 0, s], [xa + 0.2, y0 + 0.3, z]));
    fine(piece, "alu", tubePath(curve.map(([x, y]): V3 => [x, y, z]), 0.007, 0.007, 6, 2));
  }
  part(piece, "shop_glass", softBox(xa, xa + 0.012, y0 + 0.14, y1 - 0.04, z0 + 0.02, z1 - 0.02, { r: 0.002, e: 0.002, steps: 1, corner: 1 })); // the staff's sliding doors
  fine(piece, "alu", softBox(xa - 0.004, xa + 0.016, y0 + 0.14, y0 + 0.16, z0 + 0.02, z1 - 0.02, { r: 0.003, e: 0.002, steps: 1, corner: 1 })); // their track
  const floor = y0 + 0.14;
  const r = rng(Math.round((z0 + 3) * 1000) + food.length);
  const zs = (step: number) => { const out: number[] = []; for (let z = z0 + 0.08 + step / 2; z < z1 - 0.08; z += step) out.push(z); return out; };
  const colours = {
    tubs: ["food_cream", "food_pink", "food_meat", "food_green", "rest_yellow", "food_red"],
    fruit: ["food_red", "rest_yellow", "food_green", "mos_orange", "food_pink"],
    bins: ["food_green", "food_red", "food_cream", "rest_yellow", "food_meat", "mos_black"],
  };
  if (food === "tubs" || food === "bins") {
    // rectangular tubs (ice cream) or hotel pans (sandwich fillings) in two rows, sunk in the case's floor
    let k = 0;
    for (const x of [xa + 0.16, xa + 0.42]) for (const z of zs(0.2)) {
      const c = colours[food][k++ % colours[food].length];
      part(piece, "brushed", band(x, z, 0.11, 0.085, 0.012, [[0, floor], [0.006, floor + 0.004], [0.006, floor + 0.012], [0, floor + 0.014]], 2));
      part(piece, c, softBox(x - 0.105, x + 0.105, floor - 0.01, floor + (food === "tubs" ? 0.035 : 0.02), z - 0.08, z + 0.08, { r: 0.02, e: 0.012, steps: 1, corner: 2, crown: food === "tubs" ? 0.02 + r() * 0.02 : 0.008 }));
      if (food === "tubs" && r() < 0.5) fine(piece, "brushed", tubePath([[x - 0.05, floor + 0.05, z], [x + 0.06, floor + 0.12, z + 0.02]], 0.006, 0.006, 6, 1)); // a scoop left in it
    }
  } else if (food === "rolls") {
    // black trays of sushi rolls: nori round, rice on top, a coloured centre
    for (const z of zs(0.5)) {
      part(piece, "mos_black", softBox(xa + 0.06, xa + 0.52, floor, floor + 0.012, z - 0.2, z + 0.2, { r: 0.02, e: 0.005, steps: 1, corner: 2 }));
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const [x, zz] = [xa + 0.16 + i * 0.12, z - 0.12 + j * 0.12];
        part(piece, "mos_black", lathe(x, zz, [[0, floor + 0.012], [0.024, floor + 0.012], [0.024, floor + 0.042], [0, floor + 0.042]], 8));
        fine(piece, "food_cream", lathe(x, zz, [[0, floor + 0.042], [0.021, floor + 0.042], [0, floor + 0.046]], 8));
        fine(piece, (i + j) % 2 ? "mos_orange" : "food_red", lathe(x, zz, [[0, floor + 0.045], [0.008, floor + 0.045], [0, floor + 0.048]], 6));
      }
    }
  } else if (food === "pizza") {
    for (const z of zs(0.5)) {
      part(piece, "brushed", lathe(xa + 0.3, z, [[0, floor], [0.23, floor], [0.23, floor + 0.006], [0, floor + 0.006]], 24)); // the tray
      part(piece, "food_bun", lathe(xa + 0.3, z, [[0, floor + 0.006], [0.2, floor + 0.006], [0.21, floor + 0.02], [0.195, floor + 0.03], [0.18, floor + 0.022], [0, floor + 0.022]], 24));
      part(piece, r() < 0.5 ? "food_red" : "rest_yellow", lathe(xa + 0.3, z, [[0, floor + 0.022], [0.178, floor + 0.022], [0.175, floor + 0.025], [0, floor + 0.026]], 24));
      for (let k = 0; k < 7; k++) { const a = k * 0.9; fine(piece, "food_meat", lathe(xa + 0.3 + Math.cos(a) * 0.11 * (k % 3 ? 1 : 0.4), z + Math.sin(a) * 0.11 * (k % 3 ? 1 : 0.4), [[0, floor + 0.025], [0.022, floor + 0.025], [0, floor + 0.029]], 10)); }
    }
  } else if (food === "chicken") {
    for (const z of zs(0.34)) {
      part(piece, "brushed", softBox(xa + 0.08, xa + 0.5, floor, floor + 0.05, z - 0.15, z + 0.15, { r: 0.02, e: 0.01, steps: 2, corner: 2 })); // the pan
      for (let k = 0; k < 4; k++) part(piece, "food_bun", softBox(xa + 0.12 + r() * 0.24, xa + 0.22 + r() * 0.24, floor + 0.04, floor + 0.08 + r() * 0.03, z - 0.12 + r() * 0.12, z - 0.02 + r() * 0.12, { r: 0.03, e: 0.02, steps: 1, corner: 2, crown: 0.015 }));
    }
  } else if (food === "pastry") {
    for (const z of zs(0.3)) {
      const kind = r();
      if (kind < 0.4) part(piece, "food_bun", softBox(xa + 0.14, xa + 0.36, floor, floor + 0.06, z - 0.08, z + 0.08, { r: 0.06, e: 0.03, steps: 2, corner: 3, crown: 0.02 })); // a loaf
      else if (kind < 0.7) { part(piece, "food_cream", lathe(xa + 0.28, z, [[0, floor], [0.1, floor], [0.1, floor + 0.08], [0, floor + 0.085]], 16)); fine(piece, "food_pink", lathe(xa + 0.28, z, [[0, floor + 0.08], [0.095, floor + 0.08], [0.09, floor + 0.095], [0, floor + 0.1]], 16)); } // a cake
      else for (let k = 0; k < 3; k++) part(piece, "food_bun", softBox(xa + 0.1 + k * 0.1, xa + 0.18 + k * 0.1, floor, floor + 0.04, z - 0.06, z + 0.06, { r: 0.03, e: 0.018, steps: 2, corner: 2, crown: 0.012 })); // croissants
    }
  } else {
    // fruit, heaped by kind
    for (const z of zs(0.26)) {
      const c = colours.fruit[Math.floor(r() * colours.fruit.length)];
      for (let k = 0; k < 9; k++) part(piece, c, ball(xa + 0.12 + r() * 0.32, floor + 0.035 + (k > 5 ? 0.05 : 0), z - 0.08 + r() * 0.16, 0.035 + r() * 0.01));
    }
  }
}

/** A steam table on the front counter: hotel pans in a stainless well (some under lids, some still holding food), a
 *  sneeze guard of glass on chrome posts over it. */
function steamTable(piece: Piece, z0: number, z1: number, foods: string[]) {
  const { c0, c1, cH } = RS;
  part(piece, "brushed", softBox(c0 + 0.02, c1 - 0.02, cH, cH + 0.06, z0, z1, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
  const n = Math.max(2, Math.round((z1 - z0) / 0.36));
  const w = (z1 - z0) / n;
  for (let k = 0; k < n; k++) {
    const cz = z0 + (k + 0.5) * w;
    const cx = (c0 + c1) / 2;
    part(piece, "brushed", band(cx, cz, 0.26, w / 2 - 0.03, 0.02, [[0, cH + 0.06], [0.012, cH + 0.064], [0.012, cH + 0.07], [0, cH + 0.072]], 2)); // the pan's rim
    if (k % 3 === 1) {
      part(piece, "brushed", softBox(cx - 0.26, cx + 0.26, cH + 0.07, cH + 0.09, cz - w / 2 + 0.04, cz + w / 2 - 0.04, { r: 0.02, e: 0.01, steps: 2, corner: 2, crown: 0.015 })); // a lid
      fine(piece, "tv_plastic", tubePath([[cx, cH + 0.1, cz - 0.05], [cx, cH + 0.12, cz], [cx, cH + 0.1, cz + 0.05]], 0.008, 0.008, 6, 3));
    } else part(piece, foods[k % foods.length], softBox(cx - 0.25, cx + 0.25, cH + 0.04, cH + 0.07, cz - w / 2 + 0.045, cz + w / 2 - 0.045, { r: 0.02, e: 0.012, steps: 2, corner: 2, crown: 0.01 }));
  }
  for (const z of [z0 + 0.03, (z0 + z1) / 2, z1 - 0.03]) part(piece, "chrome", tubePath([[c1 - 0.05, cH + 0.06, z], [c1 - 0.05, cH + 0.49, z]], 0.011, 0.011, 8, 1));
  part(piece, "shop_glass", softBox(c0 + 0.18, c1 - 0.02, cH + 0.48, cH + 0.492, z0, z1, { r: 0.004, e: 0.003, steps: 1, corner: 1 })); // the top shelf
  part(piece, "shop_glass", run([[c1 - 0.04, cH + 0.2], [c1 - 0.04, cH + 0.48]], z0 + 0.01, z1 - 0.01, [c0, cH + 0.3])); // the guard
}

/** A hot dog roller grill on the front counter: chrome rollers, sausages left on them, a drip tray. */
function rollerGrill(piece: Piece, z0: number, z1: number) {
  const { c0, c1, cH } = RS;
  part(piece, "brushed", softBox(c0 + 0.06, c1 - 0.08, cH, cH + 0.1, z0, z1, { r: 0.015, e: 0.012, steps: 2, corner: 2 }));
  part(piece, "brushed", softBox(c1 - 0.12, c1 - 0.06, cH, cH + 0.04, z0 + 0.02, z1 - 0.02, { r: 0.01, e: 0.008, steps: 2, corner: 2 })); // the drip tray
  let k = 0;
  for (let z = z0 + 0.06; z < z1 - 0.05; z += 0.055, k++) {
    part(piece, "chrome", tubePath([[c0 + 0.1, cH + 0.115, z], [c1 - 0.14, cH + 0.115, z]], 0.014, 0.014, 8, 1));
    if (k % 2 === 1 && k % 5 !== 3) part(piece, k % 3 ? "food_red" : "food_meat", tubePath([[c0 + 0.16, cH + 0.142, z + 0.027], [c1 - 0.2, cH + 0.142, z + 0.027]], 0.013, 0.013, 8, 1));
  }
  fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.02, 0], [0.02, 0.014], [0, 0.018]], 10), [1, 0, 0], [c1 - 0.08, cH + 0.06, z1 - 0.06]));
}

type Gear = {
  floor?: ["fryer" | "oven" | "wok", number, number][];
  back?: ["fountain" | "conveyor" | "rice" | "espresso" | "blender" | "shawarma", number][];
  front?: "heat" | "roller" | ["steam", string[]] | ["case", Food];
  hood?: [number, number];
};
/** Each kitchen's equipment: floor pieces against the back wall (z0, z1; the back counter stops for them), pieces on the
 *  back counter (z), the front counter's centre (z -0.85 to 1.3; the till, the trays and the napkins are either side). */
const GEAR: Record<Kitchen, Gear> = {
  burger: { floor: [["fryer", -0.2, 0.6]], hood: [-0.3, 0.7], back: [["fountain", -1.5]], front: "heat" },
  grill: { floor: [["fryer", 1.0, 1.8]], back: [["conveyor", -0.3], ["fountain", -1.55]], front: "heat", hood: [-0.85, 1.9] },
  subs: { back: [["conveyor", -1.3], ["fountain", 1.45]], front: ["case", "bins"] },
  chicken: { floor: [["fryer", -2.0, -1.2], ["fryer", -1.2, -0.4]], hood: [-2.15, -0.3], back: [["fountain", 1.45]], front: ["case", "chicken"] },
  pizza: { floor: [["oven", -2.0, -0.8]], hood: [-2.15, -0.65], back: [["fountain", 1.45]], front: ["case", "pizza"] },
  sushi: { back: [["rice", -1.6], ["rice", -1.15], ["fountain", 1.45]], front: ["case", "rolls"] },
  chinese: { floor: [["wok", -1.95, -0.85]], hood: [-2.1, -0.7], back: [["rice", 0.2], ["fountain", 1.45]], front: ["steam", ["food_cream", "food_red", "food_green", "food_meat"]] },
  tacos: { back: [["rice", -1.6], ["fountain", 1.45]], front: ["steam", ["food_meat", "food_red", "food_green", "food_cream"]] },
  helados: { back: [["espresso", -1.4], ["blender", -0.65], ["blender", -0.35]], front: ["case", "tubs"] },
  soda: { back: [["rice", -1.6], ["rice", -1.15], ["fountain", 1.45]], front: ["steam", ["mos_black", "food_cream", "food_meat", "food_bun"]] },
  coffee: { back: [["espresso", -1.35], ["blender", -0.55]], front: ["case", "pastry"] },
  batidos: { back: [["blender", -1.7], ["blender", -1.4], ["blender", -1.1], ["fountain", 1.45]], front: ["case", "fruit"] },
  hotdog: { back: [["rice", -1.6], ["fountain", 1.45]], front: "roller" },
  shawarma: { back: [["shawarma", -1.55], ["shawarma", -0.95], ["fountain", 1.45]], front: ["steam", ["food_cream", "food_green", "food_meat", "food_red"]] },
};

const MENU = { y: 1.88, h: 0.84, w: 1.3, x: RS.c0 - 0.03 }; // the menu boards' foot, height, width (three, 1.4 m apart) and front face
/** The subway tiles of one row of the back wall, offset every other row. */
function tileRow(piece: Piece, m: string, y0: number, y1: number, k: number) {
  const iz = RS_IZ;
  for (let z = -iz - (k % 2) * 0.15; z < iz; z += 0.3) {
    const [za, zb] = [Math.max(z, -iz), Math.min(z + 0.3, iz)];
    if (zb - za > 0.03) fine(piece, m, tile(-RS.hx, 0.008, 0.003, y0 + 0.003, y1 - 0.003, za + 0.003, zb - 0.003));
  }
}
const ACCENT_ROW = 2; // the row of the back wall's tiles in the brand's colour (the brand's piece draws it)

/** The kitchen every open unit has: its floor, the back wall's white tiles, the menu boards' frames, the front counter's
 *  plinth and top, the staff's shelf under it, and the till, trays, napkins and straws on its ends. */
function restaurantKitchen(): Piece {
  const piece = companion();
  const { hx, soffit, c0, c1, cH, bH } = RS;
  const iz = RS_IZ;
  // the kitchen floor: red quarry tiles (their joints are the shader's), a rubber mat where the staff stand; it runs
  // out to the unit's face and under the partitions (the block it stands in has no floor of its own)
  part(piece, "rest_quarry", softBox(-hx, hx, 0, 0.012, -RS.hz + 0.001, RS.hz - 0.001, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  part(piece, "tv_plastic", softBox(-hx + 0.8, c0 - 0.06, 0.012, 0.026, -1.7, 1.2, { r: 0.03, e: 0.006, steps: 1, corner: 2 }));
  // the back wall: subway tiles, offset row by row, from the back counter up to the soffit
  let row = 0;
  for (let y = bH; y < soffit - 0.01; y += 0.15, row++) if (row !== ACCENT_ROW) tileRow(piece, "mos_white", y, Math.min(y + 0.15, soffit), row);
  for (const [y0, y1] of [[bH, bH + 0.3], [bH + 0.45, soffit]]) addTo((piece.coarse!.mos_white ??= new Geo()), tile(-hx, 0.008, 0, y0, y1, -iz, iz));
  // the grout bed behind the tiles, floor to soffit: the joints between tiles (and the accent row, while the far
  // version is up) showed the night outside through the wall (Augusto, 2026-12-14)
  part(piece, "slab", tile(-hx - 0.003, 0.002, 0, 0, soffit, -iz, iz));
  // the menu boards: lightboxes hung from the soffit over the front counter, facing the food court (the hoods and the
  // tall equipment stay behind them), each on two threaded rods
  const { y: my, h: mh, w: mw, x: mx } = MENU;
  for (let k = 0; k < 3; k++) {
    const zc = 1.4 - 1.4 * k;
    part(piece, "tv_plastic", softBox(mx - 0.09, mx, my - 0.025, my + mh + 0.025, zc - mw / 2 - 0.025, zc + mw / 2 + 0.025, { r: 0.015, e: 0.01, steps: 2, corner: 2 }));
    for (const z of [zc - mw / 2 + 0.15, zc + mw / 2 - 0.15]) {
      fine(piece, "steel", lathe(mx - 0.045, z, [[0.005, my + mh + 0.025], [0.005, soffit]], 6));
      fine(piece, "steel", lathe(mx - 0.045, z, [[0, soffit - 0.012], [0.022, soffit - 0.012], [0.022, soffit], [0, soffit]], 10)); // its plate on the soffit
    }
    fine(piece, "led_red", oriented(lathe(0, 0, [[0, 0], [0.0025, 0], [0.0025, 0.0015], [0, 0.0022]], 8), [1, 0, 0], [mx, my - 0.012, zc + mw / 2 - 0.03])); // a standby light, on all night
  }
  // the front counter's plinth (recessed steel) and granite top; its body is the brand's
  const ez = iz - 0.002;
  part(piece, "steel", softBox(c0 + 0.04, c1 - 0.06, 0, 0.1, -ez, ez, { r: 0.006, e: 0.005, steps: 1, corner: 1 }));
  part(piece, "granite", softBox(c0 - 0.05, c1 + 0.05, cH - 0.04, cH, -ez, ez, { r: 0.02, e: 0.018, steps: 3, corner: 2 }));
  fine(piece, "brushed", softBox(c1 - 0.02, c1 + 0.012, 0.1, 0.12, -ez, ez, { r: 0.004, e: 0.004, steps: 1, corner: 1 })); // a kick strip at the graphic's foot
  // the counter's lift-up flap at its right end (the staff's way out), on two hinges
  fine(piece, "steel", softBox(c0 - 0.05, c1 + 0.05, cH - 0.001, cH + 0.001, -ez + 0.62, -ez + 0.625, { r: 0.0005, e: 0.0005, steps: 1, corner: 1 }));
  for (const x of [c0 + 0.05, c1 - 0.05]) fine(piece, "chrome", tubePath([[x - 0.035, cH + 0.004, -ez + 0.623], [x + 0.035, cH + 0.004, -ez + 0.623]], 0.006, 0.006, 6, 1));
  // the staff side: a shelf under the top, with stacks of cups and napkin packs
  part(piece, "steel", softBox(c0 - 0.28, c0, 0.42, 0.44, -ez + 0.08, ez - 0.08, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  const sh = rng(37);
  for (let z = -ez + 0.25; z < ez - 0.2; z += 0.3 + sh() * 0.3) {
    const x = c0 - 0.14 + (sh() - 0.5) * 0.06;
    if (sh() < 0.6) part(piece, "sign", lathe(x, z, [[0, 0.44], [0.04, 0.44], [0.05, 0.62 + sh() * 0.18], [0, 0.62]], 12));
    else part(piece, "sign", softBox(x - 0.09, x + 0.09, 0.44, 0.52, z - 0.07, z + 0.07, { r: 0.012, e: 0.01, steps: 2, corner: 2, crown: 0.01 }));
  }
  // on the top: the till (a screen on a stalk, a card reader), red trays stacked, a napkin dispenser and straws
  const tz = -1.75;
  part(piece, "steel", lathe(c0 + 0.25, tz, [[0, cH], [0.08, cH], [0.08, cH + 0.01], [0.015, cH + 0.02], [0.015, cH + 0.2], [0, cH + 0.2]], 12));
  part(piece, "tv_plastic", softBox(c0 + 0.22, c0 + 0.28, cH + 0.15, cH + 0.37, tz - 0.17, tz + 0.17, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "display", softBox(c0 + 0.277, c0 + 0.283, cH + 0.165, cH + 0.355, tz - 0.155, tz + 0.155, { r: 0.004, e: 0.0015, steps: 1, corner: 1 }));
  fine(piece, "tv_plastic", softBox(c0 + 0.45, c0 + 0.55, cH, cH + 0.03, tz + 0.25, tz + 0.33, { r: 0.01, e: 0.008, steps: 2, corner: 2, crown: 0.006 }));
  const tr = rng(41);
  for (let k = 0; k < 6; k++) {
    const [dx, dz] = [(tr() - 0.5) * 0.03, (tr() - 0.5) * 0.03];
    part(piece, "kick", softBox(c0 + 0.08 + dx, c0 + 0.44 + dx, cH + k * 0.016, cH + k * 0.016 + 0.014, -1.47 + dz, -1.01 + dz, { r: 0.03, e: 0.006, steps: 1, corner: 2 }));
  }
  part(piece, "brushed", softBox(c0 + 0.3, c0 + 0.48, cH, cH + 0.2, 1.72, 1.9, { r: 0.015, e: 0.008, steps: 2, corner: 2 }));
  fine(piece, "sign", softBox(c0 + 0.478, c0 + 0.488, cH + 0.12, cH + 0.19, 1.74, 1.88, { r: 0.002, e: 0.001, steps: 1, corner: 1 })); // the napkins showing
  fine(piece, "shop_glass", lathe(c0 + 0.38, 1.55, [[0, cH], [0.04, cH], [0.045, cH + 0.23], [0.04, cH + 0.23]], 12));
  return piece;
}

/** One kind of food's equipment: the back counter (stopping for the floor pieces), the appliances, the hood, and what
 *  stands in the middle of the front counter. */
function restaurantGear(kitchen: Kitchen): Piece {
  const piece = companion();
  const { hx, bH } = RS;
  const iz = RS_IZ;
  const gear = GEAR[kitchen];
  // the back counter, stopping for the floor equipment: stainless cupboards with pulls, a plinth, a top
  const gaps = (gear.floor ?? []).map(([, a, c]) => [a, c]).sort((p, q) => p[0] - q[0]);
  let from = -iz;
  for (const [a, c] of [...gaps, [iz, iz]]) {
    if (a - from > 0.1) {
      part(piece, "steel", softBox(-hx, -hx + 0.58, 0, 0.08, from, a, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
      part(piece, "brushed", softBox(-hx, -hx + 0.62, 0.08, 0.9, from, a, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
      part(piece, "brushed", softBox(-hx, -hx + 0.66, 0.9, bH, from, a, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
      const doors = Math.max(1, Math.round((a - from) / 0.5));
      const dw = (a - from) / doors;
      for (let d = 0; d < doors; d++) {
        const z = from + (d + 0.5) * dw;
        if (d > 0) fine(piece, "steel", softBox(-hx + 0.62, -hx + 0.625, 0.14, 0.86, from + d * dw - 0.002, from + d * dw + 0.002, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
        fine(piece, "brushed", tubePath([[-hx + 0.62, 0.78, z - 0.06], [-hx + 0.65, 0.78, z - 0.06], [-hx + 0.65, 0.78, z + 0.06], [-hx + 0.62, 0.78, z + 0.06]], 0.005, 0.005, 6, 3));
      }
    }
    from = Math.max(from, c);
  }
  for (const [kind, a, c] of gear.floor ?? []) (kind === "fryer" ? fryer : kind === "oven" ? deckOven : wokRange)(piece, a, c);
  if (gear.hood) hood(piece, ...gear.hood);
  for (const [kind, z] of gear.back ?? []) ({ fountain, conveyor: conveyorOven, rice: riceCooker, espresso, blender, shawarma })[kind](piece, z);
  // the front counter's centre
  const [fz0, fz1] = [-0.85, 1.3];
  const front = gear.front;
  if (front === "heat") heatShelf(piece, fz0, fz1);
  else if (front === "roller") rollerGrill(piece, -0.3, 0.6);
  else if (front?.[0] === "steam") steamTable(piece, fz0, fz1, front[1]);
  else if (front?.[0] === "case") displayCase(piece, fz0, fz1, front[1]);
  return piece;
}

/** A brand's unit: its own parts (the pictures on the fascia, the sign, the menu boards and the counter; the sign's box;
 *  the counter's body in its laminate; the row of tiles in its colour), with the shared ones drawn alongside. */
function restaurant(b: Brand): Piece {
  const { hx, hz, top } = RS;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: top }, radius: hz, wall: true, front: true, refine: 0.6, farError: 0.05, coarse: {}, with: ["restaurant_shell", "restaurant_kitchen", `restaurant_gear_${b.kitchen}`] };
  fasciaPicture(piece, fasciaSvg(b));
  unitSign(piece, b);
  brandCounter(piece, b);
  return piece;
}

/** The brand's parts below the fascia (a unit's and a kiosk side's): the counter's body in its laminate and its picture,
 *  the row of tiles in its colour, the menu boards' pictures. */
function brandCounter(piece: Piece, b: Brand) {
  const { hx, c0, c1, cH, bH } = RS;
  const ez = RS_IZ - 0.002;
  part(piece, b.body, softBox(c0, c1, 0.1, cH - 0.04, -ez, ez, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  picture(piece, "pic_counter", counterSvg(b), c1 + 0.002, [{ y0: 0.12, y1: cH - 0.06, z0: -ez + 0.03, z1: ez - 0.03 }]);
  tileRow(piece, b.tile, bH + ACCENT_ROW * 0.15, bH + (ACCENT_ROW + 1) * 0.15, ACCENT_ROW);
  addTo((piece.coarse![b.tile] ??= new Geo()), tile(-hx, 0.008, 0, bH + 0.3, bH + 0.45, -RS_IZ, RS_IZ));
  const { y: my, h: mh, w: mw } = MENU;
  picture(piece, "pic_menu", menuSvg(b), MENU.x + 0.0015, [0, 1, 2].map((k) => ({ y0: my, y1: my + mh, z0: 1.4 - 1.4 * k - mw / 2, z1: 1.4 - 1.4 * k + mw / 2, uv: [k / 3, 0, (k + 1) / 3, 1] as [number, number, number, number] })));
}

/** Drawn with a unit on a face off the grid (the food court's diagonal corner, build-props' extra bays): the grid's
 *  steps leave bits of floor and ceiling missing in front of the face, so a black granite sill and a lip of the
 *  ceiling run 40 cm out in front of it. */
function restaurantApron(): Piece {
  const { hx, hz, top } = RS;
  const piece = companion();
  part(piece, "granite", softBox(hx - 0.02, hx + 0.4, 0, 0.006, -hz, hz, { r: 0.004, e: 0.002, steps: 1, corner: 1 }));
  part(piece, "shop_paint", softBox(hx - 0.02, hx + 0.4, top - 0.012, top - 0.002, -hz, hz, { r: 0.003, e: 0.002, steps: 1, corner: 1 }));
  return piece;
}

// ---- the floor 2 food court's dessert kiosks -------------------------------------------------------------

// Two square kiosks, 5 m, in the middle of the two blocks south of the floor 2 south hall, open floor all round them
// (docs/floorplans: a "kiosk" box in a "hall" one), one dessert brand each, served from every side (docs/floorplans/
// props.json "islands"). No core: a ring of counters (the brand's laminate and its picture, a granite top, corner
// counters with a rounded nose) round an open staff floor, posts at the corners holding a canopy up to the halls' 3.5 m
// ceiling, with the brand's band, a sign and downlights on each side, and three menu boards hung over each counter.
// Each side is built in a unit's frame (front at +x = RS.hx, so the brand's pictures, the cases and the menus fit as on
// a unit) and turned into place.
const KS = { half: 2.5, top: 3.5 };
/** The brands that have a kiosk (and no unit): the ice cream and the crêpes. */
const KIOSK_BRANDS = ["polar", "luna"];

/** One side of a kiosk, in a unit's frame: its counter from z -1.75 to 1.75 and the corner at its +z end (turned four
 *  times, each side brings one corner), what stands on it (k: which side), the menus over it, the canopy's face. */
function kioskSide(b: Brand, k: number): Piece {
  const { hx, soffit, c0, c1, cH } = RS;
  const { half: H, top } = KS;
  const piece = companion();
  const [z0, z1] = [-1.75, 1.75];
  const zc = H - 0.05; // the corner's outer face, along z
  part(piece, "steel", softBox(c0 + 0.04, c1 - 0.06, 0, 0.1, z0, z1, { r: 0.006, e: 0.005, steps: 1, corner: 1 }));
  part(piece, b.body, softBox(c0, c1, 0.1, cH - 0.04, z0, z1, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  picture(piece, "pic_counter", counterSvg(b), c1 + 0.002, [{ y0: 0.12, y1: cH - 0.06, z0: z0 + 0.03, z1: z1 - 0.03 }]);
  part(piece, "granite", softBox(c0 - 0.05, c1 + 0.05, cH - 0.04, cH, z0, z1, { r: 0.02, e: 0.018, steps: 3, corner: 2 }));
  fine(piece, "brushed", softBox(c1 - 0.02, c1 + 0.012, 0.1, 0.12, z0, z1, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  // the corner: a counter with a rounded nose, a post at its outer corner up to the canopy
  part(piece, "steel", softBox(c0 + 0.04, c1 - 0.06, 0, 0.1, z1, zc - 0.06, { r: 0.006, e: 0.005, steps: 1, corner: 1 }));
  part(piece, b.body, softBox(c0, c1, 0.1, cH - 0.04, z1, zc, { r: 0.14, e: 0.03, steps: 2, corner: 4 }));
  part(piece, "granite", softBox(c0 - 0.05, c1 + 0.05, cH - 0.04, cH, z1, zc + 0.05, { r: 0.16, e: 0.018, steps: 3, corner: 4 }));
  part(piece, "brushed", softBox(c1 - 0.1, c1 - 0.02, cH, soffit, zc - 0.13, zc - 0.05, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
  // the staff side: a shelf under the top, with cups and napkin packs
  part(piece, "steel", softBox(c0 - 0.28, c0, 0.42, 0.44, z0 + 0.05, z1 - 0.05, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  for (let z = z0 + 0.3; z < z1 - 0.2; z += 0.55) part(piece, "sign", lathe(c0 - 0.14, z, [[0, 0.44], [0.04, 0.44], [0.05, 0.7], [0, 0.7]], 12));
  // on the counter
  const food: Food = b.kitchen === "helados" ? "tubs" : "pastry";
  if (k === 0) displayCase(piece, -1.4, 1.4, food);
  else if (k === 1) {
    displayCase(piece, -1.45, 0.55, b.kitchen === "helados" ? "tubs" : "fruit");
    part(piece, "brushed", softBox(c0 + 0.3, c0 + 0.48, cH, cH + 0.2, 1.0, 1.18, { r: 0.015, e: 0.008, steps: 2, corner: 2 })); // napkins
    fine(piece, "sign", softBox(c0 + 0.478, c0 + 0.488, cH + 0.12, cH + 0.19, 1.02, 1.16, { r: 0.002, e: 0.001, steps: 1, corner: 1 }));
  } else if (k === 2) {
    // the till, on a stalk; the trays; and the hot plates (crêpes) or a cone dispenser (ice cream)
    const tz = -1.2;
    part(piece, "steel", lathe(c0 + 0.25, tz, [[0, cH], [0.08, cH], [0.08, cH + 0.01], [0.015, cH + 0.02], [0.015, cH + 0.2], [0, cH + 0.2]], 12));
    part(piece, "tv_plastic", softBox(c0 + 0.22, c0 + 0.28, cH + 0.15, cH + 0.37, tz - 0.17, tz + 0.17, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
    part(piece, "display", softBox(c0 + 0.277, c0 + 0.283, cH + 0.165, cH + 0.355, tz - 0.155, tz + 0.155, { r: 0.004, e: 0.0015, steps: 1, corner: 1 }));
    for (let t = 0; t < 4; t++) part(piece, "kick", softBox(c0 + 0.08, c0 + 0.44, cH + t * 0.016, cH + t * 0.016 + 0.014, -0.75, -0.29, { r: 0.03, e: 0.006, steps: 1, corner: 2 }));
    if (b.kitchen === "helados")
      for (let s = 0; s < 3; s++) {
        const z = 0.3 + s * 0.35;
        part(piece, "brushed", lathe(c0 + 0.3, z, [[0, cH], [0.07, cH], [0.07, cH + 0.03], [0.045, cH + 0.05], [0.045, cH + 0.42], [0, cH + 0.42]], 14)); // a tube of cones
        fine(piece, "food_bun", lathe(c0 + 0.3, z, [[0, cH + 0.42], [0.04, cH + 0.42], [0.04, cH + 0.47], [0, cH + 0.47]], 10));
      }
    else
      for (const z of [0.4, 1.0]) {
        part(piece, "steel", softBox(c0 + 0.02, c0 + 0.5, cH, cH + 0.1, z - 0.26, z + 0.26, { r: 0.012, e: 0.008, steps: 2, corner: 2 })); // a crêpe maker
        part(piece, "mos_black", lathe(c0 + 0.26, z, [[0, cH + 0.1], [0.2, cH + 0.1], [0.2, cH + 0.11], [0, cH + 0.11]], 20)); // its hot plate
        for (const dz of [-0.2, 0.2]) fine(piece, "display", oriented(lathe(0, 0, [[0, 0], [0.018, 0], [0.018, 0.012], [0, 0.014]], 10), [1, 0, 0], [c0 + 0.5, cH + 0.05, z + dz]));
      }
  } else displayCase(piece, -0.6, 1.45, food);
  // the menu boards, hung from the canopy over the counter: smaller than a unit's (the same picture, at its aspect), so
  // a side's row ends short of the next side's boards at the corner (their backs stand 1.68 m from the kiosk's middle)
  const { y: my, x: mx } = MENU;
  const [mw, step] = [1.04, 1.08];
  const mh = (MENU.h * mw) / MENU.w;
  for (let m = 0; m < 3; m++) {
    const z = step - step * m;
    part(piece, "tv_plastic", softBox(mx - 0.09, mx, my - 0.025, my + mh + 0.025, z - mw / 2 - 0.025, z + mw / 2 + 0.025, { r: 0.015, e: 0.01, steps: 2, corner: 2 }));
    for (const rz of [z - mw / 2 + 0.15, z + mw / 2 - 0.15]) fine(piece, "steel", lathe(mx - 0.045, rz, [[0.005, my + mh + 0.025], [0.005, soffit]], 6));
    fine(piece, "led_red", oriented(lathe(0, 0, [[0, 0], [0.0025, 0], [0.0025, 0.0015], [0, 0.0022]], 8), [1, 0, 0], [mx, my - 0.012, z + mw / 2 - 0.03]));
  }
  picture(piece, "pic_menu", menuSvg(b), mx + 0.0015, [0, 1, 2].map((m) => ({ y0: my, y1: my + mh, z0: step - step * m - mw / 2, z1: step - step * m + mw / 2, uv: [m / 3, 0, (m + 1) / 3, 1] as [number, number, number, number] })));
  // the canopy's face: an aluminium bead at its foot, the foot of the brand's fascia picture (its pattern) at its own
  // aspect, the sign; downlights in its soffit
  part(piece, "alu", run(cord(hx, soffit + 0.02, 0.014), -H, H, [hx - 0.02, soffit + 0.02]));
  const [y0, y1] = [soffit + 0.04, top - 0.012];
  const v0 = 1 - ((y1 - y0) / (2 * H)) * (FASCIA_PX[0] / FASCIA_PX[1]);
  picture(piece, "pic_fascia", fasciaSvg(b), hx + 0.002, [{ y0, y1, z0: -H, z1: H, uv: [0, v0, 1, 1] }]);
  unitSign(piece, b, 1.85, top);
  for (const z of [-1.2, 1.2]) downlight(piece, hx - 0.35, soffit - 0.002, z);
  return piece;
}

/** A dessert kiosk: the floor, the canopy over it all and the collider; its sides (kiosk_case_<brand> and
 *  kiosk_till_<brand>, two of each, turned to face out) are drawn round it by the "islands" entry that places it. */
function kiosk(b: Brand): Piece {
  const { hx, soffit } = RS;
  const { half: H, top } = KS;
  const [c, t] = [`kiosk_case_${b.id}`, `kiosk_till_${b.id}`];
  const piece: Piece = { parts: {}, collider: { hx: H, hz: H, h: top }, radius: H, front: true, refine: 0.6, farError: 0.05, coarse: {}, island: { sides: [[c], [t], [c], [t]], reach: H - hx } };
  part(piece, "rest_quarry", softBox(-H, H, 0, 0.012, -H, H, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  part(piece, "tv_plastic", softBox(-1.2, 1.2, 0.012, 0.026, -1.2, 1.2, { r: 0.03, e: 0.006, steps: 1, corner: 2 })); // the staff's mat
  part(piece, "shop_paint", softBox(-H, H, soffit, top, -H, H, { r: 0.01, e: 0.01, steps: 2, corner: 2 })); // the canopy
  downlight(piece, 0, soffit - 0.002, 0);
  return piece;
}

/** A unit nobody has taken: the shell, the sign gone (its ghost and bolt holes in the primer), the shutter down behind
 *  the fascia's lip and a paper on it: SE ALQUILA. */
function restaurantVacant(): Piece {
  const { hx, hz, top, soffit } = RS;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: top }, radius: hz, wall: true, front: true, refine: 0.6, farError: 0.05, coarse: {}, textured: { shutter: SHUTTER_FILE }, with: ["restaurant_shell"] };
  fasciaPicture(piece, vacantFasciaSvg());
  const at = hx - 0.35; // the shutter's front plane; its hood fills the space under the fascia's front
  piece.parts.shutter = fittedShutter(RS_IZ - 0.05, soffit, at);
  const [pw, ph] = [0.42, (0.42 * PAPER_PX[1]) / PAPER_PX[0]];
  picture(piece, "pic_paper", vacantPaperSvg(), at + 0.05, [{ y0: 1.2, y1: 1.2 + ph, z0: 0.35, z1: 0.35 + pw }]);
  // in front of the shutter, out to the wall's line: a black granite sill, and the padlocks that hold the shutter down
  part(piece, "granite", softBox(at - 0.02, hx, 0, 0.012, -hz + 0.004, hz - 0.004, { r: 0.004, e: 0.003, steps: 1, corner: 1 }));
  for (const z of [-1.6, 1.6]) {
    const x = at + 0.07;
    fine(piece, "steel", softBox(x - 0.03, x + 0.05, 0, 0.012, z - 0.045, z + 0.045, { r: 0.01, e: 0.004, steps: 1, corner: 2 }));
    fine(piece, "chrome", tubePath([[x + 0.03, 0.04, z - 0.012], [x + 0.03, 0.085, z - 0.012], [x + 0.03, 0.095, z], [x + 0.03, 0.085, z + 0.012], [x + 0.03, 0.06, z + 0.012]], 0.0045, 0.0045, 6, 4));
    fine(piece, "kick", softBox(x + 0.012, x + 0.048, 0.0, 0.045, z - 0.024, z + 0.024, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
  }
  return piece;
}

// ---- the walk-in sub shop (floor 2) -----------------------------------------------------------------------

// The small open restaurant on floor 2 (docs/floorplans: secret_2_room, x 45 to 57, y 1 to 7, open to the food court on
// its east side; the secret door is in its west wall), a sandwich shop where the customer walks the line (decided by
// Augusto, 2026-12-13): a long counter from east to west, the subs built along it, then a register where it turns
// north in an L, with the secret door behind the register. The staff side is an aisle along the room's south wall, between
// the line and the back counter (the toaster oven, the bread cabinet, the menus over it), so the player walks behind
// the counter to reach the door. Placed by props.json "place" entries. Each piece is built in a unit's frame (the
// counter at RS.c0 to RS.c1, the back counter at -RS.hx, the front at +x) and moved so it is centred on its origin,
// where its collider is. They are `front` pieces, so the nav blocks their own long boxes (not a disc round them),
// and their `radius` is small: the placement check keeps that much floor clear round the centre, and a counter fills
// most of its room.
const WALKIN = "submarino";
/** The brands that are the walk-in sub shop (and no unit). */
const WALKIN_BRANDS = [WALKIN];
const walkinBrand = () => BRANDS.find((b) => b.id === WALKIN)!;
const WL = { len: 7.2, leg: 4.1, back: 7.0 }; // the line's, the register leg's and the back counter's lengths

/** Moves every part of a piece along x (its frame's depth): a counter built in a unit's frame, centred on its origin. */
function shiftX(piece: Piece, dx: number) {
  for (const g of [...Object.values(piece.parts), ...Object.values(piece.coarse ?? {})]) for (let k = 0; k < g.pos.length; k += 3) g.pos[k] += dx;
}

/** A front counter's body in a unit's frame from z0 to z1: the recessed steel plinth, the brand's laminate with its
 *  picture (repeated every `every` m), the granite top, the kick strip, the staff's shelf under the top with cups. */
function counterBody(piece: Piece, b: Brand, z0: number, z1: number, every: number, seed: number) {
  const { c0, c1, cH } = RS;
  part(piece, "steel", softBox(c0 + 0.04, c1 - 0.06, 0, 0.1, z0 + 0.02, z1 - 0.02, { r: 0.006, e: 0.005, steps: 1, corner: 1 }));
  part(piece, b.body, softBox(c0, c1, 0.1, cH - 0.04, z0, z1, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  const n = Math.max(1, Math.round((z1 - z0) / every));
  const w = (z1 - z0) / n;
  picture(piece, "pic_counter", counterSvg(b), c1 + 0.002, Array.from({ length: n }, (_, k) => ({ y0: 0.12, y1: cH - 0.06, z0: z0 + k * w + 0.03, z1: z0 + (k + 1) * w - 0.03 })));
  for (let k = 1; k < n; k++) fine(piece, "brushed", softBox(c1 - 0.004, c1 + 0.008, 0.1, cH - 0.04, z0 + k * w - 0.012, z0 + k * w + 0.012, { r: 0.003, e: 0.002, steps: 1, corner: 1 })); // a joint strip
  part(piece, "granite", softBox(c0 - 0.05, c1 + 0.05, cH - 0.04, cH, z0, z1, { r: 0.02, e: 0.018, steps: 3, corner: 2 }));
  fine(piece, "brushed", softBox(c1 - 0.02, c1 + 0.012, 0.1, 0.12, z0, z1, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  part(piece, "steel", softBox(c0 - 0.2, c0, 0.42, 0.44, z0 + 0.08, z1 - 0.08, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  const sh = rng(seed);
  for (let z = z0 + 0.25; z < z1 - 0.2; z += 0.3 + sh() * 0.4) {
    const x = c0 - 0.1 + (sh() - 0.5) * 0.04;
    if (sh() < 0.6) part(piece, "sign", lathe(x, z, [[0, 0.44], [0.04, 0.44], [0.05, 0.62 + sh() * 0.18], [0, 0.62]], 12));
    else part(piece, "sign", softBox(x - 0.09, x + 0.09, 0.44, 0.52, z - 0.07, z + 0.07, { r: 0.012, e: 0.01, steps: 2, corner: 2, crown: 0.01 }));
  }
}

/** The line: 7.2 m of counter, the sub built along it from its +z end (east) to its -z end (west, the register): the
 *  bread in wire baskets and the sauces, the cold case of meats and cheeses, the vegetables under a sneeze guard; a
 *  tray rail along the customer's side. */
function walkinLine(b: Brand): Piece {
  const { c0, c1, cH } = RS;
  const H = WL.len / 2;
  const piece: Piece = { parts: {}, collider: { hx: 0.545, hz: H, h: 1.5 }, radius: 0.45, front: true, refine: 0.6, farError: 0.05, coarse: {} };
  counterBody(piece, b, -H, H, 2.4, 53);
  // the tray rail: three brushed tubes on brackets, out over the customer's side
  for (let z = -H + 0.3; z <= H - 0.25; z += 1.1) part(piece, "steel", softBox(c1 + 0.02, c1 + 0.24, cH - 0.1, cH - 0.075, z - 0.025, z + 0.025, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
  for (const dx of [0.08, 0.15, 0.22]) part(piece, "brushed", tubePath([[c1 + dx, cH - 0.065, -H + 0.05], [c1 + dx, cH - 0.065, H - 0.05]], 0.011, 0.011, 8, 1));
  // the bread: wire baskets of loaves, a board and its knife, the sauce bottles in a caddy (z 2.45 to 3.55)
  const br = rng(59);
  for (const z of [3.2, 2.75]) {
    part(piece, "steel", softBox(c0 + 0.08, c0 + 0.5, cH, cH + 0.012, z - 0.2, z + 0.2, { r: 0.01, e: 0.004, steps: 1, corner: 2 }));
    for (const s of [-1, 1]) fine(piece, "chrome", tubePath([[c0 + 0.08, cH + 0.012, z + s * 0.2], [c0 + 0.08, cH + 0.1, z + s * 0.2], [c0 + 0.5, cH + 0.1, z + s * 0.2], [c0 + 0.5, cH + 0.012, z + s * 0.2]], 0.004, 0.004, 5, 1));
    for (let k = 0; k < 5; k++) {
      const x = c0 + 0.12 + k * 0.075 + (br() - 0.5) * 0.02;
      part(piece, br() < 0.5 ? "food_bun" : "food_cream", softBox(x - 0.032, x + 0.032, cH + 0.014, cH + 0.07 + br() * 0.01, z - 0.18, z + 0.18, { r: 0.03, e: 0.02, steps: 2, corner: 3, crown: 0.012 })); // a loaf, 30 cm
    }
  }
  part(piece, "rest_brown", softBox(c0 + 0.2, c1 - 0.06, cH, cH + 0.025, 2.0, 2.45, { r: 0.012, e: 0.008, steps: 2, corner: 2 })); // the board
  fine(piece, "brushed", softBox(c0 + 0.3, c0 + 0.32, cH + 0.025, cH + 0.03, 2.05, 2.35, { r: 0.003, e: 0.002, steps: 1, corner: 1 })); // the bread knife's blade
  fine(piece, "mos_black", softBox(c0 + 0.295, c0 + 0.325, cH + 0.025, cH + 0.045, 2.35, 2.46, { r: 0.008, e: 0.004, steps: 1, corner: 2 }));
  part(piece, "brushed", softBox(c0 + 0.06, c0 + 0.2, cH, cH + 0.06, 2.0, 2.45, { r: 0.008, e: 0.005, steps: 1, corner: 2 })); // the sauce caddy
  ["food_red", "rest_yellow", "food_cream", "mos_orange", "food_green"].forEach((m, k) => {
    const z = 2.06 + k * 0.085;
    part(piece, m, lathe(c0 + 0.13, z, [[0, cH + 0.02], [0.03, cH + 0.02], [0.032, cH + 0.18], [0.012, cH + 0.21], [0.006, cH + 0.24], [0, cH + 0.24]], 10)); // a squeeze bottle
  });
  // the cold case: meats and cheeses in hotel pans; then the vegetables, under a sneeze guard
  displayCase(piece, -0.55, 1.9, "bins");
  steamTable(piece, -H + 0.15, -0.65, ["food_green", "food_red", "food_cream", "mos_black", "rest_yellow", "food_green", "mos_orange"]);
  shiftX(piece, -0.645); // from the staff shelf (c0 - 0.2) to the tray rail (c1 + 0.24)
  return piece;
}

/** A soda fountain tower on a counter (the walk-in's corner), in a unit's frame from z0 to z1, 2.5 m tall: a drip
 *  tray with its grille, a stainless tower whose front is the flavours' panel (unlit), six valves with their levers
 *  and the ice chute between them, a header box on top. */
function sodaTower(piece: Piece, z0: number, z1: number) {
  const { c0, c1, cH } = RS;
  const [xb, xf, top] = [c0 + 0.02, c0 + 0.42, cH + 1.32]; // the tower's back, its front, its top
  part(piece, "brushed", softBox(xb, c1 - 0.03, cH, cH + 0.05, z0, z1, { r: 0.012, e: 0.008, steps: 2, corner: 2 })); // the drip tray
  for (let z = z0 + 0.06; z < z1 - 0.04; z += 0.045) fine(piece, "steel", softBox(xf + 0.02, c1 - 0.06, cH + 0.049, cH + 0.053, z - 0.007, z + 0.007, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  part(piece, "brushed", softBox(xb, xf, cH + 0.05, top, z0, z1, { r: 0.02, e: 0.015, steps: 2, corner: 2 }));
  fine(piece, "steel", softBox(xb + 0.02, xf - 0.02, cH + 0.5, cH + 0.505, z0 - 0.002, z1 + 0.002, { r: 0.002, e: 0.001, steps: 1, corner: 1 })); // a panel joint round it
  // the panel, in a black bezel
  const [py0, py1] = [cH + 0.62, top - 0.06];
  part(piece, "mos_black", softBox(xf - 0.005, xf + 0.012, py0 - 0.03, py1 + 0.03, z0 + 0.03, z1 - 0.03, { r: 0.01, e: 0.006, steps: 2, corner: 2 }));
  picture(piece, "pic_soda", sodaSvg(), xf + 0.0125, [{ y0: py0, y1: py1, z0: z0 + 0.05, z1: z1 - 0.05 }]);
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) fine(piece, "chrome", oriented(boltHead(0.005, false), [1, 0, 0], [xf + 0.012, (py0 + py1) / 2 + sy * ((py1 - py0) / 2 + 0.015), (z0 + z1) / 2 + sz * ((z1 - z0) / 2 - 0.045)]));
  // the valves (three each side of the ice chute): a block, its nozzle, its lever
  const step = (z1 - z0) / 8;
  for (let k = 1; k <= 7; k++) {
    const z = z0 + k * step;
    if (k === 4) {
      part(piece, "brushed", softBox(xf, xf + 0.11, cH + 0.36, cH + 0.6, z - 0.07, z + 0.07, { r: 0.015, e: 0.01, steps: 2, corner: 2 })); // the ice chute
      part(piece, "tv_plastic", softBox(xf + 0.09, xf + 0.12, cH + 0.24, cH + 0.36, z - 0.05, z + 0.05, { r: 0.01, e: 0.006, steps: 2, corner: 2 })); // its paddle
      continue;
    }
    part(piece, "tv_plastic", softBox(xf, xf + 0.08, cH + 0.44, cH + 0.56, z - 0.045, z + 0.045, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
    fine(piece, "chrome", lathe(xf + 0.05, z, [[0, cH + 0.44], [0.016, cH + 0.44], [0.012, cH + 0.4], [0, cH + 0.4]], 10)); // the nozzle
    fine(piece, "chrome", tubePath([[xf + 0.075, cH + 0.43, z], [xf + 0.1, cH + 0.34, z], [xf + 0.095, cH + 0.3, z]], 0.006, 0.006, 6, 3)); // the lever
  }
  // the header box on top, its strip
  part(piece, "mos_black", softBox(xb, xf + 0.03, top, top + 0.16, z0, z1, { r: 0.02, e: 0.012, steps: 2, corner: 2 }));
  fine(piece, "food_red", softBox(xf + 0.03, xf + 0.034, top + 0.05, top + 0.11, z0 + 0.1, z1 - 0.1, { r: 0.003, e: 0.002, steps: 1, corner: 1 }));
  fine(piece, "led_red", oriented(lathe(0, 0, [[0, 0], [0.0025, 0], [0.0025, 0.0015], [0, 0.0022]], 8), [1, 0, 0], [xf + 0.034, top + 0.08, z1 - 0.06])); // standby
}

/** The register, where the line turns north (the L): 4.1 m of counter, its +z end (south) at the line's end. A tall
 *  soda tower in the corner, the till on its stalk and the card reader where the line ends, a tip jar, a basket of chips,
 *  a cookie case. */
function walkinTill(b: Brand): Piece {
  const { c0, cH } = RS;
  const H = WL.leg / 2;
  const piece: Piece = { parts: {}, collider: { hx: 0.45, hz: H, h: 2.5 }, radius: 0.35, front: true, refine: 0.6, farError: 0.05, coarse: {} };
  counterBody(piece, b, -H, H, 2.05, 61);
  // the till, a card reader on a cord, the cash drawer's front under the top (staff side)
  const tz = 0.35;
  part(piece, "steel", lathe(c0 + 0.25, tz, [[0, cH], [0.08, cH], [0.08, cH + 0.01], [0.015, cH + 0.02], [0.015, cH + 0.2], [0, cH + 0.2]], 12));
  part(piece, "tv_plastic", softBox(c0 + 0.22, c0 + 0.28, cH + 0.15, cH + 0.37, tz - 0.17, tz + 0.17, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "display", softBox(c0 + 0.277, c0 + 0.283, cH + 0.165, cH + 0.355, tz - 0.155, tz + 0.155, { r: 0.004, e: 0.0015, steps: 1, corner: 1 }));
  part(piece, "tv_plastic", softBox(c0 + 0.5, c0 + 0.58, cH, cH + 0.035, tz - 0.36, tz - 0.27, { r: 0.012, e: 0.008, steps: 2, corner: 2, crown: 0.006 })); // the card reader
  fine(piece, "display", softBox(c0 + 0.575, c0 + 0.582, cH + 0.012, cH + 0.03, tz - 0.35, tz - 0.28, { r: 0.002, e: 0.001, steps: 1, corner: 1 }));
  fine(piece, "mos_black", tubePath([[c0 + 0.5, cH + 0.01, tz - 0.31], [c0 + 0.35, cH + 0.005, tz - 0.25], [c0 + 0.27, cH + 0.01, tz - 0.12]], 0.004, 0.004, 5, 3));
  part(piece, "tv_plastic", softBox(c0 - 0.02, c0 + 0.03, cH - 0.24, cH - 0.06, tz - 0.22, tz + 0.22, { r: 0.008, e: 0.006, steps: 2, corner: 2 })); // the cash drawer's front
  fine(piece, "brushed", softBox(c0 - 0.03, c0 - 0.018, cH - 0.17, cH - 0.15, tz - 0.06, tz + 0.06, { r: 0.004, e: 0.003, steps: 1, corner: 1 }));
  // the tip jar between the till and the soda tower; a wire basket of chip bags on the till's other side
  fine(piece, "shop_glass", lathe(c0 + 0.5, tz + 0.31, [[0, cH], [0.055, cH], [0.06, cH + 0.16], [0.05, cH + 0.17], [0, cH + 0.17]], 12));
  fine(piece, "food_cream", softBox(c0 + 0.47, c0 + 0.53, cH + 0.005, cH + 0.03, tz + 0.28, tz + 0.34, { r: 0.008, e: 0.004, steps: 1, corner: 1 })); // a few coins' worth of paper
  const bz = -0.36;
  part(piece, "steel", softBox(c0 + 0.1, c0 + 0.55, cH, cH + 0.012, bz - 0.2, bz + 0.2, { r: 0.01, e: 0.004, steps: 1, corner: 2 }));
  for (const [x, z] of [[c0 + 0.1, bz - 0.2], [c0 + 0.55, bz - 0.2], [c0 + 0.1, bz + 0.2], [c0 + 0.55, bz + 0.2]]) fine(piece, "chrome", tubePath([[x, cH + 0.012, z], [x, cH + 0.16, z]], 0.004, 0.004, 5, 1));
  const ch = rng(67);
  for (let k = 0; k < 6; k++) {
    const [x, z] = [c0 + 0.17 + (k % 3) * 0.14, bz - 0.1 + Math.floor(k / 3) * 0.2];
    part(piece, ["food_red", "rest_yellow", "rest_blue", "food_green"][k % 4], softBox(x - 0.06, x + 0.06, cH + 0.012, cH + 0.14 + ch() * 0.04, z - 0.08, z + 0.08, { r: 0.03, e: 0.025, steps: 2, corner: 2, crown: 0.02 })); // a bag of chips
  }
  // the soda tower in the L's corner (tall: from the tables it hides the secret door behind it), the cookies at the far end
  sodaTower(piece, 0.8, 2.0);
  displayCase(piece, -1.95, -0.7, "pastry");
  shiftX(piece, -0.55); // from the staff shelf (c0 - 0.2) to the top's nose (c1 + 0.05)
  return piece;
}

/** The back counter along the room's south wall (the staff side): stainless cupboards, the bread cabinet (a tall
 *  warmer with a glass door and the day's loaves), the toaster oven, a microwave; the menu boards hung from the ceiling
 *  over it, facing the customers across the line. */
function walkinBack(b: Brand): Piece {
  const { hx, bH } = RS;
  const H = WL.back / 2;
  const piece: Piece = { parts: {}, collider: { hx: 0.33, hz: H, h: 1.95 }, radius: 0.32, wall: true, front: true, refine: 0.6, farError: 0.05, coarse: {} };
  const [cab0, cab1] = [2.35, 3.45]; // the bread cabinet, at the line's start
  const runs: [number, number][] = [[-H, cab0 - 0.02]];
  for (const [from, a] of runs) {
    part(piece, "steel", softBox(-hx, -hx + 0.58, 0, 0.08, from, a, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
    part(piece, "brushed", softBox(-hx, -hx + 0.62, 0.08, 0.9, from, a, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
    part(piece, "brushed", softBox(-hx, -hx + 0.66, 0.9, bH, from, a, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
    const doors = Math.max(1, Math.round((a - from) / 0.55));
    const dw = (a - from) / doors;
    for (let d = 0; d < doors; d++) {
      const z = from + (d + 0.5) * dw;
      if (d > 0) fine(piece, "steel", softBox(-hx + 0.62, -hx + 0.625, 0.14, 0.86, from + d * dw - 0.002, from + d * dw + 0.002, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
      fine(piece, "brushed", tubePath([[-hx + 0.62, 0.78, z - 0.06], [-hx + 0.65, 0.78, z - 0.06], [-hx + 0.65, 0.78, z + 0.06], [-hx + 0.62, 0.78, z + 0.06]], 0.005, 0.005, 6, 3));
    }
  }
  // the bread cabinet: a stainless box on casters, a glass door, racks of loaves behind it
  const [bx0, bx1] = [-hx + 0.02, -hx + 0.64];
  for (const x of [bx0 + 0.06, bx1 - 0.06]) for (const z of [cab0 + 0.06, cab1 - 0.06]) {
    part(piece, "mos_black", oriented(lathe(0, 0, [[0, -0.03], [0.03, -0.03], [0.03, 0.03], [0, 0.03]], 10), [0, 0, 1], [x, 0.05, z])); // a caster's wheel
    fine(piece, "steel", softBox(x - 0.02, x + 0.02, 0.07, 0.1, z - 0.02, z + 0.02, { r: 0.004, e: 0.003, steps: 1, corner: 1 }));
  }
  part(piece, "brushed", softBox(bx0, bx1, 0.1, 1.9, cab0, cab1, { r: 0.015, e: 0.012, steps: 2, corner: 2 }));
  part(piece, "interior", softBox(bx1 - 0.05, bx1 + 0.001, 0.25, 1.75, cab0 + 0.06, cab1 - 0.06, { r: 0.004, e: 0.002, steps: 1, corner: 1 }));
  part(piece, "shop_glass", softBox(bx1 + 0.002, bx1 + 0.014, 0.22, 1.78, cab0 + 0.04, cab1 - 0.04, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  fine(piece, "chrome", tubePath([[bx1 + 0.014, 0.75, cab1 - 0.1], [bx1 + 0.05, 0.75, cab1 - 0.1], [bx1 + 0.05, 1.25, cab1 - 0.1], [bx1 + 0.014, 1.25, cab1 - 0.1]], 0.009, 0.009, 6, 3)); // its handle
  const lv = rng(71);
  for (let y = 0.4; y < 1.7; y += 0.3) {
    fine(piece, "steel", softBox(bx0 + 0.05, bx1 - 0.06, y - 0.006, y, cab0 + 0.08, cab1 - 0.08, { r: 0.002, e: 0.002, steps: 1, corner: 1 })); // a rack
    for (let k = 0; k < 6; k++) if (lv() < 0.75) {
      const z = cab0 + 0.17 + k * 0.155;
      part(piece, lv() < 0.6 ? "food_bun" : "food_cream", softBox(bx0 + 0.1, bx1 - 0.12, y, y + 0.07, z - 0.045, z + 0.045, { r: 0.035, e: 0.025, steps: 2, corner: 3, crown: 0.015 }));
    }
  }
  fine(piece, "led_red", oriented(lathe(0, 0, [[0, 0], [0.0025, 0], [0.0025, 0.0015], [0, 0.0022]], 8), [1, 0, 0], [bx1 + 0.001, 1.84, cab0 + 0.15])); // its standby light
  // on the counter: the toaster oven (the conveyor) and a microwave on its shelf
  conveyorOven(piece, 0.6);
  const mz = -1.5;
  part(piece, "brushed", softBox(-hx + 0.04, -hx + 0.48, bH, bH + 0.3, mz - 0.26, mz + 0.26, { r: 0.015, e: 0.012, steps: 2, corner: 2 }));
  part(piece, "display", softBox(-hx + 0.48, -hx + 0.486, bH + 0.05, bH + 0.25, mz - 0.22, mz + 0.06, { r: 0.008, e: 0.002, steps: 1, corner: 2 })); // its window
  fine(piece, "tv_plastic", softBox(-hx + 0.48, -hx + 0.49, bH + 0.05, bH + 0.25, mz + 0.1, mz + 0.22, { r: 0.006, e: 0.003, steps: 1, corner: 1 }));
  for (const z of [-2.6, -0.5, 1.5]) part(piece, "sign", lathe(-hx + 0.3, z, [[0, bH], [0.045, bH], [0.055, bH + 0.36], [0.05, bH + 0.36], [0, bH + 0.36]], 14)); // stacks of cups
  // the menu boards, hung from the room's 3.5 m ceiling over the counter's front edge, facing across the line
  const [my, mx, ceil] = [2.0, -hx + 0.72, 3.5];
  const { h: mh, w: mw } = MENU;
  for (let k = 0; k < 3; k++) {
    const zc = -1.4 + 1.4 * k;
    part(piece, "tv_plastic", softBox(mx - 0.09, mx, my - 0.025, my + mh + 0.025, zc - mw / 2 - 0.025, zc + mw / 2 + 0.025, { r: 0.015, e: 0.01, steps: 2, corner: 2 }));
    for (const z of [zc - mw / 2 + 0.15, zc + mw / 2 - 0.15]) {
      fine(piece, "steel", lathe(mx - 0.045, z, [[0.005, my + mh + 0.025], [0.005, ceil]], 6));
      fine(piece, "steel", lathe(mx - 0.045, z, [[0, ceil - 0.012], [0.022, ceil - 0.012], [0.022, ceil], [0, ceil]], 10));
    }
    fine(piece, "led_red", oriented(lathe(0, 0, [[0, 0], [0.0025, 0], [0.0025, 0.0015], [0, 0.0022]], 8), [1, 0, 0], [mx, my - 0.012, zc + mw / 2 - 0.03]));
  }
  // the picture's left board (k = 0) is the viewer's left, +z
  picture(piece, "pic_menu", menuSvg(b), mx + 0.0015, [0, 1, 2].map((k) => ({ y0: my, y1: my + mh, z0: 1.4 - 1.4 * k - mw / 2, z1: 1.4 - 1.4 * k + mw / 2, uv: [k / 3, 0, (k + 1) / 3, 1] as [number, number, number, number] })));
  shiftX(piece, hx - 0.33);
  return piece;
}

/** A drinks cooler behind the register (two glass doors, the bottles in rows, its lights off and the compressor's
 *  grille at its foot), against the wall north of the secret door. Front at +x, centred. */
function walkinCooler(): Piece {
  const [hx, hz, h] = [0.34, 1.2, 1.95];
  const piece: Piece = { parts: {}, collider: { hx, hz, h }, radius: 0.32, wall: true, front: true, refine: 0.5, farError: 0.04, coarse: {} };
  part(piece, "mos_black", softBox(-hx, hx - 0.03, 0, 0.14, -hz + 0.02, hz - 0.02, { r: 0.008, e: 0.006, steps: 1, corner: 1 }));
  for (let z = -hz + 0.1; z < hz - 0.08; z += 0.05) fine(piece, "steel", softBox(hx - 0.032, hx - 0.026, 0.03, 0.11, z - 0.008, z + 0.008, { r: 0.002, e: 0.001, steps: 1, corner: 1 })); // the grille
  part(piece, "kick", softBox(-hx, hx, 0.14, h, -hz, hz, { r: 0.02, e: 0.015, steps: 2, corner: 2 }));
  part(piece, "interior", softBox(hx - 0.04, hx + 0.001, 0.22, h - 0.28, -hz + 0.06, hz - 0.06, { r: 0.004, e: 0.002, steps: 1, corner: 1 }));
  for (const [z0, z1] of [[-hz + 0.04, -0.01], [0.01, hz - 0.04]]) {
    part(piece, "mos_black", softBox(hx + 0.001, hx + 0.03, 0.18, h - 0.24, z0, z1, { r: 0.012, e: 0.008, steps: 2, corner: 2 })); // the door's frame
    part(piece, "shop_glass", softBox(hx + 0.03, hx + 0.036, 0.24, h - 0.3, z0 + 0.05, z1 - 0.05, { r: 0.004, e: 0.002, steps: 1, corner: 1 }));
    const hz2 = z1 > 0 ? z0 + 0.09 : z1 - 0.09;
    fine(piece, "chrome", tubePath([[hx + 0.03, 0.85, hz2], [hx + 0.07, 0.85, hz2], [hx + 0.07, 1.35, hz2], [hx + 0.03, 1.35, hz2]], 0.01, 0.01, 6, 3));
  }
  const r = rng(73);
  for (let y = 0.3; y < h - 0.4; y += 0.33) {
    fine(piece, "steel", softBox(-hx + 0.08, hx - 0.06, y - 0.008, y, -hz + 0.08, hz - 0.08, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
    for (let z = -hz + 0.14; z < hz - 0.1; z += 0.095) if (r() < 0.8) {
      const m = ["food_red", "food_green", "rest_yellow", "mos_orange", "shop_glass"][Math.floor(r() * 5)];
      part(piece, m, lathe(hx - 0.12, z, [[0, y], [0.032, y], [0.032, y + 0.17], [0.014, y + 0.22], [0.012, y + 0.25], [0, y + 0.25]], 6)); // a bottle
    }
  }
  // the light box on top, with the brand's sign dark
  part(piece, "mos_black", softBox(hx - 0.05, hx + 0.03, h - 0.24, h - 0.02, -hz + 0.02, hz - 0.02, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
  fine(piece, "food_red", softBox(hx + 0.03, hx + 0.034, h - 0.2, h - 0.06, -0.6, 0.6, { r: 0.004, e: 0.002, steps: 1, corner: 1 }));
  return piece;
}

/** The sign over the room's open side, on the face where the food court's 4.2 m ceiling steps down to the room's
 *  3.5 m: the brand's band (the foot of its fascia picture, at its aspect) the room's width, an aluminium bead along its
 *  foot and its top, the sign's lightbox in the middle. Overhead: no collider. Front at +x (the food court). */
function walkinSign(b: Brand): Piece {
  const [y0, y1, hz] = [3.5, 4.2, 3.0];
  const piece: Piece = { parts: {}, collider: { hx: 0.12, hz, h: y1 }, radius: 0.3, overhead: true, refine: 0.6, farError: 0.05, coarse: {} };
  part(piece, "shop_paint", softBox(-0.01, 0.004, y0, y1, -hz, hz, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  const v0 = 1 - ((y1 - y0 - 0.04) / (2 * hz)) * (FASCIA_PX[0] / FASCIA_PX[1]);
  picture(piece, "pic_fascia", fasciaSvg(b), 0.006, [{ y0: y0 + 0.02, y1: y1 - 0.02, z0: -hz, z1: hz, uv: [0, v0, 1, 1] }]);
  for (const y of [y0 + 0.012, y1 - 0.012]) part(piece, "alu", run(cord(0.006, y, 0.012), -hz, hz, [0, y]));
  const fh = 0.52;
  const fw = (fh * SIGN_PX[0]) / SIGN_PX[1];
  const cy = (y0 + y1) / 2;
  part(piece, "alu", softBox(0.006, 0.1, cy - fh / 2 - 0.03, cy + fh / 2 + 0.03, -fw / 2 - 0.03, fw / 2 + 0.03, { r: 0.03, e: 0.015, steps: 2, corner: 3 }));
  picture(piece, "pic_sign", signSvg(b), 0.1015, [{ y0: cy - fh / 2, y1: cy + fh / 2, z0: -fw / 2, z1: fw / 2 }]);
  for (const z of [-fw / 2 - 0.016, fw / 2 + 0.016]) for (const y of [cy - fh / 2 - 0.016, cy + fh / 2 + 0.016]) fine(piece, "chrome", oriented(boltHead(0.005, false), [1, 0, 0], [0.1, y, z]));
  return piece;
}

/** The shop's posters (restaurants.mts PROMOS) in snap frames on its walls: a black backing board, an aluminium profile
 *  round the print (its front strips clamp it), a clear sheet over it, a screw in each corner. Back on the wall at -x,
 *  front at +x; the first name is the viewer's left. */
const PP = { w: 0.6, h: 0.85, gap: 1.0, cy: 1.65, bw: 0.03 };
function walkinPosters(names: string[]): Piece {
  const { w, h, gap, cy, bw } = PP;
  const hx = 0.015;
  const piece: Piece = { parts: {}, collider: { hx, hz: (gap * (names.length - 1)) / 2 + w / 2 + bw, h: cy + h / 2 + bw }, radius: 0.1, wall: true, coarse: {} };
  const n: V3 = [1, 0, 0];
  names.forEach((name, k) => {
    const zc = ((names.length - 1) / 2 - k) * gap;
    const [ow, oh] = [w / 2 + bw, h / 2 + bw];
    part(piece, "mos_black", softBox(-hx, -hx + 0.006, cy - oh + 0.004, cy + oh - 0.004, zc - ow + 0.004, zc + ow - 0.004, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
    for (const s of [-1, 1]) {
      const [ya, yb] = s > 0 ? [cy + h / 2, cy + oh] : [cy - oh, cy - h / 2];
      part(piece, "alu", softBox(-hx + 0.004, hx, ya, yb, zc - ow, zc + ow, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
      const [za, zb] = s > 0 ? [zc + w / 2, zc + ow] : [zc - ow, zc - w / 2];
      part(piece, "alu", softBox(-hx + 0.004, hx, cy - h / 2, cy + h / 2, za, zb, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
    }
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) fine(piece, "chrome", oriented(boltHead(0.004, false), n, [hx, cy + sy * (oh - bw / 2), zc + sz * (ow - bw / 2)]));
    picture(piece, `pic_promo_${name}`, PROMOS[name](), -hx + 0.008, [{ y0: cy - h / 2, y1: cy + h / 2, z0: zc - w / 2, z1: zc + w / 2 }]);
    part(piece, "shop_glass", softBox(-hx + 0.009, -hx + 0.011, cy - h / 2, cy + h / 2, zc - w / 2, zc + w / 2, { r: 0.001, e: 0.0008, steps: 1, corner: 1 }));
  });
  return piece;
}

// ---- TVs -------------------------------------------------------------------------------------------------

/** A copy of g turned by `a` radians about the z axis through (px, py): positions and normals. */
function tiltedZ(g: Geo, a: number, px: number, py: number): Geo {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const out = new Geo();
  for (let i = 0; i < g.pos.length; i += 3) {
    const [x, y] = [g.pos[i] - px, g.pos[i + 1] - py];
    out.pos.push(px + x * c - y * s, py + x * s + y * c, g.pos[i + 2]);
    out.nrm.push(g.nrm[i] * c - g.nrm[i + 1] * s, g.nrm[i] * s + g.nrm[i + 1] * c, g.nrm[i + 2]);
  }
  out.idx.push(...g.idx);
  if (g.uv) out.uv = g.uv.slice();
  return out;
}

/** A 65-inch flat screen, its face at x = 0 facing +x, centred at height cy, passed through T (its mount's tilt).
 *  Off for the night: a black screen and a red standby light. */
const TV = { hw: 0.725, hh: 0.415 };
function tvSet(piece: Piece, T: (g: Geo) => Geo, cy: number) {
  const { hw, hh } = TV;
  // the set: a slim body with a deeper rounded hump at the back, the bezel round a dark screen, a logo and a standby light
  part(piece, "tv_plastic", T(softBox(-0.078, -0.03, cy - 0.27, cy + 0.25, -0.5, 0.5, { r: 0.04, e: 0.025, steps: 3, corner: 3 })));
  part(piece, "tv_plastic", T(softBox(-0.034, 0, cy - hh, cy + hh, -hw, hw, { r: 0.008, e: 0.006, steps: 2, corner: 2 })));
  part(piece, "display", T(softBox(-0.004, 0.0016, cy - hh + 0.016, cy + hh - 0.008, -hw + 0.008, hw - 0.008, { r: 0.003, e: 0.0015, steps: 1, corner: 2 })));
  for (let k = 0; k < 7; k++) fine(piece, "tv_plastic", T(softBox(-0.081, -0.077, cy + 0.06, cy + 0.18, -0.42 + k * 0.03, -0.405 + k * 0.03, { r: 0.003, e: 0.002, steps: 1, corner: 1 }))); // vent slots' ribs
  fine(piece, "chrome", T(softBox(0, 0.0012, cy - hh + 0.005, cy - hh + 0.01, -0.035, 0.035, { r: 0.002, e: 0.0006, steps: 1, corner: 1 })));
  fine(piece, "led_red", T(oriented(lathe(0, 0, [[0, 0], [0.003, 0], [0.003, 0.0015], [0, 0.0025]], 8), [1, 0, 0], [0, cy - hh + 0.007, hw - 0.07])));
  // the VESA plate on the back, and its four bolts
  part(piece, "mount", T(softBox(-0.088, -0.078, cy - 0.16, cy + 0.16, -0.2, 0.2, { r: 0.01, e: 0.004, steps: 1, corner: 2 })));
  for (const z of [-0.15, 0.15]) for (const y of [cy - 0.11, cy + 0.11]) fine(piece, "chrome", T(oriented(boltHead(0.007), [-1, 0, 0], [-0.088, y, z])));
}

// ---- food court column ------------------------------------------------------------------------------------

// The food court's round structural columns, as in reference/photos/foodcourt_second-floor.jpg: a 1.16 m column
// clad in grey painted panels (their joints show as thin cover beads) from a brushed steel kick band up into a
// cove at the 3.5 m ceiling, with the stuck-on signs of a food court (the red tray sign, a paper no-smoking notice)
// and, on some, a TV on a tilt bracket at the top, facing +x. The origin is the column's centre on the floor.
const FC = { r: 0.58, ceil: 4.2, cy: 3.3, tilt: -0.1 }; // ceil: FOODCOURT_CEIL_H in scripts/blockout/config.mts

/** A grid on the column's surface, `out` beyond it: angles a0..a1 (from +x towards +z), heights y0..y1. */
function onColumn(out: number, a0: number, a1: number, y0: number, y1: number, cols = 8): V3[][] {
  const r = FC.r + out;
  return [y0, y1].map((y) => Array.from({ length: cols + 1 }, (_, k): V3 => {
    const a = a0 + ((a1 - a0) * k) / cols;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  }));
}
/** A thin plate wrapped on the column: centred at angle a, w wide (m of arc), y0..y1, `out` thick. */
function wrappedPlate(a: number, w: number, y0: number, y1: number, out: number, cols = 8): Geo {
  const h = w / 2 / FC.r;
  return plate(onColumn(out, a - h, a + h, y0, y1, cols), out - 0.0005, [Math.cos(a), 0, Math.sin(a)]);
}

function foodcourtColumn(tv: boolean): Piece {
  const { r: R, ceil, cy, tilt } = FC;
  const piece: Piece = { parts: {}, collider: { hx: 0.53, hz: 0.53, h: ceil }, radius: 0.85, refine: 0.5, farError: 0.02, coarse: {} };
  // the brushed steel kick band, its rolled top edge and its screws
  part(piece, "brushed", lathe(0, 0, [[R - 0.01, 0], [R + 0.012, 0], [R + 0.014, 0.004], [R + 0.014, 0.142], [R + 0.011, 0.148], [R - 0.01, 0.15]], 48));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    fine(piece, "chrome", oriented(boltHead(0.0045, false), [Math.cos(a), 0, Math.sin(a)], [Math.cos(a) * (R + 0.014), 0.075, Math.sin(a) * (R + 0.014)]));
  }
  // the shaft, and the plaster cove flaring into the ceiling
  // (two lathes: one surface's facing is decided at its middle ring, and the cove's underside would flip the shaft)
  part(piece, "shop_paint", lathe(0, 0, [[R, 0.148], [R, 1.4], [R, 2.7], [R, ceil - 0.12]], 48));
  part(piece, "shop_paint", lathe(0, 0, [[R, ceil - 0.12], [R + 0.006, ceil - 0.09], [R + 0.02, ceil - 0.05], [R + 0.045, ceil - 0.015], [R + 0.07, ceil + 0.02]], 48));
  // the cladding's four joints, thin cover beads from the band to the cove
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    fine(piece, "shop_paint", placed(softBox(R - 0.004, R + 0.0035, 0.15, ceil - 0.11, -0.011, 0.011, { r: 0.003, e: 0.002, steps: 1, corner: 1 }), -a, 0, 0, 0));
  }
  // the red "Por favor, recogé tu bandeja" sign (its lettering suggested by white strips and three chevrons) and,
  // under it, a paper no-smoking notice taped on, both on the side away from the TV
  const sa = Math.PI * 0.55;
  part(piece, "kick", wrappedPlate(sa, 0.4, 1.72, 1.94, 0.004));
  fine(piece, "sign", wrappedPlate(sa + 0.07, 0.2, 1.86, 1.885, 0.0055, 4));
  fine(piece, "sign", wrappedPlate(sa + 0.03, 0.28, 1.77, 1.835, 0.0055, 5));
  for (let k = 0; k < 3; k++) {
    const a = sa - 0.33 + k * 0.045;
    fine(piece, "sign", placed(oriented(lathe(0, 0, [[0, 0], [0.016, 0], [0, 0.002]], 3), [1, 0, 0], [R + 0.004, 1.87, 0]), -a, 0, 0, 0)); // a chevron
  }
  const na = sa + 0.06;
  part(piece, "sign", wrappedPlate(na, 0.2, 1.3, 1.58, 0.0012, 6));
  fine(piece, "kick", placed(oriented(lathe(0, 0, [[0.048, 0], [0.06, 0], [0.06, 0.0008], [0.048, 0.0008]], 24), [1, 0, 0], [R + 0.0012, 1.49, 0]), -na, 0, 0, 0)); // the red ring
  fine(piece, "kick", placed(oriented(placed(softBox(-0.006, 0.006, 0, 0.0009, -0.05, 0.05, { r: 0.002, e: 0.0003, steps: 1, corner: 1 }), Math.PI / 4, 0, 0, 0), [1, 0, 0], [R + 0.0012, 1.49, 0]), -na, 0, 0, 0)); // its slash
  fine(piece, "steel", wrappedPlate(na, 0.06, 1.485, 1.495, 0.0016, 2)); // the cigarette
  for (let k = 0; k < 4; k++) fine(piece, "steel", wrappedPlate(na - 0.01 + (k % 2) * 0.02, 0.14 - k * 0.015, 1.39 - k * 0.022, 1.398 - k * 0.022, 0.0016, 3)); // its small print
  for (const [da, y] of [[-0.19, 1.58], [0.19, 1.58], [-0.19, 1.3], [0.19, 1.3]] as const) fine(piece, "glass", wrappedPlate(na + da, 0.05, y - 0.012, y + 0.012, 0.0018, 2)); // tape on the corners
  if (tv) {
    // the bracket: two vertical rails bolted to the column, arms out to the tilt head
    for (const s of [-1, 1]) {
      part(piece, "mount", softBox(R - 0.014, R + 0.012, cy - 0.32, cy + 0.32, s * 0.1 - 0.025, s * 0.1 + 0.025, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
      for (const y of [cy - 0.27, cy + 0.27]) fine(piece, "chrome", oriented(boltHead(0.008), [1, 0, 0], [R + 0.012, y, s * 0.1]));
      for (const y of [cy - 0.12, cy + 0.12]) part(piece, "mount", softBox(R + 0.01, R + 0.085, y - 0.02, y + 0.02, s * 0.1 - 0.012, s * 0.1 + 0.012, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
      fine(piece, "chrome", oriented(boltHead(0.008), [0, 0, s], [R + 0.075, cy, s * 0.112]));
    }
    part(piece, "mount", softBox(R + 0.06, R + 0.09, cy - 0.15, cy + 0.15, -0.112, 0.112, { r: 0.008, e: 0.005, steps: 1, corner: 2 })); // the tilt head
    tvSet(piece, (g) => tiltedZ(placed(g, 0, R + 0.178, 0, 0), tilt, R + 0.075, cy), cy);
    // the cable: out of the set's back, down to a raceway that runs up the column into the ceiling
    const ra = 0.62;
    const [rx, rz] = [Math.cos(ra) * R, Math.sin(ra) * R];
    part(piece, "shop_paint", placed(softBox(R - 0.005, R + 0.016, cy - 0.35, ceil - 0.11, -0.018, 0.018, { r: 0.005, e: 0.004, steps: 1, corner: 2 }), -ra, 0, 0, 0));
    part(piece, "mount", tubePath([[R + 0.1, cy - 0.05, 0.3], [R + 0.08, cy - 0.3, 0.3], [rx + 0.04, cy - 0.42, rz + 0.02], [rx + 0.012, cy - 0.35, rz + 0.008]], 0.005, 0.005, 6, 10));
  }
  return piece;
}

// ---- wall columns -------------------------------------------------------------------------------------------

// Engaged columns where a row of restaurant units leaves bare wall, so the food court's walls do not read as boxes
// (asked by Augusto, 2026-12-14): a half column on the plain stretch at a run's end, its origin on the wall's line,
// and at the blocks' outside corners a half column in place of the corner (Augusto: not a column in front of it): the
// corner cut back square to its bisector, the half column standing on the cut, its middle where the corner was (a
// square corner) or a little past it (the diagonal hall's obtuse corner). The blockout's corner walls are left
// inside it. The same cladding as the round columns, slimmer: grey painted panels with cover beads, a brushed kick
// band, the plaster cove into the 4.2 m ceiling, and on a flat wall a steel angle where it meets the wall. It fills
// `open` radians round +x; a corner's runs a little past half, so its edges tuck into the walls.
const WC = { r: 0.48, ceil: 4.2 };
/** A lathe over part of a turn only: `profile` (r, y) swept from angle a0 to a1 (from +x towards +z). */
function arcLathe(profile: [number, number][], a0: number, a1: number, segs: number): Geo {
  const rings = profile.map(([r, y]) => Array.from({ length: segs + 1 }, (_, k): V3 => {
    const a = a0 + ((a1 - a0) * k) / segs;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  }));
  return loft(rings, false, [0, profile[Math.floor(profile.length / 2)][1], 0]);
}
function wallColumn(open: number, R = WC.r, angles = true, ceil = WC.ceil): Piece {
  const [a0, a1] = [-open / 2, open / 2];
  const segs = Math.ceil((open / (Math.PI * 2)) * 48);
  const piece: Piece = { parts: {}, collider: { hx: R - 0.05, hz: R - 0.05, h: ceil }, radius: R, refine: 0.5, farError: 0.02, coarse: {} };
  // the brushed steel kick band, its rolled top edge and its screws
  part(piece, "brushed", arcLathe([[R - 0.01, 0], [R + 0.012, 0], [R + 0.014, 0.004], [R + 0.014, 0.142], [R + 0.011, 0.148], [R - 0.01, 0.15]], a0, a1, segs));
  for (let a = a0 + 0.3; a < a1 - 0.2; a += Math.PI / 4)
    fine(piece, "chrome", oriented(boltHead(0.0045, false), [Math.cos(a), 0, Math.sin(a)], [Math.cos(a) * (R + 0.014), 0.075, Math.sin(a) * (R + 0.014)]));
  // the shaft, and the plaster cove flaring into the ceiling (two lofts, as on the round columns)
  part(piece, "shop_paint", arcLathe([[R, 0.148], [R, 1.4], [R, 2.7], [R, ceil - 0.12]], a0, a1, segs));
  part(piece, "shop_paint", arcLathe([[R, ceil - 0.12], [R + 0.006, ceil - 0.09], [R + 0.02, ceil - 0.05], [R + 0.045, ceil - 0.015], [R + 0.07, ceil + 0.02]], a0, a1, segs));
  // the cladding's joints: thin cover beads from the band to the cove, a quarter turn apart
  for (let a = -Math.PI / 4 - Math.floor((open / 2 - Math.PI / 4) / (Math.PI / 2)) * (Math.PI / 2); a < a1 - 0.25; a += Math.PI / 2)
    if (a > a0 + 0.25) fine(piece, "shop_paint", placed(softBox(R - 0.004, R + 0.0035, 0.15, ceil - 0.11, -0.011, 0.011, { r: 0.003, e: 0.002, steps: 1, corner: 1 }), -a, 0, 0, 0));
  // where it meets a flat wall: a steel angle up each edge, screwed to the wall, and the band's end caps
  if (angles) for (const s of [-1, 1]) {
    const a = s * open / 2;
    const [c, n] = [Math.cos(a), Math.sin(a)]; // along the wall, outward from the axis
    const [tx, tz] = [n * s, -c * s]; // the wall's face normal at this edge (toward the open floor)
    // the angle's leg on the wall: 4 cm wide, beside the column, from the band to the cove
    const leg = (d0: number, d1: number, o0: number, o1: number, y0: number, y1: number) => {
      const pts = (d: number, o: number): [number, number] => [c * (R + d) + tx * o, n * (R + d) + tz * o];
      const [p0, p1] = [pts(d0, o0), pts(d1, o1)];
      const [cx, cz] = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      const along = Math.hypot(c * (d1 - d0), n * (d1 - d0)) / 2 || 0.002;
      const out = Math.abs(o1 - o0) / 2 || 0.002;
      const rot = Math.atan2(n, c);
      return placed(softBox(-along, along, y0, y1, -out, out, { r: 0.0015, e: 0.001, steps: 1, corner: 1 }), -rot, cx, 0, cz);
    };
    part(piece, "brushed", leg(0, 0.04, 0, 0.003, 0.15, ceil - 0.12));
    for (let y = 0.45; y < ceil - 0.3; y += 0.6) fine(piece, "chrome", oriented(boltHead(0.0035, false), [tx, 0, tz], [c * (R + 0.025) + tx * 0.003, y, n * (R + 0.025) + tz * 0.003]));
    part(piece, "brushed", leg(-0.01, 0.014, 0, 0.004, 0, 0.15)); // the band's end, against the wall
  }
  return piece;
}

// ---- food court ceiling ---------------------------------------------------------------------------------

// The food court's ceiling, as in reference/photos/foodcourt_second-floor.jpg: round suspended discs at different
// heights, some overlapping, each with a ring of downlights in its underside: plain light ones, red ones, dark brown
// ones, and a big ring whose middle rises into a cove (lit in the day; off for the night). Between them the smooth
// ceiling is dotted with small downlights (ceiling_downlight). They hang from the food courts' 4.2 m ceiling: overhead pieces.
const CEIL = 4.2; // FOODCOURT_CEIL_H in scripts/blockout/config.mts
const FC_CEIL = CEIL;

/** A flat ring (an annulus, or a disc when rIn is 0) at height y, facing down or up. */
function flatRing(rIn: number, rOut: number, y: number, down: boolean, sides = 64): Geo {
  const ring = (r: number) => Array.from({ length: sides }, (_, k): V3 => [Math.cos((k / sides) * Math.PI * 2) * r, y, Math.sin((k / sides) * Math.PI * 2) * r]);
  return loft([ring(rIn), ring((rIn + rOut) / 2), ring(rOut)], true, [0, y + (down ? 1 : -1), 0]); // it faces away from that point
}
/** g with its faces turned the other way (an inside surface from a lathe, which faces out). */
function flipped(g: Geo): Geo {
  const out = new Geo();
  out.pos.push(...g.pos);
  for (const n of g.nrm) out.nrm.push(-n);
  for (let i = 0; i < g.idx.length; i += 3) out.idx.push(g.idx[i], g.idx[i + 2], g.idx[i + 1]);
  return out;
}
/** A recessed downlight, its face at height y (facing down), centred at (x, z): a trim ring round a dark lens. */
function downlight(piece: Piece, x: number, y: number, z: number, near = true) {
  const add = near ? fine : part;
  add(piece, "lamp", placed(flatRing(0.047, 0.078, y, true, 20), 0, x, 0, z));
  add(piece, "lamp", placed(lathe(0, 0, [[0.078, y], [0.078, y + 0.005]], 20), 0, x, 0, z));
  add(piece, "display", placed(flatRing(0, 0.047, y + 0.001, true, 16), 0, x, 0, z));
}

type DiscStyle = "white" | "red" | "dark" | "cove";
const DISCS: Record<DiscStyle, { r: number; drop: number; t: number; face: string; under: string; inner?: number }> = {
  white: { r: 1.6, drop: 0.45, t: 0.18, face: "disc_white", under: "disc_white" },
  red: { r: 1.25, drop: 0.3, t: 0.14, face: "disc_red", under: "disc_red" },
  dark: { r: 1.45, drop: 0.7, t: 0.16, face: "disc_dark", under: "disc_dark" },
  cove: { r: 2.1, drop: 0.15, t: 0.2, face: "disc_white", under: "disc_white", inner: 1.3 },
};

/** A disc hung from a ceiling `CEIL` high (the food court's, or a hall's), `scale` its size and drop. */
function ceilingDisc(style: DiscStyle, CEIL = FC_CEIL, scale = 1): Piece {
  const { face, under } = DISCS[style];
  const [R, drop, t, inner] = [DISCS[style].r * scale, DISCS[style].drop * scale, DISCS[style].t, DISCS[style].inner && DISCS[style].inner! * scale];
  const top = CEIL - drop;
  const bottom = top - t;
  const piece: Piece = { parts: {}, collider: { hx: R, hz: R, h: CEIL }, radius: R, overhead: true, refine: 0.6, farError: 0.03, coarse: {} };
  part(piece, face, lathe(0, 0, [[R, bottom], [R, top]], 96)); // the fascia
  part(piece, under, flatRing(inner ?? 0, R, bottom, true, 96)); // the underside
  part(piece, face, flatRing(inner ?? 0, R, top, false, 96)); // the top (seen from the food court stairs' landing)
  // a thin aluminium trim round its top edge, and a shadow line round the foot of the fascia
  fine(piece, "alu", lathe(0, 0, [[R + 0.004, top - 0.018], [R + 0.004, top]], 96));
  fine(piece, "alu", flatRing(R, R + 0.004, top - 0.018, true, 96));
  fine(piece, face, lathe(0, 0, [[R - 0.006, bottom + 0.012], [R - 0.006, bottom + 0.022]], 96));
  fine(piece, face, flatRing(R - 0.006, R, bottom + 0.022, true, 96));
  fine(piece, face, flatRing(R - 0.006, R, bottom + 0.012, false, 96));
  if (inner) {
    // the cove: the middle rises to the ceiling; a lip inside the rim hides the light strip, and the recess is lighter
    part(piece, face, flipped(lathe(0, 0, [[inner, bottom], [inner, CEIL - 0.004]], 96)));
    part(piece, "disc_cove", flatRing(0, inner, CEIL - 0.004, true, 96));
    fine(piece, face, flatRing(inner - 0.1, inner, top - 0.02, true, 96));
    fine(piece, face, flipped(lathe(0, 0, [[inner - 0.1, top - 0.06], [inner - 0.1, top - 0.02]], 96)));
    fine(piece, "lamp", flatRing(inner - 0.09, inner - 0.02, top - 0.06, false, 96)); // the light strip, on the lip
  } else {
    // the hangers: three rods from its top up to the ceiling
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.4;
      fine(piece, "steel", tubePath([[Math.cos(a) * R * 0.6, top, Math.sin(a) * R * 0.6], [Math.cos(a) * R * 0.6, CEIL, Math.sin(a) * R * 0.6]], 0.006, 0.006, 6, 1));
    }
  }
  // the downlights: a ring of them, and an inner ring on the larger discs (the cove's sit on its ring)
  const rings = inner ? [(inner + R) / 2] : [R * 0.62];
  for (const rr of rings) {
    const n = Math.max(4, Math.round((Math.PI * 2 * rr) / 1.0));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rr;
      downlight(piece, Math.cos(a) * rr, bottom - 0.004, Math.sin(a) * rr);
    }
  }
  return piece;
}

/** One of the small downlights dotted over the ceiling between the discs. */
function ceilingDownlight(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.08, hz: 0.08, h: CEIL }, radius: 0.1, overhead: true };
  downlight(piece, 0, CEIL - 0.006, 0, false);
  return piece;
}

// ---- cinema food stand ----------------------------------------------------------------------------------

// One 6 m bay of the floor 3 cinema's food stand (reference/other photos/cinema-food-stand-*), set against the
// stand's block (back at local -x) and reaching 2.4 m into the concourse: an orange counter with a dark stone top
// and frosted candy cases in its front, the staff aisle behind it, a back counter with a machine on it, the
// orange, red, white and black mosaic on the back wall, and a navy fascia over the front with two menu screens
// (off for the night) and a vent grille. Four bays side by side make the 24 m stand.
// top: the concourse ceiling (4.2 m, scripts/blockout/config.mts) less the stage the stand stands on (0.45 m, src/engine/stage.ts)
const CS = { hx: 1.2, hz: 3, top: 3.75, front: 0.62, counterH: 1.0 };
const SCR = 3.2; // the menu screens' centre, in the middle of the fascia (SCREEN_PLACES in src/engine/screens.ts)

/** A wall tile facing +x: its face at x + d, chamfered by c down to its outline (y0..y1, z0..z1) at x. Five quads:
 *  small mosaic tiles in their hundreds cannot afford a rounded box each. */
function tile(x: number, d: number, c: number, y0: number, y1: number, z0: number, z1: number): Geo {
  const g = new Geo();
  const quad = (a: V3, b: V3, cc: V3, dd: V3, out: V3) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
    const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    const nn: V3 = [n[0] / l, n[1] / l, n[2] / l];
    if (nn[0] * out[0] + nn[1] * out[1] + nn[2] * out[2] < 0) g.quad(dd, cc, b, a, [-nn[0], -nn[1], -nn[2]]);
    else g.quad(a, b, cc, dd, nn);
  };
  const f = x + d;
  const [fy0, fy1, fz0, fz1] = [y0 + c, y1 - c, z0 + c, z1 - c];
  quad([f, fy0, fz0], [f, fy0, fz1], [f, fy1, fz1], [f, fy1, fz0], [1, 0, 0]);
  quad([x, y0, z0], [x, y0, z1], [f, fy0, fz1], [f, fy0, fz0], [1, -1, 0]);
  quad([x, y1, z0], [f, fy1, fz0], [f, fy1, fz1], [x, y1, z1], [1, 1, 0]);
  quad([x, y0, z0], [f, fy0, fz0], [f, fy1, fz0], [x, y1, z0], [1, 0, -1]);
  quad([x, y0, z1], [x, y1, z1], [f, fy1, fz1], [f, fy0, fz1], [1, 0, 1]);
  return g;
}

function cinemaCounter(machine: "popcorn" | "drinks"): Piece {
  const { hx, hz, top, front, counterH } = CS;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: top }, radius: hz, wall: true, front: true, refine: 0.5, farError: 0.04, coarse: {} };
  const ez = hz - 0.01; // ends stop just short of the bay's edge, so neighbouring bays never share a face
  // the counter: orange body over a dark recessed plinth, a dark granite top with a rounded nose
  part(piece, "steel", softBox(front + 0.04, hx - 0.06, 0, 0.1, -ez, ez, { r: 0.006, e: 0.005, steps: 1, corner: 1 }));
  part(piece, "cin_orange", softBox(front, hx - 0.03, 0.1, counterH, -ez, ez, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  part(piece, "granite", softBox(front - 0.05, hx + 0.02, counterH, counterH + 0.05, -ez, ez, { r: 0.02, e: 0.018, steps: 3, corner: 2 }));
  // the staff side, seen from the aisle (a hiding spot, src/engine/hiding.ts): a steel shelf under the top on brackets,
  // with the stand's stock on it: stacks of cups, popcorn boxes and napkin packs, a few out of line
  const sh = rng(machine === "popcorn" ? 41 : 43);
  part(piece, "steel", softBox(front - 0.3, front, 0.42, 0.44, -ez + 0.08, ez - 0.08, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  fine(piece, "steel", run([[front - 0.3, 0.44], [front - 0.302, 0.47], [front - 0.296, 0.47]], -ez + 0.08, ez - 0.08, [front - 0.28, 0.45])); // its lip
  for (const z of [-ez + 0.3, -1, 1, ez - 0.3]) {
    fine(piece, "steel", softBox(front - 0.012, front, 0.3, 0.42, z - 0.015, z + 0.015, { r: 0.003, e: 0.002, steps: 1, corner: 1 }));
    fine(piece, "steel", tubePath([[front - 0.008, 0.31, z], [front - 0.2, 0.415, z]], 0.006, 0.006, 6, 1)); // the strut
    for (const y of [0.33, 0.39]) fine(piece, "chrome", oriented(boltHead(0.004, false), [-1, 0, 0], [front - 0.012, y, z]));
  }
  for (let z = -ez + 0.25; z < ez - 0.2; z += 0.32 + sh() * 0.25) {
    const kind = sh();
    const x = front - 0.15 + (sh() - 0.5) * 0.06;
    if (kind < 0.45) {
      // a stack of nested cups, slightly leaning
      const n = 0.25 + sh() * 0.25;
      part(piece, "sign", warped(lathe(x, z, [[0, 0.44], [0.04, 0.44], [0.05, 0.44 + n], [0.044, 0.44 + n], [0, 0.44 + n - 0.01]], 12), ([px, py, pz]) => [px + (py - 0.44) * 0.03, py, pz]));
    } else if (kind < 0.8) {
      // flat-packed popcorn boxes, red, a few high
      const h = 0.06 + Math.floor(sh() * 3) * 0.04;
      part(piece, "kick", softBox(x - 0.11, x + 0.11, 0.44, 0.44 + h, z - 0.08, z + 0.08, { r: 0.004, e: 0.003, steps: 1, corner: 1 }));
      fine(piece, "sign", softBox(x - 0.111, x + 0.111, 0.44 + h - 0.022, 0.44 + h - 0.012, z - 0.081, z + 0.081, { r: 0.001, e: 0.001, steps: 1, corner: 1 })); // the white band printed on them
    } else {
      // a pack of napkins in its film
      part(piece, "sign", softBox(x - 0.09, x + 0.09, 0.44, 0.52, z - 0.07, z + 0.07, { r: 0.012, e: 0.01, steps: 2, corner: 2, crown: 0.01 }));
    }
  }
  // two frosted candy cases in the front, in aluminium frames, screwed at the corners
  for (const cz of [-1.45, 1.45]) {
    const [z0, z1] = [cz - 1.05, cz + 1.05];
    part(piece, "alu", softBox(hx - 0.04, hx - 0.01, 0.24, 0.86, z0, z1, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
    part(piece, "sign", softBox(hx - 0.015, hx - 0.006, 0.28, 0.82, z0 + 0.04, z1 - 0.04, { r: 0.004, e: 0.002, steps: 1, corner: 2 }));
    for (const z of [z0 + 0.02, z1 - 0.02]) for (const y of [0.26, 0.84]) fine(piece, "chrome", oriented(boltHead(0.004, false), [1, 0, 0], [hx - 0.01, y, z]));
    fine(piece, "alu", run([[hx - 0.006, 0.545], [hx + 0.002, 0.55], [hx - 0.006, 0.555]], z0 + 0.04, z1 - 0.04, [hx - 0.02, 0.55])); // the shelf line seen through the frost
  }
  // on the top: a till (a screen on a stalk and a card reader), a napkin dispenser and a straw holder
  const tz = -0.2;
  part(piece, "steel", lathe(front + 0.25, tz, [[0, counterH + 0.05], [0.08, counterH + 0.05], [0.08, counterH + 0.06], [0.015, counterH + 0.07], [0.015, counterH + 0.25], [0, counterH + 0.25]], 12));
  part(piece, "tv_plastic", softBox(front + 0.22, front + 0.28, counterH + 0.2, counterH + 0.42, tz - 0.17, tz + 0.17, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "display", softBox(front + 0.277, front + 0.283, counterH + 0.215, counterH + 0.405, tz - 0.155, tz + 0.155, { r: 0.004, e: 0.001, steps: 1, corner: 1 }));
  fine(piece, "tv_plastic", softBox(front + 0.45, front + 0.55, counterH + 0.05, counterH + 0.08, tz + 0.3, tz + 0.38, { r: 0.01, e: 0.008, steps: 2, corner: 2, crown: 0.006 }));
  part(piece, "brushed", softBox(front + 0.3, front + 0.48, counterH + 0.05, counterH + 0.25, 1.6, 1.78, { r: 0.015, e: 0.008, steps: 2, corner: 2 }));
  fine(piece, "sign", softBox(front + 0.3, front + 0.31, counterH + 0.17, counterH + 0.24, 1.62, 1.76, { r: 0.002, e: 0.001, steps: 1, corner: 1 })); // the napkins showing
  fine(piece, "shop_glass", lathe(front + 0.35, 2.1, [[0, counterH + 0.05], [0.04, counterH + 0.05], [0.045, counterH + 0.28], [0.04, counterH + 0.28]], 12));
  // the back counter and its cupboard doors, with pulls
  part(piece, "cin_orange", softBox(-hx, -hx + 0.62, 0.08, 0.9, -ez, ez, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "steel", softBox(-hx, -hx + 0.58, 0, 0.08, -ez, ez, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  part(piece, "brushed", softBox(-hx, -hx + 0.66, 0.9, 0.94, -ez, ez, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
  for (let z = -ez + 0.5; z < ez; z += 0.5) fine(piece, "steel", softBox(-hx + 0.62, -hx + 0.625, 0.14, 0.86, z - 0.002, z + 0.002, { r: 0.001, e: 0.001, steps: 1, corner: 1 })); // door joints
  for (let z = -ez + 0.25; z < ez; z += 0.5) fine(piece, "brushed", tubePath([[-hx + 0.62, 0.78, z - 0.06], [-hx + 0.65, 0.78, z - 0.06], [-hx + 0.65, 0.78, z + 0.06], [-hx + 0.62, 0.78, z + 0.06]], 0.005, 0.005, 6, 3));
  // the staff's memo, taped to a cupboard door under its pull, a little crooked, where someone crouching behind the
  // counter has it in front of them (./memo.mts; the note that opens the first time the player hides here). Its
  // picture's top left at the viewer's top left: the viewer faces -x, so their right is -z.
  {
    const [mw, mh] = MEMO_SIZE;
    const [cy, cz, tilt] = [0.53, 0.26, (machine === "popcorn" ? -3 : 4) * (Math.PI / 180)];
    const corner = (u: number, v: number): V3 => [-hx + 0.623, cy + v * Math.cos(tilt) + u * Math.sin(tilt), cz - u * Math.cos(tilt) + v * Math.sin(tilt)];
    const g = new Geo();
    const n: V3 = [1, 0, 0];
    g.quadN(corner(-mw / 2, mh / 2), corner(mw / 2, mh / 2), corner(mw / 2, -mh / 2), corner(-mw / 2, -mh / 2), n, n, n, n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    piece.parts.memo = g;
    (piece.images ??= {}).memo = MEMO;
  }
  // the mosaic on the back wall, 20 cm tiles from the back counter up to the soffit, in the stand's colours
  const rnd = rng(machine === "popcorn" ? 53 : 59);
  const tiles = ["mos_orange", "mos_orange", "mos_red", "mos_white", "mos_black", "mos_orange", "mos_red"];
  for (let y = 0.96; y < 2.56; y += 0.2)
    for (let z = -ez; z < ez - 0.05; z += 0.2) fine(piece, tiles[Math.floor(rnd() * tiles.length)], tile(-hx, 0.008, 0.003, y + 0.003, y + 0.197, z + 0.003, Math.min(z + 0.197, ez)));
  // the far version's mosaic: 40 cm tiles in the same colours, so the wall keeps its look past the LOD distance
  for (let y = 0.96; y < 2.56; y += 0.4)
    for (let z = -ez; z < ez - 0.05; z += 0.4) {
      const m = tiles[Math.floor(rnd() * tiles.length)];
      addTo((piece.coarse![m] ??= new Geo()), tile(-hx, 0.008, 0, y, Math.min(y + 0.4, 2.56), z, Math.min(z + 0.4, ez)));
    }
  // the machine on the back counter
  if (machine === "popcorn") {
    // a popcorn cabinet: red frame and roof, glass sides, a steel kettle hanging inside, a crumb drawer
    const [x0, x1, z0, z1, y0, y1] = [-hx + 0.05, -hx + 0.6, -0.4, 0.4, 0.94, 1.75];
    part(piece, "kick", softBox(x0, x1, y0, y0 + 0.12, z0, z1, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
    part(piece, "kick", softBox(x0, x1, y1 - 0.12, y1, z0, z1, { r: 0.02, e: 0.015, steps: 2, corner: 2 }));
    for (const z of [z0, z1 - 0.03]) for (const x of [x0, x1 - 0.03]) part(piece, "kick", softBox(x, x + 0.03, y0 + 0.12, y1 - 0.12, z, z + 0.03, { r: 0.004, e: 0.003, steps: 1, corner: 1 }));
    part(piece, "shop_glass", softBox(x1 - 0.02, x1 - 0.012, y0 + 0.12, y1 - 0.12, z0 + 0.03, z1 - 0.03, { r: 0.002, e: 0.001, steps: 1, corner: 1 }));
    for (const z of [z0 + 0.012, z1 - 0.02]) part(piece, "shop_glass", softBox(x0 + 0.03, x1 - 0.03, y0 + 0.12, y1 - 0.12, z, z + 0.008, { r: 0.002, e: 0.001, steps: 1, corner: 1 }));
    part(piece, "brushed", lathe((x0 + x1) / 2, 0, [[0, y1 - 0.3], [0.13, y1 - 0.3], [0.15, y1 - 0.22], [0.15, y1 - 0.18], [0, y1 - 0.18]], 16));
    fine(piece, "brushed", tubePath([[(x0 + x1) / 2, y1 - 0.18, 0], [(x0 + x1) / 2, y1 - 0.12, 0]], 0.012, 0.012, 8, 1));
    part(piece, "sign", softBox(x0 + 0.04, x1 - 0.04, y0 + 0.12, y0 + 0.2, z0 + 0.04, z1 - 0.04, { r: 0.01, e: 0.02, steps: 2, corner: 2, crown: 0.03 })); // popcorn left in the tray
    fine(piece, "chrome", softBox(x1, x1 + 0.012, y0 + 0.04, y0 + 0.08, -0.08, 0.08, { r: 0.005, e: 0.003, steps: 1, corner: 2 })); // the drawer pull
  } else {
    // a drinks fountain: a brushed cabinet with a dark lit-panel face (off), six nozzles over a drip tray, a cup stack
    const [x0, x1, z0, z1, y0] = [-hx + 0.05, -hx + 0.55, -0.55, 0.55, 0.94];
    part(piece, "brushed", softBox(x0, x1 - 0.12, y0, y0 + 0.75, z0, z1, { r: 0.015, e: 0.01, steps: 2, corner: 2 }));
    part(piece, "display", softBox(x1 - 0.13, x1 - 0.11, y0 + 0.42, y0 + 0.72, z0 + 0.04, z1 - 0.04, { r: 0.006, e: 0.002, steps: 1, corner: 2 }));
    part(piece, "brushed", softBox(x0 + 0.2, x1, y0, y0 + 0.05, z0, z1, { r: 0.01, e: 0.006, steps: 2, corner: 2 })); // the drip tray
    for (let z = z0 + 0.06; z < z1 - 0.04; z += 0.05) fine(piece, "steel", softBox(x0 + 0.24, x1 - 0.04, y0 + 0.049, y0 + 0.052, z - 0.006, z + 0.006, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
    for (let k = 0; k < 6; k++) {
      const z = z0 + 0.12 + k * 0.17;
      fine(piece, "steel", oriented(lathe(0, 0, [[0, 0], [0.018, 0], [0.018, 0.05], [0.01, 0.07], [0, 0.07]], 10), [0, -1, 0], [x1 - 0.17, y0 + 0.4, z]));
      fine(piece, "tv_plastic", softBox(x1 - 0.13, x1 - 0.1, y0 + 0.3, y0 + 0.38, z - 0.03, z + 0.03, { r: 0.006, e: 0.004, steps: 1, corner: 2 })); // the push lever
    }
    part(piece, "sign", lathe(-hx + 0.3, 1.0, [[0, 0.94], [0.045, 0.94], [0.055, 1.34], [0.05, 1.34], [0, 1.34]], 14)); // a stack of cups
  }
  // the fascia: a navy box over the front, a bead along its foot, two menu screens set in it and a vent between
  part(piece, "cin_navy", softBox(0.25, hx, 2.62, top, -hz, hz, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  fine(piece, "cin_navy", run(cord(hx, 2.65, 0.012), -hz, hz, [hx - 0.02, 2.65]));
  for (const z of [-1.5, 1.5]) {
    part(piece, "tv_plastic", softBox(hx, hx + 0.05, SCR - 0.3, SCR + 0.3, z - 0.55, z + 0.55, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
    part(piece, "display", softBox(hx + 0.046, hx + 0.052, SCR - 0.285, SCR + 0.285, z - 0.535, z + 0.535, { r: 0.003, e: 0.0015, steps: 1, corner: 2 }));
    fine(piece, "led_red", oriented(lathe(0, 0, [[0, 0], [0.0025, 0], [0.0025, 0.0015], [0, 0.0022]], 8), [1, 0, 0], [hx + 0.05, SCR - 0.292, z + 0.48]));
  }
  part(piece, "alu", softBox(hx, hx + 0.015, SCR - 0.2, SCR + 0.2, -0.4, 0.4, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  for (let y = SCR - 0.16; y < SCR + 0.18; y += 0.04) fine(piece, "mount", softBox(hx + 0.012, hx + 0.017, y, y + 0.018, -0.36, 0.36, { r: 0.002, e: 0.001, steps: 1, corner: 1 })); // the grille's louvres
  // the soffit's downlights (off), over the counter
  for (const z of [-2.2, -0.75, 0.75, 2.2]) {
    fine(piece, "alu", oriented(lathe(0, 0, [[0, 0], [0.06, 0], [0.063, 0.004], [0.055, 0.007], [0, 0.002]], 16), [0, -1, 0], [0.75, 2.62, z]));
    fine(piece, "lamp", oriented(lathe(0, 0, [[0, 0.003], [0.04, 0.003], [0.04, 0.0035], [0, 0.0035]], 16), [0, -1, 0], [0.75, 2.62, z]));
  }
  return piece;
}

/** The panel that closes an open end of the stand (its two outer bays), so the staff aisle behind the counter is not
 *  seen from the cinemas' hallways: orange laminate up to the fascia, navy above it like the fascia, a steel plinth,
 *  a navy bead at the counter's height, a brushed corner guard on its front edge and the seams between laminate
 *  sheets. As deep as a bay (local x, front +x), 3 cm thick (local z). */
function cinemaCounterEnd(): Piece {
  const { hx, top } = CS;
  const t = 0.015;
  const piece: Piece = { parts: {}, collider: { hx, hz: 0.02, h: top }, radius: 0.1, refine: 0.5, coarse: {} };
  part(piece, "steel", softBox(-hx, hx - 0.03, 0, 0.1, -t + 0.004, t - 0.004, { r: 0.003, e: 0.003, steps: 1, corner: 1 }));
  part(piece, "cin_orange", softBox(-hx, hx, 0.1, 2.62, -t, t, { r: 0.006, e: 0.005, steps: 2, corner: 2 }));
  part(piece, "cin_navy", softBox(-hx, hx, 2.62, top, -t, t, { r: 0.006, e: 0.005, steps: 2, corner: 2 }));
  part(piece, "cin_navy", softBox(-hx + 0.01, hx - 0.01, 1.0, 1.05, -t - 0.007, t + 0.007, { r: 0.008, e: 0.007, steps: 2, corner: 2 })); // the bead at counter height
  fine(piece, "cin_navy", softBox(-hx + 0.01, hx - 0.01, 2.6, 2.64, -t - 0.005, t + 0.005, { r: 0.006, e: 0.005, steps: 2, corner: 2 })); // and at the fascia's foot
  // the laminate's sheet seams
  for (const x of [-0.4, 0.4]) fine(piece, "tv_plastic", softBox(x - 0.002, x + 0.002, 0.12, 2.6, -t - 0.0008, t + 0.0008, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  // the corner guard on the front edge, screwed through both faces
  part(piece, "brushed", softBox(hx - 0.025, hx + 0.012, 0.1, 2.0, -t - 0.006, t + 0.006, { r: 0.006, e: 0.004, steps: 2, corner: 2 }));
  for (let y = 0.2; y < 2.0; y += 0.35) for (const sz of [-1, 1]) fine(piece, "steel", oriented(boltHead(0.004, false), [0, 0, sz], [hx - 0.01, y, sz * (t + 0.006)]));
  return piece;
}

/** Two black queue posts with the belt drawn between them (the stand's queue lanes). Posts along local z. */
function queuePosts(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.06, hz: 0.82, h: 1.0 }, radius: 0.85 };
  for (const z of [-0.75, 0.75]) {
    part(piece, "steel", lathe(0, z, [[0, 0], [0.16, 0], [0.165, 0.006], [0.155, 0.018], [0.05, 0.03], [0.03, 0.05], [0, 0.05]], 20)); // the weighted base
    part(piece, "steel", lathe(0, z, [[0.032, 0.05], [0.032, 0.93], [0, 0.93]], 12));
    part(piece, "steel", lathe(0, z, [[0.032, 0.86], [0.038, 0.87], [0.038, 0.95], [0.034, 0.97], [0.02, 0.98], [0, 0.985]], 14)); // the belt head
    fine(piece, "chrome", lathe(0, z, [[0.033, 0.06], [0.036, 0.062], [0.036, 0.075], [0.033, 0.077]], 12)); // a trim ring
  }
  // the belt, slightly slack, its clip and the receiving slot
  const sag = (t: number) => 0.92 - 0.035 * Math.sin(Math.PI * t);
  const pts: V3[][] = [];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10;
    const z = -0.72 + 1.44 * t;
    pts.push([[0, sag(t) - 0.025, z], [0, sag(t) + 0.025, z]]);
  }
  part(piece, "cin_navy", plate(pts, 0.003, [1, 0, 0]));
  fine(piece, "chrome", softBox(-0.008, 0.008, 0.89, 0.945, 0.7, 0.73, { r: 0.004, e: 0.002, steps: 1, corner: 1 }));
  return piece;
}

// ---- the cinema stand's stage: railings and the ticket kiosk ----------------------------------------------

// Stainless railings on the stage (src/engine/stage.ts; reference/other photos/cinema-food-stand-*): round posts on
// screwed flanges, a round handrail on top and four thin rods through the posts, all following the ground: down the
// steps at the ends of the step run and beside the kiosk's notch (stage_rail), or level along the platform's edge
// behind the kiosk (stage_rail_back, as in the photo). Built along local x.
const RAIL = { top: 0.95, rods: [0.2, 0.38, 0.56, 0.74], post: 0.021, hand: 0.024, rod: 0.006 };
/** The sloped one starts on the concourse 20 cm short of the bottom step and runs up the steps and 55 cm on along the
 *  platform: at the stage's ends that is the shops' wall (plan y 165), beside the kiosk's notch a short return. */
const RAIL_SLOPED = { from: STAGE_FOOT - 0.2, to: STAGE.edge + 0.55 };

/** `length` and `endPosts` are for the level one: the one behind the ticket kiosk spans the notch between the two
 *  sloped ones and joins their top posts, so it has only its middle post. */
function stageRail(sloped: boolean, length = 2.0, endPosts = true): Piece {
  const L = sloped ? RAIL_SLOPED.to - RAIL_SLOPED.from : length;
  const u0 = -L / 2;
  // the ground under the rail at local x (the sloped one: concourse, then a ramp over the steps' noses, then platform)
  const knee = sloped ? u0 + (STAGE.edge + 0.15 - RAIL_SLOPED.from) : u0;
  const ground = (u: number) => (!sloped || u >= knee ? (sloped ? STAGE_H : 0) : u <= u0 ? 0 : (STAGE_H * (u - u0)) / (knee - u0));
  const posts = sloped ? (L / 2 - knee > 0.8 ? [u0, knee, knee + (L / 2 - knee) / 2, L / 2] : [u0, knee, L / 2]) : endPosts ? [u0, 0, L / 2] : [0];
  const piece: Piece = { parts: {}, collider: { hx: L / 2, hz: 0.06, h: (sloped ? STAGE_H : 0) + RAIL.top + 0.05 }, radius: 0.5 };
  /** A line `drop` below the handrail, from end post to end post, with a rounded knee. */
  const line = (drop: number, ext = 0): V3[] => {
    const y = (u: number) => (sloped && u < knee ? (STAGE_H * (u - u0)) / (knee - u0) : sloped ? STAGE_H : 0) + RAIL.top - drop;
    if (!sloped) return [[u0 - ext, y(u0), 0], [L / 2 + ext, y(L / 2), 0]];
    const d = 0.08;
    const back = (u: number): V3 => [u, y(u), 0];
    return [[u0 - ext, y(u0) - (ext * STAGE_H) / (knee - u0), 0], back(u0 + 0.3), back(knee - d), [knee, y(knee) - 0.012, 0], back(knee + d), back(L / 2 - 0.3), [L / 2 + ext, y(L / 2), 0]];
  };
  // the handrail, a little past the end posts, with domed end caps
  const hand = line(0, 0.04);
  part(piece, "chrome", tubePath(hand, RAIL.hand, RAIL.hand, 12, 5));
  for (const [end, dir] of [[hand[0], -1], [hand[hand.length - 1], 1]] as [V3, number][])
    fine(piece, "chrome", oriented(lathe(0, 0, [[RAIL.hand, -0.004], [RAIL.hand, 0], [RAIL.hand * 0.8, 0.012], [RAIL.hand * 0.4, 0.019], [0, 0.021]], 12), [dir, 0, 0], end));
  // the rods, end post to end post
  for (const drop of RAIL.rods) part(piece, "chrome", tubePath(line(drop), RAIL.rod, RAIL.rod, 6, 4));
  for (const u of posts) {
    const g = ground(u);
    const t = (sloped && u < knee ? (STAGE_H * (u - u0)) / (knee - u0) : sloped ? STAGE_H : 0) + RAIL.top;
    part(piece, "chrome", lathe(u, 0, [[RAIL.post, g + 0.01], [RAIL.post, t - 0.005], [0, t - 0.005]], 12));
    // the flange and its three screws, and the collars where the rods pass through
    part(piece, "chrome", lathe(u, 0, [[0, g], [0.05, g], [0.05, g + 0.004], [0.044, g + 0.008], [RAIL.post + 0.006, g + 0.012], [RAIL.post + 0.004, g + 0.03], [0, g + 0.03]], 16));
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.4;
      fine(piece, "steel", oriented(boltHead(0.004, false), [0, 1, 0], [u + Math.cos(a) * 0.036, g + 0.006, Math.sin(a) * 0.036]));
    }
    for (const drop of RAIL.rods) {
      const y = t - drop;
      if (y < g + 0.08) continue;
      fine(piece, "chrome", lathe(u, 0, [[0, y - 0.012], [RAIL.post + 0.004, y - 0.012], [RAIL.post + 0.005, y - 0.006], [RAIL.post + 0.005, y + 0.006], [RAIL.post + 0.004, y + 0.012], [0, y + 0.012]], 12));
    }
    // the saddle under the handrail
    fine(piece, "chrome", lathe(u, 0, [[0, t - 0.03], [RAIL.post + 0.003, t - 0.03], [RAIL.post + 0.003, t - 0.008], [0, t - 0.008]], 12));
  }
  return piece;
}

// The self-service ticket kiosk (cinema-food-stand-from-southwest-to-northeast): a glossy blue cabinet in the notch in
// the stage's steps, against its face, a raised back with four touch screens on its sloped front (off for the night), a card reader in
// front of each on the shelf, a receipt slot below, sky-blue trim. Front faces +x.
const TK = { hx: 0.43, hz: 0.95, shelf: 0.92, top: 1.32, slope: 0.28 };

function ticketKiosk(): Piece {
  const { hx, hz, shelf, top, slope } = TK;
  const piece: Piece = { parts: {}, collider: { hx, hz: hz + 0.02, h: top }, radius: 1.0 };
  // the plinth, recessed, then the body
  part(piece, "tv_plastic", softBox(-hx + 0.02, hx - 0.05, 0, 0.08, -hz + 0.03, hz - 0.03, { r: 0.008, e: 0.006, steps: 1, corner: 2 }));
  part(piece, "kiosk_blue", softBox(-hx, hx, 0.08, shelf, -hz, hz, { r: 0.035, e: 0.025, steps: 3, corner: 3 }));
  // the shelf: a sky-blue top, overhanging, with a rolled front edge
  part(piece, "kiosk_sky", softBox(-hx + 0.01, hx + 0.02, shelf, shelf + 0.03, -hz - 0.01, hz + 0.01, { r: 0.015, e: 0.014, steps: 3, corner: 3 }));
  // the raised back: its front slopes back (the screens lie on it)
  const y0 = shelf + 0.03;
  const fx = -0.02; // the slope's foot
  const prof: [number, number][] = [[fx, y0], [-hx + 0.01, y0], [-hx + 0.01, top], [fx - slope, top]];
  const zz = hz - 0.01;
  part(piece, "kiosk_blue", prismGeo([...prof.map(([x, y]): V3 => [x, y, -zz]), ...prof.map(([x, y]): V3 => [x, y, zz])]));
  // sky-blue beads along its edges, so no arris is sharp
  for (const [a, b] of [[prof[0], prof[3]], [prof[3], prof[2]]])
    for (const z of [-zz, zz]) part(piece, "kiosk_sky", tubePath([[a[0], a[1], z], [b[0], b[1], z]], 0.012, 0.012, 8, 1));
  for (const p of [prof[0], prof[3], prof[2]]) part(piece, "kiosk_sky", tubePath([[p[0], p[1], -zz], [p[0], p[1], zz]], 0.012, 0.012, 8, 1));
  // the four screens on the slope: bezel, glass, a standby LED (off), the bolts of the bezel
  const len = Math.hypot(slope, top - y0);
  const n: V3 = [(top - y0) / len, slope / len, 0];
  const mid: V3 = [fx - slope / 2, (y0 + top) / 2, 0];
  for (const z of [-0.66, -0.22, 0.22, 0.66]) {
    const at: V3 = [mid[0], mid[1], z];
    // the bezel is sunk 12 mm into the slope (a bezel resting exactly on it fights it for depth: the edges flicker), and
    // the glass stands 3 mm proud of the bezel, clear of its rounded edge
    part(piece, "tv_plastic", oriented(softBox(-0.185, 0.185, -0.012, 0.028, -0.15, 0.15, { r: 0.012, e: 0.008, steps: 2, corner: 2 }), n, at));
    part(piece, "display", oriented(softBox(-0.16, 0.16, 0.02, 0.031, -0.117, 0.117, { r: 0.004, e: 0.0015, steps: 1, corner: 2 }), n, at));
    fine(piece, "led_red", oriented(lathe(0, -0.135, [[0, 0.027], [0.003, 0.027], [0.003, 0.029], [0, 0.0305]], 8), n, at));
    for (const [bx, bz] of [[-0.17, -0.137], [0.17, -0.137], [-0.17, 0.137], [0.17, 0.137]])
      fine(piece, "steel", oriented(boltHead(0.003, false), n, [at[0] + n[0] * 0.028 - n[1] * bz, at[1] + n[1] * 0.028 + n[0] * bz, z - bx])); // slope frame: across is -z, up the slope (-n.y, n.x)
    // the card reader on the shelf, in front of the screen: a steel ring, the dark slot inside
    const cx = 0.22;
    part(piece, "brushed", lathe(cx, z, [[0, shelf + 0.03], [0.04, shelf + 0.03], [0.042, shelf + 0.036], [0.034, shelf + 0.04], [0.026, shelf + 0.04], [0, shelf + 0.034]], 16));
    fine(piece, "display", lathe(cx, z, [[0, shelf + 0.035], [0.024, shelf + 0.035], [0.024, shelf + 0.0365], [0, shelf + 0.0365]], 16));
    // the receipt slot in the front, under the shelf, with a chrome lip
    fine(piece, "tv_plastic", softBox(hx - 0.004, hx + 0.006, 0.8, 0.83, z - 0.07, z + 0.07, { r: 0.004, e: 0.003, steps: 1, corner: 2 }));
    fine(piece, "chrome", softBox(hx + 0.004, hx + 0.01, 0.796, 0.802, z - 0.075, z + 0.075, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  }
  // the front: two service doors (their joints, hinges hidden, a key lock each) and a sky-blue kick band
  for (const z of [-0.8, 0, 0.8]) fine(piece, "tv_plastic", softBox(hx - 0.002, hx + 0.002, 0.14, 0.74, z - 0.002, z + 0.002, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  for (const [y, z0, z1] of [[0.14, -0.8, 0.8], [0.74, -0.8, 0.8]]) fine(piece, "tv_plastic", softBox(hx - 0.002, hx + 0.002, y - 0.002, y + 0.002, z0, z1, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  for (const z of [-0.07, 0.07]) {
    fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.013, 0], [0.013, 0.004], [0.01, 0.007], [0, 0.007]], 12), [1, 0, 0], [hx, 0.62, z]));
    fine(piece, "display", oriented(softBox(-0.0015, 0.0015, 0.006, 0.008, -0.005, 0.005, { r: 0.0005, e: 0.0005, steps: 1, corner: 1 }), [1, 0, 0], [hx, 0.62, z]));
  }
  part(piece, "kiosk_sky", softBox(-hx + 0.015, hx + 0.008, 0.08, 0.13, -hz - 0.005, hz + 0.005, { r: 0.012, e: 0.01, steps: 2, corner: 3 }));
  // a white decal plate on the front of the raised back's side (the cinema's ticket sign, printed: no text here)
  for (const z of [-hz - 0.002, hz + 0.002]) fine(piece, "sign", softBox(-hx + 0.08, -0.06, shelf + 0.08, shelf + 0.22, z - 0.002, z + 0.002, { r: 0.008, e: 0.001, steps: 1, corner: 2 }));
  return piece;
}

// ---- the cinemas' doors ------------------------------------------------------------------------------------

// The doors around the cinema concourse, in the stand's colours (theatreDoor): a navy portal up to the ceiling, a
// band of the stand's mosaic over the doors, an orange door with raised panels beaded in navy, brushed kick plates,
// chrome pulls and hinges, and a big sign painted in white on each leaf. They never open (only the secret doors do,
// CLAUDE.md). Front faces +x, back against the wall.
//   cinema_doors_1, _2: the screen rooms, at the end of the short hallway each side of the stand (STAGE.halls in
//     src/engine/stage.ts): a 6 m portal filling the hallway's end, a double door, the room's number.
//   bathroom_door_women, _men: on the concourse's west and east end walls: a 3 m portal, one leaf, the figure.
const CD = { hx: 0.12, top: 3.75, doorH: 2.78, face: 0.08, leaf: 0.02 };

/** Strokes of a numeral, in a 1 m tall box centred on 0: x to the viewer's right, y up. */
const NUMERALS: Record<number, [number, number][][]> = {
  1: [
    [[0, -0.5], [0, 0.5]],
    [[0, 0.5], [-0.2, 0.32]],
    [[-0.22, -0.5], [0.22, -0.5]],
  ],
  2: [
    [
      ...Array.from({ length: 20 }, (_, k): [number, number] => {
        const a = ((155 - k * 10) * Math.PI) / 180;
        return [0.27 * Math.cos(a), 0.22 + 0.27 * Math.sin(a)];
      }),
      [-0.29, -0.5],
      [0.3, -0.5],
    ],
  ],
};

/** A flat disc facing +x (a pictogram's head, a stroke's round joint) in the plane x = px: a fan of triangles with
 *  the face's own normal (a turned disc's rim normals shade it dark). */
function flatDisc(px: number, y: number, z: number, r: number, n = 24): Geo {
  const g = new Geo();
  const c: V3 = [px, y, z];
  const p = (k: number): V3 => [px, y + r * Math.sin((k / n) * Math.PI * 2), z + r * Math.cos((k / n) * Math.PI * 2)];
  for (let k = 0; k < n; k++) facedQuad(g, c, p(k), p(k + 1), p(k + 1), [1, 0, 0]);
  return g;
}

/**
 * The toilet sign's figure, 1 tall from its feet (0) to the top of its head, centred on 0 (x to the viewer's right),
 * painted in the plane x = px, scaled by H, feet at height y0, centred on z = zc: the usual pictograms, a man (torso,
 * arms apart from it, two legs) or a woman (a flared dress).
 */
function figureSign(woman: boolean, px: number, zc: number, y0: number, H: number): Geo {
  const g = new Geo();
  const P = ([u, v]: [number, number]): [number, number] => [u * H, v * H];
  const line = (pts: [number, number][], w: number) => addTo(g, strokes([pts.map(P)], px, zc, y0, w * H));
  addTo(g, flatDisc(px, y0 + 0.89 * H, zc, 0.1 * H)); // the head
  if (woman) {
    // the dress: a flared shape from the shoulders, with rounded shoulders
    const dress: [number, number][] = [[-0.1, 0.72], [0.1, 0.72], [0.24, 0.3], [-0.24, 0.3]];
    const at = ([u, v]: [number, number]): V3 => [px, y0 + v * H, zc - u * H];
    facedQuad(g, at(dress[0]), at(dress[1]), at(dress[2]), at(dress[3]), [1, 0, 0]);
    line([[-0.06, 0.72], [0.06, 0.72]], 0.08);
    for (const s of [-1, 1]) {
      line([[s * 0.14, 0.7], [s * 0.21, 0.46]], 0.07); // the arms
      line([[s * 0.075, 0.3], [s * 0.075, 0.02]], 0.085); // the legs
    }
  } else {
    line([[0, 0.69], [0, 0.44]], 0.26); // the torso, round-shouldered
    for (const s of [-1, 1]) {
      line([[s * 0.19, 0.69], [s * 0.2, 0.4]], 0.075); // the arms, apart from it
      line([[s * 0.06, 0.4], [s * 0.065, 0.03]], 0.1); // the legs
    }
  }
  return g;
}

/** A door in the stand's style: `hz` the portal's half width, one or two leaves, `sign` painted on each leaf
 *  (given the plane, the leaf's centre z and the height of its middle). */
function theatreDoor(hz: number, leaves: 1 | 2, seed: number, sign: (px: number, zc: number, yc: number) => Geo): Piece {
  const { hx, top, doorH, face, leaf } = CD;
  const open = leaves === 2 ? 1.27 : 0.6; // half the opening
  const piece: Piece = { parts: {}, collider: { hx, hz, h: top }, radius: 0.1, wall: true, refine: 0.5, coarse: {} };
  // the portal: two jambs and a header, navy, with an orange bead round the opening
  for (const sz of [-1, 1]) part(piece, "cin_navy", softBox(-hx, face, 0, doorH, sz > 0 ? open : -hz, sz > 0 ? hz : -open, { r: 0.015, e: 0.012, steps: 2, corner: 2 }));
  part(piece, "cin_navy", softBox(-hx, face, doorH, top, -hz, hz, { r: 0.015, e: 0.012, steps: 2, corner: 2 }));
  const bead = [[face, 0.01, open + 0.02], [face, doorH + 0.02, open + 0.02], [face, doorH + 0.02, -open - 0.02], [face, 0.01, -open - 0.02]].map(([x, y, z]): V3 => [x, y, z]);
  part(piece, "cin_orange", tubePath(bead, 0.012, 0.012, 8, 1));
  // the mosaic band over the doors, between two orange beads
  const rnd = rng(seed);
  const tiles = ["mos_orange", "mos_orange", "mos_red", "mos_white", "mos_black", "mos_orange", "mos_red"];
  const [my0, my1, mz] = [3.0, 3.6, Math.floor((hz - 0.3) / 0.2) * 0.2];
  for (let y = my0; y < my1 - 0.01; y += 0.2)
    for (let z = -mz; z < mz - 0.01; z += 0.2) {
      const m = tiles[Math.floor(rnd() * tiles.length)];
      fine(piece, m, tile(face, 0.008, 0.003, y + 0.003, y + 0.197, z + 0.003, z + 0.197));
      addTo((piece.coarse![m] ??= new Geo()), tile(face, 0.008, 0, y, y + 0.2, z, z + 0.2));
    }
  for (const y of [my0 - 0.03, my1 + 0.03]) part(piece, "cin_orange", softBox(face, face + 0.02, y - 0.015, y + 0.015, -mz - 0.03, mz + 0.03, { r: 0.007, e: 0.006, steps: 2, corner: 2 }));
  // the leaves: a double door meets in the middle; a single one hangs on its +z edge and is pulled at its -z edge
  const sides = leaves === 2 ? [-1, 1] : [0];
  for (const sz of sides) {
    const [z0, z1] = sz > 0 ? [0.003, open - 0.005] : sz < 0 ? [-open + 0.005, -0.003] : [-open + 0.005, open - 0.005];
    const zc = (z0 + z1) / 2;
    part(piece, "cin_orange", softBox(-0.04, leaf, 0.015, doorH - 0.015, z0, z1, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
    // a raised panel, beaded in navy
    const panel = rectPath([leaf, 1.5, zc], [0, 0, 1], [0, 1, 0], (z1 - z0) / 2 - 0.1, 1.1, 0.04, 3);
    fine(piece, "cin_navy", tubePath([...panel, panel[0]], 0.009, 0.009, 6, 1));
    // the kick plate and its screws
    part(piece, "brushed", softBox(leaf, leaf + 0.004, 0.03, 0.3, z0 + 0.03, z1 - 0.03, { r: 0.003, e: 0.002, steps: 1, corner: 2 }));
    for (const y of [0.05, 0.28]) for (const z of [z0 + 0.06, z1 - 0.06]) fine(piece, "steel", oriented(boltHead(0.004, false), [1, 0, 0], [leaf + 0.004, y, z]));
    // the pull on two stand-offs, by the edge that opens
    const pz = sz !== 0 ? sz * 0.13 : z0 + 0.12;
    part(piece, "chrome", tubePath([[leaf, 0.95, pz], [leaf + 0.055, 0.97, pz], [leaf + 0.06, 1.2, pz], [leaf + 0.055, 1.43, pz], [leaf, 1.45, pz]], 0.014, 0.014, 10, 4));
    for (const y of [0.95, 1.45]) fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.025, 0], [0.025, 0.004], [0.018, 0.008], [0, 0.008]], 12), [1, 0, 0], [leaf, y, pz]));
    // three hinges on the edge it hangs from
    const hz0 = sz < 0 ? -(open - 0.012) : open - 0.012;
    for (const y of [0.3, 1.4, 2.45]) fine(piece, "brushed", lathe(leaf - 0.005, hz0, [[0, -0.06 + y], [0.012, -0.06 + y], [0.012, 0.06 + y], [0.006, 0.066 + y], [0, 0.066 + y]], 10));
    // the sign, painted 3 mm off the leaf
    part(piece, "cin_paint", sign(leaf + 0.003, zc, 1.55));
  }
  // the astragal over a double door's meeting edge
  if (leaves === 2) part(piece, "cin_navy", softBox(leaf - 0.01, leaf + 0.012, 0.02, doorH - 0.02, -0.022, 0.022, { r: 0.006, e: 0.005, steps: 2, corner: 2 }));
  return piece;
}

/** A screen room's double door, the room's number painted big on each leaf. */
const cinemaDoors = (n: number) => theatreDoor(2.99, 2, 60 + n, (px, zc, yc) => strokes(NUMERALS[n].map((l) => l.map(([u, v]): [number, number] => [u * 1.1, v * 1.1])), px, zc, yc, 0.14));
/** A toilet's door, the figure painted big on it (1.3 m tall, standing on the panel's foot). */
const bathroomDoor = (woman: boolean) => theatreDoor(1.49, 1, woman ? 71 : 73, (px, zc, yc) => figureSign(woman, px, zc, yc - 0.65, 1.3));

// ---- the stage's sticker ----------------------------------------------------------------------------------

// "PROHIBIDO SENTARSE EN LAS GRADAS" on the stage's top riser (cinema-food-stand-from-southwest-to-northeast): a blue
// vinyl strip with the words in bold white italic and a small round logo at its end. Pieces carry no text textures,
// so the letters are strokes, like the doors' numbers: a small stroke font, only the letters the sticker needs.

/** Points on an ellipse arc (degrees, counter-clockwise from +x), for the font's curves. */
const arcPts = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 10): [number, number][] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as [number, number];
  });
/** Letters as strokes in a box 1 tall, x from 0 to the letter's width. */
const FONT: Record<string, { w: number; s: [number, number][][] }> = {
  A: { w: 0.62, s: [[[0, 0], [0.31, 1], [0.62, 0]], [[0.12, 0.38], [0.5, 0.38]]] },
  B: { w: 0.6, s: [[[0, 0], [0, 1], [0.3, 1], ...arcPts(0.3, 0.76, 0.26, 0.24, 90, -90, 8), [0, 0.52]], [[0, 0.52], [0.34, 0.52], ...arcPts(0.34, 0.26, 0.26, 0.26, 90, -90, 8), [0, 0]]] },
  D: { w: 0.6, s: [[[0, 0], [0, 1], [0.25, 1], ...arcPts(0.25, 0.5, 0.35, 0.5, 90, -90, 12), [0, 0]]] },
  E: { w: 0.55, s: [[[0.55, 1], [0, 1], [0, 0], [0.55, 0]], [[0, 0.5], [0.44, 0.5]]] },
  G: { w: 0.64, s: [[...arcPts(0.32, 0.5, 0.32, 0.5, 40, 360, 16), [0.36, 0.5]]] },
  H: { w: 0.6, s: [[[0, 0], [0, 1]], [[0.6, 0], [0.6, 1]], [[0, 0.5], [0.6, 0.5]]] },
  I: { w: 0.05, s: [[[0.025, 0], [0.025, 1]]] },
  L: { w: 0.52, s: [[[0, 1], [0, 0], [0.52, 0]]] },
  N: { w: 0.6, s: [[[0, 0], [0, 1], [0.6, 0], [0.6, 1]]] },
  O: { w: 0.64, s: [arcPts(0.32, 0.5, 0.32, 0.5, 0, 360, 20)] },
  P: { w: 0.58, s: [[[0, 0], [0, 1], [0.32, 1], ...arcPts(0.32, 0.75, 0.26, 0.25, 90, -90, 8), [0, 0.5]]] },
  R: { w: 0.6, s: [[[0, 0], [0, 1], [0.32, 1], ...arcPts(0.32, 0.75, 0.26, 0.25, 90, -90, 8), [0, 0.5]], [[0.3, 0.5], [0.6, 0]]] },
  S: { w: 0.58, s: [[...arcPts(0.29, 0.75, 0.27, 0.25, 30, 270, 10), ...arcPts(0.29, 0.25, 0.29, 0.25, 90, -150, 10)]] },
  T: { w: 0.6, s: [[[0, 1], [0.6, 1]], [[0.3, 1], [0.3, 0]]] },
};

/** Flat strokes in the plane x = px, facing +x: `pts` in (right, up) meters around (zc, yc) (the viewer's right is -z). */
function strokes(lines: [number, number][][], px: number, zc: number, yc: number, w: number): Geo {
  const g = new Geo();
  const at = ([u, v]: [number, number]): V3 => [px, yc + v, zc - u];
  for (const line of lines) {
    for (let k = 0; k + 1 < line.length; k++) {
      const a = at(line[k]);
      const b = at(line[k + 1]);
      const len = Math.hypot(b[1] - a[1], b[2] - a[2]);
      if (len < 1e-6) continue;
      const [oy, oz] = [((b[2] - a[2]) / len) * (w / 2), (-(b[1] - a[1]) / len) * (w / 2)];
      facedQuad(g, [px, a[1] + oy, a[2] + oz], [px, b[1] + oy, b[2] + oz], [px, b[1] - oy, b[2] - oz], [px, a[1] - oy, a[2] - oz], [1, 0, 0]);
    }
    for (const p of line) addTo(g, flatDisc(px - 0.0002, at(p)[1], at(p)[2], w / 2, 12)); // round joints, a hair behind
  }
  return g;
}

function stageSticker(): Piece {
  const text = "PROHIBIDO SENTARSE EN LAS GRADAS";
  const H = 0.04; // cap height
  const slant = 0.18; // italic
  const gap = 0.2; // between letters, in cap heights
  const lines: [number, number][][] = [];
  let x = 0;
  for (const ch of text) {
    if (ch === " ") {
      x += 0.42;
      continue;
    }
    const f = FONT[ch];
    for (const line of f.s) lines.push(line.map(([u, v]): [number, number] => [x + u + slant * v, v]));
    x += f.w + gap;
  }
  const width = (x - gap) * H;
  const [y0, y1] = [0.33, 0.42]; // on the top riser (0.30 to 0.45 above the concourse)
  const half = width / 2 + 0.1; // room for the logo at the right end
  const piece: Piece = { parts: {}, collider: { hx: 0.01, hz: half, h: y1 }, radius: 0.1, decal: true };
  // the vinyl: a 2 mm thick strip held off the riser by half a millimetre, a paler band along its top (its gradient)
  part(piece, "sticker_blue", softBox(0.0005, 0.0025, y0, y1, -half, half, { r: 0.004, e: 0.0008, steps: 1, corner: 2 }));
  part(piece, "sticker_sky", softBox(0.0024, 0.0028, y1 - 0.018, y1 - 0.004, -half + 0.004, half - 0.004, { r: 0.002, e: 0.0003, steps: 1, corner: 1 }));
  // the words, centred a little left to leave the logo its end, scaled to H; and a thin white rule under them
  const left = -width / 2 - 0.05;
  const scaled = lines.map((l) => l.map(([u, v]): [number, number] => [left + u * H, (v - 0.5) * H]));
  part(piece, "cin_paint", strokes(scaled, 0.0031, 0, (y0 + y1) / 2 - 0.004, H * 0.16));
  part(piece, "cin_paint", strokes([[[left, -0.032], [left + width, -0.032]]], 0.0031, 0, (y0 + y1) / 2, 0.0025));
  // the logo: a white ring with a dot, at the right end
  const lu = half - 0.05;
  part(piece, "cin_paint", strokes([arcPts(lu, 0, 0.022, 0.022, 0, 360, 20)], 0.0031, 0, (y0 + y1) / 2, 0.005));
  addTo(piece.parts.cin_paint, flatDisc(0.0031, (y0 + y1) / 2, -lu, 0.008, 16));
  return piece;
}

// ---- the cinema's movie posters ---------------------------------------------------------------------------------

// Framed one-sheets on the concourse's south-facing walls, either side of the screen room halls: three to a wall, in
// lockable poster cases (a navy moulded frame, a brushed slip inside it, glass, tamper screws and a lock in the bottom
// rail). The posters are pictures (./posters.mts), drawn on the piece by the `images` parts.
// pw: the poster's width (1.1 m: a one-sheet blown up by a third, as the big lobby cases are); cy: the frames' centre,
// 2 m up (the stage's floor; the ceiling is 3.75 m above it); f: the moulding's scale over its 7.5 cm drawn size.
const PF = { hx: 0.03, pw: 1.1, f: 1.2, cy: 2.0, gap: 1.9 };

function posterFrames(names: string[]): Piece {
  const { hx, pw, f, cy, gap } = PF;
  const border = 0.075 * f;
  const ph = (pw * 1020) / 690; // one-sheet proportions, as the pictures are drawn
  const wall = -hx; // the frames' backs lie on the wall
  const ow = pw / 2 + border - 0.005; // the frame's outer half width (it laps 5 mm over the poster)
  const oh = ph / 2 + border - 0.005;
  const piece: Piece = { parts: {}, collider: { hx, hz: gap * (names.length - 1) / 2 + ow, h: cy + oh }, radius: 0.1, wall: true, coarse: {} };
  // the moulding, (out, up) across the frame from its inner lip to its outer edge: a rounded crown and a cove to the wall
  const half = border / 2;
  const mould = ([[0, 0.012], [0, 0.026], [0.005, 0.034], [0.015, 0.044], [0.026, 0.047], [0.036, 0.044], [0.044, 0.038], [0.058, 0.036], [0.068, 0.033], [0.073, 0.028], [0.075, 0.02], [0.075, 0]] as [number, number][]).map(([o, u]): [number, number] => [o * f - half, u * f]);
  const crown = 0.042 * f; // the moulding's face where the screws and the lock sit
  names.forEach((name, k) => {
    const zc = (k - (names.length - 1) / 2) * gap;
    const mid = (a: number) => a - half; // the moulding's path runs along the middle of its width
    part(piece, "cin_navy", sweep(rectPath([wall, cy, zc], [0, 1, 0], [0, 0, 1], mid(oh), mid(ow), 0.004, 1), [1, 0, 0], mould));
    // the brushed slip round the opening, and the glass in front of the poster
    const iw = ow - border; // the opening
    const ih = oh - border;
    fine(piece, "brushed", tubePath([...rectPath([wall + 0.014, cy, zc], [0, 1, 0], [0, 0, 1], ih - 0.002, iw - 0.002, 0.003, 1), ...rectPath([wall + 0.014, cy, zc], [0, 1, 0], [0, 0, 1], ih - 0.002, iw - 0.002, 0.003, 1).slice(0, 1)], 0.0035, 0.0035, 6, 1));
    part(piece, "shop_glass", softBox(wall + 0.0105, wall + 0.0125, cy - ih - 0.004, cy + ih + 0.004, zc - iw - 0.004, zc + iw + 0.004, { r: 0.001, e: 0.0008, steps: 1, corner: 1 }));
    // the poster, its picture's top left at the viewer's top left (the viewer faces -x, so their right is -z)
    const g = new Geo();
    const x = wall + 0.009;
    const [y0, y1, zl, zr] = [cy - ph / 2, cy + ph / 2, zc + pw / 2, zc - pw / 2];
    const n: V3 = [1, 0, 0];
    g.quadN([x, y1, zl], [x, y1, zr], [x, y0, zr], [x, y0, zl], n, n, n, n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    piece.parts[`poster_${name}`] = g;
    (piece.images ??= {})[`poster_${name}`] = POSTERS[name];
    // tamper screws in the frame's corners, and the case's lock in the middle of the bottom rail
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) fine(piece, "brushed", oriented(boltHead(0.005, false), n, [wall + crown, cy + sy * (oh - half), zc + sz * (ow - half)]));
    fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.012, 0], [0.012, 0.004], [0.009, 0.008], [0, 0.008]], 14), n, [wall + crown, cy - oh + half, zc]));
    fine(piece, "tv_plastic", oriented(softBox(-0.0012, 0.0012, 0, 0.0015, -0.005, 0.005, { r: 0.0005, e: 0.0004, steps: 1, corner: 1 }), n, [wall + crown + 0.008, cy - oh + half, zc]));
  });
  return piece;
}

// ---- the bathrooms ------------------------------------------------------------------------------------------------

// The men's and women's rooms of each bathroom area (docs/floorplans/baths.json): commercial fittings, as a mall has
// them. A row of four stalls (powder-coated partitions and doors on stainless pilaster shoes under an aluminium
// headrail, a floor-mounted toilet with a chrome flush valve in each, a jumbo paper dispenser), three wall-hung urinals
// with screens between them, a vanity of three vessel basins on a black granite counter under one long mirror, a hand
// dryer, a fold-up baby changer, a swing-top bin, the yellow wet-floor sign, the entry sign and the door plaques.
// Nothing opens (CLAUDE.md: only the secret doors do): two stall doors per row stand ajar, the rest are shut, one of
// them "occupied". Wall pieces stand back to the wall (local -x), front +x, as the other wall pieces do.

/** oriented() (./soft.mts) mirrors what it turns (its basis is left-handed), so its triangles end up wound against
 *  their normals and the part shows inside out where it is drawn one-sided, as the game draws the kit. The bathrooms'
 *  parts go through this, which winds them back. */
function orient(g: Geo, n: V3, at: V3): Geo {
  const out = oriented(g, n, at);
  for (let i = 0; i < out.idx.length; i += 3) [out.idx[i + 1], out.idx[i + 2]] = [out.idx[i + 2], out.idx[i + 1]];
  return out;
}
/** Rings of ovals: each (rx, rz, y, cx), an ellipse round (cx, y, 0) of `n` points. `egg` narrows its +x end (a
 *  toilet bowl's front). */
type Oval = [rx: number, rz: number, y: number, cx: number];
const ovalRings = (prof: Oval[], n: number, egg = 0): V3[][] =>
  prof.map(([rx, rz, y, cx]) => Array.from({ length: n }, (_, k): V3 => {
    const a = (k / n) * Math.PI * 2;
    return [cx + rx * Math.cos(a), y, rz * Math.sin(a) * (1 - egg * Math.cos(a))];
  }));
/** A copy of g turned by `a` about the z axis through (px, py) (positions and normals): a panel leaned over. */
function leanZ(g: Geo, a: number, px = 0, py = 0): Geo {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const out = new Geo();
  for (let i = 0; i < g.pos.length; i += 3) {
    const x = g.pos[i] - px;
    const y = g.pos[i + 1] - py;
    out.pos.push(px + x * c - y * s, py + x * s + y * c, g.pos[i + 2]);
    out.nrm.push(g.nrm[i] * c - g.nrm[i + 1] * s, g.nrm[i] * s + g.nrm[i + 1] * c, g.nrm[i + 2]);
  }
  out.idx.push(...g.idx);
  return out;
}
/** A picture quad anywhere: corners as the viewer sees them (top left, top right, bottom right, bottom left), facing n. */
function pictureQuad(piece: Piece, name: string, doc: string, [tl, tr, br, bl]: V3[], n: V3) {
  (piece.parts[name] ??= new Geo()).quadN(tl, tr, br, bl, n, n, n, n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  (piece.images ??= {})[name] = doc;
}
/** A flat panel in the x-y plane (thickness t along z, centred on z), corners rounded by r in its own plane. */
const panelXY = (x0: number, x1: number, y0: number, y1: number, z: number, t: number, r: number) =>
  orient(softBox(x0, x1, -t / 2, t / 2, y0, y1, { r, e: Math.min(0.006, t / 2), steps: 2, corner: 3 }), [0, 0, 1], [0, 0, z]);
/** A flat panel in the z-y plane (thickness along x, from x0), corners rounded by r in its own plane: a plate on a wall. */
const panelZY = (x0: number, t: number, y0: number, y1: number, z0: number, z1: number, r: number, e = 0.004) =>
  orient(softBox(-z1, -z0, 0, t, y0, y1, { r, e, steps: 2, corner: 3 }), [1, 0, 0], [x0, 0, 0]);

/** A wall escutcheon (a chrome rosette where a pipe leaves the wall), facing n at p. */
const rosette = (n: V3, p: V3, r = 0.03) => orient(lathe(0, 0, [[0, 0], [r, 0], [r, 0.004], [r * 0.6, 0.012], [r * 0.4, 0.014], [0, 0.014]], 14), n, p);

/** A floor-mounted commercial toilet, its back (the bowl's rear deck) at x = tx, centred on z = tz, facing +x; the
 *  wall it plumbs into 0.1 m behind it. Elongated bowl on a pedestal, an open-front black seat, a chrome flush valve. */
function toilet(piece: Piece, tx: number, tz: number) {
  const at = (g: Geo) => placed(g, 0, tx, 0, tz);
  const egg = 0.12;
  const outer: Oval[] = [[0.16, 0.118, 0, 0.3], [0.163, 0.121, 0.01, 0.3], [0.151, 0.108, 0.04, 0.3], [0.142, 0.1, 0.12, 0.305], [0.16, 0.12, 0.2, 0.32], [0.215, 0.158, 0.27, 0.345], [0.258, 0.18, 0.33, 0.36], [0.272, 0.188, 0.37, 0.365], [0.272, 0.188, 0.386, 0.365], [0.262, 0.18, 0.398, 0.365]];
  part(piece, "china", at(loft(ovalRings(outer, 28, egg), true, [0.33, 0.2, 0])));
  // over the rim and down inside the bowl to the trap
  const inner: Oval[] = [[0.262, 0.18, 0.398, 0.365], [0.238, 0.158, 0.398, 0.37], [0.226, 0.148, 0.39, 0.372], [0.2, 0.13, 0.35, 0.378], [0.15, 0.1, 0.29, 0.39], [0.09, 0.07, 0.24, 0.385], [0.06, 0.05, 0.2, 0.37]];
  part(piece, "china", at(loft(ovalRings(inner, 28, egg), true, [0.37, -50, 0])));
  part(piece, "display", at(cap(ovalRings([[0.098, 0.074, 0.246, 0.386]], 20, egg)[0], [0, 1, 0]))); // the water, dark
  part(piece, "china", at(softBox(0.02, 0.2, 0.25, 0.392, -0.105, 0.105, { r: 0.05, e: 0.03, steps: 3, corner: 3 }))); // the rear deck the valve feeds
  for (const s of [-1, 1]) fine(piece, "china", at(lathe(0.29, s * 0.128, [[0, 0], [0.02, 0], [0.02, 0.01], [0.013, 0.024], [0, 0.028]], 12))); // the floor bolts' caps
  // the seat: open at the front, black, on two chrome hinge posts
  const seat = Array.from({ length: 23 }, (_, k): V3 => {
    const a = ((35 + (k * 290) / 22) * Math.PI) / 180;
    return [0.368 + 0.25 * Math.cos(a), 0.418, 0.168 * Math.sin(a) * (1 - egg * Math.cos(a))];
  });
  part(piece, "tv_plastic", at(warped(tubePath(seat, 0.032, 0.032, 10, 2), ([x, y, z]) => [x, 0.418 + (y - 0.418) * 0.42, z])));
  part(piece, "tv_plastic", at(tubePath([[0.112, 0.425, -0.1], [0.112, 0.425, 0.1]], 0.013, 0.013, 8, 1))); // the hinge bar
  for (const s of [-1, 1]) fine(piece, "chrome", at(lathe(0.1, s * 0.085, [[0, 0.39], [0.012, 0.39], [0.012, 0.425], [0.008, 0.432], [0, 0.432]], 10)));
  for (const a of [70, 290]) fine(piece, "tv_plastic", at(lathe(0.368 + 0.25 * Math.cos((a * Math.PI) / 180), 0.168 * Math.sin((a * Math.PI) / 180), [[0, 0.396], [0.012, 0.396], [0.012, 0.405], [0, 0.405]], 8))); // bumpers
  // the flush valve: supply from the wall through a control stop, the valve body, its lever, the tube down to the spud
  const wx = -0.1;
  part(piece, "chrome", at(tubePath([[wx, 0.81, 0.13], [-0.03, 0.81, 0.13], [0.01, 0.81, 0.09], [0.03, 0.8, 0.035]], 0.012, 0.012, 10, 3)));
  part(piece, "chrome", at(orient(lathe(0, 0, [[0, 0], [0.02, 0], [0.022, 0.01], [0.022, 0.05], [0.02, 0.06], [0, 0.06]], 12), [1, 0, 0], [-0.08, 0.81, 0.13]))); // the control stop
  fine(piece, "chrome", at(orient(lathe(0, 0, [[0, 0], [0.009, 0], [0.009, 0.02], [0, 0.022]], 8), [0, 1, 0], [-0.05, 0.83, 0.13]))); // its cap
  fine(piece, "chrome", at(rosette([1, 0, 0], [wx, 0.81, 0.13])));
  part(piece, "chrome", at(lathe(0.03, 0, [[0, 0.7], [0.03, 0.7], [0.036, 0.72], [0.036, 0.85], [0.033, 0.875], [0.02, 0.89], [0, 0.893]], 16)));
  part(piece, "chrome", at(tubePath([[0.03, 0.76, 0.034], [0.04, 0.755, 0.08], [0.06, 0.75, 0.12]], 0.007, 0.006, 8, 2))); // the lever
  fine(piece, "tv_plastic", at(orient(lathe(0, 0, [[0, 0], [0.011, 0], [0.012, 0.03], [0.009, 0.04], [0, 0.041]], 8), [0.5, -0.1, 1], [0.06, 0.75, 0.12])));
  part(piece, "chrome", at(tubePath([[0.03, 0.71, 0], [0.03, 0.55, 0], [0.042, 0.46, 0], [0.068, 0.41, 0]], 0.016, 0.016, 10, 3)));
  fine(piece, "chrome", at(lathe(0.07, 0, [[0, 0.39], [0.026, 0.39], [0.026, 0.405], [0.02, 0.412], [0, 0.412]], 12))); // the spud nut
  fine(piece, "chrome", at(lathe(0.03, 0, [[0.019, 0.6], [0.022, 0.6], [0.022, 0.625], [0.019, 0.625]], 12))); // the vacuum breaker's collar
}

/** The stalls (ST): four 1 m stalls, 1.55 m deep. Partitions 25 mm thick, 0.3 m off the floor, 1.85 m at the top;
 *  pilasters on stainless shoes, a headrail over them; doors 0.6 m, hinged on their -z edge, opening inward. */
const ST = { hx: 0.775, hz: 2.0, n: 4, w: 1.0, t: 0.025, y0: 0.3, y1: 1.85, door: 0.6 };

/** One stall door, hinged at (fx, zh), opened `theta` (radians) inward, with its hinges, latch, indicator, pull and hook. */
function stallDoor(piece: Piece, fx: number, zh: number, theta: number, occupied: boolean) {
  const { t, y0, y1, door } = ST;
  const L = door - 0.012;
  const leaf = (m: string, g: Geo, small = false) => (small ? fine : part)(piece, m, placed(g, -theta, fx, 0, zh));
  leaf("partition", softBox(-t / 2, t / 2, y0, y1, 0.006, L, { r: 0.006, e: 0.006, steps: 2, corner: 2 }));
  // the middle hinge sits a little high: on the door's wear grid (rows every 0.39 m from y0) a hinge over a row
  // would bury that vertex and bake a black smudge across the leaf
  const hinges = [y0 + 0.12, 1.22, y1 - 0.12];
  for (const y of hinges) leaf("brushed", softBox(-t / 2 - 0.003, t / 2 + 0.003, y - 0.06, y + 0.06, 0.004, 0.07, { r: 0.003, e: 0.002, steps: 1, corner: 1 }), true);
  const lz = L - 0.05;
  leaf("brushed", softBox(-t / 2 - 0.02, -t / 2, 0.98, 1.1, lz - 0.035, lz + 0.03, { r: 0.006, e: 0.004, steps: 1, corner: 2 }), true); // the slide latch, inside
  leaf("brushed", softBox(t / 2, t / 2 + 0.004, 0.99, 1.09, lz - 0.032, lz + 0.032, { r: 0.006, e: 0.002, steps: 1, corner: 2 }), true); // the escutcheon outside...
  leaf(occupied ? "kick" : "rest_green", softBox(t / 2 + 0.003, t / 2 + 0.006, 1.025, 1.055, lz - 0.02, lz + 0.02, { r: 0.004, e: 0.001, steps: 1, corner: 1 }), true); // ...and its indicator
  leaf("chrome", orient(lathe(0, 0, [[0, 0], [0.02, 0], [0.02, 0.006], [0.011, 0.012], [0.015, 0.03], [0, 0.034]], 10), [1, 0, 0], [t / 2, 1.0, lz - 0.1]), true); // the pull
  leaf("chrome", tubePath([[-t / 2, 1.6, L / 2], [-t / 2 - 0.045, 1.6, L / 2], [-t / 2 - 0.06, 1.65, L / 2]], 0.007, 0.006, 8, 3), true); // the coat hook
  leaf("chrome", orient(lathe(0, 0, [[0, 0], [0.018, 0], [0.018, 0.005], [0, 0.007]], 10), [-1, 0, 0], [-t / 2, 1.6, L / 2]), true);
  // the hinges' knuckles and the leaves on the pilaster stay put
  for (const y of hinges) {
    fine(piece, "brushed", lathe(fx, zh, [[0, y - 0.06], [0.009, y - 0.06], [0.009, y + 0.06], [0, y + 0.06]], 10));
    fine(piece, "brushed", softBox(fx - t / 2 - 0.003, fx + t / 2 + 0.003, y - 0.06, y + 0.06, zh - 0.065, zh, { r: 0.003, e: 0.002, steps: 1, corner: 1 }));
  }
}

/** A jumbo roll dispenser on a partition's face, its back at z = zb, facing `s` (+1 or -1 along z), centred at (x, y). */
function paperDispenser(piece: Piece, x: number, y: number, zb: number, s: 1 | -1) {
  part(piece, "brushed", orient(lathe(0, 0, [[0, 0], [0.135, 0], [0.142, 0.008], [0.142, 0.1], [0.136, 0.112], [0.11, 0.118], [0, 0.118]], 24), [0, 0, s], [x, y, zb]));
  fine(piece, "tv_plastic", orient(lathe(0, 0, [[0, 0], [0.01, 0], [0.01, 0.003], [0, 0.003]], 8), [0, 0, s], [x + 0.06, y + 0.06, zb + s * 0.118])); // the lock
  part(piece, "sign", softBox(x - 0.045, x + 0.045, y - 0.2, y - 0.13, zb + s * 0.05 - 0.002, zb + s * 0.05 + 0.002, { r: 0.004, e: 0.001, steps: 1, corner: 1 })); // the paper's tail
}

/** A row of stalls; `ajar`: stall index -> how far its door stands open (radians); `occupied`: the stall whose
 *  indicator shows red. */
function bathStalls(ajar: Record<number, number>, occupied: number): Piece {
  const { hx, hz, n, w, t, y0, y1, door } = ST;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: 1.96 }, radius: 0.5, wall: true, refine: 0.5, coarse: {} };
  const fx = hx - 0.035; // the front plane: pilasters and shut doors
  const bx = -hx + 0.012; // the panels' back edges, off the wall
  const pr = { r: 0.006, e: 0.006, steps: 2, corner: 2 };
  const lines = Array.from({ length: n + 1 }, (_, k) => (k === 0 ? -hz + 0.03 + t / 2 : k === n ? hz - 0.03 - t / 2 : -hz + k * w));
  for (const z of lines) {
    part(piece, "partition", softBox(bx, fx - t / 2 - 0.008, y0, y1, z - t / 2, z + t / 2, pr));
    for (const y of [y0 + 0.15, y1 - 0.15]) {
      fine(piece, "alu", softBox(bx - 0.01, bx + 0.045, y - 0.025, y + 0.025, z - t / 2 - 0.004, z + t / 2 + 0.004, { r: 0.003, e: 0.002, steps: 1, corner: 1 })); // to the wall
      fine(piece, "alu", softBox(fx - t / 2 - 0.05, fx - t / 2, y - 0.025, y + 0.025, z - t / 2 - 0.004, z + t / 2 + 0.004, { r: 0.003, e: 0.002, steps: 1, corner: 1 })); // to the pilaster
      for (const s of [-1, 1]) fine(piece, "steel", orient(boltHead(0.004, false), [0, 0, s], [bx + 0.025, y, z + s * (t / 2 + 0.004)]));
    }
  }
  // the pilasters between the doors, on their shoes
  const doors = Array.from({ length: n }, (_, k) => -hz + (k + 0.5) * w);
  const edges = [-hz + 0.03, ...doors.flatMap((z) => [z - door / 2, z + door / 2]), hz - 0.03];
  for (let k = 0; k < edges.length; k += 2) {
    const za = edges[k] + (k > 0 ? 0.006 : 0);
    const zb = edges[k + 1] - (k + 2 < edges.length ? 0.006 : 0);
    part(piece, "partition", softBox(fx - t / 2, fx + t / 2, 0.02, 1.9, za, zb, pr));
    part(piece, "brushed", softBox(fx - t / 2 - 0.007, fx + t / 2 + 0.007, 0, 0.11, za - 0.004, zb + 0.004, { r: 0.004, e: 0.003, steps: 1, corner: 2 }));
    fine(piece, "brushed", band((2 * fx) / 2, (za + zb) / 2, t / 2 + 0.007, (zb - za) / 2 + 0.004, 0.004, [[0, 0.11], [-0.004, 0.118]], 2)); // its bevelled top
    fine(piece, "alu", softBox(fx - t / 2 - 0.004, fx + t / 2 + 0.004, 1.9, 1.915, za + 0.01, zb - 0.01, { r: 0.003, e: 0.002, steps: 1, corner: 1 })); // the headrail's bracket
  }
  // the headrail over the pilasters: an anti-grip profile (a ridge along its top)
  part(piece, "alu", softBox(fx - 0.022, fx + 0.022, 1.912, 1.952, -hz + 0.02, hz - 0.02, { r: 0.008, e: 0.007, steps: 2, corner: 2 }));
  fine(piece, "alu", tubePath([[fx, 1.952, -hz + 0.03], [fx, 1.952, hz - 0.03]], 0.008, 0.008, 6, 1));
  // the doors, toilets and dispensers
  for (const [k, zc] of doors.entries()) {
    stallDoor(piece, fx, zc - door / 2, ajar[k] ?? 0, k === occupied);
    toilet(piece, -hx + 0.1, zc);
    paperDispenser(piece, -0.05, 0.72, lines[k + 1] - t / 2, -1);
  }
  return piece;
}

/** Three wall-hung urinals 0.8 m apart, screens between them. The wall at local x = -hx. */
const UR = { hx: 0.25, hz: 1.2 };
function urinal(piece: Piece, wx: number, z: number) {
  const at = (g: Geo) => placed(g, 0, wx, 0, z);
  const cx = 0.212;
  const outer: Oval[] = [[0.02, 0.03, 0.33, cx], [0.1, 0.12, 0.345, cx], [0.15, 0.17, 0.39, cx - 0.005], [0.17, 0.185, 0.46, cx - 0.01], [0.178, 0.19, 0.54, cx - 0.012], [0.18, 0.19, 0.6, cx - 0.012], [0.172, 0.182, 0.612, cx - 0.012]];
  part(piece, "china", at(loft(ovalRings(outer, 26), true, [cx, 0.47, 0])));
  const inner: Oval[] = [[0.172, 0.182, 0.612, cx - 0.012], [0.16, 0.17, 0.6, cx - 0.012], [0.152, 0.162, 0.55, cx - 0.01], [0.13, 0.14, 0.47, cx - 0.005], [0.07, 0.075, 0.432, cx], [0.03, 0.032, 0.426, cx]];
  part(piece, "china", at(loft(ovalRings(inner, 26), true, [cx, -50, 0])));
  fine(piece, "chrome", at(lathe(cx, 0, [[0, 0.427], [0.036, 0.427], [0.038, 0.431], [0, 0.432]], 14))); // the drain's strainer
  fine(piece, "kiosk_sky", at(lathe(cx + 0.03, 0.02, [[0, 0.43], [0.042, 0.43], [0.044, 0.44], [0.036, 0.448], [0, 0.449]], 12))); // a deodorizer cake
  // the back shell rising from the bowl to the top, open to the front: rows (y, centre, rx, rz)
  const rows: [number, number, number, number][] = [[0.56, cx - 0.012, 0.18, 0.19], [0.7, 0.192, 0.165, 0.193], [0.85, 0.172, 0.145, 0.19], [0.98, 0.147, 0.12, 0.18], [1.06, 0.122, 0.095, 0.16], [1.1, 0.102, 0.075, 0.12], [1.12, 0.082, 0.055, 0.07]];
  // three rows between each pair given, on a Catmull-Rom curve through them (so the shell does not crease at the
  // rows given), 29 points across, so the bake has points to sit on
  const cr = (a: number, b: number, c: number, d: number, u: number) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  const dense = rows.flatMap((r, i) => {
    if (i === rows.length - 1) return [r];
    const [a, c, d] = [rows[Math.max(0, i - 1)], rows[i + 1], rows[Math.min(rows.length - 1, i + 2)]];
    return [0, 1, 2].map((q) => r.map((v, k) => cr(a[k], v, c[k], d[k], q / 3)) as [number, number, number, number]);
  });
  const grid = dense.map(([y, c, rx, rz]) => Array.from({ length: 29 }, (_, k): V3 => {
    const a = ((72 + (k * 216) / 28) * Math.PI) / 180;
    return [c + rx * Math.cos(a), y, rz * Math.sin(a)];
  }));
  // no uv: the game styles a worn part that carries uv as a leaf (veins, dry tips; materials.ts, styleBlockout)
  const shell = plate(grid, 0.016, [1, 0, 0]);
  shell.uv = undefined;
  part(piece, "china", at(shell));
  // the flush valve over it
  part(piece, "chrome", at(tubePath([[0, 1.36, 0], [0.04, 1.36, 0], [0.075, 1.35, 0]], 0.011, 0.011, 8, 2)));
  fine(piece, "chrome", at(rosette([1, 0, 0], [0, 1.36, 0])));
  part(piece, "chrome", at(lathe(0.075, 0, [[0, 1.25], [0.026, 1.25], [0.031, 1.265], [0.031, 1.36], [0.028, 1.38], [0.016, 1.392], [0, 1.394]], 14)));
  part(piece, "chrome", at(tubePath([[0.075, 1.3, 0.028], [0.085, 1.296, 0.07], [0.1, 1.29, 0.1]], 0.006, 0.005, 8, 2)));
  fine(piece, "tv_plastic", at(orient(lathe(0, 0, [[0, 0], [0.01, 0], [0.011, 0.026], [0, 0.034]], 8), [0.4, -0.1, 1], [0.1, 1.29, 0.1])));
  part(piece, "chrome", at(tubePath([[0.075, 1.255, 0], [0.075, 1.16, 0], [0.072, 1.115, 0]], 0.013, 0.013, 8, 2)));
  fine(piece, "chrome", at(lathe(0.072, 0, [[0, 1.105], [0.022, 1.105], [0.022, 1.125], [0.016, 1.13], [0, 1.13]], 12)));
}
function bathUrinals(): Piece {
  const { hx, hz } = UR;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: 1.5 }, radius: 0.25, wall: true, coarse: {} };
  const wx = -hx;
  for (const z of [-0.8, 0, 0.8]) urinal(piece, wx, z);
  // the screens: powder-coated panels with rounded front corners, on two stainless U-brackets each
  for (const z of [-0.4, 0.4]) {
    part(piece, "partition", panelXY(wx + 0.012, wx + 0.46, 0.38, 1.52, z, 0.025, 0.09));
    for (const y of [0.62, 1.3]) {
      fine(piece, "brushed", softBox(wx, wx + 0.055, y - 0.025, y + 0.025, z - 0.022, z + 0.022, { r: 0.004, e: 0.003, steps: 1, corner: 2 }));
      for (const s of [-1, 1]) fine(piece, "steel", orient(boltHead(0.004, false), [0, 0, s], [wx + 0.035, y, z + s * 0.022]));
    }
  }
  return piece;
}

/** A vessel basin on the counter at (bx, cH, z), with its faucet, the trap and the supplies under the counter. */
function basin(piece: Piece, wx: number, bx: number, cH: number, z: number) {
  const at = (g: Geo) => placed(g, 0, 0, 0, z);
  const outer: Oval[] = [[0.12, 0.14, cH, bx], [0.14, 0.162, cH + 0.01, bx], [0.185, 0.215, cH + 0.06, bx], [0.2, 0.23, cH + 0.11, bx], [0.203, 0.233, cH + 0.132, bx]];
  part(piece, "china", at(loft(ovalRings(outer, 28), true, [bx, cH + 0.06, 0])));
  const inner: Oval[] = [[0.203, 0.233, cH + 0.132, bx], [0.19, 0.22, cH + 0.137, bx], [0.182, 0.211, cH + 0.12, bx], [0.16, 0.19, cH + 0.07, bx], [0.1, 0.12, cH + 0.032, bx], [0.035, 0.04, cH + 0.024, bx]];
  part(piece, "china", at(loft(ovalRings(inner, 28), true, [bx, -50, 0])));
  fine(piece, "chrome", at(lathe(bx, 0, [[0, cH + 0.024], [0.032, cH + 0.024], [0.034, cH + 0.028], [0, cH + 0.029]], 14))); // the drain
  // the sensor faucet: a tall column, the spout arching over the bowl, the sensor's dark eye
  const fx = wx + 0.06;
  part(piece, "chrome", at(lathe(fx, 0, [[0, cH], [0.034, cH], [0.034, cH + 0.006], [0.022, cH + 0.014], [0.02, cH + 0.24], [0.022, cH + 0.26], [0.016, cH + 0.275], [0, cH + 0.278]], 14)));
  part(piece, "chrome", at(tubePath([[fx, cH + 0.255, 0], [fx + 0.07, cH + 0.29, 0], [fx + 0.18, cH + 0.275, 0], [fx + 0.245, cH + 0.215, 0]], 0.014, 0.012, 10, 4)));
  fine(piece, "tv_plastic", at(lathe(fx + 0.247, 0, [[0.011, cH + 0.2], [0.012, cH + 0.21], [0, cH + 0.211]], 10))); // the aerator
  fine(piece, "display", at(orient(lathe(0, 0, [[0, 0], [0.009, 0], [0.009, 0.004], [0, 0.005]], 10), [1, 0, 0], [fx + 0.019, cH + 0.13, 0])));
  // under the counter: the tailpiece, the P-trap back to the wall, two angle stops with braided lines up to the faucet
  part(piece, "chrome", at(tubePath([[bx, cH - 0.02, 0], [bx, 0.62, 0], [bx, 0.56, 0], [bx - 0.04, 0.52, 0], [bx - 0.08, 0.56, 0], [bx - 0.1, 0.6, 0], [bx - 0.16, 0.61, 0], [wx, 0.61, 0]], 0.017, 0.017, 10, 3)));
  fine(piece, "chrome", at(lathe(bx, 0, [[0.019, 0.64], [0.024, 0.645], [0.024, 0.665], [0.019, 0.67]], 12))); // the slip nut
  fine(piece, "chrome", at(rosette([1, 0, 0], [wx, 0.61, 0], 0.035)));
  for (const s of [-1, 1]) {
    const sz = s * 0.09;
    part(piece, "chrome", at(orient(lathe(0, 0, [[0, 0], [0.013, 0], [0.014, 0.05], [0.011, 0.06], [0, 0.06]], 10), [1, 0, 0], [wx, 0.5, sz])));
    fine(piece, "chrome", at(orient(softBox(-0.012, 0.012, 0, 0.02, -0.004, 0.004, { r: 0.004, e: 0.002, steps: 1, corner: 2 }), [0, 0, s], [wx + 0.035, 0.5, sz + s * 0.013]))); // its oval handle
    fine(piece, "chrome", at(rosette([1, 0, 0], [wx, 0.5, sz], 0.025)));
    fine(piece, "brushed", at(tubePath([[wx + 0.05, 0.51, sz], [wx + 0.06, 0.56, sz], [fx, 0.75, sz * 0.2], [fx, cH - 0.035, 0]], 0.0055, 0.0055, 6, 4)));
  }
}

const VAN = { hx: 0.3, hz: 1.5, cH: 0.86 };
function bathVanity(): Piece {
  const { hx, hz, cH } = VAN;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: 0.96 }, radius: 0.3, wall: true, refine: 0.4, coarse: {} };
  const wx = -hx;
  part(piece, "granite", softBox(wx + 0.003, 0.25, cH - 0.03, cH, -hz, hz, { r: 0.012, e: 0.006, steps: 2, corner: 2 })); // the top
  part(piece, "granite", softBox(0.232, 0.288, 0.67, cH + 0.004, -hz, hz, { r: 0.026, e: 0.022, steps: 3, corner: 3 })); // the apron, bullnosed
  part(piece, "granite", softBox(wx + 0.003, wx + 0.023, cH - 0.004, cH + 0.11, -hz, hz, { r: 0.008, e: 0.007, steps: 2, corner: 2 })); // the backsplash
  for (const z of [-1.42, -0.5, 0.5, 1.42]) {
    // a steel L-bracket under the top, with its brace
    fine(piece, "steel", softBox(wx, wx + 0.012, 0.4, cH - 0.03, z - 0.02, z + 0.02, { r: 0.004, e: 0.003, steps: 1, corner: 2 }));
    part(piece, "steel", softBox(wx, 0.215, cH - 0.062, cH - 0.03, z - 0.02, z + 0.02, { r: 0.004, e: 0.003, steps: 1, corner: 2 }));
    fine(piece, "steel", tubePath([[wx + 0.01, 0.43, z], [0.17, cH - 0.06, z]], 0.009, 0.009, 6, 1));
    for (const y of [0.46, 0.72]) fine(piece, "chrome", orient(boltHead(0.006), [1, 0, 0], [wx + 0.012, y, z]));
  }
  for (const z of [-1, 0, 1]) basin(piece, wx, 0.02, cH, z);
  // soap dispensers on the wall between the basins
  for (const z of [-0.5, 0.5]) {
    part(piece, "sign", softBox(wx + 0.003, wx + 0.1, 0.985, 1.15, z - 0.06, z + 0.06, { r: 0.022, e: 0.018, steps: 3, corner: 3 }));
    fine(piece, "tv_plastic", softBox(wx + 0.096, wx + 0.104, 1.04, 1.1, z - 0.04, z + 0.04, { r: 0.012, e: 0.003, steps: 1, corner: 2 })); // the push pad
    fine(piece, "display", softBox(wx + 0.06, wx + 0.1, 0.983, 0.988, z - 0.012, z + 0.012, { r: 0.004, e: 0.001, steps: 1, corner: 1 }));
    fine(piece, "steel", orient(lathe(0, 0, [[0, 0], [0.008, 0], [0.008, 0.004], [0, 0.005]], 8), [1, 0, 0], [wx + 0.1, 1.12, z]));
  }
  // the mirror, the length of the counter, in a stainless channel frame with clips
  part(piece, "mirror", softBox(wx + 0.004, wx + 0.01, 1.17, 2.07, -hz + 0.06, hz - 0.06, { r: 0.003, e: 0.002, steps: 1, corner: 1 }));
  part(piece, "brushed", sweep(rectPath([wx + 0.01, 1.62, 0], [0, 0, 1], [0, 1, 0], hz - 0.06, 0.45, 0.004, 1), [1, 0, 0], [[-0.008, 0], [-0.008, 0.004], [-0.004, 0.007], [0.012, 0.007], [0.014, 0.003], [0.014, -0.006]]));
  for (const z of [-hz + 0.3, 0, hz - 0.3]) for (const y of [1.16, 2.08]) fine(piece, "brushed", softBox(wx + 0.004, wx + 0.016, y - 0.012, y + 0.012, z - 0.025, z + 0.025, { r: 0.004, e: 0.002, steps: 1, corner: 2 }));
  return piece;
}

function bathDryer(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.1, hz: 0.16, h: 1.31 }, radius: 0.1, wall: true, coarse: {} };
  const wx = -0.1;
  part(piece, "brushed", panelZY(wx, 0.012, 0.99, 1.31, -0.15, 0.15, 0.02, 0.003)); // the wall plate
  part(piece, "brushed", panelZY(wx + 0.01, 0.165, 1.02, 1.29, -0.135, 0.135, 0.06, 0.045)); // the cover
  part(piece, "brushed", lathe(wx + 0.1, 0, [[0.03, 0.965], [0.034, 0.975], [0.034, 1.0], [0.03, 1.03], [0, 1.03]], 16)); // the nozzle
  fine(piece, "tv_plastic", lathe(wx + 0.1, 0, [[0, 0.966], [0.025, 0.966], [0.025, 0.97], [0, 0.97]], 14));
  fine(piece, "display", softBox(wx + 0.172, wx + 0.177, 1.075, 1.095, -0.02, 0.02, { r: 0.006, e: 0.002, steps: 1, corner: 2 })); // the sensor
  for (const z of [-0.09, 0.09]) fine(piece, "steel", orient(boltHead(0.005, false), [0, -1, 0], [wx + 0.06, 1.02, z]));
  picture(piece, "pic_dryer", dryerSvg(), wx + 0.1755, [{ y0: 1.13, y1: 1.23, z0: -0.075, z1: 0.075 }]);
  return piece;
}

function bathChanger(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.065, hz: 0.45, h: 1.45 }, radius: 0.1, wall: true, coarse: {} };
  const wx = -0.065;
  part(piece, "sign", panelZY(wx, 0.105, 0.86, 1.43, -0.44, 0.44, 0.07, 0.03));
  fine(piece, "sign", sweep(rectPath([wx + 0.105, 1.11, 0], [0, 0, 1], [0, 1, 0], 0.38, 0.2, 0.04, 2), [1, 0, 0], [[-0.006, 0], [-0.002, 0.004], [0.004, 0.004], [0.008, 0]])); // the moulded rim round the label
  part(piece, "tv_plastic", panelZY(wx + 0.09, 0.02, 1.34, 1.39, -0.16, 0.16, 0.02, 0.006)); // the recessed handle
  part(piece, "brushed", tubePath([[wx + 0.09, 0.885, -0.4], [wx + 0.09, 0.885, 0.4]], 0.012, 0.012, 8, 1)); // the hinge
  for (const z of [-0.39, 0.39]) for (const y of [0.9, 1.39]) fine(piece, "steel", orient(boltHead(0.005, false), [1, 0, 0], [wx + 0.105, y, z]));
  picture(piece, "pic_changer", changerSvg(), wx + 0.1065, [{ y0: 0.95, y1: 1.27, z0: -0.34, z1: 0.34 }]);
  return piece;
}

function bathBin(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.17, hz: 0.17, h: 0.78 }, radius: 0.22, coarse: {} };
  part(piece, "brushed", warped(softBox(-0.16, 0.16, 0.018, 0.66, -0.16, 0.16, { r: 0.045, e: 0.01, steps: 2, corner: 3 }), ([x, y, z]) => [x * (0.93 + 0.07 * (y / 0.66)), y, z * (0.93 + 0.07 * (y / 0.66))]));
  part(piece, "tv_plastic", softBox(-0.152, 0.152, 0, 0.022, -0.152, 0.152, { r: 0.04, e: 0.006, steps: 1, corner: 3 })); // the foot
  fine(piece, "tv_plastic", band(0, 0, 0.16, 0.16, 0.045, [[0.001, 0.632], [0.006, 0.642], [0.006, 0.652], [0.001, 0.66]], 3)); // the liner, folded over
  part(piece, "brushed", softBox(-0.168, 0.168, 0.655, 0.695, -0.168, 0.168, { r: 0.05, e: 0.012, steps: 2, corner: 3 })); // the lid's rim
  part(piece, "brushed", softBox(-0.155, 0.155, 0.69, 0.75, -0.155, 0.155, { r: 0.045, e: 0.045, steps: 4, corner: 3, crown: 0.018 })); // the dome
  part(piece, "tv_plastic", softBox(0.11, 0.162, 0.7, 0.745, -0.1, 0.1, { r: 0.012, e: 0.008, steps: 1, corner: 2 })); // the throat
  fine(piece, "brushed", leanZ(softBox(0.148, 0.156, 0.7, 0.744, -0.095, 0.095, { r: 0.008, e: 0.002, steps: 1, corner: 2 }), -0.25, 0.152, 0.744)); // the flap, swung a little in
  return piece;
}

function bathWetFloor(): Piece {
  // the box stands taller than the sign: the player's collision sphere sits at chest height and passes over 0.66 m
  const piece: Piece = { parts: {}, collider: { hx: 0.17, hz: 0.16, h: 0.9 }, radius: 0.2, coarse: {} };
  const H = 0.62;
  const lean = Math.atan2(0.13, H);
  const doc = wetFloorSvg();
  for (const s of [-1, 1]) {
    // a panel standing on its foot at x = s * 0.15, leaned in so the two meet at the top
    const g = orient(softBox(-0.15, 0.15, -0.006, 0.006, 0, H, { r: 0.03, e: 0.005, steps: 2, corner: 3 }), [1, 0, 0], [0, 0, 0]);
    part(piece, "caution", placed(leanZ(g, s * lean), 0, s * 0.15, 0, 0));
    // its print on the outer face
    const c = Math.cos(lean);
    const sn = Math.sin(lean);
    const P = (v: number, zz: number): V3 => [s * 0.15 + s * 0.0065 * c - s * v * sn, v * c + 0.0065 * sn, zz];
    const n: V3 = [s * c, sn, 0];
    const [v0, v1, z0] = [0.04, H - 0.06, 0.125];
    pictureQuad(piece, "pic_wet", doc, [P(v1, s * z0), P(v1, -s * z0), P(v0, -s * z0), P(v0, s * z0)], n);
    fine(piece, "tv_plastic", softBox(s * 0.15 - 0.012, s * 0.15 + 0.012, 0, 0.012, -0.14, 0.14, { r: 0.005, e: 0.004, steps: 1, corner: 2 })); // its rubber foot
  }
  // the handle over the top, and the hinge
  part(piece, "caution", tubePath([[0, H * Math.cos(lean) - 0.01, -0.1], [0, H * Math.cos(lean) + 0.05, -0.07], [0, H * Math.cos(lean) + 0.065, 0], [0, H * Math.cos(lean) + 0.05, 0.07], [0, H * Math.cos(lean) - 0.01, 0.1]], 0.012, 0.012, 8, 3));
  fine(piece, "tv_plastic", tubePath([[0, H * Math.cos(lean) - 0.012, -0.14], [0, H * Math.cos(lean) - 0.012, 0.14]], 0.009, 0.009, 8, 1));
  return piece;
}

/** A door plaque, flat on the wall beside a room's doorway: the figure, the word, braille. */
function bathPlaque(woman: boolean): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.01, hz: 0.12, h: 1.7 }, radius: 0.05, wall: true, decal: true };
  const wx = -0.01;
  part(piece, "brushed", panelZY(wx, 0.004, 1.33, 1.67, -0.12, 0.12, 0.014, 0.0015));
  picture(piece, "pic_plaque", plaqueSvg(woman), wx + 0.0045, [{ y0: 1.344, y1: 1.656, z0: -0.114, z1: 0.114 }]);
  for (const y of [1.338, 1.662]) for (const z of [-0.112, 0.112]) part(piece, "steel", orient(boltHead(0.0035, false), [1, 0, 0], [wx + 0.004, y, z]));
  return piece;
}

/** The sign over an entry hall, hung from the ceiling on two rods: "SERVICIOS SANITARIOS" on both faces. */
function bathEntrySign(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.05, hz: 0.67, h: 3.5 }, radius: 0.1, overhead: true, coarse: {} };
  const [y0, y1, hz, d] = [2.55, 2.87, 0.65, 0.04];
  part(piece, "alu", softBox(-d, d, y0, y1, -hz - 0.012, hz + 0.012, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  const doc = entrySvg();
  const [a0, a1, z0, z1] = [y0 + 0.008, y1 - 0.008, -hz + 0.004, hz - 0.004];
  picture(piece, "pic_entry", doc, d + 0.0015, [{ y0: a0, y1: a1, z0, z1 }]);
  pictureQuad(piece, "pic_entry", doc, [[-d - 0.0015, a1, z0], [-d - 0.0015, a1, z1], [-d - 0.0015, a0, z1], [-d - 0.0015, a0, z0]], [-1, 0, 0]);
  for (const z of [-0.45, 0.45]) {
    part(piece, "chrome", lathe(0, z, [[0.005, y1], [0.005, 3.49]], 8));
    fine(piece, "chrome", lathe(0, z, [[0, 3.488], [0.025, 3.488], [0.025, 3.492], [0.012, 3.497], [0, 3.499]], 12)); // the ceiling flange
    fine(piece, "chrome", orient(lathe(0, 0, [[0.012, -0.004], [0.016, 0], [0.012, 0.004]], 10), [0, 0, 1], [0, y1 + 0.015, z])); // an eye bolt
  }
  return piece;
}

// ---- elevators --------------------------------------------------------------------------------------------

// One elevator's landing on the hall side of a shaft (reference/photos/hall_elevator-bank-and-wood-kiosk.jpg): panels
// over the whole bay, a frame round the opening lining the reveal back to the leaves, a grooved sill, a floor indicator
// over the door and a call panel beside it. A bay is half an elevator pair's wall (4.5 m), the door on the shaft's
// centre line, so a "fronts" rule puts one door on each shaft. Back at local -x, the hall at +x. The leaves are a piece
// of their own (`elevator_leaf`), drawn and slid open by the game (src/engine/elevators-view.ts), just behind the
// shaft wall's plane; the shapes shared with the game are in src/engine/elevators-geom.ts.
// Three looks: the mall's (polished black granite, brushed stainless), the garage's (painted block wall, grey painted
// steel, a checkerboard tile apron: garage_bay-elevator-lobby-door.jpg) and the office tower's (white plaster, brushed).
type LandingStyle = "mall" | "garage" | "office";
const LANDING_LOOK: Record<LandingStyle, { panel: string; frame: string; top: number; rows: number[] }> = {
  mall: { panel: "granite", frame: "brushed", top: EL.top, rows: [0, 0.6, 1.2, 1.8] },
  garage: { panel: "elev_block", frame: "elev_grey", top: 2.68, rows: [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0] }, // 20 cm block courses
  office: { panel: "office_white", frame: "brushed", top: 2.98, rows: [0, 1.2] },
};

function elevatorLanding(style: LandingStyle = "mall"): Piece {
  const { hx, hz, door, doorH, frame, leaf } = EL;
  const look = LANDING_LOOK[style];
  const top = look.top;
  const fo = door + frame; // the frame's outer edge
  const head = doorH + frame;
  // Collision either side of the door only: the doorway itself is the game's (the leaves, src/engine/elevators.ts).
  const piece: Piece = {
    parts: {}, collider: { hx, hz, h: top }, radius: hz, wall: true, front: true, refine: 0.5, farError: 0.04, coarse: {},
    solids: [{ x0: -hx, x1: hx, z0: -hz, z1: -fo, h: top }, { x0: -hx, x1: hx, z0: fo, z1: hz, h: top }],
  };
  // panels with 3 mm joints, in columns either side of the door and over it (their backs on the shaft wall); the
  // garage's are 40 x 20 cm blocks in courses, every other course's joints half a block along
  const rows = [...look.rows.filter((r) => r < head - 0.05), head, ...(style === "garage" ? [2.4] : style === "mall" ? [2.9] : []), top];
  const gap = style === "garage" ? 0.005 : 0.0015;
  const stone = { r: 0.004, e: style === "garage" ? 0.006 : 0.003, steps: 1, corner: 1 };
  for (let r = 0; r < rows.length - 1; r++) {
    const [y0, y1] = [rows[r], rows[r + 1]];
    // the stretches of this course: either side of the door, or (over the head) the whole width
    const spans: [number, number][] = y0 < head - 1e-6 ? [[-hz, -fo], [fo, hz]] : [[-hz, hz]];
    for (const [a, b] of spans) {
      let joints: number[];
      if (style === "garage") {
        const shift = r % 2 ? 0.2 : 0;
        joints = [a];
        for (let z = Math.ceil((a - shift) / 0.4) * 0.4 + shift; z < b - 0.05; z += 0.4) if (z > a + 0.05) joints.push(z);
        joints.push(b);
      } else joints = y0 < head - 1e-6 ? (a < 0 ? [a, -1.6, b] : [a, 1.6, b]) : [a, -1.6, -fo, fo, 1.6, b];
      for (let c = 0; c < joints.length - 1; c++) part(piece, look.panel, softBox(-hx, hx, y0 + gap, y1 - gap, joints[c] + gap, joints[c + 1] - gap, stone));
    }
  }
  // the frame: jambs and head standing 12 mm proud of the panels, lining the reveal back to the leaves' front face
  const fx1 = hx + 0.012;
  const fx0 = leaf + 0.004;
  const steelFrame = { r: 0.006, e: 0.005, steps: 2, corner: 2 };
  for (const s of [-1, 1]) part(piece, look.frame, softBox(fx0, fx1, 0, head, Math.min(s * door, s * fo), Math.max(s * door, s * fo), steelFrame));
  part(piece, look.frame, softBox(fx0, fx1, doorH, head, -fo, fo, steelFrame));
  // a fine bead where the frame meets the panels, and on the garage's painted frame the screws of its anchors
  for (const s of [-1, 1]) fine(piece, look.frame, softBox(hx, hx + 0.006, 0, head + 0.006, s > 0 ? fo : -fo - 0.006, s > 0 ? fo + 0.006 : -fo, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  fine(piece, look.frame, softBox(hx, hx + 0.006, head, head + 0.006, -fo, fo, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  if (style === "garage") for (const s of [-1, 1]) for (const y of [0.3, 1.1, 1.9]) fine(piece, "chrome", oriented(boltHead(0.005), [1, 0, 0], [fx1, y, s * (door + frame / 2)]));
  // the sill: an aluminium threshold from under the leaves to the hall floor, its door-guide groove and anti-slip ribs
  part(piece, "alu", softBox(leaf - EL.leafT - 0.005, fx1 + 0.01, 0, 0.012, -door, door, { r: 0.003, e: 0.003, steps: 1, corner: 1 }));
  fine(piece, "steel", softBox(leaf - EL.leafT / 2 - 0.007, leaf - EL.leafT / 2 + 0.007, 0.0105, 0.0125, -door + 0.01, door - 0.01, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  for (let x = leaf + 0.02; x < fx1; x += 0.025) fine(piece, "alu", softBox(x - 0.004, x + 0.004, 0.012, 0.0145, -door + 0.02, door - 0.02, { r: 0.0015, e: 0.001, steps: 1, corner: 1 }));
  // the floor indicator over the door: a housing with a dark glass face (the game lights the floor number on it), screwed on
  const I = LANDING_INDICATOR;
  part(piece, look.frame, softBox(hx, hx + 0.035, I.y - 0.11, I.y + 0.11, -0.26, 0.26, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "display", softBox(hx + 0.03, I.x - 0.001, I.y - 0.08, I.y + 0.08, -0.21, 0.21, { r: 0.006, e: 0.002, steps: 1, corner: 2 }));
  for (const z of [-0.235, 0.235]) for (const y of [I.y - 0.085, I.y + 0.085]) fine(piece, "chrome", oriented(boltHead(0.004, false), [1, 0, 0], [hx + 0.035, y, z]));
  // the call panel beside the door: a stainless plate, up and down buttons in chrome rings (the game lights them), four screws
  const pz = CALL.z;
  part(piece, "brushed", softBox(hx, hx + 0.006, 0.95, 1.42, pz - 0.065, pz + 0.065, { r: 0.008, e: 0.003, steps: 1, corner: 2 }));
  for (const y of [CALL.y - 0.07, CALL.y + 0.07]) {
    fine(piece, "chrome", oriented(lathe(0, 0, [[0, -0.002], [0.022, -0.002], [0.022, 0.004], [0.017, 0.007], [0, 0.007]], 16), [1, 0, 0], [hx + 0.006, y, pz])); // (sunk 2 mm into the plate: a back face on its face flickered)
    fine(piece, "sign", oriented(lathe(0, 0, [[0, 0.004], [0.015, 0.004], [0.015, 0.009], [0.011, 0.011], [0, 0.011]], 16), [1, 0, 0], [hx + 0.006, y, pz]));
  }
  for (const z of [pz - 0.048, pz + 0.048]) for (const y of [0.975, 1.395]) fine(piece, "chrome", oriented(boltHead(0.0035, false), [1, 0, 0], [hx + 0.006, y, z]));
  // the fire service key switch above it: a small plate and a key cylinder
  part(piece, "brushed", softBox(hx, hx + 0.005, 1.62, 1.74, pz - 0.045, pz + 0.045, { r: 0.006, e: 0.002, steps: 1, corner: 2 }));
  fine(piece, "chrome", oriented(lathe(0, 0, [[0, -0.002], [0.012, -0.002], [0.012, 0.007], [0.009, 0.01], [0, 0.01]], 12), [1, 0, 0], [hx + 0.005, 1.68, pz]));
  fine(piece, "steel", oriented(softBox(-0.0012, 0.0012, 0.009, 0.0105, -0.005, 0.005, { r: 0.0005, e: 0.0004, steps: 1, corner: 1 }), [1, 0, 0], [hx + 0.005, 1.68, pz]));
  if (style === "garage") {
    // the lobby's checkerboard tiles in front of the door (30 cm, grey and white), a little worn proud of the concrete
    const T = 0.3;
    for (let i = 0; i < 6; i++)
      for (let k = -5; k < 5; k++) {
        const x0 = fx1 + 0.012 + i * T;
        part(piece, (i + k) % 2 === 0 ? "tile_white" : "tile_grey", softBox(x0 + 0.002, x0 + T - 0.002, 0, 0.008, k * T + 0.002, (k + 1) * T - 0.002, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
      }
    // and the yellow-and-black hazard band painted on the sill's edge
    for (let k = -5; k < 5; k++) fine(piece, k % 2 ? "esc_yellow" : "steel", softBox(fx1 + 0.002, fx1 + 0.012, 0.0005, 0.0125, k * 0.11 + 0.001, (k + 1) * 0.11 - 0.001, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  }
  return piece;
}

/** One leaf of a centre-opening door, centred on its own origin (x through its thickness, z across its width), so the
 *  same piece turned half round is the other leaf: both faces are finished (the back is seen from inside the car),
 *  with a rubber nosing on the meeting edge (+z). */
function elevatorLeaf(style: LandingStyle = "mall"): Piece {
  const t = EL.leafT / 2;
  const w = EL.door / 2 + 0.0015; // half the leaf's width: it meets the other leaf at the centre, 3 mm short
  const mat = style === "garage" ? "elev_grey" : "brushed";
  const piece: Piece = { parts: {}, collider: { hx: t, hz: w, h: EL.doorH }, radius: w, companion: true, coarse: {} };
  part(piece, mat, softBox(-t, t, 0.012, EL.doorH - 0.004, -w, w - 0.003, { r: 0.005, e: 0.004, steps: 2, corner: 2 }));
  fine(piece, "steel", softBox(-t + 0.004, t - 0.004, 0.014, EL.doorH - 0.01, w - 0.0035, w, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  // a pressed stiffening line across both faces at hand height and the guide shoes at the foot
  for (const s of [-1, 1]) fine(piece, mat, softBox(s > 0 ? t : -t - 0.0015, s > 0 ? t + 0.0015 : -t, 1.0, 1.012, -w + 0.04, w - 0.04, { r: 0.001, e: 0.0008, steps: 1, corner: 1 }));
  for (const z of [-w + 0.08, w - 0.08]) fine(piece, "steel", softBox(-0.004, 0.004, 0, 0.014, z - 0.03, z + 0.03, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  return piece;
}

/** Digits and the letter S as strokes in a 1 m box centred on 0 (x right, y up), for the car's button labels. */
const COP_GLYPHS: Record<string, [number, number][][]> = {
  "1": NUMERALS[1],
  "2": NUMERALS[2],
  "3": [[...arcPts(0, 0.24, 0.25, 0.26, 150, -90, 10), ...arcPts(0, -0.24, 0.28, 0.26, 90, -150, 10)]],
  "4": [[[0.14, -0.5], [0.14, 0.5], [-0.3, -0.16], [0.32, -0.16]]],
  S: FONT.S.s.map((l) => l.map(([u, v]): [number, number] => [u - FONT.S.w / 2, v - 0.5])),
};
/** Strokes facing -x (into the car) at x = px: built facing +x, then turned half round. */
const glyphIn = (lines: [number, number][][], px: number, zc: number, yc: number, size: number, w: number) =>
  placed(strokes(lines.map((l) => l.map(([u, v]): [number, number] => [u * size, v * size])), -px, -zc, yc, w), Math.PI, 0, 0, 0);

// The car, in the landing's frame (src/engine/elevators-geom.ts: CAR), behind the leaves: brushed stainless walls in framed
// panels over black reveals, kick plates, a handrail on standoffs round three sides, a smoked mirror in a frame on the
// back wall, a studded rubber floor, a ceiling with a lit diffuser (the car's light stays on all night: one of the few
// stuck-on lights), a vent grille and the trap door, and by the door the operating panel: floor buttons (4 and S are
// the sealed levels; the game makes them dead), open and close, the alarm, a key switch, the capacity plate. The
// game draws it behind every landing and docks a copy in the garage and the office level.
function elevatorCar(): Piece {
  const { x0, x1, hz, h, roof, wall, floor, front } = CAR;
  const { door, doorH } = EL;
  const piece: Piece = { parts: {}, collider: { hx: 0.9, hz: hz + wall, h: roof }, radius: 1.2, companion: true, refine: 0.4, farError: 0.01, coarse: {} };
  const panelBox = { r: 0.004, e: 0.004, steps: 2, corner: 1 };
  const gap = 0.004;
  const kick = 0.15;
  const cove = h - 0.04;
  // the shell behind the panels: black painted steel, closed all round (floor pan, walls, roof)
  part(piece, "steel", softBox(x1 - wall, front, -0.06, floor - 0.012, -hz - wall, hz + wall, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  for (const s of [-1, 1]) part(piece, "steel", softBox(x1 - wall, front, 0, roof, s > 0 ? hz + 0.02 : -hz - wall, s > 0 ? hz + wall : -hz - 0.02, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  part(piece, "steel", softBox(x1 - wall, x1 - 0.02, 0, roof, -hz - 0.02, hz + 0.02, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  part(piece, "steel", softBox(x1 - wall, front, h + 0.03, roof, -hz - wall, hz + wall, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  // the front return either side of the door and the header over it
  for (const s of [-1, 1]) part(piece, "steel", softBox(x0, front, 0, roof, s > 0 ? door + 0.025 : -hz - 0.02, s > 0 ? hz + 0.02 : -door - 0.025, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  part(piece, "steel", softBox(x0, front, doorH + 0.025, roof, -door - 0.03, door + 0.03, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  // the car's door frame: brushed jambs and head lining the opening
  for (const s of [-1, 1]) part(piece, "brushed", softBox(x0 - 0.008, front + 0.004, 0, doorH + 0.025, s > 0 ? door : -door - 0.028, s > 0 ? door + 0.028 : -door, { r: 0.004, e: 0.004, steps: 2, corner: 2 }));
  part(piece, "brushed", softBox(x0 - 0.008, front + 0.004, doorH, doorH + 0.028, -door - 0.028, door + 0.028, { r: 0.004, e: 0.004, steps: 2, corner: 2 }));
  // the car sill: aluminium, from the shaft side of the leaves to the rubber floor, with its guide groove
  part(piece, "alu", softBox(x0 - 0.02, EL.leaf - EL.leafT - 0.005, 0, floor, -door - 0.03, door + 0.03, { r: 0.003, e: 0.003, steps: 1, corner: 1 }));
  fine(piece, "steel", softBox(x0 - 0.002, x0 + 0.016, floor - 0.002, floor + 0.0005, -door + 0.01, door - 0.01, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  // the rubber floor and its studs, edged with an aluminium angle round the walls
  part(piece, "car_rubber", softBox(x1, x0 - 0.02, floor - 0.012, floor, -hz, hz, { r: 0.003, e: 0.003, steps: 1, corner: 1 }));
  for (let x = x1 + 0.07; x < x0 - 0.06; x += 0.1)
    for (let z = -hz + 0.07; z < hz - 0.05; z += 0.1) fine(piece, "car_rubber", lathe(x, z, [[0.014, floor], [0.014, floor + 0.0025], [0, floor + 0.0035]], 6));
  for (const s of [-1, 1]) fine(piece, "alu", softBox(x1, x0 - 0.02, floor - 0.002, floor + 0.02, s > 0 ? hz - 0.004 : -hz, s > 0 ? hz : -hz + 0.004, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  fine(piece, "alu", softBox(x1, x1 + 0.004, floor - 0.002, floor + 0.02, -hz, hz, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  // the walls' panels: brushed, in a grid of framed panels over the black reveals, a kick plate below and a cove above.
  // A wall is drawn in its own frame: u along it, v out of it into the car; `at(u, y, v)` places a point.
  type Frame = { at: (u: number, y: number, v: number) => V3; box: (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, o: object) => Geo };
  const sideWall = (s: number): Frame => ({
    at: (u, y, v) => [u, y, s * (hz - v)],
    box: (u0, u1, y0, y1, v0, v1, o) => softBox(u0, u1, y0, y1, s > 0 ? hz - v1 : -hz + v0, s > 0 ? hz - v0 : -hz + v1, o),
  });
  const backWall: Frame = {
    at: (u, y, v) => [x1 + v, y, u],
    box: (u0, u1, y0, y1, v0, v1, o) => softBox(x1 + v0, x1 + v1, y0, y1, u0, u1, o),
  };
  const wallPanels = (f: Frame, cols: number[], mirror: number) => {
    for (let c = 0; c < cols.length - 1; c++) {
      const [u0, u1] = [cols[c] + gap, cols[c + 1] - gap];
      if (c === mirror) {
        // the mirror panel: brushed below the rail, the smoked mirror above it in a brushed frame, the frame's screws
        part(piece, "brushed", f.box(u0, u1, kick + gap, 0.84, 0, 0.018, panelBox));
        part(piece, "brushed", f.box(u0, u1, 0.84 + gap, cove - gap, 0, 0.008, panelBox));
        part(piece, "display", f.box(u0 + 0.05, u1 - 0.05, 0.98, cove - 0.12, 0.008, 0.013, { r: 0.002, e: 0.0015, steps: 1, corner: 1 }));
        const bead = { r: 0.004, e: 0.004, steps: 2, corner: 2 };
        part(piece, "brushed", f.box(u0 + 0.03, u1 - 0.03, 0.955, 0.98, 0.008, 0.024, bead));
        part(piece, "brushed", f.box(u0 + 0.03, u1 - 0.03, cove - 0.12, cove - 0.095, 0.008, 0.024, bead));
        for (const u of [u0 + 0.03, u1 - 0.055]) part(piece, "brushed", f.box(u, u + 0.025, 0.955, cove - 0.095, 0.008, 0.024, bead));
        for (const u of [u0 + 0.0425, u1 - 0.0425]) for (const y of [0.9675, cove - 0.1075]) fine(piece, "chrome", oriented(boltHead(0.004, false), vsub(f.at(0, 0, 1), f.at(0, 0, 0)), f.at(u, y, 0.024)));
        continue;
      }
      part(piece, "brushed", f.box(u0, u1, kick + gap, cove - gap, 0, 0.018, panelBox));
      // a pressed bead framing the panel, an inch in from its edges
      const c0 = [(u0 + u1) / 2, (kick + cove) / 2] as const;
      fine(piece, "brushed", sweep(rectPath(f.at(c0[0], c0[1], 0.018), vsub(f.at(1, 0, 0), f.at(0, 0, 0)), [0, 1, 0], (u1 - u0) / 2 - 0.04, (cove - kick) / 2 - 0.05, 0.02, 2), vsub(f.at(0, 0, 1), f.at(0, 0, 0)), [[0, 0], [0.002, 0.0015], [0.004, 0]]));
    }
    // the kick plate (brushed, screwed) and the black cove strip into the ceiling
    part(piece, "brushed", f.box(cols[0], cols[cols.length - 1], floor, kick, 0, 0.022, { r: 0.003, e: 0.003, steps: 1, corner: 1 }));
    for (let u = cols[0] + 0.1; u < cols[cols.length - 1] - 0.05; u += 0.3) fine(piece, "chrome", oriented(boltHead(0.004, false), vsub(f.at(0, 0, 1), f.at(0, 0, 0)), f.at(u, kick / 2 + floor / 2, 0.022)));
    part(piece, "steel", f.box(cols[0], cols[cols.length - 1], cove, h + 0.03, 0, 0.012, { r: 0.003, e: 0.003, steps: 1, corner: 1 }));
  };
  const along = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);
  for (const s of [-1, 1]) wallPanels(sideWall(s), along(x1, x0, 3), -1);
  wallPanels(backWall, along(-hz, hz, 3), 1);
  // the front return's inside face: brushed panels either side of the door and over it
  for (const s of [-1, 1]) {
    part(piece, "brushed", softBox(x0 - 0.016, x0, kick + gap, cove - gap, s > 0 ? door + 0.03 : -hz + gap, s > 0 ? hz - gap : -door - 0.03, panelBox));
    part(piece, "brushed", softBox(x0 - 0.02, x0, floor, kick, s > 0 ? door + 0.03 : -hz, s > 0 ? hz : -door - 0.03, { r: 0.003, e: 0.003, steps: 1, corner: 1 }));
  }
  part(piece, "brushed", softBox(x0 - 0.016, x0, doorH + 0.03, cove - gap, -door - 0.03, door + 0.03, panelBox));
  // the handrail: a round brushed rail on standoffs, round three sides, its ends turned back into the walls
  const rail = 0.9;
  const off = 0.075;
  for (const s of [-1, 1]) {
    part(piece, "brushed", tubePath([[x0 - 0.22, rail, s * hz], [x0 - 0.28, rail, s * (hz - off)], [x0 - 0.45, rail, s * (hz - off)], [x1 + 0.35, rail, s * (hz - off)], [x1 + 0.18, rail, s * (hz - off)], [x1 + 0.12, rail, s * hz]], 0.019, 0.019, 12, 6));
    for (const x of [x0 - 0.5, (x0 + x1) / 2, x1 + 0.4]) {
      fine(piece, "brushed", tubePath([[x, rail, s * hz], [x, rail, s * (hz - off + 0.01)]], 0.009, 0.009, 8, 1));
      fine(piece, "brushed", oriented(lathe(0, 0, [[0, 0], [0.028, 0], [0.028, 0.004], [0.022, 0.008], [0, 0.008]], 16), [0, 0, -s], [x, rail, s * hz]));
    }
  }
  part(piece, "brushed", tubePath([[x1, rail, -hz + 0.12], [x1 + off, rail, -hz + 0.18], [x1 + off, rail, -hz + 0.35], [x1 + off, rail, hz - 0.35], [x1 + off, rail, hz - 0.18], [x1, rail, hz - 0.12]], 0.019, 0.019, 12, 6));
  for (const z of [-0.55, 0, 0.55]) {
    fine(piece, "brushed", tubePath([[x1, rail, z], [x1 + off - 0.01, rail, z]], 0.009, 0.009, 8, 1));
    fine(piece, "brushed", oriented(lathe(0, 0, [[0, 0], [0.028, 0], [0.028, 0.004], [0.022, 0.008], [0, 0.008]], 16), [1, 0, 0], [x1 + 0.018, rail, z]));
  }
  // the ceiling: a brushed soffit with the lit diffuser in a frame, a vent grille by the door, the trap door at the back
  part(piece, "brushed", softBox(x1, x0 - 0.016, h - 0.002, h + 0.03, -hz, hz, { r: 0.003, e: 0.003, steps: 1, corner: 1 }));
  const L = { x0: x1 + 0.45, x1: x0 - 0.42, hz: 0.5 };
  part(piece, "car_light", softBox(L.x0, L.x1, h - 0.03, h - 0.004, -L.hz, L.hz, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  for (const [a0, a1, b0, b1] of [[L.x0 - 0.03, L.x1 + 0.03, -L.hz - 0.03, -L.hz], [L.x0 - 0.03, L.x1 + 0.03, L.hz, L.hz + 0.03], [L.x0 - 0.03, L.x0, -L.hz, L.hz], [L.x1, L.x1 + 0.03, -L.hz, L.hz]])
    part(piece, "brushed", softBox(a0, a1, h - 0.036, h - 0.002, b0, b1, { r: 0.004, e: 0.004, steps: 2, corner: 2 }));
  for (let z = -L.hz + 0.2; z < L.hz; z += 0.2) fine(piece, "brushed", softBox(L.x0, L.x1, h - 0.032, h - 0.028, z - 0.006, z + 0.006, { r: 0.002, e: 0.002, steps: 1, corner: 1 })); // the diffuser's ribs
  for (let k = 0; k < 9; k++) fine(piece, "steel", softBox(x0 - 0.2, x0 - 0.07, h - 0.006, h - 0.0015, -0.3 + k * 0.075 - 0.012, -0.3 + k * 0.075 + 0.012, { r: 0.002, e: 0.001, steps: 1, corner: 1 })); // vent slots
  for (const [a0, a1, b0, b1] of [[x1 + 0.06, x1 + 0.39, -0.42, -0.415], [x1 + 0.06, x1 + 0.39, 0.415, 0.42], [x1 + 0.06, x1 + 0.065, -0.42, 0.42], [x1 + 0.385, x1 + 0.39, -0.42, 0.42]])
    fine(piece, "steel", softBox(a0, a1, h - 0.004, h - 0.0015, b0, b1, { r: 0.0008, e: 0.0005, steps: 1, corner: 1 })); // the trap door's seam
  for (const z of [-0.3, 0.3]) fine(piece, "chrome", oriented(boltHead(0.006), [0, -1, 0], [x1 + 0.34, h - 0.002, z]));
  // the car operating panel: a brushed plate on the right-hand return, its buttons in chrome rings, the labels engraved
  // beside them, the yellow alarm, open and close, a key switch below and the capacity plate above
  const pz = COP.z;
  const face = COP_FACE;
  part(piece, "brushed", softBox(face, x0 - 0.015, COP.y0, COP.y1, pz - COP.hz, pz + COP.hz, { r: 0.004, e: 0.003, steps: 2, corner: 2 }));
  for (const z of [pz - COP.hz + 0.015, pz + COP.hz - 0.015]) for (const y of [COP.y0 + 0.015, COP.y1 - 0.015]) fine(piece, "chrome", oriented(boltHead(0.004, false), [-1, 0, 0], [face, y, z]));
  for (const b of CAR_BUTTONS) {
    const ring = b.r + 0.006;
    part(piece, "chrome", oriented(lathe(0, 0, [[0, -0.002], [ring, -0.002], [ring, 0.003], [ring - 0.004, 0.006], [0, 0.006]], 20), [-1, 0, 0], [face, b.y, b.z])); // (sunk 2 mm into the plate: a back face on its face flickered)
    part(piece, b.id === "alarm" ? "esc_yellow" : "sign", oriented(lathe(0, 0, [[0, 0.004], [b.r, 0.004], [b.r, 0.008], [b.r - 0.004, 0.01], [0, 0.01]], 20), [-1, 0, 0], [face, b.y, b.z]));
    const glyph = COP_GLYPHS[b.id];
    if (glyph) fine(piece, "steel", glyphIn(glyph, face - 0.0005, b.z - 0.055, b.y, 0.026, 0.0035));
  }
  // open: ◀|▶, close: ▶|◀ engraved on the buttons' faces; the alarm's bell is the yellow itself
  for (const [id, out] of [["open", 1], ["close", -1]] as const) {
    const b = CAR_BUTTONS.find((c) => c.id === id)!;
    for (const s of [-1, 1]) fine(piece, "steel", glyphIn([[[s * 0.2 * out, 0.25], [s * 0.6 * out, 0], [s * 0.2 * out, -0.25]], [[0, 0.3], [0, -0.3]]], face - 0.0105, b.z, b.y, 0.024, 0.003));
  }
  part(piece, "brushed", softBox(face, x0 - 0.015, 0.72, 0.8, pz - 0.04, pz + 0.04, { r: 0.004, e: 0.003, steps: 1, corner: 2 }));
  fine(piece, "chrome", oriented(lathe(0, 0, [[0, -0.002], [0.012, -0.002], [0.012, 0.007], [0.009, 0.01], [0, 0.01]], 12), [-1, 0, 0], [face, 0.76, pz]));
  part(piece, "brushed", softBox(face, x0 - 0.015, 1.67, 1.79, pz - 0.085, pz + 0.085, { r: 0.004, e: 0.003, steps: 1, corner: 2 }));
  for (let k = 0; k < 4; k++) fine(piece, "steel", softBox(face - 0.0008, face, 1.755 - k * 0.022, 1.762 - k * 0.022, pz - 0.07 + (k % 2) * 0.01, pz + 0.07 - (k === 3 ? 0.04 : 0), { r: 0.0005, e: 0.0003, steps: 1, corner: 1 })); // "CAPACIDAD 8 PERSONAS 630 kg"
  for (const z of [pz - 0.075, pz + 0.075]) fine(piece, "chrome", oriented(boltHead(0.003, false), [-1, 0, 0], [face, 1.73, z]));
  // the indicator over the door inside: a brushed housing, its dark glass face (the game lights the floor on it)
  const I = CAR_INDICATOR;
  part(piece, "brushed", softBox(I.x - 0.01, x0 - 0.001, I.y - 0.07, I.y + 0.07, -0.16, 0.16, { r: 0.008, e: 0.005, steps: 2, corner: 2 }));
  part(piece, "display", softBox(I.x - 0.012, I.x - 0.008, I.y - 0.05, I.y + 0.05, -0.12, 0.12, { r: 0.004, e: 0.0015, steps: 1, corner: 2 }));
  return piece;
}
const vsub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// ---- the stores ---------------------------------------------------------------------------------------------------

// One store per bay along the halls' shop blocks (docs/floorplans/props.json: an inset "fronts" rule that cycles the
// brands, so each turns up about as often and two neighbours never match): a unit 4.5 m wide and 2.5 m deep standing
// in the block, its face on the block's wall line, as the food court's restaurants do (scripts/blockout/fronts.mts
// leaves the wall open there). From the photos of the real halls (reference/photos/hall_*): narrow units behind
// full-height glass in thin aluminium frames, a painted bulkhead over the front carrying the sign (a printed band,
// letters, or a lightbox), and the shop packed behind the glass: phone accessories on every hall, small boutiques with
// mannequins, kids' clothes, shoes, opticians, jewellers behind 90s dark wood fronts, toys and plush, perfume, phone
// repair, bags. At night some are shut behind their roller shutters, and a few units stand empty behind frosted panels.
//
// A unit is drawn as up to five pieces at the same place, so what they share is downloaded and drawn once: the shell
// (store_shell: floor, partitions, back wall with its staff door, the ceiling, the bulkhead), the front
// (store_front_glass_l/_r, store_front_wood, store_front_shutter, store_front_frosted), the fit-out of its trade
// (store_fit_<trade>: shelving, cases, rails, stock; not behind a shutter), a window poster (store_promo_<poster>_<side>)
// and the brand's own piece (store_<brand>: its fascia picture and sign), which the "fronts" rule places: the others
// come with it (Piece.with). Brands and artwork: ./stores.mts. Back at local -x (inside the block), the hall at +x.
const SU = { hx: 1.25, hz: 2.25, top: 3.499, head: 2.75, ceil: 3.0, wall: 0.05, bulk: 0.35 };
const SU_IZ = SU.hz - 0.004 - SU.wall; // the partitions' inner faces
const SU_GX = SU.hx - 0.075; // the glass line
const SU_BACK = -SU.hx + 0.03; // the back wall's face
const SU_DOOR = { z: SU_IZ - 0.62, w: 0.86, h: 2.1 }; // the staff door in the back wall (fit-outs keep clear of it)
const SU_FREE = SU_DOOR.z - SU_DOOR.w / 2 - 0.12; // the back wall is free for shelving from -SU_IZ to here
const storeCompanion = (): Piece => ({ parts: {}, collider: { hx: SU.hx, hz: SU.hz, h: SU.top }, radius: SU.hz, wall: true, companion: true, refine: 0.6, farError: 0.05, coarse: {} });
const TINY = { r: 0.003, e: 0.003, steps: 1, corner: 1 };
const SMALL = { r: 0.008, e: 0.006, steps: 1, corner: 2 };
const FRAME = { r: 0.01, e: 0.008, steps: 2, corner: 2 };
/** A merchandise box: few triangles, a soft edge (there are hundreds of them; left out of the far version). */
// stock: square in plan, the top edge eased, flat on its shelf: 32 triangles (a rounded one is 80, and a shop holds
// hundreds; at this size, behind glass, nobody sees the corners)
const STOCK = { r: 0.004, e: 0.004, steps: 1, corner: 0, flatBottom: true };
// a folded garment in a stack: only the top one of a stack gets the soft crown (the rest are hidden under it)
const FOLD = (top: boolean): SoftBox => ({ r: 0.012, e: 0.012, steps: 1, corner: 1, flatBottom: true, crown: top ? 0.006 : 0 });
const item = (piece: Piece, m: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => fine(piece, m, softBox(x0, x1, y0, y1, z0, z1, STOCK));
const pick = <T,>(r: () => number, a: T[]): T => a[Math.floor(r() * a.length) % a.length];
const strHash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7);

// The walls of a unit, for laying out what stands against them: u runs along the wall, v out from it, y up.
// back: the back wall (u = z); left: the +z partition (u = x); right: the -z partition (u = x).
type WallSide = "back" | "left" | "right";
const wallBox = (side: WallSide, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number): [number, number, number, number, number, number] =>
  side === "back" ? [SU_BACK + v0, SU_BACK + v1, y0, y1, u0, u1] : side === "left" ? [u0, u1, y0, y1, SU_IZ - v1, SU_IZ - v0] : [u0, u1, y0, y1, -SU_IZ + v0, -SU_IZ + v1];
const wallPt = (side: WallSide, u: number, v: number, y: number): V3 => (side === "back" ? [SU_BACK + v, y, u] : side === "left" ? [u, y, SU_IZ - v] : [u, y, -SU_IZ + v]);
/** The yaw (placed()) that turns a thing built facing +x to face out from a wall into the shop. */
const sideYaw = (side: WallSide) => (side === "back" ? 0 : side === "left" ? Math.PI / 2 : -Math.PI / 2);
const wallN = (side: WallSide): V3 => (side === "back" ? [1, 0, 0] : side === "left" ? [0, 0, -1] : [0, 0, 1]);
const wpart = (piece: Piece, m: string, side: WallSide, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, o = SMALL) => part(piece, m, softBox(...wallBox(side, u0, u1, v0, v1, y0, y1), o));
const wfine = (piece: Piece, m: string, side: WallSide, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, o: SoftBox = STOCK) => fine(piece, m, softBox(...wallBox(side, u0, u1, v0, v1, y0, y1), o));

/** What every unit has, open or shut: the floor, the partitions (painted, a skirting, a steel guard on the front
 *  edge), the back wall with the staff door, a suspended ceiling of tiles with downlights and an AC grille (off), and
 *  the bulkhead over the front (the brand's picture goes on its face). */
function storeShell(): Piece {
  const piece = storeCompanion();
  piece.closes = true; // the room behind the front fills the unit's opening in the hall's wall: drawn as far as the fog
  const { hx, hz, top, head, ceil, bulk } = SU;
  const iz = SU_IZ;
  const lim = hz - 0.001;
  part(piece, "store_floor", softBox(-hx, hx, 0, 0.012, -lim, lim, TINY));
  for (const s of [-1, 1]) {
    const [z0, z1] = [s * (hz - 0.004), s * iz].sort((a, c) => a - c);
    part(piece, "store_wall", softBox(-hx, hx - 0.01, 0.012, ceil + 0.01, z0, z1, { r: 0.006, e: 0.006, steps: 1, corner: 2 }));
    const inner = s > 0 ? z0 : z1;
    const [k0, k1] = [inner, inner - s * 0.012].sort((a, c) => a - c);
    fine(piece, "shop_paint", softBox(-hx + 0.03, hx - 0.14, 0.012, 0.1, k0, k1, TINY)); // the skirting
    part(piece, "brushed", softBox(hx - 0.045, hx + 0.003, 0.012, head, Math.max(-lim, z0 - 0.004), Math.min(lim, z1 + 0.004), { r: 0.005, e: 0.004, steps: 2, corner: 2 })); // the corner guard
    for (let y = 0.3; y < head - 0.1; y += 0.45) fine(piece, "steel", oriented(boltHead(0.004, false), [1, 0, 0], [hx + 0.003, y, (z0 + z1) / 2]));
  }
  part(piece, "store_wall", softBox(-hx, SU_BACK, 0.012, ceil + 0.01, -iz, iz, TINY)); // the back wall
  fine(piece, "shop_paint", softBox(SU_BACK, SU_BACK + 0.012, 0.012, 0.1, -iz, iz, TINY));
  // the suspended ceiling: tiles in a T-bar grid, two downlights and the AC's return grille
  part(piece, "store_ceil", softBox(SU_BACK, hx - bulk, ceil, ceil + 0.01, -iz, iz, TINY));
  for (let x = SU_BACK + 0.6; x < hx - bulk - 0.05; x += 0.6) fine(piece, "alu", softBox(x - 0.012, x + 0.012, ceil - 0.008, ceil, -iz, iz, TINY));
  for (let z = -1.8; z <= 1.81; z += 0.6) fine(piece, "alu", softBox(SU_BACK, hx - bulk, ceil - 0.008, ceil, z - 0.012, z + 0.012, TINY));
  for (const z of [-1.2, 1.2]) downlight(piece, -0.1, ceil - 0.002, z);
  part(piece, "alu", softBox(-0.9, -0.3, ceil - 0.02, ceil, -0.3, 0.3, { r: 0.01, e: 0.006, steps: 1, corner: 2 }));
  for (let x = -0.86; x < -0.33; x += 0.04) fine(piece, "steel", softBox(x, x + 0.012, ceil - 0.024, ceil - 0.02, -0.26, 0.26, TINY));
  // the bulkhead over the front: a painted box from the front's head up to the hall's ceiling, its face the band, a
  // cornice along its top, an aluminium bead at its foot, its back closing off the ceiling's plenum
  part(piece, "shop_paint", run([[hx - bulk, head], [hx - 0.01, head], [hx, head + 0.01], [hx, top - 0.01], [hx - 0.01, top], [hx - bulk, top]], -hz, hz, [hx - bulk / 2, (head + top) / 2]));
  part(piece, "shop_paint", softBox(hx - bulk - 0.02, hx - bulk, head, top, -iz, iz, TINY));
  part(piece, "shop_paint", run([[hx, top - 0.07], [hx + 0.012, top - 0.065], [hx + 0.02, top - 0.05], [hx + 0.028, top - 0.03], [hx + 0.03, top - 0.012], [hx, top - 0.004]], -hz, hz, [hx - 0.05, top - 0.04]));
  part(piece, "alu", run(cord(hx, head + 0.02, 0.012), -hz, hz, [hx - 0.02, head + 0.02]));
  for (const z of [-1.3, 0, 1.3]) downlight(piece, hx - bulk / 2, head - 0.002, z);
  // the staff door to the store room: a steel frame, a painted leaf, a lever, a kick plate and a closer
  const { z: dz, w: dw, h: dh } = SU_DOOR;
  const x = SU_BACK;
  for (const s of [-1, 1]) part(piece, "steel", softBox(x, x + 0.03, 0.012, dh + 0.05, dz + s * (dw / 2) - 0.03, dz + s * (dw / 2) + 0.03, FRAME));
  part(piece, "steel", softBox(x, x + 0.03, dh, dh + 0.06, dz - dw / 2 - 0.03, dz + dw / 2 + 0.03, FRAME));
  part(piece, "store_door", softBox(x, x + 0.022, 0.015, dh, dz - dw / 2 + 0.005, dz + dw / 2 - 0.005, { r: 0.006, e: 0.005, steps: 2, corner: 2 }));
  fine(piece, "brushed", softBox(x + 0.022, x + 0.025, 0.02, 0.25, dz - dw / 2 + 0.03, dz + dw / 2 - 0.03, TINY));
  const lz = dz - dw / 2 + 0.08;
  fine(piece, "chrome", softBox(x + 0.022, x + 0.028, 0.95, 1.15, lz - 0.02, lz + 0.02, { r: 0.008, e: 0.003, steps: 1, corner: 2 }));
  fine(piece, "chrome", tubePath([[x + 0.04, 1.05, lz], [x + 0.06, 1.05, lz + 0.01], [x + 0.06, 1.05, lz + 0.13]], 0.009, 0.009, 8, 3));
  fine(piece, "steel", softBox(x + 0.022, x + 0.07, dh - 0.12, dh - 0.06, dz + dw / 2 - 0.4, dz + dw / 2 - 0.06, { r: 0.01, e: 0.006, steps: 2, corner: 2 })); // the closer
  // The far version (from the LOD distance out to the fog) is the bare box: floor, partitions, back wall, ceiling, the
  // bulkhead, the staff door's leaf and the corner guards, no fittings. The shell closes the unit's opening in the
  // blockout's wall, so it has no `draw` limit (see `closes`): past one, the hall would show the night sky through it.
  piece.coarse = {};
  const box = (m: string, g: Geo) => addTo((piece.coarse![m] ??= new Geo()), g);
  box("store_floor", softBox(-hx, hx, 0, 0.012, -lim, lim, TINY));
  for (const s of [-1, 1]) {
    const [z0, z1] = [s * (hz - 0.004), s * iz].sort((a, c) => a - c);
    box("store_wall", softBox(-hx, hx - 0.01, 0.012, ceil + 0.01, z0, z1, TINY));
    box("brushed", softBox(hx - 0.045, hx + 0.003, 0.012, head, Math.max(-lim, z0 - 0.004), Math.min(lim, z1 + 0.004), TINY));
  }
  box("store_wall", softBox(-hx, SU_BACK, 0.012, ceil + 0.01, -iz, iz, TINY));
  box("store_ceil", softBox(SU_BACK, hx - bulk, ceil, ceil + 0.01, -iz, iz, TINY));
  box("shop_paint", softBox(hx - bulk - 0.02, hx, head, top, -hz, hz, TINY));
  box("store_door", softBox(x, x + 0.022, 0.015, dh, dz - dw / 2 + 0.005, dz + dw / 2 - 0.005, TINY));
  return piece;
}

/** A door of glass in aluminium stiles and rails, its face toward +x at fx1 (back at fx0), from z0 to z1, `top` high,
 *  with a pull handle on each face by the lock stile (at z0 or z1, `lock`), a floor lock and its pivots. `glass`: its
 *  pane's material. */
function glassDoor(piece: Piece, fx0: number, fx1: number, z0: number, z1: number, top: number, lock: 1 | -1, glass = "shop_glass") {
  const leaf = { r: 0.008, e: 0.006, steps: 2, corner: 2 };
  const gx = (fx0 + fx1) / 2;
  part(piece, "alu", softBox(fx0, fx1, 0.015, top, z0 + 0.005, z0 + 0.09, leaf));
  part(piece, "alu", softBox(fx0, fx1, 0.015, top, z1 - 0.09, z1 - 0.005, leaf));
  part(piece, "alu", softBox(fx0, fx1, top - 0.1, top, z0 + 0.005, z1 - 0.005, leaf));
  part(piece, "alu", softBox(fx0, fx1, 0.015, 0.24, z0 + 0.005, z1 - 0.005, leaf));
  part(piece, glass, softBox(gx - 0.004, gx + 0.004, 0.24, top - 0.1, z0 + 0.09, z1 - 0.09, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  const hz0 = lock > 0 ? z1 - 0.17 : z0 + 0.17;
  for (const side of [1, -1]) {
    const face = side > 0 ? fx1 : fx0;
    const bar = face + side * 0.06;
    fine(piece, "chrome", tubePath([[bar, 0.85, hz0], [bar + side * 0.004, 1.1, hz0], [bar, 1.35, hz0]], 0.015, 0.015, 10, 3));
    for (const y of [0.9, 1.3]) {
      fine(piece, "chrome", tubePath([[face, y, hz0], [bar, y, hz0]], 0.008, 0.008, 8, 1));
      fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.02, 0], [0.02, 0.003], [0.013, 0.006], [0, 0.006]], 12), [side, 0, 0], [face, y, hz0]));
    }
  }
  const lz = lock > 0 ? z1 - 0.3 : z0 + 0.3;
  fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.013, 0], [0.013, 0.008], [0.011, 0.011], [0, 0.011]], 12), [1, 0, 0], [fx1, 0.12, lz])); // the floor lock's cylinder
  const pz = lock > 0 ? z0 + 0.05 : z1 - 0.05;
  for (const [y, n] of [[0.015, -1], [top, 1]] as const) fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.024, 0], [0.024, 0.01], [0.017, 0.016], [0, 0.016]], 12), [0, n, 0], [gx, y, pz]));
}

/** The glass front: an aluminium storefront (a bottom rail, a head, jambs, a mullion) round two fixed panes and a
 *  glass door at one end (`door`: +z or -z), the panes set in grey gaskets, a doormat inside the door. */
function storeFrontGlass(door: 1 | -1): Piece {
  const piece = storeCompanion();
  const { head } = SU;
  const iz = SU_IZ;
  const [f0, f1] = [SU_GX - 0.055, SU_GX + 0.055];
  const gx = SU_GX;
  part(piece, "alu", softBox(f0, f1 + 0.01, 0.012, 0.11, -iz, iz, FRAME));
  part(piece, "alu", softBox(f0, f1, head - 0.1, head, -iz, iz, FRAME));
  fine(piece, "alu", run(cord(f1 + 0.01, 0.08, 0.01), -iz, iz, [f1, 0.08])); // the sill's nosing
  const jamb = iz - 0.06;
  for (const s of [-1, 1]) part(piece, "alu", softBox(f0, f1, 0.11, head - 0.1, s > 0 ? jamb : -iz, s > 0 ? iz : -jamb, FRAME));
  const [d0, d1] = door > 0 ? [jamb - 1.0, jamb] : [-jamb, -jamb + 1.0];
  const mull = door > 0 ? d0 - 0.06 : d1; // the mullion beside the door
  part(piece, "alu", softBox(f0, f1, 0.11, head - 0.1, mull, mull + 0.06, FRAME));
  const [p0, p1] = door > 0 ? [-jamb, mull] : [mull + 0.06, jamb];
  const mid = (p0 + p1) / 2;
  part(piece, "alu", softBox(f0, f1, 0.11, head - 0.1, mid - 0.03, mid + 0.03, FRAME));
  for (const [z0, z1] of [[p0, mid - 0.03], [mid + 0.03, p1]]) {
    part(piece, "shop_glass", softBox(gx - 0.005, gx + 0.005, 0.11, head - 0.1, z0, z1, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
    const hv = (head - 0.21) / 2;
    for (const sx of [1, -1]) fine(piece, "steel", sweep(rectPath([gx + sx * 0.005, 0.11 + hv, (z0 + z1) / 2], [0, 1, 0], [0, 0, 1], hv - 0.006, (z1 - z0) / 2 - 0.006, 0.004, 1), [sx, 0, 0], [[-0.004, 0], [-0.002, 0.003], [0.002, 0.003], [0.004, 0]]));
  }
  // the door's head carries a closer and the transom bar; the door itself, shut
  glassDoor(piece, gx - 0.03, gx + 0.03, d0, d1, head - 0.12, door > 0 ? -1 : 1);
  fine(piece, "alu", softBox(f0 - 0.06, f0, head - 0.2, head - 0.12, door > 0 ? d0 + 0.1 : d1 - 0.45, door > 0 ? d0 + 0.45 : d1 - 0.1, { r: 0.01, e: 0.006, steps: 2, corner: 2 }));
  // a doormat inside the door
  fine(piece, "car_rubber", softBox(gx - 0.95, gx - 0.12, 0.012, 0.024, d0 + 0.1, d1 - 0.1, { r: 0.03, e: 0.006, steps: 1, corner: 2 }));
  return piece;
}

// ---- the side exit (floor 1) --------------------------------------------------------------------------------

// The end of floor 1's short hall to the side exit (scripts/blockout/diag.mts, the `door` line), and of floor 2's
// narrow hall to the north exit (shell.mts, EXIT_FRONTS): an aluminium storefront the hall's full width (`width`: 5.66 m
// and 6 m) and height (3.5 m), on the wall's line, its inside (+x) to the hall. A pair of
// glass doors in the middle under a transom bar, a sidelight either side on a kick rail, transom lights over them, the
// frame's mullions carried up to the head. All its glass is tinted black (car_glass: only the flashlight's glint), so
// nothing is seen through it and nothing is built outside (Augusto, 2026-12-27). The doors are shut for the night: push
// bars on the inside, chained together and padlocked (no door the player can use, CLAUDE.md "Doors"). A backlit SALIDA
// sign hangs from the ceiling a little inside, both faces lit; a rubber mat inside the doors, the threshold plate
// under them. Never opened, so the leaves are part of it.
const SX = { top: 3.5, head: 2.32, leaf: 0.92, mull: 0.06, kick: 0.22, fd: 0.06 };
const SX_GLASS = "car_glass";
function exitDoors(width: number): Piece {
  const { top, head, leaf, mull, kick, fd } = SX;
  const hz = width / 2;
  const piece: Piece = { parts: {}, collider: { hx: 0.12, hz, h: top }, radius: 0.3, refine: 0.5, farError: 0.03, coarse: {} };
  const glass = { r: 0.002, e: 0.002, steps: 1, corner: 1 };
  const jamb = hz - 0.07; // the jambs' inner faces
  const d1 = leaf + 0.005; // the doors' outer edges (the pair meets at z = 0)
  const m0 = d1 + 0.005; // the door mullions' faces
  const m1 = m0 + mull;
  // the outer frame: jambs, the head against the ceiling, the transom bar over the doors and sidelights
  for (const s of [-1, 1]) part(piece, "alu", softBox(-fd, fd, 0, top, s > 0 ? jamb : -hz, s > 0 ? hz : -jamb, FRAME));
  part(piece, "alu", softBox(-fd, fd, top - 0.1, top, -jamb, jamb, FRAME));
  part(piece, "alu", softBox(-fd - 0.01, fd + 0.01, head, head + 0.12, -jamb, jamb, FRAME));
  fine(piece, "alu", run(cord(fd + 0.01, head + 0.012, 0.01), -jamb, jamb, [fd, head + 0.06])); // a bead under the transom bar
  // the door mullions, floor to head, and the transom mullions over them
  for (const s of [-1, 1]) {
    const [z0, z1] = s > 0 ? [m0, m1] : [-m1, -m0];
    part(piece, "alu", softBox(-fd, fd, 0, top - 0.1, z0, z1, FRAME));
    // the sidelight: a kick rail, the pane set in its gaskets, a mid mullion in the transom over it
    const [p0, p1] = s > 0 ? [m1, jamb] : [-jamb, -m1];
    part(piece, "alu", softBox(-fd, fd, 0, kick, p0, p1, FRAME));
    part(piece, SX_GLASS, softBox(-0.005, 0.005, kick, head, p0, p1, glass));
    for (const sx of [1, -1]) fine(piece, "steel", softBox(sx * 0.005 - 0.004, sx * 0.005 + 0.004, kick, kick + 0.012, p0, p1, TINY));
    const tm = (p0 + p1) / 2;
    part(piece, "alu", softBox(-fd, fd, head + 0.12, top - 0.1, tm - 0.03, tm + 0.03, FRAME));
    for (const [q0, q1] of [[p0, tm - 0.03], [tm + 0.03, p1]]) part(piece, SX_GLASS, softBox(-0.005, 0.005, head + 0.12, top - 0.1, q0, q1, glass));
  }
  part(piece, SX_GLASS, softBox(-0.005, 0.005, head + 0.12, top - 0.1, -m0, m0, glass)); // the transom over the doors
  // the doors, shut; their closers on the inside head; the threshold
  glassDoor(piece, -0.03, 0.03, 0.005, d1, head - 0.01, -1, SX_GLASS);
  glassDoor(piece, -0.03, 0.03, -d1, -0.005, head - 0.01, 1, SX_GLASS);
  for (const s of [-1, 1]) {
    const z = s * (d1 - 0.35);
    fine(piece, "alu", softBox(fd, fd + 0.07, head + 0.02, head + 0.1, z - 0.2, z + 0.2, { r: 0.01, e: 0.006, steps: 2, corner: 2 }));
    fine(piece, "steel", tubePath([[fd + 0.05, head + 0.04, z - s * 0.18], [0.1, head - 0.02, z - s * 0.32], [0.045, head - 0.06, z - s * 0.4]], 0.009, 0.009, 6, 3)); // the arm
  }
  part(piece, "brushed", softBox(-0.14, 0.16, 0, 0.012, -m1, m1, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  for (let z = -m1 + 0.08; z < m1 - 0.05; z += 0.08) fine(piece, "steel", softBox(-0.12, 0.14, 0.012, 0.014, z - 0.008, z + 0.008, TINY)); // its grooves
  // the push bars across both leaves (inside), on their end brackets; a chain wound between them, a padlock on it
  const barX = 0.03 + 0.085;
  for (const s of [-1, 1]) {
    const [z0, z1] = s > 0 ? [0.12, d1 - 0.12] : [-d1 + 0.12, -0.12];
    part(piece, "brushed", tubePath([[barX, 1.0, z0], [barX, 1.0, z1]], 0.019, 0.019, 10, 1));
    for (const z of [z0, z1]) {
      part(piece, "alu", softBox(0.03, barX + 0.03, 0.93, 1.07, z - 0.035, z + 0.035, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
      fine(piece, "steel", oriented(boltHead(0.005, false), [1, 0, 0], [barX + 0.03, 1.0, z]));
    }
  }
  // the chain: oval links along a sagging line from one bar to the other, every other one turned a quarter
  const links = 11;
  for (let k = 0; k < links; k++) {
    const t = k / (links - 1);
    const z = -0.2 + 0.4 * t;
    const y = 1.0 - 0.16 * Math.sin(Math.PI * t) - 0.02;
    const loop: V3[] = [];
    for (let q = 0; q <= 12; q++) {
      const a = (q / 12) * Math.PI * 2;
      const [lz, ly] = [Math.cos(a) * 0.024, Math.sin(a) * 0.013];
      loop.push(k % 2 ? [barX + 0.02 + ly, y, z + lz] : [barX + 0.02, y + ly, z + lz]);
    }
    fine(piece, "steel", tubePath(loop, 0.0045, 0.0045, 6, 1));
  }
  // the padlock hanging from the middle link: a brass body, its steel shackle
  part(piece, "gold", softBox(barX + 0.005, barX + 0.035, 0.74, 0.8, -0.025, 0.025, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
  fine(piece, "steel", tubePath([[barX + 0.02, 0.8, -0.015], [barX + 0.02, 0.825, -0.012], [barX + 0.02, 0.835, 0], [barX + 0.02, 0.825, 0.012], [barX + 0.02, 0.8, 0.015]], 0.004, 0.004, 6, 3));
  fine(piece, "steel", oriented(lathe(0, 0, [[0, 0], [0.006, 0], [0.006, 0.002], [0, 0.002]], 10), [1, 0, 0], [barX + 0.035, 0.755, 0])); // the keyhole's plate
  // a rubber mat inside the doors
  fine(piece, "car_rubber", softBox(0.2, 1.3, 0.012, 0.024, -d1 + 0.05, d1 - 0.05, { r: 0.03, e: 0.006, steps: 1, corner: 2 }));
  // the SALIDA sign, hung from the ceiling 1.1 m inside on two rods: a white box, both faces lit (lit_ parts glow)
  const [sx, sy0, sy1, sw, sd] = [1.1, 2.62, 2.92, 0.46, 0.035];
  part(piece, "sign", softBox(sx - sd, sx + sd, sy0, sy1, -sw - 0.012, sw + 0.012, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  const doc = salidaSvg();
  const [a0, a1] = [sy0 + 0.012, sy1 - 0.012];
  const [z0, z1] = [-sw + 0.01, sw - 0.01];
  pictureQuad(piece, "lit_salida", doc, [[sx + sd + 0.0015, a1, -z0], [sx + sd + 0.0015, a1, -z1], [sx + sd + 0.0015, a0, -z1], [sx + sd + 0.0015, a0, -z0]], [1, 0, 0]);
  pictureQuad(piece, "lit_salida", doc, [[sx - sd - 0.0015, a1, z0], [sx - sd - 0.0015, a1, z1], [sx - sd - 0.0015, a0, z1], [sx - sd - 0.0015, a0, z0]], [-1, 0, 0]);
  for (const z of [-0.3, 0.3]) {
    part(piece, "chrome", lathe(sx, z, [[0.005, sy1], [0.005, top - 0.01]], 8));
    fine(piece, "chrome", lathe(sx, z, [[0, top - 0.012], [0.025, top - 0.012], [0.025, top - 0.008], [0.012, top - 0.003], [0, top - 0.001]], 12)); // the ceiling flange
  }
  return piece;
}

/** The 90s front (hall_entrance-to-atrium-east: the carved dark wood beside the optician; the wood kiosk): varnished
 *  mahogany. A base of raised panels under a moulded sill, posts up to a transom with a dentil course, glass between
 *  them in wood beads, and a panelled door in the middle with a glazed upper half under an arch, carved rosettes, a
 *  brass handle and escutcheon; a crown moulding under the bulkhead. */
function storeFrontWood(): Piece {
  const piece = storeCompanion();
  const { head } = SU;
  const iz = SU_IZ;
  const [f0, f1] = [SU_GX - 0.07, SU_GX + 0.06];
  const gx = SU_GX - 0.005;
  const baseH = 0.62;
  const tr = head - 0.24; // the transom's foot
  const dw = 1.0;
  const posts = [-iz, -iz + 1.32, -dw / 2 - 0.1, dw / 2, iz - 1.42]; // each post 0.1 wide, from its start
  for (const z of posts) part(piece, "wood_dark", softBox(f0, f1 + 0.01, 0.012, tr, z, z + 0.1, FRAME));
  part(piece, "wood_dark", softBox(f0, f1 + 0.01, 0.012, tr, iz - 0.1, iz, FRAME)); // the last post, at the far end
  // the transom across the top, with its dentils, and the crown under the bulkhead
  part(piece, "wood_dark", softBox(f0, f1 + 0.01, tr, head, -iz, iz, FRAME));
  for (let z = -iz + 0.04; z < iz - 0.05; z += 0.07) fine(piece, "wood_dark", softBox(f1 + 0.01, f1 + 0.03, tr + 0.04, tr + 0.08, z, z + 0.04, TINY));
  part(piece, "wood_dark", run([[f1 + 0.01, head - 0.1], [f1 + 0.03, head - 0.09], [f1 + 0.05, head - 0.06], [f1 + 0.06, head - 0.02], [f1 + 0.06, head], [f1 + 0.01, head]], -iz, iz, [f0, head - 0.05]));
  // the bays either side of the door: a panelled base, a moulded sill, the glass
  const bays: [number, number][] = [[-iz + 0.1, -iz + 1.32], [-iz + 1.42, -dw / 2 - 0.1], [dw / 2 + 0.1, iz - 1.42], [iz - 1.32, iz - 0.1]];
  for (const [z0, z1] of bays) {
    part(piece, "wood_dark", softBox(f0, f1, 0.012, baseH, z0, z1, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
    // a raised field framed by a bolection moulding
    const [cz, hzz, cy, hy] = [(z0 + z1) / 2, (z1 - z0) / 2 - 0.08, (0.1 + baseH - 0.06) / 2, (baseH - 0.16) / 2];
    fine(piece, "wood_dark", sweep(rectPath([f1, cy, cz], [0, 1, 0], [0, 0, 1], hy, hzz, 0.02, 2), [1, 0, 0], [[0, 0.016], [0.008, 0.012], [0.014, 0.004], [0.016, -0.004], [0, -0.012]]));
    part(piece, "wood_dark", softBox(f1, f1 + 0.012, cy - hy + 0.04, cy + hy - 0.04, cz - hzz + 0.04, cz + hzz - 0.04, { r: 0.02, e: 0.01, steps: 2, corner: 2 }));
    part(piece, "wood_dark", softBox(f0 - 0.01, f1 + 0.03, baseH, baseH + 0.05, z0 - 0.005, z1 + 0.005, { r: 0.01, e: 0.012, steps: 2, corner: 2 })); // the sill
    part(piece, "shop_glass", softBox(gx - 0.004, gx + 0.004, baseH + 0.05, tr, z0, z1, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
    for (const sx of [1, -1]) fine(piece, "wood_dark", sweep(rectPath([gx + sx * 0.004, (baseH + 0.05 + tr) / 2, (z0 + z1) / 2], [0, 1, 0], [0, 0, 1], (tr - baseH - 0.05) / 2 - 0.01, (z1 - z0) / 2 - 0.01, 0.003, 1), [sx, 0, 0], [[-0.012, 0], [-0.008, 0.012], [0.008, 0.012], [0.012, 0]]));
  }
  // the door: stiles and rails round a raised lower panel and an arched glass upper; brass furniture
  const [z0, z1] = [-dw / 2, dw / 2];
  const lx0 = gx - 0.022;
  const lx1 = gx + 0.022;
  part(piece, "wood_dark", softBox(lx0, lx1, 0.015, tr - 0.01, z0, z0 + 0.12, FRAME));
  part(piece, "wood_dark", softBox(lx0, lx1, 0.015, tr - 0.01, z1 - 0.12, z1, FRAME));
  part(piece, "wood_dark", softBox(lx0, lx1, 0.015, 0.2, z0, z1, FRAME));
  part(piece, "wood_dark", softBox(lx0, lx1, 0.8, 0.95, z0, z1, FRAME));
  part(piece, "wood_dark", softBox(lx0, lx1, tr - 0.2, tr - 0.01, z0, z1, FRAME));
  part(piece, "wood_dark", softBox(lx0 + 0.005, lx1 - 0.005, 0.2, 0.8, z0 + 0.12, z1 - 0.12, { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
  part(piece, "wood_dark", softBox(lx1 - 0.005, lx1 + 0.01, 0.26, 0.74, z0 + 0.18, z1 - 0.18, { r: 0.03, e: 0.008, steps: 2, corner: 2 }));
  // the arch: a spandrel each side of a semicircular head over the glass
  const ar = (z1 - z0) / 2 - 0.12;
  const ay = tr - 0.2 - ar;
  const arc = (r: number): V3[] => Array.from({ length: 13 }, (_, k): V3 => [lx1 + 0.004, ay + Math.sin((k / 12) * Math.PI) * r, Math.cos((k / 12) * Math.PI) * r]);
  for (const s of [-1, 1]) {
    const pts: V3[] = [];
    for (let k = 0; k <= 6; k++) { const a = (k / 12) * Math.PI; pts.push([0, ay + Math.sin(a) * ar, s * Math.cos(a) * ar]); }
    const g = new Geo();
    for (let k = 0; k < pts.length - 1; k++) {
      const [a, c] = [pts[k], pts[k + 1]];
      for (const xx of [lx0, lx1]) g.quadN([xx, a[1], a[2]], [xx, tr - 0.2, a[2]], [xx, tr - 0.2, c[2]], [xx, c[1], c[2]], [xx > gx ? 1 : -1, 0, 0], [xx > gx ? 1 : -1, 0, 0], [xx > gx ? 1 : -1, 0, 0], [xx > gx ? 1 : -1, 0, 0]);
    }
    part(piece, "wood_dark", g);
  }
  fine(piece, "wood_dark", tubePath(arc(ar), 0.012, 0.012, 6, 2)); // the arch's bead
  part(piece, "shop_glass", softBox(gx - 0.004, gx + 0.004, 0.95, ay + ar, z0 + 0.12, z1 - 0.12, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  for (const z of [z0 + 0.06, z1 - 0.06]) fine(piece, "gold", rosette([1, 0, 0], [lx1, tr - 0.1, z], 0.028));
  fine(piece, "gold", rosette([1, 0, 0], [lx1, ay + ar + 0.08, 0], 0.04));
  // brass: a lever on an escutcheon plate each face, the key hole, and three butt hinges
  for (const side of [1, -1]) {
    const face = side > 0 ? lx1 : lx0;
    fine(piece, "gold", softBox(Math.min(face, face + side * 0.006), Math.max(face, face + side * 0.006), 0.92, 1.14, z1 - 0.1, z1 - 0.055, { r: 0.012, e: 0.002, steps: 1, corner: 3 }));
    fine(piece, "gold", tubePath([[face + side * 0.006, 1.08, z1 - 0.078], [face + side * 0.05, 1.08, z1 - 0.078], [face + side * 0.055, 1.08, z1 - 0.2]], 0.009, 0.008, 8, 3));
  }
  fine(piece, "steel", softBox(lx1 + 0.006, lx1 + 0.008, 0.96, 0.99, z1 - 0.08, z1 - 0.075, TINY));
  for (const y of [0.3, 1.2, tr - 0.35]) fine(piece, "gold", lathe(gx, z0 + 0.01, [[0, y], [0.008, y], [0.008, y + 0.1], [0, y + 0.1]], 8));
  return piece;
}

/** Shut for the night: the roller shutter down over the whole opening (Poly Haven's, as on the restaurants), steel
 *  guides at its ends, a granite sill and the padlocks on the floor. */
function storeFrontShutter(): Piece {
  const piece = storeCompanion();
  piece.textured = { shutter: SHUTTER_FILE };
  const { hx, head } = SU;
  const at = hx - 0.3;
  piece.parts.shutter = fittedShutter(SU_IZ - 0.05, head, at);
  part(piece, "granite", softBox(at - 0.05, hx, 0, 0.014, -SU_IZ, SU_IZ, { r: 0.004, e: 0.003, steps: 1, corner: 1 }));
  for (const s of [-1, 1]) part(piece, "steel", softBox(at - 0.04, hx - 0.02, 0.014, head, s > 0 ? SU_IZ - 0.06 : -SU_IZ, s > 0 ? SU_IZ : -SU_IZ + 0.06, FRAME));
  for (const z of [-1.5, 1.5]) {
    const x = at + 0.07;
    fine(piece, "steel", softBox(x - 0.03, x + 0.05, 0.014, 0.026, z - 0.045, z + 0.045, { r: 0.01, e: 0.004, steps: 1, corner: 2 }));
    for (const dz of [-0.03, 0.03]) fine(piece, "steel", oriented(boltHead(0.006), [0, 1, 0], [x + 0.03, 0.026, z + dz]));
    fine(piece, "chrome", tubePath([[x + 0.03, 0.05, z - 0.012], [x + 0.03, 0.095, z - 0.012], [x + 0.03, 0.105, z], [x + 0.03, 0.095, z + 0.012], [x + 0.03, 0.07, z + 0.012]], 0.0045, 0.0045, 6, 4));
    fine(piece, "kick", softBox(x + 0.012, x + 0.048, 0.014, 0.06, z - 0.024, z + 0.024, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
  }
  return piece;
}

/** An empty unit (hall_storefronts-and-led-screens, the left side): red painted posts and a red plinth round tall
 *  white frosted panels in thin aluminium frames, two tiers each, the middle one a door with a hasp and a padlock; the
 *  film peels off one corner, showing the dark inside. */
function storeFrontFrosted(): Piece {
  const piece = storeCompanion();
  const { head } = SU;
  const iz = SU_IZ;
  const [f0, f1] = [SU_GX - 0.06, SU_GX + 0.06];
  part(piece, "red_paint", softBox(f0, f1 + 0.01, 0.012, 0.16, -iz, iz, FRAME));
  part(piece, "red_paint", softBox(f0, f1, head - 0.12, head, -iz, iz, FRAME));
  const cuts = [-iz, -iz + 0.1, -0.7, -0.64, 0.64, 0.7, iz - 0.1, iz];
  for (let k = 0; k < cuts.length; k += 2) part(piece, k === 0 || k === 6 ? "red_paint" : "alu", softBox(f0, f1, 0.16, head - 0.12, cuts[k], cuts[k + 1], FRAME));
  const mid = 1.32;
  for (const [z0, z1] of [[-iz + 0.1, -0.7], [-0.64, 0.64], [0.7, iz - 0.1]]) {
    part(piece, "alu", softBox(f0 + 0.02, f1 - 0.02, mid - 0.025, mid + 0.025, z0, z1, FRAME));
    for (const [y0, y1] of [[0.16, mid - 0.025], [mid + 0.025, head - 0.12]]) {
      part(piece, "frosted", softBox(SU_GX - 0.006, SU_GX + 0.006, y0, y1, z0, z1, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
      fine(piece, "alu", sweep(rectPath([SU_GX + 0.006, (y0 + y1) / 2, (z0 + z1) / 2], [0, 1, 0], [0, 0, 1], (y1 - y0) / 2 - 0.006, (z1 - z0) / 2 - 0.006, 0.003, 1), [1, 0, 0], [[-0.012, 0], [-0.01, 0.01], [0.01, 0.01], [0.012, 0]]));
    }
  }
  // the peeled corner, low on the right panel: a curl of film and the glass under it
  const [pz, py] = [iz - 0.12, 0.2];
  fine(piece, "frosted", leanZ(softBox(SU_GX + 0.006, SU_GX + 0.009, py, py + 0.18, pz - 0.22, pz, TINY), 0.6, SU_GX + 0.006, py));
  // the door's hasp and padlock, the lock cylinder
  fine(piece, "steel", softBox(f1, f1 + 0.008, 1.0, 1.12, 0.6, 0.76, { r: 0.006, e: 0.002, steps: 1, corner: 2 }));
  fine(piece, "chrome", tubePath([[f1 + 0.03, 1.02, 0.7], [f1 + 0.03, 0.97, 0.7], [f1 + 0.03, 0.96, 0.72], [f1 + 0.03, 0.98, 0.74]], 0.004, 0.004, 6, 3));
  fine(piece, "kick", softBox(f1 + 0.012, f1 + 0.045, 0.92, 0.965, 0.71, 0.75, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
  fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.013, 0], [0.013, 0.008], [0, 0.01]], 12), [1, 0, 0], [f1, 1.06, 0.55]));
  return piece;
}

// ---- what stands in the stores: fixtures and stock ----

const CLOTH = ["cloth_blue", "cloth_pink", "cloth_white", "cloth_black", "cloth_khaki", "cloth_red", "cloth_green"];
const PASTEL = ["cloth_pink", "cloth_white", "cloth_sky", "cloth_yellow", "cloth_pink", "cloth_white"];
const BOXES = ["sign", "kick", "rest_blue", "rest_yellow", "rest_green", "rest_purple", "cloth_pink", "tv_plastic", "cloth_white", "cloth_black"];

/** Shelving against a wall from u0 to u1: a back panel, uprights about every 0.9 m, a base deck, shelves at `levels`
 *  (their tops), a crown on top. `stock` fills a shelf: (u0, u1, y its top, depth). */
function shelving(piece: Piece, side: WallSide, u0: number, u1: number, depth: number, levels: number[], top: number, frame: string, back: string, stock?: (a0: number, a1: number, y: number, d: number) => void) {
  wpart(piece, back, side, u0, u1, 0, 0.018, 0.012, top, TINY);
  wpart(piece, frame, side, u0, u1, 0.018, depth, 0.012, 0.12, SMALL);
  fine(piece, "steel", softBox(...wallBox(side, u0 + 0.01, u1 - 0.01, depth - 0.03, depth - 0.02, 0.012, 0.1), TINY)); // the kick's shadow line
  const n = Math.max(1, Math.round((u1 - u0) / 0.9));
  for (let k = 0; k <= n; k++) {
    const u = u0 + ((u1 - u0) * k) / n;
    wpart(piece, frame, side, Math.max(u0, u - 0.015), Math.min(u1, u + 0.015), 0.018, depth, 0.12, top, SMALL);
  }
  for (const y of levels) {
    wpart(piece, frame, side, u0 + 0.004, u1 - 0.004, 0.018, depth, y - 0.022, y, SMALL);
    wfine(piece, "alu", side, u0 + 0.004, u1 - 0.004, depth, depth + 0.006, y - 0.03, y - 0.002); // the price rail
  }
  wpart(piece, frame, side, u0 - 0.01, u1 + 0.01, 0, depth * 0.7 + 0.02, top, top + 0.05, { r: 0.01, e: 0.012, steps: 2, corner: 2 });
  if (stock) {
    stock(u0 + 0.02, u1 - 0.02, 0.12, depth);
    for (const y of levels) stock(u0 + 0.02, u1 - 0.02, y, depth);
  }
}

/** Boxes standing on a shelf along a wall, packed, a few fallen over or missing. */
const boxRow = (piece: Piece, side: WallSide, r: () => number, palette: string[], hMin: number, hMax: number) => (a0: number, a1: number, y: number, d: number) => {
  for (let u = a0; u < a1 - 0.08; ) {
    const w = 0.06 + r() * 0.12;
    if (r() < 0.1) { u += w; continue; }
    const h = hMin + r() * (hMax - hMin);
    const dd = d * (0.5 + r() * 0.4);
    const m = pick(r, palette);
    fine(piece, m, softBox(...wallBox(side, u, Math.min(a1, u + w - 0.01), 0.03, 0.03 + dd, y, y + h), { r: 0.004, e: 0.004, steps: 1, corner: 1 }));
    u += w;
  }
};

/** A shoe, toe toward +x, its heel at (x, y, z): a sole, the upper over the foot, a heel; turned by `yaw`. */
function shoe(piece: Piece, m: string, x: number, y: number, z: number, yaw: number, heel = 0.02) {
  const g = softBox(0, 0.26, 0, 0.022, -0.045, 0.045, { r: 0.04, e: 0.008, steps: 1, corner: 1, flatBottom: true });
  addTo(g, softBox(0.0, 0.2, 0.02, 0.085, -0.04, 0.04, { r: 0.038, e: 0.025, steps: 1, corner: 1, flatBottom: true }));
  if (heel > 0.03) addTo(g, softBox(0, 0.05, -heel, 0, -0.025, 0.025, { r: 0.012, e: 0.004, steps: 1, corner: 2 }));
  fine(piece, m, placed(g, yaw, x, y + Math.max(0, heel), z));
}

/** A garment on a hanger along a rail on a wall: thin across the rail (u), as wide as a body along v, hanging from y.
 *  Shoulders slope; a chrome hook over it. */
function garment(piece: Piece, side: WallSide, u: number, vc: number, y: number, len: number, wide: number, m: string, thick = 0.022) {
  const g = softBox(...wallBox(side, u - thick / 2, u + thick / 2, vc - wide / 2, vc + wide / 2, y - len, y - 0.03), { r: 0.006, e: 0.006, steps: 1, corner: 0 });
  const [cx, , cz] = wallPt(side, u, vc, 0);
  const shoulders = y - 0.13;
  fine(piece, m, warped(g, ([x, yy, z]) => {
    const t = Math.max(0, Math.min(1, (yy - shoulders) / 0.1));
    const s = 1 - 0.55 * t;
    return side === "back" ? [cx + (x - cx) * s, yy, z] : [x, yy, cz + (z - cz) * s];
  }));
  const hook = wallPt(side, u, vc, y);
  fine(piece, "chrome", tubePath([[hook[0], hook[1] - 0.03, hook[2]], [hook[0], hook[1] + 0.015, hook[2]]], 0.0025, 0.0025, 5, 1));
}

/** A rail along a wall at height y, v out from it, on brackets, hung with garments from a palette. */
function garmentRail(piece: Piece, side: WallSide, u0: number, u1: number, y: number, r: () => number, palette: string[], len: [number, number], wide = 0.44) {
  const v = 0.3;
  const a = wallPt(side, u0, v, y);
  const b = wallPt(side, u1, v, y);
  part(piece, "chrome", tubePath([a, b], 0.014, 0.014, 10, 1));
  for (const u of [u0 + 0.05, (u0 + u1) / 2, u1 - 0.05]) {
    fine(piece, "chrome", tubePath([wallPt(side, u, 0.02, y + 0.06), wallPt(side, u, v, y + 0.02), wallPt(side, u, v, y)], 0.01, 0.01, 8, 2));
    fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.03, 0], [0.03, 0.006], [0, 0.008]], 12), wallN(side), wallPt(side, u, 0.0, y + 0.06)));
  }
  for (let u = u0 + 0.06; u < u1 - 0.04; u += 0.045 + r() * 0.04) {
    if (r() < 0.08) { u += 0.1; continue; }
    garment(piece, side, u, v, y + 0.01, len[0] + r() * (len[1] - len[0]), wide * (0.85 + r() * 0.2), pick(r, palette));
  }
}

/** A full mannequin (white gloss), facing +x at (x, z) turned by yaw: legs, hips, torso, arms down, a head; dressed in
 *  `top` and `bottom` (trousers, or a skirt when `skirt`). */
function mannequin(piece: Piece, x: number, z: number, yaw: number, top: string, bottom: string, skirt = false, scale = 1) {
  const s = scale;
  const at = (g: Geo) => placed(g, yaw, x, 0, z);
  part(piece, "chrome", at(lathe(0, 0, [[0, 0.012], [0.16 * s, 0.012], [0.16 * s, 0.02], [0.02, 0.03], [0, 0.03]], 18)));
  fine(piece, "chrome", at(lathe(0, -0.09 * s, [[0.008, 0.03], [0.008, 0.4 * s], [0, 0.4 * s]], 6)));
  for (const side of [-1, 1]) {
    const lz = side * 0.085 * s;
    part(piece, skirt ? "sign" : bottom, at(lathe(0, lz, [[0, 0.05], [0.045 * s, 0.05], [0.05 * s, 0.1 * s], [0.042 * s, 0.45 * s], [0.06 * s, 0.6 * s], [0.07 * s, 0.85 * s], [0.08 * s, 0.98 * s], [0, 1.0 * s]], 10)));
    part(piece, "sign", at(placed(softBox(-0.02, 0.18 * s, 0.03, 0.08, lz - 0.04 * s, lz + 0.04 * s, { r: 0.035 * s, e: 0.02, steps: 1, corner: 2 }), 0, 0, 0, 0))); // the foot
    // the arm: shoulder down to the hand, a little forward
    part(piece, top, at(tubePath([[0, 1.42 * s, side * 0.2 * s], [0.02 * s, 1.2 * s, side * 0.225 * s], [0.04 * s, 1.0 * s, side * 0.22 * s]], 0.042 * s, 0.035 * s, 8, 3)));
    part(piece, "sign", at(tubePath([[0.04 * s, 1.0 * s, side * 0.22 * s], [0.06 * s, 0.82 * s, side * 0.2 * s]], 0.03 * s, 0.025 * s, 8, 2)));
    fine(piece, "sign", at(softBox(0.04 * s, 0.1 * s, 0.7 * s, 0.82 * s, side * 0.2 * s - 0.02, side * 0.2 * s + 0.02, { r: 0.015, e: 0.01, steps: 1, corner: 2 })));
  }
  const torso = lathe(0, 0, [[0, 0.95 * s], [0.15 * s, 0.97 * s], [0.17 * s, 1.05 * s], [0.14 * s, 1.15 * s], [0.13 * s, 1.25 * s], [0.16 * s, 1.36 * s], [0.18 * s, 1.42 * s], [0.12 * s, 1.47 * s], [0.04 * s, 1.5 * s], [0, 1.5 * s]], 16);
  part(piece, top, at(warped(torso, ([px, py, pz]) => [px * 0.65, py, pz * 1.05])));
  if (skirt) part(piece, bottom, at(lathe(0, 0, [[0, 0.55 * s], [0.26 * s, 0.55 * s], [0.2 * s, 0.8 * s], [0.16 * s, 1.0 * s], [0, 1.0 * s]], 16)));
  else part(piece, bottom, at(warped(lathe(0, 0, [[0, 0.88 * s], [0.155 * s, 0.88 * s], [0.165 * s, 1.0 * s], [0, 1.0 * s]], 14), ([px, py, pz]) => [px * 0.7, py, pz])));
  part(piece, "sign", at(lathe(0, 0, [[0, 1.48 * s], [0.04 * s, 1.5 * s], [0.04 * s, 1.56 * s], [0, 1.56 * s]], 8)));
  part(piece, "sign", at(warped(lathe(0, 0, [[0, 1.55 * s], [0.06 * s, 1.57 * s], [0.085 * s, 1.63 * s], [0.085 * s, 1.7 * s], [0.07 * s, 1.76 * s], [0, 1.79 * s]], 12), ([px, py, pz]) => [px * 1.05 + 0.005, py, pz * 0.9])));
}

/** A glass case on an aluminium plinth from x0 to x1, z0 to z1: glass all round and on top in aluminium corner
 *  sections, glass shelves at `shelves`, a mirror back, sliding doors and a lock on the staff side (-x). `stock` fills
 *  each deck: (x0, x1, y, z0, z1). Counters are 0.95 m tall, towers taller. */
/** A glass display case on an aluminium plinth. Its x0 side is a mirror (its back, against a wall), or glass when
 *  `back` is "shop_glass" (a kiosk's counters, seen from all round). */
function glassCase(piece: Piece, x0: number, x1: number, z0: number, z1: number, h: number, shelves: number[], stock?: (a: number, b: number, y: number, c: number, d: number) => void, plinth = "alu", back = "mirror") {
  const base = 0.12;
  part(piece, plinth, softBox(x0 + 0.01, x1 - 0.01, 0.012, base, z0 + 0.01, z1 - 0.01, SMALL));
  part(piece, "steel", softBox(x0 + 0.02, x1 - 0.02, base, base + 0.012, z0 + 0.02, z1 - 0.02, TINY)); // the deck
  // the corner sections and the edges round the top and the deck
  for (const x of [x0, x1]) for (const z of [z0, z1]) part(piece, "alu", softBox(x - 0.012, x + 0.012, base, h, z - 0.012, z + 0.012, { r: 0.008, e: 0.004, steps: 1, corner: 2 }));
  for (const y of [base, h]) {
    for (const z of [z0, z1]) fine(piece, "alu", softBox(x0, x1, y - 0.012, y + 0.008, z - 0.01, z + 0.01, TINY));
    for (const x of [x0, x1]) fine(piece, "alu", softBox(x - 0.01, x + 0.01, y - 0.012, y + 0.008, z0, z1, TINY));
  }
  const g = { r: 0.002, e: 0.002, steps: 1, corner: 1 };
  part(piece, "shop_glass", softBox(x0 + 0.006, x1 - 0.006, h - 0.006, h, z0 + 0.006, z1 - 0.006, g));
  for (const z of [z0, z1]) part(piece, "shop_glass", softBox(x0 + 0.012, x1 - 0.012, base + 0.012, h - 0.006, z - 0.003, z + 0.003, g));
  part(piece, "shop_glass", softBox(x1 - 0.003, x1 + 0.003, base + 0.012, h - 0.006, z0 + 0.012, z1 - 0.012, g));
  part(piece, back, softBox(x0 - 0.003, x0 + 0.003, base + 0.012, h - 0.006, z0 + 0.012, z1 - 0.012, g));
  for (const y of shelves) part(piece, "shop_glass", softBox(x0 + 0.015, x1 - 0.015, y - 0.006, y, z0 + 0.015, z1 - 0.015, g));
  fine(piece, "chrome", oriented(lathe(0, 0, [[0, 0], [0.01, 0], [0.01, 0.008], [0, 0.009]], 10), [-1, 0, 0], [x0 - 0.003, h - 0.12, (z0 + z1) / 2]));
  if (stock) {
    stock(x0 + 0.03, x1 - 0.03, base + 0.012, z0 + 0.03, z1 - 0.03);
    for (const y of shelves) stock(x0 + 0.03, x1 - 0.03, y, z0 + 0.03, z1 - 0.03);
  }
}

/** Small things in rows on a deck (x0..x1 by z0..z1 at y): `one` draws one at (x, z). */
const rows = (step: number, r: () => number, one: (x: number, y: number, z: number) => void) => (x0: number, x1: number, y: number, z0: number, z1: number) => {
  for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + step / 2; z < z1; z += step) if (r() > 0.12) one(x, y, z);
};

/** A till on the counter: a screen on a stalk, a card reader, a receipt roll. */
function till(piece: Piece, x: number, y: number, z: number) {
  part(piece, "steel", lathe(x, z, [[0, y], [0.08, y], [0.08, y + 0.01], [0.015, y + 0.02], [0.015, y + 0.18], [0, y + 0.18]], 12));
  part(piece, "tv_plastic", softBox(x - 0.03, x + 0.03, y + 0.13, y + 0.33, z - 0.15, z + 0.15, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "display", softBox(x + 0.028, x + 0.033, y + 0.145, y + 0.315, z - 0.135, z + 0.135, { r: 0.004, e: 0.0015, steps: 1, corner: 1 }));
  fine(piece, "tv_plastic", softBox(x + 0.1, x + 0.2, y, y + 0.03, z + 0.22, z + 0.3, { r: 0.01, e: 0.008, steps: 2, corner: 2, crown: 0.006 }));
}

/** A plush animal sitting at (x, y, z) facing +x turned by yaw: a body, a head, ears, a muzzle, two eyes. */
function plush(piece: Piece, m: string, x: number, y: number, z: number, s: number, yaw: number) {
  const g = ball(0, s * 0.42, 0, s * 0.42, 7);
  addTo(g, ball(0.02 * s, s * 1.05, 0, s * 0.34, 6));
  for (const e of [-1, 1]) addTo(g, ball(0, s * 1.36, e * s * 0.22, s * 0.12, 4));
  for (const e of [-1, 1]) addTo(g, ball(0.18 * s, s * 0.12, e * s * 0.2, s * 0.14, 4)); // the feet
  fine(piece, m, placed(g, yaw, x, y, z));
  fine(piece, "food_cream", placed(ball(0.3 * s, s * 0.98, 0, s * 0.12, 4), yaw, x, y, z));
  for (const e of [-1, 1]) fine(piece, "tv_plastic", placed(ball(0.3 * s, s * 1.12, e * s * 0.12, s * 0.035, 4), yaw, x, y, z));
}

/** A bottle of perfume: a faceted body, a collar, a cap. */
function bottle(piece: Piece, x: number, y: number, z: number, s: number, glassM: string, capM: string) {
  fine(piece, glassM, lathe(x, z, [[0, y], [0.031 * s, y], [0.032 * s, y + 0.08 * s], [0.012 * s, y + 0.095 * s], [0, y + 0.095 * s]], 6));
  fine(piece, capM, lathe(x, z, [[0, y + 0.095 * s], [0.014 * s, y + 0.095 * s], [0.014 * s, y + 0.13 * s], [0, y + 0.13 * s]], 4));
}

/** A pair of glasses lying folded at (x, y, z), or (stand) hung on a rail, facing +x. */
function spectacles(piece: Piece, m: string, x: number, y: number, z: number, n: V3 = [1, 0, 0]) {
  for (const e of [-1, 1]) {
    const c: V3 = [x, y, z + e * 0.032];
    fine(piece, m, orient(lathe(0, 0, [[0.02, 0], [0.026, 0], [0.026, 0.005], [0.02, 0.005]], 6), n, c));
  }
  fine(piece, m, tubePath([[x, y + 0.006, z - 0.008], [x, y + 0.012, z], [x, y + 0.006, z + 0.008]], 0.003, 0.003, 4, 1));
}

/** A handbag hanging from a hook (at the top of its handle) or standing: a soft body, a flap, two handles. */
function handbag(piece: Piece, m: string, x: number, y: number, z: number, w: number, yaw: number) {
  const g = softBox(-0.06, 0.06, 0, w * 0.75, -w / 2, w / 2, { r: 0.04, e: 0.03, steps: 2, corner: 1, crown: 0.01 });
  fine(piece, m, placed(g, yaw, x, y, z));
  fine(piece, m, placed(softBox(0.055, 0.065, w * 0.45, w * 0.76, -w / 2 + 0.01, w / 2 - 0.01, { r: 0.01, e: 0.004, steps: 1, corner: 2 }), yaw, x, y, z));
  fine(piece, m, placed(tubePath([[0, w * 0.74, -w * 0.3], [0, w * 1.05, -w * 0.15], [0, w * 1.05, w * 0.15], [0, w * 0.74, w * 0.3]], 0.007, 0.007, 6, 3), yaw, x, y, z));
  fine(piece, "gold", placed(softBox(0.064, 0.07, w * 0.5, w * 0.56, -0.02, 0.02, TINY), yaw, x, y, z));
}

/** A display table with folded stacks of clothes on it, on four turned legs. */
function displayTable(piece: Piece, x0: number, x1: number, z0: number, z1: number, h: number, top: string, r: () => number, palette: string[]) {
  part(piece, top, softBox(x0, x1, h - 0.04, h, z0, z1, { r: 0.02, e: 0.012, steps: 2, corner: 2 }));
  part(piece, top, softBox(x0 + 0.06, x1 - 0.06, h - 0.12, h - 0.04, z0 + 0.06, z1 - 0.06, SMALL)); // the apron
  for (const x of [x0 + 0.08, x1 - 0.08]) for (const z of [z0 + 0.08, z1 - 0.08]) part(piece, top, lathe(x, z, [[0, 0.012], [0.03, 0.012], [0.03, 0.04], [0.02, 0.08], [0.022, h - 0.2], [0.03, h - 0.12], [0, h - 0.12]], 10));
  for (let x = x0 + 0.08; x < x1 - 0.25; x += 0.32) for (let z = z0 + 0.08; z < z1 - 0.2; z += 0.3) {
    if (r() < 0.15) continue;
    const m = pick(r, palette);
    const n = 2 + Math.floor(r() * 5);
    for (let k = 0; k < n; k++) fine(piece, k % 2 ? m : pick(r, palette), softBox(x + (r() - 0.5) * 0.02, x + 0.27, h + k * 0.035, h + (k + 1) * 0.035, z, z + 0.24, FOLD(k === n - 1)));
  }
}

/** A square plinth in the window (painted, a dark kick), for whatever the window shows. */
const plinth = (piece: Piece, x0: number, x1: number, z0: number, z1: number, h: number, m = "shop_paint") => {
  part(piece, m, softBox(x0, x1, 0.012, h, z0, z1, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  fine(piece, "steel", softBox(x0 + 0.01, x1 - 0.01, 0.012, 0.05, z0 + 0.01, z1 - 0.01, TINY));
};

// The window: the floor just inside the glass (x from WIN to the glass), left clear of tall things except what is shown.
const WIN = SU_GX - 0.7;

function storeFit(trade: Trade): Piece {
  const piece = storeCompanion();
  piece.lod = 0.5;
  piece.draw = 20; // dark stock behind glass: nothing to see from further off
  const r = rng(strHash(trade));
  const iz = SU_IZ;
  const back = (a0: number, a1: number) => [a0, Math.min(a1, SU_FREE)] as const;
  switch (trade) {
    case "celulares": {
      // a wall of glass towers packed with boxed accessories, slatwall on the sides hung with cases on hooks, a
      // glass counter with the till, a neon phone (off) over the towers, headphones on risers in the window
      const [a0, a1] = back(-iz, iz);
      const n = 3;
      const w = (a1 - a0) / n;
      for (let k = 0; k < n; k++) glassCase(piece, SU_BACK + 0.02, SU_BACK + 0.45, a0 + k * w + 0.02, a0 + (k + 1) * w - 0.02, 2.2, [0.55, 0.95, 1.35, 1.75], (x0, x1, y, z0, z1) => {
        for (let z = z0; z < z1 - 0.05; ) { const ww = 0.06 + r() * 0.1; const h = 0.08 + r() * 0.22; item(piece, pick(r, BOXES), x0 + 0.05 + r() * 0.06, x1 - 0.04, y, y + Math.min(h, 0.36), z, Math.min(z1, z + ww - 0.008)); z += ww; }
      });
      for (const side of ["left", "right"] as WallSide[]) {
        const [u0, u1] = [-SU.hx + 0.55, WIN - 0.1];
        wpart(piece, "shop_paint", side, u0, u1, 0, 0.02, 0.9, 2.4, TINY);
        for (let y = 0.95; y < 2.35; y += 0.1) wfine(piece, "alu", side, u0 + 0.01, u1 - 0.01, 0.02, 0.026, y, y + 0.012);
        for (let y = 1.0; y < 2.3; y += 0.3) for (let u = u0 + 0.07; u < u1 - 0.06; u += 0.11) {
          if (r() < 0.15) continue;
          const hook = wallPt(side, u, 0.02, y + 0.21);
          fine(piece, "chrome", tubePath([hook, wallPt(side, u, 0.12, y + 0.21)], 0.0025, 0.0025, 5, 1));
          const m = pick(r, BOXES);
          for (let k = 0; k < 2 + Math.floor(r() * 3); k++) wfine(piece, m, side, u - 0.045, u + 0.045, 0.03 + k * 0.016, 0.042 + k * 0.016, y, y + 0.2);
        }
      }
      glassCase(piece, -0.05, 0.45, -iz + 0.15, 0.85, 0.95, [0.5], rows(0.1, r, (x, y, z) => item(piece, pick(r, ["tv_plastic", "display", "cloth_pink", "sign"]), x - 0.035, x + 0.035, y, y + 0.012, z - 0.04, z + 0.04)));
      till(piece, 0.1, 0.95, -0.2);
      fine(piece, "neon_off", tubePath(rectPath([SU_BACK + 0.03, 2.62, (a0 + a1) / 2], [0, 1, 0], [0, 0, 1], 0.24, 0.13, 0.05, 2), 0.008, 0.008, 6, 1));
      fine(piece, "neon_off", tubePath(Array.from({ length: 13 }, (_, k): V3 => [SU_BACK + 0.03, 2.62 + Math.sin((k / 12) * Math.PI * 2) * 0.07, (a0 + a1) / 2 + Math.cos((k / 12) * Math.PI * 2) * 0.07]), 0.008, 0.008, 6, 1));
      for (const [z, h] of [[-1.2, 0.3], [-0.5, 0.18], [0.4, 0.4], [1.1, 0.24]] as const) {
        plinth(piece, WIN + 0.15, WIN + 0.5, z - 0.17, z + 0.17, h);
        item(piece, pick(r, BOXES), WIN + 0.2, WIN + 0.42, h, h + 0.22, z - 0.1, z + 0.1);
      }
      break;
    }
    case "ropa":
    case "infantil": {
      const kids = trade === "infantil";
      const pal = kids ? PASTEL : CLOTH;
      const frame = kids ? "wood_light" : "shop_paint";
      const [a0, a1] = back(-iz, iz);
      shelving(piece, "back", a0, a1, 0.42, [0.5, 0.9, 1.3, 1.7, 2.1], 2.45, frame, kids ? "wood_light" : "store_wall", (u0, u1, y, d) => {
        for (let u = u0; u < u1 - 0.3; u += 0.34) {
          if (r() < 0.12) continue;
          const n = 2 + Math.floor(r() * 6);
          for (let k = 0; k < n && y + (k + 1) * 0.035 < y + 0.33; k++) fine(piece, pick(r, pal), softBox(...wallBox("back", u, u + 0.3, 0.05, d - 0.02, y + k * 0.035, y + (k + 1) * 0.035), FOLD(k === n - 1 || y + (k + 2) * 0.035 >= y + 0.33)));
        }
        if (kids && y > 2.0) for (let u = u0 + 0.15; u < u1 - 0.15; u += 0.35) plush(piece, pick(r, ["cloth_pink", "cloth_sky", "cloth_yellow", "food_bun"]), SU_BACK + 0.2, y, u, 0.13 + r() * 0.05, 0);
      });
      for (const side of ["left", "right"] as WallSide[]) {
        garmentRail(piece, side, -SU.hx + 0.1, WIN - 0.15, kids ? 1.35 : 1.8, r, pal, kids ? [0.3, 0.5] : [0.7, 1.1], kids ? 0.32 : 0.44);
        if (!kids && side === "left") garmentRail(piece, side, -SU.hx + 0.1, -0.2, 0.95, r, pal, [0.45, 0.6]);
      }
      if (kids) {
        // a wicker pram in the window, a little dress on a small form, shoes on a plinth
        const [px, pz] = [WIN + 0.3, 0.9];
        part(piece, "wood_light", lathe(px, pz, [[0, 0.42], [0.22, 0.44], [0.26, 0.55], [0.27, 0.72], [0, 0.72]], 16));
        part(piece, "cloth_pink", lathe(px, pz, [[0, 0.7], [0.24, 0.7], [0.26, 0.74], [0, 0.75]], 16));
        part(piece, "wood_light", warped(lathe(0, 0, [[0.26, 0.72], [0.25, 0.85], [0.18, 0.95], [0.02, 0.98]], 16), ([x, y, z]) => (x < 0 ? [px + x, y, pz + z] : [px + x * 0.15, y - (y - 0.72) * 0.2, pz + z])));
        for (const s of [-1, 1]) for (const e of [-1, 1]) part(piece, "steel", lathe(px + s * 0.18, pz + e * 0.2, [[0, 0.02], [0.1, 0.02], [0.1, 0.03], [0.09, 0.11], [0.1, 0.18], [0, 0.18]], 12)); // the wheels
        part(piece, "steel", tubePath([[px - 0.2, 0.2, pz], [px - 0.3, 0.6, pz], [px - 0.38, 0.95, pz]], 0.01, 0.01, 6, 3));
        mannequin(piece, WIN + 0.35, -0.6, 0, "cloth_white", "cloth_pink", true, 0.62);
        plinth(piece, WIN + 0.15, WIN + 0.55, -1.7, -1.2, 0.25);
        for (const z of [-1.6, -1.4]) shoe(piece, "cloth_pink", WIN + 0.2, 0.25, z, 0);
      } else {
        mannequin(piece, WIN + 0.35, -0.9, 0.2, pick(r, CLOTH), "cloth_blue");
        mannequin(piece, WIN + 0.35, 0.5, -0.25, pick(r, CLOTH), pick(r, CLOTH), true);
        displayTable(piece, -0.6, 0.2, -0.55, 0.55, 0.78, "wood_light", r, pal);
        part(piece, "mirror", softBox(...wallBox("right", WIN - 0.75, WIN - 0.15, 0, 0.012, 0.3, 2.1), TINY));
        wpart(piece, "alu", "right", WIN - 0.77, WIN - 0.13, 0, 0.008, 0.28, 2.12, TINY);
      }
      break;
    }
    case "zapatos": {
      const pal = ["leather_brown", "leather_black", "cloth_white", "cloth_red", "cloth_khaki", "leather_brown"];
      const levels = [0.42, 0.76, 1.1, 1.44, 1.78, 2.12];
      const stock = (side: WallSide) => (u0: number, u1: number, y: number, d: number) => {
        if (y < 0.2) { boxRow(piece, side, r, ["kick", "sign", "cloth_white", "tv_plastic"], 0.11, 0.13)(u0, u1, y, d); return; }
        for (let u = u0 + 0.1; u < u1 - 0.1; u += 0.2) {
          if (r() < 0.12) continue;
          const m = pick(r, pal);
          const heel = r() < 0.3 ? 0.07 : 0;
          // one shoe of each style on the wall, as shops show them (the pair is in its box below)
          const p = wallPt(side, u, 0.04, y);
          shoe(piece, m, p[0], y, p[2], sideYaw(side), heel);
        }
      };
      const [a0, a1] = back(-iz, iz);
      shelving(piece, "back", a0, a1, 0.32, levels, 2.45, "shop_paint", "wood_light", stock("back"));
      for (const side of ["left", "right"] as WallSide[]) shelving(piece, side, -SU.hx + 0.35, WIN - 0.1, 0.32, levels, 2.45, "shop_paint", "wood_light", stock(side));
      // a padded bench to try them on, a floor mirror leaning on it, a stack of boxes
      part(piece, "vinyl", softBox(-0.6, 0.0, 0.32, 0.46, -0.6, 0.6, { r: 0.06, e: 0.04, steps: 2, corner: 2, crown: 0.02 }));
      part(piece, "steel", softBox(-0.56, -0.04, 0.012, 0.32, -0.56, 0.56, SMALL));
      part(piece, "mirror", leanZ(softBox(0.02, 0.03, 0.012, 0.42, -0.2, 0.2, TINY), -0.25, 0.02, 0.012));
      for (let k = 0; k < 5; k++) item(piece, k % 2 ? "sign" : "kick", -0.5 + (r() - 0.5) * 0.02, -0.15, 0.46 + k * 0.12, 0.57 + k * 0.12, 0.7, 1.0);
      for (const [z, h] of [[-1.3, 0.35], [-0.4, 0.2], [0.6, 0.45]] as const) {
        plinth(piece, WIN + 0.12, WIN + 0.52, z - 0.2, z + 0.2, h);
        shoe(piece, pick(r, pal), WIN + 0.18, h, z - 0.05, 0.3, r() < 0.5 ? 0.07 : 0);
        shoe(piece, pick(r, pal), WIN + 0.2, h, z + 0.08, -0.2);
      }
      break;
    }
    case "optica": {
      // white panels down both sides lined with frames on rails, the eye chart and a mirror on the back wall, a desk
      // with two chairs and the lensmeter, a low glass case in the window
      for (const side of ["left", "right"] as WallSide[]) {
        const [u0, u1] = [-SU.hx + 0.2, WIN - 0.1];
        wpart(piece, "store_wall", side, u0, u1, 0, 0.03, 0.85, 2.3, { r: 0.01, e: 0.008, steps: 2, corner: 2 });
        wfine(piece, "alu", side, u0, u1, 0, 0.035, 2.3, 2.34);
        for (let y = 0.95; y < 2.2; y += 0.16) {
          wfine(piece, "alu", side, u0 + 0.03, u1 - 0.03, 0.03, 0.045, y, y + 0.008);
          for (let u = u0 + 0.08; u < u1 - 0.05; u += 0.15) if (r() > 0.15) {
            const p = wallPt(side, u, 0.05, y + 0.03);
            spectacles(piece, pick(r, ["tv_plastic", "leather_brown", "gold", "cloth_red", "chrome"]), p[0], p[1], p[2], wallN(side));
          }
        }
      }
      const cz = (-iz + SU_FREE) / 2;
      picture(piece, "pic_chart", eyeChartSvg(), SU_BACK + 0.012, [{ y0: 1.2, y1: 1.2 + 0.6, z0: cz - 0.2, z1: cz + 0.2 }]);
      part(piece, "alu", softBox(SU_BACK, SU_BACK + 0.01, 1.18, 1.82, cz - 0.22, cz + 0.22, TINY));
      part(piece, "mirror", softBox(SU_BACK, SU_BACK + 0.01, 0.9, 2.0, cz + 0.4, cz + 0.85, TINY));
      part(piece, "wood_light", softBox(-0.85, -0.25, 0.72, 0.76, -1.2, 0.4, { r: 0.02, e: 0.012, steps: 2, corner: 2 }));
      for (const z of [-1.1, 0.3]) part(piece, "wood_light", softBox(-0.82, -0.28, 0.012, 0.72, z - 0.03, z + 0.03, SMALL));
      part(piece, "sign", softBox(-0.75, -0.55, 0.76, 0.98, -0.95, -0.75, { r: 0.03, e: 0.02, steps: 2, corner: 2 })); // the lensmeter
      fine(piece, "tv_plastic", lathe(-0.6, -0.85, [[0, 0.9], [0.03, 0.9], [0.03, 1.02], [0, 1.02]], 10));
      for (const [x, yaw] of [[-1.0, 0], [0.0, Math.PI]] as const) {
        part(piece, "vinyl", placed(softBox(-0.2, 0.2, 0.44, 0.5, -0.2, 0.2, { r: 0.05, e: 0.025, steps: 2, corner: 2, crown: 0.01 }), yaw, x, 0, -0.4));
        part(piece, "vinyl", placed(softBox(-0.22, -0.17, 0.5, 0.9, -0.19, 0.19, { r: 0.04, e: 0.02, steps: 2, corner: 2 }), yaw, x, 0, -0.4));
        part(piece, "chrome", placed(lathe(0, 0, [[0.02, 0.012], [0.02, 0.44], [0, 0.44]], 8), yaw, x, 0, -0.4));
        part(piece, "chrome", placed(lathe(0, 0, [[0, 0.012], [0.25, 0.012], [0.25, 0.02], [0, 0.03]], 5), yaw, x, 0, -0.4));
      }
      glassCase(piece, WIN + 0.1, WIN + 0.55, -1.6, 0.4, 0.75, [0.42], rows(0.14, r, (x, y, z) => spectacles(piece, pick(r, ["tv_plastic", "leather_brown", "gold"]), x, y + 0.01, z, [0, 1, 0])));
      break;
    }
    case "joyeria": {
      // a U of counters, dark wood bases under glass cases of velvet trays; wall cabinets with glass doors on a mirror;
      // clocks on the back wall; necklace busts in the window
      const gold = (x: number, y: number, z: number) => {
        const k = r();
        if (k < 0.4) fine(piece, r() < 0.6 ? "gold" : "chrome", orient(lathe(0, 0, [[0.012, 0], [0.016, 0], [0.016, 0.004], [0.012, 0.004]], 10), [0, 0, 1], [x, y + 0.016, z]));
        else if (k < 0.7) fine(piece, "gold", tubePath([[x - 0.04, y + 0.003, z - 0.03], [x, y + 0.003, z + 0.03], [x + 0.04, y + 0.003, z - 0.03]], 0.0025, 0.0025, 4, 3));
        else { fine(piece, "chrome", lathe(x, z, [[0, y], [0.018, y], [0.018, y + 0.008], [0, y + 0.009]], 12)); fine(piece, "display", lathe(x, z, [[0, y + 0.0085], [0.015, y + 0.0085], [0, y + 0.0095]], 12)); }
      };
      const tray = (x0: number, x1: number, y: number, z0: number, z1: number) => {
        fine(piece, "velvet", softBox(x0, x1, y, y + 0.02, z0, z1, { r: 0.01, e: 0.008, steps: 1, corner: 2 }));
        rows(0.1, r, gold)(x0 + 0.01, x1 - 0.01, y + 0.02, z0 + 0.01, z1 - 0.01);
      };
      const counter = (x0: number, x1: number, z0: number, z1: number) => {
        part(piece, "wood_dark", softBox(x0, x1, 0.012, 0.45, z0, z1, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
        fine(piece, "wood_dark", band((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 0.012, [[0, 0.06], [0.012, 0.07], [0.012, 0.1], [0, 0.11]], 2));
        glassCase(piece, x0, x1, z0, z1, 0.98, [], tray, "wood_dark");
      };
      counter(-0.15, 0.4, -iz + 0.15, -0.9);
      counter(-0.15, 0.4, 0.5, iz - 0.15);
      counter(-0.85, -0.25, -0.75, 0.35);
      const [a0, a1] = back(-iz, iz);
      part(piece, "mirror", softBox(SU_BACK, SU_BACK + 0.01, 1.0, 2.3, a0 + 0.05, a1 - 0.05, TINY));
      shelving(piece, "back", a0, a1, 0.3, [1.3, 1.7], 2.4, "wood_dark", "wood_dark");
      for (let z = a0 + 0.25; z < a1 - 0.2; z += 0.35) {
        const y = 2.0 + (r() - 0.5) * 0.1;
        fine(piece, "gold", orient(lathe(0, 0, [[0, 0], [0.09, 0], [0.1, 0.01], [0.09, 0.025], [0, 0.02]], 16), [1, 0, 0], [SU_BACK + 0.32, y, z]));
        fine(piece, "store_wall", orient(lathe(0, 0, [[0, 0.02], [0.08, 0.02], [0, 0.026]], 16), [1, 0, 0], [SU_BACK + 0.32, y, z]));
        for (const a of [r() * 6, r() * 6]) fine(piece, "steel", tubePath([[SU_BACK + 0.35, y, z], [SU_BACK + 0.35, y + Math.cos(a) * 0.06, z + Math.sin(a) * 0.06]], 0.002, 0.002, 4, 1));
      }
      for (const z of [-1.0, 0.0, 1.0]) {
        plinth(piece, WIN + 0.2, WIN + 0.5, z - 0.15, z + 0.15, 0.9, "wood_dark");
        part(piece, "velvet", warped(lathe(0, 0, [[0, 0.9], [0.1, 0.9], [0.09, 1.0], [0.05, 1.15], [0.04, 1.3], [0, 1.31]], 12), ([x, y, zz]) => [WIN + 0.35 + x * 0.5, y, z + zz]));
        fine(piece, "gold", tubePath([[WIN + 0.37, 1.24, z - 0.05], [WIN + 0.4, 1.12, z], [WIN + 0.37, 1.24, z + 0.05]], 0.003, 0.003, 4, 4));
      }
      break;
    }
    case "juguetes": {
      const pal = ["rest_blue", "rest_yellow", "kick", "rest_green", "rest_purple", "cloth_pink", "cin_orange"];
      const [a0, a1] = back(-iz, iz);
      const stock = (side: WallSide) => (u0: number, u1: number, y: number, d: number) => {
        if (y > 2.0) { for (let u = u0 + 0.15; u < u1 - 0.1; u += 0.28) { const p = wallPt(side, u, 0.16, 0); plush(piece, pick(r, ["food_bun", "cloth_pink", "cloth_sky", "rest_purple", "cloth_white"]), p[0], y, p[2], 0.14 + r() * 0.06, sideYaw(side)); } return; }
        boxRow(piece, side, r, pal, 0.18, 0.32)(u0, u1, y, d);
      };
      shelving(piece, "back", a0, a1, 0.4, [0.5, 0.95, 1.4, 1.85, 2.25], 2.5, "shop_paint", "rest_yellow", stock("back"));
      for (const side of ["left", "right"] as WallSide[]) shelving(piece, side, -SU.hx + 0.45, WIN - 0.1, 0.4, [0.5, 0.95, 1.4, 1.85, 2.25], 2.5, "shop_paint", "rest_yellow", stock(side));
      // a wire bin of plush and balls in the middle, a big bear in the window
      const [bx, bz] = [-0.3, 0];
      part(piece, "chrome", tubePath(Array.from({ length: 17 }, (_, k): V3 => [bx + Math.cos((k / 16) * Math.PI * 2) * 0.4, 0.6, bz + Math.sin((k / 16) * Math.PI * 2) * 0.4]), 0.008, 0.008, 6, 1));
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; fine(piece, "chrome", tubePath([[bx + Math.cos(a) * 0.38, 0.05, bz + Math.sin(a) * 0.38], [bx + Math.cos(a) * 0.4, 0.6, bz + Math.sin(a) * 0.4]], 0.005, 0.005, 4, 1)); }
      part(piece, "chrome", lathe(bx, bz, [[0, 0.04], [0.38, 0.04], [0.38, 0.05], [0, 0.05]], 16));
      for (let k = 0; k < 14; k++) { const a = r() * 6.28; const d = r() * 0.28; fine(piece, pick(r, pal), ball(bx + Math.cos(a) * d, 0.45 + r() * 0.15, bz + Math.sin(a) * d, 0.08 + r() * 0.05, 10)); }
      plush(piece, "food_bun", WIN + 0.3, 0.012, 0.6, 0.5, 0.3);
      plush(piece, "cloth_pink", WIN + 0.35, 0.012, -0.9, 0.3, -0.4);
      break;
    }
    case "perfumeria": {
      const glassPal = ["shop_glass", "food_pink", "rest_purple", "gold", "cloth_sky", "food_cream"];
      const shelf = (side: WallSide) => (u0: number, u1: number, y: number, d: number) => {
        for (let u = u0 + 0.05; u < u1 - 0.04; u += 0.1 + r() * 0.05) {
          if (r() < 0.12) continue;
          const p = wallPt(side, u, d * 0.5, 0);
          bottle(piece, p[0], y, p[2], 0.8 + r() * 0.7, pick(r, glassPal), pick(r, ["gold", "tv_plastic", "chrome"]));
        }
      };
      const [a0, a1] = back(-iz, iz);
      part(piece, "mirror", softBox(SU_BACK, SU_BACK + 0.01, 0.6, 2.4, a0, a1, TINY));
      shelving(piece, "back", a0, a1, 0.28, [0.8, 1.15, 1.5, 1.85, 2.2], 2.45, "shop_paint", "mirror", shelf("back"));
      for (const side of ["left", "right"] as WallSide[]) shelving(piece, side, -SU.hx + 0.35, WIN - 0.2, 0.26, [0.8, 1.15, 1.5, 1.85], 2.2, "shop_paint", "store_wall", shelf(side));
      glassCase(piece, -0.2, 0.3, -1.4, 0.6, 0.95, [0.5], rows(0.12, r, (x, y, z) => bottle(piece, x, y, z, 1, pick(r, glassPal), "gold")));
      till(piece, -0.05, 0.95, 0.35);
      plinth(piece, WIN + 0.15, WIN + 0.55, -0.2, 0.2, 0.7, "store_wall");
      bottle(piece, WIN + 0.35, 0.7, 0, 3.2, "food_pink", "gold");
      break;
    }
    case "servicio": {
      // a counter across the shop, phones open on it under a lamp, stools for the customers; parts bins and phones in
      // bags on the back wall
      const [c0, c1] = [-0.45, 0.05];
      part(piece, "shop_paint", softBox(c0, c1, 0.012, 0.95, -iz + 0.05, 0.75, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
      part(piece, "laminate", softBox(c0 - 0.05, c1 + 0.08, 0.95, 0.98, -iz + 0.02, 0.8, { r: 0.015, e: 0.012, steps: 2, corner: 2 }));
      fine(piece, "brushed", softBox(c1 - 0.004, c1 + 0.002, 0.012, 0.12, -iz + 0.05, 0.75, TINY));
      for (let z = -1.7; z < 0.6; z += 0.28) if (r() > 0.4) {
        fine(piece, pick(r, ["display", "tv_plastic"]), softBox(c0 + 0.1 + r() * 0.15, c0 + 0.17 + r() * 0.15, 0.98, 0.99, z, z + 0.15, { r: 0.008, e: 0.003, steps: 1, corner: 2 }));
        if (r() < 0.5) fine(piece, "rest_green", softBox(c0 + 0.32, c0 + 0.42, 0.98, 0.983, z, z + 0.12, TINY)); // a board out of it
      }
      // the lamp: a weighted foot, an arm, a hood
      part(piece, "steel", lathe(c0 + 0.1, -0.9, [[0, 0.98], [0.07, 0.98], [0.07, 1.0], [0, 1.01]], 12));
      part(piece, "steel", tubePath([[c0 + 0.1, 1.0, -0.9], [c0 + 0.12, 1.35, -0.85], [c0 + 0.3, 1.4, -0.8]], 0.008, 0.008, 6, 3));
      part(piece, "steel", lathe(c0 + 0.32, -0.8, [[0, 1.4], [0.02, 1.4], [0.065, 1.33], [0.06, 1.325], [0, 1.39]], 12)); // its hood
      for (const z of [-1.2, -0.3, 0.5]) {
        part(piece, "vinyl", lathe(0.55, z, [[0, 0.7], [0.17, 0.7], [0.18, 0.74], [0.16, 0.77], [0, 0.77]], 16));
        part(piece, "chrome", lathe(0.55, z, [[0.025, 0.012], [0.025, 0.7], [0, 0.7]], 8));
        part(piece, "chrome", lathe(0.55, z, [[0, 0.012], [0.2, 0.012], [0.2, 0.02], [0.05, 0.04], [0, 0.04]], 16));
        fine(piece, "chrome", tubePath(Array.from({ length: 13 }, (_, k): V3 => [0.55 + Math.cos((k / 12) * Math.PI * 2) * 0.16, 0.3, z + Math.sin((k / 12) * Math.PI * 2) * 0.16]), 0.008, 0.008, 6, 1));
      }
      const [a0, a1] = back(-iz, iz);
      shelving(piece, "back", a0, a1, 0.3, [0.6, 1.0, 1.4, 1.8, 2.2], 2.45, "steel", "store_wall", (u0, u1, y, d) => {
        for (let u = u0; u < u1 - 0.18; u += 0.2) { wpart(piece, pick(r, ["rest_blue", "kick", "rest_yellow"]), "back", u, u + 0.18, 0.02, d - 0.02, y, y + 0.14, { r: 0.008, e: 0.006, steps: 1, corner: 2 }); }
      });
      break;
    }
    case "bolsos": {
      const pal = ["leather_brown", "leather_black", "cloth_red", "cloth_khaki", "cloth_white", "cloth_pink"];
      for (const side of ["left", "right"] as WallSide[]) {
        const [u0, u1] = [-SU.hx + 0.15, WIN - 0.1];
        for (let y = 0.5; y < 2.45; y += 0.1) wfine(piece, "chrome", side, u0, u1, 0.02, 0.026, y, y + 0.006);
        for (let u = u0; u < u1; u += 0.1) wfine(piece, "chrome", side, u, u + 0.006, 0.026, 0.032, 0.5, 2.45);
        for (const y of [1.0, 1.65, 2.3]) for (let u = u0 + 0.2; u < u1 - 0.15; u += 0.34) {
          if (r() < 0.15) continue;
          const hk = wallPt(side, u, 0.03, y);
          fine(piece, "chrome", tubePath([hk, wallPt(side, u, 0.18, y + 0.02)], 0.003, 0.003, 5, 1));
          const w = 0.26 + r() * 0.1;
          const p = wallPt(side, u, 0.12, y - w * 1.05);
          handbag(piece, pick(r, pal), p[0], p[1], p[2], w, sideYaw(side));
        }
      }
      const [a0, a1] = back(-iz, iz);
      shelving(piece, "back", a0, a1, 0.36, [0.55, 1.05, 1.55, 2.05], 2.45, "wood_dark", "store_wall", (u0, u1, y) => {
        for (let u = u0 + 0.18; u < u1 - 0.15; u += 0.36) if (r() > 0.15) handbag(piece, pick(r, pal), SU_BACK + 0.2, y, u, 0.24 + r() * 0.08, 0);
      });
      // hard-shell suitcases in a stack, on their wheels
      const suitcase = (x: number, z: number, h: number, m: string, y = 0.012) => {
        part(piece, m, softBox(x - 0.13, x + 0.13, y + 0.04, y + 0.04 + h, z - 0.22, z + 0.22, { r: 0.04, e: 0.035, steps: 2, corner: 2 }));
        for (const dz of [-0.12, 0, 0.12]) fine(piece, m, softBox(x + 0.125, x + 0.14, y + 0.08, y + h, z + dz - 0.012, z + dz + 0.012, { r: 0.01, e: 0.005, steps: 1, corner: 2 }));
        for (const dx of [-0.09, 0.09]) for (const dz of [-0.17, 0.17]) fine(piece, "tv_plastic", lathe(x + dx, z + dz, [[0, y], [0.025, y], [0.025, y + 0.045], [0, y + 0.045]], 8));
        fine(piece, "tv_plastic", tubePath([[x - 0.12, y + h + 0.04, z - 0.08], [x - 0.12, y + h + 0.1, z - 0.06], [x - 0.12, y + h + 0.1, z + 0.06], [x - 0.12, y + h + 0.04, z + 0.08]], 0.01, 0.01, 6, 3));
      };
      suitcase(-0.4, 0.2, 0.7, "rest_blue");
      suitcase(-0.4, -0.35, 0.55, "cloth_red");
      suitcase(-0.4, -0.9, 0.4, "leather_black");
      plinth(piece, WIN + 0.15, WIN + 0.55, -1.2, 0.8, 0.45, "wood_dark");
      for (const z of [-0.9, -0.2, 0.5]) handbag(piece, pick(r, pal), WIN + 0.35, 0.45, z, 0.3, 0);
      break;
    }
  }
  return piece;
}

/** A poster taped inside the glass of a glass front: on the fixed pane away from the door (side l: +z, r: -z), or on
 *  the left bay of a wood front (w). */
function storePromo(name: string, where: "l" | "r" | "w"): Piece {
  const piece = storeCompanion();
  piece.draw = 25;
  const [pw, ph] = [0.46, (0.46 * PROMO_STORE_PX[1]) / PROMO_STORE_PX[0]];
  const zc = where === "l" ? 1.1 : where === "r" ? -1.1 : 1.45;
  const x = where === "w" ? SU_GX - 0.015 : SU_GX - 0.012;
  const y0 = where === "w" ? 0.95 : 0.85;
  picture(piece, "pic_promo", STORE_PROMOS[name](), x, [{ y0, y1: y0 + ph, z0: zc - pw / 2, z1: zc + pw / 2 }]);
  return piece;
}

/** A brand's own piece: the fascia's picture on the bulkhead (and a lightbox standing off it, for a box sign), the
 *  front, fit-out and poster it comes with. */
function storeBrand(b: StoreBrand): Piece {
  const { hx, hz, top, head } = SU;
  const door: 1 | -1 = strHash(b.id) % 2 ? 1 : -1;
  const front = b.front === "glass" ? `store_front_glass_${door > 0 ? "r" : "l"}` : `store_front_${b.front}`;
  const withs = ["store_shell", front];
  if (b.front !== "shutter") withs.push(`store_fit_${b.trade}`);
  if (b.promo && b.front !== "shutter") withs.push(`store_promo_${b.promo}_${b.front === "wood" ? "w" : door > 0 ? "r" : "l"}`);
  const piece: Piece = { parts: {}, collider: { hx, hz, h: top }, radius: hz, wall: true, front: true, refine: 0.6, farError: 0.05, coarse: {}, with: withs };
  const doc = storeFasciaSvg(b);
  const [y0, y1] = [head + 0.04, top - 0.08];
  const [z0, z1] = [-hz + 0.012, hz - 0.012];
  const quads: { y0: number; y1: number; z0: number; z1: number; uv?: [number, number, number, number] }[] = [{ y0, y1, z0, z1 }];
  if (b.sign === "box" || b.sign === "script") {
    // the lightbox: an aluminium tray 9 cm proud of the band, its acrylic face the middle of the picture
    const [u0, v0, u1, v1] = STORE_BOX_UV;
    const [by1, by0] = [y1 - v0 * (y1 - y0), y1 - v1 * (y1 - y0)];
    const [bz1, bz0] = [z1 - u0 * (z1 - z0), z1 - u1 * (z1 - z0)];
    const fx = hx + 0.09;
    part(piece, "alu", softBox(hx, fx, by0 - 0.025, by1 + 0.025, bz0 - 0.025, bz1 + 0.025, { r: 0.03, e: 0.015, steps: 2, corner: 3 }));
    quads.push({ y0: by0, y1: by1, z0: bz0, z1: bz1, uv: [u0, v0, u1, v1] });
    picture(piece, "pic_fascia", doc, hx + 0.002, [quads[0]]);
    picture(piece, "pic_fascia", doc, fx + 0.0015, [quads[1]]);
    for (const z of [bz0 - 0.012, bz1 + 0.012]) for (const y of [by0 - 0.012, by1 + 0.012]) fine(piece, "chrome", oriented(boltHead(0.005, false), [1, 0, 0], [fx, y, z]));
  } else {
    picture(piece, "pic_fascia", doc, hx + 0.002, quads);
    // a thin aluminium frame round the printed band
    fine(piece, "alu", sweep(rectPath([hx + 0.002, (y0 + y1) / 2, 0], [0, 1, 0], [0, 0, 1], (y1 - y0) / 2 + 0.006, hz - 0.006, 0.004, 1), [1, 0, 0], [[-0.008, 0], [-0.006, 0.006], [0.006, 0.006], [0.008, 0]]));
  }
  return piece;
}

/** A unit nobody has taken: the frosted front, the band's primer with the last sign's ghost, SE ALQUILA on a panel. */
function storeVacant(): Piece {
  const { hx, hz, top, head } = SU;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: top }, radius: hz, wall: true, front: true, refine: 0.6, farError: 0.05, coarse: {}, with: ["store_shell", "store_front_frosted"] };
  picture(piece, "pic_fascia", storeVacantFasciaSvg(), hx + 0.002, [{ y0: head + 0.04, y1: top - 0.08, z0: -hz + 0.012, z1: hz - 0.012 }]);
  const [pw, ph] = [0.42, (0.42 * RENT_PX[1]) / RENT_PX[0]];
  picture(piece, "pic_rent", rentSvg(), SU_GX + 0.008, [{ y0: 1.45, y1: 1.45 + ph, z0: -0.25, z1: -0.25 + pw }]);
  return piece;
}

// ---- the hall kiosks ---------------------------------------------------------------------------------------------

// Free-standing kiosks down the wide halls (hall_kiosks-first-floor, entrance_concourse-near-entrance): glass counters
// on aluminium in a ring round the vendor, two glass towers at the back, the stock of their trade on and in them, under
// a suspended disc (hall_disc_*, placed over them in props.json). 3 m by 2 m, the long side along local x, the vendor's
// gap at the back corner (-z). At night some stand covered with sheets tied down over the counters (kiosk_cubierto).
const KK = { hx: 1.5, hz: 1.0, h: 1.0, tower: 2.05 };
type KioskTrade = "celulares" | "lentes" | "peluches" | "joyeria";

/** The ring of counters and the towers; `stock` fills each deck of each counter (x0, x1, y, z0, z1), `top` stands on
 *  their tops. */
function kioskRing(piece: Piece, stock: (a: number, b: number, y: number, c: number, d: number) => void, tops: boolean) {
  const { hx, hz, h, tower } = KK;
  const d = 0.55; // a counter's depth
  glassCase(piece, -hx, hx, hz - d, hz, h, [0.55], stock, "alu", "shop_glass"); // the front
  glassCase(piece, -hx, -hx + d, -hz, hz - d - 0.02, h, [0.55], stock, "alu", "shop_glass"); // the ends
  glassCase(piece, hx - d, hx, -hz + 0.7, hz - d - 0.02, h, [0.55], stock, "alu", "shop_glass");
  glassCase(piece, -hx + d + 0.02, -hx + d + 0.62, -hz, -hz + 0.6, tower, [0.55, 0.95, 1.35, 1.7], stock, "alu", "shop_glass"); // the towers, at the back
  glassCase(piece, 0.4, 1.0, -hz, -hz + 0.6, tower, [0.55, 0.95, 1.35, 1.7], stock, "alu", "shop_glass");
  // the vendor's stool, a power strip trailing to a floor box, a sign header on the towers
  part(piece, "chrome", lathe(0, -0.2, [[0, 0.012], [0.2, 0.012], [0.2, 0.02], [0.03, 0.04], [0.025, 0.62], [0.17, 0.62], [0.17, 0.68], [0, 0.69]], 14));
  fine(piece, "tv_plastic", tubePath([[-0.9, 0.013, -0.2], [-0.4, 0.013, -0.6], [0.2, 0.013, -0.55]], 0.006, 0.006, 5, 4));
  part(piece, "shop_paint", softBox(-hx + d + 0.02, 1.0, tower, tower + 0.3, -hz + 0.25, -hz + 0.32, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
  if (tops) for (let x = -hx + 0.2; x < hx - 0.2; x += 0.6) fine(piece, "shop_paint", softBox(x - 0.12, x + 0.12, h, h + 0.02, hz - 0.45, hz - 0.1, TINY)); // trays left on top
}

/** What a kiosk of `trade` keeps in a deck of its cases (x0, x1, y, z0, z1): boxes, glasses, plush or trinkets. */
function kioskStock(piece: Piece, trade: KioskTrade, r: () => number): (x0: number, x1: number, y: number, z0: number, z1: number) => void {
  return (
    trade === "celulares" ? rows(0.11, r, (x, y, z) => { const h = 0.02 + r() * 0.12; item(piece, pick(r, BOXES), x - 0.03, x + 0.03, y, y + h, z - 0.035, z + 0.035); })
      : trade === "lentes" ? rows(0.16, r, (x, y, z) => spectacles(piece, pick(r, ["tv_plastic", "leather_brown", "gold", "cloth_red", "cloth_white"]), x, y + 0.01, z, [0, 1, 0]))
        : trade === "peluches" ? rows(0.24, r, (x, y, z) => plush(piece, pick(r, ["food_bun", "cloth_pink", "cloth_sky", "rest_purple", "cloth_yellow", "cloth_white"]), x, y, z, 0.09 + r() * 0.03, r() - 0.5))
          : (x0: number, x1: number, y: number, z0: number, z1: number) => {
            fine(piece, "velvet", softBox(x0, x1, y, y + 0.015, z0, z1, { r: 0.01, e: 0.006, steps: 1, corner: 2 }));
            rows(0.11, r, (x, yy, z) => fine(piece, r() < 0.5 ? "gold" : "chrome", orient(lathe(0, 0, [[0.011, 0], [0.014, 0], [0.014, 0.004], [0.011, 0.004]], 6), [0, 0, 1], [x, yy + 0.014, z])))(x0, x1, y + 0.015, z0, z1);
          }
  );
}

function hallKiosk(trade: KioskTrade): Piece {
  const piece: Piece = { parts: {}, collider: { hx: KK.hx, hz: KK.hz, h: KK.tower + 0.3 }, radius: 1.8, refine: 0.6, farError: 0.05, coarse: {}, lod: 0.5 };
  const r = rng(strHash(trade) + 5);
  const stock = kioskStock(piece, trade, r);
  kioskRing(piece, stock, true);
  if (trade === "lentes") {
    // a spinner stand of sunglasses at the front corner
    // a spinner of sunglasses standing on the front counter
    const [sx, sz, y0] = [1.05, 0.72, KK.h];
    part(piece, "steel", lathe(sx, sz, [[0, y0], [0.12, y0], [0.12, y0 + 0.012], [0.015, y0 + 0.03], [0.012, y0 + 0.62], [0, y0 + 0.63]], 14));
    for (let y = y0 + 0.15; y < y0 + 0.6; y += 0.11) for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + y * 3; spectacles(piece, pick(r, ["tv_plastic", "leather_brown", "gold"]), sx + Math.cos(a) * 0.07, y, sz + Math.sin(a) * 0.07, [Math.cos(a), 0, Math.sin(a)]); }
  }
  if (trade === "peluches") for (let k = 0; k < 7; k++) plush(piece, pick(r, ["food_bun", "cloth_pink", "rest_purple", "cloth_sky"]), -1.2 + k * 0.4, KK.h, 0.72, 0.12 + r() * 0.05, (r() - 0.5) * 0.6);
  return piece;
}

// The small kiosks along Atrium A's north edge (asked by Augusto, 2026-12-29; hall_kiosks-first-floor): 2 m by 1.2 m,
// the same aluminium and glass cases as the hall kiosks in an L (a long counter on the front, a short one at one end)
// with one glass tower at the back and the vendor's gap beside it, chained shut for the night with a padlock. A printed
// board over it all carries the name (./atrium-floor-art.mts). Its front faces +x, its width along z.
const MK = { hx: 0.6, hz: 1.0, h: 1.0, tower: 1.85, board: 0.3 };

function miniKiosk(trade: KioskTrade): Piece {
  const { hx, hz, h, tower, board } = MK;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: tower + board + 0.02 }, radius: 1.25, refine: 0.6, farError: 0.05, coarse: {}, lod: 0.5 };
  const r = rng(strHash(trade) + 29);
  const stock = kioskStock(piece, trade, r);
  const d = 0.5; // a counter's depth
  glassCase(piece, hx - d, hx, -hz, hz, h, [0.55], stock, "alu", "shop_glass"); // the front
  glassCase(piece, -hx, hx - d - 0.02, -hz, -hz + d, h, [0.55], stock, "alu", "shop_glass"); // the end
  const [t0, t1] = [-hx, -hx + 0.5]; // the tower, at the back corner
  glassCase(piece, t0, t1, hz - 0.55, hz, tower, [0.55, 0.95, 1.35], stock);
  // the board: on the tower's top and on a post standing on the end counter, a printed face toward the front
  const [bx, bt] = [(t0 + t1) / 2, 0.025];
  part(piece, "alu", softBox(bx - 0.012, bx + 0.012, h, tower, -hz + 0.22, -hz + 0.25, { r: 0.006, e: 0.004, steps: 1, corner: 2 })); // the post
  part(piece, "alu", softBox(bx - 0.04, bx + 0.04, h, h + 0.012, -hz + 0.19, -hz + 0.28, TINY)); // its foot plate
  for (const z of [-hz + 0.205, -hz + 0.265]) fine(piece, "chrome", oriented(boltHead(0.004, false), [0, 1, 0], [bx, h + 0.012, z]));
  part(piece, "tv_plastic", softBox(bx - bt, bx + bt, tower, tower + board, -hz + 0.02, hz, { r: 0.012, e: 0.008, steps: 2, corner: 2 })); // the box
  part(piece, "alu", softBox(bx + bt - 0.004, bx + bt + 0.006, tower + board - 0.025, tower + board, -hz + 0.02, hz, TINY)); // a trim along its top
  picture(piece, "pic_header", miniHeaderSvg(trade), bx + bt + 0.002, [{ y0: tower + 0.02, y1: tower + board - 0.03, z0: -hz + 0.05, z1: hz - 0.03 }]);
  // the vendor's gap, chained shut: a chain sagging from the tower to the end counter, a padlock hanging off it
  const [gz0, gz1, gy] = [-hz + d + 0.01, hz - 0.56, 0.86];
  const chain: V3[] = [];
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    chain.push([-hx - 0.01, gy - 0.12 * Math.sin(Math.PI * t), gz0 + (gz1 - gz0) * t]);
  }
  fine(piece, "chrome", tubePath(chain, 0.005, 0.005, 5, 3));
  for (const z of [gz0, gz1]) fine(piece, "chrome", oriented(lathe(0, 0, [[0.008, 0], [0.012, 0], [0.012, 0.012], [0.008, 0.012]], 8), [1, 0, 0], [-hx - 0.012, gy, z])); // the eyes it hangs from
  const lz = (gz0 + gz1) / 2;
  part(piece, "gold", softBox(-hx - 0.03, -hx + 0.0, gy - 0.2, gy - 0.155, lz - 0.022, lz + 0.022, { r: 0.006, e: 0.004, steps: 1, corner: 2 })); // the padlock's body
  fine(piece, "chrome", tubePath([[-hx - 0.015, gy - 0.157, lz - 0.014], [-hx - 0.015, gy - 0.13, lz - 0.012], [-hx - 0.015, gy - 0.12, lz], [-hx - 0.015, gy - 0.13, lz + 0.012], [-hx - 0.015, gy - 0.157, lz + 0.014]], 0.0035, 0.0035, 5, 3)); // its shackle
  // inside: the vendor's stool, a power strip trailing to a floor box, trays left on the front counter
  part(piece, "chrome", lathe(-0.2, 0.1, [[0, 0.012], [0.18, 0.012], [0.18, 0.02], [0.03, 0.04], [0.025, 0.6], [0.16, 0.6], [0.16, 0.66], [0, 0.67]], 14));
  fine(piece, "tv_plastic", tubePath([[t1 - 0.05, 0.013, hz - 0.5], [-0.1, 0.013, 0.2], [-0.35, 0.013, -0.3]], 0.006, 0.006, 5, 4));
  fine(piece, "tv_plastic", softBox(-0.42, -0.3, 0.004, 0.04, -0.36, -0.3, TINY));
  for (let z = -hz + 0.25; z < hz - 0.2; z += 0.5) fine(piece, "shop_paint", softBox(hx - 0.4, hx - 0.1, h, h + 0.02, z - 0.12, z + 0.12, TINY));
  if (trade === "lentes") {
    // a spinner of sunglasses on the front counter
    const [sx, sz, y0] = [hx - 0.25, hz - 0.3, h];
    part(piece, "steel", lathe(sx, sz, [[0, y0], [0.12, y0], [0.12, y0 + 0.012], [0.015, y0 + 0.03], [0.012, y0 + 0.62], [0, y0 + 0.63]], 14));
    for (let y = y0 + 0.15; y < y0 + 0.6; y += 0.11) for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + y * 3; spectacles(piece, pick(r, ["tv_plastic", "leather_brown", "gold"]), sx + Math.cos(a) * 0.07, y, sz + Math.sin(a) * 0.07, [Math.cos(a), 0, Math.sin(a)]); }
  }
  if (trade === "peluches") for (let k = 0; k < 4; k++) plush(piece, pick(r, ["food_bun", "cloth_pink", "rest_purple", "cloth_sky"]), hx - 0.25, h, -hz + 0.3 + k * 0.45, 0.12 + r() * 0.05, (r() - 0.5) * 0.6);
  return piece;
}

/** A kiosk shut for the night: the same counters and towers, sheets thrown over them and tied with cord. */
function hallKioskCovered(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: KK.hx, hz: KK.hz, h: KK.tower + 0.3 }, radius: 1.8, refine: 0.6, farError: 0.05, coarse: {} };
  kioskRing(piece, () => {}, false);
  const r = rng(77);
  // a sheet: a grid laid over a box (the counter or tower) and hanging down its sides in folds
  const drape = (x0: number, x1: number, z0: number, z1: number, h: number, m: string, hang: number) => {
    const nx = 14;
    const nz = 10;
    const grid: V3[][] = [];
    const over = 0.25 + hang;
    for (let j = 0; j <= nz; j++) {
      const rowPts: V3[] = [];
      for (let i = 0; i <= nx; i++) {
        const u = i / nx;
        const v = j / nz;
        let x = x0 - over + u * (x1 - x0 + 2 * over);
        let z = z0 - over + v * (z1 - z0 + 2 * over);
        // over the edge: what lies past the box hangs down; folds ripple where it hangs
        const ox = Math.max(0, x0 - x, x - x1);
        const oz = Math.max(0, z0 - z, z - z1);
        const o = Math.hypot(ox, oz);
        x = Math.min(Math.max(x, x0 - 0.04), x1 + 0.04); // clear of the counters' frames
        z = Math.min(Math.max(z, z0 - 0.04), z1 + 0.04);
        const fold = o > 0 ? Math.sin(u * 37 + v * 23) * 0.025 + (r() - 0.5) * 0.01 : 0;
        const y = h + 0.025 + (o > 0 ? -o * 1.6 : Math.sin(u * 9) * 0.01 + Math.sin(v * 7) * 0.008);
        rowPts.push([x + (x <= x0 ? -fold : x >= x1 ? fold : 0), Math.max(0.05, y), z + (z <= z0 ? -fold : z >= z1 ? fold : 0)]);
      }
      grid.push(rowPts);
    }
    part(piece, m, plate(grid, 0.004));
  };
  const { hx, hz, h, tower } = KK;
  drape(-hx, hx, hz - 0.55, hz, h, "sheet_white", 0.6);
  drape(-hx, -hx + 0.55, -hz, hz - 0.57, h, "sheet_blue", 0.6);
  drape(hx - 0.55, hx, -hz + 0.7, hz - 0.57, h, "sheet_white", 0.6);
  drape(-hx + 0.57, -hx + 1.17, -hz, -hz + 0.6, tower + 0.3, "sheet_blue", 1.2);
  drape(0.4, 1.0, -hz, -hz + 0.6, tower, "sheet_white", 1.2);
  for (const x of [-1.0, 0.0, 1.0]) fine(piece, "cloth_khaki", tubePath([[x, h + 0.03, hz + 0.02], [x, h - 0.2, hz + 0.05], [x + 0.05, h - 0.5, hz + 0.04]], 0.005, 0.005, 5, 3)); // the cord
  return piece;
}

/** A disc hung from a hall's 3.5 m ceiling over the kiosks (the food court's, lower and smaller). */
const hallDisc = (style: DiscStyle) => ceilingDisc(style, 3.5, 0.78);

// The wood kiosk by the W2 N elevators (hall_elevator-bank-and-wood-kiosk; docs/floorplans: w2n_wood_kiosk, x 33 to 36,
// y 147 to 153 on every floor, facing the west hall): a 90s jeweller's booth in varnished mahogany. A base of raised
// panels, glass above in wood mullions with its front corners cut at 45 degrees, a cream cornice band with a gilt
// cartouche, the shelves inside with what was left in it. Its front faces local -x (plan west), its back against the
// shop block; built on its box (3 m by 6 m), an "islands" entry with top 3.0 (the blockout walls the rest).
function woodKiosk(): Piece {
  const [hx, hz] = [1.5, 3.0];
  const top = 3.0;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: top }, radius: hz, front: true, refine: 0.6, farError: 0.05, coarse: {}, island: { sides: [[]], reach: 0 } };
  const r = rng(91);
  const fx = -hx + 0.05; // the front's face
  const cut = 0.55; // the chamfer at the front corners
  const baseH = 0.85;
  const cH = 2.45; // the cornice's foot
  // the plan outline, front corners chamfered, walking round from the back at -z to the back at +z
  const outline: [number, number][] = [[hx, -hz], [fx + cut, -hz], [fx, -hz + cut], [fx, hz - cut], [fx + cut, hz], [hx, hz]];
  part(piece, "store_floor", softBox(fx, hx, 0, 0.012, -hz + 0.001, hz - 0.001, TINY));
  for (let k = 0; k < outline.length - 1; k++) {
    const [[ax, az], [bx, bz]] = [outline[k], outline[k + 1]];
    const len = Math.hypot(bx - ax, bz - az);
    // each wall is built along local z from 0 to len, its face at x = 0 looking out along -x, its body behind (+x)
    const yaw = Math.atan2((bx - ax) / len, (bz - az) / len);
    const at = (g: Geo) => placed(g, yaw, ax, 0, az);
    part(piece, "wood_dark", at(softBox(-0.03, 0.06, 0.012, 0.1, -0.01, len + 0.01, SMALL))); // the plinth
    part(piece, "wood_dark", at(softBox(0, 0.06, 0.1, baseH, 0, len, { r: 0.004, e: 0.004, steps: 1, corner: 1 })));
    const n = Math.max(1, Math.round(len / 0.9));
    for (let j = 0; j < n; j++) {
      const [p0, p1] = [(len * j) / n + 0.08, (len * (j + 1)) / n - 0.08];
      const [cy, hy] = [(0.18 + baseH - 0.08) / 2, (baseH - 0.26) / 2];
      fine(piece, "wood_dark", at(sweep(rectPath([0, cy, (p0 + p1) / 2], [0, 1, 0], [0, 0, 1], hy, (p1 - p0) / 2, 0.02, 2), [-1, 0, 0], [[0, 0.014], [0.008, 0.01], [0.012, 0.003], [0.012, -0.004], [0, -0.01]])));
      part(piece, "wood_dark", at(softBox(-0.012, 0, cy - hy + 0.05, cy + hy - 0.05, p0 + 0.05, p1 - 0.05, { r: 0.02, e: 0.008, steps: 2, corner: 2 }))); // the raised field
    }
    part(piece, "wood_dark", at(softBox(-0.03, 0.08, baseH, baseH + 0.06, -0.01, len + 0.01, { r: 0.01, e: 0.015, steps: 2, corner: 2 }))); // the counter rail
    const m = Math.max(1, Math.round(len / 0.75));
    for (let j = 0; j <= m; j++) { const p = (len * j) / m; part(piece, "wood_dark", at(softBox(0, 0.06, baseH + 0.06, cH, Math.max(0, p - 0.035), Math.min(len, p + 0.035), FRAME))); }
    part(piece, "shop_glass", at(softBox(0.026, 0.034, baseH + 0.06, cH - 0.06, 0.02, len - 0.02, { r: 0.002, e: 0.002, steps: 1, corner: 1 })));
    part(piece, "wood_dark", at(softBox(-0.01, 0.07, cH - 0.08, cH, -0.01, len + 0.01, FRAME)));
    // the cornice band: cream, a moulded foot and crown
    part(piece, "cream", at(softBox(-0.02, 0.08, cH, top - 0.06, -0.02, len + 0.02, { r: 0.006, e: 0.006, steps: 1, corner: 1 })));
    part(piece, "cream", at(run([[-0.02, cH], [-0.04, cH + 0.015], [-0.05, cH + 0.05], [-0.035, cH + 0.075], [-0.02, cH + 0.08]], -0.02, len + 0.02, [0.03, cH + 0.04])));
    part(piece, "cream", at(run([[-0.02, top - 0.06], [-0.045, top - 0.05], [-0.065, top - 0.03], [-0.075, top - 0.005], [-0.02, top]], -0.02, len + 0.02, [0.03, top - 0.03])));
  }
  // the cartouche in the middle of the front's cornice: a gilt oval with scrolls either side
  const cy = (cH + top) / 2;
  fine(piece, "gold", orient(warped(lathe(0, 0, [[0, 0], [0.16, 0], [0.17, 0.01], [0.15, 0.025], [0, 0.03]], 20), ([x, y, z]) => [x * 0.75, y, z * 1.6]), [-1, 0, 0], [fx - 0.02, cy, 0]));
  for (const s of [-1, 1]) fine(piece, "gold", tubePath([[fx - 0.025, cy, s * 0.26], [fx - 0.03, cy + 0.1, s * 0.34], [fx - 0.03, cy + 0.03, s * 0.44], [fx - 0.025, cy - 0.07, s * 0.38], [fx - 0.025, cy - 0.03, s * 0.31]], 0.012, 0.006, 6, 3));
  // the roof, the back panel against the block, the shelves inside with clocks and boxes, the counter and its till
  part(piece, "cream", softBox(fx, hx, top - 0.06, top, -hz + 0.02, hz - 0.02, TINY));
  part(piece, "wood_dark", softBox(hx - 0.04, hx, 0.012, top - 0.06, -hz + 0.02, hz - 0.02, TINY));
  for (const y of [1.3, 1.75, 2.15]) {
    part(piece, "shop_glass", softBox(hx - 0.45, hx - 0.04, y - 0.008, y, -hz + 0.2, hz - 0.2, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
    for (let z = -hz + 0.3; z < hz - 0.3; z += 0.22) if (r() > 0.3) {
      if (r() < 0.4) {
        fine(piece, "gold", orient(lathe(0, 0, [[0, 0], [0.06, 0], [0.065, 0.01], [0, 0.015]], 14), [-1, 0, 0], [hx - 0.2, y + 0.07, z]));
        fine(piece, "store_wall", orient(lathe(0, 0, [[0, 0.012], [0.055, 0.012], [0, 0.016]], 14), [-1, 0, 0], [hx - 0.2, y + 0.07, z]));
      } else item(piece, pick(r, ["velvet", "wood_dark", "sign"]), hx - 0.3, hx - 0.12, y, y + 0.05 + r() * 0.08, z - 0.07, z + 0.07);
    }
  }
  part(piece, "wood_dark", softBox(fx + 0.1, fx + 0.6, 0.012, 0.95, -hz + 0.7, hz - 0.7, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  till(piece, fx + 0.35, 0.95, 1.6);
  fine(piece, "neon_off", tubePath([[fx + 0.08, 2.1, -0.9], [fx + 0.08, 2.25, -0.9], [fx + 0.08, 2.25, -0.4], [fx + 0.08, 2.1, -0.4], [fx + 0.08, 2.1, -0.9]], 0.007, 0.007, 6, 1)); // an "abierto" sign, off
  return piece;
}

// The kiosk between the two folding doors of the main entrance (entrance_kiosk-and-folding-glass-wall; floor 1): a
// "multitienda" of glass cabinets packed with boxed electronics and toys, its base magenta with a lattice of crossed
// slats, pink rounded posts at the corners and between the panes, a magenta cornice on top with its sign on two faces.
// Shut: everything stays behind the glass. 3.1 m square, set corner-on to the diagonal front between the doors' bays
// (ENTRANCE_KIOSK in src/engine/shutters-geom.ts: the shutters run round its two street-side faces, 15 cm behind
// them); an "inWall" place entry facing the lobby with its +x face (the sign is on +x and -z, the two lobby faces).
function multitienda(): Piece {
  const H = 1.55;
  const top = 3.0;
  const piece: Piece = { parts: {}, collider: { hx: H, hz: H, h: top }, radius: H * 1.4, front: true, refine: 0.6, farError: 0.05, coarse: {} };
  const r = rng(123);
  const baseH = 0.62;
  const cH = 2.55;
  part(piece, "store_floor", softBox(-H, H, 0, 0.012, -H, H, TINY));
  part(piece, "magenta", softBox(-H + 0.1, H - 0.1, top - 0.06, top, -H + 0.1, H - 0.1, TINY)); // the roof
  for (let k = 0; k < 4; k++) {
    const yaw = (k * Math.PI) / 2;
    const at = (g: Geo) => placed(g, yaw, 0, 0, 0);
    const f = H - 0.02; // this side's face, along local +x
    part(piece, "magenta", at(softBox(f - 0.12, f, 0.012, baseH, -H + 0.08, H - 0.08, SMALL)));
    part(piece, "magenta", at(softBox(f - 0.13, f + 0.03, baseH - 0.06, baseH, -H + 0.06, H - 0.06, { r: 0.015, e: 0.02, steps: 2, corner: 2 }))); // a rounded sill
    const pane = (2 * H - 0.3) / 3; // three lattice panels a side
    for (let j = 0; j < 3; j++) {
      const [z0, z1] = [-H + 0.15 + j * pane, -H + 0.15 + (j + 1) * pane - 0.08];
      fine(piece, "magenta", at(sweep(rectPath([f, 0.33, (z0 + z1) / 2], [0, 1, 0], [0, 0, 1], 0.22, (z1 - z0) / 2, 0.01, 1), [1, 0, 0], [[0, 0.014], [0.014, 0.01], [0.014, -0.01], [0, -0.014]])));
      fine(piece, "magenta", at(tubePath([[f + 0.008, 0.14, z0 + 0.03], [f + 0.008, 0.52, z1 - 0.03]], 0.014, 0.014, 4, 1)));
      fine(piece, "magenta", at(tubePath([[f + 0.008, 0.52, z0 + 0.03], [f + 0.008, 0.14, z1 - 0.03]], 0.014, 0.014, 4, 1)));
    }
    // the glass above it, pink posts and rails, three shelves of stock behind
    part(piece, "shop_glass", at(softBox(f - 0.09, f - 0.08, baseH, cH - 0.05, -H + 0.12, H - 0.12, { r: 0.002, e: 0.002, steps: 1, corner: 1 })));
    for (const z of [-pane / 2, pane / 2]) part(piece, "pink_paint", at(lathe(f - 0.07, z, [[0, baseH], [0.035, baseH], [0.035, cH], [0, cH]], 10)));
    for (const y of [1.15, 1.6, 2.05]) part(piece, "pink_paint", at(softBox(f - 0.12, f - 0.04, y - 0.025, y + 0.025, -H + 0.12, H - 0.12, { r: 0.02, e: 0.02, steps: 2, corner: 2 })));
    for (const y of [baseH + 0.02, 1.17, 1.62, 2.07]) for (let z = -H + 0.2; z < H - 0.3; ) {
      const w = 0.12 + r() * 0.16;
      if (r() > 0.12) fine(piece, pick(r, BOXES), at(softBox(f - 0.5, f - 0.13, y, y + 0.1 + r() * 0.3, z, Math.min(H - 0.2, z + w - 0.01), STOCK))); // this side's
      z += w;
    }
    // the cornice: magenta, a moulded crown, a pink bead at its foot; the corner post, rounded, pink
    part(piece, "magenta", at(softBox(f - 0.1, f + 0.06, cH, top - 0.08, -H - 0.04, H + 0.04, { r: 0.008, e: 0.008, steps: 1, corner: 1 })));
    part(piece, "magenta", at(run([[f + 0.06, top - 0.08], [f + 0.09, top - 0.07], [f + 0.11, top - 0.04], [f + 0.12, top], [f - 0.1, top]], -H - 0.08, H + 0.08, [f - 0.05, top - 0.04])));
    fine(piece, "pink_paint", at(run(cord(f + 0.06, cH + 0.02, 0.018), -H - 0.04, H + 0.04, [f, cH + 0.02])));
    part(piece, "pink_paint", at(lathe(f - 0.02, H - 0.02, [[0, 0.012], [0.08, 0.012], [0.08, cH], [0, cH]], 14)));
  }
  // the sign on the cornice of the two faces toward the lobby (+x and -z: k = 0, 1)
  const [sx, y0, y1, sw] = [H + 0.042, cH + 0.05, top - 0.1, 1.2];
  for (const k of [0, 1]) {
    const yaw = (k * Math.PI) / 2;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const rot = ([x, y, z]: V3): V3 => [x * c + z * s, y, -x * s + z * c];
    pictureQuad(piece, "pic_sign", multitiendaSvg(), [rot([sx, y1, sw / 2]), rot([sx, y1, -sw / 2]), rot([sx, y0, -sw / 2]), rot([sx, y0, sw / 2])], rot([1, 0, 0]));
  }
  return piece;
}

// ---- floor 3's candy and toy coin machines ---------------------------------------------------------------------------
// The two blocks south of Atrium A on floor 3 (south_shop_1 and south_shop_3, x 51 to 60 and 69 to 78, y 36 to 45) are
// open floor with coin machines on it (photo stairs_southern-to-foodcourt, looking north from the food court stairs):
// pink claw cabinets printed with stars and a cartoon face, LED strips up their front posts, a lightbox header; a
// rainbow-headed claw; white double mini claws with small score screens, full of candy; a red coin changer with a ring
// of bulbs; the orange "para jugar tenemos reglas" banner. Added to them: a tower of capsule-toy machines and a stand
// of globe gumball machines (the "candy" of the plan). Their art is in ./arcade.mts. All are free-standing, front +x,
// placed back to back in a row down each block by "place" entries (beside: they touch). At night they are off: only
// each coin mechanism's red standby LED is lit.

const AM = { r: 0.03, e: 0.02, steps: 3, corner: 3 }; // a molded cabinet's edges
const AT = { r: 0.01, e: 0.007, steps: 2, corner: 2 }; // trim, posts, rails
const AS = { r: 0.004, e: 0.003, steps: 1, corner: 2 }; // small plates and bezels
/** Only in the far version (a piece with `coarse`): what stands in for fine detail seen from afar (a heap for the plush). */
const farOnly = (piece: Piece, m: string, g: Geo) => addTo((piece.coarse![m] ??= new Geo()), g);
/** A dome-head screw on a face with normal n (a light one: the machines carry dozens). */
const screwAt = (piece: Piece, p: V3, n: V3 = [1, 0, 0], size = 0.0035) =>
  fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [size * 1.5, 0], [size * 1.35, size * 0.45], [size * 0.7, size * 0.85], [0, size * 0.95]], 6), n, p));

/** A levelling glide under a cabinet's corner: a rubber pad, a chrome hex foot, the threaded stem. */
function glide(piece: Piece, x: number, z: number) {
  fine(piece, "car_rubber", lathe(x, z, [[0, 0], [0.024, 0], [0.024, 0.006], [0.02, 0.008], [0, 0.008]], 8));
  fine(piece, "chrome", lathe(x, z, [[0, 0.008], [0.02, 0.008], [0.02, 0.018], [0.008, 0.02], [0.007, 0.05], [0, 0.05]], 6));
}

/** A coin mechanism on a face at x (facing +x), centred on (y, z): a chrome plate, the raised slot bezel and its slit,
 *  the reject button, the standby LED (lit all night), four screws. */
function coinMech(piece: Piece, x: number, y: number, z: number, s = 1) {
  const [h, w] = [0.09 * s, 0.05 * s];
  part(piece, "chrome", softBox(x - 0.004, x + 0.006, y - h, y + h, z - w, z + w, { r: 0.01 * s, e: 0.003, steps: 1, corner: 2 }));
  fine(piece, "brushed", softBox(x + 0.004, x + 0.014, y + 0.015 * s, y + 0.065 * s, z - 0.024 * s, z + 0.024 * s, { r: 0.008 * s, e: 0.004, steps: 2, corner: 2 }));
  fine(piece, "display", softBox(x + 0.013, x + 0.0155, y + 0.026 * s, y + 0.054 * s, z - 0.0035, z + 0.0035, { r: 0.0015, e: 0.001, steps: 1, corner: 1 }));
  fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.015 * s, 0], [0.015 * s, 0.005], [0.011 * s, 0.01], [0, 0.011]], 10), [1, 0, 0], [x + 0.006, y - 0.03 * s, z]));
  fine(piece, "led_red", orient(lathe(0, 0, [[0, 0], [0.0042, 0], [0.0042, 0.004], [0.002, 0.0065], [0, 0.007]], 8), [1, 0, 0], [x + 0.006, y - 0.07 * s, z + 0.03 * s]));
  for (const [dy, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) screwAt(piece, [x + 0.006, y + dy * (h - 0.012), z + dz * (w - 0.012)], [1, 0, 0], 0.003);
}

/** A ball-top joystick standing on a deck at height y: the chrome ring, the rubber boot, the shaft, the ball. */
function joystick(piece: Piece, x: number, y: number, z: number, knob: string, s = 1) {
  fine(piece, "chrome", lathe(x, z, [[0, y], [0.036 * s, y], [0.036 * s, y + 0.003], [0.03 * s, y + 0.006], [0, y + 0.006]], 12));
  part(piece, "tv_plastic", lathe(x, z, [[0, y + 0.004], [0.024 * s, y + 0.004], [0.02 * s, y + 0.014 * s], [0.009 * s, y + 0.03 * s], [0, y + 0.03 * s]], 8));
  fine(piece, "chrome", lathe(x, z, [[0, y + 0.02 * s], [0.0055 * s, y + 0.02 * s], [0.0055 * s, y + 0.088 * s], [0, y + 0.088 * s]], 8));
  part(piece, knob, ball(x, y + 0.104 * s, z, 0.02 * s, 10));
}

/** A round arcade push button on a deck at height y: a black bezel and the coloured dome. */
function pushButton(piece: Piece, x: number, y: number, z: number, m: string, r = 0.03) {
  part(piece, "tv_plastic", lathe(x, z, [[0, y], [r + 0.009, y], [r + 0.009, y + 0.005], [r + 0.003, y + 0.009], [0, y + 0.009]], 12));
  fine(piece, m, lathe(x, z, [[0, y + 0.007], [r, y + 0.007], [r, y + 0.014], [r * 0.75, y + 0.021], [0, y + 0.023]], 12));
}

/** A cylinder key lock in a face at x (facing +x): the chrome face, the keyway. */
function keyLock(piece: Piece, x: number, y: number, z: number) {
  fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.013, 0], [0.013, 0.004], [0.011, 0.008], [0, 0.009]], 12), [1, 0, 0], [x, y, z]));
  fine(piece, "display", softBox(x + 0.0085, x + 0.0095, y - 0.006, y + 0.006, z - 0.0013, z + 0.0013, { r: 0.0006, e: 0.0004, steps: 1, corner: 1 }));
}

/** The prize door in a face at x (facing +x): a black bezel, the dark chute behind, a smoked flap hung from the top
 *  edge on two chrome pins, pushed in a little. */
function prizeDoor(piece: Piece, x: number, y0: number, y1: number, z0: number, z1: number) {
  part(piece, "tv_plastic", softBox(x - 0.01, x + 0.016, y0, y1, z0, z1, { r: 0.018, e: 0.006, steps: 2, corner: 3 }));
  fine(piece, "interior", softBox(x + 0.012, x + 0.0175, y0 + 0.02, y1 - 0.02, z0 + 0.02, z1 - 0.02, { r: 0.01, e: 0.001, steps: 1, corner: 2 }));
  fine(piece, "display", leanZ(softBox(x + 0.004, x + 0.01, y0 + 0.025, y1 - 0.022, z0 + 0.024, z1 - 0.024, { r: 0.008, e: 0.002, steps: 1, corner: 2 }), 0.12, x + 0.01, y1 - 0.022));
  for (const z of [z0 + 0.03, z1 - 0.03]) fine(piece, "chrome", tubePath([[x + 0.012, y1 - 0.022, z - 0.012], [x + 0.012, y1 - 0.022, z + 0.012]], 0.004, 0.004, 6, 1));
}

/** A vertical LED strip on a post's front face, off: a milky diffuser in a thin alu channel. */
function ledStrip(piece: Piece, x: number, y0: number, y1: number, z: number) {
  fine(piece, "alu", softBox(x - 0.004, x + 0.003, y0, y1, z - 0.009, z + 0.009, { r: 0.003, e: 0.002, steps: 1, corner: 1 }));
  part(piece, "led_strip", tubePath([[x + 0.003, y0 + 0.005, z], [x + 0.003, y1 - 0.005, z]], 0.0065, 0.0065, 6, 1));
}

/** The claw on its cord, the hub's top at y: a black motor cap, the chrome cup, three prongs curling in. */
function clawHead(piece: Piece, x: number, y: number, z: number, s = 1) {
  part(piece, "tv_plastic", lathe(x, z, [[0, y - 0.05 * s], [0.028 * s, y - 0.05 * s], [0.03 * s, y - 0.012 * s], [0.014 * s, y], [0, y]], 10));
  part(piece, "chrome", lathe(x, z, [[0, y - 0.1 * s], [0.012 * s, y - 0.1 * s], [0.03 * s, y - 0.072 * s], [0.031 * s, y - 0.05 * s], [0, y - 0.05 * s]], 10));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4;
    const at = (r: number, dy: number): V3 => [x + Math.cos(a) * r * s, y + dy * s, z + Math.sin(a) * r * s];
    fine(piece, "chrome", tubePath([at(0.022, -0.09), at(0.056, -0.13), at(0.062, -0.19), at(0.034, -0.228)], 0.0045 * s, 0.003 * s, 6, 4));
    fine(piece, "chrome", orient(boltHead(0.004 * s, false), [Math.cos(a), 0, Math.sin(a)], at(0.026, -0.092))); // the prong's pivot
  }
}

/** The gantry under a glass box's lid at height y: rails along x at z0 and z1, the bridge across at cx, the carriage at
 *  cz, the cord and the claw hanging `drop` below it. */
function gantry(piece: Piece, x0: number, x1: number, z0: number, z1: number, y: number, cx: number, cz: number, drop: number, s = 1) {
  for (const z of [z0, z1]) part(piece, "alu", softBox(x0, x1, y - 0.022, y, z - 0.012, z + 0.012, AT));
  part(piece, "alu", softBox(cx - 0.016, cx + 0.016, y - 0.04, y - 0.018, z0 - 0.008, z1 + 0.008, AT));
  part(piece, "tv_plastic", softBox(cx - 0.042 * s, cx + 0.042 * s, y - 0.085 * s, y - 0.025, cz - 0.048 * s, cz + 0.048 * s, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
  for (const dz of [-1, 1]) fine(piece, "chrome", orient(boltHead(0.004, false), [1, 0, 0], [cx + 0.042 * s, y - 0.055 * s, cz + dz * 0.03 * s]));
  const top = y - 0.085 * s;
  fine(piece, "cloth_black", tubePath([[cx, top, cz], [cx, top - drop, cz]], 0.0022, 0.0022, 5, 1));
  clawHead(piece, cx, top - drop, cz, s);
}

/** A clear acrylic prize chute standing on a glass box's floor at y: four walls on an alu rim, the dark hole. */
function prizeChute(piece: Piece, x0: number, x1: number, z0: number, z1: number, y: number, h: number) {
  const t = 0.006;
  part(piece, "shop_glass", softBox(x0, x1, y, y + h, z0, z0 + t, AS));
  part(piece, "shop_glass", softBox(x0, x1, y, y + h, z1 - t, z1, AS));
  part(piece, "shop_glass", softBox(x0, x0 + t, y, y + h, z0 + t, z1 - t, AS));
  part(piece, "shop_glass", softBox(x1 - t, x1, y, y + h * 0.6, z0 + t, z1 - t, AS)); // lower on the front, so the prize shows going in
  fine(piece, "alu", band((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 0.006, [[0.004, y + h - 0.004], [0.006, y + h - 0.002], [0.006, y + h + 0.004], [0.002, y + h + 0.006]], 2));
  fine(piece, "display", softBox(x0 + t, x1 - t, y - 0.003, y + 0.003, z0 + t, z1 - t, AS));
}

/** The glass case on a cabinet: corner posts, panes in their channels, the mirror at the back, top and bottom rails, the
 *  lit tube under the lid (off), screws at the posts' heads. */
function glassCase3(piece: Piece, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, post: string) {
  const p = 0.046;
  for (const x of [x0, x1 - p]) for (const z of [z0, z1 - p]) part(piece, post, softBox(x, x + p, y0, y1, z, z + p, { r: 0.014, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "shop_glass", softBox(x1 - 0.03, x1 - 0.023, y0 + 0.02, y1 - 0.02, z0 + p - 0.006, z1 - p + 0.006, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  for (const z of [z0 + 0.02, z1 - 0.027]) part(piece, "shop_glass", softBox(x0 + p - 0.006, x1 - p + 0.006, y0 + 0.02, y1 - 0.02, z, z + 0.007, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  part(piece, "mirror", softBox(x0 + 0.012, x0 + 0.02, y0 + 0.01, y1 - 0.01, z0 + p - 0.004, z1 - p + 0.004, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
  for (const y of [y0, y1 - 0.028]) {
    part(piece, post, softBox(x1 - p, x1, y, y + 0.028, z0 + p - 0.002, z1 - p + 0.002, AT));
    for (const z of [z0, z1 - p]) part(piece, post, softBox(x0 + p - 0.002, x1 - p + 0.002, y, y + 0.028, z, z + p, AT));
  }
  fine(piece, "led_strip", tubePath([[x1 - 0.06, y1 - 0.05, z0 + p + 0.02], [x1 - 0.06, y1 - 0.05, z1 - p - 0.02]], 0.01, 0.01, 8, 1));
  for (const z of [z0 + p / 2, z1 - p / 2]) for (const y of [y0 + 0.014, y1 - 0.014]) screwAt(piece, [x1 + 0.001, y, z]);
}

/** A plush prize lying tumbled at (x, y, z): the shop's plush (body, head, ears, feet, muzzle, eyes), leaned over by
 *  `tilt` about its own z, then turned by yaw. */
function prize(piece: Piece, m: string, x: number, y: number, z: number, s: number, yaw: number, tilt: number) {
  const T = (g: Geo) => placed(leanZ(g, tilt, 0, s * 0.5), yaw, x, y, z);
  const g = ball(0, s * 0.42, 0, s * 0.42, 7);
  addTo(g, ball(0.02 * s, s * 1.05, 0, s * 0.34, 6));
  for (const e of [-1, 1]) addTo(g, ball(0, s * 1.36, e * s * 0.22, s * 0.12, 4));
  for (const e of [-1, 1]) addTo(g, ball(0.18 * s, s * 0.12, e * s * 0.2, s * 0.14, 4));
  fine(piece, m, T(g));
  fine(piece, "food_cream", T(ball(0.3 * s, s * 0.98, 0, s * 0.12, 4)));
  for (const e of [-1, 1]) fine(piece, "tv_plastic", T(ball(0.3 * s, s * 1.12, e * s * 0.12, s * 0.035, 4)));
}

/** Plush prizes heaped on a glass box's floor at y: a bed of soft lumps in their colours, prizes tumbled over it in
 *  two layers, the heap rising toward the back; `skip` keeps the chute clear. The far version keeps only the bed. */
function plushHeap(piece: Piece, x0: number, x1: number, z0: number, z1: number, y: number, seed: number, skip: (x: number, z: number) => boolean) {
  const r = rng(seed);
  const colors = ["cloth_pink", "cloth_sky", "cloth_white", "cloth_yellow", "food_bun", "rest_purple", "candy_green", "cloth_pink", "candy_white"];
  const rise = (x: number) => ((x1 - x) / (x1 - x0)) * 0.09; // deeper at the back
  // a round lump, unit size: a smooth sphere (the plain ball's five rings read as rocks at this size)
  const lump = lathe(0, 0, Array.from({ length: 8 }, (_, k): [number, number] => { const a = -Math.PI / 2 + (k / 7) * Math.PI; return [Math.max(0, Math.cos(a)), Math.sin(a)]; }), 10);
  for (let x = x0 + 0.065; x < x1 - 0.03; x += 0.13)
    for (let z = z0 + 0.065; z < z1 - 0.03; z += 0.13) {
      if (skip(x, z)) continue;
      part(piece, pick(r, colors), warped(lump, ([px, py, pz]) => [x + px * 0.085, y + 0.03 + rise(x) * 0.7 + py * (0.05 + rise(x) * 0.5), z + pz * 0.085]));
    }
  const step = 0.15;
  for (let layer = 0; layer < 2; layer++)
    for (let x = x0 + step / 2 + layer * step * 0.5; x < x1 - 0.05; x += step)
      for (let z = z0 + step / 2 + layer * step * 0.5; z < z1 - 0.05; z += step) {
        if (skip(x, z) || (layer && r() < 0.45)) continue;
        const s = 0.075 + r() * 0.035;
        const px = x + (r() - 0.5) * 0.05;
        prize(piece, pick(r, colors), px, y + 0.04 + rise(px) + layer * 0.07, z + (r() - 0.5) * 0.05, s, r() * Math.PI * 2, (r() - 0.5) * 1.8);
      }
}

/** Candy heaped in a mini claw's box: wrapped sweets (twisted ends), lollipops, small boxes. */
function candyHeap(piece: Piece, x0: number, x1: number, z0: number, z1: number, y: number, seed: number, skip: (x: number, z: number) => boolean) {
  const r = rng(seed);
  const colors = ["candy_red", "candy_orange", "candy_yellow", "candy_green", "candy_blue", "candy_purple", "candy_white"];
  for (let layer = 0; layer < 2; layer++)
    for (let x = x0 + 0.035 + layer * 0.03; x < x1 - 0.03; x += 0.065)
      for (let z = z0 + 0.035 + layer * 0.03; z < z1 - 0.03; z += 0.065) {
        if (skip(x, z) || (layer && r() < 0.35)) continue;
        const [px, py, pz] = [x + (r() - 0.5) * 0.02, y + 0.012 + layer * 0.022, z + (r() - 0.5) * 0.02];
        const m = pick(r, colors);
        const kind = r();
        if (kind < 0.55) {
          // a wrapped sweet: a pillow with a twist at each end
          const a = r() * Math.PI;
          fine(piece, m, placed(softBox(-0.016, 0.016, -0.009, 0.009, -0.011, 0.011, { r: 0.008, e: 0.007, steps: 1, corner: 1 }), a, px, py, pz));
          for (const e of [-1, 1]) fine(piece, m, placed(lathe(0, 0, [[0.003, -0.006], [0.008, 0], [0.003, 0.006]], 4), a, px + Math.cos(a) * e * 0.02, py, pz - Math.sin(a) * e * 0.02));
        } else if (kind < 0.8) {
          // a lollipop lying down
          const a = r() * Math.PI * 2;
          fine(piece, m, ball(px, py, pz, 0.014, 6));
          fine(piece, "candy_white", tubePath([[px, py - 0.004, pz], [px + Math.cos(a) * 0.06, py - 0.008, pz + Math.sin(a) * 0.06]], 0.0025, 0.0025, 4, 1));
        } else fine(piece, m, placed(softBox(-0.018, 0.018, -0.01, 0.012, -0.012, 0.012, { r: 0.003, e: 0.002, steps: 1, corner: 1 }), r() * Math.PI, px, py, pz)); // a little box
      }
  for (let x = x0 + 0.06; x < x1 - 0.03; x += 0.12) for (let z = z0 + 0.06; z < z1 - 0.03; z += 0.12) if (!skip(x, z)) farOnly(piece, pick(r, colors), softBox(x - 0.06, x + 0.06, y, y + 0.05, z - 0.06, z + 0.06, { r: 0.03, e: 0.02, steps: 1, corner: 2, crown: 0.01 }));
}

/** n points evenly spaced round a closed polyline. */
function evenly(loop: V3[], n: number): V3[] {
  const seg = loop.map((p, i) => Math.hypot(...([0, 1, 2].map((c) => loop[(i + 1) % loop.length][c] - p[c]) as V3)));
  const total = seg.reduce((a, b) => a + b, 0);
  const out: V3[] = [];
  let i = 0;
  let acc = 0;
  for (let k = 0; k < n; k++) {
    const d = (k / n) * total;
    while (acc + seg[i] < d) acc += seg[i++];
    const t = (d - acc) / seg[i];
    const [a, b] = [loop[i], loop[(i + 1) % loop.length]];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  }
  return out;
}

/** A picture on a +x face (the viewer's left is +z). */
const frontPic = (piece: Piece, name: string, doc: string, x: number, y0: number, y1: number, z0: number, z1: number) =>
  pictureQuad(piece, name, doc, [[x, y1, z1], [x, y1, z0], [x, y0, z0], [x, y0, z1]], [1, 0, 0]);
/** The same picture on both sides of a cabinet (z = ±z), each read the right way round from outside. */
function sidePics(piece: Piece, name: string, doc: string, x0: number, x1: number, y0: number, y1: number, z: number) {
  pictureQuad(piece, name, doc, [[x0, y1, z], [x1, y1, z], [x1, y0, z], [x0, y0, z]], [0, 0, 1]);
  pictureQuad(piece, name, doc, [[x1, y1, -z], [x0, y1, -z], [x0, y0, -z], [x1, y0, -z]], [0, 0, -1]);
}
/** A raised bead framing a panel on a +x face at x, centred on (yc, zc). */
const beadFrame = (x: number, yc: number, zc: number, hy: number, hz: number, m = 0.007) =>
  sweep(rectPath([x, yc, zc], [0, 0, 1], [0, 1, 0], hz, hy, 0.015, 3), [1, 0, 0], [[-m, 0], [-m * 0.6, m * 0.7], [0, m], [m * 0.6, m * 0.7], [m, 0]]);
/** The back of a cabinet: the service door's shadow gaps, its lock, a louvred vent and the power cord to the floor. */
function cabinetBack(piece: Piece, x: number, y0: number, y1: number, hz: number) {
  const n: V3 = [-1, 0, 0];
  const g = 0.0025;
  for (const [a, b, c, d] of [[y0, y1, -hz + 0.06, -hz + 0.06 + g], [y0, y1, hz - 0.06 - g, hz - 0.06], [y0, y0 + g, -hz + 0.06, hz - 0.06], [y1 - g, y1, -hz + 0.06, hz - 0.06]])
    fine(piece, "display", softBox(x - 0.002, x + 0.001, a, b, c, d, { r: 0.0008, e: 0.0006, steps: 1, corner: 1 }));
  fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.013, 0], [0.013, 0.004], [0.011, 0.008], [0, 0.009]], 12), n, [x, y1 - 0.08, 0]));
  for (let k = 0; k < 6; k++) fine(piece, "tv_plastic", softBox(x - 0.006, x, y0 + 0.08 + k * 0.03, y0 + 0.095 + k * 0.03, -0.12, 0.12, { r: 0.004, e: 0.003, steps: 1, corner: 1 }));
  fine(piece, "tv_plastic", tubePath([[x - 0.004, y0 + 0.05, hz - 0.12], [x - 0.04, y0 - 0.01, hz - 0.1], [x - 0.07, 0.012, hz - 0.2], [x - 0.12, 0.008, hz - 0.45]], 0.0055, 0.0055, 6, 4));
}

/** A claw machine, 0.82 m wide and 0.94 m deep over its control deck, 2.06 m tall (the photo's pink "Dolly" cabinets,
 *  under our own brands): a molded cabinet printed with its art, the deck with a joystick and a button, the glass case
 *  with its gantry, claw and heap of plush, and the lightbox header. Front +x. */
const CW = { hx: 0.47, hz: 0.41, deck: 0.1, base: 0.92, top: 1.86, H: 2.06 };
function clawMachine(style: ClawStyle): Piece {
  const s = CLAW_STYLES[style];
  const { hx, hz, deck, base, top, H } = CW;
  const fx = hx - deck; // the cabinet's front face
  const bx = -hx; // its back
  const piece: Piece = { parts: {}, collider: { hx, hz: hz + 0.01, h: H }, radius: 0.66, farError: 0.02, coarse: {}, lod: 0.7 };
  // the plinth, recessed, on four glides
  part(piece, "tv_plastic", softBox(bx + 0.03, fx - 0.03, 0.045, 0.1, -hz + 0.03, hz - 0.03, { r: 0.01, e: 0.006, steps: 1, corner: 2 }));
  for (const x of [bx + 0.07, fx - 0.07]) for (const z of [-hz + 0.07, hz - 0.07]) glide(piece, x, z);
  // the lower cabinet: molded, a bead round its top edge in the trim colour
  part(piece, s.cabinet, softBox(bx, fx, 0.1, base, -hz, hz, AM));
  part(piece, s.trim, band((bx + fx) / 2, 0, (fx - bx) / 2, hz, AM.r, cord(0.004, base - 0.012, 0.012, 6), 3));
  part(piece, s.trim, band((bx + fx) / 2, 0, (fx - bx) / 2, hz, AM.r, cord(0.002, 0.115, 0.01, 4), 3)); // and a kick bead at its foot
  // its front: the printed panel in a raised frame; above it the coin mechanism, the cash-box door with its lock, the prize door
  frontPic(piece, "pic_front", clawFrontSvg(style), fx + 0.002, 0.16, 0.56, -0.37, 0.37);
  fine(piece, s.trim, beadFrame(fx, 0.36, 0, 0.21, 0.385));
  coinMech(piece, fx, 0.75, -0.25);
  fine(piece, s.trim, beadFrame(fx, 0.75, -0.02, 0.12, 0.1, 0.005)); // the cash box door
  keyLock(piece, fx + 0.002, 0.8, -0.02);
  for (const y of [0.66, 0.84]) fine(piece, "chrome", tubePath([[fx + 0.004, y, 0.075], [fx + 0.004, y + 0.03, 0.075]], 0.004, 0.004, 6, 1)); // its hinge
  prizeDoor(piece, fx, 0.62, 0.86, 0.12, 0.36);
  sidePics(piece, "pic_side", clawSideSvg(style), bx + 0.04, fx - 0.04, 0.14, base - 0.03, hz + 0.0015);
  // the control deck, sloping a little toward the player: a rolled chrome edge, the card, a joystick and a button
  const dy = base + 0.07;
  part(piece, s.trim, warped(softBox(fx - 0.06, hx, base - 0.04, dy, -hz + 0.02, hz - 0.02, { r: 0.02, e: 0.015, steps: 3, corner: 3 }), ([x, y, z]) => [x, y - (y > base ? Math.max(0, x - fx) * 0.25 : 0), z]));
  fine(piece, "chrome", tubePath([[hx - 0.004, base - 0.035, -hz + 0.04], [hx - 0.004, base - 0.035, hz - 0.04]], 0.006, 0.006, 8, 1));
  const deckTop = (x: number) => dy - Math.max(0, x - fx) * 0.25 + 0.001;
  pictureQuad(piece, "pic_deck", clawDeckSvg(), [[fx + 0.0, deckTop(fx), 0.09], [fx + 0.0, deckTop(fx), -0.09], [fx + 0.08, deckTop(fx + 0.08), -0.09], [fx + 0.08, deckTop(fx + 0.08), 0.09]], [0.24, 0.97, 0]);
  joystick(piece, fx + 0.045, deckTop(fx + 0.045), 0.24, s.cabinet === "arcade_white" ? "candy_red" : s.trim);
  pushButton(piece, fx + 0.045, deckTop(fx + 0.045), -0.24, "candy_red");
  // the glass case: posts in the trim colour, LED strips up the front pair
  const g0 = dy;
  glassCase3(piece, bx + 0.01, fx - 0.005, g0, top, -hz + 0.01, hz - 0.01, s.trim);
  for (const z of [-hz + 0.033, hz - 0.033]) ledStrip(piece, fx - 0.004, g0 + 0.03, top - 0.03, z);
  // inside: the floor, the chute at the front left, the heap of plush, the gantry and the claw
  part(piece, "interior", softBox(bx + 0.03, fx - 0.03, g0, g0 + 0.012, -hz + 0.04, hz - 0.04, AS));
  const [c0, c1, d0, d1] = [fx - 0.3, fx - 0.045, 0.1, hz - 0.05];
  prizeChute(piece, c0, c1, d0, d1, g0 + 0.012, 0.17);
  plushHeap(piece, bx + 0.04, fx - 0.04, -hz + 0.05, hz - 0.05, g0 + 0.012, strHash(style) + 3, (x, z) => x > c0 - 0.06 && z > d0 - 0.06);
  gantry(piece, bx + 0.05, fx - 0.05, -hz + 0.07, hz - 0.07, top - 0.03, -0.05, -0.08, 0.16);
  // the header: a lightbox in a molded hood, the picture on its face, a chrome bead under it, LED strips along it
  part(piece, s.cabinet, softBox(bx, fx + 0.02, top, H, -hz, hz, { ...AM, crown: 0.012 }));
  fine(piece, s.trim, band((bx + fx + 0.02) / 2, 0, (fx + 0.02 - bx) / 2, hz, AM.r, cord(0.003, top + 0.008, 0.009, 4), 3));
  frontPic(piece, "pic_marquee", clawMarqueeSvg(style), fx + 0.0215, top + 0.03, H - 0.03, -hz + 0.035, hz - 0.035);
  for (const y of [top + 0.022, H - 0.022]) fine(piece, "led_strip", tubePath([[fx + 0.022, y, -hz + 0.04], [fx + 0.022, y, hz - 0.04]], 0.005, 0.005, 6, 1));
  for (const z of [-hz + 0.03, hz - 0.03]) for (const y of [top + 0.04, H - 0.04]) screwAt(piece, [fx + 0.021, y, z]);
  cabinetBack(piece, bx, 0.18, base - 0.05, hz);
  return piece;
}

/** A double mini claw (the photo's white two-player cabinets, small claws over candy, a little score screen over each):
 *  1.04 m wide, 0.68 m deep over its deck, 1.8 m tall. Front +x. */
const CDM = { hx: 0.34, hz: 0.52, deck: 0.08, base: 0.86, top: 1.6, H: 1.8 };
function clawDouble(): Piece {
  const { hx, hz, deck, base, top, H } = CDM;
  const fx = hx - deck;
  const bx = -hx;
  const piece: Piece = { parts: {}, collider: { hx, hz: hz + 0.01, h: H }, radius: 0.66, farError: 0.02, coarse: {}, lod: 0.7 };
  part(piece, "tv_plastic", softBox(bx + 0.03, fx - 0.03, 0.045, 0.1, -hz + 0.03, hz - 0.03, { r: 0.01, e: 0.006, steps: 1, corner: 2 }));
  for (const x of [bx + 0.06, fx - 0.06]) for (const z of [-hz + 0.07, 0, hz - 0.07]) glide(piece, x, z);
  part(piece, "arcade_white", softBox(bx, fx, 0.1, base, -hz, hz, AM));
  part(piece, "rest_blue", band((bx + fx) / 2, 0, (fx - bx) / 2, hz, AM.r, cord(0.004, base - 0.012, 0.011, 6), 3));
  part(piece, "rest_blue", band((bx + fx) / 2, 0, (fx - bx) / 2, hz, AM.r, cord(0.002, 0.115, 0.01, 4), 3));
  sidePics(piece, "pic_side", doubleFrontSvg(2), bx + 0.04, fx - 0.04, 0.16, base - 0.04, hz + 0.0015);
  // a divider bead down the middle of the front; each player has a printed panel, a coin mechanism and a prize door
  fine(piece, "rest_blue", tubePath([[fx + 0.002, 0.14, 0], [fx + 0.002, base - 0.03, 0]], 0.008, 0.008, 6, 1));
  for (const [k, zc] of [[0, 0.26], [1, -0.26]] as const) {
    frontPic(piece, `pic_front_${k}`, doubleFrontSvg(k), fx + 0.002, 0.15, 0.52, zc - 0.21, zc + 0.21);
    fine(piece, "rest_blue", beadFrame(fx, 0.335, zc, 0.195, 0.22, 0.006));
    coinMech(piece, fx, 0.7, zc - 0.13, 0.85);
    prizeDoor(piece, fx, 0.6, 0.78, zc - 0.02, zc + 0.18);
  }
  // the deck: a joystick and a button for each player
  const dy = base + 0.06;
  part(piece, "rest_blue", softBox(fx - 0.05, hx, base - 0.035, dy, -hz + 0.02, hz - 0.02, { r: 0.02, e: 0.014, steps: 3, corner: 3 }));
  fine(piece, "chrome", tubePath([[hx - 0.004, base - 0.03, -hz + 0.04], [hx - 0.004, base - 0.03, hz - 0.04]], 0.005, 0.005, 8, 1));
  for (const zc of [0.26, -0.26]) {
    joystick(piece, fx + 0.04, dy + 0.001, zc + 0.1, "candy_yellow", 0.85);
    pushButton(piece, fx + 0.04, dy + 0.001, zc - 0.1, "candy_green", 0.025);
  }
  // two glass cases side by side, each with its candy, chute, gantry and claw, its score screen above
  for (const [k, zc] of [[0, 0.26], [1, -0.26]] as const) {
    const [z0, z1] = [zc - 0.255, zc + 0.255];
    glassCase3(piece, bx + 0.01, fx - 0.005, dy, top, z0, z1, "arcade_white");
    ledStrip(piece, fx - 0.004, dy + 0.03, top - 0.03, k ? z0 + 0.023 : z1 - 0.023);
    part(piece, "interior", softBox(bx + 0.03, fx - 0.03, dy, dy + 0.01, z0 + 0.03, z1 - 0.03, AS));
    const [c0, c1, d0, d1] = [fx - 0.22, fx - 0.045, k ? z0 + 0.05 : z1 - 0.2, k ? z0 + 0.2 : z1 - 0.05];
    prizeChute(piece, c0, c1, d0, d1, dy + 0.01, 0.12);
    candyHeap(piece, bx + 0.04, fx - 0.04, z0 + 0.05, z1 - 0.05, dy + 0.01, 41 + k, (x, z) => x > c0 - 0.03 && z > d0 - 0.03 && z < d1 + 0.03);
    gantry(piece, bx + 0.05, fx - 0.05, z0 + 0.06, z1 - 0.06, top - 0.09, -0.02, zc + (k ? 0.06 : -0.04), 0.1, 0.7);
    // the score screen: a black bezel on a bracket under the lid, the dark display, two screws
    part(piece, "tv_plastic", softBox(fx - 0.05, fx - 0.03, top - 0.085, top - 0.03, zc - 0.07, zc + 0.07, { r: 0.008, e: 0.005, steps: 2, corner: 2 }));
    fine(piece, "display", softBox(fx - 0.031, fx - 0.027, top - 0.077, top - 0.038, zc - 0.058, zc + 0.058, { r: 0.003, e: 0.001, steps: 1, corner: 1 }));
  }
  // the header across both
  part(piece, "arcade_white", softBox(bx, fx + 0.02, top, H, -hz, hz, { ...AM, crown: 0.01 }));
  fine(piece, "rest_blue", band((bx + fx + 0.02) / 2, 0, (fx + 0.02 - bx) / 2, hz, AM.r, cord(0.003, top + 0.008, 0.009, 4), 3));
  frontPic(piece, "pic_marquee", doubleMarqueeSvg(), fx + 0.0215, top + 0.025, H - 0.025, -hz + 0.03, hz - 0.03);
  for (const z of [-hz + 0.025, hz - 0.025]) for (const y of [top + 0.035, H - 0.035]) screwAt(piece, [fx + 0.021, y, z]);
  cabinetBack(piece, bx, 0.18, base - 0.05, hz);
  return piece;
}

/** A tower of four capsule-toy machines on a black stand, two by two (0.86 m wide, 0.5 m deep, 1.74 m tall): each a
 *  coloured body with a window full of capsules and the series' card, a chrome crank, a coin slot, the capsule flap.
 *  Its header sign on top. Front +x. */
const CT = { hx: 0.25, hz: 0.43, stand: 0.4, unit: 0.6, H: 1.74 };
function capsuleTower(): Piece {
  const { hx, hz, stand, unit, H } = CT;
  const fx = hx - 0.05;
  const bx = -hx;
  const piece: Piece = { parts: {}, collider: { hx, hz: hz + 0.01, h: H }, radius: 0.55, farError: 0.02, coarse: {}, lod: 0.7 };
  // the stand: a black painted box on glides, a framed panel on its front
  part(piece, "steel", softBox(bx, fx, 0.04, stand, -hz, hz, { r: 0.02, e: 0.012, steps: 2, corner: 3 }));
  for (const x of [bx + 0.05, fx - 0.05]) for (const z of [-hz + 0.06, hz - 0.06]) glide(piece, x, z);
  fine(piece, "chrome", beadFrame(fx, stand / 2 + 0.02, 0, stand / 2 - 0.07, hz - 0.06, 0.005));
  keyLock(piece, fx + 0.002, stand - 0.08, 0);
  // the frame between the units: two uprights and the shelf, in black
  const top = stand + unit * 2 + 0.03;
  for (const z of [-hz, hz - 0.025]) part(piece, "steel", softBox(bx, fx, stand, top, z, z + 0.025, AT));
  part(piece, "steel", softBox(bx, fx, stand + unit, stand + unit + 0.03, -hz + 0.02, hz - 0.02, AT));
  part(piece, "steel", softBox(bx, fx, top - 0.03, top, -hz + 0.02, hz - 0.02, AT));
  const bodies = ["candy_red", "arcade_white", "candy_blue", "candy_yellow"];
  const caps = ["candy_red", "candy_blue", "candy_yellow", "candy_green", "candy_purple", "candy_orange", "candy_white"];
  const r = rng(907);
  for (let k = 0; k < 4; k++) {
    const zc = k % 2 ? -0.205 : 0.205;
    const y0 = stand + (k < 2 ? 0 : unit + 0.03) + 0.005;
    const [w, x0, x1] = [0.19, bx + 0.03, fx - 0.005];
    // the body, rounded, the window's frame in chrome, the clear window and the card at its top
    const [wy0, wy1] = [y0 + 0.3, y0 + unit - 0.05];
    const shell = { r: 0.03, e: 0.02, steps: 3, corner: 3 };
    part(piece, bodies[k], softBox(x0, x1, y0, wy0 + 0.01, zc - w, zc + w, shell)); // the mechanism's half
    part(piece, bodies[k], softBox(x0, x1, wy1 - 0.01, y0 + unit - 0.015, zc - w, zc + w, shell)); // the lid
    for (const e of [-1, 1]) part(piece, bodies[k], softBox(x0, x1, wy0 - 0.005, wy1 + 0.005, e > 0 ? zc + w - 0.036 : zc - w, e > 0 ? zc + w : zc - w + 0.036, { r: 0.012, e: 0.01, steps: 2, corner: 2 })); // the window's cheeks
    part(piece, bodies[k], softBox(x0, x1 - 0.1, wy0, wy1, zc - w + 0.03, zc + w - 0.03, { r: 0.01, e: 0.008, steps: 1, corner: 2 })); // the hopper behind
    fine(piece, "chrome", sweep(rectPath([x1, (wy0 + wy1) / 2, zc], [0, 0, 1], [0, 1, 0], w - 0.03, (wy1 - wy0) / 2, 0.02, 3), [1, 0, 0], [[-0.006, 0], [-0.003, 0.006], [0.003, 0.006], [0.006, 0]]));
    part(piece, "interior", softBox(x1 - 0.104, x1 - 0.098, wy0, wy1, zc - w + 0.03, zc + w - 0.03, { r: 0.002, e: 0.002, steps: 1, corner: 1 }));
    part(piece, "interior", softBox(x1 - 0.1, x1 - 0.006, wy0 - 0.004, wy0 + 0.004, zc - w + 0.03, zc + w - 0.03, AS)); // the window's floor
    frontPic(piece, `pic_card_${k}`, capsuleCardSvg(k), x1 - 0.007, wy1 - 0.075, wy1 - 0.008, zc - w + 0.035, zc + w - 0.035);
    // capsules heaped behind the window
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 6; i++) {
        if (j === 3 && r() < 0.5) continue;
        const cz = zc - w + 0.06 + i * 0.054 + (j % 2) * 0.026;
        if (cz > zc + w - 0.05) continue;
        const cy = wy0 + 0.028 + j * 0.045;
        const cx = x1 - 0.035 - (j % 2) * 0.01 - r() * 0.02;
        fine(piece, pick(r, caps), ball(cx, cy, cz, 0.026, 6));
      }
    for (let x = x1 - 0.07; x < x1 - 0.02; x += 0.07) for (let z = zc - w + 0.06; z < zc + w - 0.04; z += 0.07) farOnly(piece, pick(r, caps), ball(x, wy0 + 0.07, z, 0.05, 6));
    part(piece, "shop_glass", softBox(x1 - 0.004, x1 + 0.002, wy0 + 0.005, wy1 - 0.005, zc - w + 0.035, zc + w - 0.035, { r: 0.006, e: 0.002, steps: 1, corner: 2 }));
    // the mechanism: a chrome plate with the coin slot, the crank (a disc and its handle), the capsule flap below
    const my = y0 + 0.19;
    part(piece, "chrome", softBox(x1 - 0.004, x1 + 0.008, my - 0.08, my + 0.08, zc - 0.09, zc + 0.09, { r: 0.02, e: 0.004, steps: 1, corner: 3 }));
    fine(piece, "display", softBox(x1 + 0.007, x1 + 0.01, my + 0.05, my + 0.07, zc - 0.003, zc + 0.003, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
    fine(piece, "brushed", orient(lathe(0, 0, [[0, 0], [0.045, 0], [0.045, 0.012], [0.04, 0.018], [0, 0.018]], 16), [1, 0, 0], [x1 + 0.008, my - 0.01, zc]));
    fine(piece, "chrome", softBox(x1 + 0.024, x1 + 0.05, my - 0.018, my + -0.002, zc - 0.04, zc + 0.04, { r: 0.008, e: 0.007, steps: 2, corner: 2 })); // the handle across it
    fine(piece, "led_red", orient(lathe(0, 0, [[0, 0], [0.004, 0], [0.004, 0.004], [0, 0.006]], 8), [1, 0, 0], [x1 + 0.008, my + 0.06, zc + 0.06]));
    for (const dz of [-1, 1]) for (const dy of [-1, 1]) screwAt(piece, [x1 + 0.008, my + dy * 0.068, zc + dz * 0.078], [1, 0, 0], 0.003);
    part(piece, "tv_plastic", softBox(x1 - 0.01, x1 + 0.012, y0 + 0.03, y0 + 0.1, zc - 0.06, zc + 0.06, { r: 0.015, e: 0.006, steps: 2, corner: 2 }));
    fine(piece, "shop_glass", leanZ(softBox(x1 + 0.006, x1 + 0.012, y0 + 0.035, y0 + 0.092, zc - 0.05, zc + 0.05, AS), 0.15, x1 + 0.012, y0 + 0.092));
  }
  // the header sign: a black frame on two posts, the picture
  for (const z of [-hz + 0.1, hz - 0.1]) part(piece, "steel", lathe(-0.02, z, [[0, top], [0.012, top], [0.012, top + 0.04], [0, top + 0.04]], 8));
  part(piece, "steel", softBox(-0.05, 0.0, top + 0.04, H, -hz, hz, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
  frontPic(piece, "pic_header", capsuleHeaderSvg(), 0.0015, top + 0.05, H - 0.01, -hz + 0.01, hz - 0.01);
  return piece;
}

/** A stand of three globe gumball machines (the "candy" machines): a round cast base on a chrome post, a three-armed
 *  spider, and on each arm a red cast-iron machine with its glass globe of gumballs, crank and chute, facing out. One
 *  faces +x. 0.7 m across, 1.45 m tall. */
const GB = { r: 0.35, arm: 0.21, y: 0.9, H: 1.45 };
function gumballStand(): Piece {
  const { arm, y, H } = GB;
  const piece: Piece = { parts: {}, collider: { hx: 0.34, hz: 0.34, h: H }, radius: 0.48, farError: 0.015, coarse: {}, lod: 0.6 };
  // the base: a heavy cast disc, a rubber ring under it, the post with a collar
  part(piece, "arcade_red", lathe(0, 0, [[0, 0.006], [0.27, 0.006], [0.28, 0.018], [0.27, 0.035], [0.2, 0.05], [0.07, 0.07], [0.045, 0.095], [0, 0.095]], 28));
  fine(piece, "car_rubber", lathe(0, 0, [[0, 0], [0.272, 0], [0.272, 0.008], [0, 0.008]], 28));
  part(piece, "chrome", lathe(0, 0, [[0, 0.09], [0.028, 0.09], [0.028, y - 0.06], [0, y - 0.06]], 12));
  part(piece, "chrome", lathe(0, 0, [[0, 0.09], [0.05, 0.09], [0.05, 0.11], [0.034, 0.13], [0, 0.13]], 14));
  part(piece, "arcade_red", lathe(0, 0, [[0, y - 0.08], [0.045, y - 0.08], [0.06, y - 0.05], [0.06, y - 0.02], [0, y - 0.02]], 16));
  const r = rng(313);
  const candy = ["candy_red", "candy_orange", "candy_yellow", "candy_green", "candy_blue", "candy_purple", "candy_white", "candy_red"];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2; // 0: facing +x
    const [ca, sa] = [Math.cos(a), -Math.sin(a)]; // three.js z for a turn of a
    const P = (x: number, yy: number, z: number): V3 => [x * ca - z * sa, yy, x * sa + z * ca]; // local (out, up, across) to the piece
    const [mx, mz] = [arm * ca, arm * sa];
    // the arm: a round bar out to a cup the machine bolts into
    part(piece, "chrome", tubePath([[0, y - 0.05, 0], [mx * 0.6, y - 0.055, mz * 0.6], [mx, y - 0.04, mz]], 0.016, 0.016, 8, 3));
    part(piece, "chrome", lathe(mx, mz, [[0, y - 0.06], [0.06, y - 0.06], [0.065, y - 0.04], [0.06, y - 0.02], [0, y - 0.02]], 14));
    // the machine's cast body: a flared foot, the waist, the shoulder the globe sits in
    part(piece, "arcade_red", lathe(mx, mz, [[0, y - 0.02], [0.085, y - 0.02], [0.09, y], [0.075, y + 0.03], [0.07, y + 0.11], [0.082, y + 0.13], [0.09, y + 0.16], [0.075, y + 0.175], [0, y + 0.175]], 20));
    fine(piece, "arcade_red", lathe(mx, mz, [[0.074, y + 0.045], [0.08, y + 0.05], [0.08, y + 0.058], [0.074, y + 0.063]], 20)); // a bead round the waist
    // its face: the coin mechanism and crank (a chrome wheel with a handle), the chute and its flap
    const fn: V3 = [ca, 0, sa];
    fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.036, 0], [0.036, 0.008], [0.03, 0.013], [0, 0.013]], 14), fn, P(0.072, y + 0.09, 0).map((v, i) => v + [mx, 0, mz][i]) as V3));
    fine(piece, "chrome", orient(softBox(-0.006, 0.006, 0.012, 0.03, -0.028, 0.028, { r: 0.006, e: 0.005, steps: 2, corner: 2 }), fn, P(0.072, y + 0.09, 0).map((v, i) => v + [mx, 0, mz][i]) as V3));
    fine(piece, "display", orient(softBox(-0.0015, 0.0015, 0.012, 0.014, -0.007, 0.007, { r: 0.0005, e: 0.0005, steps: 1, corner: 1 }), fn, P(0.072, y + 0.125, 0).map((v, i) => v + [mx, 0, mz][i]) as V3));
    part(piece, "chrome", tubePath([P(0.06, y + 0.045, 0), P(0.1, y + 0.03, 0), P(0.12, y + 0.0, 0)].map((p) => [p[0] + mx, p[1], p[2] + mz] as V3), 0.022, 0.026, 10, 3)); // the chute
    fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.027, 0], [0.027, 0.004], [0, 0.004]], 12), [ca * 0.6, -0.8, sa * 0.6], [P(0.122, y - 0.003, 0)[0] + mx, y - 0.003, P(0.122, y - 0.003, 0)[2] + mz])); // its flap
    // the globe, the gumballs inside it, the lid and its lock
    const gy = y + 0.3;
    const R = 0.13;
    const globe: [number, number][] = Array.from({ length: 13 }, (_, i) => { const t = -1.12 + (i / 12) * 2.24; return [R * Math.cos(t), gy + R * Math.sin(t)] as [number, number]; });
    part(piece, "shop_glass", lathe(mx, mz, [[0.0, gy - R * 0.9], ...globe, [0, gy + R * 0.95]], 20));
    fine(piece, "interior", lathe(mx, mz, [[0, gy - 0.1], [0.06, gy - 0.085], [0.098, gy - 0.03], [0.102, gy + 0.01], [0.09, gy + 0.04], [0, gy + 0.05]], 10)); // the heap's shadowed core
    // the heap's outer layer, packed evenly (a band of a Fibonacci sphere), up to about three quarters full, and a
    // looser top over it
    const rr = R - 0.019;
    const N = 170;
    for (let j = 0; j < N; j++) {
      const u = 1 - (2 * (j + 0.5)) / N;
      const t = j * 2.39996 + r() * 0.3;
      const p: V3 = [Math.sqrt(1 - u * u) * Math.cos(t) * rr, u * rr, Math.sqrt(1 - u * u) * Math.sin(t) * rr];
      if (p[1] > 0.045 || gy + p[1] < y + 0.19) continue;
      fine(piece, pick(r, candy), lathe(mx + p[0], mz + p[2], [[0, gy + p[1] - 0.017], [0.0147, gy + p[1] - 0.0085], [0.0147, gy + p[1] + 0.0085], [0, gy + p[1] + 0.017]], 7));
    }
    for (let j = 0; j < 22; j++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 0.085;
      const py = gy + 0.05 + Math.sqrt(Math.max(0, 0.085 * 0.085 - d * d)) * 0.15;
      fine(piece, pick(r, candy), lathe(mx + Math.cos(a) * d, mz + Math.sin(a) * d, [[0, py - 0.017], [0.0147, py - 0.0085], [0.0147, py + 0.0085], [0, py + 0.017]], 7));
    }
    farOnly(piece, "candy_red", lathe(mx, mz, [[0, gy - 0.11], [0.06, gy - 0.1], [0.11, gy - 0.04], [0.118, gy + 0.01], [0.11, gy + 0.05], [0, gy + 0.06]], 8));
    // the price sticker on the globe's front
    const across: V3 = [-sa, 0, ca];
    const c: V3 = [mx + ca * (R + 0.003), gy - 0.035, mz + sa * (R + 0.003)];
    const q = (u: number, v: number): V3 => [c[0] + across[0] * u, c[1] + v, c[2] + across[2] * u];
    pictureQuad(piece, "pic_sticker", gumballStickerSvg(), [q(0.035, 0.025), q(-0.035, 0.025), q(-0.035, -0.025), q(0.035, -0.025)], fn);
    part(piece, "arcade_red", lathe(mx, mz, [[0, gy + R * 0.92], [0.06, gy + R * 0.92], [0.07, gy + R * 0.97], [0.065, gy + R + 0.03], [0.035, gy + R + 0.05], [0.02, gy + R + 0.06], [0, gy + R + 0.065]], 16));
    fine(piece, "chrome", ball(mx, gy + R + 0.072, mz, 0.012, 10));
    fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.009, 0], [0.009, 0.004], [0, 0.005]], 10), fn, [mx + ca * 0.066, gy + R + 0.01, mz + sa * 0.066]));
  }
  return piece;
}

/** The coin changer at the row's end (the photo's red "COIN" box): a white lower door with its lock and vents, the red
 *  upper body, the panel ringed with bulbs (off), the bill acceptor, the coin cup. 0.6 m wide, 0.5 deep, 1.72 tall. */
const CC = { hx: 0.25, hz: 0.3, base: 0.9, H: 1.72 };
function coinChanger(): Piece {
  const { hx, hz, base, H } = CC;
  const fx = hx - 0.04;
  const bx = -hx;
  const piece: Piece = { parts: {}, collider: { hx, hz: hz + 0.01, h: H }, radius: 0.45, farError: 0.015, coarse: {} };
  part(piece, "tv_plastic", softBox(bx + 0.03, fx - 0.03, 0.04, 0.09, -hz + 0.03, hz - 0.03, { r: 0.01, e: 0.006, steps: 1, corner: 2 }));
  for (const x of [bx + 0.06, fx - 0.06]) for (const z of [-hz + 0.06, hz - 0.06]) glide(piece, x, z);
  // the lower door: white, framed, louvres near its foot, the lock, two hinges
  part(piece, "arcade_white", softBox(bx, fx, 0.09, base, -hz, hz, AM));
  fine(piece, "arcade_white", beadFrame(fx, 0.45, 0, 0.31, hz - 0.05));
  for (let k = 0; k < 7; k++) fine(piece, "tv_plastic", softBox(fx - 0.002, fx + 0.004, 0.16 + k * 0.028, 0.172 + k * 0.028, -0.16, 0.16, { r: 0.004, e: 0.003, steps: 1, corner: 1 }));
  keyLock(piece, fx + 0.002, base - 0.16, -hz + 0.1);
  for (const y of [0.2, base - 0.12]) fine(piece, "chrome", tubePath([[fx + 0.005, y, hz - 0.035], [fx + 0.005, y + 0.05, hz - 0.035]], 0.005, 0.005, 6, 1));
  // the coin cup: a chrome tray let into the top of the door
  part(piece, "chrome", softBox(fx - 0.03, fx + 0.035, base - 0.1, base - 0.02, -0.1, 0.1, { r: 0.02, e: 0.008, steps: 2, corner: 3 }));
  fine(piece, "interior", softBox(fx - 0.022, fx + 0.025, base - 0.06, base - 0.022, -0.088, 0.088, { r: 0.014, e: 0.004, steps: 1, corner: 3 }));
  // the red upper body with a crowned top, a chrome bead where it meets the door
  part(piece, "arcade_red", softBox(bx, fx, base, H, -hz, hz, { ...AM, crown: 0.01 }));
  fine(piece, "chrome", band((bx + fx) / 2, 0, (fx - bx) / 2, hz, AM.r, cord(0.003, base + 0.004, 0.007, 4), 3));
  // the panel and its ring of bulbs (off), in a chrome frame
  const [py0, py1] = [base + 0.34, H - 0.06];
  frontPic(piece, "pic_panel", changerPanelSvg(), fx + 0.003, py0, py1, -0.21, 0.21);
  fine(piece, "chrome", beadFrame(fx, (py0 + py1) / 2, 0, (py1 - py0) / 2 + 0.035, 0.245, 0.006));
  for (const [, y, z] of evenly(rectPath([fx, (py0 + py1) / 2, 0], [0, 0, 1], [0, 1, 0], 0.228, (py1 - py0) / 2 + 0.018, 0.03, 3), 30)) {
    fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.011, 0], [0.011, 0.004], [0, 0.004]], 6), [1, 0, 0], [fx, y, z]));
    fine(piece, "candy_white", orient(lathe(0, 0, [[0, 0.003], [0.0085, 0.003], [0.0085, 0.008], [0.005, 0.013], [0, 0.014]], 6), [1, 0, 0], [fx, y, z]));
  }
  // the bill acceptor: a black bezel, the slot, the standby LED; a coin slot and reject button beside it
  part(piece, "tv_plastic", softBox(fx - 0.01, fx + 0.03, base + 0.08, base + 0.26, -0.18, 0.02, { r: 0.015, e: 0.008, steps: 2, corner: 3 }));
  fine(piece, "display", softBox(fx + 0.028, fx + 0.032, base + 0.2, base + 0.215, -0.15, -0.01, { r: 0.004, e: 0.001, steps: 1, corner: 1 }));
  fine(piece, "chrome", softBox(fx + 0.026, fx + 0.034, base + 0.192, base + 0.198, -0.155, -0.005, AS));
  fine(piece, "led_red", orient(lathe(0, 0, [[0, 0], [0.005, 0], [0.005, 0.004], [0, 0.006]], 8), [1, 0, 0], [fx + 0.03, base + 0.12, -0.03]));
  coinMech(piece, fx, base + 0.17, 0.12, 0.85);
  cabinetBack(piece, bx, 0.2, base - 0.1, hz);
  return piece;
}

/** The roll-up banner at the row's end (the photo's "para jugar tenemos reglas"): an alu cassette on two swivel feet,
 *  the pole behind, the top rail, the printed banner. 0.86 m wide, 2.05 m tall. Front +x. */
function rulesBanner(): Piece {
  const hz = 0.43;
  const piece: Piece = { parts: {}, collider: { hx: 0.12, hz, h: 2.06 }, radius: 0.48, farError: 0.01 };
  part(piece, "alu", softBox(-0.07, 0.07, 0.012, 0.095, -hz + 0.02, hz - 0.02, { r: 0.035, e: 0.03, steps: 3, corner: 3 }));
  for (const z of [-hz + 0.01, hz - 0.01]) part(piece, "tv_plastic", softBox(-0.075, 0.075, 0.008, 0.1, z - 0.012, z + 0.012, { r: 0.035, e: 0.01, steps: 2, corner: 3 })); // the end caps
  for (const z of [-hz + 0.12, hz - 0.12]) {
    // a swivel foot turned out under the cassette, a rubber tip
    part(piece, "alu", softBox(-0.115, 0.115, 0.0, 0.012, z - 0.02, z + 0.02, { r: 0.015, e: 0.005, steps: 1, corner: 2 }));
    for (const x of [-0.11, 0.11]) fine(piece, "car_rubber", lathe(x, z, [[0, 0], [0.012, 0], [0.012, 0.006], [0, 0.006]], 8));
    fine(piece, "chrome", orient(boltHead(0.006, false), [0, 1, 0], [0, 0.012, z]));
  }
  fine(piece, "display", softBox(0.0, 0.075, 0.08, 0.087, -hz + 0.04, hz - 0.04, AS)); // the slot the banner comes out of
  // the pole (three sections, a joint collar at each), the top rail
  part(piece, "alu", lathe(-0.03, 0, [[0, 0.09], [0.008, 0.09], [0.008, 2.04], [0, 2.04]], 8));
  for (const y of [0.72, 1.38]) fine(piece, "alu", lathe(-0.03, 0, [[0, y - 0.015], [0.0105, y - 0.015], [0.0105, y + 0.015], [0, y + 0.015]], 8));
  part(piece, "alu", tubePath([[0.0, 2.035, -hz + 0.015], [0.0, 2.035, hz - 0.015]], 0.009, 0.009, 8, 1));
  for (const z of [-hz + 0.012, hz - 0.012]) fine(piece, "tv_plastic", lathe(0.0, z, [[0, 2.026], [0.01, 2.026], [0.01, 2.044], [0, 2.044]], 8));
  // the banner: a thin sheet, printed on its front, held flat by the top rail
  part(piece, "sign", softBox(0.003, 0.007, 0.088, 2.03, -0.4, 0.4, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  frontPic(piece, "pic_banner", rulesBannerSvg(), 0.0085, 0.1, 2.025, -0.4, 0.4);
  return piece;
}

// ---- the guard's office (src/engine/security-view.ts places these, in the floor 3 office and its copy in the offices) --
// Wall pieces stand back to the wall (local -x), front +x, like the others; the layout is the game's, not props.json's.
// Approved by Augusto (2026-12-27) beside the Poly Haven dressing: lockers, a key cabinet, a cork board, a calendar, a
// water dispenser and the cameras' recorder. Their papers are ./security-papers.mts.

/** A point turned by `yaw` about y (placed()'s convention) and moved. */
const turnY = ([x, y, z]: V3, yaw: number, t: V3): V3 => [x * Math.cos(yaw) + z * Math.sin(yaw) + t[0], y + t[1], -x * Math.sin(yaw) + z * Math.cos(yaw) + t[2]];
/** panelZY with the fewest rounding steps: for the many small plates of keys, tags and louvres. */
const flatZY = (x0: number, t: number, y0: number, y1: number, z0: number, z1: number, r: number, e = 0.001) =>
  orient(softBox(-z1, -z0, 0, t, y0, y1, { r, e, steps: 1, corner: 2 }), [1, 0, 0], [x0, 0, 0]);
/** A small dome pointing along +x (a push pin's head, a lamp, a rivet), at p. */
const domeX = (p: V3, r: number, h: number, sides = 8) => orient(lathe(0, 0, [[0, 0], [r, 0], [r, h * 0.35], [r * 0.7, h * 0.8], [0, h]], sides), [1, 0, 0], p);

const LK = { n: 4, w: 0.38, d: 0.45, h: 1.83, plinth: 0.1 };
/** A bank of four steel staff lockers: a folded carcass on a recessed plinth, doors with pressed frames and louvres,
 *  lift handles, hinges, a padlock on two of them, brass numbers and names on masking tape (the third has none). */
function secLockers(): Piece {
  const hz = (LK.n * LK.w) / 2;
  const hx = LK.d / 2;
  const piece: Piece = { parts: {}, collider: { hx, hz: hz + 0.01, h: LK.h + 0.03 }, radius: hz, wall: true, coarse: {} };
  const bx = -hx;
  const fx = hx - 0.022; // the carcass's front face; the doors stand on it
  part(piece, "locker_paint", softBox(bx, fx, LK.plinth, LK.h, -hz, hz, { r: 0.008, e: 0.006, steps: 2, corner: 2 }));
  part(piece, "steel", softBox(bx + 0.01, fx - 0.06, 0, LK.plinth + 0.01, -hz + 0.01, hz - 0.01, { r: 0.006, e: 0.004, steps: 1, corner: 2 })); // the toe kick
  part(piece, "locker_paint", softBox(bx - 0.004, hx + 0.006, LK.h, LK.h + 0.022, -hz - 0.008, hz + 0.008, { r: 0.01, e: 0.008, steps: 2, corner: 2 })); // the top's folded lip
  fine(piece, "locker_paint", tubePath([[hx + 0.006, LK.h + 0.011, -hz - 0.006], [hx + 0.006, LK.h + 0.011, hz + 0.006]], 0.011, 0.011, 8, 1)); // its rolled front edge
  for (const z of [-hz + 0.02, hz - 0.02]) for (const y of [LK.h - 0.04, LK.plinth + 0.04]) fine(piece, "brushed", orient(boltHead(0.004, false), [1, 0, 0], [fx, y, z])); // the carcass's rivets
  const quads: { y0: number; y1: number; z0: number; z1: number; uv: [number, number, number, number] }[] = [];
  for (let k = 0; k < LK.n; k++) {
    const zc = hz - LK.w * (k + 0.5); // numbered from the viewer's left (+z)
    const z0 = zc - LK.w / 2 + 0.005;
    const z1 = zc + LK.w / 2 - 0.005;
    const y0 = LK.plinth + 0.03;
    const y1 = LK.h - 0.03;
    const dx = fx + 0.02; // the door's face
    part(piece, "locker_paint", softBox(fx, dx, y0, y1, z0, z1, { r: 0.006, e: 0.005, steps: 2, corner: 2 }));
    // a frame pressed into the door, a stiffening rib across its middle
    fine(piece, "locker_paint", sweep(rectPath([dx, (y0 + y1) / 2, zc], [0, 0, 1], [0, 1, 0], (z1 - z0) / 2 - 0.03, (y1 - y0) / 2 - 0.035, 0.02, 2), [1, 0, 0], [[-0.007, 0], [-0.004, 0.003], [0.002, 0.003], [0.005, 0]]));
    fine(piece, "locker_paint", panelZY(dx - 0.002, 0.005, 0.84, 0.86, z0 + 0.04, z1 - 0.04, 0.006, 0.002));
    // louvres at the top and the foot: a dark slot under a hood pressed out and down
    for (const [ya, yb] of [[y1 - 0.3, y1 - 0.08], [y0 + 0.09, y0 + 0.31]]) {
      for (let s = 0; s < 6; s++) {
        const y = ya + ((s + 0.5) * (yb - ya)) / 6;
        fine(piece, "interior", flatZY(dx - 0.002, 0.0028, y - 0.013, y + 0.001, zc - 0.095, zc + 0.095, 0.004, 0.0008));
        part(piece, "locker_paint", leanZ(flatZY(dx - 0.002, 0.007, y - 0.001, y + 0.011, zc - 0.1, zc + 0.1, 0.005, 0.0025), 0.45, dx, y + 0.011));
      }
    }
    // the handle on the opening side: an escutcheon and a lift handle; the hinges on the other
    const hz0 = z1 - 0.065;
    part(piece, "brushed", panelZY(dx, 0.005, 0.92, 1.08, hz0 - 0.022, hz0 + 0.022, 0.01, 0.002));
    fine(piece, "brushed", tubePath([[dx + 0.004, 1.045, hz0], [dx + 0.03, 1.045, hz0], [dx + 0.038, 1.0, hz0], [dx + 0.03, 0.955, hz0], [dx + 0.004, 0.955, hz0]], 0.0055, 0.0055, 8, 4));
    for (const y of [0.33, 0.96, 1.6]) part(piece, "brushed", lathe(dx - 0.006, z0 - 0.004, [[0, y - 0.035], [0.006, y - 0.035], [0.0065, y - 0.03], [0.0065, y + 0.03], [0.006, y + 0.035], [0, y + 0.035]], 10));
    if (k === 0 || k === 3) {
      // a hasp's staple through the door beside the handle, a brass padlock hanging from it
      const sz = hz0 - 0.045;
      fine(piece, "brushed", tubePath([[dx, 1.02, sz], [dx + 0.02, 1.02, sz], [dx + 0.024, 1.0, sz], [dx + 0.02, 0.98, sz], [dx, 0.98, sz]], 0.003, 0.003, 6, 3));
      const ly = 0.955;
      part(piece, "gold", softBox(dx + 0.012, dx + 0.032, ly - 0.05, ly - 0.012, sz - 0.022, sz + 0.022, { r: 0.008, e: 0.005, steps: 2, corner: 2 }));
      fine(piece, "brushed", tubePath([[dx + 0.022, ly - 0.012, sz - 0.012], [dx + 0.022, ly + 0.012, sz - 0.012], [dx + 0.022, ly + 0.026, sz], [dx + 0.022, ly + 0.012, sz + 0.012], [dx + 0.022, ly - 0.012, sz + 0.012]], 0.003, 0.003, 6, 4));
      fine(piece, "steel", domeX([dx + 0.032, ly - 0.035, sz], 0.005, 0.002));
    }
    // the brass number plate and the name on tape
    const u0 = k / LK.n;
    const u1 = (k + 1) / LK.n;
    quads.push({ y0: 1.37, y1: 1.44, z0: zc - 0.06, z1: zc + 0.06, uv: [u0, 0, u1, 110 / 256] });
    quads.push({ y0: 1.28, y1: 1.33, z0: zc - 0.095, z1: zc + 0.095, uv: [u0, 130 / 256, u1, 1] });
  }
  picture(piece, "pic_lockers", lockerLabelsSvg(), fx + 0.0205, quads);
  return piece;
}

const KC = { w: 0.42, h: 0.52, d: 0.085, y0: 1.3 };
/** A wall key cabinet left open: a folded steel box with four rows of hooks, most with a key and a coloured tag (the
 *  13th hook empty), its door swung right round against the wall with the key index taped inside it. */
function secKeys(): Piece {
  const hz = KC.w / 2;
  const bx = -KC.d / 2;
  const fx = KC.d / 2;
  const piece: Piece = { parts: {}, collider: { hx: KC.d / 2, hz, h: KC.y0 + KC.h }, radius: hz, wall: true, coarse: {} };
  const y0 = KC.y0;
  const y1 = KC.y0 + KC.h;
  const t = 0.012;
  const S = { r: 0.006, e: 0.004, steps: 2, corner: 2 };
  part(piece, "locker_paint", softBox(bx, bx + t, y0, y1, -hz, hz, S)); // the back
  part(piece, "locker_paint", softBox(bx, fx, y1 - t, y1, -hz, hz, S));
  part(piece, "locker_paint", softBox(bx, fx, y0, y0 + t, -hz, hz, S));
  part(piece, "locker_paint", softBox(bx, fx, y0, y1, -hz, -hz + t, S));
  part(piece, "locker_paint", softBox(bx, fx, y0, y1, hz - t, hz, S));
  // the front's rolled edges
  fine(piece, "locker_paint", tubePath([[fx, y1 - 0.004, -hz], [fx, y1 - 0.004, hz]], 0.005, 0.005, 6, 1));
  fine(piece, "locker_paint", tubePath([[fx, y0 + 0.004, -hz], [fx, y0 + 0.004, hz]], 0.005, 0.005, 6, 1));
  for (const z of [-hz + 0.004, hz - 0.004]) fine(piece, "locker_paint", tubePath([[fx, y0, z], [fx, y1, z]], 0.005, 0.005, 6, 1));
  // the hooks and keys
  const tags = ["candy_red", "candy_yellow", "candy_blue", "candy_green"];
  let n = 0;
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 6; c++) {
      n++;
      const y = y1 - 0.08 - r * 0.115;
      const z = hz - 0.05 - c * 0.064; // numbered from the viewer's left (+z)
      const hx0 = bx + t;
      fine(piece, "brushed", tubePath([[hx0, y, z], [hx0 + 0.035, y, z], [hx0 + 0.042, y + 0.012, z]], 0.0022, 0.0022, 5, 2));
      if (n === 13 || n === 20 || n === 6) continue; // empty hooks
      const kx = hx0 + 0.03;
      // the split ring, hanging round the hook (in the y-z plane)
      const ring: V3[] = Array.from({ length: 11 }, (_, i): V3 => {
        const a = (i / 10) * Math.PI * 2;
        return [kx, y - 0.011 + Math.cos(a) * 0.011, z + Math.sin(a) * 0.011];
      });
      fine(piece, "brushed", tubePath(ring, 0.0013, 0.0013, 4, 1));
      // the key: a round bow and a cut blade, hanging, a little turned
      const sw = ((n * 37) % 7) / 7 - 0.5;
      const key = new Geo();
      addTo(key, flatZY(-0.0015, 0.003, -0.016, 0.0, -0.011, 0.011, 0.0105, 0.0012)); // the bow
      addTo(key, flatZY(-0.0012, 0.0024, -0.06, -0.014, -0.004, 0.004, 0.0015, 0.0008)); // the blade
      for (let s = 0; s < 2; s++) addTo(key, flatZY(-0.0012, 0.0024, -0.05 + s * 0.014, -0.043 + s * 0.014, 0.003, 0.0065, 0.001, 0.0006)); // its cuts
      part(piece, n % 3 ? "brushed" : "gold", placed(key, sw * 0.6, kx, y - 0.021, z + 0.002));
      // the tag beside it: a plastic paddle with a hole
      const tag = flatZY(-0.0018, 0.0036, -0.05, -0.004, -0.011, 0.011, 0.008, 0.0012);
      fine(piece, tags[n % tags.length], placed(tag, -sw * 0.5 + 0.3, kx + 0.004, y - 0.019, z - 0.006));
    }
  // the door, hinged on the -z front edge and swung right round against the wall; the index taped inside it faces out
  const yaw = Math.PI - 0.17;
  const hinge: V3 = [fx, 0, -hz];
  const door = softBox(-0.012, 0, y0, y1, 0, KC.w, { r: 0.006, e: 0.004, steps: 2, corner: 2 });
  part(piece, "locker_paint", placed(door, yaw, hinge[0], 0, hinge[2]));
  fine(piece, "locker_paint", placed(tubePath([[-0.012, y0 + 0.04, 0.012], [-0.012, y1 - 0.04, 0.012]], 0.003, 0.003, 6, 1), yaw, hinge[0], 0, hinge[2])); // its fold
  for (const y of [y0 + 0.08, y1 - 0.08]) part(piece, "brushed", lathe(fx, -hz, [[0, y - 0.025], [0.006, y - 0.025], [0.006, y + 0.025], [0, y + 0.025]], 10)); // the hinges
  // the index: on the door's inside face (local x = -0.0125, which now faces out), read from the room
  const [p0, p1] = [0.03, KC.w - 0.03];
  const corners: V3[] = [
    turnY([-0.0125, y1 - 0.04, p0], yaw, hinge),
    turnY([-0.0125, y1 - 0.04, p1], yaw, hinge),
    turnY([-0.0125, y0 + 0.06, p1], yaw, hinge),
    turnY([-0.0125, y0 + 0.06, p0], yaw, hinge),
  ];
  const nrm = turnY([-1, 0, 0], yaw, [0, 0, 0]);
  // as the viewer sees them (facing about -x): the corner at p0, by the hinge, is on their left
  pictureQuad(piece, "pic_keys", keyIndexSvg(), [corners[0], corners[1], corners[2], corners[3]], nrm);
  return piece;
}

const CB = { w: 1.2, h: 0.9, y: 1.55, d: 0.032 };
/** A cork board in an aluminium frame with plastic corners, the shift roster, the phone list, the evacuation plan, a
 *  notice and a sticky note pinned to it (one atlas, ./security-papers.mts), each a little crooked, push pins at the top. */
function secBoard(): Piece {
  const hz = CB.w / 2;
  const bx = -CB.d / 2;
  const y0 = CB.y - CB.h / 2;
  const y1 = CB.y + CB.h / 2;
  const piece: Piece = { parts: {}, collider: { hx: CB.d / 2, hz: hz + 0.03, h: y1 + 0.03 }, radius: hz, wall: true, coarse: {} };
  const cx = bx + 0.022; // the cork's face
  part(piece, "steel", softBox(bx, bx + 0.008, y0, y1, -hz, hz, { r: 0.004, e: 0.002, steps: 1, corner: 2 })); // the hardboard back
  part(piece, "cork", softBox(bx + 0.008, cx, y0 + 0.005, y1 - 0.005, -hz + 0.005, hz - 0.005, { r: 0.004, e: 0.002, steps: 1, corner: 2 }));
  // the frame: a rounded aluminium section on each side, plastic corner caps over the joints
  const F = 0.026;
  const bar = { r: 0.01, e: 0.009, steps: 3, corner: 2 };
  part(piece, "alu", softBox(bx, cx + 0.008, y1 - 0.004, y1 + F - 0.004, -hz - F + 0.004, hz + F - 0.004, bar));
  part(piece, "alu", softBox(bx, cx + 0.008, y0 - F + 0.004, y0 + 0.004, -hz - F + 0.004, hz + F - 0.004, bar));
  part(piece, "alu", softBox(bx, cx + 0.008, y0, y1, hz - 0.004, hz + F - 0.004, bar));
  part(piece, "alu", softBox(bx, cx + 0.008, y0, y1, -hz - F + 0.004, -hz + 0.004, bar));
  for (const z of [-hz - F / 2 + 0.004, hz + F / 2 - 0.004])
    for (const y of [y0 - F / 2 + 0.004, y1 + F / 2 - 0.004]) part(piece, "tv_plastic", softBox(bx - 0.001, cx + 0.012, y - 0.022, y + 0.022, z - 0.022, z + 0.022, { r: 0.012, e: 0.008, steps: 2, corner: 3 }));
  // the papers: (paper, centre z, centre y, width, height, turn in the board's plane)
  const papers: [BoardPaper, number, number, number, number, number][] = [
    ["roster", 0.42, 1.6, 0.21, 0.297, 0.02],
    ["phones", 0.17, 1.72, 0.15, 0.2, -0.035],
    ["plan", -0.3, 1.78, 0.297, 0.21, 0.012],
    ["notice", -0.32, 1.42, 0.24, 0.133, -0.018],
    ["sticky", 0.115, 1.44, 0.076, 0.076, 0.07],
  ];
  const pins = ["candy_red", "candy_blue", "candy_yellow", "candy_green"];
  const g = (piece.parts.pic_board ??= new Geo());
  (piece.images ??= {}).pic_board = BOARD_SVG;
  const n: V3 = [1, 0, 0];
  papers.forEach(([p, z, y, w, h, a], k) => {
    const x = cx + 0.0008 + k * 0.0004; // stacked a hair apart, so overlaps never fight
    const at = (u: number, v: number): V3 => [x, y + u * Math.sin(a) + v * Math.cos(a), z + u * Math.cos(a) - v * Math.sin(a)]; // u toward the viewer's left (+z), v up
    const [u0, v0, u1, v1] = boardUv(p);
    g.quadN(at(w / 2, h / 2), at(-w / 2, h / 2), at(-w / 2, -h / 2), at(w / 2, -h / 2), n, n, n, n, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    if (p === "sticky") return; // it sticks
    for (const s of [-1, 1]) fine(piece, pins[(k + (s > 0 ? 1 : 0)) % pins.length], domeX(at(s * (w / 2 - 0.018), h / 2 - 0.016), 0.0055, 0.012));
  });
  // the guard's log (the `sombra` note, read here with E: src/engine/notes.ts): a notebook page on top of the others,
  // pinned at its top corners, its foot curling off the cork (the corner away from the sticky note more)
  {
    const { z, y, w, h, turn: a } = LOG_PAPER;
    const lg = (piece.parts.pic_log ??= new Geo());
    (piece.images ??= {}).pic_log = logPageSvg();
    const x0 = cx + 0.0008 + papers.length * 0.0004 + 0.0004;
    const lift = (u: number, v: number) => 0.014 * Math.max(0, (-v - h / 2 + 0.07) / 0.07) ** 2 * (0.55 + 0.45 * (0.5 - u / w)); // v from -h/2 (foot) to h/2
    const at = (u: number, v: number): V3 => [x0 + lift(u, v), y + u * Math.sin(a) + v * Math.cos(a), z + u * Math.cos(a) - v * Math.sin(a)];
    const COLS = 3;
    const ROWS = 6;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const [ua, ub] = [w / 2 - (w * c) / COLS, w / 2 - (w * (c + 1)) / COLS];
        const [va, vb] = [h / 2 - (h * r) / ROWS, h / 2 - (h * (r + 1)) / ROWS];
        const [sa, sb] = [c / COLS, (c + 1) / COLS];
        const [ta, tb] = [r / ROWS, (r + 1) / ROWS];
        lg.quadN(at(ua, va), at(ub, va), at(ub, vb), at(ua, vb), n, n, n, n, [[sa, ta], [sb, ta], [sb, tb], [sa, tb]]);
      }
    for (const s of [-1, 1]) fine(piece, s > 0 ? "candy_red" : "candy_yellow", domeX(at(s * (w / 2 - 0.016), h / 2 - 0.014), 0.0055, 0.012));
  }
  return piece;
}

/** The security office's door (decided by Augusto, 2026-12-27: it is locked, its key is in the garage), a pair of
 *  leaves filling its 2 m doorway (docs/floorplans/secret_doors.json, f3_security; src/engine/doors.ts swings them).
 *  One leaf, centred on the origin: its hinge edge at -z, its latch edge at +z, its hall face +x, the office face -x;
 *  leaf b is the same mirrored by the game (`b`: no placard and no lock, flush bolts on its latch edge instead).
 *  Grey painted steel with pressed panels, a wired-glass vision panel, lever handles on both faces, a key cylinder,
 *  kick plates, three hinges and a closer on the office side. */
const DL = { w: 1.0, h: 2.4, t: 0.046 };
/** A door leaf's slab, x from -ht to ht, with a window opening: one surface per face (a grid of quads round the
 *  opening, finer close to it), the outer rim and the opening's reveal, all sharp edged (the bake chips them). Built
 *  whole, not from plates that overlap: a plate's corner buried in another bakes black and the dark smears across
 *  its long faces. The rows close to the opening keep the bead's baked dark tight to it. */
function leafSlab(ht: number, hz: number, y0: number, y1: number, win: { y0: number; y1: number; z0: number; z1: number }): Geo {
  const g = new Geo();
  const zs = [-hz, win.z0 - 0.07, win.z0 - 0.03, win.z0, win.z1, win.z1 + 0.03, win.z1 + 0.07, hz];
  const ys = [y0, win.y0 - 0.07, win.y0 - 0.03, win.y0, win.y1, win.y1 + 0.03, win.y1 + 0.07, y1];
  const hole = (i: number, j: number) => zs[i] >= win.z0 - 1e-9 && zs[i + 1] <= win.z1 + 1e-9 && ys[j] >= win.y0 - 1e-9 && ys[j + 1] <= win.y1 + 1e-9;
  for (const sx of [1, -1]) {
    const x = sx * ht;
    const n: V3 = [sx, 0, 0];
    for (let i = 0; i < zs.length - 1; i++)
      for (let j = 0; j < ys.length - 1; j++)
        if (!hole(i, j)) g.quadN([x, ys[j], zs[i]], [x, ys[j + 1], zs[i]], [x, ys[j + 1], zs[i + 1]], [x, ys[j], zs[i + 1]], n, n, n, n);
  }
  // a side face across the thickness, from (y a, z a) to (y b, z b), facing n
  const side = (ya: number, za: number, yb: number, zb: number, n: V3) => g.quadN([-ht, ya, za], [ht, ya, za], [ht, yb, zb], [-ht, yb, zb], n, n, n, n);
  for (let i = 0; i < zs.length - 1; i++) {
    side(y0, zs[i], y0, zs[i + 1], [0, -1, 0]);
    side(y1, zs[i], y1, zs[i + 1], [0, 1, 0]);
  }
  for (let j = 0; j < ys.length - 1; j++) {
    side(ys[j], -hz, ys[j + 1], -hz, [0, 0, -1]);
    side(ys[j], hz, ys[j + 1], hz, [0, 0, 1]);
  }
  // the reveal, facing into the opening
  side(win.y0, win.z0, win.y0, win.z1, [0, 1, 0]);
  side(win.y1, win.z0, win.y1, win.z1, [0, -1, 0]);
  side(win.y0, win.z0, win.y1, win.z0, [0, 0, 1]);
  side(win.y0, win.z1, win.y1, win.z1, [0, 0, -1]);
  return g;
}
function secDoorLeaf(b: boolean): Piece {
  const hz = DL.w / 2 - 0.003;
  const ht = DL.t / 2;
  const piece: Piece = { parts: {}, collider: { hx: ht, hz, h: DL.h }, radius: hz, coarse: {} };
  // the vision panel's opening, and the leaf round it (four plates, so the glass is really seen through)
  const win = { y0: 1.3, y1: 1.9, z0: -0.11, z1: 0.11 };
  part(piece, "door_steel", leafSlab(ht, hz, 0.006, DL.h - 0.004, win));
  for (const sx of [1, -1]) {
    const fx = sx * ht;
    const n: V3 = [sx, 0, 0];
    // pressed panels: a tall upper one round the window, a lower one; a stile line along the hinge edge
    const prof: [number, number][] = [[-0.008, 0], [-0.005, 0.003], [0.003, 0.003], [0.006, 0]];
    fine(piece, "door_steel", sweep(rectPath([fx, 1.62, 0], [0, 0, 1], [0, 1, 0], hz - 0.09, 0.58, 0.02, 2), n, prof));
    fine(piece, "door_steel", sweep(rectPath([fx, 0.6, 0], [0, 0, 1], [0, 1, 0], hz - 0.09, 0.3, 0.02, 2), n, prof));
    // the window's steel bead, and the kick plate
    fine(piece, "brushed", sweep(rectPath([fx, (win.y0 + win.y1) / 2, 0], [0, 0, 1], [0, 1, 0], (win.z1 - win.z0) / 2 + 0.012, (win.y1 - win.y0) / 2 + 0.012, 0.004, 1), n, [[-0.012, 0], [-0.01, 0.006], [0.01, 0.006], [0.012, 0]]));
    part(piece, "brushed", softBox(sx > 0 ? fx : fx - 0.0025, sx > 0 ? fx + 0.0025 : fx, 0.02, 0.27, -hz + 0.02, hz - 0.02, { r: 0.004, e: 0.001, steps: 1, corner: 2 }));
    for (const z of [-hz + 0.05, hz - 0.05]) for (const y of [0.04, 0.25]) fine(piece, "steel", orient(boltHead(0.0035, false), n, [fx + sx * 0.0025, y, z]));
    // the lever: a rose and a lever bent back toward the hinge
    const lz = hz - 0.075;
    const ly = 1.02;
    part(piece, "brushed", orient(lathe(0, 0, [[0, 0], [0.027, 0], [0.027, 0.004], [0.022, 0.009], [0.009, 0.011], [0, 0.011]], 14), n, [fx, ly, lz]));
    part(piece, "brushed", tubePath([[fx + sx * 0.008, ly, lz], [fx + sx * 0.05, ly, lz], [fx + sx * 0.062, ly, lz - 0.02], [fx + sx * 0.062, ly, lz - 0.12]], 0.0085, 0.0085, 8, 3));
    if (!b) {
      // the key cylinder under it, on both faces (a brass ring round a keyway)
      const cy = 0.9;
      part(piece, "gold", orient(lathe(0, 0, [[0, 0], [0.017, 0], [0.017, 0.005], [0.013, 0.009], [0, 0.009]], 14), n, [fx, cy, lz]));
      fine(piece, "interior", orient(softBox(-0.0015, 0.0015, 0, 0.0016, -0.006, 0.006, { r: 0.001, e: 0.0005, steps: 1, corner: 1 }), n, [fx + sx * 0.009, cy, lz]));
    }
  }
  // the wired glass: two panes with a steel wire grid between them
  part(piece, "glass", softBox(-0.004, 0.004, win.y0, win.y1, win.z0, win.z1, { r: 0.001, e: 0.001, steps: 1, corner: 1 }));
  for (let k = 1; k < 6; k++) {
    const z = win.z0 + ((win.z1 - win.z0) * k) / 6;
    fine(piece, "steel", softBox(-0.0006, 0.0006, win.y0, win.y1, z - 0.0006, z + 0.0006, { r: 0.0003, e: 0.0003, steps: 1, corner: 1 }));
  }
  for (let k = 1; k < 15; k++) {
    const y = win.y0 + ((win.y1 - win.y0) * k) / 15;
    fine(piece, "steel", softBox(-0.0006, 0.0006, y - 0.0006, y + 0.0006, win.z0, win.z1, { r: 0.0003, e: 0.0003, steps: 1, corner: 1 }));
  }
  // three hinges on the hinge edge, their knuckles on the office side; the closer at the top on the office face
  for (const y of [0.25, 1.2, 2.15]) {
    part(piece, "brushed", lathe(-ht - 0.008, -hz - 0.002, [[0, y - 0.06], [0.008, y - 0.06], [0.009, y - 0.055], [0.009, y + 0.055], [0.008, y + 0.06], [0, y + 0.06]], 10));
    fine(piece, "brushed", lathe(-ht - 0.008, -hz - 0.002, [[0, y + 0.06], [0.004, y + 0.06], [0.004, y + 0.075], [0, y + 0.075]], 8));
  }
  if (!b) {
    part(piece, "steel", softBox(-ht - 0.05, -ht, 2.2, 2.27, -hz + 0.05, -hz + 0.35, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
    fine(piece, "steel", tubePath([[-ht - 0.045, 2.3, -hz + 0.3], [-ht - 0.11, 2.31, -hz + 0.42], [-ht - 0.2, 2.31, -hz + 0.5]], 0.006, 0.006, 6, 2));
    // the placard on the hall face, above the window
    part(piece, "steel", panelZY(ht, 0.003, 1.99, 2.14, -0.19, 0.19, 0.008, 0.0012));
    frontPic(piece, "pic_door", doorPlacardSvg(), ht + 0.0032, 1.995, 2.135, -0.185, 0.185);
  } else {
    // flush bolts in the latch edge, top and bottom (the passive leaf)
    for (const y of [0.15, 2.25]) part(piece, "brushed", softBox(-0.012, 0.012, y - 0.08, y + 0.08, hz - 0.001, hz + 0.002, { r: 0.003, e: 0.001, steps: 1, corner: 2 }));
  }
  return piece;
}

/** The security office's key, on a hook on the garage booth's west face beside its lit window (src/engine/garage-view.ts
 *  places it; the game hides it once taken): a screwed plate and hook, a split ring, the office's key and a second
 *  smaller one, and a red tag reading "13 · SEGURIDAD". A wall piece: back to the booth (-x), front +x. */
function secKeyRing(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.03, hz: 0.04, h: 0.08 }, radius: 0.05, wall: true, coarse: {} };
  // the plate and its screws, the hook bent up at its tip
  part(piece, "brushed", panelZY(-0.03, 0.003, -0.025, 0.025, -0.012, 0.012, 0.004, 0.001));
  for (const y of [-0.016, 0.016]) fine(piece, "steel", orient(boltHead(0.0035, false), [1, 0, 0], [-0.027, y, 0]));
  part(piece, "brushed", tubePath([[-0.027, 0, 0], [0.0, 0, 0], [0.008, 0.012, 0]], 0.0028, 0.0028, 6, 3));
  // the split ring round the hook (in the y-z plane), hanging under it
  const ring: V3[] = Array.from({ length: 13 }, (_, i): V3 => {
    const a = (i / 12) * Math.PI * 2;
    return [-0.004, -0.014 + Math.cos(a) * 0.014, Math.sin(a) * 0.014];
  });
  part(piece, "brushed", tubePath(ring, 0.0016, 0.0016, 5, 1));
  // the keys: a big brass one (the office's) and a small steel one, a little turned
  const key = (scale: number) => {
    const g = new Geo();
    addTo(g, flatZY(-0.0016 * scale, 0.0032 * scale, -0.024 * scale, 0.0, -0.014 * scale, 0.014 * scale, 0.012 * scale, 0.0012));
    addTo(g, flatZY(-0.0012, 0.0024, -0.08 * scale, -0.02 * scale, -0.0045 * scale, 0.0045 * scale, 0.0015, 0.0008));
    for (let s = 0; s < 3; s++) addTo(g, flatZY(-0.0012, 0.0024, (-0.07 + s * 0.016) * scale, (-0.062 + s * 0.016) * scale, 0.003 * scale, 0.0075 * scale, 0.001, 0.0006));
    return g;
  };
  part(piece, "gold", placed(key(1), 0.25, -0.002, -0.026, 0.004));
  part(piece, "brushed", placed(key(0.75), -0.35, -0.006, -0.026, -0.004));
  // the tag: a red plastic paddle on a short chain of the ring, its face printed
  const tz = -0.012;
  part(piece, "key_tag", flatZY(-0.003, 0.004, -0.098, -0.03, tz - 0.0155, tz + 0.0155, 0.006, 0.0012));
  // (printed along its length, the hole end up: the picture turned a quarter, its left edge at the ring)
  pictureQuad(piece, "pic_tag", keyTagSvg(), [[0.0012, -0.0335, tz - 0.0145], [0.0012, -0.0945, tz - 0.0145], [0.0012, -0.0945, tz + 0.0145], [0.0012, -0.0335, tz + 0.0145]], [1, 0, 0]);
  return piece;
}

const CAL = { w: 0.34, h: 0.5, top: 1.86 };
/** A hardware store's wall calendar on a nail: a card back, the month's pages, a wire binding along the top and the
 *  wire hanger, the page printed (./security-papers.mts), its foot curling off the wall a little. */
function secCalendar(): Piece {
  const hz = CAL.w / 2;
  const bx = -0.006;
  const y1 = CAL.top;
  const y0 = CAL.top - CAL.h;
  const piece: Piece = { parts: {}, collider: { hx: 0.006, hz, h: y1 + 0.06 }, radius: hz, wall: true, coarse: {} };
  const curl = ([x, y, z]: V3): V3 => [x + 0.018 * Math.max(0, (y0 + 0.12 - y) / 0.12) ** 2, y, z];
  // the card and the month's pages lie flat; the top page (the picture) curls off them at its foot
  part(piece, "sign", panelZY(bx, 0.003, y0, y1, -hz, hz, 0.004, 0.0012));
  part(piece, "sign", panelZY(bx + 0.003, 0.0035, y0 + 0.004, y1 - 0.022, -hz + 0.004, hz - 0.004, 0.003, 0.001));
  // the page: a grid of quads so the curl bends it too
  const g = (piece.parts.pic_calendar ??= new Geo());
  (piece.images ??= {}).pic_calendar = calendarSvg();
  const top = y1 - 0.024;
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const ya = top - ((top - y0 - 0.004) * r) / rows;
    const yb = top - ((top - y0 - 0.004) * (r + 1)) / rows;
    const [pa, pb] = [curl([bx + 0.008, ya, 0]), curl([bx + 0.008, yb, 0])];
    const va = r / rows;
    const vb = (r + 1) / rows;
    const na: V3 = [1, 0, 0];
    g.quadN([pa[0], ya, hz - 0.004], [pa[0], ya, -hz + 0.004], [pb[0], yb, -hz + 0.004], [pb[0], yb, hz - 0.004], na, na, na, na, [[0, va], [1, va], [1, vb], [0, vb]]);
  }
  // the wire binding: loops through the top edge
  for (let k = 0; k < 17; k++) {
    const z = -hz + 0.02 + (k * (CAL.w - 0.04)) / 16;
    const loop: V3[] = Array.from({ length: 9 }, (_, i): V3 => {
      const a = (i / 8) * Math.PI * 2;
      return [bx + 0.004 + Math.cos(a) * 0.006, y1 - 0.012 + Math.sin(a) * 0.006, z];
    });
    fine(piece, "brushed", tubePath(loop, 0.0009, 0.0009, 4, 1));
  }
  // the hanger up to the nail, and the nail's head
  part(piece, "brushed", tubePath([[bx + 0.004, y1 - 0.008, -0.035], [bx + 0.003, y1 + 0.045, 0], [bx + 0.004, y1 - 0.008, 0.035]], 0.0012, 0.0012, 5, 3));
  part(piece, "steel", domeX([bx, y1 + 0.045, 0], 0.004, 0.008));
  return piece;
}

/** A floor-standing water dispenser with an upturned blue 20 litre jug: a moulded body on feet, a dark recess with a
 *  hot (red) and a cold (blue) tap over a grilled drip tray, side vents, a cup dispenser on its side. */
function secWater(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.17, hz: 0.17, h: 1.46 }, radius: 0.22, wall: true, coarse: {} };
  part(piece, "sign", softBox(-0.16, 0.155, 0.03, 0.98, -0.155, 0.155, { r: 0.035, e: 0.022, steps: 3, corner: 3 }));
  for (const x of [-0.12, 0.11]) for (const z of [-0.115, 0.115]) part(piece, "tv_plastic", lathe(x, z, [[0, 0], [0.022, 0], [0.024, 0.008], [0.018, 0.032], [0, 0.032]], 10));
  // the front recess and its drip tray with a grille
  part(piece, "tv_plastic", softBox(0.145, 0.158, 0.6, 0.9, -0.105, 0.105, { r: 0.03, e: 0.006, steps: 2, corner: 3 }));
  part(piece, "tv_plastic", softBox(0.1, 0.215, 0.585, 0.615, -0.1, 0.1, { r: 0.02, e: 0.008, steps: 2, corner: 3 }));
  for (let k = 0; k < 7; k++) fine(piece, "brushed", softBox(0.112, 0.205, 0.615, 0.619, -0.084 + k * 0.028, -0.076 + k * 0.028, { r: 0.002, e: 0.0015, steps: 1, corner: 1 }));
  // the taps: a nozzle with a push lever over it, hot and cold
  for (const [z, m] of [[0.05, "candy_red"], [-0.05, "candy_blue"]] as const) {
    part(piece, m, orient(lathe(0, 0, [[0, 0], [0.018, 0], [0.018, 0.035], [0.012, 0.06], [0, 0.06]], 12), [1, 0, 0], [0.155, 0.81, z]));
    fine(piece, m, softBox(0.165, 0.215, 0.835, 0.85, z - 0.012, z + 0.012, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
    fine(piece, "tv_plastic", lathe(0.2, z, [[0, 0.79], [0.008, 0.79], [0.008, 0.81], [0, 0.81]], 8));
  }
  // vents on both sides
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) fine(piece, "tv_plastic", softBox(-0.11, 0.08, 0.12 + k * 0.03, 0.132 + k * 0.03, s * 0.155 - 0.003, s * 0.155 + 0.003, { r: 0.0028, e: 0.002, steps: 1, corner: 2 }));
  // the collar the jug's neck sits in
  part(piece, "tv_plastic", lathe(-0.0025, 0, [[0.07, 0.975], [0.095, 0.975], [0.098, 0.99], [0.09, 1.005], [0.055, 1.01], [0, 1.01]], 24));
  // the jug, upside down: neck in the collar, shoulder, a ribbed body, the rounded base up top
  const jug: [number, number][] = [
    [0.026, 0.99], [0.03, 1.0], [0.033, 1.04], [0.04, 1.06], [0.075, 1.085], [0.115, 1.11], [0.132, 1.14], [0.136, 1.18], [0.134, 1.21], [0.138, 1.235], [0.136, 1.26], [0.134, 1.31], [0.138, 1.335], [0.136, 1.36], [0.134, 1.39],
    [0.128, 1.42], [0.11, 1.44], [0.07, 1.452], [0, 1.455],
  ];
  part(piece, "water_jug", lathe(-0.0025, 0, jug, 28));
  // the cup dispenser on the side: a tube with the bottom cup showing
  part(piece, "brushed", lathe(-0.02, 0.2, [[0.038, 0.55], [0.04, 0.56], [0.04, 0.88], [0.036, 0.89], [0, 0.89]], 14));
  part(piece, "sign", lathe(-0.02, 0.2, [[0.022, 0.505], [0.034, 0.55], [0.033, 0.56], [0, 0.56]], 14));
  part(piece, "brushed", softBox(-0.06, 0.02, 0.7, 0.74, 0.155, 0.165, { r: 0.005, e: 0.003, steps: 1, corner: 2 })); // its bracket
  return piece;
}

/** The cameras' recorder: a low black box with a glossy face (its print, ./security-papers.mts), standby lights (the
 *  REC one is `led_red`, which the game blinks), vent slots on top, rubber feet, and the camera cables out of its back. */
function secDvr(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.16, hz: 0.22, h: 0.07 }, radius: 0.25, coarse: {} };
  part(piece, "tv_plastic", softBox(-0.15, 0.14, 0.008, 0.062, -0.215, 0.215, { r: 0.006, e: 0.004, steps: 2, corner: 2 }));
  part(piece, "display", softBox(0.138, 0.15, 0.009, 0.061, -0.214, 0.214, { r: 0.005, e: 0.004, steps: 2, corner: 2 }));
  frontPic(piece, "pic_dvr", dvrFaceSvg(), 0.1505, 0.013, 0.057, -0.2, 0.2);
  // the lights over their labels (the face's print puts POWER, HDD, REC, NET at these places)
  ["led_green", "led_green", "led_red", "led_green"].forEach((m, k) => fine(piece, m, domeX([0.1505, 0.046, 0.2 - 0.4 * (0.605 + k * 0.093)], 0.0024, 0.002)));
  for (let k = 0; k < 9; k++) fine(piece, "interior", softBox(-0.13, -0.02, 0.0615, 0.0625, 0.13 - k * 0.02, 0.137 - k * 0.02, { r: 0.002, e: 0.0005, steps: 1, corner: 1 })); // vents
  for (const x of [-0.12, 0.11]) for (const z of [-0.18, 0.18]) fine(piece, "car_rubber", lathe(x, z, [[0, 0], [0.012, 0], [0.012, 0.008], [0, 0.008]], 8));
  // the cables: black coax out of the back, falling away behind it
  for (let k = 0; k < 4; k++) {
    const z = -0.12 + k * 0.08;
    part(piece, "tv_plastic", tubePath([[-0.15, 0.035, z], [-0.2, 0.036, z + 0.01], [-0.29, 0.0, z + 0.02 * (k - 1.5)], [-0.32, -0.12, z + 0.04 * (k - 1.5)], [-0.33, -0.3, z + 0.05 * (k - 1.5)]], 0.0035, 0.0035, 6, 4));
  }
  return piece;
}

// ---- Atrium A's floor: the children's play area and the two island kiosks --------------------------------------
// From stairs_southern-tower-and-elevators-from-ground and atrium_upper-floors-from-center-1/2 (reference/photos): in
// the middle of Atrium A's floor 1 a children's play area behind belt stanchions (artificial turf, a yellow puzzle mat,
// giant foam building blocks stacked into towers, foam cube seats, bean bags, a padded ball pit with an inflatable
// slide, a bounce house, a shoe cubby and the board with its rules), and beside it two big kiosks: a jeweller's island
// (dark green lacquer, light wood trim, glass counters, a script fascia carried on corner posts) and a white tech kiosk
// under a yellow lightbox header. At night the blowers are off, so the bounce house and the slide lie slumped (decided
// by Augusto, 2026-12-28). The names and the printed art are ./playarea.mts; placed by props.json (floor 1, Atrium A).

const vAdd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vSub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vMul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const vCross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vUnit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const hash2 = (i: number, j: number, s: number) => {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1013904223)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth value noise in the plane, 0..1: the wrinkles and folds of fabric, the heap of a slumped inflatable. */
const noise2 = (x: number, z: number, s = 0) => {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const fx = x - i;
  const fz = z - j;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j, s);
  const b = hash2(i + 1, j, s);
  const c = hash2(i, j + 1, s);
  const d = hash2(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
/** A smooth maximum: heaps that run into each other without a crease. */
const smax = (a: number, b: number, k = 14) => Math.max(a, b) + Math.log(1 + Math.exp(-k * Math.abs(a - b))) / k;
/** Catmull-Rom through `path`, `steps` points per span. */
function catmull(path: V3[], steps: number): V3[] {
  const out: V3[] = [];
  for (let k = 0; k < path.length - 1; k++) {
    const p = [path[Math.max(k - 1, 0)], path[k], path[k + 1], path[Math.min(k + 2, path.length - 1)]];
    for (let q = 0; q < steps; q++) {
      const t = q / steps;
      out.push([0, 1, 2].map((c) => 0.5 * (2 * p[1][c] + (-p[0][c] + p[2][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (-p[0][c] + 3 * p[1][c] - 3 * p[2][c] + p[3][c]) * t * t * t)) as V3);
    }
  }
  out.push(path[path.length - 1]);
  return out;
}

/** A one-sided surface y = h(x, z), facing up, over x0..x1 by z0..z1 in cells of about `step`. Each cell goes to the
 *  material mat(x, z) names at its centre (null: left out); normals come from h's slope. */
function heightfield(piece: Piece, x0: number, x1: number, z0: number, z1: number, step: number, h: (x: number, z: number) => number, mat: (x: number, z: number) => string | null) {
  const nx = Math.max(1, Math.round((x1 - x0) / step));
  const nz = Math.max(1, Math.round((z1 - z0) / step));
  const e = step * 0.5;
  const pts = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: nz + 1 }, (_, j): V3 => {
    const x = x0 + ((x1 - x0) * i) / nx;
    const z = z0 + ((z1 - z0) * j) / nz;
    return [x, h(x, z), z];
  }));
  const nrm = pts.map((row) => row.map(([x, , z]): V3 => vUnit([-(h(x + e, z) - h(x - e, z)) / (2 * e), 1, -(h(x, z + e) - h(x, z - e)) / (2 * e)])));
  const geos: Record<string, Geo> = {};
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const m = mat(x0 + ((x1 - x0) * (i + 0.5)) / nx, z0 + ((z1 - z0) * (j + 0.5)) / nz);
      if (m) (geos[m] ??= new Geo()).quadN(pts[i][j], pts[i + 1][j], pts[i + 1][j + 1], pts[i][j + 1], nrm[i][j], nrm[i + 1][j], nrm[i + 1][j + 1], nrm[i][j + 1]);
    }
  for (const [m, g] of Object.entries(geos)) part(piece, m, g);
}

/** A copy of g turned by `a` about the x axis through (y, z) = (py, pz) (positions and normals): a block on its side. */
function leanX(g: Geo, a: number, py = 0, pz = 0): Geo {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const out = new Geo();
  for (let i = 0; i < g.pos.length; i += 3) {
    const y = g.pos[i + 1] - py;
    const z = g.pos[i + 2] - pz;
    out.pos.push(g.pos[i], py + y * c - z * s, pz + y * s + z * c);
    out.nrm.push(g.nrm[i], g.nrm[i + 1] * c - g.nrm[i + 2] * s, g.nrm[i + 1] * s + g.nrm[i + 2] * c);
  }
  out.idx.push(...g.idx);
  return out;
}

/** A slack fabric tube along `path` (a deflated slide, a blower hose): an oval `halfW` wide and `halfH` tall, pressed
 *  flat underneath, its width wobbling and its skin creased (seeded), closed at both ends. */
function slumpTube(path: V3[], halfW: number, halfH: number, seed: number, ringN = 16, steps = 6): Geo {
  const pts = catmull(path, steps);
  const L = pts.length - 1;
  const rings = pts.map((p, i) => {
    const t = vUnit(vSub(pts[Math.min(L, i + 1)], pts[Math.max(0, i - 1)]));
    let side = vCross(t, [0, 1, 0]);
    side = Math.hypot(...side) < 1e-3 ? [0, 0, 1] : vUnit(side);
    const up = vCross(side, t);
    const s = i / L;
    const w = halfW * (0.82 + 0.36 * noise2(s * 7, 0.5, seed)) * (i === 0 || i === L ? 0.92 : 1);
    const hh = halfH * (0.7 + 0.6 * noise2(s * 5, 3.5, seed));
    return Array.from({ length: ringN }, (_, k): V3 => {
      const a = (k / ringN) * Math.PI * 2;
      const crease = 1 + 0.07 * Math.sin(a * 3 + s * 31 + seed) + 0.05 * (noise2(s * 23, k * 0.7, seed + 1) - 0.5);
      const cy = Math.sin(a) * hh * (Math.sin(a) < 0 ? 0.3 : 1);
      return vAdd(p, vAdd(vMul(side, Math.cos(a) * w * crease), vMul(up, cy * crease)));
    });
  });
  const g = loft(rings, true);
  addTo(g, cap(rings[0], vMul(vUnit(vSub(pts[1], pts[0])), -1)));
  addTo(g, cap(rings[L], vUnit(vSub(pts[L], pts[L - 1]))));
  return g;
}

const PVC = ["pvc_red", "pvc_blue", "pvc_yellow", "pvc_green"];

// ---- the turf and the puzzle mat ---------------------------------------------------------------------------------

/** The play area's artificial turf: two 4 m rolls laid side by side (a seam down the middle), a black binding tape all
 *  round, the north-east corner kicked up. Balls escaped from the pit, a child's sock. 10 by 8 m, a decal (walked on). */
function playTurf(): Piece {
  const [hx, hz] = [5.0, 4.0];
  const t = 0.02;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: t }, radius: 0.5, decal: true, refine: 0.5 };
  const lift = (x: number, z: number) => {
    const u = Math.max(0, (x - (hx - 0.8)) / 0.8);
    const v = Math.max(0, (-z - (hz - 0.8)) / 0.8);
    return 0.07 * (u * v) ** 1.4;
  };
  const tape = 0.04;
  heightfield(piece, -hx + tape, hx - tape, -hz + tape, hz - tape, 0.2, (x, z) => t + lift(x, z) + 0.003 * noise2(x * 3, z * 3, 5), () => "turf");
  // the binding tape: from the floor up over the cut edge and 4 cm onto the pile, following the curled corner
  const bind = band(0, 0, hx, hz, 0.03, [[0, 0.0005], [0.003, 0.003], [0.004, t - 0.002], [0.001, t + 0.003], [-tape * 0.5, t + 0.0035], [-tape - 0.002, t + 0.001]], 2);
  part(piece, "cloth_black", warped(bind, ([x, y, z]) => [x, y + lift(x, z), z]));
  // the seam, a rib where the rolls meet
  fine(piece, "turf", tubePath([[-hx + tape, t + 0.001, 0], [hx - tape, t + 0.001, 0]], 0.004, 0.004, 5, 1));
  // balls that got out of the pit (it stands at about x 2.6, z 1.8 on the turf), and a sock
  const r = rng(808);
  const colors = ["candy_red", "candy_yellow", "candy_blue", "candy_green", "candy_orange", "candy_purple", "candy_white"];
  for (let k = 0; k < 26; k++) {
    const a = r() * Math.PI * 2;
    const d = 1.4 + r() * r() * 2.6;
    const [bx, bz] = [2.6 + Math.cos(a) * d, 1.8 + Math.sin(a) * d * 0.8];
    if (Math.abs(bx) > hx - 0.1 || Math.abs(bz) > hz - 0.1) continue;
    fine(piece, pick(r, colors), ball(bx, t + 0.034, bz, 0.036, 8));
  }
  const sock: V3[] = [[-1.2, t + 0.012, -2.4], [-1.05, t + 0.014, -2.35], [-0.95, t + 0.012, -2.28], [-0.9, t + 0.013, -2.18]];
  fine(piece, "cloth_pink", warped(tubePath(sock, 0.024, 0.02, 7, 3), ([x, y, z]) => [x, t + (y - t) * 0.45, z]));
  return piece;
}

/** A yellow puzzle mat of EVA foam tiles (60 cm, 12 mm thick, a blue or red one here and there), interlocking by
 *  trapezoid teeth, with sloped border strips; one tile pulled loose and dropped askew. 3.6 m square, a decal. */
function playFoam(): Piece {
  const n = 6;
  const s = 0.6;
  const t = 0.012;
  const h = (n * s) / 2;
  const piece: Piece = { parts: {}, collider: { hx: h, hz: h, h: t }, radius: 0.5, decal: true, refine: 0.4 };
  const loose = [4, 1];
  // one edge from a to b (a tile's own outline runs anticlockwise in x, z), its teeth out (+1), sockets in (-1) or straight (0)
  const edge = (a: [number, number], b: [number, number], sign: number): [number, number][] => {
    const pts: [number, number][] = [a];
    if (sign) {
      const d: [number, number] = [b[0] - a[0], b[1] - a[1]];
      const L = Math.hypot(...d);
      const u: [number, number] = [d[0] / L, d[1] / L];
      const o: [number, number] = [u[1], -u[0]]; // outward, for an anticlockwise outline
      for (const c of [0.28, 0.72]) {
        const at = (f: number, w: number, dep: number): [number, number] => [a[0] + u[0] * (L * f + w) + o[0] * dep, a[1] + u[1] * (L * f + w) + o[1] * dep];
        pts.push(at(c, -0.05, 0), at(c, -0.034, sign * 0.03), at(c, 0.034, sign * 0.03), at(c, 0.05, 0));
      }
    }
    return pts;
  };
  const tile = (i: number, j: number): [number, number][] => {
    const [x0, z0] = [-h + i * s + 0.0006, -h + j * s + 0.0006];
    const [x1, z1] = [x0 + s - 0.0012, z0 + s - 0.0012];
    return [
      ...edge([x0, z0], [x1, z0], j === 0 ? 0 : -1), // -z
      ...edge([x1, z0], [x1, z1], i === n - 1 ? 0 : 1), // +x
      ...edge([x1, z1], [x0, z1], j === n - 1 ? 0 : 1), // +z
      ...edge([x0, z1], [x0, z0], i === 0 ? 0 : -1), // -x
    ];
  };
  const slab = (outline: [number, number][], cx: number, cz: number): Geo => {
    const inset = (p: [number, number], d: number): [number, number] => {
      const l = Math.hypot(p[0] - cx, p[1] - cz) || 1;
      return [p[0] - ((p[0] - cx) / l) * d, p[1] - ((p[1] - cz) / l) * d];
    };
    const ring = (y: number, d: number) => outline.map((p): V3 => { const q = inset(p, d); return [q[0], y, q[1]]; });
    const top = ring(t, 0.0025);
    const g = loft([ring(0.0004, 0), ring(t - 0.0025, 0), top], true, [cx, t / 2, cz]);
    addTo(g, cap(top, [0, 1, 0], [cx, t, cz]));
    return g;
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const m = i === 1 && j === 4 ? "foam_red" : (i === 3 && j === 3) || (i === 5 && j === 0) ? "foam_blue" : "foam_yellow";
      const [cx, cz] = [-h + (i + 0.5) * s, -h + (j + 0.5) * s];
      const g = slab(tile(i, j), cx, cz);
      if (i === loose[0] && j === loose[1]) {
        // pulled out and dropped half over its neighbours: turned, and leaning on the mat
        part(piece, m, placed(leanZ(placed(g, 0, -cx, 0, -cz), 0.05, 0, 0), 0.24, cx + 0.31, t + 0.004, cz + 0.22)); // its hole shows the floor
      } else part(piece, m, g);
    }
  // the border strips: a sloped edge all round, cut where the tiles' straight outer edges meet it
  part(piece, "foam_yellow", band(0, 0, h, h, 0.006, [[0.05, 0.0004], [0.048, 0.0025], [0.004, t - 0.0015], [0, t - 0.0005]], 1));
  return piece;
}

// ---- the giant foam blocks, the cube seats -----------------------------------------------------------------------

/** One giant foam building block, `nx` by `nz` studs of `u` and `h` tall, vinyl over foam: a soft body, welts sewn
 *  round its top and bottom edges, round studs. Built at the origin standing on y = 0. */
function foamBlockGeo(nx: number, nz: number, u = 0.15, h = 0.15, studR = 0.045, studH = 0.035): Geo {
  const [hx, hz] = [(nx * u) / 2 - 0.002, (nz * u) / 2 - 0.002];
  const g = softBox(-hx, hx, 0, h, -hz, hz, { r: 0.028, e: 0.022, steps: 2, corner: 2 });
  for (const y of [0.016, h - 0.016]) addTo(g, band(0, 0, hx - 0.002, hz - 0.002, 0.026, cord(0.0035, y, 0.0045, 4), 2));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const [x, z] = [-hx + (i + 0.5) * u, -hz + (j + 0.5) * u];
      addTo(g, lathe(x, z, [[studR + 0.005, h - 0.002], [studR + 0.003, h + 0.004], [studR, h + 0.006], [studR, h + studH - 0.009], [studR * 0.86, h + studH - 0.001], [studR * 0.4, h + studH], [0, h + studH]], 12)); // the stud and its welt
    }
  return g;
}

type BlockSpec = { m: string; nx: number; nz: number; x: number; y: number; z: number; yaw: number; tilt?: number; roll?: number };
/** Blocks placed in the piece: each turned by yaw, leaned by tilt (about its z) and roll (about its x), its centre
 *  of footprint at (x, z) and its foot at y. */
function blocks(piece: Piece, list: BlockSpec[]) {
  for (const b of list) {
    let g = foamBlockGeo(b.nx, b.nz);
    if (b.roll) g = leanX(g, b.roll, 0.075, 0);
    if (b.tilt) g = leanZ(g, b.tilt, 0, 0);
    part(piece, b.m, placed(g, b.yaw, b.x, b.y, b.z));
  }
}

/** Towers of foam blocks stacked by children and left standing: three columns of two-stud blocks, the tall one's top
 *  knocked crooked, a few at their feet. */
function playBlocksTower(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.42, hz: 0.38, h: 1.45 }, radius: 0.6, refine: 0.3, farError: 0.02 };
  const r = rng(515);
  const list: BlockSpec[] = [];
  const column = (x: number, z: number, n: number, yaw0: number, seed: number) => {
    let k0 = seed;
    for (let k = 0; k < n; k++) {
      const top = k === n - 1;
      list.push({ m: PVC[(k + k0) % PVC.length], nx: 2, nz: 1, x: x + (r() - 0.5) * 0.02, y: k * 0.15 + (top && n > 7 ? 0.004 : 0), z: z + (r() - 0.5) * 0.02, yaw: yaw0 + (r() - 0.5) * 0.12 + (k % 3 === 2 ? Math.PI / 2 : 0), tilt: top && n > 7 ? 0.22 : 0 });
      if (r() < 0.3) k0++;
    }
  };
  column(-0.18, -0.12, 9, 0.1, 0);
  column(0.17, -0.1, 6, -0.2, 2);
  column(0.02, 0.2, 4, 0.4, 1);
  list.push({ m: "pvc_red", nx: 2, nz: 1, x: 0.3, y: 0, z: 0.25, yaw: 1.1, roll: Math.PI / 2 });
  list.push({ m: "pvc_yellow", nx: 1, nz: 1, x: -0.3, y: 0, z: 0.22, yaw: 0.4 });
  blocks(piece, list);
  return piece;
}

/** Blocks tipped out and left on the floor: a wall of three half built, two stacked, the rest lying where they fell. */
function playBlocksLoose(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.62, hz: 0.5, h: 0.32 }, radius: 0.75, refine: 0.3, farError: 0.02 };
  const r = rng(616);
  const list: BlockSpec[] = [
    { m: "pvc_blue", nx: 2, nz: 1, x: -0.35, y: 0, z: -0.3, yaw: 0.05 },
    { m: "pvc_green", nx: 2, nz: 1, x: -0.05, y: 0, z: -0.3, yaw: 0.02 },
    { m: "pvc_red", nx: 2, nz: 1, x: -0.2, y: 0.15, z: -0.3, yaw: 0.04 },
    { m: "pvc_yellow", nx: 2, nz: 1, x: 0.35, y: 0, z: 0.15, yaw: 0.9 },
    { m: "pvc_blue", nx: 1, nz: 1, x: 0.35, y: 0.15, z: 0.15, yaw: 0.6 },
  ];
  for (let k = 0; k < 8; k++) {
    const side = r() < 0.4;
    list.push({ m: PVC[k % PVC.length], nx: r() < 0.6 ? 2 : 1, nz: 1, x: (r() - 0.5) * 1.05, y: 0, z: (r() - 0.5) * 0.85, yaw: r() * Math.PI, roll: side ? Math.PI / 2 : 0 });
  }
  // keep them apart: drop those that would sink into another (a rough test on their footprints)
  const kept: BlockSpec[] = [];
  for (const b of list) if (b.y > 0 || !kept.some((o) => o.y === 0 && Math.hypot(o.x - b.x, o.z - b.z) < 0.24)) kept.push(b);
  blocks(piece, kept);
  return piece;
}

/** A foam cube seat: a 40 cm vinyl cube with four studs, welts on every edge, a carry strap on one side. */
function playCube(m: string): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.2, hz: 0.2, h: 0.45 }, radius: 0.3, refine: 0.2 };
  part(piece, m, foamBlockGeo(2, 2, 0.2, 0.4, 0.06, 0.04));
  fine(piece, m, tubePath([[0.202, 0.3, -0.07], [0.215, 0.32, -0.035], [0.215, 0.32, 0.035], [0.202, 0.3, 0.07]], 0.008, 0.008, 6, 3)); // the strap
  for (const z of [-0.07, 0.07]) fine(piece, m, softBox(0.199, 0.205, 0.285, 0.315, z - 0.012, z + 0.012, TINY)); // stitched tabs
  return piece;
}

/** A vinyl bean bag, sat in and left: a squat pear on the floor, a hollow where the last child sat, six gores with
 *  welted seams, a carry loop on top and a zip flap low at the back. */
function playBeanBag(m: string, seed: number): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.42, hz: 0.42, h: 0.58 }, radius: 0.5, refine: 0.2 };
  const R = 0.43;
  const H = 0.6;
  const NT = 30;
  const NP = 12;
  const surf = (phi: number, th: number): V3 => {
    // phi from the bottom (-pi/2) to the top (pi/2); the bag spreads where it meets the floor and rises at the back (-x)
    const c = Math.cos(phi);
    const sy = (Math.sin(phi) + 1) / 2;
    let rr = R * (c ** 0.7) * (1 + 0.12 * (1 - sy) ** 2) * (1 + 0.035 * Math.sin(th * 6) * c) * (1 + 0.05 * (noise2(th * 2.5, phi * 3, seed) - 0.5));
    let y = H * sy ** 0.9;
    const x0 = Math.cos(th);
    y *= 1 + 0.16 * -x0 * sy; // the back stands higher
    // the seat: a hollow on top, toward the front
    const px = rr * x0;
    const pz = rr * Math.sin(th);
    const d = Math.hypot(px - 0.1, pz);
    y -= 0.16 * Math.exp(-((d / 0.2) ** 2)) * sy ** 2;
    if (phi < -1.2) { rr *= 1.02; y = Math.max(y, 0.004); }
    return [rr * x0, y, rr * Math.sin(th)];
  };
  const rings: V3[][] = [];
  for (let p = 0; p <= NP; p++) {
    const phi = -Math.PI / 2 + (Math.PI * p) / NP;
    rings.push(Array.from({ length: NT }, (_, k) => surf(phi, (k / NT) * Math.PI * 2)));
  }
  part(piece, m, loft(rings.slice(1, NP), true, [0, 0.25, 0]));
  part(piece, m, cap(rings[1], [0, -1, 0]));
  part(piece, m, cap(rings[NP - 1], [0, 1, 0]));
  // the gores' welts, from the bottom to the top, standing a few millimetres off the skin
  for (let k = 0; k < 6; k++) {
    const th = (k / 6) * Math.PI * 2 + 0.26;
    const line: V3[] = [];
    for (let p = 1; p < NP; p++) {
      const phi = -Math.PI / 2 + (Math.PI * p) / NP;
      const q = surf(phi, th);
      const o = vUnit([q[0], (q[1] - 0.25) * 0.6, q[2]]);
      line.push(vAdd(q, vMul(o, 0.004)));
    }
    fine(piece, m, tubePath(line, 0.0055, 0.0055, 5, 2));
  }
  const top = surf(Math.PI / 2 - Math.PI / NP, Math.PI);
  fine(piece, m, tubePath([vAdd(top, [-0.05, 0, -0.06]), vAdd(top, [-0.07, 0.06, -0.02]), vAdd(top, [-0.07, 0.06, 0.03]), vAdd(top, [-0.05, 0, 0.07])], 0.012, 0.012, 7, 3)); // the loop
  const z0 = surf(-1.0, Math.PI);
  fine(piece, "cloth_black", tubePath([vAdd(z0, [-0.012, 0, -0.16]), vAdd(z0, [-0.018, 0.01, 0]), vAdd(z0, [-0.012, 0, 0.16])], 0.006, 0.006, 5, 4)); // the zip
  fine(piece, "chrome", orient(softBox(-0.008, 0.008, 0, 0.004, -0.02, 0.02, TINY), [-1, 0, 0], vAdd(z0, [-0.02, 0.008, 0.16]))); // its pull
  return piece;
}

// ---- the ball pit, the bounce house ------------------------------------------------------------------------------

/** A padded ball pit, 2.4 m square: vinyl wall cushions between round corner posts, a bolster along each top, a foam
 *  step up on the north side, plastic balls heaped inside (deeper where children pushed them), and the red inflatable
 *  slide that ran into it, slumped over the east wall with its blower off. */
function playBallPit(): Piece {
  const h = 1.2;
  const H = 0.58;
  const w = 0.22;
  const piece: Piece = {
    parts: {}, collider: { hx: h, hz: h + 0.55, h: H + 0.1 }, radius: 1.6, refine: 0.4, farError: 0.03, coarse: {}, lod: 0.6,
    solids: [{ x0: -h, x1: h, z0: -h, z1: h, h: H + 0.1 }, { x0: -0.45, x1: 0.45, z0: -h - 0.6, z1: -h, h: 0.4 }, { x0: h, x1: h + 0.75, z0: -0.45, z1: 0.55, h: 0.25 }],
  };
  // the corner posts: padded columns with a domed cap and a welt
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [x, z] = [sx * (h - 0.16), sz * (h - 0.16)];
    part(piece, "pvc_red", lathe(x, z, [[0.15, 0.0], [0.16, 0.02], [0.16, H + 0.02], [0.14, H + 0.07], [0.08, H + 0.1], [0, H + 0.105]], 18));
    fine(piece, "pvc_red", lathe(x, z, cord(0.162, H + 0.025, 0.006, 4), 18));
  }
  // the walls between them: a cushion each, its face quilted in two panels, a yellow bolster along the top
  for (let k = 0; k < 4; k++) {
    const yaw = (k * Math.PI) / 2;
    const at = (g: Geo) => placed(g, yaw, 0, 0, 0);
    const m = k % 2 ? "pvc_blue" : "pvc_green";
    part(piece, m, at(softBox(h - w, h, 0, H - 0.08, -h + 0.28, h - 0.28, { r: 0.05, e: 0.04, steps: 2, corner: 2 })));
    fine(piece, m, at(tubePath([[h + 0.004, 0.06, 0], [h + 0.004, H - 0.12, 0]], 0.006, 0.006, 5, 1))); // the quilting seam
    part(piece, "pvc_yellow", at(tubePath([[h - w / 2, H - 0.04, -h + 0.3], [h - w / 2, H - 0.035, 0], [h - w / 2, H - 0.04, h - 0.3]], 0.085, 0.085, 12, 4)));
    fine(piece, "pvc_yellow", at(tubePath([[h - w / 2 + 0.084, H - 0.04, -h + 0.3], [h - w / 2 + 0.084, H - 0.04, h - 0.3]], 0.005, 0.005, 4, 1)));
  }
  part(piece, "pvc_blue", softBox(-h + w, h - w, 0, 0.03, -h + w, h - w, SMALL)); // the floor pad
  // the balls: a top layer on a heap, higher in the south-west corner where they were pushed; under it, a bed of the
  // same colours for the far version
  const r = rng(1234);
  const colors = ["candy_red", "candy_yellow", "candy_blue", "candy_green", "candy_orange", "candy_purple", "candy_white"];
  const heap = (x: number, z: number) => 0.38 + 0.08 * Math.exp(-(((x + 0.6) / 0.6) ** 2 + ((z - 0.6) / 0.6) ** 2)) - 0.05 * Math.exp(-(((x - 0.5) / 0.4) ** 2 + ((z + 0.4) / 0.4) ** 2));
  const br = 0.036;
  const lim = h - w - br;
  for (let row = 0, z = -lim; z <= lim; z += br * 1.85, row++)
    for (let x = -lim + (row % 2 ? br * 1.0 : 0); x <= lim; x += br * 2.05) {
      const jx = x + (r() - 0.5) * 0.012;
      const jz = z + (r() - 0.5) * 0.012;
      fine(piece, pick(r, colors), ball(jx, heap(jx, jz) + (r() - 0.5) * 0.02, jz, br, 5));
    }
  for (let x = -lim; x < lim; x += 0.48) for (let z = -lim; z < lim; z += 0.48) farOnly(piece, pick(r, colors), softBox(x, Math.min(x + 0.48, lim), 0.03, heap(x + 0.24, z + 0.24) + br, z, Math.min(z + 0.48, lim), SMALL));
  // a few balls over the wall, on the floor round it
  for (let k = 0; k < 9; k++) {
    const a = r() * Math.PI * 2;
    const d = h + 0.15 + r() * 0.5;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    if (z < -h - 0.05 && Math.abs(x) < 0.5) continue; // not on the step
    fine(piece, pick(r, colors), ball(x, br, z, br, 6));
  }
  // the step up on the north side (-z): two foam treads
  part(piece, "pvc_red", softBox(-0.42, 0.42, 0, 0.2, -h - 0.58, -h - 0.01, { r: 0.04, e: 0.035, steps: 2, corner: 2 }));
  part(piece, "pvc_blue", softBox(-0.42, 0.42, 0, 0.4, -h - 0.29, -h - 0.01, { r: 0.04, e: 0.035, steps: 2, corner: 2 }));
  for (const [y, z0, z1] of [[0.2, -h - 0.58, -h - 0.29], [0.4, -h - 0.29, -h - 0.01]] as const) fine(piece, "pvc_yellow", band(0, (z0 + z1) / 2, 0.42, (z1 - z0) / 2, 0.04, cord(0.002, y - 0.014, 0.004, 4), 2));
  // the slide, slumped: from its foot on the floor east of the pit up over the bolster and down into the balls
  const slide: V3[] = [[h + 0.7, 0.04, 0.35], [h + 0.42, 0.06, 0.28], [h + 0.12, 0.33, 0.18], [h - 0.12, H + 0.06, 0.1], [h - 0.45, 0.5, 0.05], [h - 0.85, 0.44, 0.1]];
  part(piece, "pvc_red", slumpTube(slide, 0.3, 0.075, 7, 18, 6));
  const rail: V3[] = slide.map(([x, y, z]) => [x, y + 0.07, z - 0.27]);
  part(piece, "pvc_yellow", slumpTube(rail, 0.07, 0.05, 9, 10, 6)); // its side bolster
  // where the slide's blower hose was: the hose lying flat, its inlet sleeve tied off with a strap
  const hose: V3[] = [[h + 0.6, 0.03, 0.6], [h + 0.62, 0.03, 0.85], [h + 0.5, 0.03, 1.05]];
  part(piece, "pvc_red", slumpTube(hose, 0.11, 0.025, 11, 12, 5));
  fine(piece, "cloth_black", lathe(h + 0.6, 0.72, [[0.0, 0.0], [0.09, 0.0], [0.09, 0.05], [0, 0.05]], 10));
  return piece;
}

/** The bounce house with its blower off, 4 m square: the castle's walls fallen into a heap of red vinyl round a blue
 *  floor, the yellow bolsters along their tops, black mesh windows, a green tower at each corner slumped into a pile
 *  (the one at the back left still half up, held by its baffles, bent over), the purple turret cones flopped on the
 *  heaps, the entry flap out front (+x), welted seams. The blower stands on the south side (+z) on its feet, its
 *  hose slack; sandbags hold the corners by straps to D-rings. */
function playCastle(): Piece {
  const B = 2.0; // half the inflated base
  const piece: Piece = {
    parts: {}, collider: { hx: 2.3, hz: 2.3, h: 1.35 }, radius: 2.4, refine: 0.5, farError: 0.04, coarse: {},
    solids: [{ x0: -2.3, x1: 2.75, z0: -2.3, z1: 2.3, h: 1.35 }, { x0: -1.25, x1: -0.55, z0: 2.3, z1: 3.05, h: 0.62 }],
  };
  const S = 31;
  const standing: [number, number] = [-1.72, -1.72]; // the tower still half up
  const along = (x: number, z: number) => (Math.abs(x) > Math.abs(z) ? z * Math.sign(x) + (x > 0 ? 0 : 8) : x * -Math.sign(z) + (z > 0 ? 4 : 12));
  const H = (x: number, z: number) => {
    const d = B - Math.max(Math.abs(x), Math.abs(z)); // inside the inflated outline (negative outside)
    const front = x > B - 0.9 && Math.abs(z) < 0.75; // the entry: no wall
    let y = 0.11 + 0.03 * noise2(x * 2.2, z * 2.2, S);
    const ridge = (front ? 0.12 : 0.44) * Math.exp(-(((d - 0.3) / 0.33) ** 2)) * (0.55 + 0.6 * noise2(along(x, z) * 1.4, 0.5, S + 1));
    y = smax(y, ridge + 0.05);
    for (const [cx, cz] of [[B - 0.28, B - 0.28], [-B + 0.28, B - 0.28], [B - 0.28, -B + 0.28], [-B + 0.28, -B + 0.28]]) {
      const rc = Math.hypot(x - cx, z - cz);
      const half = Math.abs(cx - standing[0]) < 0.5 && Math.abs(cz - standing[1]) < 0.5;
      const a = Math.atan2(z - cz, x - cx);
      // a tower's skin fallen in folds: a low, lopsided pile, lobed where the panels lie over each other
      const R = 0.78 * (0.75 + 0.5 * noise2(Math.cos(a) * 1.6 + cx, Math.sin(a) * 1.6 + cz, S + 4));
      const pile = (half ? 0.3 : 0.4 + 0.12 * noise2(cx, cz, S)) * Math.exp(-((rc / R) ** 2)) * (1 + 0.16 * Math.sin(a * 4 + cx * 3) * Math.min(1, rc / 0.25));
      y = smax(y, pile);
    }
    // fabric creases, and the hem out on the floor beyond the base
    y += 0.022 * (noise2(x * 5.5, z * 5.5, S + 2) - 0.5) + 0.018 * Math.abs(Math.sin(x * 2.1 + z * 1.3 + 3 * noise2(x, z, S + 3))) ** 6;
    if (d < 0) y *= Math.max(0, Math.min(1, (d + 0.28) / 0.3)) ** 1.5;
    if (front && x > B) y = Math.max(y, 0.09 * Math.max(0, Math.min(1, (2.72 - x) / 0.2)) * (1 + 0.15 * noise2(z * 4, x, S)));
    return Math.max(0.002, y);
  };
  const region = (x: number, z: number): string | null => {
    const d = B - Math.max(Math.abs(x), Math.abs(z));
    const front = x > B - 0.9 && Math.abs(z) < 0.75;
    if (front && x > B - 0.25) return x < 2.72 ? "pvc_yellow" : null; // the entry flap
    if (d < -0.3) return null;
    if (Math.min(Math.hypot(x - (B - 0.28), z - (B - 0.28)), Math.hypot(x + B - 0.28, z - (B - 0.28)), Math.hypot(x - (B - 0.28), z + B - 0.28), Math.hypot(x + B - 0.28, z + B - 0.28)) < 0.62) return "pvc_green";
    if (d > 0.68) return "pvc_blue";
    if (d > 0.2 && d < 0.42 && !front) return "pvc_yellow";
    const sc = Math.abs(x) > Math.abs(z) ? z : x; // along this side
    const win = d >= 0.42 && d <= 0.66 && !front && Math.abs(Math.abs(sc) - 0.95) < 0.38; // two windows a side
    return win ? "net_black" : "pvc_red";
  };
  heightfield(piece, -2.3, 2.75, -2.3, 2.3, 0.065, H, region);
  // the welts along the colour seams: round the floor, along the bolsters
  for (const [d, m] of [[0.68, "pvc_blue"], [0.42, "pvc_red"], [0.2, "pvc_yellow"]] as const) {
    const q = B - d;
    const loop: V3[] = [];
    for (let k = 0; k <= 96; k++) {
      const a = (k / 96) * Math.PI * 2;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const s = q / Math.max(Math.abs(cx), Math.abs(cz));
      const [x, z] = [cx * s, cz * s];
      if (x > B - 0.9 && Math.abs(z) < 0.75 && d < 0.6) { if (loop.length > 1) fine(piece, m, tubePath(loop.splice(0), 0.007, 0.007, 5, 1)); else loop.length = 0; continue; }
      loop.push([x, H(x, z) + 0.004, z]);
    }
    if (loop.length > 1) fine(piece, m, tubePath(loop, 0.007, 0.007, 5, 1));
  }
  // the tower still half up, bent over the castle, its cone hanging off the end
  const tower: V3[] = [[standing[0], 0.1, standing[1]], [standing[0] + 0.02, 0.6, standing[1] + 0.02], [standing[0] + 0.12, 1.02, standing[1] + 0.12], [standing[0] + 0.38, 1.24, standing[1] + 0.38], [standing[0] + 0.66, 1.16, standing[1] + 0.66]];
  part(piece, "pvc_green", slumpTube(tower, 0.31, 0.3, 21, 18, 6));
  const tip = tower[tower.length - 1];
  const cone = lathe(0, 0, [[0, 0], [0.34, 0.0], [0.36, 0.04], [0.22, 0.24], [0.08, 0.42], [0, 0.48]], 16);
  const dirTip = vUnit(vSub(tip, tower[tower.length - 2]));
  // its cone hangs limp off the end: squashed flat, the point folded down the tower's outer side
  const limp = warped(cone, ([x, y, z]) => [x * (1 + 0.12 * Math.sin(y * 9)) + (y / 0.48) ** 2 * 0.22, y * 0.9, z * (0.55 - 0.25 * (y / 0.48))]);
  const hang = vUnit(vAdd(vMul(dirTip, 0.35), [0, -1, 0]));
  part(piece, "pvc_purple", orient(limp, hang, vAdd(tip, vMul(dirTip, 0.12))));
  fine(piece, "pvc_yellow", orient(warped(lathe(0, 0, cord(0.345, 0.01, 0.018, 5), 16), ([x, y, z]) => [x, y, z * 0.55]), hang, vAdd(tip, vMul(dirTip, 0.12)))); // the cone's rim bolster
  // the other three cones, flopped flat on their piles
  for (const [cx, cz, yaw] of [[B - 0.28, B - 0.28, 0.6], [-B + 0.28, B - 0.28, 2.4], [B - 0.28, -B + 0.28, -1.0]] as const) {
    // slid off its pile: lying on its side, flattened, the tip folded under, the rim draped over the pile
    const flat = warped(cone, ([x, y, z]) => {
      const u = y / 0.48;
      return [x * 1.2 + u * 0.55, 0.05 + Math.max(0, 0.12 - Math.abs(x) * 0.25) * (1 - u) + 0.015 * Math.sin(z * 17 + u * 5), z * (1.25 - 0.4 * u)];
    });
    const off = 0.35;
    const [px, pz] = [cx + Math.cos(yaw) * off, cz - Math.sin(yaw) * off];
    part(piece, "pvc_purple", placed(flat, yaw, px, H(px, pz) - 0.06, pz));
  }
  // D-rings at three corners, a sandbag strapped to each
  for (const [cx, cz] of [[B + 0.05, B + 0.05], [-B - 0.05, B + 0.05], [B + 0.05, -B - 0.05]] as const) {
    const out = vUnit([Math.sign(cx), 0, Math.sign(cz)]);
    const ring: V3 = [cx, 0.05, cz];
    fine(piece, "chrome", orient(lathe(0, 0, cord(0.025, 0, 0.005, 6), 10), vUnit([out[0], 0.3, out[2]]), ring));
    const bag: V3 = vAdd(ring, vMul(out, 0.42));
    part(piece, "cloth_khaki", placed(softBox(-0.22, 0.22, 0, 0.13, -0.13, 0.13, { r: 0.08, e: 0.06, steps: 2, corner: 2, crown: 0.03 }), Math.atan2(-out[2], out[0]) + Math.PI / 2, bag[0], 0, bag[2]));
    fine(piece, "cloth_black", tubePath([ring, vAdd(ring, vMul(out, 0.18)), [bag[0], 0.13, bag[2]], vAdd([bag[0], 0.14, bag[2]], vMul(out, 0.12))], 0.008, 0.008, 4, 3));
  }
  // the blower, on the south side: a molded snail housing on two runners, the intake grille, its switch box and cord
  const [bx, bz] = [-0.9, 2.72];
  part(piece, "rest_blue", orient(lathe(0, 0, [[0, -0.13], [0.2, -0.13], [0.23, -0.11], [0.24, 0.0], [0.23, 0.11], [0.2, 0.13], [0, 0.13]], 22), [1, 0, 0], [bx, 0.3, bz]));
  part(piece, "rest_blue", softBox(bx - 0.13, bx + 0.13, 0.38, 0.56, bz - 0.24, bz - 0.05, { r: 0.05, e: 0.03, steps: 2, corner: 2 })); // the outlet's neck
  part(piece, "rest_blue", orient(lathe(0, 0, [[0.1, 0], [0.11, 0.02], [0.11, 0.1], [0.1, 0.12]], 16), [0, 0, -1], [bx, 0.47, bz - 0.24])); // the outlet sleeve
  for (const x of [bx - 0.1, bx + 0.1]) part(piece, "tv_plastic", softBox(x - 0.02, x + 0.02, 0.0, 0.08, bz - 0.22, bz + 0.22, { r: 0.015, e: 0.012, steps: 2, corner: 2 })); // runners
  for (const rr of [0.06, 0.11, 0.16]) fine(piece, "chrome", orient(lathe(0, 0, cord(rr, 0, 0.004, 4), 20), [1, 0, 0], [bx + 0.135, 0.3, bz]));
  for (const a of [0, Math.PI / 2]) fine(piece, "chrome", tubePath([[bx + 0.137, 0.3 + Math.sin(a) * 0.17, bz + Math.cos(a) * 0.17], [bx + 0.137, 0.3 - Math.sin(a) * 0.17, bz - Math.cos(a) * 0.17]], 0.004, 0.004, 4, 1));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; fine(piece, "chrome", orient(boltHead(0.006, false), [1, 0, 0], [bx + 0.13, 0.3 + Math.sin(a) * 0.205, bz + Math.cos(a) * 0.205])); }
  fine(piece, "tv_plastic", tubePath([[bx, 0.52, bz + 0.15], [bx, 0.64, bz + 0.1], [bx, 0.64, bz - 0.02], [bx, 0.55, bz - 0.06]], 0.014, 0.014, 6, 3)); // the handle
  part(piece, "tv_plastic", softBox(bx - 0.17, bx - 0.125, 0.18, 0.3, bz + 0.05, bz + 0.15, AS)); // the switch box
  fine(piece, "arcade_red", softBox(bx - 0.18, bx - 0.165, 0.23, 0.26, bz + 0.08, bz + 0.12, TINY)); // the switch, off
  fine(piece, "tv_plastic", tubePath([[bx - 0.17, 0.2, bz + 0.1], [bx - 0.3, 0.02, bz + 0.18], [bx - 0.9, 0.008, bz + 0.25], [bx - 1.6, 0.008, bz + 0.1]], 0.006, 0.006, 5, 3)); // the cord, off to the floor box
  // the hose, slack: from the outlet down to the floor and into the castle's side
  part(piece, "pvc_red", slumpTube([[bx, 0.47, bz - 0.33], [bx, 0.25, bz - 0.46], [bx + 0.03, 0.07, bz - 0.56], [bx + 0.08, 0.2, 1.95]], 0.15, 0.06, 31, 14, 5));
  fine(piece, "cloth_black", orient(lathe(0, 0, [[0.118, 0], [0.126, 0], [0.126, 0.05], [0.118, 0.05]], 16), [0, 0, -1], [bx, 0.47, bz - 0.3])); // the hose's strap
  return piece;
}

// ---- the shoe cubby, the board, the stanchions ------------------------------------------------------------------

/** A child's sneaker, lying at (x, y, z) pointing along yaw (+x when 0): a rubber sole with a toe bumper, the upper, a
 *  strap. `s` scales it (1: about 17 cm). */
function kidShoe(piece: Piece, upper: string, x: number, y: number, z: number, yaw: number, s = 1, onSide = 0) {
  const g = softBox(-0.085 * s, 0.085 * s, 0, 0.018 * s, -0.032 * s, 0.032 * s, { r: 0.03 * s, e: 0.008 * s, steps: 2, corner: 3 });
  const up = warped(lathe(0, 0, [[0, 0.015 * s], [0.07 * s, 0.015 * s], [0.075 * s, 0.035 * s], [0.06 * s, 0.06 * s], [0.03 * s, 0.07 * s], [0, 0.07 * s]], 12), ([px, py, pz]) => [px * (px > 0 ? 1.05 : 0.95) - 0.005 * s, py - Math.max(0, px) * 0.25 * (py / (0.07 * s)), pz * 0.42]);
  const strap = tubePath([[0.01 * s, 0.06 * s, -0.032 * s], [0.015 * s, 0.072 * s, 0], [0.01 * s, 0.06 * s, 0.032 * s]], 0.006 * s, 0.006 * s, 5, 3);
  const T = (q: Geo) => placed(onSide ? leanX(q, onSide, 0, 0) : q, yaw, x, y + (onSide ? 0.03 * s : 0), z);
  fine(piece, "candy_white", T(g));
  fine(piece, upper, T(up));
  fine(piece, "cloth_sky", T(strap));
}

/** The shoe cubby by the play area's gap: a purple melamine unit of nine pigeonholes on a recessed plinth with levelling
 *  feet, edge banding, cam covers on its sides, a number plate on each hole. A pair of small sneakers left in one, a
 *  folded jacket in another, and a single small white shoe on its own. Front +x, its back to the stanchions. */
function playCubby(): Piece {
  const [hx, hz, H] = [0.17, 0.6, 0.92];
  const b = 0.018;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: H }, radius: 0.65, refine: 0.3, coarse: {} };
  const M = "arcade_purple";
  const board = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => part(piece, M, softBox(x0, x1, y0, y1, z0, z1, { r: 0.003, e: 0.0025, steps: 1, corner: 1 }));
  const y0 = 0.08;
  board(-hx, hx, y0, y0 + b, -hz, hz); // the bottom
  board(-hx, hx, H - b, H, -hz, hz); // the top
  for (const z of [-hz, hz - b]) board(-hx, hx, y0, H, z, z + b); // the sides
  const cw = (2 * hz - 2 * b) / 3;
  for (const k of [1, 2]) board(-hx + 0.01, hx - 0.004, y0 + b, H - b, -hz + b + k * cw - b / 2, -hz + b + k * cw + b / 2); // dividers
  const ch = (H - y0 - 2 * b) / 3;
  for (const k of [1, 2]) board(-hx + 0.01, hx - 0.004, y0 + b + k * ch - b / 2, y0 + b + k * ch + b / 2, -hz + b, hz - b); // shelves
  part(piece, M, softBox(-hx, -hx + 0.006, y0, H, -hz + 0.002, hz - 0.002, TINY)); // the back
  part(piece, "tv_plastic", softBox(-hx + 0.03, hx - 0.03, 0.012, y0, -hz + 0.03, hz - 0.03, TINY)); // the plinth, set back
  for (const x of [-hx + 0.06, hx - 0.06]) for (const z of [-hz + 0.06, hz - 0.06]) fine(piece, "chrome", lathe(x, z, [[0, 0], [0.018, 0], [0.018, 0.008], [0.006, 0.012], [0.006, 0.03], [0, 0.03]], 10)); // feet
  for (const z of [-hz - 0.0005, hz + 0.0005]) for (const y of [y0 + 0.01 + b / 2, H - b / 2, y0 + b + ch, y0 + b + 2 * ch]) fine(piece, "tv_plastic", orient(lathe(0, 0, [[0, 0], [0.008, 0], [0.007, 0.002], [0, 0.0025]], 8), [0, 0, Math.sign(z)], [0.0, y, z])); // cam covers
  // the number plates on the shelves' front edges
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const y = y0 + b + row * ch + (row ? b / 2 : 0); // the board's top
    const z = -hz + b + (col + 0.5) * cw;
    fine(piece, "candy_white", softBox(hx - 0.003, hx + 0.001, y - b + 0.003, y - 0.003, z - 0.025, z + 0.025, TINY));
  }
  // what was left in it
  const cell = (row: number, col: number): V3 => [0.0, y0 + b + row * ch + (row ? b / 2 : 0), -hz + b + (col + 0.5) * cw];
  const [ax, ay, az] = cell(1, 0);
  kidShoe(piece, "cloth_pink", ax + 0.02, ay, az - 0.07, 0.15, 0.95);
  kidShoe(piece, "cloth_pink", ax - 0.01, ay, az + 0.06, -0.1, 0.95);
  const [jx, jy, jz] = cell(2, 2);
  part(piece, "cloth_blue", softBox(jx - 0.12, jx + 0.1, jy, jy + 0.07, jz - 0.15, jz + 0.15, { r: 0.04, e: 0.025, steps: 2, corner: 2, crown: 0.015 }));
  fine(piece, "cloth_blue", tubePath([[jx + 0.1, jy + 0.05, jz - 0.12], [jx + 0.14, jy + 0.02, jz - 0.05], [jx + 0.15, jy - 0.0, jz + 0.02], [jx + 0.17, jy - 0.06, jz + 0.04]], 0.022, 0.016, 7, 3)); // a sleeve hanging out
  const [sx, sy, sz] = cell(0, 1);
  kidShoe(piece, "candy_white", sx + 0.01, sy, sz, 0.35, 0.9);
  return piece;
}

/** The A-frame board at the gap: two printed boards in black molded frames, hinged at the top, a chain spreader
 *  between them, rubber feet. Both faces read the same (play area name, rules, price, hours). */
function playSign(): Piece {
  const [w, H, foot] = [0.29, 1.02, 0.27];
  const piece: Piece = { parts: {}, collider: { hx: foot + 0.02, hz: w + 0.03, h: H }, radius: 0.4, coarse: {} };
  const doc = playSignSvg();
  for (const s of [-1, 1]) {
    // the board: from its foot at x = s * foot up to its top at x = s * 0.03
    const P = (u: number, v: number, off = 0): V3 => [s * (foot + (0.03 - foot) * v + off), H * v * 0.985, u];
    const n = vUnit([s * H, foot - 0.03, 0]);
    // the frame: a rounded tube round the board's edge, the panel just inside it
    const corners = [P(-w - 0.01, 0.03), P(w + 0.01, 0.03), P(w + 0.01, 0.985), P(-w - 0.01, 0.985)];
    for (let k = 0; k < 4; k++) part(piece, "tv_plastic", tubePath([corners[k], corners[(k + 1) % 4]], 0.016, 0.016, 8, 1));
    for (const c of corners) part(piece, "tv_plastic", ball(c[0], c[1], c[2], 0.017, 8));
    for (const u of [-w - 0.01, w + 0.01]) part(piece, "tv_plastic", tubePath([P(u, 0.0), P(u, 0.03)], 0.016, 0.018, 8, 1)); // the legs
    for (const u of [-w - 0.01, w + 0.01]) fine(piece, "car_rubber", lathe(P(u, 0)[0], u, [[0, 0], [0.02, 0], [0.02, 0.015], [0, 0.015]], 8));
    part(piece, "sign", plate([[P(-w, 0.05, 0.004), P(w, 0.05, 0.004)], [P(-w, 0.97, 0.004), P(w, 0.97, 0.004)]], 0.004, n));
    const [tl, tr, br, bl] = s > 0 ? [P(w - 0.01, 0.95, 0.009), P(-w + 0.01, 0.95, 0.009), P(-w + 0.01, 0.07, 0.009), P(w - 0.01, 0.07, 0.009)] : [P(-w + 0.01, 0.95, 0.009), P(w - 0.01, 0.95, 0.009), P(w - 0.01, 0.07, 0.009), P(-w + 0.01, 0.07, 0.009)];
    pictureQuad(piece, "pic_play_sign", doc, [tl, tr, br, bl], n);
  }
  // the hinges at the top, the spreader chain halfway down
  for (const z of [-w + 0.05, w - 0.05]) fine(piece, "chrome", tubePath([[-0.04, H * 0.98, z], [0.04, H * 0.98, z]], 0.007, 0.007, 8, 1));
  for (const z of [-w + 0.02, w - 0.02]) {
    const x = foot + (0.03 - foot) * 0.45;
    fine(piece, "chrome", tubePath([[-x + 0.01, H * 0.45, z], [0, H * 0.44, z], [x - 0.01, H * 0.45, z]], 0.003, 0.003, 4, 3));
  }
  return piece;
}

/** A run of belt stanchions along local z, `len` long in `spans`: black weighted posts (with a post at each end when
 *  `ends`, or belts to the corner posts of the runs it meets), black retractable belts slightly slack between them.
 *  With `card` the first span's belt carries the laminated "CERRADO" card, read from both sides. */
function playRail(len: number, spans: number, ends: boolean, card = false): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.07, hz: len / 2, h: 1.0 }, radius: 0.6, coarse: {} };
  const z0 = -len / 2;
  const step = len / spans;
  for (let k = ends ? 0 : 1; k <= (ends ? spans : spans - 1); k++) {
    const z = z0 + k * step;
    part(piece, "steel", lathe(0, z, [[0, 0], [0.16, 0], [0.165, 0.006], [0.155, 0.018], [0.05, 0.03], [0.03, 0.05], [0, 0.05]], 20));
    part(piece, "steel", lathe(0, z, [[0.032, 0.05], [0.032, 0.93], [0, 0.93]], 12));
    part(piece, "steel", lathe(0, z, [[0.032, 0.86], [0.038, 0.87], [0.038, 0.95], [0.034, 0.97], [0.02, 0.98], [0, 0.985]], 14));
    fine(piece, "chrome", lathe(0, z, [[0.033, 0.06], [0.036, 0.062], [0.036, 0.075], [0.033, 0.077]], 12));
    fine(piece, "car_rubber", lathe(0, z, [[0.158, -0.0005], [0.168, 0.0], [0.168, 0.004], [0.158, 0.005]], 20)); // the base's rubber ring
  }
  for (let k = 0; k < spans; k++) {
    const [a, b] = [z0 + k * step + 0.04, z0 + (k + 1) * step - 0.04];
    const sag = (t: number) => 0.92 - 0.045 * Math.sin(Math.PI * t);
    const pts: V3[][] = [];
    for (let q = 0; q <= 12; q++) {
      const t = q / 12;
      pts.push([[0, sag(t) - 0.025, a + (b - a) * t], [0, sag(t) + 0.025, a + (b - a) * t]]);
    }
    part(piece, "cloth_black", plate(pts, 0.003, [1, 0, 0]));
    fine(piece, "chrome", softBox(-0.008, 0.008, 0.89, 0.945, b - 0.015, b + 0.012, { r: 0.004, e: 0.002, steps: 1, corner: 1 })); // the belt's clip
    if (card && k === 0) {
      const m = (a + b) / 2;
      const y = sag(0.5);
      const [cw, ch] = [0.12, (0.12 * CLOSED_PX[1]) / CLOSED_PX[0]];
      part(piece, "sign", softBox(-0.002, 0.002, y - 0.04 - 2 * ch, y - 0.04, m - cw, m + cw, { r: 0.008, e: 0.0015, steps: 1, corner: 2 }));
      frontPic(piece, "pic_closed", closedCardSvg(), 0.0025, y - 0.04 - 2 * ch + 0.003, y - 0.043, m - cw + 0.003, m + cw - 0.003);
      pictureQuad(piece, "pic_closed", closedCardSvg(), [[-0.0025, y - 0.043, m - cw + 0.003], [-0.0025, y - 0.043, m + cw - 0.003], [-0.0025, y - 0.04 - 2 * ch + 0.003, m + cw - 0.003], [-0.0025, y - 0.04 - 2 * ch + 0.003, m - cw + 0.003]], [-1, 0, 0]);
      for (const dz of [-cw + 0.025, cw - 0.025]) fine(piece, "chrome", tubePath([[0, y - 0.022, m + dz], [0.006, y - 0.032, m + dz], [0, y - 0.043, m + dz]], 0.0025, 0.0025, 4, 2)); // its rings
    }
  }
  return piece;
}

/** One belt stanchion standing at the origin, by material: the weighted base and its rubber ring, the post, the head
 *  with the belt's cassette (as playRail's posts). */
function stanchionPost(): Record<string, Geo> {
  const g: Record<string, Geo> = { steel: new Geo(), chrome: new Geo(), car_rubber: new Geo() };
  addTo(g.steel, lathe(0, 0, [[0, 0], [0.16, 0], [0.165, 0.006], [0.155, 0.018], [0.05, 0.03], [0.03, 0.05], [0, 0.05]], 20));
  addTo(g.steel, lathe(0, 0, [[0.032, 0.05], [0.032, 0.93], [0, 0.93]], 12));
  addTo(g.steel, lathe(0, 0, [[0.032, 0.86], [0.038, 0.87], [0.038, 0.95], [0.034, 0.97], [0.02, 0.98], [0, 0.985]], 14));
  addTo(g.chrome, lathe(0, 0, [[0.033, 0.06], [0.036, 0.062], [0.036, 0.075], [0.033, 0.077]], 12));
  addTo(g.car_rubber, lathe(0, 0, [[0.158, -0.0005], [0.168, 0.0], [0.168, 0.004], [0.158, 0.005]], 20));
  return g;
}

/** Two stanchions left out of line (atrium_upper-floors-from-center-1, the loose ones round the play area): one
 *  standing at local z -0.8, the other knocked over beside it, lying on its base's rim and its head, its belt run out
 *  of the head along the floor and up to the standing one's clip. */
function stanchionTipped(): Piece {
  const piece: Piece = { parts: {}, collider: { hx: 0.55, hz: 1.0, h: 1.0 }, radius: 1.05 };
  for (const [m, g] of Object.entries(stanchionPost())) part(piece, m, placed(g, 0, 0, 0, -0.8));
  // fallen: turned about z until the base's rim and the head both touch the floor, then turned a little in plan
  const tilt = -Math.PI / 2 - Math.atan2(0.165 - 0.04, 0.95); // past square: the head (0.04 m round) drops to the floor
  const [c, sn] = [Math.cos(tilt), Math.sin(tilt)];
  const yaw = -0.35;
  for (const [m, g] of Object.entries(stanchionPost())) {
    const out = new Geo();
    for (let i = 0; i < g.pos.length; i += 3) {
      const [x, y, z] = [g.pos[i] - 0.165, g.pos[i + 1], g.pos[i + 2]];
      out.pos.push(x * c - y * sn, x * sn + y * c, z);
      out.nrm.push(g.nrm[i] * c - g.nrm[i + 1] * sn, g.nrm[i] * sn + g.nrm[i + 1] * c, g.nrm[i + 2]);
    }
    out.idx.push(...g.idx);
    part(piece, m, placed(out, yaw, -0.2, 0.0005, 0.35));
  }
  // where the head ends up: the post's top (0.93 m up its axis, 0.165 m in from the rim it turned on)
  const hx = -0.165 * c - 0.93 * sn;
  const head: V3 = [-0.2 + Math.cos(yaw) * hx, -0.165 * sn + 0.93 * c, 0.35 - Math.sin(yaw) * hx];
  // the belt: a flat strip from the head's slot, along the floor in a slack S, rising to the standing post's clip
  const path: V3[] = [head, [head[0] - 0.05, 0.004, head[2] - 0.2], [0.35, 0.004, -0.15], [0.12, 0.004, -0.5], [0.03, 0.3, -0.74], [0, 0.9, -0.76]];
  const pts: V3[] = [];
  for (let k = 0; k < path.length - 1; k++) for (let q = 0; q < 6; q++) {
    const t = q / 6;
    pts.push([0, 1, 2].map((i) => path[k][i] + (path[k + 1][i] - path[k][i]) * t) as V3);
  }
  pts.push(path[path.length - 1]);
  const grid = pts.map((p, k): V3[] => {
    const nxt = pts[Math.min(k + 1, pts.length - 1)];
    const prv = pts[Math.max(k - 1, 0)];
    const along = vUnit(vSub(nxt, prv));
    const across: V3 = p[1] < 0.02 ? vUnit(vCross(along, [0, 1, 0])) : [0, 1, 0]; // flat on the floor, upright hanging
    return [vAdd(p, vMul(across, -0.025)), vAdd(p, vMul(across, 0.025))];
  });
  part(piece, "cloth_black", plate(grid, 0.003, [0, 1, 0]));
  fine(piece, "chrome", softBox(-0.008, 0.008, 0.89, 0.945, -0.8 + 0.025, -0.8 + 0.05, { r: 0.004, e: 0.002, steps: 1, corner: 1 })); // the empty clip
  return piece;
}

// ---- the jeweller's island ---------------------------------------------------------------------------------------

// A big jeweller's island beside the play area (the "joyería" island in atrium_upper-floors-from-center-1/2): 6 by 3 m,
// a ring of counters round the staff: dark green lacquered cabinets in framed panels with a gilt pinstripe, a light
// wood toe kick and counter rail, low glass cases on top with wood edging; at the corners and halfway along slim wood
// posts carry the fascia band (dark green, a wood bead under it and a crown on top, the name in gilt script on every
// face), with a dropped ceiling and its downlights inside. Closed for the night: the trays mostly emptied into the
// safe, the busts bare, a few cheap pieces left. The north end (+x) has the staff's lift-up flap. Long side along x.
const JW = { hx: 3.0, hz: 1.5, d: 0.55, kick: 0.1, cab: 0.62, rail: 0.68, top: 1.0, soffit: 2.38, crown: 2.78 };

/** A picture on a face frame (face at local x = 0, outward +x, z along it): the quad from y0 to y1, z0 to z1, in the
 *  piece turned by yaw and moved by t. */
function framePic(piece: Piece, name: string, doc: string, yaw: number, t: V3, x: number, y0: number, y1: number, z0: number, z1: number) {
  const T = (p: V3) => turnY(p, yaw, t);
  pictureQuad(piece, name, doc, [T([x, y1, z1]), T([x, y1, z0]), T([x, y0, z0]), T([x, y0, z1])], turnY([1, 0, 0], yaw, [0, 0, 0]));
}

/** One counter in a face frame: its face at x = 0 looking out along +x, from z = -L/2 to L/2, `D` deep. `flap`: the
 *  middle 0.7 m is the staff's way through (a lift-up wood top on a piano hinge over a swing door). */
function jewelCounter(piece: Piece, at: (g: Geo) => Geo, L: number, D: number, r: () => number, flap = false, endPanels = false) {
  const { kick, cab, rail, top } = JW;
  const [za, zb] = [-L / 2, L / 2];
  const P = (g: Geo) => part(piece, "jewel_green", at(g));
  const F = (m: string, g: Geo) => fine(piece, m, at(g));
  part(piece, "wood_light", at(softBox(-D + 0.03, -0.03, 0.006, kick, za + 0.03, zb - 0.03, SMALL))); // the toe kick
  P(softBox(-D, 0, kick, cab, za, zb, SMALL));
  // framed panels with a gilt pinstripe, one about every 0.7 m (the flap's door is its own)
  const panels = (z0: number, z1: number, face: (g: Geo) => Geo) => {
    const n = Math.max(1, Math.round((z1 - z0) / 0.7));
    for (let j = 0; j < n; j++) {
      const [p0, p1] = [z0 + ((z1 - z0) * j) / n + 0.06, z0 + ((z1 - z0) * (j + 1)) / n - 0.06];
      const [cy, hy] = [(kick + cab) / 2, (cab - kick) / 2 - 0.06];
      fine(piece, "jewel_green", at(face(sweep(rectPath([0, cy, (p0 + p1) / 2], [0, 1, 0], [0, 0, 1], hy, (p1 - p0) / 2, 0.015, 2), [1, 0, 0], [[0, 0.012], [0.006, 0.009], [0.009, 0.003], [0.009, -0.003], [0, -0.008]]))));
      fine(piece, "gold", at(face(sweep(rectPath([0.002, cy, (p0 + p1) / 2], [0, 1, 0], [0, 0, 1], hy - 0.04, (p1 - p0) / 2 - 0.04, 0.01, 1), [1, 0, 0], [[-0.0015, 0], [0, 0.0018], [0.0015, 0]]))));
    }
  };
  if (flap) {
    panels(za, -0.35, (g) => g);
    panels(0.35, zb, (g) => g);
    // the swing door under the flap: a panel with a gap round it, a brass knob, its hinges
    P(softBox(-0.03, 0.004, kick + 0.01, cab - 0.01, -0.345, 0.345, { r: 0.01, e: 0.006, steps: 1, corner: 2 }));
    F("display", softBox(-0.02, 0.0005, kick + 0.004, cab - 0.004, -0.351, -0.345, TINY));
    F("display", softBox(-0.02, 0.0005, kick + 0.004, cab - 0.004, 0.345, 0.351, TINY));
    F("gold", orient(lathe(0, 0, [[0, 0], [0.012, 0], [0.012, 0.008], [0.006, 0.014], [0.016, 0.026], [0, 0.03]], 10), [1, 0, 0], [0.004, 0.42, 0.27]));
    for (const y of [kick + 0.06, cab - 0.06]) F("gold", tubePath([[0.006, y - 0.03, -0.335], [0.006, y + 0.03, -0.335]], 0.005, 0.005, 6, 1));
  } else panels(za, zb, (g) => g);
  if (endPanels) for (const s of [-1, 1]) {
    // the counter's ends are the island's corners: a framed panel on each
    const z = s * L / 2;
    fine(piece, "jewel_green", at(sweep(rectPath([-D / 2, (kick + cab) / 2, z], [0, 1, 0], [1, 0, 0], (cab - kick) / 2 - 0.06, D / 2 - 0.08, 0.015, 2), [0, 0, s], [[0, 0.012], [0.006, 0.009], [0.009, 0.003], [0.009, -0.003], [0, -0.008]])));
  }
  // the counter rail: light wood with a rounded nose and a bead under it
  const railG = (z0: number, z1: number) => {
    part(piece, "wood_light", at(softBox(-D, 0.03, cab, rail, z0, z1, { r: 0.02, e: 0.022, steps: 3, corner: 2 })));
    fine(piece, "wood_light", at(tubePath([[0.004, cab - 0.008, z0 + 0.01], [0.004, cab - 0.008, z1 - 0.01]], 0.007, 0.007, 6, 1)));
  };
  if (flap) {
    railG(za, -0.36);
    railG(0.36, zb);
    // the flap: a wood top on the glass's height, a piano hinge along its -z edge, a brass latch
    part(piece, "wood_light", at(softBox(-D + 0.01, 0.02, top - 0.04, top + 0.005, -0.355, 0.355, { r: 0.015, e: 0.012, steps: 2, corner: 2 })));
    F("chrome", tubePath([[-D + 0.03, top + 0.006, -0.35], [0.0, top + 0.006, -0.35]], 0.005, 0.005, 6, 1));
    F("gold", softBox(-0.06, -0.02, top + 0.005, top + 0.012, 0.31, 0.345, TINY));
    part(piece, "jewel_green", at(softBox(-D + 0.03, -0.03, rail, top - 0.04, -0.35, -0.32, TINY))); // a post under the flap's hinge
  } else railG(za, zb);
  // the glass case on the counter: wood edging, the glass front and top, sliding panes on the staff side, a velvet deck
  const caseRun = (z0: number, z1: number) => {
    const [x0, x1] = [-D + 0.015, -0.015];
    part(piece, "velvet", at(softBox(x0 + 0.01, x1 - 0.01, rail, rail + 0.012, z0 + 0.02, z1 - 0.02, TINY)));
    part(piece, "shop_glass", at(softBox(x1 - 0.006, x1, rail + 0.004, top - 0.012, z0 + 0.015, z1 - 0.015, { r: 0.002, e: 0.002, steps: 1, corner: 1 })));
    part(piece, "shop_glass", at(softBox(x0, x1, top - 0.012, top - 0.004, z0 + 0.012, z1 - 0.012, { r: 0.002, e: 0.002, steps: 1, corner: 1 })));
    const mid = (z0 + z1) / 2;
    part(piece, "shop_glass", at(softBox(x0, x0 + 0.006, rail + 0.01, top - 0.02, z0 + 0.02, mid + 0.02, { r: 0.002, e: 0.002, steps: 1, corner: 1 })));
    part(piece, "shop_glass", at(softBox(x0 + 0.01, x0 + 0.016, rail + 0.01, top - 0.02, mid - 0.02, z1 - 0.02, { r: 0.002, e: 0.002, steps: 1, corner: 1 })));
    F("chrome", orient(lathe(0, 0, [[0, 0], [0.009, 0], [0.009, 0.006], [0, 0.008]], 10), [-1, 0, 0], [x0 - 0.001, top - 0.06, mid]));
    for (const z of [z0 + 0.012, z1 - 0.012]) part(piece, "wood_light", at(softBox(x0 - 0.004, x1 + 0.004, rail, top + 0.004, z - 0.012, z + 0.012, FRAME)));
    for (const x of [x0, x1]) fine(piece, "wood_light", at(softBox(x - 0.01, x + 0.01, top - 0.006, top + 0.008, z0, z1, TINY)));
    // what was left in it: a bust every so often, trays, a watch on its pillow, price tags
    for (let z = z0 + 0.22; z < z1 - 0.15; z += 0.32) {
      const k = r();
      const y = rail + 0.012;
      if (k < 0.3) {
        const g = new Geo();
        addTo(g, placed(warped(lathe(0, 0, [[0, 0], [0.075, 0], [0.078, 0.012], [0.06, 0.05], [0.04, 0.1], [0.03, 0.14], [0.028, 0.22], [0.034, 0.235], [0.02, 0.245], [0, 0.247]], 14), ([px, py, pz]) => [px * (py < 0.13 ? 0.55 : 1), py * 0.95, pz * (py < 0.13 ? 1.25 : 1)]), 0, -D / 2, y, z));
        fine(piece, "velvet", at(g));
        if (r() < 0.4) {
          const loop: V3[] = [];
          for (let q = 0; q <= 14; q++) {
            const a = (q / 14) * Math.PI * 2;
            const front = Math.max(0, Math.cos(a));
            loop.push([-D / 2 + Math.cos(a) * (0.034 + front * 0.012), y + 0.19 - front * 0.07, z + Math.sin(a) * 0.036]);
          }
          F("gold", tubePath(loop, 0.0025, 0.0025, 4, 1));
        }
      } else if (k < 0.65) {
        F("velvet", softBox(-D + 0.1, -0.08, y, y + 0.022, z - 0.11, z + 0.11, { r: 0.01, e: 0.008, steps: 1, corner: 2 }));
        for (let q = 0; q < 3; q++) F("display", softBox(-D + 0.12 + q * 0.11, -D + 0.125 + q * 0.11, y + 0.021, y + 0.023, z - 0.09, z + 0.09, TINY)); // the ring slots
        for (let q = 0; q < 4; q++) if (r() < 0.45) F(r() < 0.6 ? "gold" : "chrome", orient(lathe(0, 0, cord(0.01, 0.0, 0.0022, 4), 8), [1, 0, 0], [-D + 0.12 + Math.floor(r() * 3) * 0.11, y + 0.03, z - 0.07 + q * 0.045]));
      } else if (k < 0.85) {
        // a watch on its pillow: the pillow lying across, the strap round it, the case facing out
        F("velvet", orient(lathe(0, 0, [[0.024, -0.04], [0.028, -0.035], [0.028, 0.035], [0.024, 0.04]], 10), [0, 0, 1], [-D / 2, y + 0.028, z]));
        F("leather_black", orient(lathe(0, 0, [[0.03, -0.01], [0.031, -0.008], [0.031, 0.008], [0.03, 0.01]], 12), [0, 0, 1], [-D / 2, y + 0.028, z]));
        F(r() < 0.5 ? "gold" : "chrome", orient(lathe(0, 0, [[0, 0], [0.018, 0], [0.019, 0.004], [0.017, 0.008], [0, 0.009]], 12), [1, 0.4, 0], [-D / 2 + 0.024, y + 0.05, z]));
      }
      if (r() < 0.5) F("candy_white", softBox(-0.06, -0.035, y, y + 0.002, z + 0.08, z + 0.1, TINY)); // a price tag
    }
  };
  if (flap) {
    caseRun(za, -0.36);
    caseRun(0.36, zb);
  } else caseRun(za, zb);
}

function kioskIslaJoyeria(): Piece {
  const { hx, hz, d, top, soffit, crown } = JW;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: crown + 0.02 }, radius: 3.2, refine: 0.6, farError: 0.05, coarse: {}, lod: 0.6 };
  const r = rng(2424);
  part(piece, "store_floor", softBox(-hx + 0.05, hx - 0.05, 0, 0.012, -hz + 0.05, hz - 0.05, TINY));
  // the four counters: the long ones full length, the ends between them (the north one, +x, with the flap)
  const sides: [number, V3, number, boolean, boolean][] = [
    [-Math.PI / 2, [0, 0, hz], 2 * hx, false, true],
    [Math.PI / 2, [0, 0, -hz], 2 * hx, false, true],
    [0, [hx, 0, 0], 2 * hz - 2 * d, true, false],
    [Math.PI, [-hx, 0, 0], 2 * hz - 2 * d, false, false],
  ];
  for (const [yaw, t, L, flap, ends] of sides) jewelCounter(piece, (g) => placed(g, yaw, t[0], t[1], t[2]), L, d, r, flap, ends);
  // a promotion card standing in the east case, leaning on its glass
  const cw = 0.08;
  const ch = (cw * JEWEL_CARD_PX[1]) / JEWEL_CARD_PX[0];
  pictureQuad(piece, "pic_jewel_card", jewelCardSvg(), [[0.9 + cw, JW.rail + 0.02 + 2 * ch, hz - 0.035], [0.9 - cw, JW.rail + 0.02 + 2 * ch, hz - 0.035], [0.9 - cw, JW.rail + 0.014, hz - 0.06], [0.9 + cw, JW.rail + 0.014, hz - 0.06]], vUnit([0, 0.3, 1]));
  // the posts: at the corners and halfway along the long sides, light wood with a base and a cap
  for (const [x, z] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz], [0, -hz], [0, hz]] as const) {
    const [px, pz] = [x - Math.sign(x) * 0.03, z - Math.sign(z) * 0.03];
    part(piece, "wood_light", softBox(px - 0.025, px + 0.025, top, soffit, pz - 0.025, pz + 0.025, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
    for (const [y0, y1] of [[top, top + 0.05], [soffit - 0.05, soffit]]) fine(piece, "wood_light", softBox(px - 0.033, px + 0.033, y0, y1, pz - 0.033, pz + 0.033, FRAME));
  }
  // the fascia: four lacquered boards round the top, a wood bead under them, a crown on top, gilt pinstripes; the
  // name in the middle of each face
  const fy0 = soffit;
  for (const [yaw, t, L, long] of [[-Math.PI / 2, [0, 0, hz], 2 * hx, true], [Math.PI / 2, [0, 0, -hz], 2 * hx, true], [0, [hx, 0, 0], 2 * hz, false], [Math.PI, [-hx, 0, 0], 2 * hz, false]] as [number, V3, number, boolean][]) {
    part(piece, "jewel_green", placed(softBox(-0.035, 0, fy0, crown - 0.01, -L / 2, L / 2, { r: 0.004, e: 0.004, steps: 1, corner: 1 }), yaw, t[0], t[1], t[2]));
    framePic(piece, long ? "pic_jewel_long" : "pic_jewel_short", jewelFasciaSvg(long), yaw, t, 0.0015, fy0 + 0.025, crown - 0.04, -L / 2 + 0.004, L / 2 - 0.004);
  }
  part(piece, "wood_light", band(0, 0, hx, hz, 0.004, [[0, fy0 - 0.012], [0.01, fy0 - 0.009], [0.018, fy0 + 0.004], [0.012, fy0 + 0.02], [0, fy0 + 0.025]], 1));
  part(piece, "wood_light", band(0, 0, hx, hz, 0.004, [[0, crown - 0.04], [0.012, crown - 0.035], [0.028, crown - 0.02], [0.04, crown - 0.002], [0.038, crown + 0.008], [0, crown + 0.012]], 1));
  for (const y of [fy0 + 0.05, crown - 0.065]) fine(piece, "gold", band(0, 0, hx, hz, 0.004, cord(0.0005, y, 0.0025, 3), 1));
  part(piece, "jewel_green", softBox(-hx + 0.03, hx - 0.03, crown + 0.006, crown + 0.012, -hz + 0.03, hz - 0.03, TINY)); // the lid
  part(piece, "jewel_green", softBox(-hx + 0.035, hx - 0.035, fy0 - 0.01, fy0, -hz + 0.035, hz - 0.035, TINY)); // the dropped ceiling
  for (const x of [-2.0, 0, 2.0]) for (const z of [-0.5, 0.5]) {
    fine(piece, "chrome", lathe(x, z, [[0.06, fy0 - 0.012], [0.065, fy0 - 0.014], [0.055, fy0 - 0.016], [0, fy0 - 0.016]], 14));
    fine(piece, "display", lathe(x, z, [[0, fy0 - 0.0165], [0.045, fy0 - 0.0165], [0.045, fy0 - 0.017], [0, fy0 - 0.017]], 12));
  }
  // inside: two tall glass towers on the centre line, the staff stool, the safe
  for (const x of [-1.3, 1.3]) glassCase(piece, x - 0.25, x + 0.25, -0.25, 0.25, 2.1, [0.55, 0.95, 1.35, 1.7], (x0, x1, y, z0, z1) => {
    for (let z = z0 + 0.06; z < z1 - 0.04; z += 0.14) if (r() < 0.5) fine(piece, "velvet", softBox(x0 + 0.05, Math.min(x1, x0 + 0.12), y, y + 0.06 + r() * 0.05, z - 0.04, z + 0.04, STOCK));
  }, "wood_light", "shop_glass");
  part(piece, "chrome", lathe(0.4, 0.55, [[0, 0.012], [0.2, 0.012], [0.2, 0.02], [0.03, 0.04], [0.025, 0.62], [0.17, 0.62], [0.17, 0.68], [0, 0.69]], 14));
  part(piece, "steel", softBox(-0.6, -0.15, 0.012, 0.5, -0.42, 0.0, { r: 0.012, e: 0.01, steps: 2, corner: 2 }));
  fine(piece, "chrome", orient(lathe(0, 0, [[0, 0], [0.045, 0], [0.045, 0.012], [0.035, 0.02], [0, 0.022]], 16), [0, 0, 1], [-0.37, 0.3, 0.0]));
  fine(piece, "chrome", tubePath([[-0.24, 0.22, 0.002], [-0.24, 0.38, 0.002]], 0.007, 0.007, 6, 1));
  return piece;
}

// ---- the tech kiosk ----------------------------------------------------------------------------------------------

// The white tech kiosk under a yellow lightbox header (the "tecnología, gaming, accesorios, reparaciones" kiosk in
// stairs_southern-tower-and-elevators-from-ground and hall_atrium-side-below-second-floor): 4.8 by 2.4 m of glass
// display cabinets in white frames all round, cupboards under them, shelves packed with boxed accessories,
// headphones and controllers; a TV set into one cabinet, a red "repairs" lightbox in another, the staff's glass door
// at one end; over it a white band and the lightbox with the name on every face (off for the night). Locked.
const TEC = { hx: 2.4, hz: 1.2, D: 0.4, mod: 0.8, base: 0.1, cup: 0.48, top: 2.2, band: 2.32, head: 2.82 };
type TechMod = "case" | "tv" | "repair" | "door";

function techModule(piece: Piece, at: (g: Geo) => Geo, z0: number, z1: number, kind: TechMod, r: () => number, lastPost: boolean) {
  const { D, base, cup, top } = TEC;
  const P = (m: string, g: Geo) => part(piece, m, at(g));
  const F = (m: string, g: Geo) => fine(piece, m, at(g));
  const glassO = { r: 0.002, e: 0.002, steps: 1, corner: 1 };
  P("laminate", softBox(-D + 0.02, -0.025, 0.004, base, z0, z1, SMALL)); // the plinth, set back
  F("alu", softBox(-0.03, -0.024, 0.012, base - 0.01, z0 + 0.004, z1 - 0.004, TINY));
  for (const z of lastPost ? [z0, z1 - 0.035] : [z0]) P("arcade_white", softBox(-0.045, 0, base, top, z, z + 0.035, { r: 0.008, e: 0.005, steps: 1, corner: 2 }));
  P("arcade_white", softBox(-0.045, 0, top - 0.035, top, z0, z1, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  P("laminate", softBox(-D, -D + 0.015, base, top, z0, z1, TINY)); // the back, toward the inside
  const [g0, g1] = [z0 + 0.035, z1 - (lastPost ? 0.035 : 0)];
  if (kind === "door") {
    // the staff door: a glass leaf in a white frame, a lever and its lock, three hinges, a kick plate
    P("arcade_white", softBox(-0.04, -0.005, base, top - 0.035, g0, g0 + 0.045, FRAME));
    P("arcade_white", softBox(-0.04, -0.005, base, top - 0.035, g1 - 0.045, g1, FRAME));
    P("arcade_white", softBox(-0.04, -0.005, base, base + 0.05, g0, g1, FRAME));
    P("arcade_white", softBox(-0.04, -0.005, top - 0.08, top - 0.035, g0, g1, FRAME));
    P("shop_glass", softBox(-0.025, -0.019, base + 0.05, top - 0.08, g0 + 0.04, g1 - 0.04, glassO));
    F("alu", softBox(-0.004, 0.0, base + 0.005, base + 0.2, g0 + 0.05, g1 - 0.05, TINY));
    F("chrome", tubePath([[0.0, 1.05, g1 - 0.08], [0.035, 1.05, g1 - 0.08], [0.04, 1.05, g1 - 0.2]], 0.009, 0.009, 8, 3));
    F("chrome", orient(lathe(0, 0, [[0, 0], [0.025, 0], [0.025, 0.006], [0.012, 0.01], [0, 0.01]], 12), [1, 0, 0], [0.0, 1.05, g1 - 0.08]));
    F("chrome", orient(lathe(0, 0, [[0, 0], [0.012, 0], [0.012, 0.012], [0, 0.014]], 10), [1, 0, 0], [0.0, 0.97, g1 - 0.08]));
    for (const y of [0.3, 1.15, 2.0]) F("chrome", tubePath([[-0.002, y - 0.05, g0 + 0.004], [-0.002, y + 0.05, g0 + 0.004]], 0.007, 0.007, 6, 1));
    // through it: the inside, a stool and a box of stock on the floor
    part(piece, "chrome", at(lathe(-D - 0.4, (z0 + z1) / 2, [[0, 0.012], [0.18, 0.012], [0.18, 0.02], [0.03, 0.04], [0.025, 0.6], [0.16, 0.6], [0.16, 0.66], [0, 0.67]], 14)));
    part(piece, "food_cream", at(softBox(-D - 0.95, -D - 0.55, 0.012, 0.32, z0 + 0.05, z0 + 0.45, { r: 0.01, e: 0.008, steps: 1, corner: 2 })));
    return;
  }
  // the cupboard under the glass: a laminate door, its lock and finger pull
  P("laminate", softBox(-0.028, -0.004, base + 0.006, cup - 0.006, g0 + 0.004, g1 - 0.004, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  F("chrome", orient(lathe(0, 0, [[0, 0], [0.011, 0], [0.011, 0.005], [0, 0.007]], 10), [1, 0, 0], [-0.004, cup - 0.07, g1 - 0.06]));
  F("display", softBox(-0.006, -0.003, cup - 0.03, cup - 0.018, g0 + 0.1, g1 - 0.1, TINY));
  P("arcade_white", softBox(-0.045, 0, cup, cup + 0.035, z0, z1, { r: 0.006, e: 0.004, steps: 1, corner: 2 }));
  // the glass: two sliding panes, one behind the other, a lock where they overlap
  const mid = (g0 + g1) / 2;
  P("shop_glass", softBox(-0.022, -0.016, cup + 0.035, top - 0.035, g0, mid + 0.03, glassO));
  P("shop_glass", softBox(-0.032, -0.026, cup + 0.035, top - 0.035, mid - 0.03, g1, glassO));
  F("chrome", orient(lathe(0, 0, [[0, 0], [0.01, 0], [0.01, 0.006], [0, 0.008]], 10), [1, 0, 0], [-0.016, cup + 0.1, mid + 0.02]));
  F("led_strip", tubePath([[-0.07, top - 0.045, g0 + 0.02], [-0.07, top - 0.045, g1 - 0.02]], 0.006, 0.006, 6, 1));
  const shelves = kind === "tv" ? [0.85, 1.2] : [0.85, 1.2, 1.55, 1.9];
  const deckX = [-D + 0.03, -0.045] as const;
  for (const y of [cup + 0.035, ...shelves]) {
    if (y > cup + 0.04) {
      P("shop_glass", softBox(deckX[0], deckX[1], y - 0.008, y, g0 + 0.005, g1 - 0.005, glassO));
      for (const z of [g0 + 0.03, g1 - 0.03]) F("chrome", softBox(deckX[0] + 0.02, deckX[0] + 0.05, y - 0.02, y - 0.008, z - 0.006, z + 0.006, STOCK));
    }
    // the stock: boxed accessories, earbuds, headphones on stands, controllers (the far version: two blocks of its colours)
    if (kind === "repair" && y > 1.8) continue;
    for (const [c0, c1] of [[g0 + 0.05, mid - 0.02], [mid + 0.02, g1 - 0.05]]) farOnly(piece, pick(r, BOXES), at(softBox(-0.3, -0.1, y, y + 0.12 + r() * 0.1, c0, c1, STOCK)));
    for (let z = g0 + 0.07; z < g1 - 0.06;) {
      const k = r();
      if (k < 0.74) {
        const [w, h, dd] = [0.06 + r() * 0.08, 0.08 + r() * 0.16, 0.05 + r() * 0.12];
        F(pick(r, BOXES), softBox(-0.1 - dd, -0.1, y, y + Math.min(h, 0.3), z, z + w, STOCK));
        z += w + 0.015;
      } else if (k < 0.86) {
        // headphones on a little stand
        F("tv_plastic", lathe(-0.16, z + 0.07, [[0, y], [0.035, y], [0.035, y + 0.006], [0.008, y + 0.012], [0.008, y + 0.2], [0, y + 0.2]], 6));
        const m = pick(r, ["tv_plastic", "cloth_white", "rest_blue", "arcade_red"]);
        const band2: V3[] = [];
        for (let q = 0; q <= 6; q++) { const a = Math.PI * (q / 6); band2.push([-0.16, y + 0.13 + Math.sin(a) * 0.08, z + 0.07 - Math.cos(a) * 0.075]); }
        F(m, tubePath(band2, 0.008, 0.008, 5, 1));
        for (const s of [-1, 1]) F(m, orient(lathe(0, 0, [[0, 0], [0.035, 0], [0.04, 0.014], [0, 0.03]], 8), [0, 0, s], [-0.16, y + 0.12, z + 0.07 + s * 0.06]));
        z += 0.17;
      } else {
        // a controller lying on the shelf
        const m = pick(r, ["tv_plastic", "cloth_white", "arcade_red", "rest_blue"]);
        const body = warped(softBox(-0.03, 0.03, 0, 0.03, -0.06, 0.06, { r: 0.025, e: 0.012, steps: 1, corner: 2 }), ([px, py, pz]) => [px - Math.abs(pz) * 0.25 * (pz * pz > 0.002 ? 1 : 0), py, pz]);
        F(m, placed(body, 0.3, -0.2, y, z + 0.07));
        for (const s of [-1, 1]) F("tv_plastic", lathe(-0.2 + 0.01, z + 0.07 + s * 0.025, [[0, y + 0.03], [0.008, y + 0.03], [0.008, y + 0.038], [0, y + 0.04]], 6));
        z += 0.16;
      }
    }
  }
  if (kind === "tv") {
    // the TV in the top of the cabinet, behind the glass
    P("tv_plastic", softBox(-0.09, -0.05, 1.42, 2.1, g0 + 0.03, g1 - 0.03, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
    P("display", softBox(-0.05, -0.046, 1.445, 2.075, g0 + 0.055, g1 - 0.055, { r: 0.004, e: 0.0015, steps: 1, corner: 1 }));
    F("led_red", softBox(-0.05, -0.044, 1.43, 1.436, g1 - 0.08, g1 - 0.07, TINY)); // its standby light
  }
  if (kind === "repair") {
    // the red lightbox, standing on the top shelf behind the glass
    const [w, h] = [((g1 - g0) / 2) * 0.92, ((g1 - g0) * 0.92 * REPAIR_PX[1]) / REPAIR_PX[0] / 2];
    P("arcade_red", softBox(-0.12, -0.06, 1.91, 1.91 + 2 * h + 0.02, mid - w - 0.01, mid + w + 0.01, { r: 0.008, e: 0.006, steps: 1, corner: 2 }));
    const g = new Geo();
    g.quadN([-0.059, 1.92 + 2 * h, mid + w], [-0.059, 1.92 + 2 * h, mid - w], [-0.059, 1.92, mid - w], [-0.059, 1.92, mid + w], [1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    addTo((piece.parts.pic_repair ??= new Geo()), at(g));
    (piece.images ??= {}).pic_repair = repairSignSvg();
  }
}

function kioskIslaTecno(): Piece {
  const { hx, hz, D, top, band: bandY, head } = TEC;
  const piece: Piece = { parts: {}, collider: { hx, hz, h: head + 0.02 }, radius: 2.6, refine: 0.6, farError: 0.05, coarse: {}, lod: 0.6 };
  const r = rng(3131);
  part(piece, "store_floor", softBox(-hx + 0.05, hx - 0.05, 0, 0.012, -hz + 0.05, hz - 0.05, TINY));
  // the long sides (6 modules each), the ends between them (2); the TV faces the play area (-z), the door is at +x
  const sides: [number, V3, number, TechMod[]][] = [
    [-Math.PI / 2, [0, 0, hz], 2 * hx, ["case", "case", "repair", "case", "case", "case"]],
    [Math.PI / 2, [0, 0, -hz], 2 * hx, ["case", "case", "tv", "case", "case", "case"]],
    [0, [hx, 0, 0], 2 * hz - 2 * D, ["door", "case"]],
    [Math.PI, [-hx, 0, 0], 2 * hz - 2 * D, ["case", "case"]],
  ];
  for (const [yaw, t, L, kinds] of sides) {
    const at = (g: Geo) => placed(g, yaw, t[0], t[1], t[2]);
    const n = kinds.length;
    for (let k = 0; k < n; k++) techModule(piece, at, -L / 2 + (k * L) / n, -L / 2 + ((k + 1) * L) / n, kinds[k], r, k === n - 1);
    if (L > 3) for (const s of [-1, 1]) part(piece, "laminate", at(softBox(-D, -0.002, TEC.base, top, s > 0 ? L / 2 - 0.012 : -L / 2, s > 0 ? L / 2 : -L / 2 + 0.012, TINY))); // the corners' end panels
  }
  // the band over the cabinets, an LED strip under its nose, the lightbox header with its aluminium channels
  part(piece, "laminate", softBox(-hx - 0.01, hx + 0.01, top, bandY, -hz - 0.01, hz + 0.01, { r: 0.01, e: 0.008, steps: 2, corner: 2 }));
  fine(piece, "led_strip", band(0, 0, hx + 0.004, hz + 0.004, 0.01, cord(0, top + 0.006, 0.004, 4), 1));
  for (const y of [bandY, head - 0.03]) part(piece, "alu", softBox(-hx - 0.02, hx + 0.02, y, y + 0.03, -hz - 0.02, hz + 0.02, { r: 0.012, e: 0.008, steps: 2, corner: 2 }));
  part(piece, "tech_yellow", softBox(-hx - 0.012, hx + 0.012, bandY + 0.03, head - 0.03, -hz - 0.012, hz + 0.012, { r: 0.01, e: 0.004, steps: 1, corner: 2 }));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) part(piece, "alu", softBox(sx * (hx + 0.02) - 0.022, sx * (hx + 0.02) + 0.022, bandY + 0.03, head - 0.03, sz * (hz + 0.02) - 0.022, sz * (hz + 0.02) + 0.022, { r: 0.012, e: 0.006, steps: 1, corner: 2 }));
  for (const [yaw, t, L, long] of [[-Math.PI / 2, [0, 0, hz + 0.012], 2 * hx, true], [Math.PI / 2, [0, 0, -hz - 0.012], 2 * hx, true], [0, [hx + 0.012, 0, 0], 2 * hz, false], [Math.PI, [-hx - 0.012, 0, 0], 2 * hz, false]] as [number, V3, number, boolean][])
    framePic(piece, long ? "pic_tech_long" : "pic_tech_short", techHeaderSvg(long), yaw, t, 0.0015, bandY + 0.03, head - 0.03, -L / 2 + 0.01, L / 2 - 0.01);
  for (const [yaw, t, L] of [[-Math.PI / 2, [0, 0, hz + 0.02], 2 * hx], [Math.PI / 2, [0, 0, -hz - 0.02], 2 * hx], [0, [hx + 0.02, 0, 0], 2 * hz], [Math.PI, [-hx - 0.02, 0, 0], 2 * hz]] as [number, V3, number][])
    for (let z = -L / 2 + 0.6; z < L / 2 - 0.3; z += 1.2) for (const y of [bandY + 0.015, head - 0.015]) fine(piece, "chrome", orient(boltHead(0.005, false), turnY([1, 0, 0], yaw, [0, 0, 0]), turnY([0.001, y, z], yaw, t)));
  part(piece, "laminate", softBox(-hx, hx, head - 0.005, head + 0.005, -hz, hz, TINY)); // the lid
  part(piece, "laminate", softBox(-hx + D, hx - D, top - 0.012, top, -hz + D, hz - D, TINY)); // the ceiling inside
  return piece;
}

export const PIECES: Record<string, () => Piece> = {
  elevator_landing: () => elevatorLanding("mall"),
  elevator_landing_garage: () => elevatorLanding("garage"),
  elevator_landing_office: () => elevatorLanding("office"),
  elevator_leaf: () => elevatorLeaf("mall"),
  elevator_leaf_garage: () => elevatorLeaf("garage"),
  elevator_car: elevatorCar,
  foodcourt_column: () => foodcourtColumn(false),
  foodcourt_column_tv: () => foodcourtColumn(true),
  column_half: () => wallColumn(Math.PI),
  column_half_hall: () => wallColumn(Math.PI, WC.r, true, 3.5), // under a hall's 3.5 m ceiling (floor 1's entrance lobby)
  column_hall: () => wallColumn(Math.PI * 2, FC.r, false, 3.5), // a whole round one under a hall's 3.5 m ceiling: floor 1's lobby, under the food court's columns
  column_corner: () => wallColumn(Math.PI + 0.1, 0.35, false), // a square corner: 0.5 m of each wall (R * sqrt 2)
  column_corner_obtuse: () => wallColumn(Math.PI + 0.1, 0.48, false), // the 135 degree corner: 0.52 m of each wall
  cinema_counter_popcorn: () => cinemaCounter("popcorn"),
  cinema_counter_drinks: () => cinemaCounter("drinks"),
  cinema_counter_end: cinemaCounterEnd,
  queue_posts: queuePosts,
  stage_rail: () => stageRail(true),
  stage_sticker: stageSticker,
  stage_rail_back: () => stageRail(false, STAGE.notch[1] - STAGE.notch[0] + 0.24, false), // the sloped ones stand 12 cm outside the notch
  cinema_doors_1: () => cinemaDoors(1),
  cinema_doors_2: () => cinemaDoors(2),
  bathroom_door_women: () => bathroomDoor(true),
  bathroom_door_men: () => bathroomDoor(false),
  ticket_kiosk: ticketKiosk,
  cinema_posters_west: () => posterFrames(["la_ultima_funcion", "perezoso", "no_mires_atras"]),
  cinema_posters_east: () => posterFrames(["codigo_cero", "marea_alta", "volcan"]),
  ceiling_disc_white: () => ceilingDisc("white"),
  ceiling_disc_red: () => ceilingDisc("red"),
  ceiling_disc_dark: () => ceilingDisc("dark"),
  ceiling_disc_cove: () => ceilingDisc("cove"),
  ceiling_downlight: ceilingDownlight,
  chair_loose: chairLoose,
  table_set: tableSet,
  bench_red: bench,
  trash_bin: bin,
  planter_plant: planter,
  tray_stand: trayStand,
  // the stores (./stores.mts) and the hall kiosks
  store_shell: storeShell,
  store_front_glass_l: () => storeFrontGlass(-1),
  store_front_glass_r: () => storeFrontGlass(1),
  store_front_wood: storeFrontWood,
  store_front_shutter: storeFrontShutter,
  store_front_frosted: storeFrontFrosted,
  ...Object.fromEntries((["celulares", "ropa", "infantil", "zapatos", "optica", "joyeria", "juguetes", "perfumeria", "servicio", "bolsos"] as Trade[]).map((t) => [`store_fit_${t}`, () => storeFit(t)])),
  ...Object.fromEntries(Object.keys(STORE_PROMOS).flatMap((n) => (["l", "r", "w"] as const).map((w) => [`store_promo_${n}_${w}`, () => storePromo(n, w)]))),
  ...Object.fromEntries(STORE_BRANDS.map((b) => [`store_${b.id}`, () => storeBrand(b)])),
  store_vacant: storeVacant,
  kiosk_celulares: () => hallKiosk("celulares"),
  kiosk_lentes: () => hallKiosk("lentes"),
  kiosk_peluches: () => hallKiosk("peluches"),
  kiosk_joyeria: () => hallKiosk("joyeria"),
  kiosk_cubierto: hallKioskCovered,
  kiosk_mini_celulares: () => miniKiosk("celulares"),
  kiosk_mini_lentes: () => miniKiosk("lentes"),
  kiosk_mini_peluches: () => miniKiosk("peluches"),
  kiosk_mini_joyeria: () => miniKiosk("joyeria"),
  kiosk_madera: woodKiosk,
  kiosk_multitienda: multitienda,
  hall_disc_red: () => hallDisc("red"),
  hall_disc_dark: () => hallDisc("dark"),
  hall_disc_white: () => hallDisc("white"),
  ...Object.fromEntries(BRANDS.filter((b) => !KIOSK_BRANDS.includes(b.id) && !WALKIN_BRANDS.includes(b.id)).map((b) => [`restaurant_${b.id}`, () => restaurant(b)])),
  ...Object.fromEntries(BRANDS.filter((b) => KIOSK_BRANDS.includes(b.id)).flatMap((b) => [[`kiosk_${b.id}`, () => kiosk(b)], [`kiosk_case_${b.id}`, () => kioskSide(b, 0)], [`kiosk_till_${b.id}`, () => kioskSide(b, 2)]])),
  restaurant_vacant: restaurantVacant,
  restaurant_shell: restaurantShell,
  restaurant_kitchen: restaurantKitchen,
  restaurant_apron: restaurantApron,
  walkin_line: () => walkinLine(walkinBrand()),
  walkin_till: () => walkinTill(walkinBrand()),
  walkin_back: () => walkinBack(walkinBrand()),
  walkin_cooler: walkinCooler,
  walkin_sign: () => walkinSign(walkinBrand()),
  walkin_posters_n: () => walkinPosters(["nuevo", "del_dia", "combo"]),
  walkin_poster_s: () => walkinPosters(["pan"]),
  // the bathrooms (docs/floorplans/baths.json)
  bath_stalls: () => bathStalls({ 1: 0.6, 3: 1.4 }, 2),
  bath_stalls_b: () => bathStalls({ 0: 1.05, 2: 0.25 }, 3),
  bath_urinals: bathUrinals,
  bath_vanity: bathVanity,
  bath_dryer: bathDryer,
  bath_changer: bathChanger,
  bath_bin: bathBin,
  bath_wet_floor: bathWetFloor,
  bath_sign_men: () => bathPlaque(false),
  bath_sign_women: () => bathPlaque(true),
  bath_sign_entry: bathEntrySign,
  side_exit_doors: () => exitDoors(5.657),
  north_exit_doors: () => exitDoors(6),
  ...Object.fromEntries((Object.keys(GEAR) as Kitchen[]).map((k) => [`restaurant_gear_${k}`, () => restaurantGear(k)])),
  // floor 3's candy and toy coin machines (./arcade.mts)
  claw_peluchin: () => clawMachine("peluchin"),
  claw_feliz: () => clawMachine("feliz"),
  claw_super: () => clawMachine("super"),
  claw_double: clawDouble,
  capsule_tower: capsuleTower,
  gumball_stand: gumballStand,
  coin_changer: coinChanger,
  rules_banner: rulesBanner,
  // Atrium A's floor (floor 1): the play area and the two island kiosks (./playarea.mts)
  play_turf: playTurf,
  play_foam: playFoam,
  play_castle: playCastle,
  play_ballpit: playBallPit,
  play_blocks_tower: playBlocksTower,
  play_blocks_loose: playBlocksLoose,
  play_cube_yellow: () => playCube("pvc_yellow"),
  play_cube_green: () => playCube("pvc_green"),
  play_beanbag_yellow: () => playBeanBag("pvc_yellow", 3),
  play_beanbag_blue: () => playBeanBag("pvc_blue", 8),
  play_cubby: playCubby,
  play_sign: playSign,
  play_rail_15: () => playRail(15, 8, true),
  play_rail_10: () => playRail(10.5, 6, true),
  play_rail_3: () => playRail(3, 2, true, true),
  play_rail_9: () => playRail(9, 5, false),
  // loose stanchions left round Atrium A (atrium_upper-floors-from-center-1): a short run, a knocked-over pair
  stanchion_run_4: () => playRail(4, 2, true),
  stanchion_tipped: stanchionTipped,
  kiosk_isla_joyeria: kioskIslaJoyeria,
  kiosk_isla_tecno: kioskIslaTecno,
  // Atrium B's floor and bridge: the two island kiosks, the donut kiosk, the cafe sets and the ottomans (./atrium-b.mts)
  ...ATRIUM_B_PIECES,
  // the atriums' floor 1: ride-ons, planters, the promo stand, totems, column speakers, bins (./atrium-floor.mts)
  ...ATRIUM_FLOOR_PIECES,
  // the guard's office (placed by the game: src/engine/security-view.ts)
  sec_lockers: secLockers,
  sec_keys: secKeys,
  sec_board: secBoard,
  sec_calendar: secCalendar,
  sec_water: secWater,
  sec_dvr: secDvr,
  sec_door_leaf_a: () => secDoorLeaf(false),
  sec_door_leaf_b: () => secDoorLeaf(true),
  sec_key_ring: secKeyRing,
  // the garage's parked cars (scripts/kit/cars.mts), placed by the game, not by props.json
  ...CAR_PIECES,
};
