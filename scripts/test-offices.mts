// Office level test: the generator (src/engine/offices-gen.ts): the same chunk from the same seed, chunks that agree on
// their borders, a maze where every cell can be reached and that a body can really walk, railed light wells, and an
// arrival with a wall behind and a way on in front.
// Run: npm run test:offices
import { ARRIVAL, OFFICES, OfficeWorld, chunkAt, edgeKind, officeChunk, wellOf } from "../src/engine/offices-gen.ts";
import { resolveGarage } from "../src/engine/garage-gen.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const { CELL, GRID, CHUNK } = OFFICES;
const SEED = OFFICES.SEED;

check("the same chunk twice is the same", JSON.stringify(officeChunk(SEED, 3, -2)) === JSON.stringify(officeChunk(SEED, 3, -2)));
check("another seed gives another maze", JSON.stringify(officeChunk(SEED, 0, 0).segs) !== JSON.stringify(officeChunk(SEED + 1, 0, 0).segs));

// every wall or doorway edge in a block of chunks is drawn by exactly one chunk (the owner), none twice, none missing
{
  const R = 4;
  const drawn = new Map<string, number>();
  for (let cy = -R; cy < R; cy++)
    for (let cx = -R; cx < R; cx++)
      for (const s of officeChunk(SEED, cx, cy).segs) {
        const key = `${s.axis}:${s.x0}:${s.y0}`;
        drawn.set(key, (drawn.get(key) ?? 0) + 1);
      }
  let missing = 0;
  let twice = 0;
  for (let gy = -R * GRID; gy < R * GRID; gy++)
    for (let gx = -R * GRID; gx < R * GRID; gx++)
      for (const axis of ["x", "y"] as const) {
        const k = edgeKind(SEED, axis, gx, gy);
        const n = drawn.get(`${axis}:${gx * CELL}:${gy * CELL}`) ?? 0;
        if (k !== "open" && n === 0) missing++;
        if (n > 1 || (k === "open" && n > 0)) twice++;
      }
  check("each wall edge is drawn once, by the chunk that owns it", missing === 0 && twice === 0, `${missing} missing, ${twice} wrong`);
}

// the cell graph: from the arrival every cell of a 9 x 9 block of chunks can be reached through open edges and doorways
{
  const R = 4;
  const lo = -R * GRID;
  const hi = (R + 1) * GRID;
  const seen = new Set<string>(["0,0"]);
  const queue: [number, number][] = [[0, 0]];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    const steps: [number, number, "x" | "y", number, number][] = [
      [x + 1, y, "y", x + 1, y],
      [x - 1, y, "y", x, y],
      [x, y + 1, "x", x, y + 1],
      [x, y - 1, "x", x, y],
    ];
    for (const [nx, ny, axis, ex, ey] of steps) {
      if (nx < lo || nx >= hi || ny < lo || ny >= hi || seen.has(`${nx},${ny}`)) continue;
      if (edgeKind(SEED, axis, ex, ey) === "wall") continue;
      seen.add(`${nx},${ny}`);
      queue.push([nx, ny]);
    }
  }
  check("every cell of a 9 x 9 block of chunks is reachable from the arrival", seen.size === (hi - lo) * (hi - lo), `${seen.size} of ${(hi - lo) * (hi - lo)}`);
  // and on other seeds
  let bad = 0;
  for (let s = 1; s <= 20; s++) {
    const reach = new Set<string>(["0,0"]);
    const q: [number, number][] = [[0, 0]];
    while (q.length) {
      const [x, y] = q.shift()!;
      for (const [nx, ny, axis, ex, ey] of [
        [x + 1, y, "y", x + 1, y],
        [x - 1, y, "y", x, y],
        [x, y + 1, "x", x, y + 1],
        [x, y - 1, "x", x, y],
      ] as [number, number, "x" | "y", number, number][]) {
        if (nx < -6 || nx >= 9 || ny < -6 || ny >= 9 || reach.has(`${nx},${ny}`) || edgeKind(s, axis, ex, ey) === "wall") continue;
        reach.add(`${nx},${ny}`);
        q.push([nx, ny]);
      }
    }
    if (reach.size !== 15 * 15) bad++;
  }
  check("and the same on 20 other seeds", bad === 0, `${bad} disconnected`);
}

