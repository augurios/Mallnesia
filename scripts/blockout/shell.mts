import { CELL, NX, NY, FLOOR_H, CEIL_H, ceilFor, RAIL_H, EMPTY, WALK, HOLE, SOLIDC } from "./config.mts";
import { type Floor, floors, at, kindAt, outsideMask } from "./grid.mts";
import { flatRun } from "./geo.mts";
import { type Dir, type Edge, wallRuns } from "./walls.mts";
import { isZone, overDown } from "./towers.mts";
import { inBridgeCut } from "./bridge.mts";
import { inWell, WELL_FI } from "./fcstair.mts";
import { openEdges } from "./fronts.mts";
import { diagEdge, diagFloor, inYard } from "./diag.mts";
import { FALSE_WALL } from "../../src/engine/false-wall.ts";
import { EL, CAR, SHAFTS, SHAFT_HOLE, SHAFT_WALLS } from "../../src/engine/elevators-geom.ts";
import { shutterDepth } from "../../src/engine/shutters-geom.ts";

/** Whether the edge of cell (i, j) toward (i + di, j + dj) lies along the south front's shutter line (just inside it,
 *  where the grid stops short of it: grid.mts). */
const behindShutters = (fi: number, i: number, j: number, di: number, dj: number) => {
  const s = shutterDepth(fi, (i + 0.5 + di / 2) * CELL, (j + 0.5 + dj / 2) * CELL, 1);
  return s !== null && s > -1 && s < 1.2;
};

export const OPP: Record<Dir, Dir> = { N: "S", S: "N", E: "W", W: "E" };
export const DIRS: { d: Dir; di: number; dj: number }[] = [
  { d: "N", di: 0, dj: 1 },
  { d: "S", di: 0, dj: -1 },
  { d: "E", di: 1, dj: 0 },
  { d: "W", di: -1, dj: 0 },
];

export const stats = { walkable: [0, 0, 0] };

// Floor 3: the halls and bridges around the atriums have no dropped ceiling; they open up to the roof truss.
export const OPEN_X = [45, 84];
export const OPEN_Y = [45, 159]; // the north hall (y 159 to 165) keeps its low ceiling, in front of the cinemas
// Except the cross corridor between the two atriums (asked by Augusto, 2026-12-16): it keeps the 3.5 m ceiling of the
// floors below, level with its hanging discs and the kiosks under them. Its edges get a fascia, not a wall to the roof:
// floor 3 is the top floor, so nobody sees over it, and a wall would cut the atriums' upper space in two.
const CROSS = { x0: 51, x1: 78, y0: 111, y1: 123 };
const FASCIA = 1.0;
/** An edge's height for a wall that goes up to the roof (roof.mts): its top follows the roof's slopes. */
const TO_ROOF = { h: 0, roof: true } as const;
const inCross = (i: number, j: number) => {
  const x = (i + 0.5) * CELL;
  const y = (j + 0.5) * CELL;
  return x >= CROSS.x0 && x < CROSS.x1 && y >= CROSS.y0 && y < CROSS.y1;
};
export const isOpenCeiling = (f: Floor, fi: number, i: number, j: number) => {
  if (fi !== 2 || at(f, i, j) !== WALK || kindAt(f, i, j) !== "hall") return false;
  if (inCross(i, j)) return false;
  const x = (i + 0.5) * CELL;
  const y = (j + 0.5) * CELL;
  return x >= OPEN_X[0] && x < OPEN_X[1] && y >= OPEN_Y[0] && y < OPEN_Y[1];
};

/** Whether the edge on side `d` of cell (i, j) on floor index `fi` is the false wall (a vertical line in plan). */
export const onFalseWall = (fi: number, i: number, j: number, d: Dir) => {
  if (fi !== FALSE_WALL.fi || (d !== "E" && d !== "W")) return false;
  const x = (d === "E" ? i + 1 : i) * CELL;
  const y = (j + 0.5) * CELL;
  return Math.abs(x - FALSE_WALL.x) < 1e-6 && y > FALSE_WALL.y0 && y < FALSE_WALL.y1;
};

