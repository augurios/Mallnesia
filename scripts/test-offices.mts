// Office level test: the generator (src/engine/offices-gen.ts): the same chunk from the same seed, chunks that agree on
// their borders, a maze where every cell can be reached and that a body can really walk, railed light wells, and an
// arrival with a wall behind and a way on in front; the exit door; and the baked light (src/engine/offices-bake.ts).
// Run: npm run test:offices
import { ARRIVAL, DOCK_CELL, ELEVATOR_DOCK, EXIT_DOOR, OFFICES, SEC_ROOM, pickSecRoom, secRoomAt, STRAY, STRAY_DOWN_CUT, STRAY_LEN, STRAY_UP_CUT, strayLine, OfficeWorld, atExitDoor, chunkAt, edgeKind, exitFaces, lineClear, officeChunk, pickExit, wellOf, type ExitSpot } from "../src/engine/offices-gen.ts";
import { resolveGarage } from "../src/engine/garage-gen.ts";
import { rng } from "../src/engine/rng.ts";
import { TILE, bakeChunk, panelSpot, sampleTile } from "../src/engine/offices-bake.ts";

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

// stray escalators: now and then, never in a chunk with a light well nor near the arrival, inside one room, clear of
// its ceiling panels, the cut ends out of sight, and no collision
{
  let count = 0;
  let inWell = 0;
  let outOfRoom = 0;
  let underPanel = 0;
  let solid = 0;
  for (let cy = -5; cy <= 5; cy++)
    for (let cx = -5; cx <= 5; cx++) {
      const c = officeChunk(SEED, cx, cy);
      for (const e of c.escalators) {
        count++;
        if (c.wells.length) inWell++;
        // its drawn part stays inside one cell, clear of the walls
        const gx = Math.floor((e.area.x0 + e.area.x1) / 2 / OFFICES.CELL);
        const gy = Math.floor((e.area.y0 + e.area.y1) / 2 / OFFICES.CELL);
        const w = OFFICES.WALL / 2;
        if (e.area.x0 < gx * OFFICES.CELL + w || e.area.x1 > (gx + 1) * OFFICES.CELL - w || e.area.y0 < gy * OFFICES.CELL + w || e.area.y1 > (gy + 1) * OFFICES.CELL - w) outOfRoom++;
        // no panel (0.6 x 1.2, at its snapped spot) over an up one
        if (!e.down)
          for (const l of c.lights) {
            const p = panelSpot(l.x, l.y);
            if (p.x + 0.3 > e.area.x0 && p.x - 0.3 < e.area.x1 && p.y + 0.6 > e.area.y0 && p.y - 0.6 < e.area.y1) underPanel++;
          }
        if (c.boxes.some((b) => b.x0 >= e.area.x0 && b.x1 <= e.area.x1 && b.y0 >= e.area.y0 && b.y1 <= e.area.y1)) solid++;
      }
    }
  check("stray escalators stand in some rooms (11 x 11 chunks)", count >= 6 && count <= 40, `${count}`);
  check("never in a chunk with a light well", inWell === 0, `${inWell}`);
  check("each stays inside its room", outOfRoom === 0, `${outOfRoom}`);
  check("no ceiling panel hangs where one goes through the ceiling", underPanel === 0, `${underPanel}`);
  check("they add no collision", solid === 0, `${solid}`);
  check("none in the arrival's chunk", officeChunk(SEED, 0, 0).escalators.length === 0);
  check("an up one is all in the ceiling before the far wall", STRAY_UP_CUT <= OFFICES.CELL - OFFICES.WALL - 2 * STRAY.END + 0.25, STRAY_UP_CUT.toFixed(2));
  check("its cut end is above the ceiling", strayLine(STRAY_UP_CUT) - STRAY.TRUSS >= OFFICES.HEIGHT);
  check("a down one is all under the floor where it is cut", strayLine(STRAY_DOWN_CUT) + STRAY.RAIL_H <= STRAY.RISE && STRAY_LEN - STRAY_DOWN_CUT < OFFICES.CELL - 1, (STRAY_LEN - STRAY_DOWN_CUT).toFixed(2));
}

