// The stage under the floor 3 cinema food stand (reference/other photos/cinema-food-stand-*; defined in
// src/engine/stage.ts): a platform of polished black granite three steps above the concourse, the steps in white
// porcelain with a black anti-slip strip behind each nose. In the middle the steps stop for a notch where
// the platform's face goes straight down and the ticket kiosk stands against it (a kit piece). The platform and the treads are ground (their
// materials start with "floor"); the faces are not colliders: the player walks up the 15 cm risers.
import { FLOOR_H } from "./config.mts";
import { geo, facedQuad, boxGeo, addTo } from "./geo.mts";
import { STAGE, STAGE_H, STAGE_FOOT } from "../../src/engine/stage.ts";

export function buildStage() {
  const s = STAGE;
  const y0 = s.floor * FLOOR_H;
  const Z = (planY: number) => -planY;
  const top = geo("floor_granite");
  const tread = geo("floor_step");
  const face = geo("stage_riser");
  const strip = geo("stage_strip");
  /** A horizontal quad over plan x a..b, plan y c..d, at height h. */
  const flat = (g: typeof top, a: number, b: number, c: number, d: number, h: number) =>
    facedQuad(g, [a, h, Z(c)], [b, h, Z(c)], [b, h, Z(d)], [a, h, Z(d)], [0, 1, 0]);
  /** A vertical face across x (facing -plan y, toward the concourse) at plan y, from height h0 to h1. */
  const front = (a: number, b: number, py: number, h0: number, h1: number) =>
    facedQuad(face, [a, h0, Z(py)], [b, h0, Z(py)], [b, h1, Z(py)], [a, h1, Z(py)], [0, 0, 1]);
  /** A vertical face along plan y at x, facing `dir` (±1 in x). */
  const side = (x: number, c: number, d: number, h0: number, h1: number, dir: number) =>
    facedQuad(face, [x, h0, Z(c)], [x, h0, Z(d)], [x, h1, Z(d)], [x, h1, Z(c)], [dir, 0, 0]);

  // the platform
  flat(top, s.x0, s.x1, s.edge, s.back, y0 + STAGE_H);
  for (const [x0, x1, hy0, hy1] of s.halls) flat(top, x0, x1, hy0, hy1, y0 + STAGE_H); // the cinemas' hallways
  // the steps, either side of the kiosk's notch: treads from the bottom nose up, the riser under each nose, the ends stepped
  const [n0, n1] = s.notch;
  for (const [a, b] of [[s.x0, n0], [n1, s.x1]]) {
    for (let k = 0; k < s.steps; k++) {
      const nose = STAGE_FOOT + k * s.tread; // plan y of this riser
      const h = y0 + s.rise * (k + 1);
      front(a, b, nose, h - s.rise, h);
      if (k < s.steps - 1) flat(tread, a, b, nose, nose + s.tread, h);
      // the anti-slip strip, 3 cm behind the nose, 4 cm wide, proud by 2 mm (on the top step it runs along the granite)
      addTo(strip, boxGeo(a + 0.05, b - 0.05, h, h + 0.002, Z(nose + 0.07), Z(nose + 0.03)));
      // the step's ends: against the shops' walls at the stage's ends (seen only in front of them), and into the notch
      const back = k < s.steps - 1 ? nose + s.tread : s.back;
      if (a === s.x0) side(a, nose, back, y0, h, -1);
      else side(a, nose, k < s.steps - 1 ? back : s.edge, y0, h, -1);
      if (b === s.x1) side(b, nose, back, y0, h, 1);
      else side(b, nose, k < s.steps - 1 ? back : s.edge, y0, h, 1);
    }
  }
  // in the notch the platform's face goes straight down, behind the ticket kiosk, under a black granite nosing
  front(n0, n1, s.edge, y0, y0 + STAGE_H);
  addTo(top, boxGeo(n0, n1, y0 + STAGE_H - 0.03, y0 + STAGE_H, Z(s.edge), Z(s.edge - 0.012)));
}
