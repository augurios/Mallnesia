// The escalators between Atrium A and Atrium B (src/engine/escalators-def.ts has the layout and the step path): two
// up/down pairs, each a cross (its two escalators start at opposite ends), the 2->3 pair right above the 1->2 one. This file paints their cells into the floor
// grid and builds everything about them that does not move: the trusses' white cladding, the floor plates and combs,
// the stainless skirts and decks, the glass balustrades, the stop buttons and handrail inlets, the glass rails where a
// landing meets the far end of an escalator, and the smooth ground the player walks on (`floor_ramp`, never drawn). The steps, the handrails and the direction lights move or change, so the game builds them
// (src/engine/escalators-view.ts).
//
// Look: a standard modern mall escalator in the language of the stair towers (no photo of the real ones): low
// stainless decks, frameless glass, black rubber handrails looping round at the newels, white truss cladding like the
// round landings, aluminium plates with yellow combs.
import { CELL, NX, WALK, HOLE, FLOOR_H } from "./config.mts";
import { glassRail } from "./rail.mts";
import { floors } from "./grid.mts";
import { type V3, type Geo, geo, addTo, facedQuad, tubeGeo } from "./geo.mts";
import {
  ESC, ESC_STRIP, ESC_X, ESC_LANES, ESCALATORS, ESC_U, type Escalator, lineAt, walkAt, escPlan, innerSide,
} from "../../src/engine/escalators-def.ts";

/**
 * The strip's cells: the solid block the plan draws becomes atrium (floor on floor 1, open above), and each pair's
 * lane becomes the zone "esczone" on the two floors it joins. The landings are the plan's own boxes.
 */
export function paintEscalators() {
  const i0 = Math.round(ESC_STRIP.x0 / CELL);
  const i1 = Math.round(ESC_STRIP.x1 / CELL);
  const j0 = Math.round(ESC_STRIP.y0 / CELL);
  const j1 = Math.round(ESC_STRIP.y1 / CELL);
  floors.forEach((f, fi) => {
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const c = j * NX + i;
        if (f.kind[c] !== "escalator") continue;
        f.cls[c] = fi === 0 ? WALK : HOLE;
        f.kind[c] = "void";
      }
    for (const lane of ESC_LANES) {
      if (fi !== lane.lower && fi !== lane.lower + 1) continue;
      for (let j = Math.round(lane.y0 / CELL); j < Math.round(lane.y1 / CELL); j++)
        for (let i = Math.round(ESC_X[0] / CELL); i < Math.round(ESC_X[1] / CELL); i++) {
          f.cls[j * NX + i] = WALK;
          f.kind[j * NX + i] = "esczone";
        }
    }
  });
}

// ---- geometry helpers in an escalator's frame ----------------------------------------------------------------------

/** u samples along a truss: every 0.5 m, every 0.1 m through the two curves, and every breakpoint. */
const U_SAMPLES = (() => {
  const set = new Set<number>();
  for (let u = 0; u <= ESC.length + 1e-6; u += 0.5) set.add(+u.toFixed(3));
  for (const [a, b] of [[ESC_U[1], ESC_U[2]], [ESC_U[3], ESC_U[4]]])
    for (let u = a; u <= b + 1e-6; u += 0.1) set.add(+u.toFixed(3));
  for (const u of [...ESC_U, ESC.newelU, ESC.length - ESC.newelU]) set.add(+u.toFixed(3));
  return [...set].sort((a, b) => a - b);
})();
const between = (a: number, b: number) => U_SAMPLES.filter((u) => u >= a - 1e-6 && u <= b + 1e-6);

type Frame = { e: Escalator; base: number };
/** World point of (u, v, h) in an escalator's frame; h is above its lower floor. */
const W = ({ e, base }: Frame, u: number, v: number, h: number): V3 => {
  const [x, y] = escPlan(e, u, v);
  return [x, base + h, -y];
};
/** A world direction from one in the frame. */
const Wd = ({ e }: Frame, du: number, dv: number, dh: number): V3 => [e.dir * du, dh, -(e.dir * dv)];

