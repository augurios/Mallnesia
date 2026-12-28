import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { strayEscalatorGeos } from "./offices-escalator";
import { BAKE, TILE, bakeChunk, edgeSeg, flickerGroup, panelSpot, type BakedTile } from "./offices-bake";
import { DOCK_HOLE_TOP, EXIT_DOOR, OFFICES, chunkAt, edgeKind, faceKey, type ExitSpot, type Front, type OfficeChunk, type OfficeLight, type OfficeWorld, type Rect, type Seg, type Well } from "./offices-gen";

// Draws the office level (offices-gen.ts) around the player, chunk by chunk, in the look of the real tower's atrium:
// white painted walls on a dark vinyl skirting, with posts where walls meet and metal-cased doorways with a threshold;
// office fronts (aluminium-framed frosted glass with blinds behind it, a door with a vision panel, kick plate, hinges,
// lever and a numbered plate); beige terrazzo floor; acoustic ceiling tiles with recessed fluorescent troffers, supply
// diffusers and smoke detectors; extinguishers with their sign and light switches by the doorways; and in the light
// wells the stacked galleries: a curbed slab edge, a teal tube railing with balusters and a round pod on every storey
// above and below, fading into the dark.
//
// Light is baked (offices-bake.ts): per chunk a plan map of occlusion and panel light, composed around the player into
// one texture that every surface samples, so rooms are lit by their own panels and corners darken; the flickering
// panels' share follows a uniform. Per chunk: one mesh for walls and decor (vertex colours, and `_m` for what each part
// is made of: paint, metal, glass, teal paint, vinyl), one for its small parts (balusters, door hardware, plates), one for
// the floor, one for the ceiling. Panels, ceiling fittings, extinguishers, switches and the plates' lettering are shared
// meshes. Small parts, fittings and lettering are drawn only within a chunk of the player (farther they are a few
// pixels and cost most of the triangles); the lit panels everywhere. Nothing is drawn twice in
// one place (coplanar faces flicker): walls stop at the posts, skirtings and casings stand proud, the floor and ceiling
// stop at the wells' curbs. Plan (x, y) becomes three.js (x, -y) with y up.

const { CELL, HEIGHT, STOREY, WALL, STACK } = OFFICES;
const SLAB = STOREY - HEIGHT;
const H = WALL / 2;
const CURB = BAKE.CURB;
/** The curb's height above the floor around a void. */
const CURB_H = 0.1;
/** Skirting: how far it stands proud of the wall and how high it is. */
const SK = 0.012;
const SKH = 0.1;
/** Doorway casings: width on the face, how proud of the faces, how far into the opening. */
const CW = 0.07;
const CP = 0.02;
const CI = 0.012;
/** Balusters are drawn on the storeys this close to the player's (farther ones are lost in the dark anyway). */
const BARS_NEAR = 2;

type RGB = [number, number, number];
const WHITE: RGB = [0.93, 0.92, 0.89];
const SKIRT: RGB = [0.17, 0.17, 0.18];
const TEAL: RGB = [0.14, 0.4, 0.38];
const FRAME: RGB = [0.62, 0.63, 0.64];
const CASING: RGB = [0.78, 0.78, 0.76];
const GLASS: RGB = [0.66, 0.72, 0.74];
const DOOR: RGB = [0.36, 0.3, 0.24];
const STEEL: RGB = [0.7, 0.7, 0.7];
const PLATE: RGB = [0.55, 0.52, 0.45];
const CURB_C: RGB = [0.8, 0.79, 0.76];

/** What a part is made of (the `_m` attribute; the shader sets its roughness and the glass's blinds from it). */
const M = { PAINT: 0, METAL: 1, GLASS: 2, TEAL: 3, VINYL: 4 } as const;

/** One canvas texture per look, drawn once and shared. */
const textures = new Map<string, THREE.Texture>();
function texture(name: string, draw: (g: CanvasRenderingContext2D, n: number) => void, n = 512, w = n): THREE.Texture {
  let t = textures.get(name);
  if (!t) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = n;
    draw(c.getContext("2d")!, n);
    t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    textures.set(name, t);
  }
  return t;
}

const speckle = (g: CanvasRenderingContext2D, n: number, count: number, base: RGB, spread: number, alpha: number, size: number) => {
  for (let i = 0; i < count; i++) {
    const v = (Math.random() - 0.5) * spread;
    g.fillStyle = `rgba(${base[0] + v},${base[1] + v},${base[2] + v},${alpha})`;
    g.fillRect(Math.random() * n, Math.random() * n, 1 + Math.random() * size, 1 + Math.random() * size);
  }
};

const blot = (g: CanvasRenderingContext2D, n: number, count: number, rgb: string, alpha: number, r0: number, r1: number) => {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * n;
    const y = Math.random() * n;
    const r = r0 + Math.random() * (r1 - r0);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${rgb},${alpha})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
};

/** Old white paint: faint mottling, scuffs and grime (2 m square). */
const paint = () =>
  texture("paint", (g, n) => {
    g.fillStyle = "rgb(236,234,228)";
    g.fillRect(0, 0, n, n);
    speckle(g, n, 6000, [228, 226, 220], 30, 0.25, 3);
    blot(g, n, 22, "120,112,98", 0.1, 20, 70);
    // scuffs: short grey strokes, as from chairs and trolleys
    g.strokeStyle = "rgba(90,86,80,0.18)";
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * n;
      const y = Math.random() * n;
      g.lineWidth = 0.6 + Math.random() * 1.4;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 6 + Math.random() * 30, y + (Math.random() - 0.5) * 5);
      g.stroke();
    }
  });

/** Beige terrazzo in 60 cm tiles, 4 x 4 per texture (2.4 m), each tile a shade off its neighbours, with dark joints. */
const terrazzo = () =>
  texture("terrazzo", (g, n) => {
    const q = n / 4;
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 4; b++) {
        const v = (Math.random() - 0.5) * 14;
        g.fillStyle = `rgb(${204 + v},${194 + v},${176 + v})`;
        g.fillRect(a * q, b * q, q, q);
      }
    speckle(g, n, 9000, [150, 138, 118], 70, 0.55, 2.5);
    speckle(g, n, 3000, [240, 236, 226], 20, 0.6, 2);
    speckle(g, n, 600, [70, 64, 58], 30, 0.7, 3); // the dark chips
    blot(g, n, 9, "70,62,50", 0.16, 30, 100);
    g.strokeStyle = "rgba(96,86,70,0.95)";
    g.lineWidth = 3;
    for (let k = 0; k <= 4; k++) {
      g.beginPath();
      g.moveTo(k * q, 0);
      g.lineTo(k * q, n);
      g.moveTo(0, k * q);
      g.lineTo(n, k * q);
      g.stroke();
    }
  });

/** Acoustic ceiling tiles, 60 cm, fissured, in a light T-bar grid (2.4 m), with the odd water stain. */
const acoustic = () =>
  texture("acoustic", (g, n) => {
    g.fillStyle = "rgb(206,205,200)";
    g.fillRect(0, 0, n, n);
    speckle(g, n, 9000, [170, 168, 162], 40, 0.5, 1.5);
    // fissures
    g.strokeStyle = "rgba(150,148,142,0.5)";
    g.lineWidth = 1;
    for (let i = 0; i < 400; i++) {
      const x = Math.random() * n;
      const y = Math.random() * n;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 8);
      g.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const x = Math.random() * n;
      const y = Math.random() * n;
      const r = 20 + Math.random() * 50;
      const grad = g.createRadialGradient(x, y, r * 0.6, x, y, r);
      grad.addColorStop(0, "rgba(150,120,80,0.1)");
      grad.addColorStop(0.9, "rgba(130,100,60,0.22)");
      grad.addColorStop(1, "rgba(130,100,60,0)");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const q = n / 4;
    for (let k = 0; k <= 4; k++) {
      g.fillStyle = "rgb(225,225,222)";
      g.fillRect(k * q - 4, 0, 8, n);
      g.fillRect(0, k * q - 4, n, 8);
      g.fillStyle = "rgba(90,90,88,0.6)"; // the shadow line beside the T-bar
      g.fillRect(k * q + 4, 0, 2, n);
      g.fillRect(0, k * q + 4, n, 2);
    }
  });

