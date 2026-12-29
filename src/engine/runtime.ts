import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { AtriumTracker } from "./atrium";
import { createAudio } from "./audio";
import { moodOf } from "./shadow-voice";
import { NavGrid, type NavData } from "./nav";
import { Doors } from "./doors";
import { EXIT_MIN, EXIT_FLAGS, MAIN_DOORS, MAIN_NOTE, MAIN_SIGHT, MAIN_WATCH_START, MainDoorsWatch, atMainDoors, exitVisibility, mainDoorsDist } from "./exits";
import { createShuttersView } from "./shutters-view";
import {
  GARAGE,
  GARAGE_ENTRANCES,
  GARAGE_ENTRANCE_DEPTH,
  GARAGE_EXIT_INSIDE,
  STRIP_DOOR,
  STRIP_WEST,
  atGoal,
  entranceSeed,
  blockRange,
  garageToStrip,
  garageKeySpot,
  generateGarage,
  resolveGarage,
  gapWalls,
  rampHeight,
  pitBoxes,
  exitPen,
  seamSeen,
  stripBlockAt,
  stripBoxes,
  stripPart,
  stripRows,
  stripSeams,
  stripToGarage,
  type Box,
  type GarageEntrance,
  type GarageLayout,
} from "./garage-gen";
import { carLod, setGarageCars, styleGarageCars } from "./garage-cars-view";
import { createGarageView, type GarageView } from "./garage-view";
import { ARRIVAL as OFFICE_ARRIVAL, ELEVATOR_DOCK, EXIT_DOOR, OFFICES, OfficeWorld, SEC_ROOM, atExitDoor, chunkAt, lineClear, pickExit, pickSecRoom, secRoomFrame, type ExitSpot, type Rect, type SecRoomCell } from "./offices-gen";
import { rng } from "./rng";
import { createOfficesView, type OfficesView } from "./offices-view";
import { FALSE_WALL, crossedFalseWall, falseWallExit } from "./false-wall";
import { CAMERAS, MALL_ROOM, Monitoring, ROOM_CULL, SECURITY, consoleInReach, consoleOf, copyCamera, doorwayCorners, roomDrawn, roomPoint, roomSolids, type Camera, type ConsoleSpot, type OfficeRoom } from "./security";
import { createSecurityView } from "./security-view";
import { NOTES, hideNote, logNote, noteInReach, type Note } from "./notes";
import { createNotesView } from "./notes-view";
import { FeedWatchers, WATCH, Watchers, seatsFromProps } from "./watchers";
import { createWatchersView } from "./watchers-view";
import { Apparition, GIRL, GirlDirector, chooseGirlSpot, girlDrain, pickOmenSpot, type GirlSpot } from "./girl";
import { Legends, inBeam, type Legend } from "./legends";
import { createGirlView } from "./girl-view";
import { Exploration, GuardRounds, ROUNDS, cueEffect } from "./guard-rounds";
import { ESCORT, EscortDirector, escortWatchers, type EscortBeat } from "./escort";
import { GuardScene, lineTime, GUARD_SCENE, placeAhead } from "./guard-scene";
import { createGuardView } from "./guard-view";
import { Fail, FAIL, pickWakeSpot } from "./fail";
import { Hiding, HIDING, headingToYaw, spotsFromProps, yawToHeading } from "./hiding";
import { fogGlass, setBakedAO, setMallFrame, setNightLight, setNightLightGain, styleBlockout } from "./materials";
import { NIGHT_LIGHT } from "./night-light";
import { holdTorch, setTorchShadow, shadowFlags, updateTorchShadow } from "./torch-shadow";
import { LoadProgress } from "./load-progress";
import { NoiseDirector, pickNoiseSpot } from "./night-noise";
import { createNoiseWorld, type NoiseWorld } from "./noise-view";
import { SCREENS, ScreenDirector, ScreenEvent, inFront, pickScreen, pickShow, screenSpots, type ScreenSpot } from "./screens";
import { createScreensView } from "./screens-view";
import type { ScreenSound } from "./audio";
import { isTouchDevice, lookDelta } from "./touch";
import { createPost } from "./post";
import { loadProps, type Props } from "./props";
import { Sanity, stillLook } from "./sanity";
import { Stamina } from "./stamina";
import { createSaveStore, emptyProgress, type SaveSlot } from "./save";
import { Shadow, type PlayerSense } from "./shadow";
import { createShadowView } from "./shadow-view";
import { createSky } from "./sky";
import { es } from "../strings/es-CR";
import { Walk, FLOOR_HEIGHT, PLAYER_RADIUS } from "./walk";
import { stageLift } from "./stage";
import { FrameGovernor, pickInitialQuality } from "./auto-quality";
import { QUALITY_LEVELS, QUALITY_PRESETS, isQualityLevel, loadAutoQuality, loadQuality, saveAutoQuality, saveQuality, type QualityLevel } from "./quality";
import { loadView, normalizeView, saveView, type ViewSettings } from "./view";
import { softenSpotFalloff } from "./spot-falloff";
import { ESC, ESCALATORS, escPlan, lineAt } from "./escalators-def";
import { ESC_SEEN_DISTANCE, Escalators, escPoints, nearEscalator } from "./escalators";
import { createEscalatorsView } from "./escalators-view";
import { ELEVATOR, Elevators, type Body as ElevBody, type Car as ElevCar, type ElevatorEvent, type Ride } from "./elevators";
import { createElevatorsView } from "./elevators-view";
import { CAR, EL, headingToLocal, headingToPlan, toLocal, toPlan, type CarButton, type LandingPlace } from "./elevators-geom";

/** The security office copy's sound (findable from the corridors): the radio left on the desk (gain, every 9 to 16 s,
 *  heard within RADIO_REACH meters). (A screens' hum was tried and removed by Augusto, 2026-12-27.) */
const COPY_SOUND = { RADIO: 0.55, RADIO_EVERY: [9, 16] as const, RADIO_REACH: 45 };

export interface PlayerStatus {
  floor: number;
  /** Position in floor-plan meters (x east, y north). */
  x: number;
  y: number;
  /** Flashlight charge, 0 to 1, and whether the light is on. */
  charge: number;
  flashlightOn: boolean;
  /** Stamina, 0 to 1, and sanity, 0 to 1 (see stamina.ts and sanity.ts). */
  stamina: number;
  exhausted: boolean;
  sanity: number;
  /** What E would do right now, if anything: use a door, crawl into a hiding spot, or crawl out of one. */
  prompt: "interact" | "hide" | "leave" | "read" | "close" | "monitor" | "take" | ElevatorPrompt | null;
}

/** What E does at an elevator: call it at a landing, or open the car's button panel (inside a car). */
export type ElevatorPrompt = "call" | "panel";
/** The car's button panel, open on screen: what its indicator shows and which button is lit. */
export interface ElevatorPanel {
  display: string;
  lit: CarButton | null;
}

