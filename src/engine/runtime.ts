import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { AtriumTracker } from "./atrium";
import { createAudio } from "./audio";
import { NavGrid, type NavData } from "./nav";
import { Doors } from "./doors";
import { EXIT_MIN, EXIT_FLAGS, LOBBY_ARRIVAL, MAIN_DOORS, atMainDoors, exitVisibility, mainDoorsRule, seesMainDoors } from "./exits";
import { createExitView } from "./exit-view";
import { GARAGE, atExit, atGoal, generateGarage, resolveGarage, type GarageLayout } from "./garage-gen";
import { createGarageView, type GarageView } from "./garage-view";
import { CAMERAS, Monitoring, SECURITY, consoleInReach } from "./security";
import { createSecurityView } from "./security-view";
import { NOTES, noteInReach, type Note } from "./notes";
import { createNotesView } from "./notes-view";
import { Watchers } from "./watchers";
import { createWatchersView } from "./watchers-view";
import { Apparition, GIRL, GirlDirector, pickGirlSpot } from "./girl";
import { createGirlView } from "./girl-view";
import { Exploration, GuardRounds, ROUNDS, cueEffect } from "./guard-rounds";
import { GuardScene, lineTime, GUARD_SCENE, placeAhead } from "./guard-scene";
import { createGuardView } from "./guard-view";
import { Fail, FAIL, pickWakeSpot } from "./fail";
import { Hiding, HIDING, headingToYaw, spotsFromProps, yawToHeading } from "./hiding";
import { setBakedAO, styleBlockout } from "./materials";
import { LoadProgress } from "./load-progress";
import { NoiseDirector, pickNoiseSpot } from "./night-noise";
import { createNoiseWorld, type NoiseWorld } from "./noise-view";
import { isTouchDevice, lookDelta } from "./touch";
import { createPost } from "./post";
import { loadProps, type Props } from "./props";
import { Sanity, stillLook } from "./sanity";
import { createSaveStore, emptyProgress, type SaveSlot } from "./save";
import { Shadow, type PlayerSense } from "./shadow";
import { createShadowView } from "./shadow-view";
import { createSky } from "./sky";
import { es } from "../strings/es-CR";
import { Walk, FLOOR_HEIGHT, PLAYER_RADIUS } from "./walk";
import { FrameGovernor, pickInitialQuality } from "./auto-quality";
import { QUALITY_LEVELS, QUALITY_PRESETS, isQualityLevel, loadAutoQuality, loadQuality, saveAutoQuality, saveQuality, type QualityLevel } from "./quality";
import { loadView, normalizeView, saveView, type ViewSettings } from "./view";

export interface PlayerStatus {
  floor: number;
  /** Position in floor-plan meters (x east, y north). */
  x: number;
  y: number;
  /** Flashlight charge, 0 to 1, and whether the light is on. */
  charge: number;
  flashlightOn: boolean;
  /** What E would do right now, if anything: use a door, crawl into a hiding spot, or crawl out of one. */
  prompt: "interact" | "hide" | "leave" | "read" | "close" | "monitor" | null;
}

export interface RuntimeOptions {
  onLockChange?: (locked: boolean) => void;
  onStatus?: (status: PlayerStatus) => void;
  /** A short-lived message for the HUD. */
  onNotice?: (notice: "doorLocked" | "checkpoint" | "caught" | "garageDone") => void;
  /** A line of speech to show as a subtitle (the guard), or null to clear it. */
  onSubtitle?: (text: string | null) => void;
  /** The note being read (title and lines of text), or null when it is closed. */
  onNote?: (note: { title: string; body: string[] } | null) => void;
  /** The security monitors: what the screen overlay shows (the selected camera's label, a clock, how much static), or null when closed. */
  /** The game is won: the guard led the player out and the mall let them go. */
  onEnding?: (ending: "guard" | "garage" | "main") => void;
  onMonitor?: (view: { label: string; index: number; total: number; glitch: number; clock: string } | null) => void;
  /** Loading progress for the loading screen: 0 to 1, `ready` once everything is loaded and warmed up, `error` if the mall could not load. */
  /** The game lowered the graphics preset by itself because frames were slow. */
  onQualityChange?: (level: QualityLevel) => void;
  onLoad?: (state: { progress: number; ready: boolean; error: boolean }) => void;
}

export interface Runtime {
  requestLock(): void;
  /** True on a phone or tablet: the game then shows touch controls and does not use the pointer lock. */
  readonly isTouch: boolean;
  /** Touch: the walking stick (forward and strafe -1 to 1, run), the look drag in pixels, a button, and pause. */
  setTouchMove(forward: number, strafe: number, run: boolean): void;
  touchLook(dx: number, dy: number): void;
  touchPress(button: "interact" | "flashlight" | "left" | "right"): void;
  touchPause(): void;
  getQuality(): QualityLevel;
  /** Applies a preset right away and remembers it for next time. */
  setQuality(level: QualityLevel): void;
  /** Manual save (pause menu). "blocked" while the shadow hunts; "unsaved" if the browser will not keep it past this visit. */
  save(): "saved" | "unsaved" | "blocked";
  /** Loads a slot: the pause menu's manual save, or the last checkpoint (what being caught returns to). False if there is none. */
  load(slot: SaveSlot): boolean;
  /** When a slot was saved (ms since 1970), or null if it is empty. */
  savedAt(slot: SaveSlot): number | null;
  getView(): ViewSettings;
  /** Applies view settings right away and remembers them for next time. */
  setView(view: ViewSettings): void;
  dispose(): void;
}

const EYE_HEIGHT = 1.65;
const WALK_SPEED = 3.2;
const RUN_SPEED = 7;
const LOOK_SPEED = 0.002; // radians per mouse count, times the sensitivity setting
const ACCEL = 12; // how fast the walk speed eases in and out (1/s): about 0.1 s to reach it, never a jolt
const FOV = 80; // vertical degrees: about 107 horizontal at 16:9. A narrow view is a main cause of motion sickness
const RUN_FOV = 85; // widens a little while running (camera effects only)
const FOV_EASE = 6; // 1/s
const BOB_FREQ = 3.6; // head bob phase per meter walked
const BOB_WALK = 0.018; // head bob height in meters (camera effects only)
const BOB_RUN = 0.045;
const BOB_EASE = 8; // the bob fades in and out instead of snapping when the player starts or stops (1/s)
const MAX_DT = 0.05; // a long frame moves the player at most this much time, so a hitch never teleports the view
const MOUSE_SPIKE = 400; // counts in one event: more is the browser glitching (seen in Chrome), not a hand
const FLASH_INTENSITY = 60;
const FLASH_DRAIN = 1 / 120; // charge per second while on: 2 minutes of light
const FLASH_RECHARGE = 1 / 90; // charge per second while off: 90 seconds to refill
const FLASH_MIN_ON = 0.1; // can't switch on below this
const FLASH_DIM_BELOW = 0.2; // the beam fades out under this charge
const CAMERA_FOLLOW = 18; // how fast the eye follows the feet over steps (1/s)
const BLOCKOUT_URL = "./models/mall_blockout.glb";
const AO_URL = "./models/ao.png";
const PROPS_URL = "./models/props.json"; // built by scripts/build-props.mts
const NAV_URL = "./models/nav.json"; // built by scripts/build-nav.mts: the shadow walks on it

// Plan coordinates (meters). Floor 1 starts in the entrance lobby; the others at the west hall.
// Debug keys 1/2/3 jump to these until stairs and elevators exist.
const SPAWNS: { x: number; y: number }[] = [
  { x: 72, y: 28 },
  { x: 48, y: 100 },
  { x: 48, y: 100 },
];

