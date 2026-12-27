import * as THREE from "three";
import { FLOOR_HEIGHT } from "./walk";
import { SHUTTER, shutterBays, type ShutterBay } from "./shutters-geom";

// The south front's roll-down shutters, the parts that move or glow (the bulkhead, posts and guides are in the blockout:
// scripts/blockout/shutters.mts; the places in shutters-geom.ts). Each bay's curtain is real corrugated geometry, galvanised
// steel slats on knuckle joints, worn: grime in the recesses, dirt and rust spots low down, streaks. Each slat has two
// staggered rows of small holes, drawn by the shader: the night beyond shows through them (the sky behind everything,
// the canopy and the street-side floor), and the street's sodium light glows in them, in pools from the lamps, with now
// and then a car's lights sweeping along. Far off, where a hole is smaller than a pixel, the curtain is its average: a
// faintly glowing, faintly see-through sheet. Inside, the light through the holes falls on the floor as a field of
// dots fading back from the curtain. A bottom bar with a lock and two handles, floor bolts at its ends.
//
// The main doors' two bays (exits.ts) are their own meshes: while the player holds them in sight they roll up (slowly,
// "ease open") and the street's light floods in under them; when the mall shuts them they drop at once.

const SLAT = SHUTTER.slat;
/** A slat's profile, (height from its lower edge, depth toward the inside) in m: the knuckle bulging in, a recess, the
 *  slightly crowned face (the holes are in it), a recess. Repeats every SLAT. */
const PROFILE: [number, number][] = [
  [0.0, 0.0],
  [0.004, 0.006],
  [0.008, 0.009],
  [0.012, 0.006],
  [0.016, 0.0],
  [0.02, -0.002],
  [0.032, 0.002],
  [0.057, 0.0048],
  [0.082, 0.002],
  [0.094, -0.002],
];
const depthAt = (v: number) => {
  const m = ((v % SLAT) + SLAT) % SLAT;
  for (let k = 0; k < PROFILE.length; k++) {
    const [v0, d0] = PROFILE[k];
    const [v1, d1] = k + 1 < PROFILE.length ? PROFILE[k + 1] : [SLAT, PROFILE[0][1]];
    if (m <= v1) return d0 + ((d1 - d0) * (m - v0)) / (v1 - v0);
  }
  return 0;
};

/** The street's sodium light seen through a hole, at full strength (linear, before the exposure). */
const STREET = [0.5, 0.26, 0.085];
/** The main doors' bays: their light stands out, and shows from the far end of the east hall. */
const DOOR_GLOW = 1.8;
/** The curtain stops this far short of each end of its bay, inside the guide channels. */
const END = 0.065;
/** The street's light in the holes, per floor (floor 1 is at the street; the balcony floors see more sky). */
const FLOOR_GLOW = [1, 0.7, 0.55];

interface Built {
  pos: number[];
  nrm: number[];
  sh: number[]; // (m along the bay, m up from the curtain's foot)
  info: number[]; // (glow, seed)
  idx: number[];
}
const fresh = (): Built => ({ pos: [], nrm: [], sh: [], info: [], idx: [] });

function toGeometry(b: Built): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nrm, 3));
  g.setAttribute("aSh", new THREE.Float32BufferAttribute(b.sh, 2));
  g.setAttribute("aInfo", new THREE.Float32BufferAttribute(b.info, 2));
  g.setIndex(b.idx);
  g.computeBoundingSphere();
  return g;
}

/** A bay's frame: plan point at (t along, s inside) and its three.js position at height y. */
function frame(bay: ShutterBay) {
  const L = Math.hypot(bay.b[0] - bay.a[0], bay.b[1] - bay.a[1]);
  const d = [(bay.b[0] - bay.a[0]) / L, (bay.b[1] - bay.a[1]) / L];
  const n = [-d[1], d[0]]; // the inside
  const at = (t: number, s: number, y: number): [number, number, number] => [bay.a[0] + d[0] * t + n[0] * s, y, -(bay.a[1] + d[1] * t + n[1] * s)];
  const inward = new THREE.Vector3(n[0], 0, -n[1]);
  return { L, at, inward };
}