// the exit door
{
  const world = new OfficeWorld(SEED);
  let chunksWith = 0;
  let blocked = 0;
  let onFront = 0;
  for (let cy = -5; cy <= 5; cy++)
    for (let cx = -5; cx <= 5; cx++) {
      const c = world.chunk(cx, cy);
      const faces = exitFaces(c);
      if (faces.length) chunksWith++;
      const fronts = c.fronts.map((f) => [f.ax + f.dx * 4, f.ay + f.dy * 4, f.nx, f.ny]);
      for (const f of faces) {
        // the spot 0.6 m out from the door's middle is open floor a body can stand on
        const bx = f.x + f.nx * 0.6;
        const by = f.y + f.ny * 0.6;
        const [rx, ry] = resolveGarage(world.boxesNear(bx, by), bx, by, 0.35);
        if (Math.hypot(rx - bx, ry - by) > 0.26) blocked++;
        if (fronts.some(([x, y, nx, ny]) => Math.hypot(x - f.x, y - f.y) < 0.05 && nx === f.nx && ny === f.ny)) onFront++;
      }
    }
  check("most chunks have a wall face that can take the exit door", chunksWith >= 0.9 * 121, `${chunksWith} of 121`);
  check("the door's spot has open floor in front of it", blocked === 0, `${blocked} blocked`);
  check("it never sits on an office front", onFront === 0, `${onFront}`);

  let wrong = 0;
  for (let k = 1; k <= 50; k++) {
    const e = pickExit(world, rng(k), 0, 0, EXIT_DOOR.MIN, EXIT_DOOR.MAX);
    const d = e ? Math.max(Math.abs(e.cx), Math.abs(e.cy)) : -1;
    if (d < EXIT_DOOR.MIN || d > EXIT_DOOR.MAX) wrong++;
  }
  check("placed 2 to 3 chunks from the arrival (50 draws)", wrong === 0, `${wrong} wrong`);
  const near = pickExit(world, rng(7), 0, 0, 0, 0);
  check("the debug placement is in the arrival's chunk", !!near && near.cx === 0 && near.cy === 0);

  const e: ExitSpot = { x: 10, y: 4, nx: 1, ny: 0, cx: 0, cy: 0 };
  const west = Math.PI; // facing into a door whose face looks east
  check("walking into the doorway counts", atExitDoor(e, 10.36, 4.2, west) && atExitDoor(e, 10.4, 4, west + 0.6));
  check("not from 1 m away, nor beside it", !atExitDoor(e, 11, 4, west) && !atExitDoor(e, 10.4, 4.8, west) && !atExitDoor(e, 9.6, 4, west));
  check("nor walking past it along the wall", !atExitDoor(e, 10.4, 4, Math.PI / 2) && !atExitDoor(e, 10.4, 4, 0));

  check("sight is blocked by a wall between", !lineClear([{ x0: 4, x1: 4.2, y0: -5, y1: 5 }], 0, 0, 8, 0));
  check("and clear past it", lineClear([{ x0: 4, x1: 4.2, y0: 1, y1: 5 }], 0, 0, 8, 0) && lineClear([], 0, 0, 8, 3));

  // a body can walk from the arrival to the doors: a flood fill on a 0.5 m grid over 7 x 7 chunks
  const S = 0.5;
  const lo = -3 * CHUNK;
  const n = Math.round((7 * CHUNK) / S);
  const boxCache = new Map<string, ReturnType<OfficeWorld["boxesNear"]>>();
  const free = (x: number, y: number) => {
    const [cx, cy] = chunkAt(x, y);
    let b = boxCache.get(`${cx},${cy}`);
    if (!b) boxCache.set(`${cx},${cy}`, (b = world.boxesNear(x, y)));
    const [fx, fy] = resolveGarage(b, x, y, 0.35);
    return Math.abs(fx - x) < 1e-9 && Math.abs(fy - y) < 1e-9;
  };
  const ix = (v: number) => Math.round((v - lo) / S);
  const seen = new Uint8Array(n * n);
  const q: [number, number][] = [[ix(ARRIVAL.x), ix(ARRIVAL.y)]];
  seen[q[0][1] * n + q[0][0]] = 1;
  while (q.length) {
    const [i, j] = q.pop()!;
    for (const [a, b] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      if (a < 1 || b < 1 || a >= n - 1 || b >= n - 1 || seen[b * n + a]) continue;
      if (!free(lo + a * S, lo + b * S)) continue;
      seen[b * n + a] = 1;
      q.push([a, b]);
    }
  }
  let unreachable = 0;
  for (let k = 1; k <= 30; k++) {
    const d = pickExit(world, rng(100 + k), 0, 0, EXIT_DOOR.MIN, EXIT_DOOR.MAX)!;
    // the nearest grid point in front of the door
    const px = d.x + d.nx * 0.75;
    const py = d.y + d.ny * 0.75;
    let ok = false;
    for (let a = -1; a <= 1 && !ok; a++) for (let b = -1; b <= 1 && !ok; b++) ok = !!seen[(ix(py) + b) * n + ix(px) + a];
    if (!ok) unreachable++;
  }
  check("a body can walk from the arrival to the door (30 draws)", unreachable === 0, `${unreachable} unreachable`);
}