/** A quad whose normal is worked out from its corners and turned toward `toward`. */
function quadToward(g: Geo, a: V3, b: V3, c: V3, d: V3, toward: V3) {
  const e1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const e2 = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
  let n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(...n);
  if (len < 1e-9) return; // degenerate (a quad that tapers to nothing)
  n = [n[0] / len, n[1] / len, n[2] / len];
  if (n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] < 0) n = [-n[0], -n[1], -n[2]];
  facedQuad(g, a, b, c, d, n);
}

/**
 * A surface swept along the truss: for each u in `us`, the cross-section `profile` of (v, h) points, h measured from
 * `lineOf(u)`. `toward` gives each segment's facing in the frame as (dv, dh).
 */
function sweepU(g: Geo, f: Frame, us: number[], profile: [number, number][], toward: [number, number], lineOf: (u: number) => number = lineAt) {
  for (let k = 0; k + 1 < us.length; k++) {
    const ua = us[k];
    const ub = us[k + 1];
    const ha = lineOf(ua);
    const hb = lineOf(ub);
    for (let p = 0; p + 1 < profile.length; p++) {
      const [v0, h0] = profile[p];
      const [v1, h1] = profile[p + 1];
      quadToward(g, W(f, ua, v0, ha + h0), W(f, ub, v0, hb + h0), W(f, ub, v1, hb + h1), W(f, ua, v1, ha + h1), Wd(f, 0, toward[0], toward[1]));
    }
  }
}

/** A box in the frame, u0..u1, v0..v1, h0..h1 above the lower floor (flat, not following the line). */
function boxF(g: Geo, f: Frame, u0: number, u1: number, v0: number, v1: number, h0: number, h1: number) {
  const P = (u: number, v: number, h: number) => W(f, u, v, h);
  const faces: [V3, V3, V3, V3, V3][] = [
    [P(u0, v0, h1), P(u1, v0, h1), P(u1, v1, h1), P(u0, v1, h1), Wd(f, 0, 0, 1)],
    [P(u0, v0, h0), P(u1, v0, h0), P(u1, v1, h0), P(u0, v1, h0), Wd(f, 0, 0, -1)],
    [P(u0, v0, h0), P(u1, v0, h0), P(u1, v0, h1), P(u0, v0, h1), Wd(f, 0, -1, 0)],
    [P(u0, v1, h0), P(u1, v1, h0), P(u1, v1, h1), P(u0, v1, h1), Wd(f, 0, 1, 0)],
    [P(u0, v0, h0), P(u0, v1, h0), P(u0, v1, h1), P(u0, v0, h1), Wd(f, -1, 0, 0)],
    [P(u1, v0, h0), P(u1, v1, h0), P(u1, v1, h1), P(u1, v0, h1), Wd(f, 1, 0, 0)],
  ];
  for (const [a, b, c, d, n] of faces) facedQuad(g, a, b, c, d, n);
}

/** A short cylinder (a button, a screw head) standing out of a face along `axis` (a frame direction). */
function knob(g: Geo, f: Frame, u: number, v: number, h: number, axis: [number, number, number], r: number, len: number, sides = 8) {
  const a = W(f, u, v, h);
  const d = Wd(f, ...axis);
  addTo(g, tubeGeo(a, [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len], r, sides, true));
}

/**
 * The floor plates' v range: the truss's width, and on the side facing the other escalator of the pair, on to the
 * middle of the gap between them, so that where two plates of the stacked pairs meet on floor 2 there is no gap.
 */
function plateV(e: Escalator): [number, number] {
  const W2 = ESC.unitW / 2;
  const ext = ESC.interdeck / 2;
  return innerSide(e) > 0 ? [-W2, W2 + ext] : [-W2 - ext, W2];
}

// ---- one truss: cladding and plates ------------------------------------------------------------------------------------