/** The curtain of a bay, corrugated, from y0 (its foot) up `h`. */
function curtain(out: Built, bay: ShutterBay, y0: number, h: number, glow: number, seed: number) {
  const { L, at, inward } = frame(bay);
  // the rows: every profile point of every slat, from the foot up
  const rows: number[] = [];
  for (let v = 0; v < h - 1e-6; v += SLAT) for (const [pv] of PROFILE) if (v + pv < h) rows.push(v + pv);
  rows.push(h);
  const base = out.pos.length / 3;
  const t0 = END;
  const t1 = L - END;
  for (const v of rows) {
    const dd = depthAt(v);
    const slope = (depthAt(v + 0.001) - depthAt(v - 0.001)) / 0.002;
    const nl = Math.hypot(slope, 1);
    for (const t of [t0, t1]) {
      out.pos.push(...at(t, dd, y0 + v));
      out.nrm.push((inward.x * 1) / nl, -slope / nl, (inward.z * 1) / nl);
      out.sh.push(t, v);
      out.info.push(glow, seed);
    }
  }
  // facing the inside: (t0, v) (t1, v) (t1, v+) wound counter-clockwise seen from there when along x up points inside
  const right = new THREE.Vector3(...at(t1, 0, 0)).sub(new THREE.Vector3(...at(t0, 0, 0)));
  const ccw = right.clone().cross(new THREE.Vector3(0, 1, 0)).dot(inward) > 0;
  for (let r = 0; r + 1 < rows.length; r++) {
    const a = base + r * 2;
    if (ccw) out.idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    else out.idx.push(a, a + 3, a + 1, a, a + 2, a + 3);
  }
}

/** The hardware on the curtain's foot: the bottom bar, two handles, the lock, the floor bolts at its ends. */
function hardware(boxes: THREE.BufferGeometry[], bay: ShutterBay, y0: number) {
  const { L, at, inward } = frame(bay);
  const yaw = Math.atan2(inward.x, inward.z); // turns local +z to the inside
  const box = (t: number, w: number, s: number, ds: number, y: number, h: number) => {
    const g = new THREE.BoxGeometry(w, h, ds);
    g.rotateY(yaw);
    const p = at(t, s + ds / 2, y0 + y + h / 2);
    g.translate(p[0], p[1], p[2]);
    boxes.push(g);
  };
  box(L / 2, L - 2 * END, 0.004, 0.012, 0.0, 0.075); // the bottom bar
  box(L / 2, L - 2 * END, 0.004, 0.016, 0.072, 0.008); // its rolled top lip
  for (const f of [0.25, 0.75]) {
    const t = L * f;
    box(t - 0.07, 0.014, 0.016, 0.04, 0.03, 0.03); // the handle's standoffs
    box(t + 0.07, 0.014, 0.016, 0.04, 0.03, 0.03);
    box(t, 0.154, 0.05, 0.014, 0.034, 0.014); // its grip
  }
  box(L / 2, 0.07, 0.016, 0.006, 0.012, 0.055); // the lock's plate
  box(L / 2, 0.024, 0.022, 0.01, 0.028, 0.024); // its cylinder
  for (const t of [END + 0.12, L - END - 0.12]) {
    box(t, 0.05, 0.016, 0.03, 0.006, 0.05); // the floor bolt's housing
    box(t, 0.016, 0.046, 0.012, 0.0, 0.02); // its bolt, dropped into the sill
  }
}

/** The light through the holes on the floor inside a bay, from the curtain back to 2.2 m. */
function spill(out: Built, bay: ShutterBay, y: number, glow: number, seed: number) {
  const { L, at } = frame(bay);
  const base = out.pos.length / 3;
  const corners: [number, number][] = [[END, 0.02], [L - END, 0.02], [L - END, 2.2], [END, 2.2]];
  for (const [t, s] of corners) {
    out.pos.push(...at(t, s, y));
    out.nrm.push(0, 1, 0);
    out.sh.push(t, s);
    out.info.push(glow, seed);
  }
  const p = corners.map(([t, s]) => new THREE.Vector3(...at(t, s, y)));
  const up = new THREE.Vector3().subVectors(p[1], p[0]).cross(new THREE.Vector3().subVectors(p[2], p[0])).y > 0;
  if (up) out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  else out.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
}

// ---- shaders ----------------------------------------------------------------------------------------------------------

