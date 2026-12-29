import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CAR_PAINT, VAN_PAINT } from "./garage-cars";
import { createCarsView, type CarsView } from "./garage-cars-view";
import { DOCK_HOLE } from "./elevators-geom";
import { GARAGE_AO, GARAGE_LIGHT, bakeGarageAO, tubeGroup } from "./garage-ao";
import { GARAGE, ceilingAt, garageKeySpot, rampHole, type Box, type GarageLayout, type Mark, type Sign } from "./garage-gen";

// Draws a garage layout (garage-gen.ts), after the real garage (reference/photos/garage_*.jpg): a dark concrete
// slab with a joist every metre and deep beams on the grid lines, walls painted white above a grey dado, chamfered
// columns orange to shoulder height and white above (some with a band of blue tape), round windows in the outer
// walls (the strip's far wall has them louvred), a patched and oil-stained floor with yellow stall lines, painted
// numbers and arrows, red sprinkler mains, black drain pipes and conduit under the slab, fluorescent fixtures (some
// flickering, some dead), yellow "Salida" and orange level signs, the parked cars (garage-cars-view.ts), the booth and
// the hook beside its window where the security office's key hangs.
//
// Everything static is merged by material (a dozen draw calls); the surfaces are drawn by small shaders in the
// layout's own frame, so the strip's dressing (column 0 of the same layout, turned and moved into the mall) and the
// garage look the same to the millimetre: nothing here may depend on the order things are listed in, only on where they
// are. Plan (x, y) becomes three.js (x, -y) with y up.

const NOISE = /* glsl */ `
varying vec3 vLP;
float gR = 0.85;
float gh(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float gn(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float gf(vec3 p) { return 0.55 * gn(p) + 0.3 * gn(p * 2.1) + 0.15 * gn(p * 4.3); }
`;

/** A standard material whose colour (and roughness, through gR) is drawn by `color`, in the layout's frame (vLP). */
function shaded(params: THREE.MeshStandardMaterialParameters, key: string, color: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLP = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${color}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = gR;");
  };
  m.customProgramCacheKey = () => `garage-${key}`;
  return m;
}

// The floor: troweled concrete with control joints every 6 m, squares dug up and refilled (dark asphalt or pale new
// concrete, ragged edges), oil drips and hairline cracks. Glossy where the oil is.
const FLOOR = /* glsl */ `
{
  vec2 p = vec2(vLP.x, -vLP.z);
  float n = gf(vec3(p * 1.3, 0.0));
  vec3 c = vec3(0.15, 0.15, 0.145) * (0.8 + 0.4 * n) * (0.93 + 0.14 * gn(vec3(p * 9.0, 2.0)));
  vec2 jt = abs(fract(p / 6.0 + 0.5) - 0.5) * 6.0;
  float joint = 1.0 - smoothstep(0.0, 0.012, min(jt.x, jt.y));
  vec2 cell = floor(p / 3.0);
  float r = gh(vec3(cell, 4.0));
  vec2 f = fract(p / 3.0) - 0.5;
  vec2 size = 0.16 + 0.26 * vec2(gh(vec3(cell, 5.0)), gh(vec3(cell, 6.0)));
  vec2 off = (vec2(gh(vec3(cell, 7.0)), gh(vec3(cell, 8.0))) - 0.5) * 0.3;
  vec2 q = abs(f - off) - size;
  float edge = max(q.x, q.y) + (gn(vec3(p * 6.0, 9.0)) - 0.5) * 0.05;
  float patchIn = (1.0 - smoothstep(-0.004, 0.004, edge)) * step(r, 0.2);
  vec3 patchC = r < 0.11 ? vec3(0.06, 0.06, 0.065) * (0.8 + 0.4 * gn(vec3(p * 20.0, 1.0))) : vec3(0.19, 0.185, 0.175) * (0.85 + 0.3 * n);
  c = mix(c, patchC, patchIn);
  vec2 oc = floor(p / 1.7);
  vec2 of = fract(p / 1.7) - 0.5 - (vec2(gh(vec3(oc, 11.0)), gh(vec3(oc, 12.0))) - 0.5) * 0.5;
  float oil = (1.0 - smoothstep(0.04, 0.26 + 0.12 * gn(vec3(p * 3.0, 4.0)), length(of * vec2(1.0, 1.6)))) * step(gh(vec3(oc, 13.0)), 0.22);
  c *= 1.0 - 0.6 * oil;
  vec2 wp = p * 0.7 + 0.1 * vec2(gn(vec3(p * 7.0, 1.0)), gn(vec3(p * 7.0, 2.0)));
  float crack = (1.0 - smoothstep(0.0, 0.007, abs(gn(vec3(wp, 3.0)) - 0.5))) * smoothstep(0.55, 0.75, gn(vec3(p * 0.3, 8.0)));
  c *= 1.0 - 0.55 * max(joint, crack);
  diffuseColor.rgb = c;
  gR = mix(mix(0.82, 0.93, patchIn), 0.28, oil);
}`;

// The walls: white paint above a grey dado (1.05 m) with a dark line at its top, streaks run down from the slab, damp
// blooms, a band of dirt along the floor.
const WALL = /* glsl */ `
{
  float h = vLP.y;
  float along = vLP.x - vLP.z;
  vec3 c = h < 1.05 ? vec3(0.17, 0.175, 0.18) : vec3(0.52, 0.52, 0.5);
  c *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.012, abs(h - 1.05)));
  float streak = smoothstep(0.55, 0.92, gn(vec3(along * 3.5, h * 0.3, 1.0))) * smoothstep(0.8, 2.6, h);
  float damp = smoothstep(0.58, 0.8, gf(vec3(along * 0.5, h * 0.9, 3.0)));
  float base = 1.0 - smoothstep(0.0, 0.3, h);
  c *= (1.0 - 0.3 * streak) * (1.0 - 0.35 * damp) * (1.0 - 0.5 * base) * (0.92 + 0.16 * gn(vLP * 7.0));
  diffuseColor.rgb = c;
  gR = mix(0.88, 0.7, step(h, 1.05));
}`;

// The slab, joists and beams: dark board-marked concrete, stained by damp.
const SLAB = /* glsl */ `
{
  vec3 c = vec3(0.15, 0.15, 0.145) * (0.72 + 0.56 * gf(vLP * 1.2));
  c *= 1.0 - 0.45 * smoothstep(0.6, 0.85, gf(vLP * 0.35 + 5.0));
  c *= 1.0 - 0.15 * smoothstep(0.44, 0.5, abs(fract(vLP.z / 0.3) - 0.5)) * step(2.69, vLP.y);
  diffuseColor.rgb = c;
  gR = 0.95;
}`;

// The columns: orange up to 1.15 m, white above, some with a band of blue tape; the base dirty, the corners scuffed by
// bumpers. Which columns have tape is hashed from where they stand.
const COLUMN = /* glsl */ `
{
  float h = vLP.y;
  vec2 id = floor(vec2(vLP.x, -vLP.z) / 12.0 + 0.5);
  float r = gh(vec3(id, 1.0));
  vec3 c = h < 1.15 ? vec3(0.62, 0.17, 0.025) : vec3(0.55, 0.55, 0.53);
  c *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.01, abs(h - 1.15)));
  if (r < 0.4 && h > 1.32 && h < 1.42) c = vec3(0.02, 0.06, 0.32);
  float scuff = smoothstep(0.72, 0.9, gn(vLP * vec3(14.0, 3.0, 14.0))) * (1.0 - smoothstep(0.35, 0.95, h));
  c = mix(c, vec3(0.2, 0.2, 0.2), scuff * 0.7);
  c *= (1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.22, h))) * (0.9 + 0.2 * gn(vLP * 9.0));
  c *= 1.0 - 0.25 * smoothstep(0.6, 0.9, gn(vec3(vLP.x * 6.0, h * 0.4, vLP.z * 6.0))) * step(1.15, h);
  diffuseColor.rgb = c;
  gR = 0.8;
}`;