// the baked light (offices-bake.ts): deterministic, dark by the walls, lit under a panel, stopped by walls, seamless
{
  const a = bakeChunk(SEED, 0, 0);
  check("a chunk bakes the same twice", Buffer.compare(Buffer.from(a.data), Buffer.from(bakeChunk(SEED, 0, 0).data)) === 0);
  const t0 = performance.now();
  for (let k = 1; k <= 8; k++) bakeChunk(SEED, k, -k);
  const ms = (performance.now() - t0) / 8;
  check("a bake is quick (it runs as a chunk streams in)", ms < 20, `${ms.toFixed(1)} ms`);
  const c = officeChunk(SEED, 0, 0);
  const whole = c.segs.filter((s) => s.kind === "wall" && (s.axis === "y" ? s.x0 > 0 && s.x0 < CHUNK : s.y0 > 0 && s.y0 < CHUNK));
  const s = whole[0];
  const at = (d: number) => (s.axis === "y" ? sampleTile(a, s.x0 + d, s.y0 + CELL / 2) : sampleTile(a, s.x0 + CELL / 2, s.y0 + d));
  check("the floor darkens at the foot of a wall", at(0.2).ao < 0.55 && at(-0.2).ao < 0.55, `${at(0.2).ao.toFixed(2)}`);
  check("and not 2 m out", at(2.2).ao > 0.95 && at(-2.2).ao > 0.95);
  const on = c.lights.find((l) => l.storey === 0 && l.state === "on")!;
  check("a working panel lights the floor under it", sampleTile(a, on.x, on.y).steady > 0.8, `${sampleTile(a, on.x, on.y).steady.toFixed(2)}`);
  // walls stop the light: over many whole walls, some are bright on one side and dark on the other (if light went
  // through, both sides would match)
  let split = 0;
  for (let cy = -3; cy <= 3; cy++)
    for (let cx = -3; cx <= 3; cx++) {
      const t = bakeChunk(SEED, cx, cy);
      for (const w of officeChunk(SEED, cx, cy).segs) {
        if (w.kind !== "wall" || (w.axis === "y" ? w.x0 === cx * CHUNK : w.y0 === cy * CHUNK)) continue;
        const l = (d: number) => {
          const p = w.axis === "y" ? sampleTile(t, w.x0 + d, w.y0 + CELL / 2) : sampleTile(t, w.x0 + CELL / 2, w.y0 + d);
          return p.steady + p.flicker[0] + p.flicker[1];
        };
        if (Math.max(l(0.4), l(-0.4)) > 0.3 && Math.min(l(0.4), l(-0.4)) < 0.02) split++;
      }
    }
  check("walls stop the panels' light (bright one side, dark the other)", split > 10, `${split} walls`);
  // neighbouring tiles meet without a seam: the step across the border is like a step inside a tile
  const b = bakeChunk(SEED, 1, 0);
  let border = 0;
  let inner = 0;
  for (let j = 0; j < TILE; j++)
    for (let ch = 0; ch < 4; ch++) {
      border += Math.abs(a.data[(j * TILE + TILE - 1) * 4 + ch] - b.data[j * TILE * 4 + ch]);
      inner += Math.abs(a.data[(j * TILE + TILE - 2) * 4 + ch] - a.data[(j * TILE + TILE - 1) * 4 + ch]);
    }
  check("neighbouring tiles agree at their border", border <= inner * 1.5 + TILE * 4, `step ${(border / TILE).toFixed(1)} vs ${(inner / TILE).toFixed(1)} inside`);
}