const HOLES = /* glsl */ `
uniform vec3 uStreet;
uniform float uTime;
uniform float uClip;
varying vec2 vSh;
varying vec2 vInfo;
varying vec3 vWPos2;
varying float vLocalY;
float shH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float shN(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(shH(i), shH(i + vec2(1, 0)), f.x), mix(shH(i + vec2(0, 1)), shH(i + vec2(1, 1)), f.x), f.y);
}
// The holes: two staggered rows in each slat's face, r 5.5 mm on a 22 mm pitch. 1 in a hole, 0 on steel; where a hole is
// smaller than a pixel, the average (how much of the sheet is open).
// "through": how much of the street a hole shows (each its own: one looks straight at a lamp, the next at the dark), and
// its average where they blur together.
float holeMask(vec2 p, float seed, out float through) {
  float sv = mod(p.y, ${SLAT.toFixed(3)});
  float row = step(0.057, sv);
  float vc = mix(0.040, 0.074, row);
  float pitch = 0.022;
  float cell = p.x / pitch + 0.5 * row;
  float dx = (fract(cell) - 0.5) * pitch;
  float dist = length(vec2(dx, sv - vc));
  float r = 0.0055;
  float w = max(max(fwidth(p.x), fwidth(p.y)), 1e-5);
  float sharp = 1.0 - smoothstep(r - w * 0.7, r + w * 0.7, dist);
  float avg = 2.0 * 3.14159 * r * r / (pitch * ${SLAT.toFixed(3)});
  float lod = smoothstep(0.35 * r, 1.3 * r, w);
  float id = shH(vec2(floor(cell), floor(p.y / ${SLAT.toFixed(3)}) * 2.0 + row) + seed * 7.0);
  through = mix(0.25 + 1.5 * id * id * id, 0.62, lod);
  return mix(sharp, avg, lod);
}
// The street's light: sodium pools from the lamps along it, brighter low, and now and then a car's lights sweeping by.
vec3 streetLight(vec3 wp, float glow, float seed) {
  float pools = 0.5 + 0.35 * sin(wp.x * 0.41 - wp.z * 0.27 + seed) + 0.15 * sin(wp.x * 1.3 + wp.z * 0.9);
  pools = pools * pools * 1.6; // the lamps' pools, and the dark between them
  float along = wp.x * 0.77 - wp.z * 0.64;
  float car = exp(-pow((along - (mod(uTime * 9.0, 160.0) - 40.0)) / 2.5, 2.0));
  // (the main doors, glow over 1.5, always have a lamp outside: the entrance's)
  return uStreet * glow * max(pools, glow > 1.5 ? 0.7 : 0.15) + vec3(0.9, 0.92, 1.0) * car * 0.35 * glow * glow;
}
`;

function curtainMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.25, transparent: true, depthWrite: true });
  m.name = "shutter_curtain";
  m.blending = THREE.CustomBlending; // the curtain's light plus what is behind it through the holes (see the opaque step)
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.userData.uniforms = { uStreet: { value: new THREE.Color(STREET[0], STREET[1], STREET[2]) }, uTime: { value: 0 }, uClip: { value: 1e4 } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, m.userData.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec2 aSh;\nattribute vec2 aInfo;\nvarying vec2 vSh;\nvarying vec2 vInfo;\nvarying vec3 vWPos2;\nvarying float vLocalY;`)
      .replace("#include <project_vertex>", `#include <project_vertex>\nvSh = aSh;\nvInfo = aInfo;\nvLocalY = transformed.y;\nvWPos2 = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${HOLES}`)
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        if (vLocalY > uClip) discard; // a rolling bay: what has gone up into the bulkhead
        float seed = vInfo.y;
        float slatId = floor(vSh.y / ${SLAT.toFixed(3)});
        float sv = mod(vSh.y, ${SLAT.toFixed(3)});
        // galvanised steel, each slat its own tone; grime in the recesses; dirt and rust low down; streaks
        vec3 steel = vec3(0.42, 0.43, 0.44) * (0.9 + 0.16 * shH(vec2(slatId, seed * 17.0)));
        float recess = 1.0 - 0.45 * (smoothstep(0.013, 0.017, sv) * (1.0 - smoothstep(0.024, 0.03, sv)) + smoothstep(0.088, 0.096, sv));
        float dirt = (1.0 - smoothstep(0.0, 0.6, vSh.y)) * (0.55 + 0.45 * shN(vec2(vSh.x * 3.0, vSh.y * 6.0) + seed));
        float streak = 0.82 + 0.18 * shN(vec2(vSh.x * 38.0 + seed * 5.0, vSh.y * 1.3));
        // rust: small spots, mostly low down and along the recesses where water sits, and a little bloom round some holes
        float low = 1.0 - smoothstep(0.0, 1.1, vSh.y);
        float rustN = shN(vec2(vSh.x * 26.0, vSh.y * 34.0) + seed * 3.1) * 0.7 + shN(vec2(vSh.x * 5.0, vSh.y * 4.0) - seed) * 0.3;
        float rust = smoothstep(0.8, 0.9, rustN + low * 0.12 + (1.0 - recess) * 0.25) * (0.3 + 0.7 * low);
        vec3 col = steel * recess * streak;
        col = mix(col, vec3(0.12, 0.105, 0.09), dirt * 0.65);
        col = mix(col, vec3(0.2, 0.1, 0.045), rust * 0.8);
        diffuseColor.rgb = col;
        float shThrough;
        float shHole = holeMask(vSh, seed, shThrough) * step(0.09, vSh.y); // none in the bottom bar's band
        float shGrime = max(dirt, rust);`,
      )
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor = clamp(0.45 + 0.35 * shGrime, 0.0, 1.0);`)
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `// in a hole: the street's light, and 90% of what lies behind (blending: ONE, ONE_MINUS_SRC_ALPHA)
        outgoingLight = mix(outgoingLight, streetLight(vWPos2, vInfo.x, vInfo.y) * shThrough, shHole);
        diffuseColor.a = 1.0 - shHole * 0.9;
        #include <opaque_fragment>`,
      )
      // from past the fog the curtain is the fog's colour like the walls round it, not a window onto the sky
      .replace("#include <fog_fragment>", "#include <fog_fragment>\n#ifdef USE_FOG\ngl_FragColor.a = mix(gl_FragColor.a, 1.0, fogFactor);\n#endif");
  };
  m.customProgramCacheKey = () => "shutter_curtain";
  return m;
}

