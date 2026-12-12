import { CELL, NX, NY, FLOOR_H, HOLE } from "./config.mts";
import { plans, floors } from "./grid.mts";
import { type V3, Geo, geo, addTo, slabGeo, facedQuad, rockGeo, latheGeo, boxGeo } from "./geo.mts";
import { glassRail } from "./rail.mts";
import { TOWERS, ST, plants } from "./towers.mts";

// ---- the garden pit ------------------------------------------------------------------------------
// A sunken garden one floor down, in front of the south tower in Atrium A (reference photos
// other photos/OldAtriumNorthToSouth: the railing in front of the tower with a palm rising out of it; and
// other photos/AtriumGarden1/2: looking north from the flights down beside it). Its outline is the floor 1
// polygon `garden_pit` (docs/floorplans/build_floorplans.py): a straight south edge along the tower, then a half
// ellipse. The flights down (towers.mts, `down`) arrive on its south side. What it holds:
//   - a tiled wall from the lower level (y -5) up to floor 1, with two terraces stepping down the curve: planter
//     troughs and basins whose water spills down the tiles to the one below (the photos' cascades);
//   - a garden on its floor (river-stone gravel, rocks, leafy plants) and palms that rise above floor 1;
//   - on floor 1, a planter ledge along the rim and a curved glass rail with a stainless handrail behind it
//     (today's glass; the old photo has a steel handrail), the walking side toward the atrium.
// The pit is not enterable: the grid cuts it out of the atrium floor (HOLE) and the shell puts an invisible
// barrier on the cell edges round it; the gate at the top of the flights down keeps people off them.
const pitPoly = plans[0].polygons.find((p) => p.id === "garden_pit");
const BASE = -FLOOR_H; // the pit's floor: the future lower level
const PAD = 0.55; // atrium floor cells this close to the rim are cut too (the ledge and the cover band hide the steps)
const LEDGE = 0.55; // the planter ledge along the rim: its depth...
const LEDGE_H = 0.5; // ...and height
const GLASS = 0.62; // the glass rail stands this far out from the rim
const BAND = 0.95; // the cover band over the cut floor cells' stepped edge reaches this far out

type P2 = [number, number];
const pts: P2[] = (pitPoly?.points ?? []) as P2[];
const Y0 = pts.length ? Math.min(...pts.map((q) => q[1])) : 0; // the south edge, along the tower
// The rim: the outline without its south edge, from its south-east corner round to the south-west one.
const rim: P2[] = pts.length ? [pts[1], ...pts.slice(2), pts[0]] : [];
const centre: P2 = pts.length ? [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length] : [0, 0];