/** The elevator doorways (src/engine/elevators-geom.ts): whether the edge of hall cell (i, j) toward the elevator cell
 *  (i + di, j + dj) is one, cut in the shaft wall behind a landing's door, up to the frame's head. The game closes it
 *  with the leaves; the car stands behind it. */
const ELEV_HOLE_TOP = EL.doorH + EL.frame;
const elevDoorway = (i: number, j: number, di: number, dj: number) => {
  if (di !== 0) return false;
  const wallY = dj > 0 ? (j + 1) * CELL : j * CELL;
  const x = (i + 0.5) * CELL;
  return SHAFTS.some((s) => Math.abs(SHAFT_WALLS[s.tower] - wallY) < 1e-6 && Math.abs(x - s.x) < SHAFT_HOLE);
};

/** The outside face of cell (i, j)'s wall on side d (toward empty ground), a floor high on floor index fi. The faces
 *  are walls (collidable): only ever on empty ground, where nobody walks. */
/** The exits whose storefront (a kit piece, its glass black: north_exit_doors) fills the end of a hall on the outer
 *  wall: there the wall is a barrier behind it, not the outer glass (the side exit's is on a diagonal, diag.mts). The
 *  open floor's cells from x0 to x1 (m), their side toward +y or -y (`dy`) at plan line y, on floor `floor` (1 to 3). */
type HallEnd = { floor: number; x0: number; x1: number; y: number; dy: number };
const EXIT_FRONTS: HallEnd[] = [{ floor: 2, x0: 48, x1: 54, y: 201, dy: 1 }]; // the north exit, the end of floor 2's narrow hall
const onHallEnd = (list: HallEnd[], floorNo: number, i: number, j: number, di: number, dj: number) =>
  di === 0 && list.some((e) => e.floor === floorNo && dj === e.dy && Math.abs((j + (dj > 0 ? 1 : 0)) * CELL - e.y) < 1e-6 && (i + 0.5) * CELL > e.x0 && (i + 0.5) * CELL < e.x1);
const exitFront = (floorNo: number, i: number, j: number, di: number, dj: number) => onHallEnd(EXIT_FRONTS, floorNo, i, j, di, dj);
/** Hall ends on the outer wall that are plain wall, not the outer glass: the north hall's east end on floors 1 and 2, the
 *  6 m pocket between the NE store block and the store closing the hall (Augusto, 2026-12-28: glass onto nothing; on
 *  floor 3 the secret hallway closes it). */
const PLAIN_ENDS: HallEnd[] = [1, 2].map((floor) => ({ floor, x0: 102, x1: 108, y: 165, dy: 1 }));
const plainEnd = (floorNo: number, i: number, j: number, di: number, dj: number) => onHallEnd(PLAIN_ENDS, floorNo, i, j, di, dj);

function outerFace(edges: Edge[], fi: number, i: number, j: number, d: Dir, di: number, dj: number) {
  edges.push({ dir: OPP[d], i: i + di, j: j + dj, mat: "walls", y0: fi * FLOOR_H, h: FLOOR_H });
}