function buildTruss(e: Escalator) {
  const f: Frame = { e, base: e.lower * FLOOR_H };
  const W2 = ESC.unitW / 2;
  const clad = geo("esc_clad");
  // Under the step line the truss is a closed box. On floor 1 it stands on the floor (its underside cut off there);
  // elsewhere it hangs below the landing it rises from or comes to, like the pit box of a real escalator.
  const under = (u: number) => (e.lower === 0 ? Math.max(0, lineAt(u) - ESC.trussD) : lineAt(u) - ESC.trussD);
  const deckTop = (u: number) => lineAt(u) + 0.1;
  const us = U_SAMPLES;
  for (const s of [-1, 1]) {
    // the sides, from the underside up to the outer deck's edge
    for (let k = 0; k + 1 < us.length; k++) {
      const ua = us[k];
      const ub = us[k + 1];
      quadToward(clad, W(f, ua, s * W2, under(ua)), W(f, ub, s * W2, under(ub)), W(f, ub, s * W2, deckTop(ub)), W(f, ua, s * W2, deckTop(ua)), Wd(f, 0, s, 0));
    }
  }
  // the underside (left out where it sits on the floor)
  for (let k = 0; k + 1 < us.length; k++) {
    const ua = us[k];
    const ub = us[k + 1];
    if (e.lower === 0 && under(ua) < 0.001 && under(ub) < 0.001) continue;
    quadToward(clad, W(f, ua, -W2, under(ua)), W(f, ub, -W2, under(ub)), W(f, ub, W2, under(ub)), W(f, ua, W2, under(ua)), Wd(f, 0, 0, -1));
  }
  // the two ends, below the plates
  for (const [u, out] of [[0, -1], [ESC.length, 1]] as const) {
    const top = lineAt(u) + ESC.plateH;
    if (top - under(u) > 0.001)
      quadToward(clad, W(f, u, -W2, under(u)), W(f, u, W2, under(u)), W(f, u, W2, top), W(f, u, -W2, top), Wd(f, out, 0, 0));
  }
  // Floor plates at both ends (see plateV): grooved aluminium, the outer edge chamfered down to the floor.
  const plate = geo("floor_escplate");
  const [p0, p1] = plateV(e);
  for (const [ua, ub, h, outU] of [[0, ESC_U[0], 0, -1], [ESC_U[5], ESC.length, ESC.rise, 1]] as const) {
    const P = (u: number, v: number, hh: number) => W(f, u, v, h + hh);
    facedQuad(plate, P(ua, p0, ESC.plateH), P(ub, p0, ESC.plateH), P(ub, p1, ESC.plateH), P(ua, p1, ESC.plateH), [0, 1, 0]);
    const uo = outU < 0 ? ua : ub;
    const ui = uo + (outU < 0 ? 0.08 : -0.08); // chamfer
    quadToward(geo("brushed"), P(uo, p0, 0), P(uo, p1, 0), P(ui, p1, ESC.plateH), P(ui, p0, ESC.plateH), Wd(f, outU, 0, 1));
  }
}

// ---- the landings' edges ------------------------------------------------------------------------------------------------

/**
 * Above floor 1, where a landing meets the lanes, only the escalators whose end is level with it are open: the glass
 * rail of the atrium edges runs across the rest (the far end of the other escalator, high overhead or a floor down, and
 * the gaps), and a short return of the same rail runs along each open plate's sides, so nobody steps off a plate's
 * edge into the void. (The shell leaves the landing-to-lane edge open: the units do not sit on the 0.5 m grid.)
 */
