import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { EXIT_DOOR, OFFICES, chunkAt, doorGap, edgeKind, segBoxes, type ExitSpot, type OfficeChunk, type OfficeLight, type OfficeWorld, type Rect, type Seg, type Well } from "./offices-gen";

// Draws the office level (offices-gen.ts) around the player, chunk by chunk: white painted walls with a dark skirting,
// office fronts (frosted glass and a door, decor only), beige terrazzo floor, a ceiling of acoustic tiles, and in the light
// wells the photo's stacked galleries: slab edges, teal railings and a round pod on every storey above and below, fading
// into the dark. Fluorescent panels (on, flickering or dead) and their pools of light are instanced across all loaded
// chunks. Per chunk: one mesh for walls and decor (vertex colours over one paint texture), one for the floor, one for the
// ceiling. Placeholder shapes and colours, to be judged by playing. Plan (x, y) becomes three.js (x, -y) with y up.

const { CELL, HEIGHT, STOREY, WALL, STACK, RAIL } = OFFICES;
const SLAB = STOREY - HEIGHT;

type RGB = [number, number, number];
const WHITE: RGB = [0.93, 0.92, 0.89];
const SKIRT: RGB = [0.24, 0.25, 0.26];
const TEAL: RGB = [0.16, 0.4, 0.38];
const FRAME: RGB = [0.3, 0.32, 0.34];
const GLASS: RGB = [0.5, 0.58, 0.6];
const DOOR: RGB = [0.27, 0.3, 0.34];