export function buildShell() {
floors.forEach((f, fi) => {
  const floorNo = fi + 1;
  const y0 = fi * FLOOR_H;
  const edges: Edge[] = [];
  const opens = openEdges(floorNo, f); // where a restaurant unit or a kiosk stands in the wall (fronts.mts)
  const outside = outsideMask(f);
  const isOutside = (i: number, j: number) => i < 0 || j < 0 || i >= NX || j >= NY || outside[j * NX + i] === 1;

  for (let j = 0; j < NY; j++) {
    // floors and ceilings, merged along x
    let runStart = -1;
    let runMat = "";
    let runOpen = false;
    let runCeil = "ceilings";
    let runCeilH = CEIL_H;
    let runDiag = ""; // cells floored (and on floor 1 ceiled) exactly by diag.mts: "f", "fc" or ""
    const flush = (end: number) => {
      if (runStart >= 0) {
        if (!runDiag) flatRun(runMat, runStart, end, j, y0, true);
        if (runMat !== "floor_atrium" && !runOpen && runDiag !== "fc") flatRun(runCeil, runStart, end, j, y0 + runCeilH, false);
      }
      runStart = -1;
    };
    for (let i = 0; i <= NX; i++) {
      const c = i < NX ? f.cls[j * NX + i] : EMPTY;
      let mat = "";
      if (c === WALK) {
        const k = f.kind[j * NX + i];
        mat = k === "void" || k === "esczone" ? "floor_atrium" : k === "bath" || k === "restroom" || k === "closet" ? "floor_bath" : k === "garage" ? "floor_garage" : "floors";
        // open volume: floor only at the base, where the garden is (none over a tower's flights down: they go on below)
        if ((k === "stairzone" || k === "stairzone_o") && (fi > 0 || overDown(i, j))) mat = "";
        // an escalator pair: the atrium floor under it on floor 1; above, its own plates and steps are the floor
        if (k === "esczone" && fi > 0) mat = "";
        stats.walkable[fi]++;
      }
      // round the opening of the food court stairs (fcstair.mts): floor 2 keeps its floor, floor 3 gets neither (built there)
      const well = i < NX && inWell(fi, i, j);
      if (well && fi !== WELL_FI) mat = "";
      const kk = i < NX ? f.kind[j * NX + i] : "";
      const open = mat !== "" && (well || isOpenCeiling(f, fi, i, j) || kk === "stairzone" || kk === "stairzone_o" || kk === "bridge" || kk === "esczone" || (kk === "stair_landing_o" && fi === 2));
      const ceil = kk === "foodcourt" ? "ceiling_smooth" : "ceilings"; // the food courts' ceiling is smooth (food court photo)
      const ceilH = ceilFor(kk);
      const dg = mat && c === WALK ? diagFloor(fi, i, j) : null;
      const diag = dg?.floor ? (dg.ceiling ? "fc" : "f") : "";
      if (mat !== runMat || open !== runOpen || ceil !== runCeil || ceilH !== runCeilH || diag !== runDiag || mat === "") {
        flush(i);
        if (mat) runStart = i;
        runMat = mat;
        runOpen = open;
        runCeil = ceil;
        runCeilH = ceilH;
        runDiag = diag;
      }
    }

    for (let i = 0; i < NX; i++) {
      const c = f.cls[j * NX + i];
      if (c !== WALK && c !== HOLE) continue;
      const k = f.kind[j * NX + i];
      const nearVoid = (k === "void");
      const open = isOpenCeiling(f, fi, i, j);
      for (const { d, di, dj } of DIRS) {
        if (inWell(fi, i, j) || inWell(fi, i + di, j + dj)) continue; // fcstair.mts builds the opening's edges
        const nc = at(f, i + di, j + dj);
        const nk = kindAt(f, i + di, j + dj);
        if (c === WALK) {
          const zone = isZone(k);
          // Slab edge: where a floor that has a ceiling meets an open side (the atrium or a stair), close the
          // 1.5 m of structure between its ceiling and the floor above, so you cannot look between the floors
          // from the stairs. The band faces the open side and is not collidable.
          const noCeiling = k === "void" || k === "bridge" || k === "esczone" || k === "stairzone" || k === "stairzone_o" || open || (k === "stair_landing_o" && floorNo === 3);
          const openSide = nc === HOLE || (nc === WALK && (nk === "void" || nk === "bridge" || nk === "esczone" || nk === "stairzone" || nk === "stairzone_o"));
          if (floorNo < 3 && !noCeiling && openSide) {
            const above = floors[fi + 1];
            const ak = kindAt(above, i, j);
            if (at(above, i, j) === WALK && ak !== "stairzone" && ak !== "stairzone_o" && ak !== "esczone")
              edges.push({ dir: OPP[d], i: i + di, j: j + dj, mat: "slab", y0: y0 + ceilFor(k), h: FLOOR_H - ceilFor(k) });
          }
          // Floor 3 has no floor above, but the open side goes on up to the roof: close it from the ceiling to the roof,
          // or from the atrium you look over the ceiling into the night. (A sealed tower closes its own sides above.)
          if (floorNo === 3 && !noCeiling && openSide && k !== "stair_landing" && nk !== "stairzone" && nk !== "stair_landing")
            edges.push({ dir: OPP[d], i: i + di, j: j + dj, mat: "walls", y0: y0 + ceilFor(k), ...(inCross(i, j) ? { h: FASCIA } : TO_ROOF) });
          // Floor 3's free-standing stair (the center one in Atrium B) has no ceiling either: it opens to the roof too.
          const openAbove = isOpenCeiling(f, fi, i + di, j + dj) || nk === "void" || (floorNo === 3 && (nk === "stair_landing_o" || nk === "stairzone_o"));
          const lintel = () => {
            // lintel where an open-ceiling hall meets a room that keeps its dropped ceiling
            if (open && !openAbove)
              edges.push({ dir: d, i, j, mat: "walls", y0: y0 + CEIL_H, ...(inCross(i + di, j + dj) ? { h: FASCIA } : TO_ROOF) });
          };
          // A sealed tower on floor 3 goes on up to its floor 4 landing and its cap at 18.5: close that volume all round.
          // Toward the atrium, the band from the cap up to the roof (or you look over the cap into the night); beside a
          // hall, from the hall's ceiling up to the cap, facing into the tower (or from the stairs you look out over the
          // hall's ceiling); and the edge of the floor 4 landing's slab, facing the stairwell.
          if (floorNo === 3 && (k === "stairzone" || k === "stair_landing")) {
            const capY = y0 + FLOOR_H + CEIL_H;
            if (nc === HOLE) edges.push({ dir: OPP[d], i: i + di, j: j + dj, mat: "walls", y0: capY, ...TO_ROOF });
            else if (nc === WALK && !isZone(nk)) edges.push({ dir: d, i, j, mat: "walls", y0: y0 + ceilFor(nk), h: FLOOR_H + CEIL_H - ceilFor(nk) });
            if (k === "stair_landing" && nk === "stairzone") edges.push({ dir: OPP[d], i: i + di, j: j + dj, mat: "slab", y0: y0 + ceilFor(k), h: FLOOR_H - ceilFor(k) });
          }
          if (nc === WALK) {
            // The false wall (src/engine/false-wall.ts): plaster on both sides (each side's cell draws its own face), no
            // collision; walking through it enters the office level.
            if (onFalseWall(fi, i, j, d)) {
              edges.push({ dir: d, i, j, mat: "falsewall", y0, h: ceilFor(k) });
              continue;
            }
            // a higher ceiling (the food courts, the cinema concourse) steps down to its neighbours' (the balcony, the halls) in a soffit
            if (ceilFor(k) > ceilFor(nk) && !isZone(nk) && nk !== "void" && nk !== "bridge" && !isOpenCeiling(f, fi, i + di, j + dj))
              edges.push({ dir: d, i, j, mat: "walls", y0: y0 + ceilFor(nk), h: ceilFor(k) - ceilFor(nk) });
            // An escalator pair (escalators.mts): its trusses and balustrades close it, and it builds the rails where
            // a landing meets it itself (the units are not on the grid), so the shell leaves that edge open.
            if (k === "esczone" || nk === "esczone") continue;
            if (!zone && isZone(nk)) {
              // A hall (or the atrium floor) beside a stair tower. The hall-end landing is a doorway on
              // every floor; along the flights it is glass rail (the base is open, see the garden).
              // From the atrium floor the flights are walked around, not entered (their sides block).
              if (nk === "stair_landing" || nk === "stair_landing_o" || k === "void") lintel();
              else if (floorNo === 3 && k === "hall" && nk === "stairzone_o" && dj !== 0) {
                // Floor 3, no flight up: the hall end is open where the flight from floor 2 arrives.
              } else {
                edges.push({ dir: d, i, j, mat: floorNo > 1 ? "barrier" : "rails", y0, h: RAIL_H });
                // Floor 3: the flights go on up to the sealed floor 4 landing; the open-ceiling hall is walled off above it.
                if (floorNo === 3 && open && nk === "stairzone") edges.push({ dir: d, i, j, mat: "walls", y0: y0 + FLOOR_H, ...TO_ROOF });
              }
            } else lintel();
            continue;
          }
          // the south-west's 45-degree walls are built straight on their lines (diag.mts), not from the grid's steps
          if (diagEdge(fi, i, j, di, dj, false)) continue;
          // A tower is one tall room, no slab between floors; on floor 3 it goes on up to the sealed floor 4 (y 15 to 18.5).
          const towerH = floorNo === 3 ? FLOOR_H + CEIL_H : FLOOR_H;
          // Infinity: up to the roof (floor 3's top landing of the center stair, and the halls open to the roof)
          const wallH = k === "stairzone_o" && floorNo === 3 ? Infinity : k === "stairzone" || (k === "stair_landing" && floorNo === 3) ? towerH : nearVoid ? FLOOR_H : open ? Infinity : ceilFor(k);
          const upTo = (from: number) => (wallH === Infinity ? TO_ROOF : { h: wallH - from }); // a wall from `from` (over the floor) to the top
          // A restaurant unit or a kiosk stands in this wall, its face on the wall's line: open up to its top, a plain
          // wall above it (up to the ceiling) and where a run of units leaves a gap.
          // A unit stands up to the room's ceiling (Infinity in openEdges): above it, where the hall is open to the
          // roof (floor 3), the wall goes on up, or the shop block is see-through over the units.
          const openedRaw = nc === SOLIDC ? opens.get(`${i}:${j}:${di}:${dj}`) : undefined;
          const opened = openedRaw === Infinity ? ceilFor(k) : openedRaw;
          if (opened !== undefined) {
            if (opened < wallH) edges.push({ dir: d, i, j, mat: "walls", y0: y0 + opened, ...upTo(opened) });
            continue;
          }
          // Along a stair's open sides there is no floating pane of glass at floor level (it would hang in the
          // middle of the flights): the stair has its own balustrades, and an invisible barrier keeps people out.
          // The bridge: a deep white beam under the deck edge. Along its curved edge the beam and the glass are
          // built smooth in bridge.mts; the cell edge only gets an invisible barrier.
          const cut = k === "bridge" && nc === HOLE && inBridgeCut(i + di, j + dj);
          if (nc === HOLE && k === "bridge" && !cut) edges.push({ dir: d, i, j, mat: "slab", y0: y0 - 0.7, h: 0.7 });
          if (cut) edges.push({ dir: d, i, j, mat: "barrier", y0, h: RAIL_H });
          // The garden pit (floor 1): its curved glass rail is built smooth in pit.mts; the cell edge only gets a barrier.
          // The atrium edges: glass with a stainless handrail on the hall side, like the stairs and the garden pit.
          else if (nc === HOLE) {
            const stair = k === "stairzone" || k === "stairzone_o" || k === "esczone" || nk === "pit";
            edges.push({ dir: d, i, j, mat: stair ? "barrier" : "rails", y0, h: RAIL_H, hand: !stair });
          }
          else if (k === "garage" && nc === EMPTY) edges.push({ dir: d, i, j, mat: "rails", y0, h: RAIL_H });
          // the outer wall is glass, except round the floor 2 sub shop and the secret hallways (plain walls, decided by Augusto, 2026-12-13,
          // for floors 2 and 3; floor 1's east hallway runs along the outer wall too, x 99, and showed 100 m of glass onto nothing)
          // and round the bathrooms (docs/floorplans/baths.json), which are closed rooms, and onto the south-west's yard
          // (diag.mts, inYard: nothing is built out there, Augusto 2026-12-27), and the north hall's east end (PLAIN_ENDS)
          else if (nc === EMPTY && isOutside(i + di, j + dj) && !inYard(i + di, j + dj) && !plainEnd(floorNo, i, j, di, dj) && !(k === "secret" || (floorNo === 2 && k === "restaurant_open") || k === "bath" || k === "restroom" || k === "closet")) {
            // none along the south front: its shutters close it (shutters.mts), on the real outline, in front of this edge
            if (exitFront(floorNo, i, j, di, dj)) edges.push({ dir: d, i, j, mat: "barrier", y0, ...upTo(0) });
            else if (!behindShutters(fi, i, j, di, dj)) edges.push({ dir: d, i, j, mat: "glass", y0, ...upTo(0) });
          }
          // A restaurant block's walls are plain where no unit stands in them (the units bring their own fronts): glass
          // there showed the units' unbuilt backs, e.g. from the east bathrooms (Augusto, 2026-12-14).
          // the cinema's concourse and hallways: walls painted the stand's orange (cinema-food-stand photos)
          // the men's and women's rooms (kind restroom, docs/floorplans/baths.json): tiled to the ceiling. Their entry halls
          // (kind bath) keep plaster, so the secret doors at their ends still vanish into the wall.
          else if (nk === "elevator" && elevDoorway(i, j, di, dj)) edges.push({ dir: d, i, j, mat: "elev", y0: y0 + ELEV_HOLE_TOP, ...upTo(ELEV_HOLE_TOP) });
          else {
            edges.push({ dir: d, i, j, mat: nk === "elevator" ? "elev" : k === "cinema_lobby" || k === "cinema_hall" ? "wall_orange" : k === "restroom" ? "bath_tile" : "walls", y0, ...upTo(0) });
            // A plain wall onto empty ground (the secret hallways and bathrooms on the outer wall, the south-west's yard)
            // gets its outside face too, a floor high.
            if (nc === EMPTY) outerFace(edges, fi, i, j, d, di, dj);
          }
        } else {
          // HOLE cell: walls face into the atrium from solid or outside neighbours, full floor height
          // (the top floor continues up to the truss roof).
          if (nc === HOLE || nc === WALK) continue;
          const glass = nc === EMPTY && isOutside(i + di, j + dj);
          edges.push({ dir: d, i, j, mat: glass ? "glass" : nk === "elevator" ? "elev" : "walls", y0, ...(floorNo === 3 ? TO_ROOF : { h: FLOOR_H }) });
        }
      }
    }
  }
  // The blocks are closed toward empty ground: a wall on their outer side, facing out, a floor high, so from the
  // balcony nobody sees into one (it was the upper floors' restaurant blocks only, toward the outside only). Along the
  // south-west's diagonals diag.mts builds it straight.
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      if (f.cls[j * NX + i] !== SOLIDC) continue;
      for (const { d, di, dj } of DIRS)
        if (at(f, i + di, j + dj) === EMPTY && !diagEdge(fi, i + di, j + dj, -di, -dj, true)) outerFace(edges, fi, i, j, d, di, dj);
    }
  wallRuns(edges);

  // The floor under each elevator car (the car's rubber floor lies on it): the ground the player stands on inside.
  for (const sh of SHAFTS) {
    const [ys0, ys1] = sh.tower === "a" ? [SHAFT_WALLS.a, SHAFT_WALLS.a - CAR.x1 + 0.5] : [SHAFT_WALLS.b + CAR.x1 - 0.5, SHAFT_WALLS.b];
    const [i0, i1] = [Math.floor((sh.x - CAR.hz - 0.25) / CELL), Math.ceil((sh.x + CAR.hz + 0.25) / CELL)];
    for (let j = Math.floor(ys0 / CELL); j < Math.ceil(ys1 / CELL); j++) flatRun("floors", i0, i1, j, y0, true);
  }

  // Stair towers are open up through the floors. On floor 3 they go on to a sealed floor 4 landing (a slab
  // at y 15 over the hall-end strip) and are capped at 18.5, leaving room for an expansion.
  if (floorNo === 3)
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) {
        const k = f.kind[j * NX + i];
        if (k === "stairzone" || k === "stair_landing") flatRun("ceilings", i, i + 1, j, y0 + FLOOR_H + CEIL_H, false);
        if (k === "stair_landing") flatRun("floors", i, i + 1, j, y0 + FLOOR_H, true);
      }
  // The roof over the atriums and the open-ceiling halls is built in roof.mts.
});
}
