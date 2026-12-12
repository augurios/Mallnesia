import * as THREE from "three";
import { ESC, ESC_PATH_LEN, ESC_U, ESCALATORS, type Escalator, escPlan, lineAt, pathAt } from "./escalators-def.ts";
import type { EscState } from "./escalators";

// The escalators' moving parts (the static ones are in the blockout, scripts/blockout/escalators.mts): the steps, the
// black rubber handrails, and the small direction lights at each end. Drawn from the running state in escalators.ts.
//
// Steps: one InstancedMesh per escalator (and one for their yellow edges), every step placed along the path its nose
// follows (escalators-def.ts), level the whole way like real steps (two tracks keep them level), so they flatten into
// a moving walkway at the combs and climb as a stair in between. The loop is longer than the visible run by a step at
// each end: a step that runs past one comb jumps to the other, out of sight under the plates.
// Handrails: a C-section swept along the glass top and round both newels; a scuffed pattern in a small texture, whose
// offset scrolls with the steps. Lights: green at the end you board, red at the one you leave by, dark when stopped.

const P = ESC.pitch;
const STEPS = Math.ceil((ESC_PATH_LEN + 2 * P) / P);
const LOOP = STEPS * P;

type V3 = [number, number, number];

/** World point (three.js) of (u, v, h) on an escalator, h above its lower floor. */
function W(e: Escalator, u: number, v: number, h: number): V3 {
  const [x, y] = escPlan(e, u, v);
  return [x, e.lower * ESC.rise + h, -y];
}