function inPoly(x: number, y: number) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
    if (pts[i][1] > y !== pts[j][1] > y && x < ((pts[j][0] - pts[i][0]) * (y - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c;
  return c;
}
function rimDist(x: number, y: number) {
  let d = Infinity;
  for (let k = 0; k + 1 < rim.length; k++) {
    const [ax, ay] = rim[k];
    const [bx, by] = rim[k + 1];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return d;
}

/** Whether the floor 1 point (plan x, y) is cut out of the atrium floor for the pit. */
export const inPitCut = (x: number, y: number) => pts.length > 0 && y >= Y0 && (inPoly(x, y) || rimDist(x, y) < PAD);

export function paintPit() {
  if (!pts.length) return;
  const f = floors[0];
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const idx = j * NX + i;
      if (f.kind[idx] !== "void" || !inPitCut((i + 0.5) * CELL, (j + 0.5) * CELL)) continue;
      f.cls[idx] = HOLE;
      f.kind[idx] = "pit";
    }
}

/** Unit normal at each point of an open path, pointing away from the pit's centre, with a miter factor. */
function normals(path: P2[]): [number, number, number][] {
  return path.map((q, i) => {
    const seg = (a: P2, b: P2): P2 => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let n: P2 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
      const mx = (a[0] + b[0]) / 2 - centre[0];
      const my = (a[1] + b[1]) / 2 - centre[1];
      if (n[0] * mx + n[1] * my < 0) n = [-n[0], -n[1]];
      return n;
    };
    const ns: P2[] = [];
    if (i > 0) ns.push(seg(path[i - 1], q));
    if (i + 1 < path.length) ns.push(seg(q, path[i + 1]));
    let nx = ns.reduce((a, n) => a + n[0], 0);
    let ny = ns.reduce((a, n) => a + n[1], 0);
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    const k = Math.max(0.5, nx * ns[0][0] + ny * ns[0][1]);
    return [nx, ny, 1 / k];
  });
}

export function buildPit() {
  if (!pts.length) return;
  const tower = TOWERS.find((t) => t.down);
  let seed = 53;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { leaf, tuft, bush, broadleaf, between } = plants(rnd);
  const W = (x: number, h: number, y: number): V3 => [x, h, -y]; // plan point to three.js
  const N = normals(rim);
  /** A rim point pushed `d` out from the rim (negative: into the pit). */
  const off = (k: number, d: number): P2 => [rim[k][0] + N[k][0] * d * N[k][2], rim[k][1] + N[k][1] * d * N[k][2]];
  /** A band along the rim from k0 to k1: a vertical face at offset d from h0 to h1 facing `out` (+1 away from the pit), or a flat top at h between offsets d0 and d1. */
  const face = (g: Geo, k0: number, k1: number, d: number, h0: number, h1: number, out: number) => {
    for (let k = k0; k < k1; k++) {
      const a = off(k, d);
      const b = off(k + 1, d);
      const n: V3 = [((N[k][0] + N[k + 1][0]) / 2) * out, 0, (-(N[k][1] + N[k + 1][1]) / 2) * out];
      facedQuad(g, W(a[0], h0, a[1]), W(b[0], h0, b[1]), W(b[0], h1, b[1]), W(a[0], h1, a[1]), n);
    }
  };
  const top = (g: Geo, k0: number, k1: number, d0: number, d1: number, h: number) => {
    for (let k = k0; k < k1; k++) {
      const [a0, b0, b1, a1] = [off(k, d0), off(k + 1, d0), off(k + 1, d1), off(k, d1)];
      facedQuad(g, W(a0[0], h, a0[1]), W(b0[0], h, b0[1]), W(b1[0], h, b1[1]), W(a1[0], h, a1[1]), [0, 1, 0]);
    }
  };
  /** An end cap across the band at rim point k, from offset d0 to d1, h0 to h1, facing along the rim: toward
   *  higher k (dir 1) or lower k (dir -1). */
  const cap = (g: Geo, k: number, dir: number, d0: number, d1: number, h0: number, h1: number) => {
    const a = off(k, d0);
    const b = off(k, d1);
    const p0 = rim[Math.max(0, k - 1)];
    const p1 = rim[Math.min(rim.length - 1, k + 1)];
    const t: V3 = [(p1[0] - p0[0]) * dir, 0, -(p1[1] - p0[1]) * dir];
    const l = Math.hypot(t[0], t[2]) || 1;
    facedQuad(g, W(a[0], h0, a[1]), W(b[0], h0, b[1]), W(b[0], h1, b[1]), W(a[0], h1, a[1]), [t[0] / l, 0, t[2] / l]);
  };
  const last = rim.length - 1;
  const tile = geo("pit_tile");

  // The wall round the pit, from its floor up to the top of the rim ledge.
  face(tile, 0, last, 0, BASE, 0, -1);
  // The south edge outside the tower's two lanes: under the kiosk spots (tiled) and, between them, the elevator
  // shafts, whose black glass goes on down into the pit (old photo).
  const lanes = tower ? [tower.box.x0 + tower.vOff, tower.box.x0 + tower.vOff + 2 * ST.lane] : [0, 0];
  const elev = plans[0].boxes.find((b) => b.kind === "elevator" && Math.abs(b.y1 - Y0) < 0.01 && b.x0 >= lanes[1] - 0.01);
  const southFace = (g: Geo, x0: number, x1: number) => {
    if (x1 > x0) facedQuad(g, W(x0, BASE, Y0), W(x1, BASE, Y0), W(x1, 0, Y0), W(x0, 0, Y0), [0, 0, -1]);
  };
  const xs = [rim[last][0], rim[0][0]]; // west and east ends of the south edge
  southFace(tile, xs[0], lanes[0]);
  if (elev) {
    southFace(geo("elev"), elev.x0, elev.x1);
    southFace(tile, elev.x1, xs[1]);
  } else southFace(tile, lanes[1], xs[1]);

  // Under the flights down: the lanes' own shaft from the lower level up to floor 1 (walls west, east and south),
  // its floor, and a steel roll-down shutter on the bottom landing: the closed way on to the lower level.
  if (tower) {
    const [y0, y1] = tower.hall === "S" ? [tower.box.y0, Y0] : [Y0, tower.box.y1];
    const walls = geo("walls");
    facedQuad(walls, W(lanes[0], BASE, y0), W(lanes[0], BASE, y1), W(lanes[0], 0, y1), W(lanes[0], 0, y0), [1, 0, 0]);
    facedQuad(walls, W(lanes[1], BASE, y0), W(lanes[1], BASE, y1), W(lanes[1], 0, y1), W(lanes[1], 0, y0), [-1, 0, 0]);
    facedQuad(walls, W(lanes[0], BASE, y0), W(lanes[1], BASE, y0), W(lanes[1], 0, y0), W(lanes[0], 0, y0), [0, 0, -1]);
    facedQuad(geo("floors"), W(lanes[0], BASE, y0), W(lanes[1], BASE, y0), W(lanes[1], BASE, y1), W(lanes[0], BASE, y1), [0, 1, 0]);
    const steel = geo("steel");
    const sx0 = lanes[0] + 0.5;
    const sx1 = lanes[0] + 2 * ST.lane - 0.5;
    const z = -(y0 + 0.05);
    addTo(steel, boxGeo(sx0 - 0.12, sx0, BASE, BASE + 2.75, z - 0.08, z + 0.05)); // guide rails
    addTo(steel, boxGeo(sx1, sx1 + 0.12, BASE, BASE + 2.75, z - 0.08, z + 0.05));
    addTo(steel, boxGeo(sx0 - 0.12, sx1 + 0.12, BASE + 2.6, BASE + 3.0, z - 0.3, z + 0.05)); // the roller box over it
    for (let h = BASE; h < BASE + 2.6; h += 0.09) addTo(steel, boxGeo(sx0, sx1, h + 0.005, h + 0.085, z - 0.03, z)); // slats
  }

  // The pit's floor: river-stone gravel all over, on a concrete base.
  const floorXZ = pts.map(([x, y]): P2 => [x, -y]);
  addTo(geo("gravel"), slabGeo(floorXZ, BASE, BASE + 0.12, geo("planter"), false));
  const G = BASE + 0.12; // the garden's ground

  // Terraces down the curved wall (the part of the rim that is the half ellipse, short of its ends): two tiers of
  // tiled troughs, each a run of planters and basins; the basins spill down the tiles to the tier below, and the
  // lower tier's into a channel along the foot of the wall.
  const curve0 = 3;
  const curve1 = last - 3;
  const tiers = [
    { d: 0.9, h: -1.4 },
    { d: 1.8, h: -2.9 },
    { d: 2.5, h: G + 0.35 }, // the channel at the foot
  ];
  const water = geo("water");
  const gravel = geo("gravel");
  const planter = geo("planter");
  let inner = 0;
  for (const [n, t] of tiers.entries()) {
    face(tile, curve0, curve1, -t.d, BASE, t.h, -1); // the tier's front
    cap(tile, curve0, -1, -inner, -t.d, BASE, t.h);
    cap(tile, curve1, 1, -inner, -t.d, BASE, t.h);
    for (let k = curve0; k < curve1; k++) {
      // alternate planters (two segments) and basins (one), as along the photos' terraces
      const basin = n === 2 || k % 3 === 0;
      if (basin) {
        top(planter, k, k + 1, -inner, -inner - 0.1, t.h); // the trough's rims
        top(planter, k, k + 1, -t.d + 0.1, -t.d, t.h);
        top(water, k, k + 1, -inner - 0.1, -t.d + 0.1, t.h - 0.06);
        if (n < 2) {
          // the sheet spilling over the front, down to the next tier (or the channel)
          const below = tiers[n + 1].h;
          face(water, k, k + 1, -t.d - 0.03, below, t.h - 0.06, -1);
        }
      } else {
        top(gravel, k, k + 1, -inner, -t.d, t.h - 0.04);
        top(planter, k, k + 1, -t.d + 0.08, -t.d, t.h);
        const m = k;
        const a = off(m, -(inner + t.d) / 2);
        const b = off(m + 1, -(inner + t.d) / 2);
        for (let p = 0; p < 2; p++) {
          const f = between(0.15, 0.85);
          const x = a[0] + (b[0] - a[0]) * f;
          const y = a[1] + (b[1] - a[1]) * f;
          if (rnd() < 0.5) bush(x, t.h - 0.04, -y, between(0.35, 0.6), 0.6);
          else broadleaf(x, t.h - 0.04, -y, between(0.6, 0.9), 0.9);
          // trailing vines over the front (pothos, as in the photos): leaves hanging down the tiles
          const fa = Math.atan2(N[m][1], -N[m][0]); // into the pit, as a three.js (x, z) angle
          for (let v = 0; v < 3; v++) {
            const len = between(0.6, 1.4);
            const at = off(m, -t.d - 0.04); // just in front of the trough's face
            const g = geo(rnd() < 0.4 ? "garden_dark" : "garden");
            const vx = at[0] + (b[0] - a[0]) * between(0, 1);
            const vy = at[1] + (b[1] - a[1]) * between(0, 1);
            // a hanging strand: a narrow ribbon from the trough's lip down the face
            const dx = Math.cos(fa) * 0.04;
            const dz = Math.sin(fa) * 0.04;
            facedQuad(g, [vx - dz, t.h, -vy + dx], [vx + dz, t.h, -vy - dx], [vx + dz + dx * 2, t.h - len, -vy - dx + dz * 2], [vx - dz + dx * 2, t.h - len, -vy + dx + dz * 2], [Math.cos(fa), 0, Math.sin(fa)]);
            leaf(vx, t.h - len, -vy, fa, 0.25, 0.12, 0.6, 0.3, g);
          }
        }
      }
    }
    inner = t.d;
  }

  // The garden on the pit's floor, clear of the terraces: rocks, clumps of long leaves, broad-leaf plants, low
  // bushes. Under the round landing of the flights down (its underside is 2.15 m up) the plants stay low.
  const underLanding = (x: number, y: number) => tower !== undefined && x > lanes[0] - 0.5 && x < lanes[1] + 0.5 && y < Y0 + ST.nose + 1;
  const spot = (margin: number): P2 => {
    for (;;) {
      const x = between(Math.min(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[0])));
      const y = between(Y0 + 0.3, Math.max(...pts.map((q) => q[1])));
      if (inPoly(x, y) && rimDist(x, y) > 2.5 + margin && y > Y0 + margin) return [x, y];
    }
  };
  for (let i = 0; i < 70; i++) {
    const [x, y] = spot(0.3);
    addTo(geo("stone"), rockGeo(x, G - 0.04, -y, between(0.15, 0.5), between(0.1, 0.3), between(0.15, 0.45), rnd));
  }
  for (let i = 0; i < 45; i++) {
    const [x, y] = spot(0.4);
    tuft(x, G, -y, between(1.0, 1.8), underLanding(x, y) ? 1.6 : 2.2);
  }
  for (let i = 0; i < 35; i++) {
    const [x, y] = spot(0.4);
    broadleaf(x, G, -y, between(0.8, 1.3), underLanding(x, y) ? 1.6 : 2.0);
  }
  for (let i = 0; i < 50; i++) {
    const [x, y] = spot(0.3);
    bush(x, G, -y, between(0.3, 0.6), 0.6);
  }

  // Palms rising out of the pit past the floor 1 rail (old photo), clear of the round landings over the lanes.
  const palm = (x: number, y: number, h: number) => {
    addTo(geo("trunk"), latheGeo(x, -y, [[0.16, G], [0.13, G + 0.4], [0.11, G + h * 0.6], [0.09, G + h], [0, G + h + 0.05]], 8));
    const crown = G + h;
    for (let i = 0; i < 13; i++) leaf(x, crown, -y, rnd() * 2 * Math.PI, between(1.6, 2.3), between(0.22, 0.32), between(0.75, 1.0), 1.0, geo(rnd() < 0.3 ? "garden_dark" : "garden"));
  };
  palm(67.5, Y0 + 4.6, 6.4);
  palm(61.2, Y0 + 7.2, 5.6);
  palm(69.5, Y0 + 5.5, 4.8);

  // Floor 1: the planter ledge along the rim, a cover band over the stepped edge of the cut floor, and the glass rail.
  face(tile, 0, last, 0, 0, LEDGE_H, -1); // the wall goes on up to the ledge's top
  face(planter, 0, last, LEDGE, -0.05, LEDGE_H, 1);
  top(planter, 0, last, 0, 0.07, LEDGE_H);
  top(planter, 0, last, LEDGE - 0.07, LEDGE, LEDGE_H);
  top(gravel, 0, last, 0.07, LEDGE - 0.07, LEDGE_H - 0.04);
  cap(planter, 0, -1, 0, LEDGE, -0.05, LEDGE_H);
  cap(planter, last, 1, 0, LEDGE, -0.05, LEDGE_H);
  for (let k = 0; k < last; k++) {
    const a = off(k, LEDGE / 2);
    const b = off(k + 1, LEDGE / 2);
    const f = between(0.2, 0.8);
    const x = a[0] + (b[0] - a[0]) * f;
    const y = a[1] + (b[1] - a[1]) * f;
    if (k % 2 === 0) broadleaf(x, LEDGE_H - 0.04, -y, between(0.5, 0.8), 0.7);
    else bush(x, LEDGE_H - 0.04, -y, between(0.3, 0.45), 0.4);
  }
  top(geo("floor_atrium"), 0, last, LEDGE, BAND, 0.012);
  for (let k = 0; k < last; k++) {
    const a = off(k, GLASS);
    const b = off(k + 1, GLASS);
    const n: [number, number] = [(N[k][0] + N[k + 1][0]) / 2, -(N[k][1] + N[k + 1][1]) / 2];
    glassRail(W(a[0], 0, a[1]), W(b[0], 0, b[1]), n);
  }
  // Along the south edge, beside the tower, the rail turns in to meet it: on the west it stops short of the big
  // grey column of the round landings, which closes the gap; on the east it meets the elevator shafts.
  const wEnd = off(last, GLASS);
  const eEnd = off(0, GLASS);
  glassRail(W(wEnd[0], 0, Y0), W(lanes[0] - 0.75, 0, Y0), [0, 1]);
  if (elev) glassRail(W(elev.x1 + 0.04, 0, Y0), W(eEnd[0], 0, Y0), [0, 1]);
}