function poolTexture(): THREE.Texture {
  return texture(
    "pool",
    (g, n) => {
      const grad = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.45, "rgba(255,255,255,0.35)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, n, n);
    },
    128,
  );
}

// The lettering of the plates: 8 x 8 cells of 256 x 64 px. Cells 0 to 61 are office numbers, 63 the extinguisher sign.
const ATLAS = 8;
const EXT_SIGN = 63;
const officeNumber = (k: number) => `${3 + (k % 3)}-${String(1 + ((k * 7) % 40)).padStart(2, "0")}`;
const atlas = () =>
  texture(
    "plates",
    (g) => {
      const cw = 256;
      const ch = 64;
      g.textAlign = "center";
      g.textBaseline = "middle";
      for (let k = 0; k < ATLAS * ATLAS; k++) {
        const x = (k % ATLAS) * cw;
        const y = Math.floor(k / ATLAS) * ch;
        if (k === EXT_SIGN) {
          g.fillStyle = "#b3201b";
          g.fillRect(x, y, cw, ch);
          g.fillStyle = "#f4efe6";
          g.font = "bold 34px sans-serif";
          g.fillText("EXTINTOR", x + cw / 2, y + ch / 2 + 1);
          continue;
        }
        // brushed brass plate, engraved dark lettering, a fine border
        g.fillStyle = "#a99a72";
        g.fillRect(x, y, cw, ch);
        g.fillStyle = "rgba(255,255,255,0.08)";
        for (let r = 0; r < ch; r += 2) g.fillRect(x, y + r, cw, 1);
        g.strokeStyle = "#5d5136";
        g.lineWidth = 2;
        g.strokeRect(x + 5, y + 5, cw - 10, ch - 10);
        g.fillStyle = "#2c2619";
        g.font = "bold 15px sans-serif";
        g.fillText("OFICINA", x + cw / 2, y + 20);
        g.font = "bold 24px sans-serif";
        g.fillText(officeNumber(k), x + cw / 2, y + 43);
      }
    },
    ATLAS * 64,
    ATLAS * 256,
  );

/** A hash of a few numbers to [0, 1) (deterministic decor choices). */
const hh = (a: number, b: number, c = 0) => {
  let h = Math.imul(Math.round(a * 8) ^ 0x1e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(b * 8) + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
};

function colored(g: THREE.BufferGeometry, c: RGB, m: number): THREE.BufferGeometry {
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) a.set(c, k * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.setAttribute("_m", new THREE.BufferAttribute(new Float32Array(n).fill(m), 1));
  return g;
}

/** A box in plan terms (x0..x1, y0..y1, from height z0 to z1), with its texture scaled to 2 m per repeat. */
function block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: RGB, m: number = M.PAINT): THREE.BufferGeometry {
  const sx = Math.max(1e-3, x1 - x0);
  const sy = Math.max(1e-3, z1 - z0);
  const sz = Math.max(1e-3, y1 - y0);
  const g = new THREE.BoxGeometry(sx, sy, sz);
  // the default UVs run 0 to 1 on every face: scale each face by its size (faces: +x, -x, +y, -y, +z, -z, 4 vertices each),
  // offset by the box's place so neighbouring pieces of a wall do not repeat the same patch of paint
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const sizes: [number, number][] = [
    [sz, sy],
    [sz, sy],
    [sx, sz],
    [sx, sz],
    [sx, sy],
    [sx, sy],
  ];
  const ou = (x0 + y0) / 2;
  const ov = z0 / 2;
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, ou + (uv.getX(f * 4 + k) * sizes[f][0]) / 2, ov + (uv.getY(f * 4 + k) * sizes[f][1]) / 2);
  g.translate((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);
  return colored(g, color, m);
}
const rectBlock = (r: Rect, z0: number, z1: number, c: RGB, m: number = M.PAINT) => block(r.x0, r.x1, r.y0, r.y1, z0, z1, c, m);

/** A round tube between two points (plan x, y and height z), open at its ends. */
function tube(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, sides: number, c: RGB, m: number): THREE.BufferGeometry {
  const d = new THREE.Vector3(bx - ax, bz - az, -(by - ay));
  const g = new THREE.CylinderGeometry(r, r, d.length(), sides, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((ax + bx) / 2, (az + bz) / 2, -(ay + by) / 2);
  return colored(g, c, m);
}

/** A level ring (torus) at height z. */
function hoop(x: number, y: number, z: number, R: number, r: number, c: RGB, m: number): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(R, r, 4, 24);
  g.rotateX(-Math.PI / 2);
  g.translate(x, z, -y);
  return colored(g, c, m);
}

/** Turns a geometry inside out (its faces and normals), e.g. the inner wall of a round curb. */
function inside(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const idx = g.getIndex()!;
  for (let i = 0; i < idx.count; i += 3) {
    const b = idx.getX(i + 1);
    idx.setX(i + 1, idx.getX(i + 2));
    idx.setX(i + 2, b);
  }
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k));
  return g;
}

/** An upright round wall (open cylinder) around a plan point, facing out (or in). */
function drum(x: number, y: number, R: number, z0: number, z1: number, c: RGB, m: number, inward = false): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(R, R, z1 - z0, 24, 1, true);
  g.translate(x, (z0 + z1) / 2, -y);
  if (inward) inside(g);
  return colored(g, c, m);
}

/** A level disc (r0 = 0) or annulus at height z facing up or down, with UVs in plan meters / 2.4 (the floor's scale). */
function disc(x: number, y: number, r0: number, r1: number, z: number, up: boolean): THREE.BufferGeometry {
  const g = r0 > 0 ? new THREE.RingGeometry(r0, r1, 24) : new THREE.CircleGeometry(r1, 24);
  g.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
  g.translate(x, z, -y);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let k = 0; k < pos.count; k++) uv.setXY(k, pos.getX(k) / 2.4, -pos.getZ(k) / 2.4);
  return g;
}

/** A flat ring or slab (a rectangle with rectangular holes) at height `z`, facing up or down, with UVs in plan meters / 2.4. */
function flat(outer: Rect, holes: Rect[], z: number, up: boolean): THREE.BufferGeometry {
  const pts = (r: Rect) => [new THREE.Vector2(r.x0, r.y0), new THREE.Vector2(r.x1, r.y0), new THREE.Vector2(r.x1, r.y1), new THREE.Vector2(r.x0, r.y1)];
  const shape = new THREE.Shape(pts(outer));
  for (const h of holes) shape.holes.push(new THREE.Path(pts(h)));
  const g = new THREE.ShapeGeometry(shape);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k);
    const y = pos.getY(k);
    uv.setXY(k, x / 2.4, y / 2.4);
    pos.setXYZ(k, x, z, -y); // plan (x, y) to three.js (x, z, -y)
  }
  if (!up) g.index?.array.reverse(); // laid flat this way the shape faces up (plan y is -z): a ceiling turns its triangles over
  g.computeVertexNormals();
  return g;
}

/** A void with its curb: the floor and ceiling stop at the curb's outer edge. */
const curbed = (h: Rect): Rect => ({ x0: h.x0 - CURB, x1: h.x1 + CURB, y0: h.y0 - CURB, y1: h.y1 + CURB });