/** One canvas texture per look, drawn once and shared. */
const textures = new Map<string, THREE.Texture>();
function texture(name: string, draw: (g: CanvasRenderingContext2D, n: number) => void, n = 512): THREE.Texture {
  let t = textures.get(name);
  if (!t) {
    const c = document.createElement("canvas");
    c.width = c.height = n;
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

/** Old white paint: faint mottling and scuffs (2 m square). */
const paint = () =>
  texture("paint", (g, n) => {
    g.fillStyle = "rgb(236,234,228)";
    g.fillRect(0, 0, n, n);
    speckle(g, n, 5000, [228, 226, 220], 30, 0.25, 3);
    for (let i = 0; i < 18; i++) {
      // grime and old marks
      const x = Math.random() * n;
      const y = Math.random() * n;
      const r = 20 + Math.random() * 60;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, "rgba(120,112,98,0.12)");
      grad.addColorStop(1, "rgba(120,112,98,0)");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });

/** Beige terrazzo in 60 cm tiles, 4 x 4 per texture (2.4 m). */
const terrazzo = () =>
  texture("terrazzo", (g, n) => {
    g.fillStyle = "rgb(204,194,176)";
    g.fillRect(0, 0, n, n);
    speckle(g, n, 9000, [150, 138, 118], 70, 0.55, 2.5);
    speckle(g, n, 3000, [240, 236, 226], 20, 0.6, 2);
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * n;
      const y = Math.random() * n;
      const r = 30 + Math.random() * 70;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, "rgba(70,62,50,0.16)");
      grad.addColorStop(1, "rgba(70,62,50,0)");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.strokeStyle = "rgba(110,100,84,0.9)";
    g.lineWidth = 3;
    for (let k = 0; k <= 4; k++) {
      g.beginPath();
      g.moveTo((k * n) / 4, 0);
      g.lineTo((k * n) / 4, n);
      g.moveTo(0, (k * n) / 4);
      g.lineTo(n, (k * n) / 4);
      g.stroke();
    }
  });

/** Acoustic ceiling tiles, 60 cm, in a light grid (2.4 m). */
const acoustic = () =>
  texture("acoustic", (g, n) => {
    g.fillStyle = "rgb(206,205,200)";
    g.fillRect(0, 0, n, n);
    speckle(g, n, 7000, [170, 168, 162], 40, 0.5, 1.5);
    for (let i = 0; i < 6; i++) {
      // water stains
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
    g.fillStyle = "rgb(150,150,148)";
    for (let k = 0; k <= 4; k++) {
      g.fillRect((k * n) / 4 - 3, 0, 6, n);
      g.fillRect(0, (k * n) / 4 - 3, n, 6);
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

/** A box in plan terms (x0..x1, y0..y1, from height z0 to z1), coloured, with its texture scaled to 2 m per repeat. */
function block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: RGB): THREE.BufferGeometry {
  const sx = Math.max(1e-3, x1 - x0);
  const sy = Math.max(1e-3, z1 - z0);
  const sz = Math.max(1e-3, y1 - y0);
  const g = new THREE.BoxGeometry(sx, sy, sz);
  // the default UVs run 0 to 1 on every face: scale each face by its size (faces: +x, -x, +y, -y, +z, -z, 4 vertices each)
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const sizes: [number, number][] = [
    [sz, sy],
    [sz, sy],
    [sx, sz],
    [sx, sz],
    [sx, sy],
    [sx, sy],
  ];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, (uv.getX(f * 4 + k) * sizes[f][0]) / 2, (uv.getY(f * 4 + k) * sizes[f][1]) / 2);
  g.translate((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);
  return colored(g, color);
}

function colored(g: THREE.BufferGeometry, c: RGB): THREE.BufferGeometry {
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) a.set(c, k * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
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

/** A wall edge as walls (whole or around a doorway, with the lintel over it), a dark skirting on both faces, from height z0. */
function wallGeos(s: Seg, z0: number, out: THREE.BufferGeometry[]) {
  for (const b of segBoxes(s)) {
    out.push(block(b.x0, b.x1, b.y0, b.y1, z0, z0 + HEIGHT, WHITE));
    // the skirting: a little proud of both faces
    if (s.axis === "y") out.push(block(b.x0 - 0.015, b.x1 + 0.015, b.y0, b.y1, z0, z0 + 0.1, SKIRT));
    else out.push(block(b.x0, b.x1, b.y0 - 0.015, b.y1 + 0.015, z0, z0 + 0.1, SKIRT));
  }
  if (s.kind === "door" && s.gap) {
    const h = WALL / 2;
    const [a, b] = s.gap;
    if (s.axis === "y") out.push(block(s.x0 - h, s.x0 + h, s.y0 + a, s.y0 + b, z0 + OFFICES.DOOR_H, z0 + HEIGHT, WHITE));
    else out.push(block(s.x0 + a, s.x0 + b, s.y0 - h, s.y0 + h, z0 + OFFICES.DOOR_H, z0 + HEIGHT, WHITE));
  }
}

/** An office front on a wall face: a framed frosted window band and a door beside it, from height z0. */
function frontGeos(f: { ax: number; ay: number; dx: number; dy: number; nx: number; ny: number; glass: [number, number]; door: [number, number] }, z0: number, out: THREE.BufferGeometry[]) {
  // a panel on the face from `a` to `b` along it, `h0` to `h1` high, `t` thick (out from the face)
  const panel = (a: number, b: number, h0: number, h1: number, t: number, c: RGB) => {
    const p0x = f.ax + f.dx * a;
    const p0y = f.ay + f.dy * a;
    const p1x = f.ax + f.dx * b + f.nx * t;
    const p1y = f.ay + f.dy * b + f.ny * t;
    out.push(block(Math.min(p0x, p1x), Math.max(p0x, p1x), Math.min(p0y, p1y), Math.max(p0y, p1y), z0 + h0, z0 + h1, c));
  };
  const [g0, g1] = f.glass;
  panel(g0, g1, 0.95, 2.45, 0.025, GLASS);
  panel(g0 - 0.05, g1 + 0.05, 0.9, 0.95, 0.05, FRAME); // sill
  panel(g0 - 0.05, g1 + 0.05, 2.45, 2.5, 0.05, FRAME); // head
  panel(g0 - 0.05, g0, 0.95, 2.45, 0.05, FRAME);
  panel(g1, g1 + 0.05, 0.95, 2.45, 0.05, FRAME);
  for (let m = g0 + 1.25; m < g1 - 0.3; m += 1.25) panel(m - 0.025, m + 0.025, 0.95, 2.45, 0.045, FRAME); // mullions
  const [d0, d1] = f.door;
  panel(d0, d1, 0, 2.1, 0.035, DOOR);
  panel(d0 - 0.06, d1 + 0.06, 2.1, 2.16, 0.055, FRAME);
  panel(d0 - 0.06, d0, 0, 2.1, 0.055, FRAME);
  panel(d1, d1 + 0.06, 0, 2.1, 0.055, FRAME);
  panel(d1 - 0.2, d1 - 0.08, 1.0, 1.04, 0.08, [0.7, 0.7, 0.68]); // the handle
  panel(d0 + 0.3, d1 - 0.3, 2.22, 2.36, 0.03, [0.82, 0.8, 0.74]); // a blank name plate
}

/** The railings, slab edge and pod of a well on one storey (z is that storey's floor height). */
function wellRingGeos(w: Well, z: number, out: THREE.BufferGeometry[]) {
  const h = w.hole;
  const r = RAIL;
  // the slab edge around the void: white, with a dark band at its foot
  out.push(block(h.x0 - r, h.x1 + r, h.y0 - r, h.y0, z - SLAB, z, WHITE), block(h.x0 - r, h.x1 + r, h.y1, h.y1 + r, z - SLAB, z, WHITE));
  out.push(block(h.x0 - r, h.x0, h.y0, h.y1, z - SLAB, z, WHITE), block(h.x1, h.x1 + r, h.y0, h.y1, z - SLAB, z, WHITE));
  out.push(block(h.x0 - r - 0.01, h.x1 + r + 0.01, h.y0 - r - 0.01, h.y0 + 0.01, z - SLAB, z - SLAB + 0.14, SKIRT));
  out.push(block(h.x0 - r - 0.01, h.x1 + r + 0.01, h.y1 - 0.01, h.y1 + r + 0.01, z - SLAB, z - SLAB + 0.14, SKIRT));
  // teal railing: top, middle and bottom rails, posts every metre or so
  const sides: [number, number, number, number][] = [
    [h.x0 - r, h.x1 + r, h.y0 - r, h.y0],
    [h.x0 - r, h.x1 + r, h.y1, h.y1 + r],
    [h.x0 - r, h.x0, h.y0, h.y1],
    [h.x1, h.x1 + r, h.y0, h.y1],
  ];
  for (const [x0, x1, y0, y1] of sides) {
    for (const [a, b] of [
      [1.0, 1.06],
      [0.55, 0.59],
      [0.1, 0.13],
    ])
      out.push(block(x0, x1, y0, y1, z + a, z + b, TEAL));
    const alongX = x1 - x0 > y1 - y0;
    const len = alongX ? x1 - x0 : y1 - y0;
    const n = Math.max(2, Math.round(len / 1.1));
    for (let k = 0; k <= n; k++) {
      const t = (k / n) * (len - 0.05);
      if (alongX) out.push(block(x0 + t, x0 + t + 0.05, y0, y1, z, z + 1.0, TEAL));
      else out.push(block(x0, x1, y0 + t, y0 + t + 0.05, z, z + 1.0, TEAL));
    }
  }
  // the pod: a round balcony in a corner of the void, its slab edge white, a teal ring for its rail
  const pod = new THREE.CylinderGeometry(w.pod.r, w.pod.r, SLAB, 28);
  pod.translate(w.pod.x, z - SLAB / 2, -w.pod.y);
  out.push(colored(pod, WHITE));
  const band = new THREE.CylinderGeometry(w.pod.r + 0.01, w.pod.r + 0.01, 0.14, 28, 1, true);
  band.translate(w.pod.x, z - SLAB + 0.07, -w.pod.y);
  out.push(colored(band, SKIRT));
  for (const [a, b] of [
    [1.0, 1.06],
    [0.55, 0.59],
  ]) {
    const ring = new THREE.CylinderGeometry(w.pod.r - 0.02, w.pod.r - 0.02, b - a, 28, 1, true);
    ring.translate(w.pod.x, z + (a + b) / 2, -w.pod.y);
    out.push(colored(ring, TEAL));
  }
}

/** The four walls of a well's cell on another storey (the copies seen through the void), with office fronts on their inner faces. */
function wellCellWalls(seed: number, w: Well, z: number, out: THREE.BufferGeometry[]) {
  const gx = Math.round(w.cell.x0 / CELL);
  const gy = Math.round(w.cell.y0 / CELL);
  const edges: { axis: "x" | "y"; gx: number; gy: number; nx: number; ny: number }[] = [
    { axis: "y", gx, gy, nx: 1, ny: 0 },
    { axis: "y", gx: gx + 1, gy, nx: -1, ny: 0 },
    { axis: "x", gx, gy, nx: 0, ny: 1 },
    { axis: "x", gx, gy: gy + 1, nx: 0, ny: -1 },
  ];
  for (const e of edges) {
    const kind = edgeKind(seed, e.axis, e.gx, e.gy);
    if (kind === "open") continue;
    const x0 = e.gx * CELL;
    const y0 = e.gy * CELL;
    const s: Seg = { axis: e.axis, x0, y0, x1: e.axis === "x" ? x0 + CELL : x0, y1: e.axis === "y" ? y0 + CELL : y0, kind, gap: kind === "door" ? doorGap(seed, e.axis, e.gx, e.gy) : undefined };
    wallGeos(s, z, out);
    if (kind === "wall") {
      const off = WALL / 2 + 0.01;
      frontGeos({ ax: x0 + e.nx * off, ay: y0 + e.ny * off, dx: e.axis === "x" ? 1 : 0, dy: e.axis === "y" ? 1 : 0, nx: e.nx, ny: e.ny, glass: [0.9, 4.7], door: [5.5, 6.6] }, z, out);
    }
  }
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
  dispose(): void;
}

export function createOfficesView(world: OfficeWorld): OfficesView {
  const group = new THREE.Group();
  group.name = "offices";
  const mainMat = new THREE.MeshStandardMaterial({ map: paint(), vertexColors: true, roughness: 0.85 });
  const floorMat = new THREE.MeshStandardMaterial({ map: terrazzo(), roughness: 0.55, color: 0xd8d2c4 });
  const ceilMat = new THREE.MeshStandardMaterial({ map: acoustic(), roughness: 0.95, color: 0xb8b8b4 });
  const chunks = new Map<string, { group: THREE.Group; data: OfficeChunk; geos: THREE.BufferGeometry[] }>();

  const build = (cx: number, cy: number) => {
    const data = world.chunk(cx, cy);
    const g = new THREE.Group();
    const main: THREE.BufferGeometry[] = [];
    const floors: THREE.BufferGeometry[] = [];
    const ceils: THREE.BufferGeometry[] = [];
    for (const s of data.segs) wallGeos(s, 0, main);
    for (const f of data.fronts) frontGeos(f, 0, main);
    const square = { x0: cx * OFFICES.CHUNK, x1: (cx + 1) * OFFICES.CHUNK, y0: cy * OFFICES.CHUNK, y1: (cy + 1) * OFFICES.CHUNK };
    const holes = data.wells.map((w) => w.hole);
    floors.push(flat(square, holes, 0, true));
    ceils.push(flat(square, holes, HEIGHT, false));
    for (const w of data.wells)
      for (let k = -STACK; k <= STACK; k++) {
        const z = k * STOREY;
        wellRingGeos(w, z, main);
        if (k === 0) continue;
        wellCellWalls(world.seed, w, z, main);
        floors.push(flat(w.cell, [w.hole], z, true));
        ceils.push(flat(w.cell, [w.hole], z + HEIGHT, false));
      }
    const geos: THREE.BufferGeometry[] = [];
    const add = (list: THREE.BufferGeometry[], mat: THREE.Material) => {
      const merged = mergeGeometries(list, false);
      list.forEach((l) => l.dispose());
      if (!merged) return;
      merged.computeBoundingSphere();
      geos.push(merged);
      g.add(new THREE.Mesh(merged, mat));
    };
    add(main, mainMat);
    add(floors, floorMat);
    add(ceils, ceilMat);
    group.add(g);
    chunks.set(`${cx},${cy}`, { group: g, data, geos });
  };

  // fluorescent panels and their pools, for every loaded chunk: rebuilt when the set of chunks changes
  const CAP = 2400;
  const panelGeo = new THREE.BoxGeometry(0.6, 0.04, 1.2);
  const poolGeo = new THREE.PlaneGeometry(4.6, 4.6);
  poolGeo.rotateX(-Math.PI / 2);
  const poolTex = poolTexture();
  const lit = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 2.4, 2.5) });
  const poolMat = () => new THREE.MeshBasicMaterial({ map: poolTex, color: 0xe6eeff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, order = 0) => {
    const m = new THREE.InstancedMesh(geo, mat, CAP);
    m.count = 0;
    m.renderOrder = order;
    m.frustumCulled = false; // the bounds change as chunks come and go
    group.add(m);
    return m;
  };
  const steady = { panel: instanced(panelGeo, lit()), pool: instanced(poolGeo, poolMat(), 1) };
  const dead = instanced(panelGeo, new THREE.MeshBasicMaterial({ color: 0x2a2c2e }));
  const flicker = [0, 1, 2].map((k) => {
    const panelMat = lit();
    const pool = poolMat();
    return { panel: instanced(panelGeo, panelMat), pool: instanced(poolGeo, pool, 1), panelMat, poolMatRef: pool, phase: k * 2.7 };
  });
  const m4 = new THREE.Matrix4();
  const place = (mesh: THREE.InstancedMesh, list: OfficeLight[], height: number) => {
    mesh.count = Math.min(CAP, list.length);
    for (let k = 0; k < mesh.count; k++) mesh.setMatrixAt(k, m4.makeTranslation(list[k].x, list[k].storey * STOREY + height, -list[k].y));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = mesh.count > 0;
  };
  const relight = () => {
    const all = [...chunks.values()].flatMap((c) => c.data.lights);
    const on = all.filter((l) => l.state === "on");
    place(steady.panel, on, HEIGHT - 0.02);
    place(steady.pool, on, 0.012);
    place(dead, all.filter((l) => l.state === "dead"), HEIGHT - 0.02);
    const fl = all.filter((l) => l.state === "flicker");
    flicker.forEach((f, k) => {
      const list = fl.filter((_, i) => i % 3 === k);
      place(f.panel, list, HEIGHT - 0.02);
      place(f.pool, list, 0.012);
    });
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
    const { W, H } = EXIT_DOOR;
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.04, H - 0.02), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    dark.position.set(0, (H - 0.02) / 2, 0.012);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3c4146, roughness: 0.5, metalness: 0.5 });
    const jamb = new THREE.BoxGeometry(0.07, H + 0.07, 0.1);
    const head = new THREE.BoxGeometry(W + 0.14, 0.07, 0.1);
    const left = new THREE.Mesh(jamb, frameMat);
    left.position.set(-W / 2 - 0.035, (H + 0.07) / 2, 0.05);
    const right = new THREE.Mesh(jamb, frameMat);
    right.position.set(W / 2 + 0.035, (H + 0.07) / 2, 0.05);
    const top = new THREE.Mesh(head, frameMat);
    top.position.set(0, H + 0.035, 0.05);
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
    signBox.position.set(0, H + 0.3, 0.06);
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
      if (changed) relight();
    },
    setExit(spot) {
      exitDoor.visible = !!spot;
      if (!spot) return;
      exitDoor.position.set(spot.x, 0, -spot.y);
      exitDoor.rotation.y = Math.atan2(spot.nx, -spot.ny); // local +z (out of the face) onto the plan normal (x, -y)
    },
    update(seconds) {
      for (const f of flicker) {
        const k = flickerLevel(seconds, f.phase);
        f.panelMat.color.setRGB(2.3 * k, 2.4 * k, 2.5 * k);
        f.poolMatRef.opacity = 0.3 * k;
      }
    },
    get loaded() {
      return chunks.size;
    },
    dispose() {
      for (const key of [...chunks.keys()]) drop(key);
      exitOwn.forEach((d) => d.dispose());
      [mainMat, floorMat, ceilMat, panelGeo, poolGeo].forEach((d) => d.dispose());
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) (o.material as THREE.Material).dispose();
      });
      group.removeFromParent();
    },
  };
}
