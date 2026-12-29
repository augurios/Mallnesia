// Bakes the night's light: public/models/light.png (see src/engine/night-light.ts for what is in it). Run: npm run light
// (part of `npm run assets`, after `npm run props`: the placed kit pieces cast shadows).
//
// Per texel of floor (walkable cells and the atriums' voids, on each floor), rays go up over the hemisphere, cosine-
// weighted; a ray whose first hit is the pyramids' glazing brings the sky's glow, anything else stops it (no bounces).
// The street's light comes in low through the shutters, a sliver of the hemisphere near its rim that few of those
// rays would find, so they are sampled directly instead: points on the shutters' bays, picked by how much each bay
// can give the texel, each with a shadow ray (the same quantity, cosine-weighted share of the view, far less noise). Two passes: a coarse one (1 m, the blockout only) finds where any
// light reaches at all; the fine one (NIGHT_LIGHT.RES a metre, RAYS rays each, kit pieces included) runs only there and
// next to it, spread over worker threads. Then a light blur (the noise; the light comes from large sources, so its
// shadows are soft anyway). About half a minute.
import { writeFileSync, mkdirSync } from "node:fs";
import { cpus } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { crc32, deflateSync } from "node:zlib";
import * as THREE from "three";
import { loadLightScene, shareLightScene, lightSceneFrom, SKY, STREET, type LightScene, type SharedLightScene } from "./light/scene.mts";
import { NIGHT_LIGHT as L, LIGHT_TEX } from "../src/engine/night-light.ts";
import { shutterBays } from "../src/engine/shutters-geom.ts";

const RAYS = 64; // per texel toward the sky, in a stratified 8 x 8 pattern
const STREET_RAYS = 32; // per texel toward the shutters
const COARSE_RAYS = 25;
const REACH = 90; // m: farther than any glazing or shutter is from any floor that sees it
const BLUR = 1; // texels, two box passes

const TW = L.W * L.RES; // one tile's size in texels
const TH = L.H * L.RES;

/** Cosine-weighted hemisphere direction (y up) for the stratum (a, b) of an n x n grid, jittered by (ja, jb). */
function hemi(a: number, b: number, n: number, ja: number, jb: number, out: THREE.Vector3) {
  const u = (a + ja) / n;
  const v = (b + jb) / n;
  const r = Math.sqrt(u);
  const ph = 2 * Math.PI * v;
  return out.set(r * Math.cos(ph), Math.sqrt(Math.max(0, 1 - u)), r * Math.sin(ph));
}

/** A small deterministic generator, so a bake is the same every run. The seed is mixed first: neighbouring texels'
 *  seeds differ by one, and a plain xorshift's first numbers would then be alike along a row (streaks). */
function rng(seed: number) {
  let s = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
  s = (s ^ (s >>> 16)) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** The shutters' bays as emitters: a rectangle from the floor to the head, its plan normal (either side will do). */
const BAYS = shutterBays().map((b) => {
  const len = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
  return { ax: b.a[0], ay: b.a[1], dx: b.b[0] - b.a[0], dy: b.b[1] - b.a[1], y0: b.fi * L.FLOOR_H, h: b.head, area: len * b.head, nx: -(b.b[1] - b.a[1]) / len, ny: (b.b[0] - b.a[0]) / len };
});

/** [sky, street] seen from (x, plan y) on floor f: with every shadow (all) and with the blockout's only (mall). */
function sample(scene: LightScene, x: number, y: number, f: number, n: number, streetRays: number, kit: boolean, rand: () => number, ray: THREE.Ray) {
  const out = { allSky: 0, allStreet: 0, mallSky: 0, mallStreet: 0 };
  const py = f * L.FLOOR_H + L.RECEIVER;
  const ja = rand();
  const jb = rand();
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) {
      ray.origin.set(x, py, -y);
      hemi(a, b, n, ja, jb, ray.direction);
      const hit = scene.mall.raycastFirst(ray, THREE.DoubleSide, 0, REACH);
      if (!hit || scene.mallClass[hit.face!.a] !== SKY) continue;
      out.mallSky++;
      if (!kit || scene.kit.raycastFirst(ray, THREE.DoubleSide, 0, hit.distance) === null) out.allSky++;
    }
  const k = 1 / (n * n);
  out.allSky *= k;
  out.mallSky *= k;

  // the street: each bay weighted by its rough share of the view from here (area, both cosines, over the distance squared)
  const w = BAYS.map((bay) => {
    const cx = bay.ax + bay.dx / 2 - x;
    const cy = bay.ay + bay.dy / 2 - y;
    const cz = bay.y0 + bay.h / 2 - py;
    const d2 = cx * cx + cy * cy + cz * cz;
    if (d2 > REACH * REACH || bay.y0 + bay.h <= py) return 0; // all of it below the texel: it lights nothing here
    const d = Math.sqrt(d2);
    return (bay.area * Math.max(0.05, cz / d) * Math.max(0.05, Math.abs(cx * bay.nx + cy * bay.ny) / d)) / Math.max(d2, 1);
  });
  const total = w.reduce((s, v) => s + v, 0);
  if (total > 0 && streetRays > 0) {
    const dir = ray.direction;
    for (let s = 0; s < streetRays; s++) {
      // a bay by its weight (stratified), a point on it at random
      let u = ((s + rand()) / streetRays) * total;
      let bi = 0;
      while (bi < BAYS.length - 1 && u > w[bi]) u -= w[bi++];
      const bay = BAYS[bi];
      const t = rand();
      const qx = bay.ax + bay.dx * t;
      const qy = bay.ay + bay.dy * t;
      const qz = bay.y0 + bay.h * rand();
      dir.set(qx - x, qz - py, -(qy - y));
      const d = dir.length();
      dir.divideScalar(d);
      const cr = dir.y; // the receiver faces up
      if (cr <= 0) continue;
      const cs = Math.abs(dir.x * bay.nx - dir.z * bay.ny);
      // the share of the cosine-weighted view this sample stands for, over the chance of picking it
      const e = ((cr * cs * bay.area) / (Math.PI * d * d)) / (w[bi] / total) / streetRays;
      ray.origin.set(x, py, -y);
      const hit = scene.mall.raycastFirst(ray, THREE.DoubleSide, 0, d + 0.05);
      // blocked by anything solid on the way (another bay first is still the street)
      if (hit && scene.mallClass[hit.face!.a] !== STREET && hit.distance < d - 0.05) continue;
      out.mallStreet += e;
      if (!kit || scene.kit.raycastFirst(ray, THREE.DoubleSide, 0, hit ? hit.distance : d) === null) out.allStreet += e;
    }
  }
  return out;
}