/** A rect along a wall edge: `a` to `b` meters along it, `t0` to `t1` across it (from its centre line). */
const along = (s: Pick<Seg, "axis" | "x0" | "y0">, a: number, b: number, t0: number, t1: number): Rect =>
  s.axis === "y" ? { x0: s.x0 + t0, x1: s.x0 + t1, y0: s.y0 + a, y1: s.y0 + b } : { x0: s.x0 + a, x1: s.x0 + b, y0: s.y0 + t0, y1: s.y0 + t1 };

/**
 * A wall edge as drawn, from height z0: its pieces between the posts (and either side of a doorway), each on a dark
 * skirting proud of both faces; a doorway gets its lintel, a metal casing around the opening on both faces and a
 * threshold strip. The posts at the grid points are drawn apart (`postGeos`). (The collision boxes, segBoxes, overlap
 * at the corners instead: drawn like that, the overlapping faces flicker.)
 */
function wallGeos(s: Seg, z0: number, out: THREE.BufferGeometry[]) {
  const end = CELL - H;
  const cut = s.kind === "door" ? s.gap : s.dock;
  const pieces: [number, number][] = cut ? [[H, cut[0]], [cut[1], end]] : [[H, end]];
  for (const [a, b] of pieces) {
    out.push(rectBlock(along(s, a, b, -H, H), z0, z0 + HEIGHT, WHITE));
    // the skirting stops at the post's skirting, or at the doorway's casing
    const sa = a === H ? H + SK : a + CW;
    const sb = b === end ? end - SK : b - CW;
    if (sb > sa) out.push(rectBlock(along(s, sa, sb, -H - SK, H + SK), z0, z0 + SKH, SKIRT, M.VINYL));
  }
  // the elevator dock's doorway: the landing (elevators-view) frames it, so only the lintel over it
  if (s.dock) out.push(rectBlock(along(s, s.dock[0], s.dock[1], -H, H), z0 + DOCK_HOLE_TOP, z0 + HEIGHT, WHITE));
  if (s.kind === "door" && s.gap) {
    const [g0, g1] = s.gap;
    const top = z0 + OFFICES.DOOR_H;
    out.push(rectBlock(along(s, g0, g1, -H, H), top, z0 + HEIGHT, WHITE)); // the lintel
    out.push(rectBlock(along(s, g0 - CW, g0 + CI, -H - CP, H + CP), z0, top - CI, CASING, M.METAL));
    out.push(rectBlock(along(s, g1 - CI, g1 + CW, -H - CP, H + CP), z0, top - CI, CASING, M.METAL));
    out.push(rectBlock(along(s, g0 - CW, g1 + CW, -H - CP, H + CP), top - CI, top + CW, CASING, M.METAL));
    out.push(rectBlock(along(s, g0 + CI, g1 - CI, -H - 0.03, H + 0.03), z0, z0 + 0.008, STEEL, M.METAL));
  }
}

/** A post where walls meet (or where one ends), on its own skirting. */
function postGeos(gx: number, gy: number, z0: number, out: THREE.BufferGeometry[]) {
  const x = gx * CELL;
  const y = gy * CELL;
  out.push(block(x - H, x + H, y - H, y + H, z0, z0 + HEIGHT, WHITE));
  out.push(block(x - H - SK, x + H + SK, y - H - SK, y + H + SK, z0, z0 + SKH, SKIRT, M.VINYL));
}

/** Whether any wall meets the grid point (gx, gy). */
const postAt = (seed: number, gx: number, gy: number) =>
  edgeKind(seed, "y", gx, gy) !== "open" || edgeKind(seed, "y", gx, gy - 1) !== "open" || edgeKind(seed, "x", gx, gy) !== "open" || edgeKind(seed, "x", gx - 1, gy) !== "open";

type FaceFrame = Pick<Front, "ax" | "ay" | "dx" | "dy" | "nx" | "ny">;
/** A spot on a wall face: `a` meters along it, `t` out from the face (a front's start is already on its face). */
const facePoint = (f: FaceFrame, a: number, t: number): [number, number] => [f.ax + f.dx * a + f.nx * t, f.ay + f.dy * a + f.ny * t];

/** A plate's lettering: a quad on a wall face, its centre, size and atlas cell. */
interface Lettering {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  w: number;
  h: number;
  cell: number;
}

/** An office front on a wall face, from height z0: framed frosted glass with blinds behind, and a door. */
function frontGeos(f: FaceFrame & Pick<Front, "glass" | "door">, z0: number, out: THREE.BufferGeometry[], fine: THREE.BufferGeometry[], letters?: Lettering[], cell = 0) {
  // a box on the face: `a` to `b` along it, `h0` to `h1` high, `t0` to `t1` out from the face (small ones into `fine`)
  const panel = (a: number, b: number, h0: number, h1: number, t0: number, t1: number, c: RGB, m: number, to = out) => {
    const [p0x, p0y] = facePoint(f, a, t0);
    const [p1x, p1y] = facePoint(f, b, t1);
    to.push(block(Math.min(p0x, p1x), Math.max(p0x, p1x), Math.min(p0y, p1y), Math.max(p0y, p1y), z0 + h0, z0 + h1, c, m));
  };
  const rod = (a0: number, h0: number, t0: number, a1: number, h1: number, t1: number, r: number) => {
    const [x0, y0] = facePoint(f, a0, t0);
    const [x1, y1] = facePoint(f, a1, t1);
    fine.push(tube(x0, y0, z0 + h0, x1, y1, z0 + h1, r, 10, STEEL, M.METAL));
  };
  // the window: glass set back in an aluminium frame, a sill ledge under it, mullions every 1.25 m
  const [g0, g1] = f.glass;
  panel(g0, g1, 0.95, 2.45, 0, 0.02, GLASS, M.GLASS);
  panel(g0 - 0.05, g1 + 0.05, 0.9, 0.95, 0, 0.07, FRAME, M.METAL);
  panel(g0 - 0.09, g1 + 0.09, 0.875, 0.9, 0, 0.1, FRAME, M.METAL);
  panel(g0 - 0.05, g1 + 0.05, 2.45, 2.5, 0, 0.07, FRAME, M.METAL);
  panel(g0 - 0.05, g0, 0.95, 2.45, 0, 0.07, FRAME, M.METAL);
  panel(g1, g1 + 0.05, 0.95, 2.45, 0, 0.07, FRAME, M.METAL);
  for (let m = g0 + 1.25; m < g1 - 0.3; m += 1.25) panel(m - 0.025, m + 0.025, 0.95, 2.45, 0, 0.06, FRAME, M.METAL);
  // the door: frame, leaf, vision panel, kick plate, hinges, lever, and the plate above
  const [d0, d1] = f.door;
  panel(d0 - 0.06, d0, 0, 2.1, 0, 0.06, FRAME, M.METAL);
  panel(d1, d1 + 0.06, 0, 2.1, 0, 0.06, FRAME, M.METAL);
  panel(d0 - 0.06, d1 + 0.06, 2.1, 2.16, 0, 0.06, FRAME, M.METAL);
  panel(d0 + 0.004, d1 - 0.004, 0.006, 2.096, 0, 0.04, DOOR, M.PAINT);
  const mid = (d0 + d1) / 2;
  panel(mid - 0.09, mid + 0.09, 1.15, 1.85, 0.03, 0.044, GLASS, M.GLASS);
  panel(mid - 0.11, mid + 0.11, 1.13, 1.15, 0.03, 0.047, FRAME, M.METAL, fine);
  panel(mid - 0.11, mid + 0.11, 1.85, 1.87, 0.03, 0.047, FRAME, M.METAL, fine);
  panel(mid - 0.11, mid - 0.09, 1.15, 1.85, 0.03, 0.047, FRAME, M.METAL, fine);
  panel(mid + 0.09, mid + 0.11, 1.15, 1.85, 0.03, 0.047, FRAME, M.METAL, fine);
  panel(d0 + 0.03, d1 - 0.03, 0.03, 0.27, 0.04, 0.043, STEEL, M.METAL, fine);
  for (const hz of [0.25, 1.05, 1.85]) panel(d0 - 0.004, d0 + 0.012, hz, hz + 0.1, 0.03, 0.052, STEEL, M.METAL, fine);
  const lever = d1 - 0.09;
  rod(lever, 1.0, 0.04, lever, 1.0, 0.05, 0.027); // the rose
  rod(lever, 1.0, 0.05, lever, 1.0, 0.075, 0.009);
  rod(lever + 0.005, 1.0, 0.075, lever - 0.13, 1.0, 0.075, 0.01);
  panel(d0 + 0.3, d1 - 0.3, 2.22, 2.345, 0, 0.03, PLATE, M.METAL, fine);
  if (letters) {
    const [x, y] = facePoint(f, mid, 0.033);
    letters.push({ x, y, z: z0 + 2.2825, nx: f.nx, ny: f.ny, w: d1 - d0 - 0.62, h: 0.115, cell });
  }
}

