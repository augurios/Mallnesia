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

/**
 * A glass balustrade on short stainless spigot posts, as on the food court stairs (photo stairs_southern-to-foodcourt):
 * the pane stands 4 cm above its base line (a curb's top, a floor's edge), clamped near its foot by short round posts
 * about every 1.2 m on the walking side, each with two bolt heads; the round handrail runs just below the pane's top on
 * L brackets bolted through the glass. a and b are where it stands (three.js points; a sloped run follows the stair);
 * `side` is the world (x, z) direction of the walking side. Glass "rails" (a collider), steel "chrome".
 */
export function postRail(a: V3, b: V3, side: [number, number]) {
  const lift = 0.04;
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  const n: V3 = [(b[2] - a[2]) / len, 0, -(b[0] - a[0]) / len];
  const up = (p: V3, h: number): V3 => [p[0], p[1] + h, p[2]];
  geo("rails").quad(up(a, lift), up(b, lift), up(b, RAIL_H), up(a, RAIL_H), n);
  const [sx, sz] = side;
  const off = (p: V3, d: number, h: number): V3 => [p[0] + sx * d, p[1] + h, p[2] + sz * d];
  const lerp = (f: number): V3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  const chrome = geo("chrome");
  const hh = RAIL_H - 0.09; // the handrail's centre, just below the top of the pane
  const stand = 0.075; // how far it stands off the glass
  addTo(chrome, tubeGeo(off(a, stand, hh), off(b, stand, hh), 0.022, 8));
  // the spigots: inset from the ends, about every 1.2 m
  const inset = Math.min(0.15, len / 4) / len;
  const posts = Math.max(1, Math.round((len - 0.3) / 1.2));
  for (let k = 0; k <= posts; k++) {
    const g = lerp(inset + ((1 - 2 * inset) * k) / posts);
    addTo(chrome, tubeGeo(off(g, 0.032, 0), off(g, 0.032, 0.24), 0.024, 8, true));
    for (const h of [0.1, 0.19]) addTo(chrome, tubeGeo(off(g, 0.008, h), off(g, 0, h), 0.012, 6, true)); // the clamp bolts, through the glass
  }
  // the handrail's brackets: out of the glass, then up into the rail
  const brackets = Math.max(1, Math.round(len / 1.5));
  for (let k = 0; k <= brackets; k++) {
    const g = lerp(inset + ((1 - 2 * inset) * k) / brackets);
    addTo(chrome, tubeGeo(off(g, 0, hh - 0.07), off(g, stand, hh - 0.07), 0.009, 5));
    addTo(chrome, tubeGeo(off(g, stand, hh - 0.075), off(g, stand, hh), 0.009, 5));
    addTo(chrome, tubeGeo(off(g, 0, hh - 0.07), off(g, 0.01, hh - 0.07), 0.02, 6, true)); // the bolt cap on the glass
  }
}