/** One step in its own frame: +x toward the top of the escalator, y up (0 = the tread's top), z across. */
function stepGeometries() {
  const body: number[] = [];
  const bodyN: number[] = [];
  const yellow: number[] = [];
  const yellowN: number[] = [];
  const quad = (pos: number[], nrm: number[], a: V3, b: V3, c: V3, d: V3, n: V3) => {
    // wind it to face along n
    const cr = [
      (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
      (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    ];
    const pts = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of pts) {
      pos.push(...p);
      nrm.push(...n);
    }
  };
  const box = (pos: number[], nrm: number[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    quad(pos, nrm, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
    quad(pos, nrm, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1]);
    quad(pos, nrm, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    quad(pos, nrm, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0]);
    quad(pos, nrm, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
  };
  const T = ESC.tread;
  const hw = ESC.stepW / 2;
  const edge = 0.04; // the yellow demarcation: along the front and both sides
  const th = 0.03; // tread thickness
  box(body, bodyN, -T, -edge, -th, 0, -hw + edge, hw - edge); // the cleated tread
  box(yellow, yellowN, -edge, 0, -th, 0, -hw, hw); // front edge
  box(yellow, yellowN, -T, -edge, -th, 0, -hw, -hw + edge); // sides
  box(yellow, yellowN, -T, -edge, -th, 0, hw - edge, hw);
  // The riser at the tread's back: cleated, curved a little (it rolls against the step below in the curves), from the
  // tread down to below the next step's tread.
  const seg = 4;
  const riserX = (t: number) => -T + 0.025 * Math.sin(Math.PI * t); // t 0 at the top, 1 at the bottom
  for (let k = 0; k < seg; k++) {
    const t0 = k / seg;
    const t1 = (k + 1) / seg;
    const y0 = -th - t0 * (ESC.riser - th);
    const y1 = -th - t1 * (ESC.riser - th);
    quad(body, bodyN, [riserX(t0), y0, -hw], [riserX(t0), y0, hw], [riserX(t1), y1, hw], [riserX(t1), y1, -hw], [-1, 0, 0]);
  }
  // The side plates (the step's yoke): a triangle each side, tread to the bottom of the riser.
  for (const z of [-hw, hw]) {
    const n: V3 = [0, 0, Math.sign(z)];
    quad(body, bodyN, [-T, -th, z], [-0.02, -th, z], [-T + 0.03, -ESC.riser, z], [-T + 0.03, -ESC.riser, z], n);
  }
  const make = (pos: number[], nrm: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    return g;
  };
  return { body: make(body, bodyN), yellow: make(yellow, yellowN) };
}

/** The handrail's path in (u, h): from its inlet at the foot, round the foot newel, up the run, round the top newel, into its inlet. */
function handrailPath(): [number, number][] {
  const R = ESC.newelR;
  const footC = ESC.newelU;
  const topC = ESC.length - ESC.newelU;
  const cy = ESC.railH - R;
  const pts: [number, number][] = [];
  pts.push([footC + 0.18, cy - R]); // in the foot inlet
  const n = 14;
  for (let k = 0; k <= n; k++) {
    const a = 1.5 * Math.PI - (k / n) * Math.PI; // bottom, out past the newel, top
    pts.push([footC + R * Math.cos(a), cy + R * Math.sin(a)]);
  }
  for (let u = footC + 0.25; u < topC - 0.01; u += u > ESC_U[1] - 0.2 && u < ESC_U[4] + 0.2 ? 0.1 : 0.5) pts.push([u, lineAt(u) + ESC.railH]);
  for (let k = 0; k <= n; k++) {
    const a = 0.5 * Math.PI - (k / n) * Math.PI; // top, out past the newel, bottom
    pts.push([topC + R * Math.cos(a), ESC.rise + cy + R * Math.sin(a)]);
  }
  pts.push([topC - 0.18, ESC.rise + cy - R]);
  return pts;
}

/** Section of the handrail: (across, out) with out 0 at its crown, the C opening down onto the glass. */
const RAIL_SECTION: [number, number][] = [
  [0.034, -0.046], [0.041, -0.032], [0.041, -0.014], [0.031, -0.003], [0.012, 0], [-0.012, 0], [-0.031, -0.003], [-0.041, -0.014], [-0.041, -0.032], [-0.034, -0.046],
];

function handrailGeometry(e: Escalator, side: number): THREE.BufferGeometry {
  const path = handrailPath();
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const v0 = side * ESC.glassV;
  let along = 0;
  const ring = RAIL_SECTION.length;
  // the section's own normals (2D, across and out), from its neighbours
  const secN = RAIL_SECTION.map((p, i) => {
    const a = RAIL_SECTION[Math.max(0, i - 1)];
    const b = RAIL_SECTION[Math.min(ring - 1, i + 1)];
    const dw = b[0] - a[0];
    const dn = b[1] - a[1];
    const l = Math.hypot(dw, dn) || 1;
    // outward: rotate the tangent; the section runs from +across to -across over the crown
    return [dn / l, -dw / l] as [number, number];
  });
  for (let k = 0; k < path.length; k++) {
    const [u, h] = path[k];
    const a = path[Math.max(0, k - 1)];
    const b = path[Math.min(path.length - 1, k + 1)];
    if (k > 0) along += Math.hypot(u - a[0], h - a[1]);
    const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tu = (b[0] - a[0]) / tl;
    const tht = (b[1] - a[1]) / tl;
    const nu = -tht; // in-plane normal, away from the loop's inside
    const nh = tu;
    for (let i = 0; i < ring; i++) {
      const [w, o] = RAIL_SECTION[i];
      pos.push(...W(e, u + nu * o, v0 + w * side, h + nh * o));
      const [sw, so] = secN[i];
      const n = W(e, nu * so, sw * side, nh * so); // as a direction: subtract the frame's origin below
      const o0 = W(e, 0, 0, 0);
      const d = [n[0] - o0[0], n[1] - o0[1], n[2] - o0[2]];
      const dl = Math.hypot(d[0], d[1], d[2]) || 1;
      nrm.push(d[0] / dl, d[1] / dl, d[2] / dl);
      uv.push(along / 2, i / (ring - 1));
    }
  }
  for (let k = 0; k + 1 < path.length; k++)
    for (let i = 0; i + 1 < ring; i++) {
      const a = k * ring + i;
      const b = a + ring;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // its winding depends on the side and the direction: draw both faces rather than work it out per rail
  return g;
}

/** A strip of scuffed black rubber: mostly even, some paler rubbed patches and darker joins, repeating every 2 m. */
function rubberTexture(): THREE.DataTexture {
  const n = 256;
  const data = new Uint8Array(n * 4);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const v = 200 + rnd() * 30;
    data.set([v, v, v, 255], i * 4);
  }
  for (let k = 0; k < 9; k++) {
    // rubbed patches, a few cm to a few dm long
    const c = Math.floor(rnd() * n);
    const len = 2 + Math.floor(rnd() * 14);
    for (let i = 0; i < len; i++) {
      const j = ((c + i) % n) * 4;
      const v = Math.min(255, data[j] + 40 + rnd() * 15);
      data.set([v, v, v, 255], j);
    }
  }
  for (const c of [Math.floor(n * 0.3), Math.floor(n * 0.8)]) data.set([90, 90, 90, 255], c * 4); // joins in the belt
  const tex = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const LIGHT = {
  green: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 1.0, 0.35) }),
  red: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.08, 0.04) }),
  off: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.03, 0.03, 0.03) }),
};