/** The curbed slab edge, the teal railing and the pod of a well on one storey (z is that storey's floor height). */
function wellRingGeos(w: Well, z: number, bars: boolean, out: THREE.BufferGeometry[], fine: THREE.BufferGeometry[], floors: THREE.BufferGeometry[]) {
  const h = w.hole;
  const c = CURB;
  // the slab edge: four pieces around the void from the slab's underside to the curb's top, and a dark reveal at its foot
  out.push(block(h.x0 - c, h.x1 + c, h.y0 - c, h.y0, z - SLAB, z + CURB_H, CURB_C), block(h.x0 - c, h.x1 + c, h.y1, h.y1 + c, z - SLAB, z + CURB_H, CURB_C));
  out.push(block(h.x0 - c, h.x0, h.y0, h.y1, z - SLAB, z + CURB_H, CURB_C), block(h.x1, h.x1 + c, h.y0, h.y1, z - SLAB, z + CURB_H, CURB_C));
  const rb = z - SLAB + 0.12;
  out.push(block(h.x0, h.x1, h.y0, h.y0 + 0.012, z - SLAB, rb, SKIRT, M.VINYL), block(h.x0, h.x1, h.y1 - 0.012, h.y1, z - SLAB, rb, SKIRT, M.VINYL));
  out.push(block(h.x0, h.x0 + 0.012, h.y0 + 0.012, h.y1 - 0.012, z - SLAB, rb, SKIRT, M.VINYL), block(h.x1 - 0.012, h.x1, h.y0 + 0.012, h.y1 - 0.012, z - SLAB, rb, SKIRT, M.VINYL));
  // the railing, on the curb: round posts, a handrail, a bottom rail and thin balusters between them
  const o = c / 2;
  const top = z + 1.05;
  const low = z + 0.2;
  const rx0 = h.x0 - o;
  const rx1 = h.x1 + o;
  const ry0 = h.y0 - o;
  const ry1 = h.y1 + o;
  const sides: [number, number, number, number][] = [
    [rx0, ry0, rx1, ry0],
    [rx0, ry1, rx1, ry1],
    [rx0, ry0, rx0, ry1],
    [rx1, ry0, rx1, ry1],
  ];
  for (const [x0, y0, x1, y1] of sides) {
    const ex = Math.sign(x1 - x0) * 0.025;
    const ey = Math.sign(y1 - y0) * 0.025;
    out.push(tube(x0 - ex, y0 - ey, top, x1 + ex, y1 + ey, top, 0.025, 10, TEAL, M.TEAL));
    fine.push(tube(x0, y0, low, x1, y1, low, 0.012, 6, TEAL, M.TEAL));
    const len = Math.hypot(x1 - x0, y1 - y0);
    const posts = Math.max(2, Math.round(len / 1.1));
    for (let k = 0; k <= posts; k++) {
      const px = x0 + ((x1 - x0) * k) / posts;
      const py = y0 + ((y1 - y0) * k) / posts;
      out.push(tube(px, py, z + CURB_H, px, py, top, 0.022, 6, TEAL, M.TEAL));
    }
    if (!bars) continue;
    const n = Math.round(len / 0.11);
    for (let k = 1; k < n; k++) {
      const px = x0 + ((x1 - x0) * k) / n;
      const py = y0 + ((y1 - y0) * k) / n;
      fine.push(tube(px, py, low, px, py, top, 0.007, 5, TEAL, M.TEAL));
    }
  }
  // the pod: a round balcony in a corner of the void, its fascia and curb, a terrazzo floor, and the same railing round it
  const p = w.pod;
  const ri = p.r - c;
  out.push(drum(p.x, p.y, p.r, z - SLAB, z + CURB_H, CURB_C, M.PAINT));
  out.push(drum(p.x, p.y, p.r + 0.012, z - SLAB, rb, SKIRT, M.VINYL));
  out.push(drum(p.x, p.y, ri, z, z + CURB_H, CURB_C, M.PAINT, true));
  out.push(colored(disc(p.x, p.y, ri, p.r, z + CURB_H, true), CURB_C, M.PAINT));
  out.push(colored(disc(p.x, p.y, 0, p.r, z - SLAB, false), WHITE, M.PAINT));
  floors.push(disc(p.x, p.y, 0, ri, z, true));
  const pr = p.r - o;
  out.push(hoop(p.x, p.y, top, pr, 0.025, TEAL, M.TEAL));
  fine.push(hoop(p.x, p.y, low, pr, 0.012, TEAL, M.TEAL));
  const around = 2 * Math.PI * pr;
  const posts = Math.round(around / 1.1);
  for (let k = 0; k < posts; k++) {
    const a = (k / posts) * Math.PI * 2;
    const px = p.x + Math.cos(a) * pr;
    const py = p.y + Math.sin(a) * pr;
    out.push(tube(px, py, z + CURB_H, px, py, top, 0.022, 6, TEAL, M.TEAL));
  }
  if (!bars) return;
  const n = Math.round(around / 0.11);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    const bx = p.x + Math.cos(a) * pr;
    const by = p.y + Math.sin(a) * pr;
    fine.push(tube(bx, by, low, bx, by, top, 0.007, 5, TEAL, M.TEAL));
  }
}

/** The walls and posts of a well's cell on another storey (the copies seen through the void), with office fronts on their inner faces. */
function wellCellWalls(seed: number, w: Well, z: number, out: THREE.BufferGeometry[], fine: THREE.BufferGeometry[]) {
  const gx = Math.round(w.cell.x0 / CELL);
  const gy = Math.round(w.cell.y0 / CELL);
  const edges: { axis: "x" | "y"; gx: number; gy: number; nx: number; ny: number }[] = [
    { axis: "y", gx, gy, nx: 1, ny: 0 },
    { axis: "y", gx: gx + 1, gy, nx: -1, ny: 0 },
    { axis: "x", gx, gy, nx: 0, ny: 1 },
    { axis: "x", gx, gy: gy + 1, nx: 0, ny: -1 },
  ];
  const shut = edges.map((e) => edgeKind(seed, e.axis, e.gx, e.gy) !== "open");
  // corners: (gx, gy) west + south, (gx + 1, gy) east + south, (gx, gy + 1) west + north, (gx + 1, gy + 1) east + north
  if (shut[0] || shut[2]) postGeos(gx, gy, z, out);
  if (shut[1] || shut[2]) postGeos(gx + 1, gy, z, out);
  if (shut[0] || shut[3]) postGeos(gx, gy + 1, z, out);
  if (shut[1] || shut[3]) postGeos(gx + 1, gy + 1, z, out);
  for (const e of edges) {
    const s = edgeSeg(seed, e.axis, e.gx, e.gy);
    if (!s) continue;
    wallGeos(s, z, out);
    if (s.kind === "wall") {
      const off = H + 0.01;
      frontGeos({ ax: s.x0 + e.nx * off, ay: s.y0 + e.ny * off, dx: e.axis === "x" ? 1 : 0, dy: e.axis === "y" ? 1 : 0, nx: e.nx, ny: e.ny, glass: [0.9, 4.7], door: [5.5, 6.6] }, z, out, fine);
    }
  }
}

