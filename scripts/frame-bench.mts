// Frame-time benchmark of the built game (needs `npm run build` first). It opens the game in headless Chrome on the
// real GPU at fixed views and reports, for each one, after the game has settled:
//   - the main thread's time per frame (the tick: game logic plus the draw calls' submission), median and 95th percentile;
//   - draw calls and triangles per frame (all passes, from ?stats=1);
//   - with FINISH=1, the time per frame including the GPU's work (gl.finish() after each frame: slower overall, but it
//     shows what the pixels cost, e.g. the procedural surface detail or bloom).
//
//   npm run bench:frame                          every view, high preset
//   QUALITY=low npm run bench:frame              another preset
//   FINISH=1 npm run bench:frame                 include the GPU's time
//   ONLY=atrium,garage npm run bench:frame       some views
//   PROFILE=1 npm run bench:frame                also a CPU profile per view: the functions with the most self time
//   BREAKDOWN=1 npm run bench:frame             also one frame's draw calls per view, by what drew them
//   EXTRA="torchshadow=0" npm run bench:frame   adds query parameters to every view (an A/B of a debug switch)
//
// The views run with the threats off and ?forcerun=1 (the game runs without pointer lock), so every run sees the same.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { extname, join } from "node:path";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT_DIR = process.env.OUT_DIR ?? "out"; // OUT_DIR=<folder>: bench another build (an A/B against a copy of out/)
const QUALITY = process.env.QUALITY ?? "high";
const FINISH = process.env.FINISH === "1";
const PROFILE = process.env.PROFILE === "1";
const BREAKDOWN = process.env.BREAKDOWN === "1";
const SECONDS = parseFloat(process.env.SECONDS ?? "4") || 4;
const ONLY = process.env.ONLY?.split(",");
const EXTRA = process.env.EXTRA ? `&${process.env.EXTRA}` : "";
const PORT = 9300 + Math.floor(Math.random() * 400);
if (!existsSync(join(OUT_DIR, "index.html"))) throw new Error("no out/ folder: run npm run build first");
if (!existsSync(CHROME)) throw new Error(`Chrome not found at ${CHROME}: set CHROME=/path/to/chrome`);