// a body (0.35 m) can walk it: a flood fill on a 0.25 m grid over a 3 x 3 block of chunks, from the arrival, reaches every cell
{
  const world = new OfficeWorld(SEED);
  const boxes = world.boxesNear(CHUNK / 2, CHUNK / 2); // chunks -1..1 around (0, 0)
  const R = 0.35;
  const free = (x: number, y: number) => {
    const [fx, fy] = resolveGarage(boxes, x, y, R);
    return Math.abs(fx - x) < 1e-9 && Math.abs(fy - y) < 1e-9;
  };
  const S = 0.25;
  const x0 = -CHUNK;
  const n = Math.round((3 * CHUNK) / S);
  const ix = (x: number) => Math.round((x - x0) / S);
  const seen = new Uint8Array(n * n);
  const start: [number, number] = [ix(ARRIVAL.x), ix(ARRIVAL.y)];
  check("the arrival spot is free", free(ARRIVAL.x, ARRIVAL.y));
  const q = [start];
  seen[start[1] * n + start[0]] = 1;
  while (q.length) {
    const [i, j] = q.pop()!;
    for (const [a, b] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      if (a < 1 || b < 1 || a >= n - 1 || b >= n - 1 || seen[b * n + a]) continue;
      if (!free(x0 + a * S, x0 + b * S)) continue;
      seen[b * n + a] = 1;
      q.push([a, b]);
    }
  }
  let unreached = 0;
  for (let gy = -GRID; gy < 2 * GRID; gy++)
    for (let gx = -GRID; gx < 2 * GRID; gx++) {
      // the cell's middle, or (in a light well) the walkway beside the void
      const w = wellOf(SEED, gx, gy);
      const px = w ? gx * CELL + 0.95 : gx * CELL + CELL / 2;
      const py = gy * CELL + CELL / 2;
      if (!seen[ix(py) * n + ix(px)]) unreached++;
    }
  check("a body can walk to every cell of the 3 x 3 block from the arrival", unreached === 0, `${unreached} cells unreached`);
}

// light wells: some exist, each void is fully railed (one box covers it), and the arrival cell never is one
{
  let wells = 0;
  let unrailed = 0;
  for (let cy = -5; cy <= 5; cy++)
    for (let cx = -5; cx <= 5; cx++) {
      const c = officeChunk(SEED, cx, cy);
      for (const w of c.wells) {
        wells++;
        const h = w.hole;
        if (!c.boxes.some((b) => b.x0 <= h.x0 && b.x1 >= h.x1 && b.y0 <= h.y0 && b.y1 >= h.y1)) unrailed++;
      }
    }
  check("light wells are there now and then (11 x 11 chunks)", wells > 20 && wells < 80, `${wells}`);
  check("every void is railed all round", unrailed === 0, `${unrailed}`);
  check("the arrival cell is never a well", wellOf(SEED, 0, 0) === null);
  const lights = officeChunk(SEED, 1, 1).lights;
  check("cells have ceiling panels, some on", lights.length >= 18 && lights.some((l) => l.state === "on"));
}

// the arrival: a wall behind (west), a way on in front (east), in chunk (0, 0)
check("the arrival has a solid wall behind it", edgeKind(SEED, "y", 0, 0) === "wall");
check("and a corridor in front", edgeKind(SEED, "y", 1, 0) === "open");
check("it is in chunk (0, 0)", chunkAt(ARRIVAL.x, ARRIVAL.y).join() === "0,0");
{
  const world = new OfficeWorld(SEED);
  const boxes = world.boxesNear(ARRIVAL.x, ARRIVAL.y);
  let bx = ARRIVAL.x;
  for (let k = 0; k < 40; k++) [bx] = resolveGarage(boxes, bx - 0.05, ARRIVAL.y, 0.35); // walk back 2 m in small steps
  check("walking back from it stops at the wall", bx > 0.4, bx.toFixed(2));
}

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