export interface RuntimeOptions {
  onLockChange?: (locked: boolean) => void;
  onStatus?: (status: PlayerStatus) => void;
  /** A short-lived message for the HUD. */
  onNotice?: (notice: "doorLocked" | "doorKeyLocked" | "keyTaken" | "checkpoint" | "caught" | "rampArrive" | "elevatorDead" | "elevatorAlarm") => void;
  /** A line of speech to show as a subtitle (the guard), or null to clear it. */
  onSubtitle?: (text: string | null) => void;
  /** A controls tip to show (after the guard's opening), or null to clear it. */
  onTip?: (tip: "move" | "flashlight" | null) => void;
  /** The note being read (title and lines of text), or null when it is closed. */
  onNote?: (note: { title: string; body: string[] } | null) => void;
  /** The security monitors: what the screen overlay shows (the selected camera's label, a clock, how much static), or null when closed. */
  /** The game is won: the guard led the player out and the mall let them go. */
  onEnding?: (ending: "guard" | "main") => void;
  onMonitor?: (view: { label: string; index: number; total: number; glitch: number; clock: string } | null) => void;
  /** The elevator car's button panel, on screen (E inside a car), or null when it is closed. */
  onElevatorPanel?: (panel: ElevatorPanel | null) => void;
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
  /** A button of the elevator panel on screen (clicked or tapped). */
  pressElevator(id: CarButton): void;
  /** Closes the elevator panel (and takes the mouse back for looking). */
  closeElevatorPanel(): void;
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
  /** For a bug report (dev and alpha builds): the game's state now, and a small JPEG of the view (a data URL, at most
   *  `shotBytes` long; null if nothing is drawn yet or it cannot fit). */
  report(shotBytes: number): { state: Record<string, unknown>; screenshot: string | null };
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
const FLASH_NEAR = 4.5; // meters: the beam's falloff levels off closer than about this, so a wall up close never washes out (spot-falloff.ts)
const FLASH_DRAIN = 1 / 120; // charge per second while on: 2 minutes of light
const FLASH_RECHARGE = 1 / 90; // charge per second while off: 90 seconds to refill
const FLASH_MIN_ON = 0.1; // can't switch on below this
const FLASH_DIM_BELOW = 0.2; // the beam fades out under this charge
const ESCORT_LIGHT = 6; // meters: this close to the guard on the way out, the player is in his flashlight's light
const ESCORT_FLICKER = 1.6; // seconds the lights stutter, each time
const GIRL_AHEAD = [9, 18]; // meters along his walk ahead where the girl in white waits, off to one side
const TIP_TIME = 14000; // how long the flashlight tip stays up if the player does not use it (ms)
const LOCK_TURN = 4; // how fast the camera turns to the guard during the opening (1/s)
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
  renderer.localClippingEnabled = true;
  // the flashlight's shadow (torch-shadow.ts): the map is always enabled, the light casts only on the presets that have it
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // Checking each new program for errors reads its log, which waits until the driver has finished compiling it: a stall
  // on the main thread. Only worth it while developing.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  root.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04060a); // near black with a blue tint: this is the night
  scene.fog = new THREE.Fog(0x04060a, 6, 70);
  const sky = createSky(); // the night outside the glass; the fog does not touch it
  scene.add(sky.mesh);
  // The mall's own objects (blockout, props, noise events) live in one group, so a ramp garage's exit doorway can show the
  // mall beyond it: the group is turned and moved into the garage's frame, and clipped to what lies outside the doorway.
  const mallRoot = new THREE.Group();
  scene.add(mallRoot);
  const mallClip = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e6); // keeps x < constant; far away (nothing clipped) until needed
  const clipMall = (root: THREE.Object3D) =>
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) (m as THREE.Material).clippingPlanes = [mallClip];
    });

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 250);
  camera.rotation.order = "YXZ";

  const params = new URLSearchParams(window.location.search);
  const urlQuality = params.get("quality"); // debug: ?quality=low|medium|high (not saved)
  const baseFov = parseFloat(params.get("fov") ?? "") || FOV; // debug: ?fov=<vertical degrees>
  // debug: ?sky=holes paints the sky magenta, so any hole in the mall onto the night shows from across the halls
  if (params.get("sky") === "holes") sky.mesh.material = new THREE.MeshBasicMaterial({ color: 0xff00ff, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false });
  camera.fov = baseFov;
  let view = loadView();

  renderer.toneMappingExposure = parseFloat(params.get("exposure") ?? "") || 1.6; // debug: ?exposure=<number>
  const flashNear = parseFloat(params.get("flashnear") ?? "");
  softenSpotFalloff(Number.isFinite(flashNear) ? flashNear : FLASH_NEAR); // debug: ?flashnear=<meters> (0: three's plain 1/d², the old look)
  const ambientLevel = parseFloat(params.get("ambient") ?? "");
  const nightLightParam = parseFloat(params.get("nightlight") ?? ""); // debug: ?nightlight=<factor> scales the baked night light (0: off)
  if (Number.isFinite(nightLightParam)) setNightLightGain(nightLightParam);
  const isTouch = params.get("touch") === "1" || isTouchDevice({ coarsePointer: typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches, maxTouchPoints: navigator.maxTouchPoints, mobileUA: /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) }); // debug: ?touch=1 forces touch mode
  const touchMove = { forward: 0, strafe: 0, run: false };
  const exploration = params.get("epx") === "1"; // debug: ?epx=1 is exploration mode: the flashlight and stamina never run out
  const lodOverride = parseFloat(params.get("lod") ?? ""); // debug: ?lod=<meters> (0 draws every kit piece far, 999 near)
  // debug: ?stats=1 shows triangles and draw calls per frame (all passes) in the corner
  const stats = params.get("stats") ? document.createElement("div") : null;
  if (stats) {
    stats.style.cssText = "position:absolute;left:8px;bottom:8px;z-index:10;font:12px monospace;color:#9f9;background:#000a;padding:2px 6px;pointer-events:none";
    root.append(stats);
    renderer.info.autoReset = false; // the post passes render several times a frame: count them all
    (window as unknown as { __mall?: object }).__mall = { scene, renderer }; // for scripts/frame-bench.mts (BREAKDOWN=1)
  }
  // Faint cool sky glow from above, darker blue-grey bounce from below (art doc: never pure black).
  const hemi = new THREE.HemisphereLight(0x4a5a78, 0x10141c, Number.isFinite(ambientLevel) ? ambientLevel : 2.4); // debug: ?ambient=<intensity>
  const hemiBase = hemi.intensity;
  scene.add(hemi);
  const torch = new THREE.SpotLight(0xfff2d0, FLASH_INTENSITY, 40, Math.PI / 5, 0.4);
  // held in the hand, a little right of and below the eye, so its shadows show (torch-shadow.ts); ?torchheld=0 holds it at the eye
  holdTorch(torch, params.get("torchheld") !== "0");
  camera.add(torch, torch.target);
  const torchShadowParam = parseInt(params.get("torchshadow") ?? "", 10); // debug: ?torchshadow=<texels> overrides the preset's (0: off)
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
  // The escalators' moving parts (escalators-view.ts): steps, handrails, direction lights. Added to the mall with the blockout.
  const escView = createEscalatorsView();
  // The elevators (elevators.ts has the rules, elevators-view.ts the look): E at a landing's panel calls the car, E on a
  // button inside rides it. The mall picks where the doors open (a wrong floor, the office level or a garage, more often
  // as sanity drops) and runs empty cars to landings the player is not looking at. The ride is faked: halfway, with the
  // doors shut, the player is moved with the car. Debug: ?elev=right|wrong|offices|garage|floor forces the pick,
  // ?elevrun=off stops the empty cars (and the mall waking dark ones); ?elevpower=on keeps every car lit.
  const elevators = new Elevators();
  elevators.runs = params.get("elevrun") !== "off";
  elevators.alwaysOn = params.get("elevpower") === "on" || params.get("elevopen") === "1";
  const elevForce = params.get("elev");
  if (elevForce === "right" || elevForce === "wrong" || elevForce === "offices" || elevForce === "garage" || elevForce === "floor") elevators.force = elevForce;
  const elevView = createElevatorsView(elevators);
  const elevOpen = params.get("elevopen") === "1"; // debug (screenshots): every car at the starting floor with its doors open, and a dock's too
  /** (?elevopen=1) A car's doors held open. */
  const holdOpen = (c: ElevCar) => {
    c.door = 1;
    c.doorTarget = 1;
    c.hold = 1e9;
  };
  scene.add(elevView.group); // (its light too: always there, at 0 when no car is lit, so shaders never recompile)
  const applyQuality = () => {
    const preset = QUALITY_PRESETS[quality];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.maxPixelRatio));
    (scene.fog as THREE.Fog).far = preset.fogFar;
    torch.distance = preset.torchDistance;
    setTorchShadow(torch, Number.isFinite(torchShadowParam) ? torchShadowParam : preset.torchShadow, preset.torchDistance);
    post.setSettings({ bloom: preset.bloom, film: preset.film });
    if (blockout) styleBlockout(blockout, preset.detail);
    if (props) styleBlockout(props.group, preset.detail);
    styleBlockout(escView.group, preset.detail);
    styleBlockout(elevView.group, preset.detail);
    styleBlockout(shuttersView.object, preset.detail);
    styleBlockout(securityView.object, preset.detail, { light: false }); // (no night light: see the loading below)
    styleBlockout(copyView.object, preset.detail, { light: false });
    styleGarageCars(preset.detail);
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
  const snapshot = () => ({ area: "mall" as const, ...elevOutside(), yaw, notesRead: [...progress.notesRead], guard: progress.guard, exits: [...progress.exits], legends: [...progress.legends], keys: [...progress.keys] });
  let walked = 0; // meters, drives the head bob phase
  let lastStepCycle = 0; // the bob cycle of the last footstep (footsteps land at the bob's low point)
  let flashOn = params.get("flash") === "1"; // the game starts with the flashlight off (debug: ?flash=1 starts with it on, for screenshots)
  let crouch = 0; // 0 standing, 1 fully hidden: lowers the eye
  let hideEye = EYE_HEIGHT; // the eye height when fully crouched in the current hiding spot
  let hideLift = 0; // a vault's lift over a counter (meters)
  let bob = 0; // current head bob height, eased toward the target

  const sanity = new Sanity();
  const stamina = new Stamina();
  const startSanity = parseFloat(params.get("sanity") ?? ""); // debug: ?sanity=<0 to 1> starts at that level
  if (Number.isFinite(startSanity)) {
    sanity.set(startSanity);
    sanity.snap(); // shown at once, even before the first frame the player is in control of
  }
  const audio = createAudio();
  const elevHum = audio.elevatorHum();
  const doors = new Doors({
    onCreak: (x, y, z) => audio.creak(x, y, z),
    onSlam: (x, y, z) => audio.slam(x, y, z),
    onLocked: (x, y, z, kind) => {
      audio.rattle(x, y, z);
      options.onNotice?.(kind === "key" ? "doorKeyLocked" : "doorLocked"); // the security office's lock, or the garage door the mall holds
    },
  });
  // The escalators between the atriums (escalators.ts): stopped at first; the mall switches them on and off while the
  // player is not looking. Debug: ?escalators=on or off runs them all or stops them all.
  const escalators = new Escalators();
  const escMode = params.get("escalators");
  if (escMode === "on" || escMode === "off") escalators.mode = escMode;
  const escSounds = new Map(
    ESCALATORS.map((e) => {
      // its two ends, at the step line (half a metre up), from newel to newel
      const end = (u: number) => {
        const [x, y] = escPlan(e, u, 0);
        return [x, e.lower * FLOOR_HEIGHT + lineAt(u) + 0.5, -y] as const;
      };
      return [e, audio.escalator(end(0), end(ESC.length))] as const;
    }),
  );
  const escFrustum = new THREE.Frustum();
  const escPoint = new THREE.Vector3();
  const hiding = new Hiding();
  // Night noises: chairs and bins that tip over or scrape when the player is not looking (night-noise.ts).
  // ?noise=off stops them, ?noise=now brings the first one in 3 s, key N makes one now.
  const noiseMode = params.get("noise");
  const noiseDirector = new NoiseDirector();
  noiseDirector.enabled = noiseMode !== "off";
  if (noiseMode === "now") noiseDirector.soon(3);
  let noiseWorld: NoiseWorld | null = null;
  // Screens that turn on by themselves (screens.ts): a food court TV or a cinema menu screen, out of the player's view.
  // ?screens=off stops them, ?screens=now brings the first in 3 s, key T makes one now. Screenshots: ?screens=show turns
  // the nearest one in front of the player on and holds it (?screenshow=frozen for a picture).
  const screensMode = params.get("screens");
  const screenDirector = new ScreenDirector();
  screenDirector.enabled = screensMode !== "off" && screensMode !== "show";
  if (screensMode === "now") screenDirector.soon(3);
  let screenHold = screensMode === "show";
  let screenList: ScreenSpot[] | null = null;
  let screenOn: { event: ScreenEvent; sound: ScreenSound; hold: boolean } | null = null;
  // The girl in white (girl.ts): rare, brief apparitions ahead of the player; never moves, never chases. ?girl=off stops her,
  // ?girl=now brings the first in 3 s, key U calls her now, ?girlat=x,y places her there on the starting floor (screenshots).
  // The watchers (watchers.ts): ordinary-looking people who creep closer when the player does not look at them and freeze
  // when they do; sanity drains while they are in view. They come as sanity falls. ?watchers=off disables them,
  // key Y adds one 20 m away now (Shift+Y one sitting on a chair or bench), ?watchersat=x,y,look places one (,sit: on the seat nearest x,y) (screenshots).
  const watchers = new Watchers();
  watchers.enabled = params.get("watchers") !== "off";
  // while the player watches the security feeds the ones around them hold still, and a couple stand on the feeds instead
  const feedWatchers = new FeedWatchers();
  const watchersView = createWatchersView((url) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)); // fetched once the game is ready (see the loading below)
  scene.add(watchersView.object);
  // The elusive exits (exits.ts): the main doors (held open
  // only while watched, from far off; `MainDoorsWatch`). Exits fade as sanity drops. `progress.exits` (saved) holds what was
  // seen and opened. ?exit=main reads the doors' note and (without ?x) puts the player up the east hall facing them (debug).
  // The south front's roll-down shutters (shutters-view.ts): the main doors' two bays roll up while they are held.
  const shuttersView = createShuttersView(scene.fog as THREE.Fog);
  const shuttersOpen = params.get("shutters") === "open"; // debug (screenshots): the main doors' bays rolled up, lit as held
  mallRoot.add(shuttersView.object);
  clipMall(shuttersView.object);
  const mark = (flag: string) => {
    if (!progress.exits.includes(flag)) progress.exits.push(flag);
  };
  const mainWatch = new MainDoorsWatch();
  let mainGlow = 0.07;
  /** A sound from the doors, put at most 10 m from the player along the way to them so it is heard and points at them. */
  const doorsSound = (play: (x: number, y: number, z: number) => void) => {
    const px = player.x;
    const py = -player.z;
    const d = MAIN_DOORS.reduce((a, b) => (Math.hypot(b.x - px, b.y - py) < Math.hypot(a.x - px, a.y - py) ? b : a));
    const k = Math.min(1, 10 / Math.max(1e-3, Math.hypot(d.x - px, d.y - py)));
    play(px + (d.x - px) * k, 1.4, -(py + (d.y - py) * k));
  };
  // The security office's key (decided by Augusto, 2026-12-27): its door on floor 3 (doors.ts, f3_security) is locked
  // until the player holds it, and it hangs at the booth of a garage (garage-gen.ts, `garageKeySpot`), where the payphone
  // used to ring. E takes it: sanity back up to 75% (the garage keeps draining), the garage lets the player go (the first
  // column swaps back to the mall), and it is saved (`progress.keys`). ?key=1 starts with it (debug).
  const SECURITY_KEY = "security";
  const SECURITY_DOOR = "f3_security";
  // The office is drawn only when it can be seen (security.ts, `roomDrawn`): from in it, or with its doorway on screen
  // (shut, only close enough to look through the door's glass). Always while the feeds are watched (CAM 8 sees it).
  const officeFrustum = new THREE.Frustum();
  const officeView = new THREE.Matrix4();
  const officeBox = new THREE.Box3();
  const officeCorner = new THREE.Vector3();
  const officeSeen = (room: OfficeRoom, doorShut: boolean): boolean => {
    if (monitoring.active || params.get("roomcull") === "off") return true; // (?roomcull=off: debug, always drawn)
    const eye = { x: camera.position.x, y: -camera.position.z, floor: Math.floor(camera.position.y / FLOOR_HEIGHT) };
    if (eye.floor !== room.floor) return false;
    officeBox.makeEmpty();
    const base = room.floor * FLOOR_HEIGHT;
    for (const c of doorwayCorners(room)) {
      officeBox.expandByPoint(officeCorner.set(c.x, base, -c.y));
      officeBox.expandByPoint(officeCorner.set(c.x, base + ROOM_CULL.HEIGHT, -c.y));
    }
    camera.updateMatrixWorld();
    officeFrustum.setFromProjectionMatrix(officeView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return roomDrawn(room, eye, officeFrustum.intersectsBox(officeBox), doorShut);
  };
  const hasKey = () => progress.keys.includes(SECURITY_KEY);
  if (params.get("key") === "1") progress.keys.push(SECURITY_KEY); // debug: start holding the key
  /** The booth reached: the first column will swap back to the mall; sanity back up to 75% (the drain goes on). */
  const releaseGarage = () => {
    garageReleased = true;
    sanity.set(Math.max(sanity.level, 0.75));
    sanity.snap();
  };
  /** Whether the player can take the key now: in a door's garage, in front of the booth's hook, within reach, looking at it. */
  const keyInReach = (heading: number): boolean => {
    if (area !== "garage" || !garage || garage.layout.arrival || hasKey()) return false;
    const k = garageKeySpot(garage.layout);
    const px = player.x;
    const py = -player.z;
    const d = Math.hypot(k.x - px, k.y - py);
    return d < 1.9 && k.x - px > 0.2 && ((k.x - px) * Math.cos(heading) + (k.y - py) * Math.sin(heading)) / d > Math.cos((45 * Math.PI) / 180);
  };
  /** The key is the player's: off its hook, saved, and the garage lets them go. */
  const takeKey = () => {
    if (!garage || hasKey()) return;
    progress.keys.push(SECURITY_KEY);
    // kept in the last checkpoint at once (saves are made in the mall only): being caught before the next one keeps it
    const cp = store.read("checkpoint");
    if (cp) store.write("checkpoint", { ...cp, keys: [...progress.keys] });
    for (const g of [...garages.values(), rampGarage]) g?.view.keyHolder.children.forEach((c) => (c.visible = false));
    const k = garageKeySpot(garage.layout);
    audio.keys(k.x, k.h, -k.y, 0.8);
    releaseGarage();
    options.onNotice?.("keyTaken");
  };
  /** Hangs the key on a garage's hook (once its model has loaded), shown while the player does not hold it. */
  let keyModel: THREE.Object3D | null = null;
  function dressKey(g: Garage) {
    if (!keyModel || g.layout.arrival || g.view.keyHolder.children.length) return;
    const o = keyModel.clone(true);
    o.traverse((m) => {
      if (m instanceof THREE.Mesh && ((m.material as THREE.Material).name === "barrier" || m.name.endsWith("_far"))) m.visible = false;
    });
    o.visible = !hasKey();
    g.view.keyHolder.add(o);
  }
  const endGame = (kind: "guard" | "main", delayMs: number) => {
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
  // The legends' cycles (legends.ts): the girl, the shadow and the watchers are only hints until the player reads their
  // note (or explores enough: the backup), and all of them are fully awake while sanity is below half; on the walk out
  // with the guard too. Woken ones are saved (`progress.legends`). ?legends=awake wakes them all, ?legends=asleep keeps
  // them hints whatever happens (debug).
  const legends = new Legends();
  const legendsParam = params.get("legends");
  if (legendsParam === "awake" || legendsParam === "asleep") legends.force = legendsParam;
  const isAwake = (l: Legend) => legends.awake(l, sanity.level, rounds.phase === "escort");
  let meet: { line: number; t: number } | null = null; // the dialogue of the meeting
  let ended = false;
  // The escort: the legends that come while he walks the player out (escort.ts), and his calm lines when they lag.
  const escortDirector = new EscortDirector();
  let waitingLine = 0;
  let escortFlicker = 0; // seconds left of the player's light and the night's glow stuttering
  let subtitleToken = 0;
  /** A subtitle for `ms`, cleared after unless another has replaced it. */
  const say = (text: string, ms: number) => {
    const k = ++subtitleToken;
    options.onSubtitle?.(text);
    setTimeout(() => {
      if (k === subtitleToken) options.onSubtitle?.(null);
    }, ms);
  };
  // The security console and its monitors (security.ts): E at the console looks through the mall's cameras (the game's own
  // camera moves to the CCTV spot, in night vision); left and right change camera; E or Esc leaves. ?monitor=1 starts
  // looking through the feeds (?cam=<n> picks the camera), for screenshots.
  const monitoring = new Monitoring();
  // the office's models, fetched once for both offices (the floor 3 one and its copy in the office level)
  const securityModels = new Map<string, Promise<{ scene: THREE.Object3D }>>();
  const fetchSecurityModel = (url: string) => {
    let p = securityModels.get(url);
    if (!p) securityModels.set(url, (p = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)));
    return p;
  };
  const securityView = createSecurityView(fetchSecurityModel, MALL_ROOM, CAMERAS[CAMERAS.length - 1]); // the furniture is fetched once the game is ready
  scene.add(securityView.object);
  // The copy in the office level (offices-gen.ts, `pickSecRoom`): the same office in a maze room, a new one each visit,
  // its monitors working: CAM 1 to 7 show the mall, its CAM 8 the copy room itself (`copyCamera`). Debug: ?secnear=1
  // puts it in the arrival's chunk or next to it, ?secseed=<n> fixes the draw, ?atcopy=1 (with ?area=offices) starts at
  // its console (?atcopy=door: outside its doorway, looking in; =far: from across the room outside; =board: at its corkboard), with ?monitor=1 on its feeds.
  const copyView = createSecurityView(fetchSecurityModel, MALL_ROOM, CAMERAS[CAMERAS.length - 1]);
  copyView.object.visible = false;
  scene.add(copyView.object);
  let copyRoom: { room: OfficeRoom; console: ConsoleSpot; camera: Camera; solids: Rect[]; note: Note; cx: number; cy: number } | null = null;
  const secSeedParam = parseInt(params.get("secseed") ?? "", 10);
  const secRand = Number.isFinite(secSeedParam) ? rng(secSeedParam) : Math.random;
  /** Which feeds the monitors show: the floor 3 console's, or the copy's (CAM 8 is the copy room). */
  let feedFrom: "mall" | "copy" = "mall";
  const feedCams = (): Camera[] => (feedFrom === "copy" && copyRoom ? [...CAMERAS.slice(0, -1), copyRoom.camera] : CAMERAS);
  let monitorKey = ""; // what the HUD last got, so it is only told when something changes
  let radioWarned = false;
  let monitorStart = params.get("monitor") === "1";
  const stopMonitoring = () => {
    if (!monitoring.active) return;
    monitoring.exit();
    if (drawn !== area) drawArea(area); // the copy's feeds drew the mall (or the copy room) while the player stood in the offices
    feedWatchers.clear(); // the mall rearranges itself: the next look at the feeds shows other ones
    sanity.setDrain("feed", 0);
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
  let wasHidden = false; // to open a hiding spot's note (HIDE_NOTES) the moment the player is in
  const closeNote = () => {
    if (!reading) return;
    reading = null;
    options.onNote?.(null);
  };
  /** Shows a note and marks it read. */
  const openNote = (note: Note) => {
    reading = note;
    if (!progress.notesRead.includes(note.id)) {
      progress.notesRead.push(note.id);
      scouting.noteRead();
      notesView.setRead(progress.notesRead);
    }
    options.onNote?.(es.notes[note.id] ?? { title: note.id, body: [] });
  };
  const girlMode = params.get("girl");
  const girlDirector = new GirlDirector();
  girlDirector.enabled = girlMode !== "off";
  if (girlMode === "now") girlDirector.soon(3);
  const girlView = createGirlView((url) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)); // fetched once the game is ready (see the loading below)
  const girlVoice = audio.girl();
  scene.add(girlView.object, girlView.light); // her light stays in the scene (dimmed to nothing), so shaders never recompile
  const screensView = createScreensView();
  mallRoot.add(screensView.object, screensView.light); // the same: the screen's light is always there, at 0 while every screen is off
  let apparition: Apparition | null = null;
  let girlFloor = 0; // the floor she stands on: fixed when she appears (the player may take the stairs while she is there)
  /** She appears at `spot` on the player's floor (`omen`: only as a hint, legends.ts). */
  const showGirl = (spot: GirlSpot, omen = false): Apparition => {
    girlFloor = floor;
    return (apparition = new Apparition("corridor", spot, Math.random, omen));
  };
  let girlSubtitleUntil = 0;
  const guardView = createGuardView((url) =>
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url, (e) => {
      load.report("guard", e.loaded, e.lengthComputable && e.total > 0 ? e.total : GUARD_BYTES_GUESS);
      announce();
    }),
  ); // fetched after the mall, as part of the loading screen (see the loading below)
  scene.add(guardView.object); // with its light (at intensity 0 until he is on stage), so no shader recompiles when he appears
  // The opening: the guard is the first thing the player sees. Skipped by any debug start (?x ?y ?floor), by ?guard=off, and on a
  // game that has already met him; ?guard=now plays it from wherever the game starts.
  const guardParam = params.get("guard");
  let opening = guardParam === "off" ? "skip" : guardParam === "now" || !["x", "y", "floor"].some((k) => params.has(k)) ? "ready" : "skip";
  let guardScene: GuardScene | null = null;
  const guardAt = { x: 0, y: 0 };
  let guardLine: number | null = null;
  let tip: "move" | "flashlight" | null = null; // the controls tip being shown after the opening
  let tipAt = 0;
  const setTip = (next: typeof tip, at: number) => {
    tip = next;
    tipAt = at;
    options.onTip?.(next);
  };
  const frustum = new THREE.Frustum();
  const guardSphere = new THREE.Sphere();
  const guardPoint = new THREE.Vector3();
  const fail = new Fail();
  // Two areas: the mall, and the parking garage (a level of its own, garage-gen.ts and garage-view.ts). The mall's parking
  // strip is dressed as the garage's first column (a copy of it, turned half a turn, in each of the 6 places: 2 openings
  // x 3 floors), so entering is seamless: once the player is inside the strip and none of its holes (the opening, the
  // floor-2 secret door) is in view, the world swaps to the real garage with the same view and the maze appears beyond
  // the doorways. The way back mirrors it: after the booth (the security office's key), walking into the first column swaps back to the mall.
  // Debug key P and ?area=garage still enter with a fade, standing at the south opening.
  let area: "mall" | "garage" | "offices" = "mall";
  // `gapWalls`: the doorways from the first column to the second, which the mall walls up and opens while nobody looks
  // (`gapClosed`); `solid` is what the player collides with (the layout's boxes and the closed doorways).
  // Each of the six strip openings (2 x 3 floors) has its own garage (`entranceSeed`), built when first needed; `garage` is
  // the one the player is in (or last was in).
  type Garage = { layout: GarageLayout; view: GarageView; gapWalls: Box[]; gapClosed: boolean[]; solid: Box[]; pitShut: boolean };
  let garage: Garage | null = null;
  /** The garage a ramp led to (not cached: a new one every time). */
  let rampGarage: Garage | null = null;
  /** The garage above a ramp the player is near: built hidden-behind-the-ceiling, lined up with the ramp, ready to become the world. */
  let rampPrep: { host: Garage; idx: number; next: Garage; delta: number; tx: number; ty: number } | null = null;
  const garages = new Map<string, Garage>();
  const layouts = new Map<string, GarageLayout>();
  const placeKey = (e: GarageEntrance, f: number) => `${e.id}:${f}`;
  type Seams = { opening: { x: number; y: number }[]; gaps: { x: number; y: number }[][]; occluders: Box[] };
  /** What the mall holds for one opening and floor: the dressing (the garage's first column, in the mall's frame), its collision, seams and rows. */
  type StripPlace = { view: GarageView; boxes: Box[]; seams: Seams; rows: Set<number>; floor: number };
  let strip: { group: THREE.Group; places: Map<string, StripPlace> } | null = null;
  const garageSeedParam = params.get("garageseed"); // debug: ?garageseed=random or a number; the default seed is fixed
  const garageSeed = garageSeedParam === "random" ? Math.floor(Math.random() * 1e9) : Number.isFinite(parseInt(garageSeedParam ?? "", 10)) ? parseInt(garageSeedParam ?? "", 10) : GARAGE.SEED;
  const garageAO = params.get("garageao") !== "off"; // debug: ?garageao=off draws the garage (and the strips) without its ambient occlusion
  const GARAGE_DRAIN = 1 / 220; // sanity per second lost in the garage: full to empty in under four minutes if lost
  /** Which opening and floor the player came in by, so the way out brings them back there. */
  let stripEntry: { e: GarageEntrance; floor: number } = { e: GARAGE_ENTRANCES[1], floor: STRIP_DOOR.floor };
  /** Set once the booth has been reached (the key taken, or its hook found empty): the first column then swaps back to the mall. */
  let garageReleased = false;
  /** After the swap back the player stands inside the strip: no swap into the garage again until they have walked out of it. */
  let stripHeld = false;
  /** In the garage, standing under a working tube counts as light for sanity (like a lit area did). */
  const litByTube = (lay: GarageLayout, x: number, y: number) => lay.lights.some((l) => l.state === "on" && Math.hypot(l.x - x, l.y - y) < 3.5);
  let exitDebug = params.get("exit") ?? "";
  let roundsAtPending = params.has("roundsat");
  let watchersAtPending = params.has("watchersat");
  let girlAtPending = params.has("girlat");
  let startInGarage = params.get("area") === "garage" || params.get("area") === "ramp"; // debug: ?area=garage (or ramp: up a ramp, see enterRampMap) starts there, once everything has loaded
  // The office level (offices-gen.ts, offices-view.ts): an endless maze of office corridors, a level of its own like the
  // garage, built chunk by chunk around the player. The layout seed is fixed (?offseed=random or a number changes it).
  // `officesFrom` is where the player came in from, so the way out brings them back there. Debug: key L (with a fade) and
  // ?area=offices (then ?x ?y ?yaw in office coordinates).
  const officeSeedParam = params.get("offseed");
  const officeSeed = officeSeedParam === "random" ? Math.floor(Math.random() * 1e9) : Number.isFinite(parseInt(officeSeedParam ?? "", 10)) ? parseInt(officeSeedParam ?? "", 10) : OFFICES.SEED;
  let offices: { world: OfficeWorld; view: OfficesView } | null = null;
  /** `car`: the mall elevator they rode in (its index in `elevators.cars`), or -1 (the false wall, a debug key). */
  let officesFrom = { floor: 0, x: 0, y: 0, yaw: 0, car: -1 };
  /** The collision boxes around the player in the offices, kept until they move to another chunk. */
  let officeBoxes: { key: string; boxes: Rect[] } = { key: "", boxes: [] };
  let startInOffices = params.get("area") === "offices";
  // The way out of the offices: one exit door, placed at random each visit 2 to 3 chunks from the arrival (?exitseed=<n>
  // fixes the draw, ?exitnear=1 puts it in the arrival's chunk: debug). It moves when the player strays too far from it.
  let officeExit: ExitSpot | null = null;
  const exitSeedParam = parseInt(params.get("exitseed") ?? "", 10);
  const exitRand = Number.isFinite(exitSeedParam) ? rng(exitSeedParam) : Math.random;
  const placeOfficeExit = () => {
    if (!offices) return;
    const near = params.get("exitnear") === "1";
    officeExit = pickExit(offices.world, exitRand, 0, 0, near ? 0 : EXIT_DOOR.MIN, near ? 0 : EXIT_DOOR.MAX);
    offices.view.setExit(officeExit);
  };
  /** The security office's copy: a new room each visit, 1 to 3 chunks from the arrival (?secnear=1: 0 to 1). */
  const placeCopyRoom = () => {
    if (!offices) return;
    const near = params.get("secnear") === "1";
    setCopyRoom(pickSecRoom(offices.world, secRand, 0, 0, near ? 0 : SEC_ROOM.MIN, near ? 1 : SEC_ROOM.MAX));
  };
  // what makes it findable from the corridors (Augusto could not find it, 2026-12-27): now and then a crackle from the
  // radio left on the desk (audio-first, like the guard), plus the light spill (security-view.ts)
  let copyRadioAt = 0;
  const setCopyRoom = (cell: SecRoomCell | null) => {
    if (!cell) {
      copyRoom = null;
      return;
    }
    const room = secRoomFrame(cell);
    const camera = copyCamera(room, OFFICES.HEIGHT);
    copyRoom = { room, console: consoleOf(room), camera, solids: roomSolids(room), note: logNote(room), cx: Math.floor(cell.gx / OFFICES.GRID), cy: Math.floor(cell.gy / OFFICES.GRID) };
    copyView.setRoom(room, camera);
  };
  // The black of a fail (caught, fainted): a plain overlay, so it works on every quality preset, under the HUD text (z-index 5).
  const blackout = document.createElement("div");
  blackout.style.cssText = "position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:2";
  root.append(blackout);
  let nav: NavGrid | null = null; // the shadow's map, also used to pick where the player wakes up after fainting
  const shadowView = createShadowView((origin, dir, far) => walk.castWall(origin, dir, far));
  scene.add(shadowView.object);
  const shadowSound = audio.shadow();
  // The score: three layers mixed by sanity, stepping back while the shadow is in the mall (music.ts).
  // ?music=off (debug) leaves it out.
  const music = params.get("music") === "off" ? null : audio.music();
  const shadowMode = params.get("shadow"); // debug: ?shadow=off (it never comes), ?shadow=now (it comes within seconds)
  doors.auto = params.get("doors") !== "off"; // debug: ?doors=off stops the mall moving doors by itself

  // Shader warm-up (card "Compile shaders at load time"): three.js builds a material's program the first time it is
  // drawn, which can freeze a frame mid-game (the first frame the shadow, the guard or a fallen chair shows up).
  // After loading, everything that can ever appear is made visible once and compiled, then hidden again, and the
  // post-processing passes render one frame. The compile runs in parallel off the main thread (compileAsync), against
  // the render target the frames really draw into (`post.compileTarget`: on medium and high the scene goes through the
  // post-processing chain, and those programs differ from the on-screen ones), and nothing is drawn until it is over:
  // a frame drawn earlier would compile everything in it on the main thread, one program at a time (a long freeze on a
  // first visit, when the browser has no compiled shaders cached). ?precompile=off skips it (to compare);
  // ?precompile=sync is for headless screenshots (`npm run shots`): headless Chrome's virtual time races ahead whenever
  // the page waits on something (a parallel compile, an image decode) and the budget would run out before loading ends,
  // so it compiles on the main thread and keeps drawing while loading, which paces virtual time to the real work.
  // ?stats=1 shows how long it took; `npm run bench:load` counts the programs.
  let warmMs = -1;
  let worstNow = 0; // ms
  let worstShown = 0;
  let worstSince = performance.now();
  let warmDone = false; // the warm-up changes what is visible while it runs, so nothing else may show or hide areas until it is over
  const syncCompile = params.get("precompile") === "sync";
  /** Compiles everything `root` holds, for the target the frames draw into (`targetScene`: whose lights and fog count). */
  const compileFor = (root: THREE.Object3D, targetScene: THREE.Scene | null = null): Promise<unknown> => {
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(post.compileTarget()); // the programs are made inside the calls below, for the current target
    try {
      if (syncCompile) {
        renderer.compile(root, camera, targetScene);
        return Promise.resolve();
      }
      return renderer.compileAsync(root, camera, targetScene);
    } finally {
      renderer.setRenderTarget(target);
    }
  };
  const warmUp = async () => {
    if (params.get("precompile") === "off") {
      warmDone = true;
      return;
    }
    const t0 = performance.now();
    const asleep = [shadowView.object, guardView.object, girlView.object, screensView.object, ...(garage ? [garage.view.group] : []), ...(offices ? [offices.view.group] : [])].filter((o) => !o.visible);
    asleep.forEach((o) => (o.visible = true));
    const elevSleep = elevView.wake(); // one of every elevator part: the cars, leaves, docked landings, indicators
    // A loose chair and a bin of each kind: they are plain meshes, a different shader variant from the instanced kit pieces.
    const mute = { onImpact: () => {}, onScrape: () => {}, walkable: () => true };
    noiseWorld?.spawn("chair_tip", { x: 0, y: 0, heading: 0 }, 0, mute, () => true);
    noiseWorld?.spawn("bin_tip", { x: 0, y: 0, heading: 0 }, 0, mute, () => true);
    shadowFlags(scene); // (part of each program: set before compiling)
    try {
      await compileFor(scene);
    } catch (err) {
      console.error("Shader warm-up failed", err);
    }
    noiseWorld?.clear();
    asleep.forEach((o) => (o.visible = false));
    elevSleep();
    post.render(0); // bloom and film compile on their first render
    warmMs = performance.now() - t0;
    warmDone = true;
    // Starting on a preset with the flashlight's shadow, and free to drop to one without it (the governor): the programs
    // without the shadow too, in the background (a material keeps one per light setup), so a drop mid-game does not
    // rebuild every shader at once. The light setup is read when the compile is called, so it is put back right away.
    if (autoQuality && torch.castShadow) {
      torch.castShadow = false;
      const spare = compileFor(scene).catch((err) => console.error("Shader warm-up (no flashlight shadow) failed", err));
      torch.castShadow = true;
      void spare;
    }
  };
  /**
   * The warm-up for a model that arrives after it (the girl): its programs compiled in parallel, for the target the
   * frames draw into, and its textures uploaded one a frame, so the first frame it shows in does not stall.
   */
  const prepareLate = async (model: THREE.Object3D) => {
    shadowFlags(model);
    await compileFor(model, scene); // with the scene's lights: the programs depend on them
    const textures = new Set<THREE.Texture>();
    model.traverse((o) => {
      const material = (o as THREE.Mesh).material;
      for (const m of Array.isArray(material) ? material : material ? [material] : [])
        for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value);
    });
    for (const texture of textures) {
      renderer.initTexture(texture);
      await new Promise((next) => requestAnimationFrame(next));
    }
  };

  // Loading progress (load-progress.ts): the weights are about each part's share of the wait (the mall is 1.2 MB, the kit
  // pieces about 1 MB, the guard about 1 MB after them, the rest small, then the shader warm-up).
  // The order matters on a slow connection: the mall, the kit pieces and the baked occlusion first, side by side; the
  // guard once they are in (he is the first thing the player sees, so he is part of the wait, but he must not slow the
  // mall down); the girl only after the game is ready (she is not needed for minutes), with her own warm-up.
  const load = new LoadProgress([
    { name: "mall", weight: 5 },
    { name: "props", weight: 4 },
    { name: "ao", weight: 0.3 },
    { name: "light", weight: 0.5 },
    { name: "nav", weight: 0.3 },
    { name: "extra", weight: 0.6 },
    { name: "guard", weight: 4 },
    { name: "warm", weight: 2 },
  ]);
  let lastAnnounced = -1;
  // Told only when the shown percent changes (each download reports many times a second, and each tell re-renders the HUD).
  const announce = (error = false) => {
    const progress = Math.floor(load.value * 100) / 100;
    if (!error && !load.complete && progress === lastAnnounced) return;
    lastAnnounced = progress;
    options.onLoad?.({ progress: load.complete ? 1 : progress, ready: load.complete && !error, error });
  };
  const MALL_BYTES_GUESS = 1_300_000; // when the server does not say how long the file is
  const GUARD_BYTES_GUESS = 1_100_000;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  announce();
  void (async () => {
    try {
      // The props are optional: a missing or broken props file must not stop the mall from loading.
      const [gltf, loadedProps, ao, nightLight] = await Promise.all([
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
        new THREE.TextureLoader()
          .loadAsync(NIGHT_LIGHT.URL)
          .catch((err) => {
            console.error("Could not load the baked night light", err);
            return null;
          })
          .then((t) => (load.finish("light"), announce(), t)),
      ]);
      // the guard now that the big files are in (he must be here before the warm-up, which compiles his shaders); the
      // girl too when ?girlat places her (screenshots: she is then in place, warmed up, the moment the game is ready)
      const guardIn = guardView.load().then(() => {
        load.finish("guard");
        announce();
      });
      const girlIn = girlAtPending ? girlView.load() : null;
      // the watchers too when ?watchersat places one (a late load never lands in a screenshot's virtual time)
      const watchersIn = watchersAtPending ? watchersView.load() : null;
      // screenshots (precompile=sync): the security office furniture alongside the guard, before the warm-up, so it is in
      // every shot (headless virtual time races ahead while images decode, so a late load never lands in time)
      // the kit pieces' surfaces. No baked night light: the copy stands in the office level, and it shares its materials with
      // the real office (one fetch, cloned), a closed room on floor 3 that neither the sky nor the street reaches
      const styleOffice = (model: THREE.Object3D) => styleBlockout(model, QUALITY_PRESETS[quality].detail, { light: false });
      const securityIn = syncCompile ? Promise.all([securityView.load((model) => void clipMall(model), styleOffice), copyView.load(undefined, styleOffice)]) : null;
      setBakedAO(ao); // before the first styled frame: the shader samples it
      setNightLight(nightLight);
      gltf.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const kind = (o.material as THREE.Material).name; // chunks share the material's name; node names are made unique
        if (kind === "barrier" || kind === "floor_ramp") o.visible = false; // collision only; the ramp is the ground over the escalators' steps
        if (kind === "glass" || kind === "rails") o.renderOrder = 1;
        if (kind === "glass") fogGlass(o.material as THREE.Material);
      });
      mallRoot.add(gltf.scene);
      clipMall(gltf.scene);
      blockout = gltf.scene;
      styleBlockout(gltf.scene, QUALITY_PRESETS[quality].detail);
      mallRoot.add(escView.group);
      clipMall(escView.group);
      styleBlockout(escView.group, QUALITY_PRESETS[quality].detail);
      if (loadedProps) {
        mallRoot.add(loadedProps.group);
        clipMall(loadedProps.group);
        styleBlockout(loadedProps.group, QUALITY_PRESETS[quality].detail); // the kit pieces get the same surface detail
        props = loadedProps;
      }
      doors.load(gltf.scene);
      const piece = (name: string) => loader.loadAsync(`./models/kit/${name}.glb`).then((g) => g.scene).catch(() => null); // optional: no model, no event of that kind
      if (params.get("secdoor") === "open") {
        // debug (screenshots): the security office's door unlocked and open
        doors.unlock(SECURITY_DOOR);
        doors.openNow(SECURITY_DOOR);
      }
      // the key on the garages' booth hook (any built already too)
      void piece("sec_key_ring").then((o) => {
        if (!o) return;
        styleBlockout(o, QUALITY_PRESETS[quality].detail);
        keyModel = o;
        for (const g of [...garages.values(), rampGarage]) if (g) dressKey(g);
      });
      const carTypes = ["hatch", "sedan", "suv", "4x4", "pickup", "van"] as const;
      const [chairPiece, binPiece, , ...carPieces] = await Promise.all([piece("chair_loose"), piece("trash_bin"), elevView.load(piece), ...carTypes.map((t) => piece(`car_${t}`))]);
      // the garage's parked cars, before the strips and garages are built (a missing one is drawn as the old box)
      setGarageCars(Object.fromEntries(carTypes.map((t, k) => [t, carPieces[k]])), QUALITY_PRESETS[quality].detail);
      styleBlockout(elevView.group, QUALITY_PRESETS[quality].detail);
      load.finish("extra");
      announce();
      noiseWorld = createNoiseWorld({ chair: chairPiece, bin: binPiece });
      mallRoot.add(noiseWorld.object);
      clipMall(noiseWorld.object);
      styleBlockout(noiseWorld.object, QUALITY_PRESETS[quality].detail);
      if (loadedProps) hiding.spots = spotsFromProps(loadedProps.instances, FLOOR_HEIGHT);
      if (loadedProps) watchers.seats = seatsFromProps(loadedProps.instances, FLOOR_HEIGHT); // the chairs and benches they can sit on
      const hideParam = params.get("hide");
      if (hideParam) {
        // debug: ?hide=1 starts already hidden in the first spot on the starting floor, ?hide=<piece> in the first of that
        // piece (e.g. cinema_counter_popcorn): for screenshots, where time stands still
        const first = hiding.spots.find((s) => s.floor === floor && (hideParam === "1" || s.id.startsWith(`${hideParam}#`)));
        if (first) {
          const entry = { spot: first, end: first.shape.ends[0], along: 0 };
          const [gx, gy] = hiding.gate(entry);
          hiding.enter(entry, gx, gy, yaw);
          const pose = hiding.update(HIDING.ENTER_TIME, yaw);
          if (pose) {
            player.set(pose.x, floor * FLOOR_HEIGHT + stageLift(floor, gx, gy), -pose.y);
            yaw = pose.yaw;
            crouch = 1;
            hideEye = pose.eye;
            eyeY = NaN; // snap the camera to the new height, as every move by the game does
            flashOn = false;
          }
        }
      }
      walk.load(gltf.scene, [...(loadedProps?.colliders ?? []), ...securityView.colliders()]);
      // the security office's steel doors get their detailed leaves, after the colliders are built: a door's leaves are
      // never walls (doors.ts keeps the player out of a shut one)
      void doors.dressLeaves(piece, (o) => styleBlockout(o, QUALITY_PRESETS[quality].detail));
      try {
        nav = NavGrid.fromData((await (await fetch(NAV_URL)).json()) as NavData);
        const made = new Shadow(nav);
        made.director = shadowMode !== "off";
        made.omenSpotOk = (x, y) => unseen(x, y, floor); // a hint appears where the player does not look now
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
          buildStrip();
          return garageFor(GARAGE_ENTRANCES[1], STRIP_DOOR.floor); // the debug key's garage; the others are built when the player is in their strip
        } catch (err) {
          console.error("Could not build the garage", err);
          return null;
        }
      })();
      offices = (() => {
        try {
          // built hidden around the arrival at load, so going in costs nothing and its shaders are in the warm-up
          const world = new OfficeWorld(officeSeed);
          const view = createOfficesView(world);
          view.group.visible = false;
          view.stream(OFFICE_ARRIVAL.x, OFFICE_ARRIVAL.y);
          scene.add(view.group);
          return { world, view };
        } catch (err) {
          console.error("Could not build the office level", err);
          return null;
        }
      })();
      placeOfficeExit(); // (in place before the warm-up, so its shaders are compiled with the rest)
      elevators.avail = { offices: !!offices, garage: !!garage }; // where a wrong ride may open
      if (elevOpen)
        for (const c of elevators.cars) {
          c.floor = floor;
          c.display = String(floor + 1);
          holdOpen(c);
        }
      await guardIn;
      await securityIn;
      await girlIn;
      await watchersIn;
      await warmUp();
      load.finish("warm");
      if (params.get("noiserest") === "1" && noiseWorld) {
        // debug (screenshots, where time stands still): a chair tipped back, a bin on its side and a slid chair, already
        // at rest 2 to 4 m ahead. After the warm-up, which clears the loose objects it makes.
        const ahead = (d: number, side: number) => ({ x: player.x + -Math.sin(yaw) * d + Math.cos(yaw) * side, y: -player.z + Math.cos(yaw) * d + Math.sin(yaw) * side });
        const mute = { onImpact: () => {}, onScrape: () => {}, walkable: () => true };
        noiseWorld.spawn("chair_tip", { ...ahead(2.5, -0.8), heading: yawToHeading(yaw) + 0.5 }, floor, mute, () => true);
        noiseWorld.spawn("bin_tip", { ...ahead(3.5, 0.9), heading: yawToHeading(yaw) - 0.8 }, floor, mute, () => true);
        noiseWorld.spawn("chair_slide", { ...ahead(4.2, -0.2), heading: yawToHeading(yaw) + 2.4 }, floor, mute, () => true);
        for (let i = 0; i < 300; i++) noiseWorld.update(1 / 60, mute);
      }
      announce();
      // the girl, now that the game is ready (only if she can appear: ?girl=off skips her)
      if (girlDirector.enabled && !girlIn) void girlView.load(prepareLate);
      // the watchers too (none come for the first minutes either; until their models are in, stand-ins are drawn)
      if (watchers.enabled || watchersAtPending) void watchersView.load(prepareLate);
      // the security office furniture (floor 3, far from the start): after the game is ready too, warmed up the same way
      if (!syncCompile) {
        const styleOffice = (model: THREE.Object3D) => styleBlockout(model, QUALITY_PRESETS[quality].detail, { light: false }); // (see above)
        void securityView
          .load(async (model) => {
            clipMall(model);
            await prepareLate(model);
          }, styleOffice)
          .then(() => copyView.load(prepareLate, styleOffice)); // (the copy shares the fetched files)
      }
    } catch (err) {
      console.error("Could not load the mall blockout", err);
      announce(true);
    }
  })();

  /** The layout behind an opening on a floor: its own seed, generated once. */
  function layoutOf(e: GarageEntrance, f: number): GarageLayout {
    let layout = layouts.get(placeKey(e, f));
    if (!layout) {
      layout = generateGarage(entranceSeed(garageSeed, e, f));
      layouts.set(placeKey(e, f), layout);
    }
    return layout;
  }
  /** The mall's dressing for one opening and floor: the garage's first column in the mall's frame, its collision, seams and rows. */
  function makePlace(e: GarageEntrance, f: number, layout: GarageLayout, group: THREE.Group): StripPlace {
    const door = e.id === "strip_south" && f === STRIP_DOOR.floor; // the floor-2 secret door's gap in the far wall
    const part = stripPart(layout, door);
    const view = createGarageView(part, { partial: true, aoFrom: layout, ao: garageAO }); // (its occlusion baked from the whole garage, like the garage's own column 0)
    view.group.rotation.y = Math.PI;
    view.group.position.set(e.x, f * FLOOR_HEIGHT + 0.015, -blockRange(e).y1); // just above the mall's floor, no z-fighting
    group.add(view.group);
    // what differs between the strip and the garage's column 0, and the walls both share that can hide it
    const seams: Seams = { ...stripSeams(layout, door), occluders: stripPart(layout, door, false).boxes.filter((b) => b.kind === "wall" || b.kind === "column") };
    return { view, boxes: stripBoxes(part, e), seams, rows: stripRows(layout), floor: f };
  }
  /** The whole garage behind an opening on a floor, built (hidden) the first time it is asked for. */
  function garageFor(e: GarageEntrance, f: number): Garage {
    let g = garages.get(placeKey(e, f));
    if (!g) {
      g = buildGarage(layoutOf(e, f));
      garages.set(placeKey(e, f), g);
    }
    return g;
  }
  /** A garage from a layout, hidden. What the player collides with leaves out the ramps: they walk up them. */
  function buildGarage(layout: GarageLayout): Garage {
    const walls = gapWalls(layout);
    const view = createGarageView(layout, { gapWalls: walls, ao: garageAO });
    view.group.visible = false;
    scene.add(view.group);
    const g: Garage = { layout, view, gapWalls: walls, gapClosed: walls.map(() => false), solid: [], pitShut: false };
    refreshSolid(g);
    dressKey(g);
    return g;
  }
  /** What the player collides with: the walls and cars (not the ramps, which are walked), the pit's walls, the doorways that are walled up. */
  function refreshSolid(g: Garage) {
    g.solid = [...g.layout.boxes.filter((b) => b.kind !== "ramp"), ...pitBoxes(g.layout, g.pitShut), ...exitPen(g.layout), ...g.gapWalls.filter((_, k) => g.gapClosed[k])];
  }

  /** Dresses the mall's parking strip as each garage's first column, in each of the 6 places (2 openings x 3 floors). */
  function buildStrip() {
    const group = new THREE.Group();
    const places = new Map<string, StripPlace>();
    for (const e of GARAGE_ENTRANCES) for (let f = 0; f < 3; f++) places.set(placeKey(e, f), makePlace(e, f, layoutOf(e, f), group));
    group.visible = area === "mall";
    scene.add(group);
    strip = { group, places };
    // nobody else walks in the strip (the shadow, a noise): the dressing has no map of its own
    nav?.blockRect(STRIP_WEST, blockRange(GARAGE_ENTRANCES[1]).y0, 15, blockRange(GARAGE_ENTRANCES[0]).y1);
  }

  const keys = new Set<string>();
  let locked = false;
  let touchPausedAt = -Infinity; // when the touch pause button was last used (see requestLock)
  // Touch: "Toca para jugar" (a user gesture) also asks for fullscreen, which hides the address bar, and locks landscape.
  // Android browsers and iPads allow it; an iPhone's Safari does not (only from the home screen), so failures are ignored.
  // Leaving fullscreen (the back gesture) does not pause; the next tap to play asks for it again.
  const enterFullscreen = () => {
    const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (document.fullscreenElement || doc.webkitFullscreenElement) return;
    const request = root.requestFullscreen?.bind(root) ?? root.webkitRequestFullscreen?.bind(root);
    if (!request) return;
    try {
      Promise.resolve(request({ navigationUI: "hide" } as FullscreenOptions))
        .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.("landscape"))
        .catch(() => {});
    } catch {
      // not allowed here (an iframe without allowfullscreen, no gesture): play in the page as before
    }
  };
  let charge = 1;
  /** Near the guard on the way out, the player stands in his flashlight's light: the shadow sees them as if their own were on. */
  /** The legends hit harder on the walk out with the guard (escort.ts). */
  const legendScale = () => (rounds.phase === "escort" ? ESCORT.LEGEND_DRAIN : 1);
  const inGuardLight = () => rounds.phase === "escort" && Math.hypot(rounds.x - player.x, rounds.y + player.z, rounds.z - player.y) < ESCORT_LIGHT;
  const playerSense = (): PlayerSense => ({ x: player.x, y: -player.z, floor, speed: Math.hypot(velocity.x, velocity.y), flashlightOn: (flashOn && charge > 0) || inGuardLight(), hidden: hiding.hidden });
  /**
   * The girl is gone at once (she has left, the player fainted or loaded a save, the mall was left): her model, her
   * light, her voice and her drain. Without the model and light, the view would stay drawn where she last stood.
   */
  const dismissGirl = () => {
    apparition = null;
    sanity.setDrain("girl", 0);
    girlView.update(0, 0, 0, 0, 0, 0);
    girlVoice.update(0, 0, 0, 0);
  };
  const restore = (slot: SaveSlot): boolean => {
    const saved = store.read(slot);
    if (!saved || saved.area !== "mall") return false; // the garage is its own level, not built yet
    leaveLevel(); // a load from the pause menu in the garage or the offices comes back to the mall
    hiding.reset();
    guardScene?.finish(); // a load is not the opening
    dismissGirl();
    opening = "skip";
    mainWatch.reset();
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
    legends.load(saved.legends);
    progress.legends = [...legends.woken];
    progress.keys = [...saved.keys];
    doors.relock(SECURITY_KEY); // the security office: locked and shut again (a save holding its key opens it with E)
    for (const g of [...garages.values(), rampGarage]) g?.view.keyHolder.children.forEach((c) => (c.visible = !hasKey()));
    stamina.reset();
    sanity.set(1); // sanity and the flashlight charge are not saved: they start fresh
    sanity.snap();
    charge = 1;
    atrium.reset(saved.x, saved.y); // no checkpoint from the load itself
    shadow?.reset(30); // whatever was hunting is gone; it may come back later
    elevators.reset();
    return true;
  };

  /**
   * Whether the plan point, `h` meters above floor `f`, is in the flashlight's bright middle and in sight: a hint of a
   * legend (legends.ts) is gone the moment the light finds it.
   */
  const inTorchBeam = (x: number, y: number, f: number, h: number): boolean => {
    if (f !== floor || !nav || monitoring.active) return false;
    camera.getWorldPosition(beamEye);
    camera.getWorldDirection(beamDir);
    beamTo.set(x, f * FLOOR_HEIGHT + h, -y).sub(beamEye);
    const d = beamTo.length();
    return inBeam(flashOn && charge > 0, d, d < 1e-3 ? 0 : beamTo.angleTo(beamDir), torch.distance || 40) && nav.sees(floor, player.x, -player.z, x, y);
  };
  const beamEye = new THREE.Vector3();
  const beamDir = new THREE.Vector3();
  const beamTo = new THREE.Vector3();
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

  /** Every screen in the mall, from the placed kit pieces (once the props are in). */
  const screens = () => (screenList ??= props ? screenSpots(props.instances, FLOOR_HEIGHT) : []);
  /** Whether the player cannot see the screen right now: another floor, behind a wall, or outside the camera's view. */
  const screenUnseen = (s: ScreenSpot) =>
    s.floor !== floor || !nav || !nav.sees(floor, player.x, -player.z, s.x, s.y) || !frustum.setFromProjectionMatrix(projView).intersectsSphere(guardSphere.set(guardPoint.set(s.x, s.floor * FLOOR_HEIGHT + s.z, -s.y), Math.max(s.width, s.height) / 2 + 0.3));
  /** Turns screen `i` on now. */
  const startScreen = (i: number, show: "static" | "frozen", hold: boolean) => {
    const spot = screens()[i];
    let shows = show;
    if (shows === "frozen") {
      // the room as the screen sees it, now: kit pieces picked for its camera, then for the player's again next frame
      const lod = Number.isFinite(lodOverride) ? lodOverride : QUALITY_PRESETS[quality].lodDistance;
      const eye = new THREE.Vector3(player.x, player.y + EYE_HEIGHT, player.z);
      const ok = screensView.capture(renderer, scene, spot, FLOOR_HEIGHT, eye, post.compileTarget(), (cam) => props?.update(cam, lod, QUALITY_PRESETS[quality].fogFar));
      if (!ok) shows = "static"; // no post target (lowest settings): a picture would need shaders of its own
    }
    screensView.show(spot, shows, FLOOR_HEIGHT);
    screenOn = { event: new ScreenEvent(i, shows), sound: audio.screen(spot.x, spot.floor * FLOOR_HEIGHT + spot.z, -spot.y, shows === "frozen"), hold };
  };
  /** One screen, now, out of the player's sight. False if there was none to turn on. */
  const fireScreen = (): boolean => {
    if (!nav || screenOn || area !== "mall") return false;
    const i = pickScreen(screens(), floor, player.x, -player.z, screenUnseen, (s) => !!nav?.sees(floor, player.x, -player.z, s.x, s.y), Math.random);
    if (i < 0) return false;
    startScreen(i, pickShow(sanity.shift, Math.random), false);
    return true;
  };
  const stopScreen = (click: boolean) => {
    if (!screenOn) return;
    screenOn.sound.stop(click);
    screensView.hide();
    screenOn = null;
  };

  /** Which world is drawn: the area the player is in, or what a feed of the copy's monitors shows. */
  let drawn: "mall" | "garage" | "offices" = "mall";
  /** Draws one area and hides the others (no side effects on the game: showArea does those). */
  const drawArea = (next: "mall" | "garage" | "offices") => {
    drawn = next;
    const inMall = next === "mall";
    // a garage reached by a ramp has the mall outside its exit doorway: the mall is drawn in the garage's frame (the half
    // turn that `garageToStrip` is), clipped at the doorway, so going out is the same place the whole way
    const beyond = next === "garage" && !!garage?.layout.arrival;
    const shown = inMall || beyond;
    if (beyond) {
      const o = garageToStrip(stripEntry.e, 0, 0);
      mallRoot.rotation.y = Math.PI;
      mallRoot.position.set(o.x, -stripEntry.floor * FLOOR_HEIGHT, -o.y);
    } else {
      mallRoot.rotation.y = 0;
      mallRoot.position.set(0, 0, 0);
    }
    mallRoot.updateMatrixWorld(true);
    setMallFrame(beyond ? mallRoot : null);
    mallClip.constant = beyond ? -0.16 : 1e6; // (just outside the garage's west wall, whose outer face is at -0.15)
    if (blockout) blockout.visible = shown;
    if (props) props.group.visible = shown;
    escView.group.visible = shown; // (the escalators were drawn in the garage and the offices too: 38k triangles for nothing)
    if (noiseWorld) noiseWorld.object.visible = shown;
    shuttersView.object.visible = shown;
    sky.mesh.visible = inMall;
    notesView.object.visible = inMall;
    securityView.object.visible = inMall;
    if (garage) garage.view.group.visible = next === "garage";
    if (offices) offices.view.group.visible = next === "offices";
    if (strip) strip.group.visible = inMall;
    if (next !== "offices") copyView.object.visible = false; // (in the offices: while its room's chunk is built)
  };
  /** Shows one area and hides the others. */
  const showArea = (next: "mall" | "garage" | "offices") => {
    area = next;
    const inMall = next === "mall";
    drawArea(next);
    if (!inMall) {
      dismissGirl();
      closeNote();
      stopMonitoring();
      watchers.clear();
      shadowView.object.visible = false;
      guardView.update(0, 0, 0, 0, false, "idle", 0);
    }
  };
  /**
   * Whether a seam between the strip's block and the garage's column 0 could be on screen: `pick` chooses which (the
   * opening and the floor-2 secret door's gap, or one doorway to column 1). `inGarage` says which frame the player is in.
   * The cone is the screen's width (at the running FOV) plus a margin; looking steeply up or down counts as seeing it.
   */
  const seamInView = (e: GarageEntrance, f: number, inGarage: boolean, pick: (s: Seams) => { x: number; y: number }[]) => {
    if (!strip) return true;
    if (Math.abs(pitch) > THREE.MathUtils.degToRad(50)) return true;
    const s = strip.places.get(placeKey(e, f))?.seams;
    if (!s) return true;
    const eye = inGarage ? { x: player.x, y: -player.z } : stripToGarage(e, player.x, -player.z);
    const flip = inGarage ? 1 : -1; // the half turn reverses directions
    const fwd = { x: -Math.sin(yaw) * flip, y: Math.cos(yaw) * flip };
    const vFov = THREE.MathUtils.degToRad(Math.max(camera.fov, baseFov + RUN_FOV - FOV));
    const half = Math.atan(Math.tan(vFov / 2) * camera.aspect) + THREE.MathUtils.degToRad(6);
    return seamSeen(s.occluders, pick(s), eye, fwd, Math.cos(Math.min(half, Math.PI * 0.95)));
  };
  /** Whether an arrival garage's exit doorway could be on screen (so the garage behind the player must stay): the doorway's cone plus a margin. */
  const exitInView = (lay: GarageLayout) => {
    if (Math.abs(pitch) > THREE.MathUtils.degToRad(50)) return true;
    const dx = -player.x;
    const dy = lay.stairDoor.y + player.z;
    const d = Math.max(0.5, Math.hypot(dx, dy));
    const cosA = (-Math.sin(yaw) * dx + Math.cos(yaw) * dy) / d;
    const vFov = THREE.MathUtils.degToRad(Math.max(camera.fov, baseFov + RUN_FOV - FOV));
    const half = Math.atan(Math.tan(vFov / 2) * camera.aspect) + THREE.MathUtils.degToRad(6) + Math.atan(GARAGE.GAP / d);
    return cosA > Math.cos(Math.min(half, Math.PI * 0.95));
  };
  /** The world turns half a turn about the vertical axis at the swap: same view, other level. */
  const turnAround = () => {
    yaw += Math.PI;
    velocity.set(-velocity.x, -velocity.y);
    walk.fallSpeed = 0;
    eyeY = NaN;
  };
  /** Walls up or opens the garage's doorways from the first column to the second (view and collision). */
  const setGaps = (closed: (k: number) => boolean) => {
    if (!garage) return;
    const g = garage;
    g.gapClosed = g.gapWalls.map((_, k) => closed(k));
    g.gapClosed.forEach((c, k) => g.view.setGapWall(k, c));
    refreshSolid(g);
  };
  /** The elevator in a door's garage wall: always there, dead (the way a wrong ride comes in). */
  const dockGarage = (g: Garage) => {
    const d = g.layout.elevatorDock;
    if (!d) return null;
    const c = elevators.dock("garage", d, "");
    elevView.dockLook("garage");
    if (elevOpen) holdOpen(c);
    return d;
  };
  /** Mall to garage with nothing changing on screen: the strip's dressing is the garage's first column, closed like it. */
  const swapToGarage = (e: GarageEntrance, f: number) => {
    if (!garage) return;
    garage.view.group.visible = false;
    garage = garageFor(e, f); // each opening has its own garage
    const g = stripToGarage(e, player.x, -player.z);
    guardScene?.finish();
    opening = "skip";
    hiding.reset();
    shadow?.reset(60);
    stripEntry = { e, floor: f };
    garageReleased = false;
    setGaps(() => true); // the doorways to the second column open one by one, each while the player is not looking at it
    showArea("garage");
    dockGarage(garage);
    floor = 0;
    player.set(g.x, 0, -g.y);
    turnAround();
  };
  /** Garage to mall, the same way: the strip's block around the player, the wall of the stairwell now an opening. */
  const swapToMall = () => {
    const { e, floor: f } = stripEntry;
    const m = garageToStrip(e, player.x, -player.z);
    showArea("mall");
    sanity.setDrain("garage", 0);
    elevators.dockCar = null;
    stripHeld = true;
    floor = f;
    player.set(m.x, f * FLOOR_HEIGHT, -m.y);
    turnAround();
    atrium.reset(m.x, m.y);
    shadow?.reset(40);
  };
  const enterGarage = () => {
    if (!garage) return;
    guardScene?.finish();
    opening = "skip";
    hiding.reset();
    shadow?.reset(60);
    garage.view.group.visible = false;
    garage = garageFor(GARAGE_ENTRANCES[1], STRIP_DOOR.floor); // the debug key's garage: the south opening on floor 2
    setGaps(() => false); // (by the fade: no strip to match)
    showArea("garage");
    dockGarage(garage);
    const sp = garage.layout.spawn;
    floor = 0;
    player.set(sp.x, 0, -sp.y);
    yaw = headingToYaw(sp.heading);
    pitch = 0;
    velocity.set(0, 0);
    walk.fallSpeed = 0;
    eyeY = NaN;
    stripEntry = { e: GARAGE_ENTRANCES[1], floor: STRIP_DOOR.floor }; // the spawn is the south opening's block
    garageReleased = false;
  };
  /** A random one of the six strip openings (or the debug ?ramptarget=<north|south>:<floor 1-3>): where a ramp garage's doorway comes out. */
  const pickStripTarget = () => {
    const [side, fl] = (params.get("ramptarget") ?? "").split(":");
    const e = GARAGE_ENTRANCES.find((x) => x.id === `strip_${side}`) ?? GARAGE_ENTRANCES[Math.floor(Math.random() * GARAGE_ENTRANCES.length)];
    const f = Number.isFinite(parseInt(fl, 10)) ? Math.min(2, Math.max(0, parseInt(fl, 10) - 1)) : Math.floor(Math.random() * 3);
    return { e, floor: f };
  };
  const rampSeed = () => {
    const seedParam = parseInt(params.get("rampseed") ?? "", 10); // debug: ?rampseed=<n>
    return Number.isFinite(seedParam) ? seedParam : Math.floor(Math.random() * 1e9);
  };
  const dropPrep = () => {
    rampPrep?.next.view.dispose();
    rampPrep = null;
  };
  /**
   * The garage above a ramp, built while the player is near it: the next garage's landing (the ramp from below, the same
   * shape) is turned and placed exactly over this ramp, a ramp's rise above, so what the player sees through the ceiling's
   * hole is where they are going. Its pit stays hidden (this garage's own ramp is the one on screen).
   */
  const prepRamp = (host: Garage, idx: number) => {
    dropPrep();
    const layout = generateGarage(rampSeed(), { arrival: true });
    const r = host.layout.ramps[idx];
    const l = layout.landing;
    if (!r || !l) return;
    const next = buildGarage(layout);
    const delta = r.rise - l.rise; // the turn from the next garage's frame to this one's
    const c0 = { x: (r.box.x0 + r.box.x1) / 2, y: (r.box.y0 + r.box.y1) / 2 };
    const c1 = { x: (l.box.x0 + l.box.x1) / 2, y: (l.box.y0 + l.box.y1) / 2 };
    const tx = c0.x - (Math.cos(delta) * c1.x - Math.sin(delta) * c1.y);
    const ty = c0.y - (Math.sin(delta) * c1.x + Math.cos(delta) * c1.y);
    next.view.group.rotation.y = delta;
    next.view.group.position.set(tx, GARAGE.RAMP_RISE, -ty);
    next.view.group.visible = true;
    next.view.setPit(false);
    rampPrep = { host, idx, next, delta, tx, ty };
  };
  /**
   * Up a ramp into the next garage, with nothing changing on screen: the garage above (see prepRamp) becomes the world,
   * its frame turned back to its own axes and the player, their heading, their speed and the eye carried over with it.
   * The next garage has no booth, no key and no ramps; its way out is an open doorway onto a random strip.
   */
  const adoptRamp = () => {
    const p = rampPrep;
    if (!p) return;
    const c = Math.cos(-p.delta);
    const sn = Math.sin(-p.delta);
    const dx = player.x - p.tx;
    const dy = -player.z - p.ty;
    const nx = c * dx - sn * dy;
    const ny = sn * dx + c * dy;
    guardScene?.finish();
    opening = "skip";
    hiding.reset();
    shadow?.reset(60);
    p.host.view.group.visible = false;
    const previous = rampGarage; // the ramp garage before this one is hidden by now: gone
    if (previous !== p.next) previous?.view.dispose();
    rampGarage = p.next;
    rampPrep = null;
    p.next.view.group.position.set(0, 0, 0);
    p.next.view.group.rotation.y = 0;
    p.next.view.setPit(true);
    garage = p.next;
    elevators.dockCar = null; // (a ramp's garage has no elevator)
    stripEntry = pickStripTarget(); // the doorway leads out to this opening
    setGaps(() => false); // the maze is open
    garageReleased = true; // the doorway is open from the start
    showArea("garage");
    floor = 0;
    player.set(nx, rampHeight(garage.layout, nx, ny), -ny);
    yaw -= p.delta;
    const vx = velocity.x;
    const vy = -velocity.y;
    velocity.set(c * vx - sn * vy, -(sn * vx + c * vy));
    if (!Number.isNaN(eyeY)) eyeY -= GARAGE.RAMP_RISE; // the new floor is a ramp's rise lower than the old one's
    options.onNotice?.("rampArrive");
  };
  /** Debug (?area=ramp): starts in an arrival garage, on its ramp, as if the player had come up it. */
  const enterRampMap = () => {
    if (!garage) return;
    guardScene?.finish();
    opening = "skip";
    hiding.reset();
    shadow?.reset(60);
    dropPrep();
    garage.view.group.visible = false;
    const previous = rampGarage;
    rampGarage = buildGarage(generateGarage(rampSeed(), { arrival: true }));
    previous?.view.dispose();
    garage = rampGarage;
    elevators.dockCar = null;
    garage.view.setPit(true);
    stripEntry = pickStripTarget();
    setGaps(() => false);
    garageReleased = true;
    showArea("garage");
    const at = garage.layout.arrive;
    floor = 0;
    player.set(at.x, 0, -at.y);
    yaw = headingToYaw(at.heading);
    pitch = 0;
    velocity.set(0, 0);
    eyeY = NaN;
    options.onNotice?.("rampArrive");
  };
  const leaveGarage = () => {
    if (area !== "garage") return;
    showArea("mall");
    sanity.setDrain("garage", 0);
    elevators.dockCar = null;
  };
  /**
   * Into the office level, at its arrival (a wall behind, facing on), remembering where in the mall the player came from.
   * (By elevator, `elevatorSwap` then puts them in the car docked there instead.)
   */
  const enterOffices = (from: { floor: number; x: number; y: number; yaw: number; car?: number }) => {
    if (!offices) return;
    guardScene?.finish();
    opening = "skip";
    hiding.reset();
    shadow?.reset(60);
    officesFrom = { ...from, car: from.car ?? -1 };
    offices.view.stream(OFFICE_ARRIVAL.x, OFFICE_ARRIVAL.y); // (already built at load, unless the player wandered far last time)
    placeOfficeExit(); // a new place every visit
    placeCopyRoom(); // and the security office's copy too
    // the elevator in the wall near the arrival: always there, dead (the way a wrong ride comes in)
    const dock = elevators.dock("offices", ELEVATOR_DOCK, "");
    elevView.dockLook("office");
    if (elevOpen) holdOpen(dock);
    showArea("offices");
    floor = 0;
    player.set(OFFICE_ARRIVAL.x, 0, -OFFICE_ARRIVAL.y);
    yaw = headingToYaw(OFFICE_ARRIVAL.heading);
    pitch = 0;
    velocity.set(0, 0);
    walk.fallSpeed = 0;
    eyeY = NaN;
  };
  const leaveOffices = () => {
    if (area !== "offices") return;
    showArea("mall");
    elevators.dockCar = null;
  };
  /** Back to the mall from whatever level the player is in. */
  const leaveLevel = () => {
    leaveGarage();
    leaveOffices();
  };

  // ---- the elevators (see where `elevators` is made)
  const elevBody = (): ElevBody => ({ where: area, floor, x: player.x, y: -player.z });
  /** The height of a car's floor in the world. */
  const carBase = (c: ElevCar) => (c.where === "mall" ? c.floor * FLOOR_HEIGHT : 0);
  /** Where the player is, for a save: inside a car, the spot just outside its landing (a car is no place to come back to). */
  const elevOutside = () => {
    const c = area === "mall" ? elevators.carOf(elevBody()) : null;
    if (!c) return { x: player.x, y: -player.z, height: player.y };
    const [x, y] = toPlan(c.place, EL.hx + 0.8, 0);
    return { x, y, height: c.floor * FLOOR_HEIGHT };
  };
  /** Whether the mall may bring an empty car to this landing now: on the player's floor, 8 to 30 m away, out of their sight. */
  const elevRunOk = (c: ElevCar, f: number) => {
    if (area !== "mall" || f !== floor) return false;
    const [x, y] = toPlan(c.place, EL.hx + 0.6, 0);
    const d = Math.hypot(x - player.x, y + player.z);
    return d >= ELEVATOR.RUN_DIST[0] && d <= ELEVATOR.RUN_DIST[1] && unseen(x, y, f);
  };
  // The car's buttons are on a panel menu: E anywhere in a car opens it, and the player clicks or taps a button (aiming at
  // the small buttons in the car was hard). On desktop the cursor is freed for it while the game goes on (`panelFree`:
  // the pointer lock is let go without pausing), and taken back when it closes.
  let panel: ElevatorPanel | null = null;
  let panelFree = false;
  const panelView = (c: ElevCar): ElevatorPanel => ({ display: c.display, lit: c.lit });
  const openPanel = (c: ElevCar) => {
    panel = panelView(c);
    options.onElevatorPanel?.(panel);
    keys.clear();
    velocity.set(0, 0);
    if (!isTouch && document.pointerLockElement === renderer.domElement) {
      panelFree = true;
      document.exitPointerLock();
    }
  };
  /** Closes the panel; `relock` takes the pointer back (not when the game is pausing anyway). */
  const closePanel = (relock = true) => {
    if (!panel) return;
    panel = null;
    options.onElevatorPanel?.(null);
    if (!panelFree) return;
    panelFree = false;
    if (!relock || !locked || document.pointerLockElement === renderer.domElement) return;
    skipMouse = true;
    try {
      const p = renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => setLocked(false)); // refused (no user gesture): pause, a click resumes
    } catch {
      setLocked(false);
    }
  };
  /** Keeps the panel in step with its car (the indicator counting during a ride); closes it once the player is out of the car. */
  const panelTick = () => {
    if (!panel) return;
    const c = elevators.carOf(elevBody());
    if (!c || fail.locked || hiding.active) return closePanel();
    if (c.display !== panel.display || c.lit !== panel.lit) {
      panel = panelView(c);
      options.onElevatorPanel?.(panel);
    }
  };
  /** A button on the panel: floors (4 and S too), open and close shut the panel; the alarm, or any in a dead car, leaves it up. */
  const pressElevator = (id: CarButton) => {
    const c = elevators.carOf(elevBody());
    if (!c || !locked || fail.locked) return closePanel();
    for (const ev of elevators.press(elevBody(), id, sanity.level)) onElevator(ev);
    if (id === "alarm" || c.dead) panelTick();
    else closePanel();
  };
  /** What E would do at an elevator now, for the HUD. */
  const elevPrompt = (): ElevatorPrompt | null => {
    if (hiding.active) return null;
    if (elevators.carOf(elevBody())) return "panel";
    return elevators.callInReach(elevBody(), yawToHeading(yaw)) ? "call" : null;
  };
  /** E at an elevator: the panel of the car the player is in, or a landing's call panel. False if there was none. */
  const elevUse = (): boolean => {
    const car = elevators.carOf(elevBody());
    if (car) {
      openPanel(car);
      return true;
    }
    const c = elevators.callInReach(elevBody(), yawToHeading(yaw));
    if (!c) return false;
    for (const ev of elevators.call(c, area === "mall" ? floor : 0)) onElevator(ev);
    return true;
  };
  /** A sound, a notice or a move from the elevators. */
  const onElevator = (ev: ElevatorEvent) => {
    if (ev.kind === "swap") return elevatorSwap(ev.ride, ev.floors);
    const c = ev.car;
    if (c.where !== area) return; // (a car the player is not near: the mall's, heard from the office level)
    const [x, y] = toPlan(c.place, EL.hx, 0);
    const h = carBase(c);
    const ear: [number, number, number] = [player.x, player.y + 1.2, player.z];
    switch (ev.kind) {
      case "chime":
        audio.elevatorChime(x, h + 2.5, -y);
        break;
      case "doors":
        audio.elevatorDoors(x, h + 1.2, -y);
        break;
      case "start":
      case "stop":
        audio.elevatorClunk(x, h + 0.5, -y);
        break;
      case "click":
        audio.elevatorButton(...ear, false);
        break;
      case "dead":
        audio.elevatorButton(...ear, true);
        options.onNotice?.("elevatorDead");
        break;
      case "alarm":
        audio.elevatorAlarm(x, h + 2.4, -y);
        options.onNotice?.("elevatorAlarm");
        break;
    }
  };
  /**
   * Halfway through a ride, with the doors shut: to another mall floor (the player goes up or down with the car), or
   * into the car docked in the office level or a garage, at the same spot in it and facing the same way.
   */
  const elevatorSwap = (r: Ride, floors: number) => {
    if (r.fromDock) return elevatorFromGarage(r);
    const from = r.car;
    const oldY = player.y;
    if (r.dest.kind === "floor") {
      player.y += floors * FLOOR_HEIGHT;
      floor = r.dest.floor;
      walk.fallSpeed = 0;
      if (!Number.isNaN(eyeY)) eyeY += player.y - oldY;
      watchers.clear(); // another floor: whoever was creeping up is left behind
      atrium.reset(player.x, -player.z);
      shadow?.reset(40); // as after any floor change by the mall: nothing follows the player into the car
      return;
    }
    const [lx, lz] = toLocal(from.place, player.x, -player.z);
    const look = headingToLocal(from.place, yawToHeading(yaw));
    const keepPitch = pitch;
    let dock: LandingPlace | null = null;
    if (r.dest.kind === "offices" && offices) {
      const [ox, oy] = toPlan(from.place, EL.hx + 0.8, 0);
      enterOffices({ floor: r.from, x: ox, y: oy, yaw: headingToYaw(headingToPlan(from.place, 0)), car: elevators.cars.indexOf(from) });
      dock = ELEVATOR_DOCK;
    } else if (r.dest.kind === "garage") dock = enterGarageByElevator(from, r.pressed);
    if (!dock || !elevators.dockCar) return; // (no level to go to: the ride ends where it started)
    elevators.transferToDock(elevators.dockCar, r.dest.kind === "garage"); // a garage's car keeps working while they stay in it
    const [x, y] = toPlan(dock, lx, lz);
    player.set(x, 0, -y);
    yaw = headingToYaw(headingToPlan(dock, look));
    pitch = keepPitch; // (entering a level levels the view; that must not show)
    velocity.set(0, 0);
    walk.fallSpeed = 0;
    eyeY = NaN; // (the car's floor is at the same height in it: the eye lands where it was)
    floor = 0;
  };
  /**
   * Halfway through a ride from a garage's car (the player stayed in the car they arrived in and pressed a floor): back
   * into the mall car they first rode, at the floor the mall picked, or on to the office level or a deeper garage. The
   * same spot in the car, facing the same way, as on the way in.
   */
  const elevatorFromGarage = (r: Ride) => {
    const home = elevators.dockHome ?? elevators.cars[0];
    const from = r.car;
    const [lx, lz] = toLocal(from.place, player.x, -player.z);
    const look = headingToLocal(from.place, yawToHeading(yaw));
    const keepPitch = pitch;
    const put = (place: LandingPlace, f: number) => {
      const [x, y] = toPlan(place, lx, lz);
      floor = f;
      player.set(x, f * FLOOR_HEIGHT, -y);
      yaw = headingToYaw(headingToPlan(place, look));
      pitch = keepPitch;
      velocity.set(0, 0);
      walk.fallSpeed = 0;
      eyeY = NaN;
    };
    if (r.dest.kind === "floor") {
      leaveGarage();
      elevators.transferToCar(home, r.dest.floor);
      put(home.place, r.dest.floor);
      watchers.clear();
      atrium.reset(player.x, -player.z);
      shadow?.reset(40);
      return;
    }
    if (r.dest.kind === "offices" && offices) {
      leaveGarage();
      const [ox, oy] = toPlan(home.place, EL.hx + 0.8, 0);
      enterOffices({ floor: r.pressed, x: ox, y: oy, yaw: headingToYaw(headingToPlan(home.place, 0)), car: elevators.cars.indexOf(home) });
      if (!elevators.dockCar) return;
      elevators.transferToDock(elevators.dockCar);
      put(ELEVATOR_DOCK, 0);
      return;
    }
    const dock = r.dest.kind === "garage" ? enterGarageByElevator(home, r.pressed) : null;
    if (!dock || !elevators.dockCar) return; // (no level to go to: the ride ends where it started)
    elevators.transferToDock(elevators.dockCar, true);
    put(dock, 0);
  };
  /**
   * Into a garage by elevator: the one behind the strip opening on the boarding tower's side (tower A, south: the south
   * opening; tower B the north one) on the floor the player asked for, entered as if through that opening (its booth and key,
   * its way back), with the car docked in its wall. Null if that garage has no dock.
   */
  const enterGarageByElevator = (from: ElevCar, pressed: number): LandingPlace | null => {
    if (!garage) return null;
    const south = from.place.y < 105;
    let e = GARAGE_ENTRANCES.find((x) => x.id === (south ? "strip_south" : "strip_north")) ?? GARAGE_ENTRANCES[1];
    let next = garageFor(e, pressed);
    if (area === "garage" && next === garage) {
      // (riding on from a garage: always another one, the other side's)
      e = GARAGE_ENTRANCES.find((x) => x.id === (south ? "strip_north" : "strip_south")) ?? e;
      next = garageFor(e, pressed);
    }
    const dock = next.layout.elevatorDock;
    if (!dock) return null;
    guardScene?.finish();
    opening = "skip";
    hiding.reset();
    shadow?.reset(60);
    dropPrep();
    garage.view.group.visible = false;
    garage = next;
    setGaps(() => false); // (no strip to match: the maze is open)
    stripEntry = { e, floor: pressed };
    garageReleased = false;
    scouting.visitedGarage();
    showArea("garage");
    dockGarage(garage);
    return dock;
  };
  /** Back out of the office level by the elevator the player came in: inside its car, at the floor they rode from, doors opening. */
  const returnByElevator = (k: number, f: number) => {
    const c = elevators.cars[k];
    const [x, y] = toPlan(c.place, (CAR.x0 + CAR.x1) / 2, 0);
    placePlayer(f, x, y, headingToYaw(headingToPlan(c.place, 0)));
    for (const ev of elevators.returnTo(c, f)) onElevator(ev);
  };

  /**
   * On the way out the mall puts her on the walk ahead: 9 to 18 m along it, 1.8 to 3 m off to one side, where the player
   * cannot see her yet, so they have to pass her. Falls back to her usual places.
   */
  const summonGirlAhead = (): boolean => {
    if (!nav || apparition || area !== "mall" || !girlView.ready) return false;
    const route = rounds.routeAhead;
    let along = Math.hypot(route[0]?.[0] - player.x, route[0]?.[1] + player.z) || 0;
    for (let i = 1; i < route.length && along < GIRL_AHEAD[1]; i++) {
      const [ax, ay, az] = route[i - 1];
      const [bx, by] = route[i];
      const seg = Math.hypot(bx - ax, by - ay);
      along += seg;
      if (along < GIRL_AHEAD[0] || seg < 0.5 || Math.abs(az - floor * FLOOR_HEIGHT) > 0.1) continue;
      for (let k = 0; k < 6; k++) {
        const t = Math.random();
        const side = (Math.random() < 0.5 ? -1 : 1) * (1.8 + Math.random() * 1.2);
        const x = ax + (bx - ax) * t + (-(by - ay) / seg) * side;
        const y = ay + (by - ay) * t + ((bx - ax) / seg) * side;
        if (!nav.walkable(floor, x, y) || !unseen(x, y, floor)) continue;
        showGirl({ x, y, facing: Math.atan2(-player.z - y, player.x - x) });
        return true;
      }
    }
    return summonGirl();
  };
  /** Makes one of the escort's beats happen (escort.ts), and takes its bit of sanity. False if it could not, this time. */
  const escortBeat = (beat: EscortBeat): boolean => {
    const ok = makeEscortBeat(beat);
    if (ok) sanity.drain(ESCORT.JOLT[beat]);
    return ok;
  };
  const makeEscortBeat = (beat: EscortBeat): boolean => {
    if (!nav) return false;
    switch (beat) {
      case "noise":
        // a chair or a bin where there are some; otherwise something scraping, unseen
        if (fireNoise()) return true;
      // falls through
      case "fall": {
        const spot = nav.randomSpot(floor, player.x, -player.z, 7, 20, Math.random, (x, y) => unseen(x, y, floor));
        if (!spot) return false;
        if (beat === "fall") audio.clatter(spot[0], floor * FLOOR_HEIGHT + 0.4, -spot[1], 0.6 + Math.random() * 0.4);
        else audio.scrape(spot[0], floor * FLOOR_HEIGHT + 0.2, -spot[1], 0.8 + Math.random() * 0.8);
        return true;
      }
      case "flicker":
        escortFlicker = ESCORT_FLICKER;
        return true;
      case "warning":
        // his radio, which he does not seem to hear
        audio.radio(rounds.x, rounds.z + 1.1, -rounds.y, 1);
        say(es.radioBehind, 3200);
        return true;
      case "shadow":
        if (!shadow) return false;
        if (shadow.state !== "absent") return true; // already here
        return shadow.spawn(playerSense(), true);
      case "girl":
        return summonGirlAhead();
    }
  };

  /** She appears now, out of the player's view (behind or beside them, or ahead but hidden behind something). False if there is nowhere to put her. */
  const summonGirl = (): boolean => {
    if (!nav || apparition || area !== "mall") return false;
    const spot = chooseGirlSpot(nav, floor, player.x, -player.z, yawToHeading(yaw), Math.random);
    if (!spot) return false;
    showGirl(spot);
    return true;
  };

  /** A hint of her (legends.ts): far off, in sight but out of the view; gone once the player walks toward her or lights her. */
  const summonGirlOmen = (): boolean => {
    if (!nav || apparition || area !== "mall") return false;
    const spot = pickOmenSpot(nav, floor, player.x, -player.z, yawToHeading(yaw), Math.random);
    if (!spot) return false;
    showGirl(spot, true);
    return true;
  };

  /** Puts the player somewhere new (a fail's respawn): standing, still, nothing hunting. */
  const placePlayer = (toFloor: number, x: number, y: number, toYaw: number) => {
    hiding.reset();
    guardScene?.finish();
    dismissGirl(); // fainting at her feet: she does not wait there for the player to come back
    apparition = null;
    watchers.clear();
    closeNote();
    stopMonitoring();
    floor = toFloor;
    mainWatch.reset(); // moved by the mall: whatever was held is gone, with no slam
    player.set(x, toFloor * FLOOR_HEIGHT, -y);
    yaw = toYaw;
    pitch = 0;
    walk.fallSpeed = 0;
    velocity.set(0, 0);
    eyeY = NaN;
    atrium.reset(x, y); // no checkpoint from being put here
    shadow?.reset(40);
    elevators.reset(); // no ride goes on, every door shut where it is
  };
  /** Runs while the screen is black after a fail. */
  const relocate = () => {
    if (fail.reason === "to_garage") {
      scouting.visitedGarage();
      enterGarage();
      return;
    }
    if (fail.reason === "to_offices") {
      enterOffices({ floor, x: player.x, y: -player.z, yaw });
      return;
    }
    if (fail.reason === "from_offices") {
      // back where the player came in from
      leaveOffices();
      if (officesFrom.car >= 0) returnByElevator(officesFrom.car, officesFrom.floor); // out of the elevator they rode
      else placePlayer(officesFrom.floor, officesFrom.x, officesFrom.y, officesFrom.yaw);
      return;
    }
    // being caught or fainting loses him: the mall takes him, and he is back on his rounds later, elsewhere
    rounds.reset(rounds.phase === "absent" ? rounds.away : ROUNDS.TAKEN_DELAY[0]);
    escortFlicker = 0;
    leaveLevel(); // anything else brings the player back to the mall
    if (fail.reason === "to_mall") {
      // (debug key P) back through the opening the player came in by, just inside the mall, facing east
      placePlayer(stripEntry.floor, stripEntry.e.x + GARAGE_EXIT_INSIDE, stripEntry.e.y, headingToYaw(0));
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
        stamina.reset();
        charge = 1;
      }
    } else {
      // fainted: awake somewhere else in the mall, nothing is lost, a little shaken
      const spot = nav ? pickWakeSpot(nav, floor, player.x, -player.z, Math.random) : null;
      if (spot) placePlayer(spot.floor, spot.x, spot.y, Math.random() * Math.PI * 2);
      else placePlayer(floor, SPAWNS[floor].x, SPAWNS[floor].y, 0);
      stamina.reset();
      sanity.set(FAIL.FAINT_SANITY);
      sanity.snap();
      charge = 1;
    }
    flashOn = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    keys.add(e.code);
    if (e.code === "KeyN" && !e.repeat && locked) fireNoise(); // debug: a night noise now
    if (e.code === "KeyT" && !e.repeat && locked) fireScreen(); // debug: a screen comes on now, out of sight
    if (e.code === "KeyB" && !e.repeat && locked && nav && area === "mall") {
      // debug: the guard, near, on his rounds (10 to 16 m away, out of sight if possible)
      rounds.reset();
      const spot = nav.randomSpot(floor, player.x, -player.z, 10, 16, Math.random, (x, y) => unseen(x, y, floor)) ?? nav.randomSpot(floor, player.x, -player.z, 10, 16, Math.random);
      if (spot && rounds.start({ nav, px: player.x, py: -player.z, floor, seenBy: () => false })) {
        rounds.floor = floor;
        rounds.x = spot[0];
        rounds.y = spot[1];
        rounds.z = floor * FLOOR_HEIGHT;
        progress.guard = 2;
      }
    }
    if (e.code === "KeyU" && !e.repeat && locked) void (e.shiftKey ? summonGirlOmen() : summonGirl()); // debug: the girl in white now (Shift+U: only her hint, far off)
    if (e.code === "KeyY" && !e.repeat && locked && nav && area === "mall") {
      // debug: a watcher, 20 m away out of sight if there is such a place, now; Shift+Y: one sitting, on a free seat out of sight
      if (e.shiftKey) {
        const seat = watchers.freeSeat({ nav, px: player.x, py: -player.z, floor, sanity: sanity.level, observed: (x, y) => !unseen(x, y, floor) }, 6, 40);
        if (seat) watchers.sit(seat);
        else console.warn("No free seat out of sight within 40 m");
      } else {
        const spot = nav.randomSpot(floor, player.x, -player.z, 14, 26, Math.random, (x, y) => unseen(x, y, floor));
        if (spot) watchers.add(spot[0], spot[1], floor, "shopper", 0);
      }
    }
    if (e.code === "KeyG" && !e.repeat && locked) fail.trigger("faint"); // debug: faint now (the same thing running out of sanity does)
    if (e.code === "KeyP" && !e.repeat && locked && garage && area !== "offices") {
      // debug: to the garage and back, with a fade
      fail.trigger(area === "mall" ? "to_garage" : "to_mall");
    }
    if (e.code === "KeyL" && !e.repeat && locked && offices && area !== "garage") {
      // debug: to the office level and back, with a fade
      fail.trigger(area === "mall" ? "to_offices" : "from_offices");
    }
    if (fail.locked) return; // going down or black: nothing else works
    if (panel) {
      // the elevator panel is up: E or Esc closes it, nothing else works (its buttons are clicked)
      if ((e.code === "KeyE" || e.code === "Escape") && !e.repeat) closePanel();
      return;
    }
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
      else if (!hiding.active && elevUse()) {
        // (an elevator's button or call panel)
      } else if (!hiding.active && keyInReach(yawToHeading(yaw))) {
        takeKey();
      } else if (!hiding.active && area === "offices" && copyRoom && consoleInReach(player.x, -player.z, 0, yawToHeading(yaw), copyRoom.console)) {
        // the copy's console: the same feeds, but its CAM 8 is this room
        feedFrom = "copy";
        monitoring.enter();
        velocity.set(0, 0);
        flashOn = false;
      } else if (!hiding.active && area === "offices" && copyRoom && noteInReach([copyRoom.note], player.x, -player.z, 0, yawToHeading(yaw))) {
        // the guard's log, pinned on the copy's corkboard too
        openNote(copyRoom.note);
        velocity.set(0, 0);
      } else if (!hiding.active && area === "mall") {
        const atConsole = area === "mall" && consoleInReach(player.x, -player.z, floor, yawToHeading(yaw));
        const note = area === "mall" && !atConsole ? noteInReach(NOTES, player.x, -player.z, floor, yawToHeading(yaw)) : null;
        const spot = note || atConsole ? null : hiding.usable(player.x, -player.z, floor, yawToHeading(yaw));
        const door = note || spot || atConsole ? null : doors.usable(player.x, player.z, floor, yaw);
        if (atConsole) {
          feedFrom = "mall";
          monitoring.enter();
          velocity.set(0, 0);
          flashOn = false;
        } else if (note) {
          openNote(note);
          velocity.set(0, 0);
        } else if (spot) {
          hiding.enter(spot, player.x, -player.z, yaw);
          flashOn = false; // hiding is done in the dark
        } else if (door) {
          if (door.lock && progress.keys.includes(door.lock)) {
            // the player holds its key: unlocked for good (a plain player door from now on), and opened
            doors.unlock(door.id);
            say(es.keyTurn, 2200);
          }
          doors.use(door.id);
        }
      }
    }
    if (e.code === "KeyH" && !e.repeat && shadow) {
      // Debug: bring the shadow in now (out of sight, 12 to 18 m away; or 22 to 40 if there is no such spot)
      // (Shift+H: only its hint, far off, legends.ts)
      const sense = playerSense();
      if (shadow.state === "absent" && e.shiftKey) shadow.spawnOmen(sense);
      else if (shadow.state === "absent" && !shadow.spawn(sense, true)) shadow.spawn(sense);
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
    if (!locked || panel || monitoring.active || guardScene?.controlLocked) return; // the opening holds the camera on the guard; the elevator panel holds it too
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
    closePanel(false);
    skipMouse = true;
    closeNote();
    stopMonitoring();
    keys.clear();
    touchMove.forward = touchMove.strafe = 0;
    touchMove.run = false;
    velocity.set(0, 0); // resume from standing still, never mid-stride
    options.onLockChange?.(locked);
  };
  const onLockChange = () => {
    const has = document.pointerLockElement === renderer.domElement;
    if (!has && panelFree) return; // the elevator panel freed the cursor: still playing
    setLocked(has);
  };
  /** The pointer lock was refused (taking it back after the elevator panel too soon): pause; a click resumes. */
  const onLockError = () => {
    if (locked && !isTouch && document.pointerLockElement !== renderer.domElement) setLocked(false);
  };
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

  /** A JPEG of the view for a bug report, as a data URL no longer than `bytes`: drawn now and read back in the same task
   *  (the canvas keeps no copy of the last frame), shrunk and compressed until it fits. Null before the warm-up is done. */
  const screenshot = (bytes: number): string | null => {
    if (!warmDone) return null;
    post.render(performance.now() / 1000);
    const src = renderer.domElement;
    const shot = document.createElement("canvas");
    const ctx = shot.getContext("2d");
    if (!ctx || !src.width || !src.height) return null;
    for (const width of [800, 640, 480, 360]) {
      shot.width = Math.min(width, src.width);
      shot.height = Math.round((shot.width * src.height) / src.width);
      ctx.drawImage(src, 0, 0, shot.width, shot.height);
      for (const q of [0.75, 0.55, 0.4]) {
        const url = shot.toDataURL("image/jpeg", q);
        if (url.length <= bytes) return url;
      }
    }
    return null;
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("resize", resize);
  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("pointerlockchange", onLockChange);
  document.addEventListener("pointerlockerror", onLockError);
  applyQuality();

  const projView = new THREE.Matrix4();

  let last = performance.now();
  let frame = 0;
  const forceRun = params.get("forcerun") === "1";
  const autoWalk = params.get("autowalk") === "1"; // debug: walk straight ahead, as if W were held (with ?forcerun=1, for screenshots of a walk)
  let statusTimer = 0;
  const tick = () => {
    frame = requestAnimationFrame(tick);
    const now = performance.now();
    const dt = (locked || forceRun) && !ended ? Math.min((now - last) / 1000, MAX_DT) : 0; // paused while the pointer is free (?forcerun=1, debug: runs without it, for scripted walks) and once the game is won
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

    // The guard's opening scene: created at the top of the frame, so the player is frozen from the very first one.
    if (opening === "ready" && (locked || guardParam === "now") && nav && progress.guard === 0) {
      const spot = placeAhead(nav, floor, player.x, -player.z, yawToHeading(yaw));
      opening = "playing";
      if (spot) {
        guardAt.x = spot.x;
        guardAt.y = spot.y;
        guardScene = new GuardScene([...es.guardOpening]);
      }
    }
    // Hiding takes the player over: the pose of the crawl (or of the hidden player's turned head) replaces walking.
    const pose = hiding.update(dt, yaw);
    if (pose) {
      player.x = pose.x;
      player.z = -pose.y;
      yaw = pose.yaw;
      velocity.set(0, 0);
      const shape = hiding.current?.spot.shape;
      if (shape && hiding.state !== "leaving") pitch = Math.max(shape.pitchDown, Math.min(shape.pitchUp, pitch));
    }
    crouch = pose ? pose.crouch : 0;
    hideEye = pose ? pose.eye : EYE_HEIGHT;
    hideLift = pose ? pose.lift : 0;
    if (hiding.active) flashOn = false;
    // The first time in behind the cinema stand's counter, the memo taped there opens by itself (notes.ts, HIDE_NOTES).
    const hidden = hiding.state === "in";
    if (hidden && !wasHidden && !reading && hiding.current) {
      const id = hideNote(hiding.current.spot.id, progress.notesRead);
      if (id) openNote({ id, floor, x: player.x, y: -player.z, yaw: 0 });
    }
    wasHidden = hidden;
    // The velocity eases toward what the keys ask for, so starting, stopping and turning a corner never jolt.
    const frozen = fail.locked || (guardScene?.controlLocked ?? false);
    const stand = fail.locked || reading !== null || monitoring.active || panel !== null || meet !== null || ended; // reading a note, watching the monitors, meeting the guard, the ending, or going down: no walking
    const forward = stand || frozen ? 0 : Math.max(-1, Math.min(1, (keys.has("KeyW") || keys.has("ArrowUp") || autoWalk ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) + touchMove.forward));
    const strafe = stand || frozen ? 0 : Math.max(-1, Math.min(1, (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0) + touchMove.strafe));
    const moving = !pose && (forward !== 0 || strafe !== 0);
    const running = stamina.update(exploration ? 0 : dt, moving && (keys.has("ShiftLeft") || keys.has("ShiftRight") || touchMove.run));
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
        const [gx, gy] = resolveGarage(garage.solid, player.x, -player.z, PLAYER_RADIUS);
        player.x = gx;
        player.z = -gy;
      } else if (area === "offices" && offices) {
        const [cx, cy] = chunkAt(player.x, -player.z);
        if (officeBoxes.key !== `${cx},${cy}`) officeBoxes = { key: `${cx},${cy}`, boxes: offices.world.boxesNear(player.x, -player.z) };
        const [ox, oy] = resolveGarage(copyRoom ? [...officeBoxes.boxes, ...copyRoom.solids] : officeBoxes.boxes, player.x, -player.z, PLAYER_RADIUS);
        player.x = ox;
        player.z = -oy;
      } else {
        walk.collide();
        // inside the strip the dressing (walls, columns, cars) is solid too: the garage's own boxes, turned into the mall's frame
        const blk = strip && stripBlockAt(player.x, -player.z);
        const boxes = blk ? strip?.places.get(placeKey(blk, floor))?.boxes : undefined;
        if (boxes) {
          const [bx, by] = resolveGarage(boxes, player.x, -player.z, PLAYER_RADIUS);
          player.x = bx;
          player.z = -by;
        }
      }
    }
    const stepMoved = Math.hypot(player.x - startX, player.z - startZ);
    walked += stepMoved;
    // A footstep each time the head bob reaches its low point (the foot landing): one per 1.75 m, so a walk is
    // about 1.8 steps a second and a sprint 4. Not while hidden, falling, or moved by the game (a swap, a wake-up).
    const stepCycle = Math.floor((walked * BOB_FREQ - 1.5 * Math.PI) / (2 * Math.PI));
    if (stepCycle !== lastStepCycle) {
      if (moving && !pose && walk.fallSpeed === 0 && stepMoved < 1) {
        const speed = Math.hypot(velocity.x, velocity.y);
        audio.footstep((speed - 1) / (RUN_SPEED - 1));
      }
      lastStepCycle = stepCycle;
    }
    if (area === "mall") {
      // a running escalator carries whoever stands on its steps (not counted as walking: no footsteps)
      const carried = pose ? null : escalators.carry(player.x, -player.z, player.y, dt);
      if (carried) {
        player.x += carried[0];
        player.z -= carried[1];
        walk.collide();
      }
      if (!pose) walk.followGround(dt, floor);
      floor = Math.min(2, Math.max(0, Math.floor((player.y + 0.6) / FLOOR_HEIGHT)));
      doors.collide(player, PLAYER_RADIUS, floor); // also when a door closes on a player who is standing still
    } else {
      floor = 0;
      player.y = area === "garage" && garage ? rampHeight(garage.layout, player.x, -player.z) : 0; // up a garage ramp, the floor rises
    }
    // The elevators: shut doors and the cars' walls are solid in every area (on a player standing still too, like the
    // doors); then the doors, the rides, the mall's pick and its empty cars (elevators.ts).
    const elevBoxes = elevators.boxes(area, floor);
    if (elevBoxes.length && !pose) {
      const [ex, ey] = resolveGarage(elevBoxes, player.x, -player.z, PLAYER_RADIUS);
      player.x = ex;
      player.z = -ey;
    }
    elevators.tempo = sanity.shift;
    if (dt > 0 && !fail.locked) for (const ev of elevators.update(dt, elevBody(), sanity.level, elevRunOk)) onElevator(ev);
    const inCar = elevators.carOf(elevBody());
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
        rounds.z = rounds.floor * FLOOR_HEIGHT;
        rounds.facing = Math.atan2(-player.z - at[1], player.x - at[0]);
      }
    }
    if (exitDebug && warmDone && nav) {
      const which = exitDebug;
      exitDebug = "";
      if (which === "main") {
        if (!progress.notesRead.includes(MAIN_NOTE)) progress.notesRead.push(MAIN_NOTE);
        notesView.setRead(progress.notesRead);
        if (!params.has("x")) placePlayer(0, MAIN_WATCH_START.x, MAIN_WATCH_START.y, headingToYaw(-Math.PI / 2));
      }
    }
    if (monitorStart && warmDone && nav && !startInOffices) {
      monitorStart = false;
      feedFrom = area === "offices" && copyRoom ? "copy" : "mall"; // (?area=offices&atcopy=1: the copy's console)
      monitoring.enter();
      monitoring.index = Math.max(0, Math.min(CAMERAS.length - 1, Math.round(num("cam", 1)) - 1));
    }
    if (watchersAtPending && nav && warmDone && watchersView.ready) {
      watchersAtPending = false;
      const at = (params.get("watchersat") ?? "").split(",");
      const x = parseFloat(at[0]);
      const y = parseFloat(at[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        const look = (["shopper", "jacket", "hoodie", "guardlike"] as const).find((l) => l === at[2]) ?? "shopper";
        // ...,sit puts it on the seat nearest that point instead (screenshots of the sitting pose); ...,tilt tilts its head
        const seat = at[3] === "sit" ? watchers.seats.filter((st) => st.floor === floor).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] : undefined;
        const w = seat ? watchers.sit(seat, look) : watchers.add(x, y, floor, look, Math.atan2(-player.z - y, player.x - x));
        if (at.includes("tilt")) w.tilt = 1; // ...,tilt: its head already tilted over, as the beam leaves it (screenshots)
      }
    }
    if (girlAtPending && nav && warmDone && girlView.ready) {
      girlAtPending = false;
      const at = (params.get("girlat") ?? "").split(",").map(parseFloat);
      if (at.length === 2 && at.every(Number.isFinite)) {
        showGirl({ x: at[0], y: at[1], facing: Math.atan2(-player.z - at[1], player.x - at[0]) }).update(1, 0, false); // fully faded in (screenshots, where time stands still)
      }
    }
    if (startInGarage && garage && warmDone) {
      startInGarage = false;
      if (params.get("area") === "ramp") enterRampMap();
      else {
        enterGarage();
        garageReleased = params.get("released") === "1"; // debug: as if the key had been taken
      }
      if (params.has("x") && params.has("y")) {
        // debug (screenshots): ?x ?y ?yaw ?pitch place the player inside the garage, in garage plan coordinates
        player.set(num("x", 0), 0, -num("y", 0));
        yaw = THREE.MathUtils.degToRad(num("yaw", 0));
        pitch = THREE.MathUtils.degToRad(num("pitch", 0));
      }
    }
    // In the strip, deep enough and with nothing that differs from the garage on screen, the mall becomes the garage
    // (decided by Augusto: any opening, any floor, any time; the strip is closed, and the swap comes as the player turns
    // left or right from the entry cell's solid far wall). While a seam could be seen, the swap waits.
    if (area === "mall" && garage && strip) {
      const inBlock = stripBlockAt(player.x, -player.z);
      if (inBlock) garageFor(inBlock, floor); // built (hidden) while the player is still in the strip, so the swap itself costs nothing
    }
    if (area === "mall" && !fail.locked && garage && strip && dt > 0 && !pose && params.get("stripswap") !== "off") { // (?stripswap=off: debug, stay in the strip's dressing)
      if (stripHeld && !stripBlockAt(player.x, -player.z)) stripHeld = false;
      const blk = stripHeld ? null : stripBlockAt(player.x, -player.z, GARAGE_ENTRANCE_DEPTH);
      if (blk && !seamInView(blk, floor, false, (s) => s.opening)) swapToGarage(blk, floor);
    }
    // The false wall (false-wall.ts): walking into it, from either side, enters the office level at once, with no fade
    // (the wall filled the view; now the offices' own wall is right behind). The direction walked becomes the way on, and
    // the place across the hall carries over (it is 6 m wide, the arrival's corridor 8). The way out puts the player back
    // on the side they came from, stepping out of the wall.
    if (area === "mall" && offices && !fail.locked && !pose && dt > 0) {
      const side = crossedFalseWall(floor, startX, player.x, -player.z);
      if (side) {
        const out = falseWallExit(side > 0 ? -1 : 1, -player.z);
        const across = (-player.z - (FALSE_WALL.y0 + FALSE_WALL.y1) / 2) * side; // to the left of the way on is +
        const [vx, vz] = [velocity.x * side, velocity.y * side];
        const turned = yaw + (side > 0 ? 0 : Math.PI);
        enterOffices({ floor, x: out.x, y: out.y, yaw: headingToYaw(out.heading) });
        player.set(OFFICE_ARRIVAL.x, 0, -(OFFICE_ARRIVAL.y + across));
        yaw = turned;
        velocity.set(vx, vz);
      }
    }
    if (strip && area === "mall")
      for (const p of strip.places.values()) {
        // The strip is closed (walled blocks, a ceiling), so a copy on another floor can never be seen: only the ones
        // within a storey of the player are drawn (both, on the stairs between two floors).
        p.view.group.visible = Math.abs(player.y - p.floor * FLOOR_HEIGHT) < FLOOR_HEIGHT;
        if (p.view.group.visible) p.view.update(now / 1000);
      }
    if (startInOffices && offices && warmDone) {
      startInOffices = false;
      enterOffices({ floor, x: player.x, y: -player.z, yaw });
      if (params.has("x") && params.has("y")) {
        // debug (screenshots): ?x ?y ?yaw ?pitch place the player in the offices, in office plan coordinates
        player.set(num("x", 0), 0, -num("y", 0));
        yaw = THREE.MathUtils.degToRad(num("yaw", 0));
        pitch = THREE.MathUtils.degToRad(num("pitch", 0));
        offices.view.stream(player.x, -player.z);
      }
      if (params.has("atcopy") && copyRoom) {
        // debug (screenshots): ?atcopy=1 at the copy's console, facing the desk; ?atcopy=door just outside its doorway, looking in
        const r = copyRoom.room;
        const board = params.get("atcopy") === "board"; // (in front of its corkboard, at the pinned log)
        const door = params.get("atcopy") === "door" || params.get("atcopy") === "far";
        const out = params.get("atcopy") === "far" ? 6.8 : 1.6; // (far: across the room outside, at its far wall)
        const at = door ? roomPoint(r, (r.door[0] + r.door[1]) / 2 + 0.3, r.D + r.wall + out) : roomPoint(r, r.W / 2, 1.9);
        const desk = roomPoint(r, r.W / 2, 0.56);
        const log = copyRoom.note;
        if (board) {
          at.x = log.x + Math.cos(log.wall!.facing) * 0.9;
          at.y = log.y + Math.sin(log.wall!.facing) * 0.9;
        }
        const target = board ? log : desk;
        player.set(at.x, 0, -at.y);
        yaw = headingToYaw(Math.atan2(target.y - at.y, target.x - at.x));
        pitch = THREE.MathUtils.degToRad(num("pitch", door ? -8 : -18));
        offices.view.stream(player.x, -player.z);
        for (let k = 0; k < 30; k++) offices.view.stream(player.x, -player.z, 1);
      }
    }
    // The office level: the chunks around the player are built as they walk (one a frame), the far ones dropped.
    if (area === "offices" && offices) {
      offices.view.stream(player.x, -player.z, 1);
      offices.view.update(now / 1000);
      if (drawn === "offices") copyView.object.visible = !!copyRoom && offices.view.built(copyRoom.cx, copyRoom.cy);
      if (copyRoom) {
        const c = copyRoom.console;
        const t = now / 1000;
        if (t > copyRadioAt) {
          if (copyRadioAt > 0 && Math.hypot(player.x - c.x, -player.z - c.y) < COPY_SOUND.RADIO_REACH) audio.radio(c.x, 0.9, -c.y, COPY_SOUND.RADIO);
          copyRadioAt = t + COPY_SOUND.RADIO_EVERY[0] + Math.random() * (COPY_SOUND.RADIO_EVERY[1] - COPY_SOUND.RADIO_EVERY[0]);
        }
      }
      if (dt > 0 && !fail.locked && !pose) {
        const px = player.x;
        const py = -player.z;
        const [pcx, pcy] = chunkAt(px, py);
        if (officeExit && atExitDoor(officeExit, px, py, yawToHeading(yaw))) fail.trigger("from_offices"); // into the dark doorway: out
        else if (!officeExit || Math.max(Math.abs(officeExit.cx - pcx), Math.abs(officeExit.cy - pcy)) > EXIT_DOOR.STRAY) {
          // strayed too far: the mall moves the door to a wall 2 chunks from them that they cannot see (so it can always be found)
          const walls = offices.world.sightNear(px, py, EXIT_DOOR.MOVE + 1);
          frustum.setFromProjectionMatrix(projView);
          const unseen = (e: ExitSpot) =>
            !frustum.intersectsSphere(guardSphere.set(guardPoint.set(e.x, 1.2, -e.y), 1.6)) || !lineClear(walls, px, py, e.x + e.nx * 0.3, e.y + e.ny * 0.3);
          const moved = pickExit(offices.world, exitRand, pcx, pcy, EXIT_DOOR.MOVE, EXIT_DOOR.MOVE, unseen, 12);
          if (moved) {
            officeExit = moved;
            offices.view.setExit(moved);
          }
        }
        if (copyRoom && !monitoring.active && Math.max(Math.abs(copyRoom.cx - pcx), Math.abs(copyRoom.cy - pcy)) > SEC_ROOM.STRAY) {
          // strayed too far from the security office's copy: the mall moves it to a room 1 or 2 chunks from them that
          // they cannot see (its doorway and its middle both out of view or behind a wall)
          const walls = offices.world.sightNear(px, py, SEC_ROOM.MOVE_MAX + 1);
          frustum.setFromProjectionMatrix(projView);
          const hiddenAt = (x: number, y: number, r: number) => !frustum.intersectsSphere(guardSphere.set(guardPoint.set(x, 1.5, -y), r)) || !lineClear(walls, px, py, x, y);
          const unseen = (cell: SecRoomCell) => {
            const f = secRoomFrame(cell);
            const mid = roomPoint(f, f.W / 2, f.D / 2);
            const door = roomPoint(f, (f.door[0] + f.door[1]) / 2, f.D + 0.3);
            return hiddenAt(mid.x, mid.y, 5.6) && hiddenAt(door.x, door.y, 1.2);
          };
          const moved = pickSecRoom(offices.world, secRand, pcx, pcy, SEC_ROOM.MOVE_MIN, SEC_ROOM.MOVE_MAX, 24, unseen);
          if (moved) setCopyRoom(moved);
        }
      }
    }
    if (rampPrep && area !== "garage") dropPrep(); // left the garage some other way (the strip, a fail's respawn)
    if (area === "garage" && garage) {
      const lay = garage.layout;
      // near a ramp, the garage above it is built and lined up; away from it, it goes
      if (rampPrep && (garage !== rampPrep.host || pose)) dropPrep();
      else if (!lay.arrival && !pose && dt > 0) {
        const near = (b: Box, m: number) => player.x > b.x0 - m && player.x < b.x1 + m && -player.z > b.y0 - m && -player.z < b.y1 + m;
        const idx = lay.ramps.findIndex((r) => near(r.box, 9));
        if (idx >= 0) {
          if (!rampPrep || rampPrep.idx !== idx) prepRamp(garage, idx);
        } else if (rampPrep && !near(lay.ramps[rampPrep.idx].box, 16)) dropPrep();
      }
      // The garage drains sanity the whole time the player is in it, light or no light (decided by Augusto, 2026-12-27: the
      // light gives nothing back here, see `sanity.recovers` below), the booth's key included: it restores, it does not save.
      sanity.setDrain("garage", GARAGE_DRAIN);
      if (dt > 0 && !fail.locked) {
        if (!garageReleased && !lay.arrival && hasKey() && atGoal(lay, player.x, -player.z)) {
          // the key was already taken (from another garage's booth): the hook is empty, but reaching it still lets the player go
          releaseGarage();
          say(es.hookEmpty, 3200);
        }
        if (sanity.level <= 0.02 && fail.trigger("faint")) options.onNotice?.("caught");
        else if (!lay.arrival && !pose && player.y >= GARAGE.RAMP_SWAP && params.get("rampswap") !== "off") adoptRamp(); // up a ramp, above the ceiling: the garage that was above it
        else if (lay.arrival && !pose && player.x < -2 && !exitInView(lay)) swapToMall(); // out through the doorway, into the mall drawn beyond it: when the garage is behind the player, the world turns into the mall
        else if (strip && !pose && !lay.arrival) {
          const { e, floor: f } = stripEntry;
          const inStrip = player.x > 0.5 && player.x < lay.cell - 0.7 && strip.places.get(placeKey(e, f))?.rows.has(Math.floor(-player.z / lay.cell));
          // The mall shifts the doorways to the second column while nobody looks: before the key they open (the maze
          // unfolds around the strip the player came in by); after it (or the empty hook), with the player back in the strip's part of the
          // first column, they wall up again, and once all are walled and the opening is out of view, it is the mall again.
          const want = !(garageReleased && inStrip);
          let changed = false;
          const next = garage.gapClosed.map((c, k) => {
            if (c !== want || seamInView(e, f, true, (s) => s.gaps[k])) return c;
            changed = true;
            return !c;
          });
          if (changed) setGaps((k) => next[k]);
          if (garageReleased && inStrip && garage.gapClosed.every(Boolean) && !seamInView(e, f, true, (s) => s.opening)) swapToMall();
        }
      }
      if (lay.arrival && lay.landing && !garage.pitShut) {
        // once the player is out of the ramp's pit, it is closed behind them
        const b = lay.landing.box;
        const m = PLAYER_RADIUS + 0.1;
        if (player.x < b.x0 - m || player.x > b.x1 + m || -player.z < b.y0 - m || -player.z > b.y1 + m) {
          garage.pitShut = true;
          refreshSolid(garage);
        }
      }
      garage.view.update(now / 1000);
      if (rampPrep) rampPrep.next.view.update(now / 1000);
    }
    // The legends' cycles: wake the ones whose note was read or whose backup is reached, then tell each threat.
    if (dt > 0 && area === "mall" && !fail.locked) for (const l of legends.update(progress.notesRead, scouting.score)) progress.legends.push(l);
    watchers.awake = isAwake("watchers");
    if (shadow) shadow.awake = isAwake("shadow");
    if (shadow && dt > 0 && !fail.locked && area === "mall") {
      const sense = playerSense();
      if (shadow.omen) {
        // a hint goes when the player walks toward it or lights it
        sense.seesIt = !monitoring.active && shadow.visibleTo(sense, -Math.sin(yaw), Math.cos(yaw));
        sense.lightsIt = inTorchBeam(shadow.x, shadow.y, shadow.floor, 1.4);
      }
      for (const ev of shadow.update(dt, sense)) {
        if (ev === "noticed") {
          audio.sting();
          sanity.drain(0.05 * legendScale());
        }
        if (ev === "caught" && fail.trigger("caught")) options.onNotice?.("caught");
      }
      // Seeing it drains sanity, more while it hunts. The player's heading in plan coordinates is (-sin yaw, cos yaw).
      const seen = shadow.visibleTo(sense, -Math.sin(yaw), Math.cos(yaw));
      sanity.setDrain("shadow", seen ? (shadow.hunting ? 0.03 : 0.012) * legendScale() : 0);
      // Heard from far (it wanders 12 to 32 m off): the voice fades out only at 60 m, on top of the panner's own falloff.
      const level = shadow.state === "absent" ? 0 : Math.max(0, 1 - shadow.distanceTo(sense) / 60) * shadow.fade;
      shadowSound.update(shadow.x, floor * FLOOR_HEIGHT + 1.2, -shadow.y, level, moodOf(shadow.state));
    }
    if (shadow && area === "mall") shadowView.update(shadow, now / 1000, camera);
    // On the walk out with the guard nothing brings sanity back and a steady dread drains it (escort.ts).
    const escorting = rounds.phase === "escort";
    sanity.recovers = !escorting && area !== "garage"; // in a garage neither the light nor rest gives sanity back (Augusto, 2026-12-27)
    sanity.setDrain("escort", escorting ? ESCORT.DRAIN : 0);
    const levelLit = inCar ? true : area === "garage" && garage ? litByTube(garage.layout, player.x, -player.z) : area === "offices" && offices ? offices.world.litAt(player.x, -player.z) : false; // (a car's light is always on)
    sanity.update(dt, flashOn || levelLit ? 1 : 0);
    const shadowPresence = shadow && area === "mall" && shadow.state !== "absent" ? shadow.fade : 0;
    music?.update(sanity.level, shadowPresence, shadow?.hunting ?? false, dt);
    if (sanity.level <= 0 && dt > 0) fail.trigger("faint"); // out of sanity anywhere: faint (ignored while a fail is already under way)
    doors.tempo = sanity.shift;
    const glitch = monitoring.active ? Monitoring.glitch(sanity.level) : 0;
    post.setLook(
      monitoring.active
        ? { vignette: 0.3, drain: 0.9, grain: 0.1 + glitch * 0.15, pulse: 0, wobble: 0.6 + glitch, aberration: 0.8 + glitch, tunnel: 0, ghost: 0.5, shake: glitch * 0.5 }
        : view.motion
          ? sanity.look
          : stillLook(sanity.look),
    ); // the moving tiers respect the camera motion setting
    // the monitors' clock (and the offices' wall clocks): a little past nine at night when the game starts
    const clockTime = 21 * 3600 + 7 * 60 + now / 1000;
    securityView.update(now / 1000, glitch, clockTime, sanity.level);
    copyView.update(now / 1000, glitch, clockTime, sanity.level);
    if (monitoring.active) {
      const clockSeconds = Math.floor(clockTime);
      const clock = [Math.floor(clockSeconds / 3600) % 24, Math.floor(clockSeconds / 60) % 60, clockSeconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
      const key = `${monitoring.index}|${Math.round(glitch * 10)}|${clock}`;
      if (key !== monitorKey) {
        monitorKey = key;
        options.onMonitor?.({ label: feedCams()[monitoring.index].label, index: monitoring.index, total: CAMERAS.length, glitch, clock });
      }
      // The radio voice: the shadow is close to the one who is watching the screens.
      const near = shadow !== null && shadow.state !== "absent" && shadow.floor === floor && shadow.distanceTo(playerSense()) < SECURITY.WARN_DISTANCE;
      if (near !== radioWarned) {
        radioWarned = near;
        options.onSubtitle?.(near ? es.radioBehind : null);
      }
    }
    torch.intensity = flashOn && !monitoring.active ? FLASH_INTENSITY * Math.min(1, charge / FLASH_DIM_BELOW) : 0;
    // The mall's flicker on the way out (escort.ts): the player's light and the glow from outside stutter; his does not.
    let flicker = 1;
    if (escortFlicker > 0) {
      escortFlicker -= dt;
      flicker = Math.sin(now * 0.031) + Math.sin(now * 0.0117) > 0.3 ? 0.08 : 1;
      torch.intensity *= flicker;
    }

    eyeY = Number.isNaN(eyeY) ? player.y : eyeY + (player.y - eyeY) * (1 - Math.exp(-CAMERA_FOLLOW * dt));
    // Camera effects: a small head bob that fades with speed, and a slight widening while running.
    const bobTarget = view.motion && moving && walk.fallSpeed === 0 ? (running ? BOB_RUN : BOB_WALK) : 0;
    bob += (bobTarget - bob) * (1 - Math.exp(-BOB_EASE * dt));
    // The opening holds the camera on the guard: it turns to him smoothly and stays on his chest and face.
    if (guardScene?.controlLocked) {
      const toGuard = Math.atan2(guardAt.y - -player.z, guardAt.x - player.x); // plan heading to him
      const wantYaw = headingToYaw(toGuard);
      const wantPitch = Math.atan2(1.5 - EYE_HEIGHT, Math.max(0.5, Math.hypot(guardAt.x - player.x, guardAt.y + player.z))); // his face, a little below the eye
      const turn = 1 - Math.exp(-LOCK_TURN * dt);
      yaw += Math.atan2(Math.sin(wantYaw - yaw), Math.cos(wantYaw - yaw)) * turn;
      pitch += (wantPitch - pitch) * turn;
    }
    // a riding car shakes a little (more as it starts and stops), unless camera motion is off
    const sway = view.motion ? elevators.sway : 0;
    camera.position.set(player.x, eyeY + EYE_HEIGHT - crouch * (EYE_HEIGHT - hideEye) + hideLift + Math.sin(walked * BOB_FREQ) * bob + Math.sin(now * 0.031) * 0.004 * sway, player.z);
    camera.rotation.set(pitch, yaw, (Math.sin(now * 0.0173) + Math.sin(now * 0.0071)) * 0.0012 * sway);
    if (monitoring.active) {
      // looking through a CCTV camera: the camera moves to its mount, in night vision (more ambient, no flashlight)
      const cam = feedCams()[monitoring.shown(sanity.level, now / 1000)];
      camera.position.set(cam.x, cam.floor * FLOOR_HEIGHT + (cam.height ?? SECURITY.HEIGHT), -cam.y);
      camera.rotation.set(-(cam.tilt ?? SECURITY.TILT), headingToYaw((cam.heading * Math.PI) / 180), 0);
      // from the copy in the offices, a mall camera draws the mall, its CAM 8 the office level
      if (area === "offices") {
        const want = cam.offices ? "offices" : "mall";
        if (drawn !== want) drawArea(want);
        if (want === "offices") copyView.object.visible = !!copyRoom;
      }
      if (camera.fov !== SECURITY.FOV) {
        camera.fov = SECURITY.FOV;
        camera.updateProjectionMatrix();
      }
    }
    hemi.intensity = monitoring.active ? hemiBase * 3.5 : hemiBase * (flicker < 1 ? 0.4 : 1);
    const fovTarget = view.motion && running && velocity.lengthSq() > WALK_SPEED * WALK_SPEED ? baseFov + RUN_FOV - FOV : baseFov;
    if (!monitoring.active && Math.abs(camera.fov - fovTarget) > 0.01) {
      camera.fov += (fovTarget - camera.fov) * (1 - Math.exp(-FOV_EASE * dt));
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    sky.follow(camera.position);
    projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (area === "mall") doors.update(dt, player, floor, projView);
    elevView.update(area, inCar, camera.position);
    const elevRide = elevators.ride;
    const humAt = elevRide ? toPlan(elevRide.car.place, (CAR.x0 + CAR.x1) / 2, 0) : [player.x, -player.z];
    elevHum.update(humAt[0], (elevRide ? carBase(elevRide.car) : player.y) + 2.3, -humAt[1], elevators.hum);
    if (area === "mall") {
      escFrustum.setFromProjectionMatrix(projView);
      const flips = escalators.update(dt, {
        sanity: sanity.level,
        watched: (e) => escPoints(e).some((p) => Math.hypot(p[0] - player.x, p[1] - player.y, p[2] - player.z) < ESC_SEEN_DISTANCE && escFrustum.containsPoint(escPoint.set(...p))),
        near: (e) => nearEscalator(e, player.x, -player.z, floor),
      });
      for (const f of flips) escSounds.get(f.e)?.clunk();
      escView.update(escalators.states);
    }
    // away from the mall (the garage) the escalators fall silent; they pick up where they were on the way back
    for (const s of escalators.states) escSounds.get(s.e)?.update(area === "mall" ? s.speed / ESC.speed : 0, dt);
    // Night noises: the timer, and the motion of whatever has fallen.
    if (noiseWorld && area === "mall") {
      if (dt > 0 && !fail.locked && noiseDirector.update(dt, sanity.shift)) fireNoise();
      noiseWorld.update(dt, noiseHooks);
    }
    // Screens that come on by themselves: the timer, then the one that is on (seeing it costs a little sanity, once;
    // watched for a moment, it cuts off).
    if (area === "mall") {
      if (screenHold && props && nav && warmDone) {
        // screenshots: the nearest screen in front of the player, on and held
        screenHold = false;
        let best = -1;
        screens().forEach((s, i) => {
          if (s.floor === floor && inFront(s, player.x, -player.z) && (best < 0 || Math.hypot(s.x - player.x, s.y + player.z) < Math.hypot(screens()[best].x - player.x, screens()[best].y + player.z))) best = i;
        });
        if (best >= 0) startScreen(best, params.get("screenshow") === "frozen" ? "frozen" : "static", true);
      }
      if (dt > 0 && !fail.locked && !screenOn && screenDirector.update(dt, sanity.shift) && !fireScreen()) screenDirector.soon(10); // none out of sight: try again soon
      if (screenOn) {
        const on = screenOn;
        const spot = screens()[on.event.spot];
        const looking = !monitoring.active && !screenUnseen(spot) && inFront(spot, player.x, -player.z);
        if (dt > 0 && !on.hold && on.event.update(dt, looking)) sanity.drain(SCREENS.SIGHT * legendScale());
        if (on.hold && on.event.time < SCREENS.WARM + 0.1) on.event.update(dt, false);
        const level = on.event.level();
        screensView.update(level, now / 1000);
        on.sound.level(level);
        if (on.event.done) stopScreen(on.event.cut);
      }
    } else stopScreen(false);
    // The girl in white: out of view, crying; seeing her costs sanity, more the closer the player is.
    if (area === "mall") {
      if (dt > 0 && !fail.locked) {
        const busy = apparition !== null || (guardScene !== null && !guardScene.done) || (shadow?.hunting ?? false) || opening === "ready" || monitoring.active || !girlView.ready || rounds.phase === "escort"; // on the walk out she comes only as the escort's beat, ahead (escort.ts); not while the player watches the feeds; not ready: her model is still on its way
        if (girlDirector.update(dt, sanity.shift, busy) && !(isAwake("girl") ? summonGirl() : summonGirlOmen())) girlDirector.soon(8); // nowhere to put her: try again soon
      }
      if (apparition) {
        const a = apparition;
        const gy = girlFloor * FLOOR_HEIGHT;
        const distance = Math.hypot(a.spot.x - player.x, a.spot.y + player.z, gy - player.y); // counting height: from the stairs she is farther
        // the player's own eyes only: while they watch the feeds the camera is at a CCTV mount, and she is not on them
        const inView =
          !monitoring.active &&
          a.opacity > 0.5 &&
          girlFloor === floor && // sight lines are per floor

          !!nav?.sees(floor, player.x, -player.z, a.spot.x, a.spot.y) &&
          frustum.setFromProjectionMatrix(projView).intersectsSphere(guardSphere.set(guardPoint.set(a.spot.x, gy + 0.7, -a.spot.y), 0.6));
        const lit = a.omen !== null && inTorchBeam(a.spot.x, a.spot.y, girlFloor, 1.0); // a hint goes the moment the light finds her
        if (dt > 0 && a.update(dt, distance, inView, lit)) sanity.drain(GIRL.FIRST_SIGHT * legendScale());
        sanity.setDrain("girl", inView ? girlDrain(distance) * legendScale() : 0);
        if (dt > 0 && inView && distance < GIRL.TOUCH_DIST) sanity.set(0); // right next to her: everything goes at once (then the faint below)
        if (dt > 0 && a.takeCall()) {
          girlVoice.call();
          options.onSubtitle?.(es.girlCalls[Math.floor(Math.random() * es.girlCalls.length)]);
          girlSubtitleUntil = now + 3000;
        }
        girlVoice.update(a.spot.x, gy + 1.0, -a.spot.y, a.opacity);
        girlView.update(a.spot.x, a.spot.y, girlFloor, a.spot.facing, a.opacity, now / 1000);
        if (a.done) dismissGirl();
      } else girlVoice.update(0, 0, 0, 0);
      if (girlSubtitleUntil > 0 && now > girlSubtitleUntil) {
        girlSubtitleUntil = 0;
        if (!guardScene || guardScene.done) options.onSubtitle?.(null);
      }
    } else girlVoice.update(0, 0, 0, 0);
    // The watchers: they stand still while seen, creep closer when not, and drain sanity while in view. While the player
    // watches the security feeds the ones around them hold still (nobody is looking, but they must not pile up in the
    // office), and a couple stand on the feeds instead, staring into the lens (FeedWatchers).
    if (area === "mall" && nav) {
      if (dt > 0 && !fail.locked && monitoring.active) {
        sanity.setDrain("watchers", 0);
        if (watchers.enabled) feedWatchers.update(dt, { nav, cameras: CAMERAS, shown: monitoring.shown(sanity.level, now / 1000), sanity: sanity.level });
        sanity.setDrain("feed", feedWatchers.drain);
      } else if (dt > 0 && !fail.locked) {
        frustum.setFromProjectionMatrix(projView);
        watchers.update(dt, {
          nav,
          px: player.x,
          py: -player.z,
          floor,
          sanity: sanity.level,
          want: rounds.phase === "escort" ? escortWatchers(rounds.progress) : 0, // they gather on the way out
          observed: (x, y) => frustum.intersectsSphere(guardSphere.set(guardPoint.set(x, floor * FLOOR_HEIGHT + 0.9, -y), 0.9)) && nav!.sees(floor, player.x, -player.z, x, y),
          lit: (x, y, seated) => inTorchBeam(x, y, floor, seated ? 1.25 : 1.6), // the beam on its head: it tilts over
        });
        const sights = watchers.takeFirstSights();
        if (sights) sanity.drain(WATCH.FIRST_SIGHT * sights * legendScale()); // like the girl: a jolt the first time each one is seen
        sanity.setDrain("watchers", watchers.drain * legendScale()); // more the closer they are
      }
      watchersView.update(monitoring.active ? [...watchers.list, ...feedWatchers.list] : watchers.list, now / 1000);
    } else if (area === "offices" && nav && monitoring.active && feedFrom === "copy") {
      // the copy's monitors show the mall: the mall's couple stand on its feeds too (never on its CAM 8, the copy room)
      sanity.setDrain("watchers", 0);
      if (dt > 0 && !fail.locked && watchers.enabled) feedWatchers.update(dt, { nav, cameras: CAMERAS.slice(0, -1), shown: monitoring.shown(sanity.level, now / 1000), sanity: sanity.level });
      sanity.setDrain("feed", feedWatchers.drain);
      watchersView.update(drawn === "mall" ? feedWatchers.list : [], now / 1000);
    } else {
      sanity.setDrain("watchers", 0);
      watchersView.update([], now / 1000);
    }
    // The main doors: held open only while the player keeps them in sight, from far off (exits.ts, `MainDoorsWatch`).
    if (area === "mall") {
      const px = player.x;
      const py = -player.z;
      const dist = mainDoorsDist(px, py);
      if (dt > 0 && !fail.locked && !ended) {
        const vis = exitVisibility(sanity.level);
        frustum.setFromProjectionMatrix(projView);
        const seen =
          floor === 0 &&
          !!nav &&
          MAIN_DOORS.some((d, i) => frustum.intersectsSphere(guardSphere.set(guardPoint.set(d.x, 1.4, -d.y), 1)) && nav!.sees(0, px, py, MAIN_SIGHT[i].x, MAIN_SIGHT[i].y));
        // (not while the guard walks the player out, nor while at the security monitors)
        const live = floor === 0 && progress.notesRead.includes(MAIN_NOTE) && vis >= EXIT_MIN && rounds.phase !== "escort" && !monitoring.active;
        const event = mainWatch.update(dt, { live, seen, dist, atDoors: atMainDoors(px, py) });
        if (event === "held") {
          mark(EXIT_FLAGS.mainSeen);
          doorsSound((x, y, z) => audio.creak(x, y, z)); // they ease open
        } else if (event === "lost") doorsSound((x, y, z) => audio.slam(x, y, z)); // the mall shuts them the moment nobody looks
        else if (event === "reached") endGame("main", 1200);
      }
      const target = mainWatch.glow(dist);
      // dark at once when they slam, a slow swell when they open or come back
      mainGlow += (target - mainGlow) * Math.min(1, dt * (target < mainGlow ? 14 : 1.2));
      shuttersView.update(dt, now / 1000, shuttersOpen ? { held: true, level: 1, strength: 1, instant: true } : { held: mainWatch.state === "held", level: mainGlow, strength: exitVisibility(sanity.level) });
    } else shuttersView.update(dt, now / 1000, { held: false, level: 0, strength: 0 });
    // The guard's rounds: scouting, his return, cues, the meeting, the escort (with the mall fighting to keep the
    // player: escort.ts) and the ending.
    if (area === "mall" && nav && !ended) {
      if (dt > 0 && !fail.locked) {
        scouting.visit(floor, player.x, -player.z);
        frustum.setFromProjectionMatrix(projView);
        const seenBy = (x: number, y: number, f: number) => f === floor && frustum.intersectsSphere(guardSphere.set(guardPoint.set(x, f * FLOOR_HEIGHT + 0.9, -y), 1.2)) && nav!.sees(floor, player.x, -player.z, x, y);
        const ctx = { nav, px: player.x, py: -player.z, floor, pz: player.y, seenBy };
        const openingOver = opening !== "ready" && opening !== "playing" ? true : guardScene !== null && guardScene.done;
        if (rounds.phase === "absent" && progress.guard < 3 && (roundsForce || (progress.guard >= 1 && openingOver && scouting.ready) || progress.guard === 2) && rounds.start(ctx)) {
          progress.guard = 2;
        }
        for (const ev of rounds.update(dt, ctx)) {
          if (ev.type === "cue") {
            const lost = rounds.sinceReturn > ROUNDS.LOST_AFTER;
            const fx = cueEffect(sanity.level, lost, Math.random(), Math.random());
            if (fx.quiet || Math.abs(rounds.z - player.y) > FLOOR_HEIGHT - 1) continue;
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
            const wy = rounds.z + 1.1;
            if (ev.cue === "keys") audio.keys(cx, wy, -cy, fx.gain);
            else if (ev.cue === "radio") audio.radio(cx, wy, -cy, fx.gain);
            else audio.step(cx, rounds.z + 0.1, -cy, fx.gain);
          } else if (ev.type === "meet") {
            meet = { line: 0, t: 0 };
            velocity.set(0, 0);
            options.onSubtitle?.(es.guardMeet[0]);
          } else if (ev.type === "waiting") {
            // he sees none of what the mall shows the player: only someone dawdling
            say(es.guardWaiting[waitingLine++ % es.guardWaiting.length], 2800);
          } else if (ev.type === "taken") {
            // the mall has taken him: a last crackle of his radio, far off, and he is back on his rounds later, elsewhere
            audio.radio(rounds.x, rounds.z + 1.1, -rounds.y, 0.4);
            escortFlicker = 0;
          } else if (ev.type === "arrived") {
            say(es.guardArrived, 2800);
            progress.guard = 3;
            shadow?.vanish(9999);
            dismissGirl();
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
              // to the nearest exit, walked, up or down the stairs
              if (rounds.beginEscort(nav)) escortDirector.reset();
              else rounds.reset(); // nowhere to take them (should not happen): he goes back to his rounds
            } else options.onSubtitle?.(es.guardMeet[meet.line]);
          }
        }
        if (rounds.phase === "escort") escortDirector.update(dt, rounds.progress, escortBeat);
      }
      guardView.update(rounds.x, rounds.y, rounds.z / FLOOR_HEIGHT, rounds.facing, rounds.present && (rounds.phase === "escort" || rounds.floor === floor), rounds.walking ? "walk" : meet ? "talk" : "idle", now / 1000);
    }
    // The guard's opening scene (started at the top of the frame, so the player is frozen from the first one).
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
      const toPlayer = Math.atan2(py - guardAt.y, px - guardAt.x); // plan heading from the guard to the player
      const distance = Math.hypot(px - guardAt.x, py - guardAt.y);
      const visible = frustum.setFromProjectionMatrix(projView).intersectsSphere(guardSphere.set(guardPoint.set(guardAt.x, floor * FLOOR_HEIGHT + 0.95, -guardAt.y), 0.7)) && nav !== null && nav.sees(floor, px, py, guardAt.x, guardAt.y);
      if (guardScene.approaching && dt > 0) {
        const dir = toPlayer;
        const nx = guardAt.x + Math.cos(dir) * GUARD_SCENE.WALK_SPEED * dt;
        const ny = guardAt.y + Math.sin(dir) * GUARD_SCENE.WALK_SPEED * dt;
        if (nav?.walkable(floor, nx, ny)) {
          guardAt.x = nx;
          guardAt.y = ny;
        } else guardScene.stop(); // blocked on the way: he talks from where he is
      }
      if (dt > 0) guardScene.update(dt, distance, visible);
      if (guardScene.line !== guardLine) {
        guardLine = guardScene.line;
        options.onSubtitle?.(guardLine === null ? null : es.guardOpening[guardLine]);
      }
      // Once he has spoken and the player is free: how to move. Once he is gone: the flashlight.
      if (guardScene.phase === "lingering" && tip === null && progress.guard === 0) setTip("move", now);
      // He faces the player while he comes up, talks, and stays.
      guardView.update(guardAt.x, guardAt.y, floor, toPlayer, !guardScene.done, guardScene.approaching ? "walk" : guardScene.line !== null ? "talk" : "idle", now / 1000);
      if (guardScene.done) {
        guardView.update(0, 0, floor, 0, false, "idle", 0);
        options.onSubtitle?.(null);
        if (tip === "move") setTip("flashlight", now);
        if (progress.guard === 0) progress.guard = 1; // the opening has been seen
      }
    }
    if (tip === "flashlight" && (flashOn || now - tipAt > TIP_TIME)) setTip(null, now); // used, or shown long enough
    const preset = QUALITY_PRESETS[quality];
    if (drawn === "mall") {
      const lodDistance = Number.isFinite(lodOverride) ? lodOverride : preset.lodDistance;
      props?.update(camera, lodDistance, preset.fogFar);
      securityView.lod(camera, lodDistance, preset.fogFar, officeSeen(MALL_ROOM, doors.angleOf(SECURITY_DOOR) < 0.02));
    }
    if (drawn === "offices" && copyRoom) copyView.lod(camera, Number.isFinite(lodOverride) ? lodOverride : preset.lodDistance, preset.fogFar, officeSeen(copyRoom.room, false));
    // the garage's cars: near within the props' distance (a near car is 9k to 15k triangles, a far one 2k to 3.4k), none past the fog
    carLod.near = Number.isFinite(lodOverride) ? lodOverride : preset.lodDistance;
    carLod.draw = preset.fogFar;
    if (area === "mall" && strip) for (const p of strip.places.values()) p.view.lod(camera);
    if (area === "garage" && garage) {
      garage.view.lod(camera);
      if (rampPrep) rampPrep.next.view.lod(camera);
    }
    audio.setListener(player.x, player.y + EYE_HEIGHT, player.z, yaw);
    if (stats) renderer.info.reset();
    // what appears mid-game gets its flashlight-shadow flags before its first frame (torch-shadow.ts): the office level's
    // chunks as they stream in, the garages as they are built, a fallen chair or bin
    if (area === "offices" && offices) shadowFlags(offices.view.group);
    if (area === "garage" && garage) {
      shadowFlags(garage.view.group);
      if (rampPrep) shadowFlags(rampPrep.next.view.group);
    }
    if (noiseWorld) shadowFlags(noiseWorld.object);
    updateTorchShadow(renderer, torch);
    if (warmDone || syncCompile) post.render(now / 1000); // nothing is drawn while loading: see the warm-up
    if (stats && statusTimer === 1) stats.textContent = `${renderer.info.render.triangles.toLocaleString()} tris · ${renderer.info.render.calls} calls · zona ${area} (${player.x.toFixed(1)}, ${(-player.z).toFixed(1)}) · cordura ${sanity.level.toFixed(2)} · peor cuadro ${worstShown.toFixed(0)} ms · precarga ${warmMs < 0 ? "-" : warmMs.toFixed(0) + " ms"}${shadow ? ` · sombra ${shadow.state} ${shadow.awareness.toFixed(2)}` : ""}`;

    if (++statusTimer >= 10) {
      statusTimer = 1;
      const heading = yawToHeading(yaw);
      panelTick();
      const atElevator = monitoring.active || reading || panel ? null : elevPrompt();
      const prompt: PlayerStatus["prompt"] =
        monitoring.active || reading
          ? "close"
          : atElevator
            ? atElevator
            : keyInReach(heading)
              ? "take"
            : area === "offices" && copyRoom && consoleInReach(player.x, -player.z, 0, heading, copyRoom.console)
              ? "monitor"
            : area === "offices" && copyRoom && noteInReach([copyRoom.note], player.x, -player.z, 0, heading)
              ? "read"
            : area !== "mall"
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
      options.onStatus?.({ floor: floor + 1, x: player.x, y: -player.z, charge, flashlightOn: flashOn, stamina: stamina.level, exhausted: stamina.exhausted, sanity: sanity.level, prompt });
    }
  };
  tick();

  return {
    requestLock() {
      if (isTouch && performance.now() - touchPausedAt < 400) return; // the tap that paused must not also resume
      audio.resume();
      music?.start();
      if (isTouch) enterFullscreen();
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
      if (!locked || panel || monitoring.active) return;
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
    pressElevator,
    closeElevatorPanel: () => closePanel(),
    touchPause() {
      if (isTouch && locked) {
        touchPausedAt = performance.now();
        setLocked(false);
      }
    },
    getQuality: () => quality,
    setQuality(level) {
      autoQuality = false; // the player decided: the game stops adjusting it
      quality = level;
      saveQuality(level);
      applyQuality();
    },
    save() {
      if (hunted() || area !== "mall") return "blocked"; // a save in the garage or the offices would come back in the mall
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
    report(shotBytes) {
      const gl = renderer.getContext();
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
      return {
        screenshot: screenshot(shotBytes),
        state: {
          area,
          floor: floor + 1,
          x: round(player.x),
          y: round(-player.z),
          height: round(player.y),
          yawDeg: Math.round(THREE.MathUtils.radToDeg(yaw)),
          pitchDeg: Math.round(THREE.MathUtils.radToDeg(pitch)),
          sanity: round(sanity.level),
          charge: round(charge),
          flashlightOn: flashOn,
          hiding: hiding.state,
          monitoring: monitoring.active,
          elevatorPanel: panel !== null,
          shadow: shadow ? { state: shadow.state, awareness: round(shadow.awareness) } : null,
          guardRounds: rounds.phase,
          fail: fail.state,
          ended,
          garageSeed,
          progress: snapshot(),
          quality,
          autoQuality,
          worstFrameMs: Math.round(worstShown),
          triangles: renderer.info.render.triangles,
          drawCalls: renderer.info.render.calls,
          gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
          canvas: `${renderer.domElement.width}x${renderer.domElement.height}`,
          touch: isTouch,
        },
      };
    },
    dispose() {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", resize);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onLockChange);
      document.removeEventListener("pointerlockerror", onLockError);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      shadowSound.dispose();
      music?.dispose();
      shadowView.dispose();
      girlVoice.dispose();
      audio.dispose();
      sky.dispose();
      post.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      stats?.remove();
      blackout.remove();
      guardView.dispose();
      shuttersView.dispose();
      securityView.dispose();
      copyView.dispose();
      notesView.dispose();
      girlView.dispose();
      watchersView.dispose();
      noiseWorld?.dispose();
      stopScreen(false);
      screensView.dispose();
    },
  };
}