// Ambient occlusion and the tubes' light (garage-ao.ts). The occlusion map darkens the light that is not the
// flashlight (the hemisphere's): on the floor at its spot; on walls, columns and the metalwork a little out from their
// face, toward the floor and under the slab; on the slab over its spot, and more deeply between the joists and beams
// (`JOIST`). All of it at the garage's ambient level (`GARAGE_AO.AMBIENT`), the painted walls and columns lower still
// (`GARAGE_AO.WALL`). "metal": the metalwork, booth and door, shaded like a wall but not painted (no `WALL`).
// The light maps add the working tubes' light, read at the same spots (the floor's own map, shaded by the cars; the
// walls' (`WALL_LIT`) and the slab's (`SLAB_LIT`) from the one that is not), the
// flickering groups scaled by their level each frame (`uGFlick`), in the tubes' colour (`TUBE`).
type AOKind = "floor" | "wall" | "metal" | "slab";
type AOUniforms = {
  uGAO: { value: THREE.Texture };
  uGLit: { value: THREE.Texture };
  uGLitW: { value: THREE.Texture };
  uGAOBox: { value: THREE.Vector4 };
  uGCeil: { value: THREE.Vector3 };
  uGFlick: { value: THREE.Vector3 };
  uGAOOn: { value: number };
};
/** The tubes' light on a surface: their colour times this (linear), times the baked E. */
const TUBE = new THREE.Color(0.87, 0.92, 1.0).multiplyScalar(0.55);
/** Walls and columns get this much of the light the floor in front of them gets (it comes at them more slantwise). */
const WALL_LIT = 0.5;
/** The slab and the joists get this much of the tubes' light that reaches the floor under them (what bounces back up). */
const SLAB_LIT = 0.12;
const AO_HEAD = /* glsl */ `
uniform sampler2D uGAO;
uniform sampler2D uGLit;
uniform sampler2D uGLitW;
uniform vec4 uGAOBox;
uniform vec3 uGCeil;
uniform vec3 uGFlick;
uniform float uGAOOn;
varying vec3 vAOP;
varying vec3 vAON;
vec2 gaoUV(vec2 p) { return (p - uGAOBox.xy) / uGAOBox.zw; }
float gaoTop(float x) { return x < uGCeil.x ? uGCeil.y : uGCeil.z; }
`;
/** The slab's face between the joists gets this much of the ambient light. */
const JOIST = 0.35;
const AO_WALL = /* glsl */ `
    vec2 gP = vec2(vAOP.x, -vAOP.z) + vec2(vAON.x, -vAON.z) * 0.3;
    vec2 ga = texture2D(uGAO, gaoUV(gP)).rg;
    float gTop = gaoTop(vAOP.x);
    float gLitK = ${WALL_LIT.toFixed(3)};
    vec4 gl = texture2D(uGLitW, gaoUV(gP));
    float gAO = mix(ga.r, 1.0, smoothstep(0.0, 2.4, vAOP.y)) * mix(1.0, ga.g, smoothstep(gTop - 2.4, gTop, vAOP.y));`;
const AO_BODY: Record<AOKind, string> = {
  floor: /* glsl */ `
    vec2 gP = vec2(vAOP.x, -vAOP.z);
    float gLitK = 1.0;
    vec4 gl = texture2D(uGLit, gaoUV(gP));
    float gAO = texture2D(uGAO, gaoUV(gP)).r;`,
  wall: `${AO_WALL}\n    gAO *= ${GARAGE_AO.WALL.toFixed(3)};`,
  metal: AO_WALL,
  slab: /* glsl */ `
    vec2 gP = vec2(vAOP.x, -vAOP.z) + vec2(vAON.x, -vAON.z) * 0.3;
    float gTop = gaoTop(vAOP.x);
    float gLitK = ${SLAB_LIT.toFixed(3)};
    vec4 gl = texture2D(uGLitW, gaoUV(gP));
    float gAO = texture2D(uGAO, gaoUV(gP)).g * mix(1.0, ${JOIST.toFixed(2)}, smoothstep(gTop - 0.45, gTop, vAOP.y));`,
};