const QUIET = "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&doors=off&music=off";
// floor 1-3, plan meters, yaw 0 looks north (degrees)
const VIEWS: { name: string; q: string }[] = [
  { name: "spawn", q: "floor=1&x=72&y=28&yaw=0" },
  { name: "foodcourt", q: "floor=2&x=60&y=33&yaw=180&pitch=4" },
  { name: "foodcourt_f3", q: "floor=3&x=66&y=22&yaw=180&pitch=4" },
  { name: "atrium", q: "floor=2&x=48&y=100&yaw=270" },
  { name: "atrium_f1_up", q: "floor=1&x=64&y=80&yaw=0&pitch=18" },
  { name: "shops_hall", q: "floor=1&x=30&y=80&yaw=0&pitch=2" },
  { name: "long_hall", q: "floor=2&x=48&y=100&yaw=0" },
  { name: "flashlight", q: "floor=1&x=30&y=80&yaw=0&flash=1" },
  // the flashlight's shadow (torch-shadow.ts) where it has the most to draw: the food court's tables, Atrium A's floor
  { name: "flash_foodcourt", q: "floor=2&x=60&y=33&yaw=180&pitch=-10&flash=1" },
  { name: "flash_atrium", q: "floor=1&x=64&y=80&yaw=0&pitch=-6&flash=1" },
  { name: "garage", q: "area=garage" },
  { name: "offices", q: "area=offices" },
  { name: "offices_well", q: "area=offices&x=44&y=-0.9&yaw=180&pitch=-20" },
  // the security office (floor 3, door at x 24 on the north hall; security-view.ts): from the hall toward its shut door,
  // the hall with the office behind the player, the door open, inside at the console, and floor 2 right under it
  { name: "sec_hall", q: "floor=3&x=36&y=161&yaw=100" },
  { name: "sec_hall_away", q: "floor=3&x=24&y=162&yaw=0" },
  { name: "sec_door", q: "floor=3&x=24.6&y=161.2&yaw=190&pitch=-4" },
  { name: "sec_door_open", q: "floor=3&x=24&y=162.5&yaw=200&pitch=-6&secdoor=open" },
  { name: "sec_inside", q: "floor=3&x=21&y=152.4&yaw=180" },
  { name: "sec_below", q: "floor=2&x=21&y=154&yaw=0" },
  // the same look south down the west wing from the north hall, away from the office (what the office views pay for)
  { name: "n_hall_south", q: "floor=3&x=45&y=161&yaw=180&pitch=-4" },
];

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".glb": "model/gltf-binary", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };
const server = createServer((req, res) => {
  let path = join(OUT_DIR, decodeURIComponent((req.url ?? "/").split("?")[0]));
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, "index.html");
  if (!existsSync(path)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(readFileSync(path));
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

// Runs before the page's scripts: times every animation-frame callback (and, with FINISH, waits for the GPU at its end).
const HOOK = `(() => {
  const bench = (window.__frames = { times: [], on: false });
  let gl = null;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, opts) { const c = getContext.call(this, type, opts); if (type === "webgl2" && c && !gl) gl = c; return c; };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => {
    const t0 = performance.now();
    cb(t);
    if (${FINISH} && gl) gl.finish();
    if (bench.on) bench.times.push(performance.now() - t0);
  });
})();`;

const chrome = spawn(CHROME, ["--headless=new", "--use-angle=metal", "--disable-gpu-vsync", "--disable-frame-rate-limit", `--remote-debugging-port=${PORT}`, "--window-size=1280,720", "about:blank"], { stdio: "ignore" });
let endpoint: string | null = null;
for (let i = 0; i < 100 && !endpoint; i++) {
  await new Promise((r) => setTimeout(r, 100));
  try {
    endpoint = ((await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()) as { webSocketDebuggerUrl: string }).webSocketDebuggerUrl;
  } catch {
    // not up yet
  }
}
if (!endpoint) throw new Error("Chrome did not start");
const socket = new WebSocket(endpoint);
await new Promise((r) => (socket.onopen = r));
let nextId = 0;
const pending = new Map<number, (reply: { result?: Record<string, unknown> }) => void>();
socket.onmessage = (m) => {
  const reply = JSON.parse(String(m.data)) as { id?: number; result?: Record<string, unknown> };
  if (reply.id !== undefined) pending.get(reply.id)?.(reply);
  if (reply.id !== undefined) pending.delete(reply.id);
};
function send(method: string, params: object = {}, session?: string): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, (reply) => resolve(reply.result ?? {}));
    socket.send(JSON.stringify({ id, method, params, sessionId: session }));
  });
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface ProfileNode {
  id: number;
  callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number };
  hitCount: number;
}