function spillMaterial(fog: THREE.Fog | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uStreet: { value: new THREE.Color(STREET[0], STREET[1], STREET[2]) },
      uTime: { value: 0 },
      uClip: { value: 1e4 },
      uBoost: { value: 0 },
      uFog: { value: new THREE.Vector2(fog?.near ?? 6, fog?.far ?? 70) },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aSh;
      attribute vec2 aInfo;
      varying vec2 vSh;
      varying vec2 vInfo;
      varying vec3 vWPos2;
      varying float vLocalY;
      varying float vDist;
      void main() {
        vSh = aSh; vInfo = aInfo; vLocalY = position.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos2 = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${HOLES}
      uniform float uBoost;
      uniform vec2 uFog;
      varying float vDist;
      void main() {
        // a hole at height h lands h * 0.62 back from the curtain (the lamps are high): the same pattern, squashed
        float w = vSh.y;
        float h = w / 0.62;
        float through;
        float dots = holeMask(vec2(vSh.x, h), vInfo.y, through) * through * step(0.09, h) * (1.0 - smoothstep(1.2, 1.8, w));
        float wash = exp(-w * 2.2) * 0.05;
        // a door rolling up: the light floods in under it
        float flood = uBoost * exp(-w * 0.9);
        vec3 light = streetLight(vWPos2, vInfo.x, vInfo.y) * (dots * 0.55 + wash) + vec3(1.0, 0.58, 0.24) * flood;
        light *= 1.0 - smoothstep(uFog.x, uFog.y, vDist);
        gl_FragColor = vec4(light * 0.5, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    fog: false,
  });
}

export interface ShuttersView {
  object: THREE.Group;
  /** `held`: the main doors are held in sight (they roll up); `level` (0 to 1) how bright the street's light is at them
   *  (exits.ts, `MainDoorsWatch.glow`), `strength` (0 to 1) how much of it the player can still make out. */
  update(dt: number, seconds: number, o: { held: boolean; level: number; strength: number; instant?: boolean }): void;
  dispose(): void;
}

export function createShuttersView(fog: THREE.Fog | null): ShuttersView {
  const root = new THREE.Group();
  root.name = "shutters";
  const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  const steelMat = own(new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.5 }));
  steelMat.name = "steel"; // the blockout's styling gives it its painted wear (materials.ts)
  const curtainMat = own(curtainMaterial());
  const spillMat = own(spillMaterial(fog));
  const spillMats = [spillMat];
  const timed: { uniforms: Record<string, THREE.IUniform> }[] = [curtainMat.userData as { uniforms: Record<string, THREE.IUniform> }, spillMat];

  const still = fresh();
  const stillSpill = fresh();
  const stillHardware: THREE.BufferGeometry[] = [];
  const doors: { bay: ShutterBay; y0: number; group: THREE.Group; curtain: THREE.MeshStandardMaterial; spill: THREE.ShaderMaterial; lift: number; speed: number; glow: THREE.Mesh; glowMat: THREE.MeshBasicMaterial }[] = [];

  shutterBays().forEach((bay, k) => {
    const y0 = bay.fi * FLOOR_HEIGHT;
    const h = bay.head + SHUTTER.over;
    const glow = FLOOR_GLOW[bay.fi] ?? 0.5;
    const seed = (k * 7.31) % 13;
    if (bay.door === undefined) {
      curtain(still, bay, y0 + 0.006, h - 0.006, glow, seed);
      hardware(stillHardware, bay, y0 + 0.006);
      spill(stillSpill, bay, y0 + 0.004, glow, seed);
      return;
    }
    // a main door's bay: its curtain and hardware in a group that rises; its own materials (the clip, the flood)
    // (brighter, and not fogged: from the far end of the floor 1 east hall they are the faint strip of street light that
    // starts the rule, exits.ts)
    const c = fresh();
    curtain(c, bay, 0.006, h - 0.006, DOOR_GLOW, seed);
    const parts: THREE.BufferGeometry[] = [];
    hardware(parts, bay, 0.006);
    const group = new THREE.Group();
    group.position.y = y0;
    const mat = own(curtainMaterial());
    mat.fog = false;
    mat.userData.uniforms.uClip.value = h;
    const cm = new THREE.Mesh(own(toGeometry(c)), mat);
    cm.renderOrder = 1;
    group.add(cm);
    const hw = new THREE.Mesh(own(mergeBoxes(parts)), steelMat);
    group.add(hw);
    root.add(group);
    const s = fresh();
    spill(s, bay, y0 + 0.004, glow, seed);
    const smat = own(spillMaterial(fog));
    spillMats.push(smat);
    const sm = new THREE.Mesh(own(toGeometry(s)), smat);
    sm.renderOrder = 2;
    root.add(sm);
    // the street beyond: a wash of sodium light behind the opening, seen as the curtain rises (and faintly through it)
    const { L, at, inward } = frame(bay);
    const glowMat = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.5, 0.55), fog: false, transparent: true, opacity: 0, depthWrite: false }));
    const plane = new THREE.Mesh(own(new THREE.PlaneGeometry(L, bay.head)), glowMat);
    const p = at(L / 2, -0.35, y0 + bay.head / 2);
    plane.position.set(p[0], p[1], p[2]);
    plane.rotation.y = Math.atan2(inward.x, inward.z);
    plane.renderOrder = 0;
    root.add(plane);
    doors.push({ bay, y0, group, curtain: mat, spill: smat, lift: 0, speed: 0, glow: plane, glowMat });
    timed.push(mat.userData as { uniforms: Record<string, THREE.IUniform> }, smat);
  });

  const curtains = new THREE.Mesh(own(toGeometry(still)), curtainMat);
  curtains.renderOrder = 1; // with the outside glass: after the opaque mall, so the night shows through the holes
  root.add(curtains);
  const hardwareMesh = new THREE.Mesh(own(mergeBoxes(stillHardware)), steelMat);
  root.add(hardwareMesh);
  const spills = new THREE.Mesh(own(toGeometry(stillSpill)), spillMat);
  spills.renderOrder = 2;
  root.add(spills);

  return {
    object: root,
    update(dt, seconds, { held, level, strength, instant }) {
      for (const t of timed) t.uniforms.uTime.value = seconds;
      if (fog) for (const m of spillMats) m.uniforms.uFog.value.set(fog.near, fog.far); // (the quality presets move the fog)
      for (const d of doors) {
        const top = d.bay.head - 0.03; // fully up: the bottom bar just under the head
        if (held && instant) d.lift = top; // (debug: ?shutters=open)
        else if (held) {
          // a motor winding it up, slow at first
          d.speed = 0;
          d.lift = Math.min(top, d.lift + dt * (0.25 + 0.5 * Math.min(1, d.lift / top)));
        } else if (d.lift > 0) {
          // shut: it drops under its own weight
          d.speed += dt * 14;
          d.lift = Math.max(0, d.lift - d.speed * dt);
          if (d.lift === 0) d.speed = 0;
        }
        d.group.position.y = d.y0 + d.lift;
        (d.curtain.userData.uniforms.uClip as THREE.IUniform).value = d.bay.head + SHUTTER.over - d.lift;
        const open = d.lift / top;
        const k = level * strength;
        d.spill.uniforms.uBoost.value = open * k * 0.35;
        // a haze of sodium light in the opening: the street shows through it (the sky, the canopy, the pavement)
        d.glowMat.opacity = Math.min(1, open * 3) * (0.15 + 0.3 * Math.min(1, level * 1.5)) * strength;
        d.glowMat.color.setRGB(1.5 * k, 0.8 * k, 0.28 * k);
        d.glow.visible = d.glowMat.opacity > 0.01;
      }
    },
    dispose() {
      for (const x of disposables) x.dispose();
      root.removeFromParent();
    },
  };
}

function mergeBoxes(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (const g of list) {
    const base = pos.length / 3;
    pos.push(...(g.getAttribute("position").array as Float32Array));
    nrm.push(...(g.getAttribute("normal").array as Float32Array));
    for (const i of g.getIndex()!.array) idx.push(base + i);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}