// the elevator dock: a solid wall with the car's doorway, never a front, the exit or a well, the car's room free
{
  let bad = 0;
  for (let k = 0; k < 21; k++) {
    const seed = SEED + k * 7919;
    const c = officeChunk(seed, 0, -1);
    const s = c.segs.find((e) => e.axis === "y" && e.x0 === DOCK_CELL.gx * CELL && e.y0 === DOCK_CELL.gy * CELL);
    if (!s || s.kind !== "wall" || !s.dock || c.shaft.length !== 3) bad++;
    if (c.fronts.some((f) => f.ax < 0.5 && f.ax > -0.5 && f.dy === 1 && f.ay === DOCK_CELL.gy * CELL)) bad++;
    if (exitFaces(c).some((e) => Math.abs(e.x) < 0.5 && Math.abs(e.y - ELEVATOR_DOCK.y) < 0.5)) bad++;
    if (wellOf(seed, 0, -1) || wellOf(seed, -1, -1)) bad++;
    if (officeChunk(seed, -1, -1).lights.some((l) => l.x > -3 && l.y > -8 && l.y < 0 && l.x < 0)) bad++;
  }
  check("the elevator dock's wall is shut, cut for the car, with no front, exit, well or panel over its shaft (21 seeds)", bad === 0, `${bad} wrong`);
  const world = new OfficeWorld(SEED);
  const boxes = world.boxesNear(ELEVATOR_DOCK.x, ELEVATOR_DOCK.y);
  const free = (x: number, y: number) => {
    const [fx, fy] = resolveGarage(boxes, x, y, 0.3);
    return Math.abs(fx - x) < 1e-9 && Math.abs(fy - y) < 1e-9;
  };
  check("the car's room and the landing's front are free", free(ELEVATOR_DOCK.x - 0.95, ELEVATOR_DOCK.y) && free(ELEVATOR_DOCK.x + 0.7, ELEVATOR_DOCK.y));
  check("the shaft closes the car in (no way past it into the cell behind)", !free(ELEVATOR_DOCK.x - 1.75, ELEVATOR_DOCK.y) && !free(ELEVATOR_DOCK.x - 0.95, ELEVATOR_DOCK.y + 1.15) && !free(ELEVATOR_DOCK.x - 0.95, ELEVATOR_DOCK.y - 1.15));
}

