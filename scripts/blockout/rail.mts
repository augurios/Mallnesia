import { RAIL_H } from "./config.mts";
import { type V3, geo, addTo, tubeGeo } from "./geo.mts";

/**
 * A glass balustrade panel from a to b (three.js points; each is where the glass stands, it rises RAIL_H above),
 * with a round stainless handrail just below its top edge on the walking side, held off the glass by bolts and
 * stand-offs about every 1.6 m (as in the stair photos: no posts). `side` is the world (x, z) direction of the
 * walking side. The glass is the "rails" mesh (a collider); the handrail and bolts are "chrome".
 */
export function glassRail(a: V3, b: V3, side: [number, number]) {
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  const n: V3 = [(b[2] - a[2]) / len, 0, -(b[0] - a[0]) / len];
  geo("rails").quad(a, b, [b[0], b[1] + RAIL_H, b[2]], [a[0], a[1] + RAIL_H, a[2]], n);
  const [sx, sz] = side;
  const hh = RAIL_H - 0.1; // the handrail sits just below the top edge of the glass
  const stand = 0.055; // how far it stands off the glass
  const at = (p: V3, off: number): V3 => [p[0] + sx * off, p[1] + hh, p[2] + sz * off];
  addTo(geo("chrome"), tubeGeo(at(a, stand), at(b, stand), 0.024, 6));
  const bolts = Math.max(1, Math.round(len / 1.6));
  for (let k = 0; k <= bolts; k++) {
    const f = k / bolts;
    const g: V3 = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    addTo(geo("chrome"), tubeGeo(at(g, 0), at(g, 0.012), 0.03, 5, true)); // the bolt head on the glass
    addTo(geo("chrome"), tubeGeo(at(g, 0.012), at(g, stand), 0.011, 4)); // the stand-off to the handrail
  }
}