/** First-person walk through the mall blockout: pointer-lock look, WASD, BVH wall collision. No React in here. */
export function createRuntime(root: HTMLElement, options: RuntimeOptions = {}): Runtime {
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  root.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04060a); // near black with a blue tint: this is the night
  scene.fog = new THREE.Fog(0x04060a, 6, 70);
  const sky = createSky(); // the night outside the glass; the fog does not touch it
  scene.add(sky.mesh);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 250);
  camera.rotation.order = "YXZ";

  const params = new URLSearchParams(window.location.search);
  const urlQuality = params.get("quality"); // debug: ?quality=low|medium|high (not saved)
  const baseFov = parseFloat(params.get("fov") ?? "") || FOV; // debug: ?fov=<vertical degrees>
  camera.fov = baseFov;
  let view = loadView();

  renderer.toneMappingExposure = parseFloat(params.get("exposure") ?? "") || 1.6; // debug: ?exposure=<number>
  const ambientLevel = parseFloat(params.get("ambient") ?? "");
  const isTouch = params.get("touch") === "1" || isTouchDevice({ coarsePointer: typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches, maxTouchPoints: navigator.maxTouchPoints, mobileUA: /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) }); // debug: ?touch=1 forces touch mode
  const touchMove = { forward: 0, strafe: 0, run: false };
  const exploration = params.get("epx") === "1"; // debug: ?epx=1 is exploration mode: the flashlight never runs out
  const lodOverride = parseFloat(params.get("lod") ?? ""); // debug: ?lod=<meters> (0 draws every kit piece far, 999 near)
  // debug: ?stats=1 shows triangles and draw calls per frame (all passes) in the corner
  const stats = params.get("stats") ? document.createElement("div") : null;
  if (stats) {
    stats.style.cssText = "position:absolute;left:8px;bottom:8px;z-index:10;font:12px monospace;color:#9f9;background:#000a;padding:2px 6px;pointer-events:none";
    root.append(stats);
    renderer.info.autoReset = false; // the post passes render several times a frame: count them all
  }
  // Faint cool sky glow from above, darker blue-grey bounce from below (art doc: never pure black).
  const hemi = new THREE.HemisphereLight(0x4a5a78, 0x10141c, Number.isFinite(ambientLevel) ? ambientLevel : 2.4); // debug: ?ambient=<intensity>
  const hemiBase = hemi.intensity;
  scene.add(hemi);
  const torch = new THREE.SpotLight(0xfff2d0, FLASH_INTENSITY, 40, Math.PI / 5, 0.4);
  torch.position.set(0, 0, 0);
  torch.target.position.set(0, 0, -1);
  camera.add(torch, torch.target);
  scene.add(camera);

  const post = createPost(renderer, scene, camera);
  let blockout: THREE.Object3D | null = null;
  let props: Props | null = null;
  // The preset: ?quality= (debug), else the player's own saved choice, else where the game settled last time, else a guess
  // from the device. Only the last two are automatic: the governor then lowers the preset one level whenever frames
  // run slow (never raises it), and a pause-menu choice turns that off. ?autoquality=off disables the governor.
  const gl = renderer.getContext();
  const gpuInfo = gl.getExtension("WEBGL_debug_renderer_info");
  const nav2 = navigator as Navigator & { deviceMemory?: number };
  const device = {
    mobile: /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 820),
    cores: navigator.hardwareConcurrency || 0,
    memoryGB: nav2.deviceMemory ?? 0,
    gpu: gpuInfo ? String(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL)) : "",
  };
  const chosen = loadQuality();
  let autoQuality = !isQualityLevel(urlQuality) && chosen === null && params.get("autoquality") !== "off";
  let quality: QualityLevel = isQualityLevel(urlQuality) ? urlQuality : (chosen ?? loadAutoQuality() ?? pickInitialQuality(device));
  const governor = new FrameGovernor();
  const applyQuality = () => {
    const preset = QUALITY_PRESETS[quality];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.maxPixelRatio));
    (scene.fog as THREE.Fog).far = preset.fogFar;
    torch.distance = preset.torchDistance;
    post.setSettings({ bloom: preset.bloom, film: preset.film });
    if (blockout) styleBlockout(blockout, preset.detail);
    if (props) styleBlockout(props.group, preset.detail);
    resize();
  };

  // Player state. Plan y is north, so the three.js z axis is -y.
  const num = (key: string, fallback: number) => {
    const v = parseFloat(params.get(key) ?? "");
    return Number.isFinite(v) ? v : fallback;
  };
  // `floor` is derived from the player's height each frame (see the tick); it starts from the spawn.
  let floor = Math.min(3, Math.max(1, Math.round(num("floor", 1)))) - 1;
  const player = new THREE.Vector3(num("x", SPAWNS[floor].x), floor * FLOOR_HEIGHT, -num("y", SPAWNS[floor].y));
  const walk = new Walk(player);
  let eyeY = NaN; // smoothed camera height; NaN = snap to the player next frame
  let yaw = THREE.MathUtils.degToRad(num("yaw", 0));
  let pitch = THREE.MathUtils.degToRad(num("pitch", 0));
  const velocity = new THREE.Vector2(); // horizontal, x and three.js z, meters per second

  // Saving (save.ts). `progress` is what the notes, guard and exit systems will fill in as they get built.
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    // blocked: saves live in memory for this visit
  }
  const store = createSaveStore(storage);
  const atrium = new AtriumTracker();
  atrium.reset(player.x, -player.z);
  const progress = emptyProgress();
  let shadow: Shadow | null = null; // made once the nav data has loaded (the game works without it, just without the shadow)
  const hunted = () => (shadow?.hunting ?? false) || fail.state !== "playing"; // manual saves are refused while it hunts, and during a fail
  const snapshot = () => ({ area: "mall" as const, x: player.x, y: -player.z, height: player.y, yaw, notesRead: [...progress.notesRead], guard: progress.guard, exits: [...progress.exits] });
  let walked = 0; // meters, drives the head bob phase
  let flashOn = true;
  let crouch = 0; // 0 standing, 1 fully hidden: lowers the eye
  let bob = 0; // current head bob height, eased toward the target

  const sanity = new Sanity();
  const startSanity = parseFloat(params.get("sanity") ?? ""); // debug: ?sanity=<0 to 1> starts at that level
  if (Number.isFinite(startSanity)) {
    sanity.set(startSanity);
    sanity.snap(); // shown at once, even before the first frame the player is in control of
  }
  const audio = createAudio();
  const doors = new Doors({
    onCreak: (x, y, z) => audio.creak(x, y, z),
    onSlam: (x, y, z) => audio.slam(x, y, z),
    onLocked: (x, y, z) => {
      audio.rattle(x, y, z);
      options.onNotice?.("doorLocked");
    },
  });
  const hiding = new Hiding();
  // Night noises: chairs and bins that tip over or scrape when the player is not looking (night-noise.ts).
  // ?noise=off stops them, ?noise=now brings the first one in 3 s, key N makes one now.
  const noiseMode = params.get("noise");
  const noiseDirector = new NoiseDirector();
  noiseDirector.enabled = noiseMode !== "off";
  if (noiseMode === "now") noiseDirector.soon(3);
  let noiseWorld: NoiseWorld | null = null;
  // The girl in white (girl.ts): rare, brief apparitions ahead of the player; never moves, never chases. ?girl=off stops her,
  // ?girl=now brings the first in 3 s, key U calls her now, ?girlat=x,y places her there on the starting floor (screenshots).
  // The watchers (watchers.ts): ordinary-looking people who creep closer when the player does not look at them and freeze
  // when they do; sanity drains while they are in view. They come as sanity falls. ?watchers=off disables them,
  // key Y adds one 20 m away now, ?watchersat=x,y,look places one (screenshots).
  const watchers = new Watchers();
  watchers.enabled = params.get("watchers") !== "off";
  const watchersView = createWatchersView();
  scene.add(watchersView.object);
  // The elusive exits (exits.ts): the garage (answer the payphone, the gate rises, up the ramp) and the main doors (seen from the
  // atrium railing; the way down leads elsewhere, the way UP from floor 2 opens them). Exits fade as sanity drops. `progress.exits`
  // (saved) holds what was seen and opened. ?exit=main|garage opens that exit's last step at once (debug).
  const exitView = createExitView();
  scene.add(exitView.object);
  const has = (flag: string) => progress.exits.includes(flag);
  const mark = (flag: string) => {
    if (!progress.exits.includes(flag)) progress.exits.push(flag);
  };
  let lastFloor = floor;
  let mainSeenFor = 0;
  let garageStage = 0; // 0 the phone rings, 1 answered (the gate is rising), 2 the gate is up
  let garageGateT = 0;
  let garageBoxes: GarageLayout["boxes"] = [];
  const endGame = (kind: "guard" | "garage" | "main", delayMs: number) => {
    if (ended) return;
    ended = true;
    setTimeout(() => {
      options.onEnding?.(kind);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    }, delayMs);
  };
  // The guard's rounds and the guard ending (guard-rounds.ts): after the opening he is gone; once the player has scouted enough
  // he returns and patrols; audio cues come first. Meeting him (within 3.6 m, in sight) starts the escort to the main doors and
  // the ending. ?rounds=now brings him back at once, key B calls him near, ?roundsat=x,y,floor places him (screenshots).
  const scouting = new Exploration();
  const rounds = new GuardRounds();
  const roundsForce = params.get("rounds") === "now";
  let meet: { line: number; t: number } | null = null; // the dialogue of the meeting
  let ended = false;
  // The security console and its monitors (security.ts): E at the console looks through the mall's cameras (the game's own
  // camera moves to the CCTV spot, in night vision); left and right change camera; E or Esc leaves. ?monitor=1 starts
  // looking through the feeds (?cam=<n> picks the camera), for screenshots.
  const monitoring = new Monitoring();
  const securityView = createSecurityView();
  scene.add(securityView.object);
  let monitorKey = ""; // what the HUD last got, so it is only told when something changes
  let radioWarned = false;
  let monitorStart = params.get("monitor") === "1";
  const stopMonitoring = () => {
    if (!monitoring.active) return;
    monitoring.exit();
    monitorKey = "";
    options.onMonitor?.(null);
    if (radioWarned) options.onSubtitle?.(null);
    radioWarned = false;
  };
  // Notes lying about the mall (notes.ts): E reads one, E again closes it; the player stands still while reading, and the
  // world goes on. Which were read is saved in `progress.notesRead`.
  const notesView = createNotesView(NOTES);
  scene.add(notesView.object);
  let reading: Note | null = null;
  const closeNote = () => {
    if (!reading) return;
    reading = null;
    options.onNote?.(null);
  };
  const girlMode = params.get("girl");
  const girlDirector = new GirlDirector();
  girlDirector.enabled = girlMode !== "off";
  if (girlMode === "now") girlDirector.soon(3);
  const girlView = createGirlView();
  scene.add(girlView.object);
  let apparition: Apparition | null = null;
  const guardView = createGuardView();
  scene.add(guardView.object); // with its light (at intensity 0 until he is on stage), so no shader recompiles when he appears
  // The opening: the guard is the first thing the player sees. Skipped by any debug start (?x ?y ?floor), by ?guard=off, and on a
  // game that has already met him; ?guard=now plays it from wherever the game starts.
  const guardParam = params.get("guard");
  let opening = guardParam === "off" ? "skip" : guardParam === "now" || !["x", "y", "floor"].some((k) => params.has(k)) ? "ready" : "skip";
  let guardScene: GuardScene | null = null;
  const guardAt = { x: 0, y: 0 };
  let guardLine: number | null = null;
  const frustum = new THREE.Frustum();
  const guardSphere = new THREE.Sphere();
  const guardPoint = new THREE.Vector3();
  const fail = new Fail();
  // Two areas: the mall, and the parking garage (a level of its own, garage-gen.ts and garage-view.ts). The garage is
  // built once at load, hidden, and swapped in behind a fade. Entered through the secret door on floor 2 when the
  // mall opens it (or debug key P / ?area=garage), left by reaching the payphone or by fainting.
  let area: "mall" | "garage" = "mall";
  let garage: { layout: GarageLayout; view: GarageView } | null = null;
  const garageSeedParam = params.get("garageseed"); // debug: ?garageseed=random or a number; the default seed is fixed
  const garageSeed = garageSeedParam === "random" ? Math.floor(Math.random() * 1e9) : Number.isFinite(parseInt(garageSeedParam ?? "", 10)) ? parseInt(garageSeedParam ?? "", 10) : GARAGE.SEED;
  const GARAGE_DRAIN = 1 / 220; // sanity per second lost in the garage: full to empty in under four minutes if lost
  const GARAGE_DOOR = { id: "f2_garage", x: 13.5, y: 84 };
  const MALL_RETURN = { floor: 1, x: 13.5, y: 88 }; // back in the parking strip, north of the door
  /** In the garage, standing under a working tube counts as light for sanity (like a lit area did). */
  const litByTube = (lay: GarageLayout, x: number, y: number) => lay.lights.some((l) => l.state === "on" && Math.hypot(l.x - x, l.y - y) < 3.5);
  let exitDebug = params.get("exit") ?? "";
  let roundsAtPending = params.has("roundsat");
  let watchersAtPending = params.has("watchersat");
  let girlAtPending = params.has("girlat");
  let ringTimer = 0;
  let startInGarage = params.get("area") === "garage"; // debug: ?area=garage starts there, once everything has loaded
  // The black of a fail (caught, fainted): a plain overlay, so it works on every quality preset, under the HUD text (z-index 5).
  const blackout = document.createElement("div");
  blackout.style.cssText = "position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:2";
  root.append(blackout);
  let nav: NavGrid | null = null; // the shadow's map, also used to pick where the player wakes up after fainting
  const shadowView = createShadowView();
  scene.add(shadowView.object);
  const shadowSound = audio.shadow();
  const shadowMode = params.get("shadow"); // debug: ?shadow=off (it never comes), ?shadow=now (it comes within seconds)
  doors.auto = params.get("doors") !== "off"; // debug: ?doors=off stops the mall moving doors by itself

  // Shader warm-up (card "Compile shaders at load time"): three.js builds a material's program the first time it is
  // drawn, which can freeze a frame mid-game (the first frame the shadow, the guard or a fallen chair shows up).
  // After loading, everything that can ever appear is made visible once and compiled, then hidden again, and the
  // post-processing passes render one frame. ?precompile=off skips it (to compare); ?stats=1 shows how long it took.
  let warmMs = -1;
  let worstNow = 0; // ms
  let worstShown = 0;
  let worstSince = performance.now();
  let warmDone = false; // the warm-up changes what is visible while it runs, so nothing else may show or hide areas until it is over
  const warmUp = async () => {
    if (params.get("precompile") === "off") {
      warmDone = true;
      return;
    }
    const t0 = performance.now();
    const asleep = [shadowView.object, guardView.object, ...(garage ? [garage.view.group] : [])].filter((o) => !o.visible);
    asleep.forEach((o) => (o.visible = true));
    // A loose chair and a bin of each kind: they are plain meshes, a different shader variant from the instanced kit pieces.
    const mute = { onImpact: () => {}, onScrape: () => {}, walkable: () => true };
    noiseWorld?.spawn("chair_tip", { x: 0, y: 0, heading: 0 }, 0, mute, () => true);
    noiseWorld?.spawn("bin_tip", { x: 0, y: 0, heading: 0 }, 0, mute, () => true);
    try {
      await renderer.compileAsync(scene, camera);
    } catch (err) {
      console.error("Shader warm-up failed", err);
    }
    noiseWorld?.clear();
    asleep.forEach((o) => (o.visible = false));
    post.render(0); // bloom and film compile on their first render
    warmMs = performance.now() - t0;
    warmDone = true;
  };

  // Loading progress (load-progress.ts): the weights are about each part's share of the wait (the mall is 1.2 MB, the kit
  // pieces about 1 MB, the rest small, then the shader warm-up).
  const load = new LoadProgress([
    { name: "mall", weight: 5 },
    { name: "props", weight: 4 },
    { name: "ao", weight: 0.3 },
    { name: "nav", weight: 0.3 },
    { name: "extra", weight: 0.6 },
    { name: "warm", weight: 2 },
  ]);
  let lastAnnounced = -1;
  const announce = (error = false) => {
    const progress = load.value;
    if (!error && progress === lastAnnounced) return;
    lastAnnounced = progress;
    options.onLoad?.({ progress, ready: load.complete && !error, error });
  };
  const MALL_BYTES_GUESS = 1_300_000; // when the server does not say how long the file is
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  announce();
  void (async () => {
    try {
      // The props are optional: a missing or broken props file must not stop the mall from loading.
      const [gltf, loadedProps, ao] = await Promise.all([
        loader.loadAsync(BLOCKOUT_URL, (e) => {
          load.report("mall", e.loaded, e.lengthComputable && e.total > 0 ? e.total : MALL_BYTES_GUESS);
          announce();
        }).then((g) => (load.finish("mall"), announce(), g)),
        loadProps(
          PROPS_URL,
          async (url) => (await loader.loadAsync(url)).scene,
          (done, total) => {
            load.report("props", done, total);
            announce();
          },
        )
          .catch((err) => {
            console.error("Could not load the props", err);
            return null;
          })
          .then((p) => (load.finish("props"), announce(), p)),
        new THREE.TextureLoader()
          .loadAsync(AO_URL)
          .catch((err) => {
            console.error("Could not load the baked occlusion", err);
            return null;
          })
          .then((t) => (load.finish("ao"), announce(), t)),
      ]);
      setBakedAO(ao); // before the first styled frame: the shader samples it
      gltf.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const kind = (o.material as THREE.Material).name; // chunks share the material's name; node names are made unique
        if (kind === "barrier") o.visible = false; // collision only
        if (kind === "glass" || kind === "rails") o.renderOrder = 1;
      });
      scene.add(gltf.scene);
      blockout = gltf.scene;
      styleBlockout(gltf.scene, QUALITY_PRESETS[quality].detail);
      if (loadedProps) {
        scene.add(loadedProps.group);
        styleBlockout(loadedProps.group, QUALITY_PRESETS[quality].detail); // the kit pieces get the same surface detail
        props = loadedProps;
      }
      doors.load(gltf.scene);
      const piece = (name: string) => loader.loadAsync(`./models/kit/${name}.glb`).then((g) => g.scene).catch(() => null); // optional: no model, no event of that kind
      const [chairPiece, binPiece] = await Promise.all([piece("chair_loose"), piece("trash_bin")]);
      load.finish("extra");
      announce();
      noiseWorld = createNoiseWorld({ chair: chairPiece, bin: binPiece });
      scene.add(noiseWorld.object);
      styleBlockout(noiseWorld.object, QUALITY_PRESETS[quality].detail);
      if (params.get("noiserest") === "1") {
        // debug (screenshots, where time stands still): a chair tipped back, a bin on its side and a slid chair, already at rest 2 to 4 m ahead
        const ahead = (d: number, side: number) => ({ x: player.x + -Math.sin(yaw) * d + Math.cos(yaw) * side, y: -player.z + Math.cos(yaw) * d + Math.sin(yaw) * side });
        const mute = { onImpact: () => {}, onScrape: () => {}, walkable: () => true };
        noiseWorld.spawn("chair_tip", { ...ahead(2.5, -0.8), heading: yawToHeading(yaw) + 0.5 }, floor, mute, () => true);
        noiseWorld.spawn("bin_tip", { ...ahead(3.5, 0.9), heading: yawToHeading(yaw) - 0.8 }, floor, mute, () => true);
        noiseWorld.spawn("chair_slide", { ...ahead(4.2, -0.2), heading: yawToHeading(yaw) + 2.4 }, floor, mute, () => true);
        for (let i = 0; i < 300; i++) noiseWorld.update(1 / 60, mute);
      }
      if (loadedProps) hiding.spots = spotsFromProps(loadedProps.instances, FLOOR_HEIGHT);
      if (params.get("hide") === "1") {
        // debug: ?hide=1 starts already hidden in the first spot on the starting floor (for screenshots, where time stands still)
        const first = hiding.spots.find((s) => s.floor === floor);
        if (first) {
          const entry = { spot: first, end: 1 as const };
          hiding.enter(entry, first.x + first.ax * HIDING.GATE, first.y + first.ay * HIDING.GATE, yaw);
          const pose = hiding.update(HIDING.ENTER_TIME, yaw);
          if (pose) {
            player.set(pose.x, floor * FLOOR_HEIGHT, -pose.y);
            yaw = pose.yaw;
            crouch = 1;
            flashOn = false;
          }
        }
      }
      walk.load(gltf.scene, [...(loadedProps?.colliders ?? []), securityView.collider()]);
      try {
        nav = NavGrid.fromData((await (await fetch(NAV_URL)).json()) as NavData);
        const made = new Shadow(nav);
        made.director = shadowMode !== "off";
        if (shadowMode === "now") made.scheduleSpawn(3);
        const at = (params.get("shadowat") ?? "").split(",").map(parseFloat); // debug: ?shadowat=x,y puts it there on the starting floor, facing the player
        if (at.length === 2 && at.every(Number.isFinite)) made.appearAt(floor, at[0], at[1], Math.atan2(-player.z - at[1], player.x - at[0]), true);
        shadow = made;
      } catch (err) {
        console.error("Could not load the navigation data; there will be no shadow", err);
      }
      load.finish("nav");
      announce();
      garage = (() => {
        try {
          const layout = generateGarage(garageSeed);
          const view = createGarageView(layout);
          view.group.visible = false;
          scene.add(view.group);
          return { layout, view };
        } catch (err) {
          console.error("Could not build the garage", err);
          return null;
        }
      })();
      await warmUp();
      load.finish("warm");
      announce();
    } catch (err) {
      console.error("Could not load the mall blockout", err);
      announce(true);
    }
  })();

  const keys = new Set<string>();
  let locked = false;
  let charge = 1;
  const playerSense = (): PlayerSense => ({ x: player.x, y: -player.z, floor, speed: Math.hypot(velocity.x, velocity.y), flashlightOn: flashOn && charge > 0, hidden: hiding.hidden });
  const restore = (slot: SaveSlot): boolean => {
    const saved = store.read(slot);
    if (!saved || saved.area !== "mall") return false; // the garage is its own level, not built yet
    hiding.reset();
    guardScene?.finish(); // a load is not the opening
    lastFloor = Math.min(2, Math.max(0, Math.floor((saved.height + 0.6) / FLOOR_HEIGHT)));
    opening = "skip";
    player.set(saved.x, saved.height, -saved.y);
    yaw = saved.yaw;
    pitch = 0;
    walk.fallSpeed = 0;
    velocity.set(0, 0);
    eyeY = NaN;
    progress.notesRead = [...saved.notesRead];
    notesView.setRead(progress.notesRead);
    progress.guard = saved.guard;
    progress.exits = [...saved.exits];
    sanity.set(1); // sanity and the flashlight charge are not saved: they start fresh
    sanity.snap();
    charge = 1;
    atrium.reset(saved.x, saved.y); // no checkpoint from the load itself
    shadow?.reset(30); // whatever was hunting is gone; it may come back later
    return true;
  };

  /** Whether the player cannot see the plan point right now: outside the camera's view, or behind a wall. */
  const unseen = (x: number, y: number, f: number) =>
    f !== floor || !nav || !nav.sees(floor, player.x, -player.z, x, y) || !frustum.setFromProjectionMatrix(projView).intersectsSphere(guardSphere.set(guardPoint.set(x, f * FLOOR_HEIGHT + 0.5, -y), 1.2));
  const noiseHooks = {
    onImpact: (x: number, y: number, z: number, strength: number) => audio.clatter(x, y, z, strength),
    onScrape: (x: number, y: number, z: number, seconds: number) => audio.scrape(x, y, z, seconds),
    walkable: (f: number, x: number, y: number) => nav?.walkable(f, x, y) ?? false,
  };
  /** One night noise, now, out of the player's sight. False if there was nowhere to put it. */
  const fireNoise = (): boolean => {
    if (!noiseWorld || !nav) return false;
    const spot = pickNoiseSpot(nav, props?.instances.table_set ?? [], FLOOR_HEIGHT, floor, player.x, -player.z, (x, y) => unseen(x, y, floor), Math.random);
    return spot ? noiseWorld.spawn(noiseDirector.pick(), spot, floor, noiseHooks, unseen) : false;
  };

  /** Shows one area and hides the other. */
  const showArea = (next: "mall" | "garage") => {
    area = next;
    const inMall = next === "mall";
    if (blockout) blockout.visible = inMall;
    if (props) props.group.visible = inMall;
    if (noiseWorld) noiseWorld.object.visible = inMall;
    sky.mesh.visible = inMall;
    notesView.object.visible = inMall;
    securityView.object.visible = inMall;
    if (!inMall) {
      closeNote();
      stopMonitoring();
      watchers.clear();
      apparition = null;
      girlView.update(0, 0, 0, 0, 0, 0);
      shadowView.object.visible = false;
      guardView.update(0, 0, 0, 0, false, false, 0);
    }
    if (garage) garage.view.group.visible = !inMall;
  };
  const enterGarage = () => {
    if (!garage) return;
    guardScene?.finish();
    opening = "skip";
    hiding.reset();
    shadow?.reset(60);
    showArea("garage");
    garageStage = 0;
    garageBoxes = [...garage.layout.boxes]; // the gate is in the collision until the telephone has been answered
    garage.view.setGate(0);
    lastFloor = 0;
    const sp = garage.layout.spawn;
    floor = 0;
    player.set(sp.x, 0, -sp.y);
    yaw = headingToYaw(sp.heading);
    pitch = 0;
    velocity.set(0, 0);
    walk.fallSpeed = 0;
    eyeY = NaN;
    ringTimer = -8; // the phone starts ringing a little after the player arrives
  };
  const leaveGarage = () => {
    if (area !== "garage") return;
    showArea("mall");
    sanity.setDrain("garage", 0);
    lastFloor = floor;
  };

  /** She appears now, ahead of the player. False if there is nowhere in sight to put her. */
  const summonGirl = (): boolean => {
    if (!nav || apparition || area !== "mall") return false;
    const spot = pickGirlSpot(nav, floor, player.x, -player.z, yawToHeading(yaw), Math.random);
    if (!spot) return false;
    apparition = new Apparition("corridor", spot, girlDirector.stay());
    sanity.drain(GIRL.START_DRAIN);
    audio.whisper(spot.x, floor * FLOOR_HEIGHT + 1.1, -spot.y);
    return true;
  };

  /** Puts the player somewhere new (a fail's respawn): standing, still, nothing hunting. */
  const placePlayer = (toFloor: number, x: number, y: number, toYaw: number) => {
    hiding.reset();
    guardScene?.finish();
    apparition = null;
    watchers.clear();
    closeNote();
    stopMonitoring();
    floor = toFloor;
    lastFloor = toFloor;
    player.set(x, toFloor * FLOOR_HEIGHT, -y);
    yaw = toYaw;
    pitch = 0;
    walk.fallSpeed = 0;
    velocity.set(0, 0);
    eyeY = NaN;
    atrium.reset(x, y); // no checkpoint from being put here
    shadow?.reset(40);
  };
  /** Runs while the screen is black after a fail. */
  const relocate = () => {
    if (fail.reason === "to_garage") {
      scouting.visitedGarage();
      enterGarage();
      return;
    }
    if (fail.reason === "misled") {
      // the way down never leads to the doors: it leads somewhere else on floors 2 or 3
      const f = 1 + Math.floor(Math.random() * 2);
      const spot = nav?.randomSpot(f, player.x, -player.z, 15, 70, Math.random) ?? null;
      placePlayer(f, spot ? spot[0] : SPAWNS[f].x, spot ? spot[1] : SPAWNS[f].y, Math.random() * Math.PI * 2);
      return;
    }
    if (fail.reason === "main_open") {
      // the way up made no sense, and the mall opens the doors: the player is in the lobby, the doors glowing
      mark(EXIT_FLAGS.mainOpen);
      placePlayer(0, LOBBY_ARRIVAL.x, LOBBY_ARRIVAL.y, headingToYaw(Math.atan2(MAIN_DOORS[0].y - LOBBY_ARRIVAL.y, MAIN_DOORS[0].x - LOBBY_ARRIVAL.x)));
      return;
    }
    if (fail.reason === "escort") {
      // the mall takes the player and the guard to the lobby: the way out is open to those who follow him
      placePlayer(ROUNDS.LOBBY.floor, ROUNDS.LOBBY.x, ROUNDS.LOBBY.y, headingToYaw(Math.atan2(ROUNDS.EXIT.y - ROUNDS.LOBBY.y, ROUNDS.EXIT.x - ROUNDS.LOBBY.x)));
      rounds.placeAtLobby();
      rounds.beginEscort();
      return;
    }
    rounds.reset(); // being caught or fainting sends him away again until the player has scouted enough
    leaveGarage(); // anything else brings the player back to the mall
    if (fail.reason === "to_mall") {
      placePlayer(MALL_RETURN.floor, MALL_RETURN.x, MALL_RETURN.y, 0); // facing north, away from the door
      sanity.set(Math.max(sanity.level, 0.75));
      sanity.snap();
      charge = 1;
      return;
    }
    if (fail.reason === "caught") {
      // back to the last checkpoint, or to the start if there is none yet; a full reset like a load
      if (!restore("checkpoint")) {
        placePlayer(0, SPAWNS[0].x, SPAWNS[0].y, 0);
        sanity.set(1);
        sanity.snap();
        charge = 1;
      }
    } else {
      // fainted: awake somewhere else in the mall, nothing is lost, a little shaken
      const spot = nav ? pickWakeSpot(nav, floor, player.x, -player.z, Math.random) : null;
      if (spot) placePlayer(spot.floor, spot.x, spot.y, Math.random() * Math.PI * 2);
      else placePlayer(floor, SPAWNS[floor].x, SPAWNS[floor].y, 0);
      sanity.set(FAIL.FAINT_SANITY);
      sanity.snap();
      charge = 1;
    }
    flashOn = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    keys.add(e.code);
    if (e.code === "KeyN" && !e.repeat && locked) fireNoise(); // debug: a night noise now
    if (e.code === "KeyB" && !e.repeat && locked && nav && area === "mall") {
      // debug: the guard, near, on his rounds (10 to 16 m away, out of sight if possible)
      rounds.reset();
      const spot = nav.randomSpot(floor, player.x, -player.z, 10, 16, Math.random, (x, y) => unseen(x, y, floor)) ?? nav.randomSpot(floor, player.x, -player.z, 10, 16, Math.random);
      if (spot && rounds.start({ nav, px: player.x, py: -player.z, floor, seenBy: () => false })) {
        rounds.floor = floor;
        rounds.x = spot[0];
        rounds.y = spot[1];
        progress.guard = 2;
      }
    }
    if (e.code === "KeyU" && !e.repeat && locked) summonGirl(); // debug: the girl in white now
    if (e.code === "KeyY" && !e.repeat && locked && nav && area === "mall") {
      // debug: a watcher, 20 m away out of sight if there is such a place, now
      const spot = nav.randomSpot(floor, player.x, -player.z, 14, 26, Math.random, (x, y) => unseen(x, y, floor));
      if (spot) watchers.add(spot[0], spot[1], floor, "shopper", 0);
    }
    if (e.code === "KeyG" && !e.repeat && locked) fail.trigger("faint");
    if (e.code === "KeyP" && !e.repeat && locked && garage) fail.trigger(area === "mall" ? "to_garage" : "to_mall"); // debug // debug: faint now (the garage's sanity-out will do this)
    if (fail.locked) return; // going down or black: nothing else works
    if (monitoring.active && !e.repeat) {
      if (e.code === "ArrowRight" || e.code === "KeyD") monitoring.next();
      if (e.code === "ArrowLeft" || e.code === "KeyA") monitoring.prev();
    }
    if (e.code === "KeyF" && !e.repeat && !hiding.active) {
      if (flashOn) flashOn = false;
      else if (charge >= FLASH_MIN_ON) flashOn = true;
    }
    if ((e.code === "KeyZ" || e.code === "KeyX") && !e.repeat) sanity.set(sanity.level + (e.code === "KeyX" ? 0.1 : -0.1)); // debug
    if (e.code === "KeyE" && !e.repeat && locked) {
      if (monitoring.active) stopMonitoring();
      else if (reading) closeNote();
      else if (hiding.state === "in") hiding.leave();
      else if (!hiding.active) {
        const atConsole = area === "mall" && consoleInReach(player.x, -player.z, floor, yawToHeading(yaw));
        const note = area === "mall" && !atConsole ? noteInReach(NOTES, player.x, -player.z, floor, yawToHeading(yaw)) : null;
        const spot = note || atConsole ? null : hiding.usable(player.x, -player.z, floor, yawToHeading(yaw));
        const door = note || spot || atConsole ? null : doors.usable(player.x, player.z, floor, yaw);
        if (atConsole) {
          monitoring.enter();
          velocity.set(0, 0);
          flashOn = false;
        } else if (note) {
          reading = note;
          if (!progress.notesRead.includes(note.id)) {
            progress.notesRead.push(note.id);
            scouting.noteRead();
            notesView.setRead(progress.notesRead);
          }
          velocity.set(0, 0);
          options.onNote?.(es.notes[note.id] ?? { title: note.id, body: [] });
        } else if (spot) {
          hiding.enter(spot, player.x, -player.z, yaw);
          flashOn = false; // hiding is done in the dark
        } else if (door) doors.use(door.id);
      }
    }
    if (e.code === "KeyH" && !e.repeat && shadow) {
      // Debug: bring the shadow in now (out of sight, 12 to 18 m away; or 22 to 40 if there is no such spot)
      const sense = playerSense();
      if (shadow.state === "absent" && !shadow.spawn(sense, true)) shadow.spawn(sense);
    }
    // Debug: force the nearest door on this floor open (even a locked one) or slam it shut.
    const nearestDoor = e.code === "KeyO" || e.code === "KeyK" ? doors.nearest(player.x, player.z, floor) : null;
    if (nearestDoor) {
      if (e.code === "KeyO") doors.open(nearestDoor);
      else doors.slam(nearestDoor);
    }
    const jump = { Digit1: 0, Digit2: 1, Digit3: 2 }[e.code];
    if (jump !== undefined) {
      floor = jump;
      lastFloor = jump;
      hiding.reset();
      guardScene?.finish();
      opening = "skip";
      player.set(SPAWNS[jump].x, jump * FLOOR_HEIGHT, -SPAWNS[jump].y);
      walk.fallSpeed = 0;
      velocity.set(0, 0);
      eyeY = NaN;
      atrium.reset(player.x, -player.z);
    }
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
  let skipMouse = true; // the first event after locking can carry the jump of the cursor being recentred
  const onMouseMove = (e: MouseEvent) => {
    if (!locked || monitoring.active) return;
    if (skipMouse) {
      skipMouse = false;
      return;
    }
    if (Math.abs(e.movementX) > MOUSE_SPIKE || Math.abs(e.movementY) > MOUSE_SPIKE) return;
    const speed = LOOK_SPEED * view.sensitivity;
    yaw -= e.movementX * speed;
    pitch = Math.max(-1.4, Math.min(1.4, pitch - e.movementY * speed));
  };
  const setLocked = (value: boolean) => {
    locked = value;
    skipMouse = true;
    closeNote();
    stopMonitoring();
    keys.clear();
    touchMove.forward = touchMove.strafe = 0;
    touchMove.run = false;
    velocity.set(0, 0); // resume from standing still, never mid-stride
    options.onLockChange?.(locked);
  };
  const onLockChange = () => setLocked(document.pointerLockElement === renderer.domElement);
  /** A key press from a touch button: the same as the keyboard, without leaving the key held. */
  const press = (code: string) => {
    onKeyDown({ code, repeat: false } as KeyboardEvent);
    keys.delete(code);
  };
  const resize = () => {
    const w = root.clientWidth || window.innerWidth;
    const h = root.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    post.setSize(w, h, renderer.getPixelRatio());
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("resize", resize);
  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("pointerlockchange", onLockChange);
  applyQuality();

  const projView = new THREE.Matrix4();

  let last = performance.now();
  let frame = 0;
  let statusTimer = 0;
  const tick = () => {
    frame = requestAnimationFrame(tick);
    const now = performance.now();
    const dt = locked && !ended ? Math.min((now - last) / 1000, MAX_DT) : 0; // paused while the pointer is free (and once the game is won)
    if (autoQuality && locked && governor.update((now - last) / 1000, true) === "drop") {
      const lower = QUALITY_LEVELS[QUALITY_LEVELS.indexOf(quality) - 1];
      if (lower) {
        quality = lower;
        saveAutoQuality(quality);
        applyQuality();
        options.onQualityChange?.(quality);
      } else autoQuality = false; // already on the lowest: nothing more to give
    }
    if (stats) {
      // the longest frame in each 5 s window, shown with ?stats=1 (a stutter shows up here even when the average is fine)
      worstNow = Math.max(worstNow, now - last);
      if (now - worstSince > 5000) {
        worstShown = worstNow;
        worstNow = 0;
        worstSince = now;
      }
    }
    last = now;

    // Hiding takes the player over: the pose of the crawl (or of the hidden player's turned head) replaces walking.
    const pose = hiding.update(dt, yaw);
    if (pose) {
      player.x = pose.x;
      player.z = -pose.y;
      yaw = pose.yaw;
      velocity.set(0, 0);
      if (hiding.state !== "leaving") pitch = Math.max(HIDING.LOOK_PITCH_DOWN, Math.min(HIDING.LOOK_PITCH_UP, pitch));
    }
    crouch = pose ? pose.crouch : 0;
    if (hiding.active) flashOn = false;
    // The velocity eases toward what the keys ask for, so starting, stopping and turning a corner never jolt.
    const stand = fail.locked || reading !== null || monitoring.active || meet !== null || ended; // reading a note, or going down: no walking
    const forward = stand ? 0 : Math.max(-1, Math.min(1, (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) + touchMove.forward));
    const strafe = stand ? 0 : Math.max(-1, Math.min(1, (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0) + touchMove.strafe));
    const moving = !pose && (forward !== 0 || strafe !== 0);
    const running = moving && (keys.has("ShiftLeft") || keys.has("ShiftRight") || touchMove.run);
    let targetX = 0;
    let targetZ = 0;
    if (moving) {
      const hyp = Math.hypot(forward, strafe);
      const speed = ((running ? RUN_SPEED : WALK_SPEED) * Math.min(1, hyp)) / hyp; // a thumb stick pulled halfway walks at half speed
      targetX = (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * speed;
      targetZ = (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * speed;
    }
    const ease = 1 - Math.exp(-ACCEL * dt);
    velocity.x += (targetX - velocity.x) * ease;
    velocity.y += (targetZ - velocity.y) * ease;
    if (!moving && velocity.lengthSq() < 1e-4) velocity.set(0, 0);
    const startX = player.x;
    const startZ = player.z;
    if (!pose && (velocity.x || velocity.y)) {
      player.x += velocity.x * dt;
      player.z += velocity.y * dt;
      if (area === "garage" && garage) {
        const [gx, gy] = resolveGarage(garageBoxes, player.x, -player.z, PLAYER_RADIUS);
        player.x = gx;
        player.z = -gy;
      } else walk.collide();
    }
    walked += Math.hypot(player.x - startX, player.z - startZ);
    if (area === "mall") {
      if (!pose) walk.followGround(dt, floor);
      floor = Math.min(2, Math.max(0, Math.floor((player.y + 0.6) / FLOOR_HEIGHT)));
      doors.collide(player, PLAYER_RADIUS, floor); // also when a door closes on a player who is standing still
    } else {
      floor = 0;
      player.y = 0;
    }
    if (area === "mall" && atrium.update(player.x, -player.z) === "entered") {
      // entering the atrium is the auto-save: the checkpoint the player returns to after being caught (leaving saves nothing)
      store.write("checkpoint", snapshot());
      options.onNotice?.("checkpoint");
    }

    charge = flashOn ? (exploration ? 1 : Math.max(0, charge - FLASH_DRAIN * dt)) : Math.min(1, charge + FLASH_RECHARGE * dt);
    if (charge === 0) flashOn = false;
    if (fail.update(dt) === "move") relocate();
    blackout.style.opacity = String(fail.fade);
    if (roundsAtPending && nav && warmDone) {
      roundsAtPending = false;
      const at = (params.get("roundsat") ?? "").split(",").map(parseFloat);
      if (at.length >= 2 && at.slice(0, 2).every(Number.isFinite) && rounds.start({ nav, px: 0, py: 0, floor: 9, seenBy: () => false })) {
        rounds.x = at[0];
        rounds.y = at[1];
        rounds.floor = Number.isFinite(at[2]) ? at[2] - 1 : floor;
        rounds.facing = Math.atan2(-player.z - at[1], player.x - at[0]);
      }
    }
    if (exitDebug && warmDone && nav) {
      const which = exitDebug;
      exitDebug = "";
      if (which === "main") {
        mark(EXIT_FLAGS.mainSeen);
        mark(EXIT_FLAGS.mainOpen);
        placePlayer(0, LOBBY_ARRIVAL.x, LOBBY_ARRIVAL.y, headingToYaw(Math.atan2(MAIN_DOORS[0].y - LOBBY_ARRIVAL.y, MAIN_DOORS[0].x - LOBBY_ARRIVAL.x)));
      }
    }
    if (monitorStart && warmDone && nav) {
      monitorStart = false;
      monitoring.enter();
      monitoring.index = Math.max(0, Math.min(CAMERAS.length - 1, Math.round(num("cam", 1)) - 1));
    }
    if (watchersAtPending && nav && warmDone) {
      watchersAtPending = false;
      const at = (params.get("watchersat") ?? "").split(",");
      const x = parseFloat(at[0]);
      const y = parseFloat(at[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        const look = (["shopper", "jacket", "hoodie", "guardlike"] as const).find((l) => l === at[2]) ?? "shopper";
        watchers.add(x, y, floor, look, Math.atan2(-player.z - y, player.x - x));
      }
    }
    if (girlAtPending && nav && warmDone) {
      girlAtPending = false;
      const at = (params.get("girlat") ?? "").split(",").map(parseFloat);
      if (at.length === 2 && at.every(Number.isFinite)) {
        apparition = new Apparition("corridor", { x: at[0], y: at[1], facing: Math.atan2(-player.z - at[1], player.x - at[0]) }, 1e6);
        apparition.update(1, 99); // fully faded in (screenshots, where time stands still)
      }
    }
    if (startInGarage && garage && warmDone) {
      startInGarage = false;
      enterGarage();
      if (params.get("garagestage") === "2" && garage) {
        // debug (screenshots): the gate is already up
        garageStage = 2;
        garageBoxes = garageBoxes.filter((b) => b !== garage!.layout.gate);
        garage.view.setGate(1);
      }
      if (params.has("x") && params.has("y")) {
        // debug (screenshots): ?x ?y ?yaw ?pitch place the player inside the garage, in garage plan coordinates
        player.set(num("x", 0), 0, -num("y", 0));
        yaw = THREE.MathUtils.degToRad(num("yaw", 0));
        pitch = THREE.MathUtils.degToRad(num("pitch", 0));
      }
    }
    if (area === "mall" && floor === 1 && !fail.locked && garage && doors.angleOf(GARAGE_DOOR.id) > 0.85 && Math.abs(player.x - GARAGE_DOOR.x) < 1.5 && -player.z > GARAGE_DOOR.y - 1.5 && -player.z < GARAGE_DOOR.y + 0.6) {
      fail.trigger("to_garage"); // the mall opened its door and the player walked into it
    }
    if (area === "garage" && garage) {
      const lay = garage.layout;
      sanity.setDrain("garage", GARAGE_DRAIN);
      const vis = exitVisibility(sanity.level); // exits fade as sanity drops
      garage.view.setExitStrength(vis);
      if (dt > 0 && !fail.locked) {
        if (garageStage === 0) {
          ringTimer += dt;
          if (ringTimer >= 3.4) {
            ringTimer = 0;
            if (vis > 0.05) audio.ring(lay.goal.x, 1.2, -lay.goal.y); // at the bottom of sanity even the ring is gone
          }
          if (atGoal(lay, player.x, -player.z) && vis >= EXIT_MIN) {
            // the telephone is answered: a voice, and the gate begins to rise
            garageStage = 1;
            garageGateT = 0;
            options.onSubtitle?.(es.garagePhone);
            setTimeout(() => options.onSubtitle?.(null), 3600);
            audio.creak(lay.gate.x0, 1.2, -(lay.gate.y0 + lay.gate.y1) / 2);
          }
        } else if (garageStage === 1) {
          garageGateT += dt;
          garage.view.setGate(Math.min(1, Math.max(0, (garageGateT - 1.5) / 3))); // a beat of silence, then three seconds up
          if (garageGateT >= 4.5) {
            garageStage = 2;
            garageBoxes = garageBoxes.filter((b) => b !== lay.gate);
            mark(EXIT_FLAGS.garageOpen);
          }
        } else if (atExit(lay, player.x, -player.z) && vis >= EXIT_MIN) {
          endGame("garage", 1500);
        }
        if (sanity.level <= 0.02 && fail.trigger("faint")) options.onNotice?.("caught");
      }
      garage.view.update(now / 1000);
    }
    if (shadow && dt > 0 && !fail.locked && area === "mall") {
      const sense = playerSense();
      for (const ev of shadow.update(dt, sense)) {
        if (ev === "noticed") {
          audio.sting();
          sanity.drain(0.05);
        }
        if (ev === "caught" && fail.trigger("caught")) options.onNotice?.("caught");
      }
      // Seeing it drains sanity, more while it hunts. The player's heading in plan coordinates is (-sin yaw, cos yaw).
      const seen = shadow.visibleTo(sense, -Math.sin(yaw), Math.cos(yaw));
      sanity.setDrain("shadow", seen ? (shadow.hunting ? 0.03 : 0.012) : 0);
      const level = shadow.state === "absent" ? 0 : Math.max(0, 1 - shadow.distanceTo(sense) / 45) * shadow.fade;
      shadowSound.update(shadow.x, floor * FLOOR_HEIGHT + 1.2, -shadow.y, level, shadow.hunting);
    }
    if (shadow && area === "mall") shadowView.update(shadow, now / 1000);
    sanity.update(dt, flashOn || (area === "garage" && garage ? litByTube(garage.layout, player.x, -player.z) : false) ? 1 : 0);
    doors.tempo = sanity.shift;
    const glitch = monitoring.active ? Monitoring.glitch(sanity.level) : 0;
    post.setLook(
      monitoring.active
        ? { vignette: 0.3, drain: 0.9, grain: 0.1 + glitch * 0.15, pulse: 0, wobble: 0.6 + glitch, aberration: 0.8 + glitch, tunnel: 0, ghost: 0.5, shake: glitch * 0.5 }
        : view.motion
          ? sanity.look
          : stillLook(sanity.look),
    ); // the moving tiers respect the camera motion setting
    securityView.update(now / 1000, glitch);
    if (monitoring.active) {
      const clockSeconds = 21 * 3600 + 7 * 60 + Math.floor(now / 1000);
      const clock = [Math.floor(clockSeconds / 3600) % 24, Math.floor(clockSeconds / 60) % 60, clockSeconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
      const key = `${monitoring.index}|${Math.round(glitch * 10)}|${clock}`;
      if (key !== monitorKey) {
        monitorKey = key;
        options.onMonitor?.({ label: CAMERAS[monitoring.index].label, index: monitoring.index, total: CAMERAS.length, glitch, clock });
      }
      // The radio voice: the shadow is close to the one who is watching the screens.
      const near = shadow !== null && shadow.state !== "absent" && shadow.floor === floor && shadow.distanceTo(playerSense()) < SECURITY.WARN_DISTANCE;
      if (near !== radioWarned) {
        radioWarned = near;
        options.onSubtitle?.(near ? es.radioBehind : null);
      }
    }
    torch.intensity = flashOn && !monitoring.active ? FLASH_INTENSITY * Math.min(1, charge / FLASH_DIM_BELOW) : 0;

    eyeY = Number.isNaN(eyeY) ? player.y : eyeY + (player.y - eyeY) * (1 - Math.exp(-CAMERA_FOLLOW * dt));
    // Camera effects: a small head bob that fades with speed, and a slight widening while running.
    const bobTarget = view.motion && moving && walk.fallSpeed === 0 ? (running ? BOB_RUN : BOB_WALK) : 0;
    bob += (bobTarget - bob) * (1 - Math.exp(-BOB_EASE * dt));
    camera.position.set(player.x, eyeY + EYE_HEIGHT - crouch * (EYE_HEIGHT - HIDING.HIDDEN_EYE) + Math.sin(walked * BOB_FREQ) * bob, player.z);
    camera.rotation.set(pitch, yaw, 0);
    if (monitoring.active) {
      // looking through a CCTV camera: the camera moves to its mount, in night vision (more ambient, no flashlight)
      const cam = CAMERAS[monitoring.shown(sanity.level, now / 1000)];
      camera.position.set(cam.x, cam.floor * FLOOR_HEIGHT + SECURITY.HEIGHT, -cam.y);
      camera.rotation.set(-SECURITY.TILT, headingToYaw((cam.heading * Math.PI) / 180), 0);
      if (camera.fov !== SECURITY.FOV) {
        camera.fov = SECURITY.FOV;
        camera.updateProjectionMatrix();
      }
    }
    hemi.intensity = monitoring.active ? hemiBase * 3.5 : hemiBase;
    const fovTarget = view.motion && running && velocity.lengthSq() > WALK_SPEED * WALK_SPEED ? baseFov + RUN_FOV - FOV : baseFov;
    if (!monitoring.active && Math.abs(camera.fov - fovTarget) > 0.01) {
      camera.fov += (fovTarget - camera.fov) * (1 - Math.exp(-FOV_EASE * dt));
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    sky.follow(camera.position);
    projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (area === "mall") doors.update(dt, player, floor, projView);
    // Night noises: the timer, and the motion of whatever has fallen.
    if (noiseWorld && area === "mall") {
      if (dt > 0 && !fail.locked && noiseDirector.update(dt, sanity.shift)) fireNoise();
      noiseWorld.update(dt, noiseHooks);
    }
    // The girl in white: sparing apparitions ahead of the player.
    if (area === "mall") {
      if (dt > 0 && !fail.locked) {
        const busy = apparition !== null || (guardScene !== null && !guardScene.done) || (shadow?.hunting ?? false) || opening === "ready";
        if (girlDirector.update(dt, sanity.shift, busy) && !summonGirl()) girlDirector.soon(8); // nowhere in sight: try again soon
      }
      if (apparition) {
        const a = apparition;
        if (dt > 0) a.update(dt, Math.hypot(a.spot.x - player.x, a.spot.y + player.z));
        // Seeing her costs sanity while she is in view.
        const seen = a.opacity > 0.5 && frustum.setFromProjectionMatrix(projView).intersectsSphere(guardSphere.set(guardPoint.set(a.spot.x, floor * FLOOR_HEIGHT + 0.7, -a.spot.y), 0.6));
        sanity.setDrain("girl", seen ? GIRL.SEEN_DRAIN : 0);
        girlView.update(a.spot.x, a.spot.y, floor, a.spot.facing, a.opacity, now / 1000);
        if (a.done) {
          apparition = null;
          girlView.update(0, 0, 0, 0, 0, 0);
          sanity.setDrain("girl", 0);
        }
      }
    }
    // The watchers: they stand still while seen, creep closer when not, and drain sanity while in view.
    if (area === "mall" && nav) {
      if (dt > 0 && !fail.locked) {
        frustum.setFromProjectionMatrix(projView);
        watchers.update(dt, {
          nav,
          px: player.x,
          py: -player.z,
          floor,
          sanity: sanity.level,
          observed: (x, y) => frustum.intersectsSphere(guardSphere.set(guardPoint.set(x, floor * FLOOR_HEIGHT + 0.9, -y), 0.9)) && nav!.sees(floor, player.x, -player.z, x, y),
        });
        sanity.setDrain("watchers", watchers.drain);
      }
      watchersView.update(watchers.list, now / 1000);
    } else {
      sanity.setDrain("watchers", 0);
      watchersView.update([], now / 1000);
    }
    // The main doors: seen from the atrium railing, ruled by the stairs, glowing once open, the way out at them.
    if (area === "mall") {
      if (dt > 0 && !fail.locked && !ended) {
        if (floor !== lastFloor) {
          const rule = mainDoorsRule(lastFloor, floor, has(EXIT_FLAGS.mainSeen), has(EXIT_FLAGS.mainOpen));
          lastFloor = floor;
          if (rule === "elsewhere") fail.trigger("misled");
          else if (rule === "open") fail.trigger("main_open");
        }
        if (!has(EXIT_FLAGS.mainSeen)) {
          mainSeenFor = seesMainDoors(floor, player.x, -player.z, yawToHeading(yaw)) ? mainSeenFor + dt : 0;
          if (mainSeenFor > 1) mark(EXIT_FLAGS.mainSeen); // looked at the doors far below for a second
        }
        const vis = exitVisibility(sanity.level);
        if (has(EXIT_FLAGS.mainOpen) && floor === 0 && atMainDoors(player.x, -player.z) && vis >= EXIT_MIN) endGame("main", 1200);
      }
      exitView.update(has(EXIT_FLAGS.mainOpen) && floor === 0, exitVisibility(sanity.level), now / 1000);
    } else exitView.update(false, 0, 0);
    // The guard's rounds: scouting, his return, cues, the meeting, the escort and the ending.
    if (area === "mall" && nav && !ended) {
      if (dt > 0 && !fail.locked) {
        scouting.visit(floor, player.x, -player.z);
        frustum.setFromProjectionMatrix(projView);
        const seenBy = (x: number, y: number, f: number) => f === floor && frustum.intersectsSphere(guardSphere.set(guardPoint.set(x, f * FLOOR_HEIGHT + 0.9, -y), 1.2)) && nav!.sees(floor, player.x, -player.z, x, y);
        const ctx = { nav, px: player.x, py: -player.z, floor, seenBy };
        const openingOver = opening !== "ready" && opening !== "playing" ? true : guardScene !== null && guardScene.done;
        if (rounds.phase === "absent" && progress.guard < 3 && (roundsForce || (progress.guard >= 1 && openingOver && scouting.ready) || progress.guard === 2) && rounds.start(ctx)) {
          progress.guard = 2;
        }
        for (const ev of rounds.update(dt, ctx)) {
          if (ev.type === "cue") {
            const lost = rounds.sinceReturn > ROUNDS.LOST_AFTER;
            const fx = cueEffect(sanity.level, lost, Math.random(), Math.random());
            if (fx.quiet || rounds.floor !== floor) continue;
            const dx = rounds.x - player.x;
            const dy = rounds.y + player.z;
            const dist = Math.hypot(dx, dy);
            if (dist > fx.range) continue;
            let cx = rounds.x;
            let cy = rounds.y;
            if (fx.lie) {
              // the mall points the sound the wrong way: the same distance, another direction
              const turn = Math.PI * (0.6 + Math.random() * 0.8);
              const a = Math.atan2(dy, dx) + turn;
              cx = player.x + Math.cos(a) * dist;
              cy = -player.z + Math.sin(a) * dist;
            }
            const wy = floor * FLOOR_HEIGHT + 1.1;
            if (ev.cue === "keys") audio.keys(cx, wy, -cy, fx.gain);
            else if (ev.cue === "radio") audio.radio(cx, wy, -cy, fx.gain);
            else audio.step(cx, floor * FLOOR_HEIGHT + 0.1, -cy, fx.gain);
          } else if (ev.type === "meet") {
            meet = { line: 0, t: 0 };
            velocity.set(0, 0);
            options.onSubtitle?.(es.guardMeet[0]);
          } else if (ev.type === "waiting") {
            options.onSubtitle?.(es.guardWaiting);
            setTimeout(() => options.onSubtitle?.(null), 2800);
          } else if (ev.type === "arrived") {
            options.onSubtitle?.(es.guardArrived);
            progress.guard = 3;
            endGame("guard", 2800);
          }
        }
        if (meet) {
          meet.t += dt;
          if (meet.t >= lineTime(es.guardMeet[meet.line]) + 0.5) {
            meet.line++;
            meet.t = 0;
            if (meet.line >= es.guardMeet.length) {
              meet = null;
              options.onSubtitle?.(null);
              if (rounds.floor === ROUNDS.EXIT.floor) rounds.beginEscort();
              else fail.trigger("escort"); // the mall takes them to the lobby behind a fade
            } else options.onSubtitle?.(es.guardMeet[meet.line]);
          }
        }
      }
      guardView.update(rounds.x, rounds.y, rounds.floor, rounds.facing, rounds.present && rounds.floor === floor, rounds.walking, now / 1000);
    }
    // The guard's opening scene.
    if (area === "mall" && opening === "ready" && (locked || guardParam === "now") && nav && progress.guard === 0) {
      const spot = placeAhead(nav, floor, player.x, -player.z, yawToHeading(yaw));
      opening = "playing";
      if (spot) {
        guardAt.x = spot.x;
        guardAt.y = spot.y;
        guardScene = new GuardScene([...es.guardOpening]);
      }
    }
    if (guardScene && !guardScene.done) {
      const px = player.x;
      const py = -player.z;
      const visible = frustum.setFromProjectionMatrix(projView).intersectsSphere(guardSphere.set(guardPoint.set(guardAt.x, floor * FLOOR_HEIGHT + 0.95, -guardAt.y), 0.7)) && nav !== null && nav.sees(floor, px, py, guardAt.x, guardAt.y);
      const facingAway = Math.atan2(guardAt.y - py, guardAt.x - px);
      if (guardScene.walking && dt > 0) {
        const nx = guardAt.x + Math.cos(facingAway) * GUARD_SCENE.WALK_SPEED * dt;
        const ny = guardAt.y + Math.sin(facingAway) * GUARD_SCENE.WALK_SPEED * dt;
        if (nav?.walkable(floor, nx, ny)) {
          guardAt.x = nx;
          guardAt.y = ny;
        } else guardScene.finish(); // blocked: he is gone around the corner
      }
      if (dt > 0) guardScene.update(dt, visible);
      if (guardScene.line !== guardLine) {
        guardLine = guardScene.line;
        options.onSubtitle?.(guardLine === null ? null : es.guardOpening[guardLine]);
      }
      guardView.update(guardAt.x, guardAt.y, floor, guardScene.walking ? facingAway : facingAway + Math.PI, !guardScene.done, guardScene.walking, now / 1000);
      if (guardScene.done) {
        guardView.update(0, 0, floor, 0, false, false, 0);
        options.onSubtitle?.(null);
        if (progress.guard === 0) progress.guard = 1; // the opening has been seen
      }
    }
    const preset = QUALITY_PRESETS[quality];
    if (area === "mall") props?.update(camera, Number.isFinite(lodOverride) ? lodOverride : preset.lodDistance, preset.fogFar);
    audio.setListener(player.x, player.y + EYE_HEIGHT, player.z, yaw);
    if (stats) renderer.info.reset();
    post.render(now / 1000);
    if (stats && statusTimer === 1) stats.textContent = `${renderer.info.render.triangles.toLocaleString()} tris · ${renderer.info.render.calls} calls · cordura ${sanity.level.toFixed(2)} · peor cuadro ${worstShown.toFixed(0)} ms · precarga ${warmMs < 0 ? "-" : warmMs.toFixed(0) + " ms"}${shadow ? ` · sombra ${shadow.state} ${shadow.awareness.toFixed(2)}` : ""}`;

    if (++statusTimer >= 10) {
      statusTimer = 1;
      const heading = yawToHeading(yaw);
      const prompt: PlayerStatus["prompt"] =
        monitoring.active || reading
          ? "close"
          : area === "garage"
            ? null
            : consoleInReach(player.x, -player.z, floor, heading) && !hiding.active
              ? "monitor"
              : noteInReach(NOTES, player.x, -player.z, floor, heading) && !hiding.active
                ? "read"
                : hiding.state === "in"
                  ? "leave"
                  : hiding.active
                    ? null
                    : hiding.usable(player.x, -player.z, floor, heading)
                      ? "hide"
                      : doors.usable(player.x, player.z, floor, yaw)
                        ? "interact"
                        : null;
      options.onStatus?.({ floor: floor + 1, x: player.x, y: -player.z, charge, flashlightOn: flashOn, prompt });
    }
  };
  tick();

  return {
    requestLock() {
      audio.resume();
      if (isTouch) setLocked(true); // no pointer lock on a phone: playing is just a state
      else renderer.domElement.requestPointerLock();
    },
    isTouch,
    setTouchMove(forward, strafe, run) {
      touchMove.forward = Math.max(-1, Math.min(1, forward));
      touchMove.strafe = Math.max(-1, Math.min(1, strafe));
      touchMove.run = run;
    },
    touchLook(dx, dy) {
      if (!locked || monitoring.active) return;
      const d = lookDelta(dx, dy, view.sensitivity);
      yaw += d.yaw;
      pitch = Math.max(-1.4, Math.min(1.4, pitch + d.pitch));
    },
    touchPress(button) {
      if (!locked) return;
      if (button === "interact") press("KeyE");
      else if (button === "flashlight") press("KeyF");
      else press(button === "left" ? "KeyA" : "KeyD"); // switching cameras at the monitors
    },
    touchPause() {
      if (isTouch && locked) setLocked(false);
    },
    getQuality: () => quality,
    setQuality(level) {
      autoQuality = false; // the player decided: the game stops adjusting it
      quality = level;
      saveQuality(level);
      applyQuality();
    },
    save() {
      if (hunted() || area === "garage") return "blocked"; // a save in the garage would come back in the mall
      return store.write("manual", snapshot()) ? "saved" : "unsaved";
    },
    load: restore,
    savedAt: (slot) => store.read(slot)?.savedAt ?? null,
    getView: () => ({ ...view }),
    setView(next) {
      view = normalizeView(next);
      saveView(view);
      if (!view.motion && camera.fov !== baseFov) {
        camera.fov = baseFov;
        camera.updateProjectionMatrix();
      }
    },
    dispose() {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", resize);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onLockChange);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      shadowSound.dispose();
      shadowView.dispose();
      audio.dispose();
      sky.dispose();
      post.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      stats?.remove();
      blackout.remove();
      guardView.dispose();
      exitView.dispose();
      securityView.dispose();
      notesView.dispose();
      girlView.dispose();
      watchersView.dispose();
      noiseWorld?.dispose();
    },
  };
}