function buildLandingRails() {
  const RETURN = 0.7; // past the newel's glass, which closes the side from there on
  for (const x of ESC_X) {
    const inward = x === ESC_X[0] ? 1 : -1;
    for (let fl = 1; fl <= 2; fl++) {
      const base = fl * FLOOR_H;
      // the lanes on this floor, as y spans (merged where they touch or overlap: the pairs share one lane)
      const spans: [number, number][] = [];
      for (const l of [...ESC_LANES].sort((a, b) => a.y0 - b.y0)) {
        if (fl !== l.lower && fl !== l.lower + 1) continue;
        const last = spans[spans.length - 1];
        if (last && l.y0 <= last[1] + 1e-6) last[1] = Math.max(last[1], l.y1);
        else spans.push([l.y0, l.y1]);
      }
      // the plates level with this landing at this end
      const open: [number, number][] = [];
      for (const e of ESCALATORS) {
        const end = fl === e.lower ? 0 : fl === e.lower + 1 ? ESC.length : -1;
        if (end < 0 || Math.abs(e.footX + e.dir * end - x) > 1e-6) continue;
        const ys = plateV(e).map((v) => escPlan(e, 0, v)[1]);
        open.push([Math.min(...ys), Math.max(...ys)]);
      }
      open.sort((a, b) => a[0] - b[0]);
      const merged: [number, number][] = [];
      for (const o of open) {
        const last = merged[merged.length - 1];
        if (last && o[0] <= last[1] + 1e-6) last[1] = Math.max(last[1], o[1]);
        else merged.push([...o]);
      }
      const P = (px: number, py: number): [number, number, number] => [px, base, -py];
      // across the end, where nothing is open
      for (const [y0, y1] of spans) {
        let y = y0;
        for (const [o0, o1] of [...merged.filter(([a, b]) => b > y0 && a < y1), [y1, y1]]) {
          if (o0 - y > 0.01) glassRail(P(x, y), P(x, Math.min(o0, y1)), [-inward, 0]);
          y = Math.max(y, o1);
        }
      }
      // the returns along the open plates' sides; the walking side is the plate's
      for (const [o0, o1] of merged) {
        glassRail(P(x, o0), P(x + inward * RETURN, o0), [0, -1]);
        glassRail(P(x, o1), P(x + inward * RETURN, o1), [0, 1]);
      }
      // Where two plates meet (floor 2: one pair's top beside the other's foot), the gap between their trusses opens
      // past the plates: an invisible barrier closes it from one balustrade's glass to the other's.
      for (let k = 0; k + 1 < open.length; k++) {
        if (open[k + 1][0] - open[k][1] > 1e-6) continue;
        const ym = open[k][1];
        const half = ESC.interdeck / 2 + (ESC.unitW / 2 - ESC.glassV);
        const xb = x + inward * ESC.newelU;
        geo("barrier").quad(P(xb, ym - half), P(xb, ym + half), [xb, base + 1.2, -(ym + half)], [xb, base + 1.2, -(ym - half)], [inward, 0, 0]);
      }
    }
  }
}

// ---- one escalator: skirts, decks, glass, combs, hardware, ground ------------------------------------------------------