/** Adds the garage's ambient occlusion and tubes' light to a standard material (after whatever it already does to its shader). */
function withAO<M extends THREE.Material>(m: M, kind: AOKind, u: AOUniforms): M {
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    before(sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAOP;\nvarying vec3 vAON;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAOP = position;\nvAON = objectNormal;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${AO_HEAD}`).replace(
      "#include <aomap_fragment>",
      `#include <aomap_fragment>
{
${AO_BODY[kind]}
  gAO = mix(1.0, gAO * ${GARAGE_AO.AMBIENT.toFixed(3)}, uGAOOn);
  reflectedLight.indirectDiffuse *= gAO;
  reflectedLight.indirectSpecular *= gAO;
  float gE = (gl.r + dot(gl.gba, uGFlick)) * ${GARAGE_LIGHT.SCALE.toFixed(1)} * gLitK;
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(${TUBE.r.toFixed(3)}, ${TUBE.g.toFixed(3)}, ${TUBE.b.toFixed(3)}) * gE;
}`,
    );
  };
  m.customProgramCacheKey = () => `${key()}-ao-${kind}`;
  return m;
}

// Paint on the floor (lines, numbers, arrows): worn through where the tyres run.
const PAINT = /* glsl */ `
{
  diffuseColor.a *= step(0.36, gf(vec3(vLP.x * 5.0, 0.0, vLP.z * 5.0)) + 0.18 * gn(vLP * 40.0));
  diffuseColor.rgb *= 0.8 + 0.2 * gn(vLP * 11.0);
  gR = 0.7;
}`;

/** The glyphs painted on the floor: a solid patch (for the lines), digits, an arrow, "ALTO". u ranges in a 1024 x 128 canvas. */
const GLYPH = { solid: [0, 32], digit: (d: number): [number, number] => [32 + d * 56, 32 + (d + 1) * 56], arrow: [592, 720], alto: [720, 976] } as const;
let glyphTexture: THREE.CanvasTexture | null = null;
function glyphs(): THREE.CanvasTexture {
  if (glyphTexture) return glyphTexture;
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(2, 2, 28, 124);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "bold 118px sans-serif";
  for (let d = 0; d < 10; d++) g.fillText(String(d), 32 + d * 56 + 28, 68, 52);
  // the arrow points up the canvas (the quad's heading); drawn squat, the quad stretches it twice as long
  g.beginPath();
  g.moveTo(656, 6);
  g.lineTo(712, 58);
  g.lineTo(674, 58);
  g.lineTo(674, 122);
  g.lineTo(638, 122);
  g.lineTo(638, 58);
  g.lineTo(600, 58);
  g.closePath();
  g.fill();
  g.font = "bold 104px sans-serif";
  g.fillText("ALTO", 848, 70, 248);
  glyphTexture = new THREE.CanvasTexture(c);
  glyphTexture.anisotropy = 4;
  return glyphTexture;
}

/** What the round windows in the outer walls look out on: the night city, its glow low down, lit windows far off. */
let skyTexture: THREE.CanvasTexture | null = null;
function sky(): THREE.CanvasTexture {
  if (skyTexture) return skyTexture;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#0b1222");
  grad.addColorStop(0.55, "#1c2233");
  grad.addColorStop(0.8, "#4a3826");
  grad.addColorStop(1, "#5e4426");
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  // a skyline of dark blocks with lit windows
  for (let x = 0; x < 512; ) {
    const w = 20 + r() * 50;
    const top = 120 + r() * 90;
    g.fillStyle = "#07090e";
    g.fillRect(x, top, w, 256 - top);
    for (let k = 0; k < w * (256 - top) * 0.004; k++) {
      g.fillStyle = r() < 0.7 ? "rgba(255,196,120,0.8)" : "rgba(190,215,255,0.7)";
      g.fillRect(x + 2 + r() * (w - 5), top + 4 + r() * (250 - top), 2, 3);
    }
    x += w + r() * 6;
  }
  // a street lamp's glow
  for (const lx of [90, 330]) {
    const lg = g.createRadialGradient(lx, 200, 0, lx, 200, 60);
    lg.addColorStop(0, "rgba(255,170,80,0.55)");
    lg.addColorStop(1, "rgba(255,170,80,0)");
    g.fillStyle = lg;
    g.fillRect(lx - 60, 140, 120, 116);
  }
  skyTexture = new THREE.CanvasTexture(c);
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  skyTexture.wrapS = THREE.RepeatWrapping;
  return skyTexture;
}

/** One sign's face, drawn into a cell of the view's sign sheet. */
function drawSign(g: CanvasRenderingContext2D, sign: Sign, x: number, y: number, w: number, h: number) {
  const level = sign.kind === "level";
  const exit = sign.kind === "exit";
  g.save();
  g.translate(x, y);
  g.scale(w / 512, h / 208);
  g.fillStyle = level ? "#d9661a" : exit ? "#e8c21c" : "#1d6b3a";
  g.fillRect(0, 0, 512, 208);
  const ink = exit ? "#151515" : "#f3f1e8";
  g.strokeStyle = ink;
  g.lineWidth = 7;
  g.strokeRect(10, 10, 492, 188);
  g.fillStyle = ink;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (level) {
    g.font = "bold 150px sans-serif";
    g.fillText(sign.text, 256, 112);
  } else {
    g.font = "bold 80px sans-serif";
    g.fillText(exit ? "SALIDA" : sign.text.toUpperCase(), exit ? 196 : 256, 108, exit ? 330 : 470);
    if (exit && sign.arrow !== undefined) {
      // the arrow: its angle on the sign is its plan heading relative to the viewer's right (viewer looks along heading facing + PI)
      const rel = sign.arrow - (sign.facing + Math.PI / 2);
      g.translate(428, 104);
      g.rotate(-rel); // canvas y points down
      g.beginPath();
      g.moveTo(-52, -15);
      g.lineTo(8, -15);
      g.lineTo(8, -42);
      g.lineTo(58, 0);
      g.lineTo(8, 42);
      g.lineTo(8, 15);
      g.lineTo(-52, 15);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
  // dust and fly specks
  g.fillStyle = "rgba(40,30,20,0.18)";
  for (let k = 0; k < 40; k++) g.fillRect(x + ((k * 97) % w), y + ((k * 53) % h), 2, 2);
}

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) => {
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
};

const boxGeo = (b: Box) => {
  const g = new THREE.BoxGeometry(b.x1 - b.x0, b.top, b.y1 - b.y0);
  return at(g, (b.x0 + b.x1) / 2, b.top / 2, -(b.y0 + b.y1) / 2);
};
/** A box from plan extents and a height range. */
const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => at(new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0), (x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);

/** A horizontal pipe between two plan points at height h. */
function pipe(x0: number, y0: number, x1: number, y1: number, h: number, r: number, sides = 6) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const g = new THREE.CylinderGeometry(r, r, len, sides, 1, true);
  g.rotateZ(Math.PI / 2);
  g.rotateY(Math.atan2(y1 - y0, x1 - x0));
  g.translate((x0 + x1) / 2, h, -(y0 + y1) / 2);
  return g;
}

/** Gives every vertex of `g` one colour (linear), for the vertex-coloured metalwork. */
function tint(g: THREE.BufferGeometry, rgb: [number, number, number]) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(rgb, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}

/** Merges geometries with only the attributes in `keep` (all indexed or, if any is not, none). */
function merge(geos: THREE.BufferGeometry[], keep: string[]): THREE.BufferGeometry | null {
  if (!geos.length) return null;
  const flat = geos.some((g) => !g.index);
  const list = geos.map((g) => {
    for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
    if (flat && g.index) {
      const n = g.toNonIndexed();
      g.dispose();
      return n;
    }
    return g;
  });
  const merged = mergeGeometries(list, false);
  list.forEach((g) => g.dispose());
  return merged;
}

/** A triangular prism that rises from the floor at one end of the box to the ceiling at the other. `rise` is the plan heading it climbs toward. */
function wedge(b: Box, rise: number): THREE.BufferGeometry {
  const w = Math.abs(Math.cos(rise)) > 0.5 ? b.x1 - b.x0 : b.y1 - b.y0; // length along the rise
  const d = Math.abs(Math.cos(rise)) > 0.5 ? b.y1 - b.y0 : b.x1 - b.x0; // width across
  const h = b.top;
  const pos = [
    // along local +x from 0 (low) to w (high), centred in z
    0, 0, -d / 2, w, 0, -d / 2, w, h, -d / 2, // side z-
    0, 0, d / 2, w, h, d / 2, w, 0, d / 2, // side z+
    0, 0, -d / 2, w, h, -d / 2, w, h, d / 2, 0, 0, -d / 2, w, h, d / 2, 0, 0, d / 2, // the slope
    w, 0, -d / 2, w, 0, d / 2, w, h, d / 2, w, 0, -d / 2, w, h, d / 2, w, h, -d / 2, // the high end
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // rise heading to scene rotation: local +x goes to (cos, 0, -sin)
  g.translate(-w / 2, 0, 0);
  g.rotateY(rise);
  g.translate((b.x0 + b.x1) / 2, 0, -(b.y0 + b.y1) / 2);
  return g;
}

/** The old box car: drawn only if the car pieces could not be loaded. [body, glass, tires], built with the nose along +x. */
function carParts(van: boolean, w: number, l: number, color: number, heading: number, x: number, y: number) {
  const body: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const tires: THREE.BufferGeometry[] = [];
  const paint = new THREE.Color(color);
  const lowY = van ? 0.28 : 0.24;
  const bodyH = van ? 1.25 : 0.62;
  const lower = new THREE.BoxGeometry(l, bodyH, w);
  lower.translate(0, lowY + bodyH / 2, 0);
  body.push(tint(lower, [paint.r, paint.g, paint.b]));
  const cabH = van ? 0.5 : 0.5;
  const cabLen = van ? l * 0.86 : l * 0.52;
  const cabin = new THREE.CylinderGeometry(0.7071 * 0.8, 0.7071, cabH, 4, 1);
  cabin.rotateY(Math.PI / 4);
  cabin.scale(cabLen, 1, w * 0.9);
  cabin.translate(-l * 0.05, lowY + bodyH + cabH / 2, 0);
  glass.push(cabin);
  for (const wx of [-l * 0.31, l * 0.31])
    for (const wz of [-w / 2 + 0.02, w / 2 - 0.02]) {
      const t = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 12);
      t.rotateX(Math.PI / 2);
      t.translate(wx, 0.33, wz);
      tires.push(t);
    }
  const place = (g: THREE.BufferGeometry) => at(g, x, 0, -y, heading);
  return { body: body.map(place), glass: glass.map(place), tires: tires.map(place) };
}

export interface GarageView {
  group: THREE.Group;
  /** Where the security office's key hangs, on a hook beside the booth's lit window (empty in a garage with no booth):
   *  the runtime puts the key's model in it and hides it once taken. */
  keyHolder: THREE.Group;
  /** Flicker of the tubes; `seconds` is any steadily increasing clock. */
  update(seconds: number): void;
  /** Picks near, far or not drawn for each parked car, as seen by `camera` (its matrices up to date). */
  lod(camera: THREE.Camera): void;
  /** Walls up (or opens) the k-th of `opts.gapWalls`: the doorways the mall closes and opens while nobody looks. */
  setGapWall(k: number, closed: boolean): void;
  /** Shows (or hides) the pit of an arrival garage's landing: the ramp from below and its shaft. Hidden while the ramp it continues is on screen. */
  setPit(visible: boolean): void;
  dispose(): void;
}

// Linear colours of the vertex-coloured metalwork.
const RED: [number, number, number] = [0.42, 0.02, 0.015];
const BLACK: [number, number, number] = [0.018, 0.018, 0.02];
const ZINC: [number, number, number] = [0.3, 0.31, 0.32];
const ENAMEL: [number, number, number] = [0.5, 0.5, 0.47];
const DARK: [number, number, number] = [0.035, 0.035, 0.04];
const LOUVRE: [number, number, number] = [0.1, 0.1, 0.1];

const WIN = { r: 0.45, y: 1.85 /* the strip's louvred ones; the rest are half way up their wall */, offsets: [-4, 0, 4], ring: 0.07 };
const RIB = { w: 0.14, bottom: 2.42 };
const BEAM = { w: 0.4, bottom: 2.25 };

/**
 * `partial`: a piece of the garage dressed into the mall (the strip): no booth, no phone. `gapWalls`: walls that fill
 * doorways, each shown or hidden on its own (`setGapWall`); hidden at first. `aoFrom`: the layout the ambient occlusion
 * is baked from: a strip's view passes the whole garage it was cut from, so both bake column 0 alike (garage-ao.ts).
 * `ao: false` leaves the occlusion and the garage's ambient level out (debug, to compare; the tubes still light).
 */
export function createGarageView(layout: GarageLayout, opts: { partial?: boolean; gapWalls?: Box[]; aoFrom?: GarageLayout; ao?: boolean } = {}): GarageView {
  const group = new THREE.Group();
  group.name = "garage";
  const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const addMerged = (geos: THREE.BufferGeometry[], material: THREE.Material, keep = ["position", "normal"]) => {
    const merged = merge(geos, keep);
    if (!merged) return null;
    const mesh = new THREE.Mesh(own(merged), own(material));
    group.add(mesh);
    return mesh;
  };
  const C = layout.cell;
  const H = layout.height;
  const LOW = layout.lowHeight;
  /** The ceiling the things under the slab were drawn for (m): they hang the same depth under any other. */
  const BASE = 2.7;
  /** The ceiling over plan x: column 0 low (it is the strip), the rest tall. Whatever hangs from the slab follows it. */
  const hAt = (x: number) => ceilingAt(layout, x);
  const inView = (i: number) => (i + 1) * C <= layout.width + 0.01; // the strip's dressing is column 0 only
  const cellOf = (x: number, y: number) => `${Math.floor(x / C)},${Math.floor(y / C)}`;
  // the cells a ramp (or an arrival garage's ramp from below) runs through: two each
  const rampCells = new Set<string>();
  for (const b of [...layout.ramps.map((r) => r.box), ...(layout.landing ? [layout.landing.box] : [])])
    for (let i = 0; i < layout.cols; i++) for (let j = 0; j < layout.rows; j++) if ((i + 0.5) * C > b.x0 && (i + 0.5) * C < b.x1 && (j + 0.5) * C > b.y0 && (j + 0.5) * C < b.y1) rampCells.add(`${i},${j}`);
  const holes = layout.ramps.map(rampHole);
  /** Cuts the plan interval [a, b] along one axis around the ramp holes that cover `at` on the other axis. */
  const clip = (a: number, b: number, at: number, alongX: boolean, m = 0.15): [number, number][] => {
    let parts: [number, number][] = [[a, b]];
    for (const h of holes) {
      const [lo, hi, o0, o1] = alongX ? [h.x0, h.x1, h.y0, h.y1] : [h.y0, h.y1, h.x0, h.x1];
      if (at < o0 - m || at > o1 + m) continue;
      parts = parts.flatMap(([p, q]) => (q <= lo - m || p >= hi + m ? [[p, q]] : ([[p, Math.min(q, lo - m)], [Math.max(p, hi + m), q]] as [number, number][]).filter(([u, v]) => v - u > 0.05)));
    }
    return parts;
  };

  // ---- the baked ambient occlusion every surface here samples
  const aoMap = bakeGarageAO(opts.aoFrom ?? layout, { strip: opts.partial });
  const mapTex = (data: Uint8Array) => {
    const t = own(new THREE.DataTexture(data, aoMap.w, aoMap.h, THREE.RGBAFormat));
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  const aoU: AOUniforms = {
    uGAO: { value: mapTex(aoMap.data) },
    uGLit: { value: mapTex(aoMap.light) },
    uGLitW: { value: mapTex(aoMap.wallLight) },
    uGAOBox: { value: new THREE.Vector4(aoMap.x0, aoMap.y0, aoMap.w / GARAGE_AO.RES, aoMap.h / GARAGE_AO.RES) },
    uGCeil: { value: new THREE.Vector3(C, LOW, H) },
    uGFlick: { value: new THREE.Vector3(1, 1, 1) },
    uGAOOn: { value: opts.ao === false ? 0 : 1 },
  };
  const ao = <M extends THREE.Material>(m: M, kind: AOKind) => withAO(m, kind, aoU);

  const floorMat = ao(shaded({ color: 0xffffff }, "floor", FLOOR), "floor");
  const rampMat = own(ao(shaded({ color: 0xffffff, side: THREE.DoubleSide }, "ramp", FLOOR), "floor"));
  const wallMat = own(ao(shaded({ color: 0xffffff }, "wall", WALL), "wall"));
  const slabMat = ao(shaded({ color: 0xffffff }, "slab", SLAB), "slab");
  const metal = own(ao(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }), "metal"));

  // ---- floor (with a hole where an arrival garage's ramp comes up from below) and the ramps' wedges
  {
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(layout.width, 0), new THREE.Vector2(layout.width, layout.depth), new THREE.Vector2(0, layout.depth)]);
    if (layout.landing) {
      const l = layout.landing.box;
      shape.holes.push(new THREE.Path([new THREE.Vector2(l.x0, l.y0), new THREE.Vector2(l.x1, l.y0), new THREE.Vector2(l.x1, l.y1), new THREE.Vector2(l.x0, l.y1)]));
    }
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2); // flat, facing up (plan y becomes -z)
    addMerged([geo], floorMat);
    // the ramps' wedges, open underneath and seen from both sides (the next garage looks down through the hole)
    addMerged(layout.ramps.map((r) => wedge(r.box, r.rise)), rampMat);
  }

  // ---- the slab, a joist every metre (running north-south) and a deep beam on every inner grid line, cut at the ramps'
  // holes. Column 0's slab is low (the strip's), the rest's tall; a header wall on column 0's east line closes the step.
  // Joists and beams hang the same depth under either (`RIB` and `BEAM` are given for the low one).
  {
    const geos: THREE.BufferGeometry[] = [];
    const rect = (x0: number, x1: number) => new THREE.Shape([new THREE.Vector2(x0, 0), new THREE.Vector2(x1, 0), new THREE.Vector2(x1, -layout.depth), new THREE.Vector2(x0, -layout.depth)]);
    const low = new THREE.ShapeGeometry(rect(0, Math.min(C, layout.width)));
    low.rotateX(Math.PI / 2); // flat, facing down
    low.translate(0, LOW, 0);
    geos.push(low);
    if (layout.width > C) {
      const shape = rect(C, layout.width);
      for (const h of holes) shape.holes.push(new THREE.Path([new THREE.Vector2(h.x0, -h.y0), new THREE.Vector2(h.x1, -h.y0), new THREE.Vector2(h.x1, -h.y1), new THREE.Vector2(h.x0, -h.y1)]));
      const tall = new THREE.ShapeGeometry(shape);
      tall.rotateX(Math.PI / 2);
      tall.translate(0, H, 0);
      geos.push(tall);
    }
    for (let i = 0; i < layout.cols; i++) {
      if (!inView(i)) continue;
      const top = i === 0 ? LOW : H;
      const rib = top - (BASE - RIB.bottom);
      const beam = top - (BASE - BEAM.bottom);
      for (let j = 0; j < layout.rows; j++) {
        for (let k = 1; k < 12; k++) {
          const x = i * C + (k * C) / 12;
          for (const [y0, y1] of clip(j * C + BEAM.w / 2, (j + 1) * C - BEAM.w / 2, x, false)) geos.push(slab(x - RIB.w / 2, x + RIB.w / 2, y0, y1, rib, top));
        }
        // the beam along the cell's south edge (inner lines only), and along its west edge
        if (j > 0) for (const [x0, x1] of clip(i * C, (i + 1) * C, j * C, true, 0.3)) geos.push(slab(x0, x1, j * C - BEAM.w / 2, j * C + BEAM.w / 2, beam, top));
        if (i > 1) for (const [y0, y1] of clip(j * C, (j + 1) * C, i * C, false, 0.3)) geos.push(slab(i * C - BEAM.w / 2, i * C + BEAM.w / 2, y0, y1, beam, top));
      }
      // column 0's east line: by column 0, so the strip (column 0 only) has it too
      if (i === 0) for (let j = 0; j < layout.rows; j++) for (const [y0, y1] of clip(j * C, (j + 1) * C, C, false, 0.3)) geos.push(slab(C - BEAM.w / 2, C + BEAM.w / 2, y0, y1, beam, top));
    }
    addMerged(geos, slabMat);
  }

  // ---- round windows: three to a cell edge in the outer walls; louvred in column 0's east wall (in the mall: the
  // strip's far wall, the building's west face), open onto the night elsewhere. A window goes only where a wall piece
  // holds it whole, so doorways, the gate and the elevator's doorway never get one.
  type Win = { at: number; y: number; louvred: boolean; inner: number }; // `inner`: the face the garage is on (+1 the high side, -1 the low, 0 both); `y`: the centre's height
  const windows = new Map<Box, Win[]>();
  const wallBoxes = [...layout.boxes.filter((b) => b.kind === "wall"), ...(opts.gapWalls ?? [])];
  const dockCell = layout.elevatorDock ? cellOf(layout.elevatorDock.x, Math.min(Math.max(layout.elevatorDock.y, 0.1), layout.depth - 0.1)) : "";
  const goalRow = Math.floor(layout.goal.y / C);
  const place = (alongX: boolean, line: number, center: number, louvred: boolean, inner: number) => {
    for (const o of WIN.offsets) {
      const at = center + o;
      const box = wallBoxes.find((b) =>
        alongX ? Math.abs((b.y0 + b.y1) / 2 - line) < 0.05 && b.y1 - b.y0 < 0.5 && b.x0 <= at - WIN.r - 0.15 && b.x1 >= at + WIN.r + 0.15 : Math.abs((b.x0 + b.x1) / 2 - line) < 0.05 && b.x1 - b.x0 < 0.5 && b.y0 <= at - WIN.r - 0.15 && b.y1 >= at + WIN.r + 0.15,
      );
      if (!box) continue;
      if (!windows.has(box)) windows.set(box, []);
      // the strip's louvred ones at WIN.y; out in the tall columns, half way up the wall (decided by Augusto, 2026-12-17)
      windows.get(box)!.push({ at, y: louvred ? WIN.y : box.top / 2, louvred, inner });
    }
  };
  for (let j = 0; j < layout.rows; j++) place(false, C, (j + 0.5) * C, true, 0);
  for (let i = 1; i < layout.cols; i++) {
    if (!inView(i)) continue;
    for (const [j, y, inner] of [[0, 0, 1], [layout.rows - 1, layout.rows * C, -1]] as const) {
      const key = `${i},${j}`;
      if (rampCells.has(key) || key === dockCell) continue;
      place(true, y, (i + 0.5) * C, false, inner);
    }
  }
  if (inView(layout.cols - 1))
    for (let j = 0; j < layout.rows; j++) {
      if (rampCells.has(`${layout.cols - 1},${j}`) || (!layout.arrival && j === goalRow)) continue;
      place(false, layout.cols * C, (j + 0.5) * C, false, -1);
    }

  const metalGeos: THREE.BufferGeometry[] = [];
  const glowGeos: THREE.BufferGeometry[] = [];
  const skyGeos: THREE.BufferGeometry[] = [];
  /** A wall piece with its round holes: the face in (along, height), pushed through its thickness. */
  const holedWall = (b: Box, list: Win[], metalTo = metalGeos, glowTo = glowGeos) => {
    const alongX = b.y1 - b.y0 < b.x1 - b.x0;
    const [a0, a1] = alongX ? [b.x0, b.x1] : [b.y0, b.y1];
    const shape = new THREE.Shape([new THREE.Vector2(a0, 0), new THREE.Vector2(a1, 0), new THREE.Vector2(a1, b.top), new THREE.Vector2(a0, b.top)]);
    for (const w of list) shape.holes.push(new THREE.Path().absarc(w.at, w.y, WIN.r, 0, Math.PI * 2, true));
    const depth = alongX ? b.y1 - b.y0 : b.x1 - b.x0;
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 22 });
    // (along, up, through) to the scene: through runs from the low side to the high side of the wall
    const m = new THREE.Matrix4();
    if (alongX) m.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -b.y1, 0, 0, 0, 1);
    else m.set(0, 0, 1, b.x0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
    g.applyMatrix4(m);
    // the frame of each window: a red ring on the garage's face(s), a red reveal, louvres or the night behind
    for (const w of list) {
      const faces = w.inner === 0 ? [1, -1] : [w.inner];
      const mid = alongX ? (b.y0 + b.y1) / 2 : (b.x0 + b.x1) / 2;
      const half = depth / 2;
      /** A local frame at the window: u along the wall, n through it (to the high side). */
      const put = (geo: THREE.BufferGeometry, n: number) => {
        // geo is built in (u, up, n) with n toward +z, which goes to the wall's high side (plan +y or +x)
        const t = new THREE.Matrix4();
        if (alongX) t.set(-1, 0, 0, w.at, 0, 1, 0, 0, 0, 0, -1, -(mid + n), 0, 0, 0, 1); // (a half turn: u runs west, symmetric shapes do not mind)
        else t.set(0, 0, 1, mid + n, 0, 1, 0, 0, -1, 0, 0, -w.at, 0, 0, 0, 1);
        geo.applyMatrix4(t);
        return geo;
      };
      for (const f of faces) {
        const ring = new THREE.RingGeometry(WIN.r, WIN.r + WIN.ring, 28, 1);
        if (f < 0) ring.rotateY(Math.PI);
        ring.translate(0, w.y, 0);
        metalTo.push(tint(put(ring, f * (half + 0.006)), RED));
      }
      // the reveal: the hole's side, a tube seen from inside
      const reveal = new THREE.CylinderGeometry(WIN.r - 0.004, WIN.r - 0.004, depth, 22, 1, true);
      reveal.rotateX(Math.PI / 2);
      const idx = reveal.index!.array as Uint16Array | Uint32Array;
      for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
      const nrm = reveal.attributes.normal;
      for (let k = 0; k < nrm.count; k++) nrm.setXYZ(k, -nrm.getX(k), -nrm.getY(k), -nrm.getZ(k));
      reveal.translate(0, w.y, 0);
      metalTo.push(tint(put(reveal, 0), w.louvred ? RED : [0.4, 0.4, 0.38]));
      if (w.louvred) {
        // five slats, tilted, with a dim glow of the street between them
        for (let s = 0; s < 5; s++) {
          const dy = -WIN.r + (s + 0.5) * ((2 * WIN.r) / 5);
          const len = 2 * Math.sqrt(Math.max(0.01, WIN.r * WIN.r - dy * dy));
          const slat = new THREE.BoxGeometry(len, 0.012, 0.13);
          slat.rotateX(0.7);
          slat.translate(0, w.y + dy, 0);
          metalTo.push(tint(put(slat, 0), LOUVRE));
        }
        const glow = new THREE.CircleGeometry(WIN.r, 18);
        glow.translate(0, w.y, 0);
        const back = glow.clone().rotateY(Math.PI);
        glowTo.push(put(glow, -0.07), put(back, 0.07)); // each behind the slats as seen from its side
      } else {
        // the night outside, a little way out (its own patch of the sky, picked by where the window is)
        const f = faces[0];
        const pane = new THREE.PlaneGeometry(3.2, 2.2);
        const uv = pane.attributes.uv;
        const shift = (Math.abs(Math.sin(w.at * 12.9898 + mid * 78.233)) * 43758.5453) % 1;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, shift + uv.getX(k) * 0.45, 0.05 + uv.getY(k) * 0.9);
        if (f < 0) pane.rotateY(Math.PI); // facing the garage: toward the high side when the garage is there
        pane.translate(0, w.y + 0.2, 0);
        skyGeos.push(put(pane, -f * (half + 1.1)));
      }
    }
    return g;
  };

  // ---- walls (white over a grey dado) and the doorways the mall walls up
  addMerged(
    layout.boxes.filter((b) => b.kind === "wall").map((b) => (windows.has(b) ? holedWall(b, windows.get(b)!) : boxGeo(b))),
    wallMat,
  );
  // the header on column 0's east line, from its low slab up to the tall one (over the doorways too: the step in the
  // ceiling), and the wall over the elevator dock's doorway, above the landing's top (2.68 m, scripts/kit/pieces.mts)
  {
    const W = GARAGE.WALL;
    const headers: THREE.BufferGeometry[] = [];
    if (layout.width > C) headers.push(slab(C - W / 2, C + W / 2, 0, layout.depth, LOW, H));
    const dock = layout.elevatorDock;
    if (dock && dock.x < layout.width) {
      const wy = dock.y < layout.depth / 2 ? 0 : layout.depth;
      if (hAt(dock.x) > 2.66) headers.push(slab(dock.x - DOCK_HOLE.half - 0.01, dock.x + DOCK_HOLE.half + 0.01, wy - W / 2, wy + W / 2, 2.66, hAt(dock.x)));
    }
    addMerged(headers, wallMat);
  }
  // each with its own windows' rings, slats and glow, which go with it when the mall opens the doorway
  const glowMat = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.11, 0.1, 0.09) }));
  const gapWalls = (opts.gapWalls ?? []).map((b) => {
    const wall = new THREE.Group();
    const metalHere: THREE.BufferGeometry[] = [];
    const glowHere: THREE.BufferGeometry[] = [];
    const geo = windows.has(b) ? holedWall(b, windows.get(b)!, metalHere, glowHere) : boxGeo(b);
    wall.add(new THREE.Mesh(own(merge([geo], ["position", "normal"])!), wallMat));
    const m = merge(metalHere, ["position", "normal", "color"]);
    if (m) wall.add(new THREE.Mesh(own(m), metal));
    const gl = merge(glowHere, ["position", "normal"]);
    if (gl) wall.add(new THREE.Mesh(own(gl), glowMat));
    wall.visible = false;
    group.add(wall);
    return wall;
  });

  // ---- columns: square with chamfered corners
  {
    const c = 0.3;
    const ch = 0.045;
    const shape = new THREE.Shape([
      new THREE.Vector2(-c + ch, -c), new THREE.Vector2(c - ch, -c), new THREE.Vector2(c, -c + ch), new THREE.Vector2(c, c - ch),
      new THREE.Vector2(c - ch, c), new THREE.Vector2(-c + ch, c), new THREE.Vector2(-c, c - ch), new THREE.Vector2(-c, -c + ch),
    ]);
    const geos = layout.boxes
      .filter((b) => b.kind === "column")
      .map((b) => {
        const g = new THREE.ExtrudeGeometry(shape, { depth: b.top, bevelEnabled: false });
        g.rotateX(-Math.PI / 2); // the extrusion runs up; shape (u, v) to (x, -z)
        g.translate((b.x0 + b.x1) / 2, 0, -(b.y0 + b.y1) / 2);
        return g;
      });
    addMerged(geos, ao(shaded({ color: 0xffffff }, "column", COLUMN), "wall"));
  }

  addMerged(layout.boxes.filter((b) => b.kind === "door").map(boxGeo), ao(new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.5, metalness: 0.5 }), "metal"));
  addMerged(layout.boxes.filter((b) => b.kind === "booth").map(boxGeo), ao(new THREE.MeshStandardMaterial({ color: 0x6f7a72, roughness: 0.8 }), "metal"));

  // ---- the pit of an arrival garage: the ramp from below (the wedge sunk by its rise) and the shaft walls along its sides and foot
  const pit = new THREE.Group();
  pit.visible = false;
  if (layout.landing) {
    const { box: l, rise } = layout.landing;
    const w = wedge(l, rise);
    w.translate(0, -l.top, 0);
    const shaft: THREE.BufferGeometry[] = [];
    const wall = (x0: number, x1: number, y0: number, y1: number) => shaft.push(at(new THREE.BoxGeometry(x1 - x0, l.top, y1 - y0), (x0 + x1) / 2, -l.top / 2, -(y0 + y1) / 2));
    const T = 0.1;
    if (Math.abs(Math.cos(rise)) > 0.5) {
      wall(l.x0, l.x1, l.y0 - T, l.y0);
      wall(l.x0, l.x1, l.y1, l.y1 + T);
      if (Math.cos(rise) > 0) wall(l.x0 - T, l.x0, l.y0 - T, l.y1 + T);
      else wall(l.x1, l.x1 + T, l.y0 - T, l.y1 + T);
    } else {
      wall(l.x0 - T, l.x0, l.y0, l.y1);
      wall(l.x1, l.x1 + T, l.y0, l.y1);
      if (Math.sin(rise) > 0) wall(l.x0 - T, l.x1 + T, l.y0 - T, l.y0);
      else wall(l.x0 - T, l.x1 + T, l.y1, l.y1 + T);
    }
    const ramp = merge([w], ["position", "normal"]);
    if (ramp) pit.add(new THREE.Mesh(own(ramp), rampMat));
    const walls = merge(shaft, ["position", "normal"]);
    if (walls) pit.add(new THREE.Mesh(own(walls), slabMat));
  }
  group.add(pit);

  // ---- the booth's lit window (west face), and the hook beside it where the security office's key hangs
  const lit = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.45, 0.9) }));
  const booth = layout.booth;
  const keyHolder = new THREE.Group();
  keyHolder.name = "garage-key";
  if (!opts.partial && !layout.arrival) {
    const win = new THREE.Mesh(own(new THREE.PlaneGeometry(2.2, 1.0)), lit);
    win.rotation.y = -Math.PI / 2;
    win.position.set(booth.x0 - 0.01, 1.45, -(booth.y0 + booth.y1) / 2);
    group.add(win);
    const k = garageKeySpot(layout);
    keyHolder.position.set(k.x, k.h, -k.y);
    keyHolder.rotation.y = Math.PI; // a kit piece's front (+x) turned to face west (-x), out of the booth's wall
    group.add(keyHolder);
  }

  // ---- paint on the floor: the stall lines, the stalls' numbers, the arrows
  {
    const geos: THREE.BufferGeometry[] = [];
    const YELLOW: [number, number, number] = [0.62, 0.4, 0.015];
    const WHITE: [number, number, number] = [0.62, 0.62, 0.6];
    /** A quad on the floor centred at (x, y), its top toward `heading`, `w` across and `l` along, showing u range [u0, u1] of the glyph sheet. */
    const quad = (x: number, y: number, heading: number, w: number, l: number, u: readonly [number, number], rgb: [number, number, number]) => {
      const fx = Math.cos(heading);
      const fy = Math.sin(heading);
      const rx = fy;
      const ry = -fx;
      const pts = [
        [-1, -1, u[0] / 1024, 0],
        [1, -1, u[1] / 1024, 0],
        [1, 1, u[1] / 1024, 1],
        [-1, 1, u[0] / 1024, 1],
      ].map(([a, b, uu, vv]) => [x + (rx * a * w) / 2 + (fx * b * l) / 2, y + (ry * a * w) / 2 + (fy * b * l) / 2, uu, vv]);
      const g = new THREE.BufferGeometry();
      const pos: number[] = [];
      const uv: number[] = [];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(pts[k][0], 0.008, -pts[k][1]);
        uv.push(pts[k][2], pts[k][3]);
      }
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(18).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
      return tint(g, rgb);
    };
    for (const l of layout.lines) {
      const len = Math.hypot(l.x1 - l.x0, l.y1 - l.y0);
      geos.push(quad((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2, Math.atan2(l.y1 - l.y0, l.x1 - l.x0), 0.1, len, [8, 24], l.color === "yellow" ? YELLOW : WHITE));
    }
    for (const m of layout.marks as Mark[]) {
      if (m.kind === "arrow") geos.push(quad(m.x, m.y, m.heading, 0.75, 1.7, GLYPH.arrow, WHITE));
      else {
        const digits = (m.text ?? "").split("").map(Number);
        const dw = 0.2;
        digits.forEach((d, k) => {
          const o = (k - (digits.length - 1) / 2) * dw;
          // along the right of the reading direction
          geos.push(quad(m.x + Math.sin(m.heading) * o, m.y - Math.cos(m.heading) * o, m.heading, dw, 0.42, GLYPH.digit(d), WHITE));
        });
      }
    }
    const mat = ao(shaded({ map: glyphs(), vertexColors: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, "paint", PAINT), "floor");
    addMerged(geos, mat, ["position", "normal", "uv", "color"]);
  }

  // ---- under the slab: a red sprinkler main along every row with drops and heads, a black drain pipe down every
  // column of cells, conduit along the walls with junction boxes. Not over the ramps.
  for (let i = 0; i < layout.cols; i++) {
    if (!inView(i)) continue;
    for (let j = 0; j < layout.rows; j++) {
      if (rampCells.has(`${i},${j}`)) continue;
      const up = hAt(i * C + C / 2) - BASE; // (the heights below are under a 2.7 m slab)
      const ys = j * C + 3.2;
      metalGeos.push(tint(pipe(i * C, ys, (i + 1) * C, ys, 2.36 + up, 0.035), RED));
      for (let k = 0; k < 4; k++) {
        const x = i * C + 1.5 + k * 3;
        const drop = new THREE.CylinderGeometry(0.012, 0.012, 0.1, 5, 1, true);
        metalGeos.push(tint(at(drop, x, 2.3 + up, -ys), RED));
        const head = new THREE.CylinderGeometry(0.035, 0.012, 0.03, 8);
        metalGeos.push(tint(at(head, x, 2.24 + up, -ys), ZINC));
      }
      const xd = i * C + 8; // clear of the fixtures (x + 3, x + 9) and the signs
      metalGeos.push(tint(pipe(xd, j * C, xd, (j + 1) * C, 2.1 + up, 0.055, 8), BLACK));
      for (const y of [j * C + 3, j * C + 9]) metalGeos.push(tint(slab(xd - 0.07, xd + 0.07, y - 0.015, y + 0.015, 2.04 + up, 2.42 + up), DARK)); // hangers
    }
  }
  // (not on a wall with windows: it would cross their rings; under the beams)
  for (const b of layout.boxes) {
    if (b.kind !== "wall" || windows.has(b)) continue;
    const alongX = b.x1 - b.x0 > b.y1 - b.y0;
    const len = alongX ? b.x1 - b.x0 : b.y1 - b.y0;
    if (len < 1.5) continue;
    const mid = alongX ? (b.y0 + b.y1) / 2 : (b.x0 + b.x1) / 2;
    const half = (alongX ? b.y1 - b.y0 : b.x1 - b.x0) / 2 + 0.03;
    const up = b.top - BASE; // under the wall's own slab (a wall on column 0's east line is low; its tall face is the header's)
    for (const s of [-1, 1]) {
      const o = mid + s * half;
      if (alongX) metalGeos.push(tint(pipe(b.x0 + 0.3, o, b.x1 - 0.3, o, 2.18 + up, 0.02, 5), ZINC));
      else metalGeos.push(tint(pipe(o, b.y0 + 0.3, o, b.y1 - 0.3, 2.18 + up, 0.02, 5), ZINC));
      const jb = alongX ? (b.x0 + b.x1) / 2 : (b.y0 + b.y1) / 2;
      if (alongX) metalGeos.push(tint(slab(jb - 0.07, jb + 0.07, o - 0.03, o + 0.03, 2.1 + up, 2.24 + up), ZINC));
      else metalGeos.push(tint(slab(o - 0.03, o + 0.03, jb - 0.07, jb + 0.07, 2.1 + up, 2.24 + up), ZINC));
    }
  }

  // ---- fluorescent fixtures: an enamelled housing under a joist, two tubes in it; the tubes are instanced, the flickering
  // ones in three groups so the flicker is not in step (their light is baked: garage-ao.ts, `uGFlick`)
  for (const l of layout.lights) metalGeos.push(tint(slab(l.x - 0.66, l.x + 0.66, l.y - 0.1, l.y + 0.1, 2.36 + hAt(l.x) - BASE, RIB.bottom + hAt(l.x) - BASE), ENAMEL));
  const tubeGeo = own(merge([slab(-0.6, 0.6, -0.065, -0.035, 2.335, 2.365), slab(-0.6, 0.6, 0.035, 0.065, 2.335, 2.365)], ["position", "normal"])!);
  const steady = layout.lights.filter((l) => l.state === "on");
  const dead = layout.lights.filter((l) => l.state === "dead");
  const flick = layout.lights.filter((l) => l.state === "flicker");
  const m4 = new THREE.Matrix4();
  /** `height`: added to the geometry's own, per instance (the tubes follow the slab over them). */
  const instanced = (list: { x: number; y: number }[], geo: THREE.BufferGeometry, material: THREE.Material, height: number | ((x: number) => number), order = 0) => {
    const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, list.length));
    list.forEach((l, k) => mesh.setMatrixAt(k, m4.makeTranslation(l.x, typeof height === "number" ? height : height(l.x), -l.y)));
    mesh.count = list.length;
    mesh.visible = list.length > 0; // an empty one would still cost a draw call
    mesh.computeBoundingSphere(); // around every instance, so three.js culls the whole set when none is in view
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };
  const tubeMat = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.5, 2.8) }));
  const deadMat = own(new THREE.MeshBasicMaterial({ color: 0x25282c }));
  const tubeUp = (x: number) => hAt(x) - BASE;
  instanced(steady, tubeGeo, tubeMat, tubeUp);
  instanced(dead, tubeGeo, deadMat, tubeUp);
  const flickerGroups = [0, 1, 2].map((k) => {
    // which group a tube is in hangs on where it is (the strip and the garage flicker alike; the bake groups them the same)
    const list = flick.filter((l) => tubeGroup(l) === k);
    const tube = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.5, 2.8) }));
    instanced(list, tubeGeo, tube, tubeUp);
    return { tube, phase: k * 2.7 };
  });

  // ---- hanging signs: one sheet for the view's signs, a lightbox housing behind each, two hangers to the slab
  if (layout.signs.length) {
    const CW = 320;
    const CH = 130;
    const per = 3;
    const rows = Math.ceil(layout.signs.length / per);
    const c = document.createElement("canvas");
    c.width = CW * per;
    c.height = CH * rows;
    const g = c.getContext("2d")!;
    const faces: THREE.BufferGeometry[] = [];
    layout.signs.forEach((s, k) => {
      const cx = (k % per) * CW;
      const cy = Math.floor(k / per) * CH;
      drawSign(g, s, cx + 2, cy + 2, CW - 4, CH - 4);
      const w = s.kind === "level" ? 1.0 : 1.5;
      const h = w * (208 / 512);
      // under a tall slab they hang a little higher, on longer rods (still under the joists' tubes)
      const y = (s.kind === "level" ? 2.15 : 2.08) + (hAt(s.x) - BASE) * 0.4;
      const face = new THREE.PlaneGeometry(w, h);
      const uv = face.attributes.uv;
      for (let n = 0; n < uv.count; n++) uv.setXY(n, (cx + 2 + uv.getX(n) * (CW - 4)) / c.width, 1 - (cy + 2 + (1 - uv.getY(n)) * (CH - 4)) / c.height);
      faces.push(at(face, s.x + Math.cos(s.facing) * 0.041, y, -(s.y + Math.sin(s.facing) * 0.041), s.facing + Math.PI / 2));
      const housing = new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.08);
      metalGeos.push(tint(at(housing, s.x, y, -s.y, s.facing + Math.PI / 2), DARK));
      if (s.kind !== "stairs")
        for (const o of [-w * 0.4, w * 0.4]) {
          const top = y + h / 2 + 0.03;
          const ribAt = RIB.bottom + hAt(s.x) - BASE;
          const rod = new THREE.CylinderGeometry(0.008, 0.008, ribAt - top, 4, 1, true);
          metalGeos.push(tint(at(rod, s.x - Math.sin(s.facing) * o, (top + ribAt) / 2, -(s.y + Math.cos(s.facing) * o)), DARK));
        }
    });
    const tex = own(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    addMerged(faces, new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22, roughness: 0.5 }), ["position", "normal", "uv"]);
  }

  // the louvred windows' glow and the night beyond the open ones (no fog: it is outside)
  addMerged(glowGeos, glowMat);
  addMerged(skyGeos, new THREE.MeshBasicMaterial({ map: sky(), fog: false }), ["position", "normal", "uv"]);
  addMerged(metalGeos, metal, ["position", "normal", "color"]);

  // ---- the parked cars: the kit pieces, instanced (or the old boxes, if they could not be loaded)
  const cars: CarsView | null = createCarsView(layout.cars, group, layout.boxes.filter((b) => b.kind === "wall"));
  if (cars) own(cars);
  else if (layout.cars.length) {
    const bodies: THREE.BufferGeometry[] = [];
    const glasses: THREE.BufferGeometry[] = [];
    const tires: THREE.BufferGeometry[] = [];
    for (const c of layout.cars) {
      const p = carParts(c.van, c.w, c.l, c.van ? VAN_PAINT : CAR_PAINT[c.paint % CAR_PAINT.length], c.heading, c.x, c.y);
      bodies.push(...p.body);
      glasses.push(...p.glass);
      tires.push(...p.tires);
    }
    addMerged(bodies, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }), ["position", "normal", "color"]);
    addMerged(glasses, new THREE.MeshStandardMaterial({ color: 0x0b1014, roughness: 0.2, metalness: 0.6 }));
    addMerged(tires, new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.9 }));
  }

  const flickerLevel = (t: number, phase: number) => {
    // mostly on, with short stutters and a few darker blinks
    const a = Math.sin(t * 23 + phase) * Math.sin(t * 7.3 + phase * 1.7);
    const blink = Math.sin(t * 0.9 + phase) > 0.93 ? 0.05 : 1;
    return a > 0.55 ? 0.15 : blink;
  };

  return {
    group,
    keyHolder,
    update(seconds) {
      flickerGroups.forEach((f, g) => {
        const k = flickerLevel(seconds, f.phase);
        f.tube.color.setRGB(2.4 * k, 2.5 * k, 2.8 * k);
        aoU.uGFlick.value.setComponent(g, k);
      });
    },
    lod(camera) {
      if (cars && group.visible) cars.lod(camera);
    },
    setGapWall(k, closed) {
      if (gapWalls[k]) gapWalls[k].visible = closed;
    },
    setPit(visible) {
      pit.visible = visible;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
      group.removeFromParent();
    },
  };
}