// ---- shared pieces (instanced over every loaded chunk) ----

/** Merges parts into one geometry and frees them. */
function fuse(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** A recessed fluorescent troffer's metal: the frame flush with the ceiling and a louvre grid (local y = ceiling). */
function troffer(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    parts.push(g);
  };
  box(0.64, 0.03, 0.03, 0, -0.015, -0.595);
  box(0.64, 0.03, 0.03, 0, -0.015, 0.595);
  box(0.03, 0.03, 1.16, -0.305, -0.015, 0);
  box(0.03, 0.03, 1.16, 0.305, -0.015, 0);
  box(0.008, 0.024, 1.16, 0, -0.014, 0);
  for (let k = -2; k <= 2; k++) box(0.58, 0.024, 0.008, 0, -0.014, k * 0.23);
  return fuse(parts);
}

/** A square supply diffuser: stepped concentric squares (local y = ceiling). */
function diffuser(): THREE.BufferGeometry {
  return fuse(
    [0.6, 0.46, 0.32, 0.18].map((w, k) => {
      const h = 0.012 * (k + 1);
      const g = new THREE.BoxGeometry(w, h, w);
      g.translate(0, -h / 2, 0);
      return colored(g, k % 2 ? [0.72, 0.72, 0.7] : [0.84, 0.84, 0.82], M.METAL);
    }),
  );
}

/** A smoke detector (local y = ceiling). */
function smoke(): THREE.BufferGeometry {
  const a = new THREE.CylinderGeometry(0.065, 0.065, 0.03, 20);
  a.translate(0, -0.015, 0);
  const b = new THREE.CylinderGeometry(0.045, 0.05, 0.018, 20);
  b.translate(0, -0.039, 0);
  const led = new THREE.BoxGeometry(0.008, 0.004, 0.008);
  led.translate(0.03, -0.032, 0);
  return fuse([colored(a, [0.88, 0.87, 0.84], M.PAINT).toNonIndexed(), colored(b, [0.8, 0.79, 0.76], M.PAINT).toNonIndexed(), colored(led, [0.5, 0.05, 0.04], M.PAINT).toNonIndexed()]);
}

/** A wall extinguisher on its hook (local: x along the wall, y up from the floor, z out of the face). */
function extinguisher(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cyl = (r: number, h: number, x: number, y: number, z: number, c: RGB, m: number, open = false) => {
    const g = new THREE.CylinderGeometry(r, r, h, 18, 1, open);
    g.translate(x, y, z);
    parts.push(colored(g, c, m));
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: RGB, m: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    parts.push(colored(g, c, m));
  };
  const RED: RGB = [0.55, 0.05, 0.04];
  const BLACK: RGB = [0.05, 0.05, 0.05];
  box(0.1, 0.07, 0.02, 0, 1.36, 0.01, [0.2, 0.2, 0.2], M.METAL); // the hook plate and hook
  box(0.03, 0.03, 0.05, 0, 1.34, 0.035, [0.2, 0.2, 0.2], M.METAL);
  cyl(0.075, 0.42, 0, 1.05, 0.1, RED, M.TEAL);
  cyl(0.0765, 0.12, 0, 1.0, 0.1, [0.85, 0.83, 0.76], M.PAINT, true); // the label band
  const dome = new THREE.SphereGeometry(0.075, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.translate(0, 1.26, 0.1);
  parts.push(colored(dome, RED, M.TEAL));
  cyl(0.02, 0.05, 0, 1.31, 0.1, BLACK, M.PAINT);
  box(0.11, 0.012, 0.025, 0.03, 1.345, 0.1, STEEL, M.METAL); // the lever
  const gauge = new THREE.CylinderGeometry(0.016, 0.016, 0.012, 14);
  gauge.rotateX(Math.PI / 2);
  gauge.translate(-0.03, 1.31, 0.13);
  parts.push(colored(gauge, [0.9, 0.9, 0.86], M.METAL));
  const hose = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([new THREE.Vector3(0.02, 1.32, 0.1), new THREE.Vector3(0.09, 1.27, 0.13), new THREE.Vector3(0.1, 1.05, 0.16), new THREE.Vector3(0.085, 0.88, 0.16)]),
    12,
    0.011,
    6,
  );
  parts.push(colored(hose, BLACK, M.VINYL));
  return fuse(parts.map((p) => p.toNonIndexed()));
}

/** A light switch plate (local: x along the wall, y up from the floor, z out of the face). */
function switchPlate(): THREE.BufferGeometry {
  const a = new THREE.BoxGeometry(0.075, 0.12, 0.008);
  a.translate(0, 1.1, 0.004);
  const b = new THREE.BoxGeometry(0.018, 0.03, 0.01);
  b.translate(0, 1.1, 0.012);
  return fuse([colored(a, [0.86, 0.85, 0.8], M.PAINT), colored(b, [0.8, 0.79, 0.74], M.PAINT)]);
}

/** Placement of a shared piece: plan point, height, and its facing (a plan normal; ceiling pieces: 0, 0). */
interface Placed {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
}

interface ChunkDecor {
  diffusers: Placed[];
  smokes: Placed[];
  extinguishers: Placed[];
  switches: Placed[];
  letters: Lettering[];
}

/** Snaps a plan coordinate to the middle of a 60 cm ceiling tile. */
const tileMid = (v: number) => Math.round((v - 0.3) / 0.6) * 0.6 + 0.3;

// ---- the surfaces' shader: baked occlusion and panel light, plus what each part is made of ----

interface OfficeUniforms {
  offMap: { value: THREE.Texture };
  offFrame: { value: THREE.Vector3 };
  offFlicker: { value: THREE.Vector2 };
}
type SurfaceKind = "floor" | "wall" | "ceil";

/**
 * Patches a standard material to sample the baked plan map. Floors read it at their own spot; walls (and anything on
 * them) a little out from their face, darkened toward the floor and under the ceiling; ceilings get the occlusion and a
 * little of the light. `parts`: the geometry has `_m` (paint, metal, glass, teal, vinyl). Light is added as emission,
 * times the surface's own colour, so it is darkened by the occlusion like everything else.
 */
function styleOffice(m: THREE.MeshStandardMaterial, kind: SurfaceKind, u: OfficeUniforms, parts: boolean) {
  const push = kind === "wall" ? 0.3 : 0;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vOW;\nvarying vec3 vON;${parts ? "\nattribute float _m;\nvarying float vM;" : ""}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
mat4 offM = modelMatrix;
#ifdef USE_INSTANCING
offM = modelMatrix * instanceMatrix;
#endif
vOW = (offM * vec4(position, 1.0)).xyz;
vON = normalize(mat3(offM) * objectNormal);${parts ? "\nvM = _m;" : ""}`,
      );
    const decl = /* glsl */ `
uniform sampler2D offMap;
uniform vec3 offFrame;
uniform vec2 offFlicker;
varying vec3 vOW;
varying vec3 vON;
${parts ? "varying float vM;" : ""}
float offH; vec4 offB; float offL;`;
    const shade =
      kind === "floor"
        ? "diffuseColor.rgb *= mix(0.3, 1.0, offB.r);"
        : kind === "ceil"
          ? "diffuseColor.rgb *= mix(0.45, 1.0, offB.r);"
          : `diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(0.08, 0.46, offB.r)) * mix(0.62, 1.0, smoothstep(0.0, 0.9, offH)) * mix(0.72, 1.0, smoothstep(${HEIGHT.toFixed(1)}, ${(HEIGHT - 0.5).toFixed(1)}, offH));`;
    // the glass: blinds behind it, a slat every 4.5 cm
    const blinds = parts ? "if (abs(vM - 2.0) < 0.5) { float s = fract(offH / 0.045); diffuseColor.rgb *= 0.72 + 0.34 * smoothstep(0.1, 0.3, s) * smoothstep(0.95, 0.7, s); }" : "";
    const color = /* glsl */ `