interface Unit {
  e: Escalator;
  steps: THREE.InstancedMesh;
  edges: THREE.InstancedMesh;
  rail: THREE.MeshStandardMaterial;
  /** [foot, top] direction lights. */
  lights: [THREE.Mesh, THREE.Mesh];
  lastPhase: number;
  lastOn: boolean | null;
}

export function createEscalatorsView() {
  const group = new THREE.Group();
  group.name = "escalators";
  const { body, yellow } = stepGeometries();
  // Material names key the surface detail in materials.ts (styleBlockout): cleated aluminium, painted yellow.
  const stepMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.21, 0.22, 0.23), roughness: 0.4, metalness: 0.0 });
  stepMat.name = "esc_step";
  const yellowMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.55, 0.32, 0.012), roughness: 0.5 });
  yellowMat.name = "esc_yellow";
  const rubber = rubberTexture();
  const lightGeo = new THREE.PlaneGeometry(0.07, 0.045);
  const units: Unit[] = ESCALATORS.map((e) => {
    const steps = new THREE.InstancedMesh(body, stepMat, STEPS);
    const edges = new THREE.InstancedMesh(yellow, yellowMat, STEPS);
    for (const m of [steps, edges]) {
      m.frustumCulled = false; // the instances spread far past the one step's bounds
      m.name = `${e.id}_steps`;
      group.add(m);
    }
    const tex = rubber.clone();
    tex.needsUpdate = true;
    const rail = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.05, 0.05, 0.055), roughness: 0.45, map: tex, side: THREE.DoubleSide });
    rail.name = "esc_handrail";
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(handrailGeometry(e, side), rail);
      m.name = `${e.id}_handrail`;
      group.add(m);
    }
    // the direction lights, in the left-hand skirt facing across the steps, a little before each comb
    const light = (u: number) => {
      const m = new THREE.Mesh(lightGeo, LIGHT.off);
      m.position.set(...W(e, u, ESC.skirtV - 0.004, lineAt(u) + 0.075));
      m.rotation.y = e.dir > 0 ? 0 : Math.PI; // faces -v: across the steps, toward the stop button
      group.add(m);
      return m;
    };
    const lights: [THREE.Mesh, THREE.Mesh] = [light(ESC_U[0] - 0.55), light(ESC_U[5] + 0.55)];
    return { e, steps, edges, rail, lights, lastPhase: NaN, lastOn: null };
  });

  const m4 = new THREE.Matrix4();
  const place = (u: Unit, phase: number) => {
    const turn = u.e.dir > 0 ? 0 : Math.PI;
    const off = ((phase % P) + P) % P; // the steps are all alike: only the phase within one pitch matters
    for (let k = 0; k < STEPS; k++) {
      const s = ((k * P + off) % LOOP) - P;
      const [uu, h] = pathAt(s);
      m4.makeRotationY(turn).setPosition(...W(u.e, uu, 0, h + ESC.lift));
      u.steps.setMatrixAt(k, m4);
      u.edges.setMatrixAt(k, m4);
    }
    u.steps.instanceMatrix.needsUpdate = true;
    u.edges.instanceMatrix.needsUpdate = true;
  };

  return {
    group,
    /** Every frame, from the logic's states (same order as ESCALATORS). */
    update(states: readonly EscState[]) {
      for (const u of units) {
        const s = states.find((q) => q.e === u.e);
        if (!s) continue;
        if (s.phase !== u.lastPhase) {
          place(u, s.phase);
          if (u.rail.map) u.rail.map.offset.x = -s.phase / 2; // the handrail's pattern repeats every 2 m along it
          u.lastPhase = s.phase;
        }
        if (s.on !== u.lastOn) {
          const board = s.e.run > 0 ? 0 : 1; // the end you get on at
          u.lights[board].material = s.on ? LIGHT.green : LIGHT.off;
          u.lights[1 - board].material = s.on ? LIGHT.red : LIGHT.off;
          u.lastOn = s.on;
        }
      }
    },
  };
}