// the security office's copy (decided by Augusto, 2026-12-27): a dead-end room (3 walls, 1 doorway), dark, its walls
// bare (no office front, never the exit door), one picked per visit 1 to 3 chunks from the arrival
{
  const world = new OfficeWorld(SEED);
  const R = 5;
  let rooms = 0;
  let shape = 0;
  let lit = 0;
  let fronted = 0;
  let exits = 0;
  let wrongChunk = 0;
  let arrival = 0;
  const inCell = (gx: number, gy: number, x: number, y: number) => x > gx * CELL && x < (gx + 1) * CELL && y > gy * CELL && y < (gy + 1) * CELL;
  for (let cy = -R; cy <= R; cy++)
    for (let cx = -R; cx <= R; cx++) {
      const c = world.chunk(cx, cy);
      for (const r of c.rooms) {
        rooms++;
        if (Math.floor(r.gx / GRID) !== cx || Math.floor(r.gy / GRID) !== cy) wrongChunk++;
        if (r.gx === 0 && r.gy === 0) arrival++;
        const sides = { W: edgeKind(SEED, "y", r.gx, r.gy), E: edgeKind(SEED, "y", r.gx + 1, r.gy), S: edgeKind(SEED, "x", r.gx, r.gy), N: edgeKind(SEED, "x", r.gx, r.gy + 1) };
        if (Object.entries(sides).some(([k, v]) => (k === r.door ? v !== "door" : v !== "wall"))) shape++;
      }
    }
  // what the rooms' neighbours put on the rooms' walls (fronts and exit spots belong to whichever chunk owns the wall)
  for (let cy = -R; cy <= R; cy++)
    for (let cx = -R; cx <= R; cx++) {
      const c = world.chunk(cx, cy);
      for (const l of c.lights) {
        const gx = Math.floor(l.x / CELL);
        const gy = Math.floor(l.y / CELL);
        if (l.storey === 0 && l.state !== "dead" && secRoomAt(SEED, gx, gy)) lit++;
      }
      for (const f of c.fronts) {
        const x = f.ax + f.dx * (CELL / 2) + f.nx * 0.5;
        const y = f.ay + f.dy * (CELL / 2) + f.ny * 0.5;
        if (secRoomAt(SEED, Math.floor(x / CELL), Math.floor(y / CELL))) fronted++;
      }
      for (const e of exitFaces(c)) {
        const x = e.x + e.nx * 0.5;
        const y = e.y + e.ny * 0.5;
        const gx = Math.floor(x / CELL);
        const gy = Math.floor(y / CELL);
        if (secRoomAt(SEED, gx, gy) && inCell(gx, gy, x, y)) exits++;
      }
    }
  check("there are rooms that can hold the copy", rooms >= 10, `${rooms} in ${(2 * R + 1) ** 2} chunks`);
  check("each is a dead end: 3 walls and its doorway", shape === 0, `${shape} wrong`);
  check("listed by the chunk it is in, never the arrival's cell", wrongChunk === 0 && arrival === 0);
  check("dark: every ceiling panel in one is dead", lit === 0, `${lit} lit`);
  check("bare walls: no office front looks into one", fronted === 0, `${fronted}`);
  check("the exit door never opens in one", exits === 0, `${exits}`);
  let far = 0;
  for (let k = 1; k <= 50; k++) {
    const r = pickSecRoom(world, rng(500 + k), 0, 0);
    const d = r ? Math.max(Math.abs(Math.floor(r.gx / GRID)), Math.abs(Math.floor(r.gy / GRID))) : -1;
    if (d < SEC_ROOM.MIN || d > SEC_ROOM.MAX || !r || !secRoomAt(SEED, r.gx, r.gy)) far++;
  }
  check(`placed ${SEC_ROOM.MIN} to ${SEC_ROOM.MAX} chunks from the arrival (50 draws)`, far === 0, `${far} wrong`);
  // the mall moves it near a player who strayed, only to a room it is allowed (out of their sight): never one refused
  let refused = 0;
  let movedFar = 0;
  for (let k = 1; k <= 50; k++) {
    const banned = new Set<string>();
    const ok = (r: { gx: number; gy: number }) => {
      if ((r.gx + r.gy + k) % 2 === 0) {
        banned.add(`${r.gx},${r.gy}`);
        return false;
      }
      return true;
    };
    const r = pickSecRoom(world, rng(900 + k), 6, -4, SEC_ROOM.MOVE_MIN, SEC_ROOM.MOVE_MAX, 24, ok);
    if (r && banned.has(`${r.gx},${r.gy}`)) refused++;
    const d = r ? Math.max(Math.abs(Math.floor(r.gx / GRID) - 6), Math.abs(Math.floor(r.gy / GRID) + 4)) : SEC_ROOM.MOVE_MIN;
    if (d < SEC_ROOM.MOVE_MIN || d > SEC_ROOM.MOVE_MAX) movedFar++;
  }
  check("moved near a straying player: never to a room it may not use, always 1 to 2 chunks from them", refused === 0 && movedFar === 0, `${refused} refused, ${movedFar} far`);
  check("and nowhere if every room is in sight (it waits)", pickSecRoom(world, rng(3), 6, -4, SEC_ROOM.MOVE_MIN, SEC_ROOM.MOVE_MAX, 24, () => false) === null);
  const near = pickSecRoom(world, rng(9), 0, 0, 0, 1);
  check("the debug placement (?secnear=1) is next to the arrival", !!near && Math.max(Math.abs(Math.floor(near.gx / GRID)), Math.abs(Math.floor(near.gy / GRID))) <= 1);
}

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