async function measure(view: { name: string; q: string }) {
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = (await send("Target.attachToTarget", { targetId, flatten: true })) as { sessionId: string };
  const evaluate = async <T,>(expression: string): Promise<T> => ((await send("Runtime.evaluate", { expression, returnByValue: true }, sessionId)) as { result?: { value?: T } }).result?.value as T;
  await send("Page.enable", {}, sessionId);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK }, sessionId);
  await send("Page.navigate", { url: `${origin}/?quality=${QUALITY}&autoquality=off&stats=1&forcerun=1${QUIET}&${view.q}${EXTRA}` }, sessionId);
  const started = Date.now();
  while (Date.now() - started < 120_000 && !(await evaluate<boolean>("!!document.querySelector('.game-hint')"))) await wait(100);
  await wait(3000); // late models, their warm-up, the first frames
  if (PROFILE) {
    await send("Profiler.enable", {}, sessionId);
    await send("Profiler.setSamplingInterval", { interval: 200 }, sessionId);
    await send("Profiler.start", {}, sessionId);
  }
  await evaluate("(window.__frames.times = [], window.__frames.on = true)");
  await wait(SECONDS * 1000);
  const times = await evaluate<number[]>("(window.__frames.on = false, window.__frames.times)");
  const statsText = await evaluate<string>("[...document.querySelectorAll('div')].map((d) => d.textContent).find((t) => / tris · /.test(t ?? '')) ?? ''");
  let hot: string[] = [];
  if (BREAKDOWN) {
    // one frame's draw calls, by what drew them: the top named group under the scene, and the material
    await evaluate(`(() => {
      const { renderer } = window.__mall;
      const original = renderer.renderBufferDirect;
      const counts = (window.__calls = {});
      let left = 1;
      requestAnimationFrame(() => { left = 0; });
      renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
        if (left) {
          const names = [];
          for (let o = object; o; o = o.parent) names.push(o.name || o.type);
          // the outermost ancestor with a name of its own (unnamed groups and the scene are skipped), else the object's type
          const named = names.slice(0, -1).filter((n) => !/^(Group|Object3D|Scene|Mesh|InstancedMesh|BatchedMesh)$/.test(n));
          const top = named.length ? named[named.length - 1] : names[0];
          const key = top + " / " + (object.isInstancedMesh ? "instanced " : object.isBatchedMesh ? "batched " : "") + (material.name || material.type);
          const c = (counts[key] ??= { calls: 0, tris: 0 });
          c.calls++;
          const n = geometry.index ? geometry.index.count : geometry.attributes.position?.count ?? 0;
          // a batch draws its listed ranges (counted in indices), not its whole buffer
          if (object.isBatchedMesh) for (let k = 0; k < object._multiDrawCount; k++) c.tris += object._multiDrawCounts[k] / 3;
          else c.tris += (n / 3) * (object.isInstancedMesh ? object.count : 1);
        }
        return original.apply(this, arguments);
      };
    })()`);
    await wait(500);
    const counts = await evaluate<Record<string, { calls: number; tris: number }>>("window.__calls");
    const rows = Object.entries(counts).sort((a, b) => b[1].calls - a[1].calls);
    const byTop = new Map<string, { calls: number; tris: number }>();
    for (const [k, v] of rows) {
      const top = k.split(" / ")[0];
      const t = byTop.get(top) ?? { calls: 0, tris: 0 };
      byTop.set(top, { calls: t.calls + v.calls, tris: t.tris + v.tris });
    }
    hot.push(...[...byTop].sort((a, b) => b[1].calls - a[1].calls).map(([k, v]) => `    ${String(v.calls).padStart(4)} calls ${String(Math.round(v.tris)).padStart(8)} tris  [${k}]`));
    hot.push(...rows.slice(0, 25).map(([k, v]) => `      ${String(v.calls).padStart(4)} ${String(Math.round(v.tris)).padStart(8)}  ${k}`));
  }
  if (PROFILE) {
    const { profile } = (await send("Profiler.stop", {}, sessionId)) as { profile: { nodes: ProfileNode[]; samples: number[]; timeDeltas: number[] } };
    const self = new Map<string, number>();
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    profile.samples.forEach((id, i) => {
      const n = byId.get(id)!;
      const f = n.callFrame;
      const key = `${f.functionName || "(anon)"} ${f.url.split("/").pop()}:${f.lineNumber + 1}:${f.columnNumber + 1}`;
      self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
    });
    const total = [...self.values()].reduce((s, v) => s + v, 0);
    hot = [...self]
      .filter(([k]) => !/^\((idle|program|garbage collector)\)/.test(k))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([k, v]) => `    ${((v / total) * 100).toFixed(1).padStart(5)}%  ${v.toFixed(0).padStart(5)} ms  ${k}`);
    const gc = [...self].filter(([k]) => k.startsWith("(garbage collector)")).reduce((s, [, v]) => s + v, 0);
    hot.unshift(`    GC ${gc.toFixed(0)} ms of ${total.toFixed(0)} ms sampled`);
  }
  await send("Target.closeTarget", { targetId });
  await send("Target.disposeBrowserContext", { browserContextId });
  return { times, statsText, hot };
}

const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? NaN;
console.log(`frame bench: quality ${QUALITY}${FINISH ? ", with GPU time (gl.finish)" : ""}, ${SECONDS} s per view`);
console.log(`${"view".padEnd(14)} ${"frames".padStart(6)} ${"median".padStart(8)} ${"p95".padStart(8)} ${"max".padStart(8)}   draw calls / triangles`);
for (const view of VIEWS.filter((v) => !ONLY || ONLY.includes(v.name))) {
  const { times, statsText, hot } = await measure(view);
  const calls = statsText.match(/([\d,.]+) tris · (\d+) calls/);
  console.log(
    `${view.name.padEnd(14)} ${String(times.length).padStart(6)} ${pct(times, 0.5).toFixed(2).padStart(6)}ms ${pct(times, 0.95).toFixed(2).padStart(6)}ms ${Math.max(...times).toFixed(1).padStart(6)}ms   ${calls ? `${calls[2]} calls, ${calls[1]} tris` : "(no stats)"}`,
  );
  for (const line of hot) console.log(line);
}
chrome.kill();
server.close();
socket.close();