if (!isMainThread) {
  // a worker: bakes the texels it is given ([floor, i, j] triples), returns 4 values each
  const { jobs, shared } = workerData as { jobs: Int32Array; shared: SharedLightScene };
  const scene = lightSceneFrom(shared);
  const ray = new THREE.Ray();
  const n = Math.round(Math.sqrt(RAYS));
  const out = new Float32Array((jobs.length / 3) * 4);
  for (let t = 0; t < jobs.length / 3; t++) {
    const [f, i, j] = [jobs[t * 3], jobs[t * 3 + 1], jobs[t * 3 + 2]];
    const rand = rng((f * 7919 + j) * 104729 + i);
    const s = sample(scene, L.X0 + (i + 0.5) / L.RES, L.Y0 + (j + 0.5) / L.RES, f, n, STREET_RAYS, true, rand, ray);
    out.set([s.allSky, s.allStreet, s.mallSky, s.mallStreet], t * 4);
    if (t % 4000 === 0) parentPort!.postMessage({ progress: t });
  }
  parentPort!.postMessage({ done: out }, [out.buffer]);
} else {
  const t0 = performance.now();
  const { paintGrid } = await import("./blockout/paint.mts");
  const { floors } = await import("./blockout/grid.mts");
  const { NX, NY, CELL, WALK, HOLE } = await import("./blockout/config.mts");
  paintGrid();
  /** Is the plan point on floor f a floor or a void (where the light lands, or passes)? */
  const open = (f: number, x: number, y: number) => {
    const i = Math.floor(x / CELL);
    const j = Math.floor(y / CELL);
    if (i < 0 || j < 0 || i >= NX || j >= NY) return false;
    const c = floors[f].cls[j * NX + i];
    return c === WALK || c === HOLE;
  };

  // coarse pass: which metres get any light (the blockout's shadows only: the kit only takes light away)
  const scene = await loadLightScene();
  console.log(`light: scene ${scene.triangles.mall} + ${scene.triangles.kit} kit triangles (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  const ray = new THREE.Ray();
  const lit = floors.map(() => new Uint8Array(L.W * L.H));
  let edge = 0;
  for (let f = 0; f < L.FLOORS; f++)
    for (let J = 0; J < L.H; J++)
      for (let I = 0; I < L.W; I++) {
        const x = L.X0 + I + 0.5;
        const y = L.Y0 + J + 0.5;
        if (!open(f, x, y)) continue;
        const s = sample(scene, x, y, f, Math.round(Math.sqrt(COARSE_RAYS)), 8, false, rng(f * 1e6 + J * 1000 + I), ray);
        if (s.mallSky + s.mallStreet > 0.002) {
          lit[f][J * L.W + I] = 1;
          if (I === 0 || J === 0 || I === L.W - 1 || J === L.H - 1) edge++;
        }
      }
  if (edge) console.warn(`light: ${edge} lit metres at the map's edge: widen NIGHT_LIGHT's box (src/engine/night-light.ts)`);

  // the fine pass: every open texel within 2 m of a lit metre
  const jobs: number[] = [];
  for (let f = 0; f < L.FLOORS; f++)
    for (let J = 0; J < L.H; J++)
      for (let I = 0; I < L.W; I++) {
        let near = false;
        for (let dj = -2; dj <= 2 && !near; dj++)
          for (let di = -2; di <= 2 && !near; di++) {
            const a = I + di;
            const b = J + dj;
            if (a >= 0 && b >= 0 && a < L.W && b < L.H && lit[f][b * L.W + a]) near = true;
          }
        if (!near) continue;
        for (let dj = 0; dj < L.RES; dj++)
          for (let di = 0; di < L.RES; di++) {
            const i = I * L.RES + di;
            const j = J * L.RES + dj;
            if (open(f, L.X0 + (i + 0.5) / L.RES, L.Y0 + (j + 0.5) / L.RES)) jobs.push(f, i, j);
          }
      }
  const count = jobs.length / 3;
  const nw = Math.max(1, Math.min(12, cpus().length - 1));
  const shared = shareLightScene(scene);
  console.log(`light: ${count} texels, ${RAYS} + ${STREET_RAYS} rays each, on ${nw} threads`);
  // interleaved, so every thread gets a share of the costly texels (the atriums) and of the cheap ones
  const shares: number[][] = Array.from({ length: nw }, () => []);
  for (let t = 0; t < count; t++) shares[t % nw].push(jobs[t * 3], jobs[t * 3 + 1], jobs[t * 3 + 2]);
  const done = new Array<number>(nw).fill(0);
  let last = 0;
  const results = await Promise.all(
    shares.map(
      (share, w) =>
        new Promise<Float32Array>((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), { workerData: { jobs: Int32Array.from(share), shared } });
          worker.on("message", (m: { progress?: number; done?: Float32Array }) => {
            if (m.done) resolve(m.done);
            else if (m.progress !== undefined) {
              done[w] = m.progress;
              const pct = Math.floor((done.reduce((a, b) => a + b, 0) / count) * 100);
              if (pct >= last + 20) {
                last = pct;
                console.log(`light: ${pct}%`);
              }
            }
          });
          worker.on("error", reject);
          worker.on("exit", (code) => code !== 0 && reject(new Error(`light worker exited with ${code}`)));
        }),
    ),
  );

  // the four values per texel into four float planes (floor tiles stacked)
  const planes = [0, 1, 2, 3].map(() => new Float32Array(TW * TH * L.FLOORS));
  results.forEach((res, w) => {
    const share = shares[w];
    for (let t = 0; t < share.length / 3; t++) {
      const [f, i, j] = [share[t * 3], share[t * 3 + 1], share[t * 3 + 2]];
      for (let c = 0; c < 4; c++) planes[c][(f * TH + j) * TW + i] = res[t * 4 + c];
    }
  });
  // blur each floor's tile on its own (never across floors)
  for (const p of planes)
    for (let f = 0; f < L.FLOORS; f++) p.set(boxBlur(boxBlur(p.subarray(f * TW * TH, (f + 1) * TW * TH), TW, TH, BLUR), TW, TH, BLUR), f * TW * TH);

  // RGB: layer 0 (every shadow) on the left, layer 1 (the blockout's) on the right; R sky, G street, as square roots
  const rgb = new Uint8Array(LIGHT_TEX.w * LIGHT_TEX.h * 3);
  let peak = [0, 0];
  for (let row = 0; row < LIGHT_TEX.h; row++)
    for (let i = 0; i < TW; i++) {
      const k = row * TW + i;
      for (const layer of [0, 1]) {
        const o = (row * LIGHT_TEX.w + layer * TW + i) * 3;
        const sky = planes[layer * 2][k];
        const street = planes[layer * 2 + 1][k];
        peak = [Math.max(peak[0], sky), Math.max(peak[1], street)];
        rgb[o] = Math.round(Math.sqrt(Math.min(1, sky)) * 255);
        rgb[o + 1] = Math.round(Math.sqrt(Math.min(1, street)) * 255);
      }
    }
  mkdirSync("public/models", { recursive: true });
  const file = png(LIGHT_TEX.w, LIGHT_TEX.h, rgb);
  writeFileSync(L.PATH, file);
  console.log(`light: ${LIGHT_TEX.w}x${LIGHT_TEX.h} px, ${(file.length / 1024).toFixed(0)} KB, peak sky ${peak[0].toFixed(2)}, street ${peak[1].toFixed(2)} (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
}

/** A separable box blur of radius r (texels), edges clamped. */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const n = 2 * r + 1;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let s = 0;
      for (let o = -r; o <= r; o++) s += src[j * w + Math.min(w - 1, Math.max(0, i + o))];
      tmp[j * w + i] = s / n;
    }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let s = 0;
      for (let o = -r; o <= r; o++) s += tmp[Math.min(h - 1, Math.max(0, j + o)) * w + i];
      out[j * w + i] = s / n;
    }
  return out;
}

/** An 8-bit RGB PNG. */
function png(width: number, height: number, rgb: Uint8Array): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "ascii");
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  // each row: filter 1 (Sub: the difference from the texel to its left), which packs the smooth light far better
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 1;
    for (let x = 0; x < stride; x++) raw[y * (stride + 1) + 1 + x] = (rgb[y * stride + x] - (x >= 3 ? rgb[y * stride + x - 3] : 0)) & 255;
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