function buildUnit(e: Escalator) {
  const f: Frame = { e, base: e.lower * FLOOR_H };
  const [, , , , , u5] = ESC_U;
  const u0 = ESC_U[0];
  const brushed = geo("brushed");
  const newel = ESC.newelU;
  for (const s of [-1, 1]) {
    // Skirt: brushed stainless, just outside the steps, from below the treads to the inner deck.
    sweepU(brushed, f, between(0.25, ESC.length - 0.25), [[s * ESC.skirtV, -0.3], [s * ESC.skirtV, ESC.skirtH]], [-s, 0]);
    // Inner deck: a narrow sloped strip from the skirt up to the glass channel.
    sweepU(brushed, f, between(0.25, ESC.length - 0.25), [[s * ESC.skirtV, ESC.skirtH], [s * (ESC.glassV - 0.012), ESC.glassH0]], [-s * 0.3, 1]);
    // Outer deck: from the glass channel down to the truss side, with a rounded nose.
    const outer = ESC.unitW / 2;
    sweepU(brushed, f, U_SAMPLES, [[s * (ESC.glassV + 0.012), ESC.glassH0], [s * (outer - 0.04), 0.12], [s * outer, 0.1]], [s * 0.2, 1]);
    // Deck ends at the newels, closing the low decks against the plates.
    for (const [u, out] of [[0.25, -1], [ESC.length - 0.25, 1]] as const) {
      const h = lineAt(u);
      quadToward(brushed, W(f, u, s * ESC.skirtV, h + ESC.plateH), W(f, u, s * outer, h + ESC.plateH), W(f, u, s * outer, h + 0.12), W(f, u, s * ESC.skirtV, h + ESC.skirtH), Wd(f, out, 0, 0));
    }
    // Screws along the inner deck, every 0.6 m.
    for (let u = 0.6; u < ESC.length - 0.5; u += 0.6) knob(geo("chrome"), f, u, s * ((ESC.skirtV + ESC.glassV) / 2), lineAt(u) + (ESC.skirtH + ESC.glassH0) / 2 + 0.002, [0, 0, 1], 0.006, 0.004, 5);
    // Glass balustrade: a strip along the run, and a half disc at each newel, under the handrail's loop.
    const glass = geo("rails");
    const gv = s * ESC.glassV;
    sweepU(glass, f, between(newel, ESC.length - newel), [[gv, ESC.glassH0], [gv, ESC.glassH1]], [s, 0]);
    const cy = ESC.railH - ESC.newelR;
    const gr = ESC.glassH1 - cy;
    for (const [uc, out] of [[newel, -1], [ESC.length - newel, 1]] as const) {
      const h = lineAt(uc);
      const n = 10;
      for (let k = 0; k < n; k++) {
        const a0 = Math.PI / 2 + (k / n) * Math.PI;
        const a1 = Math.PI / 2 + ((k + 1) / n) * Math.PI;
        // from the top (a = pi/2) out past the newel (a = pi) to the bottom (a = 3pi/2)
        const pt = (a: number): V3 => W(f, uc - out * Math.cos(a) * gr, gv, h + cy + Math.sin(a) * gr);
        const c = W(f, uc, gv, h + cy);
        quadToward(glass, c, pt(a0), pt(a1), pt(a1), Wd(f, 0, s, 0));
      }
      // Handrail inlet: a black rubber-lipped housing where the handrail dives into the deck, at the foot of the loop.
      const ui = uc + out * 0.12;
      boxF(geo("esc_rubber"), f, Math.min(ui, ui + out * 0.16), Math.max(ui, ui + out * 0.16), gv - 0.05, gv + 0.05, h + 0.1, h + 0.24);
    }
  }
  // Combs: the yellow band at the edge of each plate, with teeth reaching over the steps' cleats.
  const yellow = geo("esc_yellow");
  for (const [uc, into, h] of [[u0, 1, 0], [u5, -1, ESC.rise]] as const) {
    const band = 0.22;
    const ua = uc - into * band;
    const P = (u: number, v: number, hh: number) => W(f, u, v, h + hh);
    facedQuad(yellow, P(Math.min(ua, uc), -ESC.skirtV, ESC.plateH + 0.003), P(Math.max(ua, uc), -ESC.skirtV, ESC.plateH + 0.003), P(Math.max(ua, uc), ESC.skirtV, ESC.plateH + 0.003), P(Math.min(ua, uc), ESC.skirtV, ESC.plateH + 0.003), [0, 1, 0]);
    // the comb's face, down into the pit
    quadToward(yellow, P(uc, -ESC.skirtV, ESC.plateH + 0.003), P(uc, ESC.skirtV, ESC.plateH + 0.003), P(uc, ESC.skirtV, ESC.lift - 0.04), P(uc, -ESC.skirtV, ESC.lift - 0.04), Wd(f, into, 0, 0.3));
    const teeth = 24;
    for (let k = 0; k < teeth; k++) {
      const v = -ESC.stepW / 2 + (k + 0.5) * (ESC.stepW / teeth);
      const w = (ESC.stepW / teeth) * 0.28;
      const tip = uc + into * 0.07;
      // a wedge: flush with the plate at the comb, sloping down to the tip
      quadToward(yellow, P(uc, v - w, ESC.plateH + 0.003), P(uc, v + w, ESC.plateH + 0.003), P(tip, v + w * 0.6, ESC.lift + 0.002), P(tip, v - w * 0.6, ESC.lift + 0.002), [0, 1, 0]);
    }
    // Emergency stop on the right-hand skirt, just before the comb: a red mushroom button in a yellow ring, and a key switch.
    const side = -1; // right of the way up
    const ub = uc - into * 0.55;
    const hb = h + 0.07;
    knob(geo("esc_yellow"), f, ub, side * ESC.skirtV, hb, [0, -side, 0], 0.045, 0.006, 12);
    knob(geo("esc_red"), f, ub, side * ESC.skirtV, hb, [0, -side, 0], 0.028, 0.03, 12);
    knob(geo("chrome"), f, ub - into * 0.14, side * ESC.skirtV, hb, [0, -side, 0], 0.014, 0.008, 8);
  }
  // A dark pit floor under the steps: the gaps between them show black, not the truss's inside.
  sweepU(geo("esc_pit"), f, between(u0 - 0.4, u5 + 0.4), [[-ESC.skirtV, -0.33], [ESC.skirtV, -0.33]], [0, 1]);
  // The ground the player stands on over the steps: smooth, along the treads (never drawn). The plates are ground themselves.
  sweepU(geo("floor_ramp"), f, between(u0, u5), [[-ESC.skirtV, 0], [ESC.skirtV, 0]], [0, 1], walkAt);
}

export function buildEscalators() {
  for (const e of ESCALATORS) {
    buildTruss(e);
    buildUnit(e);
  }
  buildLandingRails();
}