offH = mod(vOW.y + 0.001, ${STOREY.toFixed(2)});
vec2 offP = vec2(vOW.x, -vOW.z) + vec2(vON.x, -vON.z) * ${push.toFixed(2)};
offB = texture2D(offMap, (offP - offFrame.xy) / offFrame.z);
offL = (offB.g + offB.b * offFlicker.x + offB.a * offFlicker.y) * ${BAKE.LIGHT_SCALE.toFixed(1)};
${shade}
${blinds}`;
    // walls: brighter toward the panels, nothing above the ceiling, nothing on faces turned down (the panels light from above)
    const lightK =
      kind === "floor" ? "0.75" : kind === "ceil" ? "0.3" : `0.62 * (0.5 + 0.5 * smoothstep(0.0, 2.4, offH)) * step(offH, ${(HEIGHT + 0.12).toFixed(2)}) * (1.0 - smoothstep(0.3, 0.7, -vON.y))`;
    let f = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${decl}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${color}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.9, 0.96, 1.0) * offL * ${lightK};`);
    if (parts)
      f = f
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
if (vM > 0.5 && vM < 1.5) roughnessFactor = 0.38;
else if (vM > 1.5 && vM < 2.5) roughnessFactor = 0.12;
else if (vM > 2.5 && vM < 3.5) roughnessFactor = 0.4;
else if (vM > 3.5) roughnessFactor = 0.62;`,
        )
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nif (vM > 0.5 && vM < 1.5) metalnessFactor = 0.35;");
    shader.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `offices-${kind}${parts ? "-parts" : ""}`;
}

export interface OfficesView {
  group: THREE.Group;
  /** Builds the chunks within `OFFICES.LOAD` of the plan point (nearest first, at most `budget` this call) and drops those past `OFFICES.DROP`. */
  stream(x: number, y: number, budget?: number): void;
  /** Flicker of the panels; `seconds` is any steadily increasing clock. */
  update(seconds: number): void;
  /** Puts the exit door (frame onto darkness, lit SALIDA sign) on a wall face, or hides it. */
  setExit(spot: ExitSpot | null): void;
  /** How many chunks are built now (stats, tests). */
  readonly loaded: number;
  /** Whether a chunk is built now (what stands in it is drawn only then: the security office's copy). */
  built(cx: number, cy: number): boolean;
  dispose(): void;
}

export function createOfficesView(world: OfficeWorld): OfficesView {
  const group = new THREE.Group();
  group.name = "offices";

  // the baked map around the player: (2 LOAD + 1)^2 chunk tiles, recomposed when the player changes chunk or chunks come and go
  const SPAN = 2 * OFFICES.LOAD + 1;
  const W = SPAN * TILE;
  const mapData = new Uint8Array(W * W * 4);
  const mapTex = new THREE.DataTexture(mapData, W, W, THREE.RGBAFormat);
  mapTex.magFilter = THREE.LinearFilter;
  mapTex.minFilter = THREE.LinearFilter;
  mapTex.wrapS = mapTex.wrapT = THREE.ClampToEdgeWrapping;
  mapTex.colorSpace = THREE.NoColorSpace;
  const uniforms: OfficeUniforms = { offMap: { value: mapTex }, offFrame: { value: new THREE.Vector3(0, 0, W / BAKE.RES) }, offFlicker: { value: new THREE.Vector2(1, 1) } };
  let mapAt = "";

  const mainMat = new THREE.MeshStandardMaterial({ map: paint(), vertexColors: true, roughness: 0.85 });
  const floorMat = new THREE.MeshStandardMaterial({ map: terrazzo(), roughness: 0.42, color: 0xd8d2c4 });
  const ceilMat = new THREE.MeshStandardMaterial({ map: acoustic(), roughness: 0.95, color: 0xb8b8b4 });
  const fineMat = mainMat.clone(); // the same look, its own name (the frame bench's breakdown counts by material name)
  styleOffice(mainMat, "wall", uniforms, true);
  styleOffice(fineMat, "wall", uniforms, true);
  styleOffice(floorMat, "floor", uniforms, false);
  styleOffice(ceilMat, "ceil", uniforms, false);
  mainMat.name = "office_walls";
  fineMat.name = "office_small_parts";
  floorMat.name = "office_floor";
  ceilMat.name = "office_ceiling";
  const chunks = new Map<string, { group: THREE.Group; data: OfficeChunk; geos: THREE.BufferGeometry[]; tile: BakedTile; decor: ChunkDecor; fine: THREE.Mesh | null }>();
  /** Chunks this close (Chebyshev) to the player's get their small parts, fittings and plates drawn. */
  const NEAR = 1;
  let at: [number, number] = [0, 0];
  const near = (c: OfficeChunk) => Math.max(Math.abs(c.cx - at[0]), Math.abs(c.cy - at[1])) <= NEAR;

  const build = (cx: number, cy: number) => {
    const data = world.chunk(cx, cy);
    const g = new THREE.Group();
    const main: THREE.BufferGeometry[] = [];
    const fine: THREE.BufferGeometry[] = []; // small parts, drawn only near the player
    const floors: THREE.BufferGeometry[] = [];
    const ceils: THREE.BufferGeometry[] = [];
    const decor: ChunkDecor = { diffusers: [], smokes: [], extinguishers: [], switches: [], letters: [] };
    for (const s of data.segs) wallGeos(s, 0, main);
    // the elevator dock's shaft (plaster slabs round the car, on a skirting)
    data.shaft.forEach((r, k) => {
      main.push(rectBlock(r, 0, HEIGHT, WHITE));
      const x0 = k ? r.x0 + SK : r.x0 - SK; // (the sides' skirting stops at the back's)
      main.push(rectBlock({ x0, x1: r.x1, y0: r.y0 - SK, y1: r.y1 + SK }, 0, SKH, SKIRT, M.VINYL));
    });
    // the posts at the grid points this chunk owns (its south-west corner and the inside ones, like its edges)
    for (let j = 0; j < OFFICES.GRID; j++)
      for (let i = 0; i < OFFICES.GRID; i++) {
        const gx = cx * OFFICES.GRID + i;
        const gy = cy * OFFICES.GRID + j;
        if (postAt(world.seed, gx, gy)) postGeos(gx, gy, 0, main);
      }
    for (const f of data.fronts) frontGeos(f, 0, main, fine, decor.letters, Math.floor(hh(f.ax, f.ay, 3) * 62));
    // extinguishers on some bare wall faces (near an end: the exit door takes the middle), switches beside doorways
    const taken = new Set([...data.fronts.map((f) => f.face), ...data.roomFaces]); // (a room that can hold the security office's copy stays bare)
    for (const s of data.segs)
      for (const side of [1, -1]) {
        const nx = s.axis === "y" ? side : 0;
        const ny = s.axis === "x" ? side : 0;
        const fx = s.x0 + nx * H;
        const fy = s.y0 + ny * H;
        const dx = s.axis === "x" ? 1 : 0;
        const dy = s.axis === "y" ? 1 : 0;
        if (s.kind === "wall" && !taken.has(faceKey(s, side)) && hh(s.x0, s.y0, side + 11) < 0.3) {
          const a = hh(s.x0, s.y0, side + 13) < 0.5 ? 1.1 : CELL - 1.1;
          decor.extinguishers.push({ x: fx + dx * a, y: fy + dy * a, z: 0, nx, ny });
          decor.letters.push({ x: fx + dx * a + nx * 0.006, y: fy + dy * a + ny * 0.006, z: 1.72, nx, ny, w: 0.3, h: 0.075, cell: EXT_SIGN });
        }
        if (s.kind === "door" && s.gap) {
          const a = s.gap[0] - CW - 0.16;
          decor.switches.push({ x: fx + dx * a, y: fy + dy * a, z: 0, nx, ny });
        }
      }
    const square = { x0: cx * OFFICES.CHUNK, x1: (cx + 1) * OFFICES.CHUNK, y0: cy * OFFICES.CHUNK, y1: (cy + 1) * OFFICES.CHUNK };
    floors.push(flat(square, data.wells.map((w) => curbed(w.hole)), 0, true));
    ceils.push(flat(square, data.wells.map((w) => curbed(w.hole)), HEIGHT, false));
    for (const w of data.wells)
      for (let k = -STACK; k <= STACK; k++) {
        const z = k * STOREY;
        wellRingGeos(w, z, Math.abs(k) <= BARS_NEAR, main, fine, floors);
        if (k === 0) continue;
        wellCellWalls(world.seed, w, z, main, fine);
        floors.push(flat(w.cell, [curbed(w.hole)], z, true));
        ceils.push(flat(w.cell, [curbed(w.hole)], z + HEIGHT, false));
      }
    // ceiling fittings: per cell a smoke detector and supply diffusers, clear of the panels (on every storey a well shows)
    for (let j = 0; j < OFFICES.GRID; j++)
      for (let i = 0; i < OFFICES.GRID; i++) {
        const gx = cx * OFFICES.GRID + i;
        const gy = cy * OFFICES.GRID + j;
        const mx = gx * CELL + CELL / 2;
        const my = gy * CELL + CELL / 2;
        const well = data.wells.some((w) => w.cell.x0 === gx * CELL && w.cell.y0 === gy * CELL);
        const off = (CELL + OFFICES.VOID) / 4; // the walkway's middle beside a void
        for (let k = well ? -STACK : 0; k <= (well ? STACK : 0); k++) {
          const z = k * STOREY + HEIGHT;
          decor.smokes.push({ x: tileMid(mx), y: tileMid(well ? my + off : my), z, nx: 0, ny: 0 });
          if (well) decor.diffusers.push({ x: tileMid(mx), y: tileMid(my - off), z, nx: 0, ny: 0 });
          else for (const sy of [-2.4, 2.4]) decor.diffusers.push({ x: tileMid(mx), y: tileMid(my + sy), z, nx: 0, ny: 0 });
        }
      }
    // the stray escalators (offices-escalator.ts): with the walls, their small parts with the others; no fitting where one goes through the ceiling
    for (const e of data.escalators) {
      const { main: em, fine: ef } = strayEscalatorGeos(e);
      main.push(em);
      fine.push(ef);
      const inArea = (p: Placed) => p.x > e.area.x0 && p.x < e.area.x1 && p.y > e.area.y0 && p.y < e.area.y1;
      decor.diffusers = decor.diffusers.filter((p) => !inArea(p));
      decor.smokes = decor.smokes.filter((p) => !inArea(p));
    }
    const geos: THREE.BufferGeometry[] = [];
    const add = (list: THREE.BufferGeometry[], mat: THREE.Material) => {
      const merged = list.length ? mergeGeometries(list, false) : null;
      list.forEach((l) => l.dispose());
      if (!merged) return null;
      merged.computeBoundingSphere();
      geos.push(merged);
      const mesh = new THREE.Mesh(merged, mat);
      g.add(mesh);
      return mesh;
    };
    add(main, mainMat);
    const fineMesh = add(fine, fineMat);
    add(floors, floorMat);
    add(ceils, ceilMat);
    group.add(g);
    chunks.set(`${cx},${cy}`, { group: g, data, geos, tile: bakeChunk(world.seed, cx, cy), decor, fine: fineMesh });
  };

  /** Lays the baked tiles of the chunks around (pcx, pcy) into the map (no tile yet: open and unlit). */
  const compose = (pcx: number, pcy: number) => {
    const bx = pcx - OFFICES.LOAD;
    const by = pcy - OFFICES.LOAD;
    for (let sy = 0; sy < SPAN; sy++)
      for (let sx = 0; sx < SPAN; sx++) {
        const t = chunks.get(`${bx + sx},${by + sy}`)?.tile;
        for (let j = 0; j < TILE; j++) {
          const row = ((sy * TILE + j) * W + sx * TILE) * 4;
          if (t) mapData.set(t.data.subarray(j * TILE * 4, (j + 1) * TILE * 4), row);
          else
            for (let i = 0; i < TILE; i++) {
              mapData[row + i * 4] = 255;
              mapData[row + i * 4 + 1] = mapData[row + i * 4 + 2] = mapData[row + i * 4 + 3] = 0;
            }
        }
      }
    uniforms.offFrame.value.set(bx * OFFICES.CHUNK, by * OFFICES.CHUNK, W / BAKE.RES);
    mapTex.needsUpdate = true;
  };

  // the shared pieces, for every loaded chunk: rebuilt when the set of chunks changes
  const CAP = 2400;
  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, cap = CAP) => {
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.count = 0;
    m.frustumCulled = false; // the bounds change as chunks come and go
    group.add(m);
    return m;
  };
  const diffuserGeo = new THREE.PlaneGeometry(0.58, 1.18);
  diffuserGeo.rotateX(Math.PI / 2); // facing down
  diffuserGeo.translate(0, -0.006, 0);
  const lit = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 2.4, 2.5) });
  const panels = {
    frame: instanced(troffer(), new THREE.MeshStandardMaterial({ color: 0xc9c9c4, roughness: 0.4, metalness: 0.3, name: "office_troffers" })),
    steady: instanced(diffuserGeo, lit()),
    dead: instanced(diffuserGeo, new THREE.MeshBasicMaterial({ color: 0x2a2c2e })),
    flicker: [0, 1].map(() => {
      const mat = lit();
      return { mesh: instanced(diffuserGeo, mat), mat };
    }),
  };
  const ceilFitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, name: "office_ceiling_fittings" });
  styleOffice(ceilFitMat, "ceil", uniforms, true);
  const wallFitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, name: "office_wall_fittings" });
  styleOffice(wallFitMat, "wall", uniforms, true);
  const fittings = {
    diffusers: instanced(diffuser(), ceilFitMat),
    smokes: instanced(smoke(), ceilFitMat),
    extinguishers: instanced(extinguisher(), wallFitMat, 600),
    switches: instanced(switchPlate(), wallFitMat, 1200),
  };
  const lettersMat = new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.45, metalness: 0.25, name: "office_plates" });
  styleOffice(lettersMat, "wall", uniforms, false);
  const letters = new THREE.Mesh(new THREE.BufferGeometry(), lettersMat);
  letters.frustumCulled = false;
  group.add(letters);

  const m4 = new THREE.Matrix4();
  const placeLights = (mesh: THREE.InstancedMesh, list: OfficeLight[]) => {
    mesh.count = Math.min(mesh.instanceMatrix.count, list.length);
    for (let k = 0; k < mesh.count; k++) {
      const p = panelSpot(list[k].x, list[k].y);
      mesh.setMatrixAt(k, m4.makeTranslation(p.x, list[k].storey * STOREY + HEIGHT, -p.y));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = mesh.count > 0;
  };
  const placeFits = (mesh: THREE.InstancedMesh, list: Placed[]) => {
    mesh.count = Math.min(mesh.instanceMatrix.count, list.length);
    for (let k = 0; k < mesh.count; k++) {
      const p = list[k];
      m4.makeRotationY(p.nx || p.ny ? Math.atan2(p.nx, -p.ny) : 0).setPosition(p.x, p.z, -p.y); // local +z onto the plan normal
      mesh.setMatrixAt(k, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = mesh.count > 0;
  };
  const writeLetters = (list: Lettering[]) => {
    const pos = new Float32Array(list.length * 12);
    const nor = new Float32Array(list.length * 12);
    const uv = new Float32Array(list.length * 8);
    const idx: number[] = [];
    list.forEach((l, k) => {
      // seen from the front (looking along -n), right is (-ny, 0, -nx) in three.js terms and up is +y
      const rx = -l.ny;
      const rz = -l.nx;
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].forEach(([sr, su], c) => {
        pos.set([l.x + (rx * sr * l.w) / 2, l.z + (su * l.h) / 2, -l.y + (rz * sr * l.w) / 2], (k * 4 + c) * 3);
        nor.set([l.nx, 0, -l.ny], (k * 4 + c) * 3);
      });
      const u0 = (l.cell % ATLAS) / ATLAS;
      const u1 = u0 + 1 / ATLAS;
      const vT = 1 - Math.floor(l.cell / ATLAS) / ATLAS;
      const vB = vT - 1 / ATLAS;
      uv.set([u0, vB, u1, vB, u1, vT, u0, vT], k * 8);
      const b = k * 4;
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    letters.geometry.dispose();
    letters.geometry = geo;
  };

  const relight = () => {
    const all = [...chunks.values()];
    const lights = all.flatMap((c) => c.data.lights);
    const close = all.filter((c) => near(c.data));
    for (const c of all) if (c.fine) c.fine.visible = near(c.data);
    placeLights(panels.frame, close.flatMap((c) => c.data.lights));
    placeLights(panels.steady, lights.filter((l) => l.state === "on"));
    placeLights(panels.dead, lights.filter((l) => l.state === "dead"));
    const fl = lights.filter((l) => l.state === "flicker");
    panels.flicker.forEach((f, k) => placeLights(f.mesh, fl.filter((l) => flickerGroup(panelSpot(l.x, l.y).x, panelSpot(l.x, l.y).y) === k)));
    placeFits(fittings.diffusers, close.flatMap((c) => c.decor.diffusers));
    placeFits(fittings.smokes, close.flatMap((c) => c.decor.smokes));
    placeFits(fittings.extinguishers, close.flatMap((c) => c.decor.extinguishers));
    placeFits(fittings.switches, close.flatMap((c) => c.decor.switches));
    writeLetters(close.flatMap((c) => c.decor.letters));
  };

  const drop = (key: string) => {
    const c = chunks.get(key);
    if (!c) return;
    c.geos.forEach((g) => g.dispose());
    c.group.removeFromParent();
    chunks.delete(key);
  };

  // the exit door: built once, moved to wherever the mall puts it. Local frame: x along the wall, y up, z out of the face.
  const exitDoor = new THREE.Group();
  exitDoor.name = "offices-exit";
  exitDoor.visible = false;
  const exitOwn: { dispose(): void }[] = [];
  {
    const { W: DW, H: DH } = EXIT_DOOR;
    // the dark opening stands in front of the skirting (which runs on behind it)
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(DW - 0.04, DH - 0.02), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    dark.position.set(0, (DH - 0.02) / 2, 0.02);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3c4146, roughness: 0.5, metalness: 0.5 });
    const jamb = new THREE.BoxGeometry(0.07, DH + 0.07, 0.1);
    const head = new THREE.BoxGeometry(DW + 0.14, 0.07, 0.1);
    const left = new THREE.Mesh(jamb, frameMat);
    left.position.set(-DW / 2 - 0.035, (DH + 0.07) / 2, 0.05);
    const right = new THREE.Mesh(jamb, frameMat);
    right.position.set(DW / 2 + 0.035, (DH + 0.07) / 2, 0.05);
    const top = new THREE.Mesh(head, frameMat);
    top.position.set(0, DH + 0.035, 0.05);
    // the sign: white SALIDA on green, lit (unfogged, bright enough to bloom), so it shows down a corridor
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 160;
    const g = c.getContext("2d")!;
    g.fillStyle = "#0e7a3c";
    g.fillRect(0, 0, 512, 160);
    g.strokeStyle = "#e9f5ec";
    g.lineWidth = 8;
    g.strokeRect(10, 10, 492, 140);
    g.fillStyle = "#f2fbf4";
    g.font = "bold 96px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("SALIDA", 256, 86);
    const signTex = new THREE.CanvasTexture(c);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: new THREE.Color(1.7, 1.7, 1.7), fog: false });
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.225, 0.06), [frameMat, frameMat, frameMat, frameMat, signMat, frameMat]);
    signBox.position.set(0, DH + 0.3, 0.06);
    const glowMat = new THREE.MeshBasicMaterial({ map: poolTexture(), color: 0x2bd36a, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, 0.014, 0.9);
    exitDoor.add(dark, left, right, top, signBox, glow);
    exitOwn.push(dark.geometry, dark.material as THREE.Material, frameMat, jamb, head, signTex, signMat, signBox.geometry, glowMat, glow.geometry);
  }
  group.add(exitDoor);

  const flickerLevel = (t: number, phase: number) => {
    const a = Math.sin(t * 23 + phase) * Math.sin(t * 7.3 + phase * 1.7);
    const blink = Math.sin(t * 0.9 + phase) > 0.93 ? 0.05 : 1;
    return a > 0.55 ? 0.15 : blink;
  };

  return {
    group,
    stream(x, y, budget = Infinity) {
      const [pcx, pcy] = chunkAt(x, y);
      let changed = false;
      at = [pcx, pcy];
      for (const [key, c] of chunks)
        if (Math.max(Math.abs(c.data.cx - pcx), Math.abs(c.data.cy - pcy)) > OFFICES.DROP) {
          drop(key);
          changed = true;
        }
      const want: [number, number, number][] = [];
      for (let j = -OFFICES.LOAD; j <= OFFICES.LOAD; j++)
        for (let i = -OFFICES.LOAD; i <= OFFICES.LOAD; i++) if (!chunks.has(`${pcx + i},${pcy + j}`)) want.push([pcx + i, pcy + j, Math.max(Math.abs(i), Math.abs(j))]);
      want.sort((a, b) => a[2] - b[2]);
      for (const [cx, cy] of want.slice(0, budget)) {
        build(cx, cy);
        changed = true;
      }
      const key = `${pcx},${pcy}`;
      if (changed || key !== mapAt) {
        at = [pcx, pcy];
        relight();
        compose(pcx, pcy);
        mapAt = key;
      }
    },
    setExit(spot) {
      exitDoor.visible = !!spot;
      if (!spot) return;
      exitDoor.position.set(spot.x, 0, -spot.y);
      exitDoor.rotation.y = Math.atan2(spot.nx, -spot.ny); // local +z (out of the face) onto the plan normal (x, -y)
    },
    update(seconds) {
      panels.flicker.forEach((f, k) => {
        const v = flickerLevel(seconds, k * 2.7);
        f.mat.color.setRGB(2.3 * v, 2.4 * v, 2.5 * v);
        if (k === 0) uniforms.offFlicker.value.x = v;
        else uniforms.offFlicker.value.y = v;
      });
    },
    get loaded() {
      return chunks.size;
    },
    built(cx, cy) {
      return chunks.has(`${cx},${cy}`);
    },
    dispose() {
      for (const key of [...chunks.keys()]) drop(key);
      exitOwn.forEach((d) => d.dispose());
      [mainMat, fineMat, floorMat, ceilMat, mapTex, lettersMat, letters.geometry].forEach((d) => d.dispose());
      const geos = new Set<THREE.BufferGeometry>();
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) {
          (o.material as THREE.Material).dispose();
          geos.add(o.geometry);
        }
      });
      geos.forEach((g) => g.dispose());
      group.removeFromParent();
    },
  };
}
