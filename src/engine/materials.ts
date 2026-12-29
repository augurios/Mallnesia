import * as THREE from "three";
import { NIGHT_LIGHT, NIGHT_LIGHT_LOOK, LIGHT_TEX } from "./night-light";

// Surface detail for the blockout, added to the GLB's plain materials at run time. Everything is a function
// of world position (no UVs, no texture files; kit pieces add their baked wear, see WEAR), keyed by the material names set in
// scripts/blockout/palette.mts. The point is to break up flat color: tile grids and inserts on the floors,
// plaster grain, skirting and corner darkening on the walls, panel joints on the ceilings, stains on the
// concrete. Roughness varies with the pattern so the flashlight picks out grout, inserts and polish.

type Kind = "porcelain" | "porcelain45" | "porcelainDiag" | "tile" | "concrete" | "panels" | "panelsDiag" | "smoothceil" | "plaster" | "stair" | "gravel" | "planter" | "foliage" | "rock" | "vinyl" | "molded" | "painted" | "laminate" | "granite" | "brushed" | "darkplastic" | "glazed" | "steptile" | "risertile" | "walltile" | "escstep" | "escplate" | "escclad" | "bathtile" | "china" | "mirror" | "carpaint" | "carglass" | "turf" | "foam" | "plush";

const KINDS: Record<string, Kind> = {
  floors: "porcelain",
  floor_atrium: "porcelain45",
  // the south-west diagonal hall and floor 1's hall to the side exit (scripts/blockout/diag.mts): the halls' tiles,
  // stripes and ceiling grid turned square to the hall, as in every hall (photo hall_storefronts-and-led-screens)
  floor_diag: "porcelainDiag",
  ceiling_diag: "panelsDiag",
  floor_bath: "tile",
  floor_garage: "concrete",
  ceilings: "panels",
  // the cinema food stand's stage: granite platform, white porcelain steps, black anti-slip strips
  floor_granite: "granite",
  floor_step: "steptile",
  stage_riser: "risertile",
  fc_riser: "steptile", // the food court stairs' risers: the treads' tiles stood on edge, one per riser (no course joints)
  stair_band: "plaster", // their taupe curbs and landing edge
  pit_tile: "walltile", // the garden pit's walls and terraces: large stone tiles, streaked by the water
  trunk: "rock", // palm trunks
  stage_strip: "darkplastic",
  ceiling_smooth: "smoothceil", // the food courts: painted, no tile grid (food court photo)
  walls: "plaster",
  wall_orange: "plaster", // the cinema's walls, painted orange
  slab: "plaster",
  soffit: "plaster", // the sloped soffit under the atrium roofs (scripts/blockout/roof.mts)
  roof: "painted", // the roofs' painted steel
  falsewall: "plaster", // the false wall into the office level (false-wall.ts): it must read as any other wall
  doors: "plaster", // the same pattern as the walls: a closed secret door has to vanish into them
  stairs: "stair",
  column: "stair",
  gravel: "gravel",
  planter: "planter",
  garden: "foliage",
  garden_dark: "foliage",
  stone: "rock",
  // kit pieces (scripts/kit): padded vinyl, molded chair plastic, painted metal, table laminate
  vinyl: "vinyl",
  plastic: "molded",
  steel: "painted",
  chair_leg: "painted",
  laminate: "laminate",
  // shop fronts: painted cladding, aluminium frames, red kick plates, the acrylic of sign boxes and display forms
  shop_paint: "painted",
  alu: "painted",
  kick: "painted",
  sign: "molded",
  // elevator landings: polished dark granite cladding, brushed stainless doors and plates
  granite: "granite",
  brushed: "brushed",
  car_rubber: "darkplastic", // the elevator cars' rubber floor
  elev_block: "painted", // the garage's elevator lobby: painted block, grey painted doors, checkerboard tiles
  elev_grey: "painted",
  tile_white: "glazed",
  tile_grey: "glazed",
  office_white: "plaster", // the office tower's elevator surround
  tv_plastic: "darkplastic", // TV housings
  mount: "darkplastic", // the TV mounts' black powder coat
  cin_orange: "molded", // the cinema stand's orange laminate
  kiosk_blue: "molded", // the ticket kiosk
  kiosk_sky: "molded",
  cin_navy: "darkplastic",
  cin_paint: "painted",
  sticker_blue: "molded", // the stage's sticker: vinyl, scuffed by shoes
  sticker_sky: "molded", // the doors' numbers: chipped paint // painted fascia: the painted kind's chips would read as blotches on navy
  mos_orange: "glazed",
  mos_red: "glazed",
  mos_white: "glazed",
  mos_black: "glazed",
  // the food court ceiling discs: painted gypsum
  disc_white: "plaster",
  disc_red: "plaster",
  disc_dark: "plaster",
  disc_cove: "plaster",
  // the food court's restaurants: brand laminates, the kitchens' quarry tiles, the food in the cases
  rest_yellow: "molded",
  rest_green: "molded",
  rest_blue: "molded",
  rest_purple: "molded",
  rest_brown: "molded",
  rest_quarry: "glazed",
  food_bun: "molded",
  food_meat: "molded",
  food_green: "molded",
  food_red: "molded",
  food_cream: "molded",
  food_pink: "molded",
  // the escalators (scripts/blockout/escalators.mts, src/engine/escalators-view.ts)
  esc_step: "escstep", // cleated aluminium steps
  floor_escplate: "escplate", // ribbed aluminium floor plates
  esc_clad: "escclad", // the trusses' painted cladding panels
  esc_yellow: "painted", // combs and the steps' demarcation edges
  esc_rubber: "darkplastic", // handrail inlets
  // the garage's parked cars (scripts/kit/cars.mts); car_lamp stays plain, a lens has no wear worth drawing
  car_paint: "carpaint",
  car_glass: "carglass",
  car_trim: "darkplastic",
  car_metal: "brushed",
  car_interior: "darkplastic",
  esc_red: "molded", // stop buttons
  // the bathrooms (docs/floorplans/baths.json): tiled walls, vitreous china, powder-coated partitions, mirrors
  bath_tile: "bathtile",
  china: "china",
  partition: "painted",
  mirror: "mirror",
  caution: "molded",
  // the stores and the hall kiosks (scripts/kit/pieces.mts): tiled floors, painted drywall and ceilings, varnished
  // wood, painted fronts, brass, fabric
  store_floor: "glazed",
  store_wall: "plaster",
  store_ceil: "plaster",
  store_door: "painted",
  wood_dark: "molded",
  wood_light: "molded",
  frosted: "molded",
  red_paint: "painted",
  cream: "plaster",
  magenta: "painted",
  pink_paint: "painted",
  gold: "brushed",
  velvet: "darkplastic",
  neon_off: "molded",
  sheet_white: "molded",
  sheet_blue: "molded",
  leather_brown: "molded",
  leather_black: "darkplastic",
  cloth_blue: "molded",
  cloth_pink: "molded",
  cloth_white: "molded",
  cloth_black: "darkplastic",
  cloth_khaki: "molded",
  cloth_red: "molded",
  cloth_green: "molded",
  cloth_sky: "molded",
  cloth_yellow: "molded",
  // floor 3's coin machines: molded cabinets, the changer's paint, LED diffusers, glossy candy
  arcade_pink: "molded",
  arcade_white: "molded",
  arcade_purple: "molded",
  arcade_red: "painted",
  led_strip: "molded",
  candy_white: "molded",
  candy_red: "molded",
  candy_orange: "molded",
  candy_yellow: "molded",
  candy_green: "molded",
  // the guard's office (sec_* kit pieces): powder-coated lockers and key cabinet, the cork board
  locker_paint: "painted",
  cork: "molded",
  door_steel: "painted",
  key_tag: "molded",
  candy_blue: "molded",
  candy_purple: "molded",
  // Atrium A's play area and island kiosks: turf pile, EVA foam, vinyl over foam and inflatables, lacquer, lightbox
  turf: "turf",
  foam_yellow: "foam",
  foam_blue: "foam",
  foam_red: "foam",
  pvc_red: "vinyl",
  pvc_blue: "vinyl",
  pvc_yellow: "vinyl",
  pvc_green: "vinyl",
  pvc_purple: "vinyl",
  net_black: "darkplastic",
  jewel_green: "painted",
  tech_yellow: "molded",
  // Atrium B's showcase island bands and the donut kiosk's counters
  volt_indigo: "molded",
  wood_grey: "laminate",
  // the atriums' floor 1: the ride-ons' plush, the mascot's vinyl, the bench's upholstery, the planters' soil
  plush_white: "plush",
  plush_grey: "plush",
  plush_tan: "plush",
  plush_orange: "plush",
  plush_gold: "plush",
  plush_brown: "plush",
  pvc_orange: "vinyl",
  pvc_white: "vinyl",
  cloth_grey: "plush", // upholstery: a woven pile, not a molded skin
  soil: "gravel",
};

// Baked ambient occlusion (scripts/blockout/ao.mts): one pixel per 0.5 m plan cell, the floors stacked, 255 = open.
// Floors and ceilings sample it by world position and dim only the ambient light, never the flashlight. Until
// the map has loaded it is one white pixel, so nothing changes.
const AO_CELL = 0.5;
const AO_SIZE = { x: 300, y: 420, floors: 3 }; // keep in sync with scripts/blockout/config.mts
const AO_STRENGTH: Partial<Record<Kind, number>> = { porcelain: 1, porcelain45: 1, porcelainDiag: 1, tile: 1, concrete: 1, panels: 0.6, panelsDiag: 0.6, smoothceil: 0.6, steptile: 0.6, escplate: 0.6 };
// Stair treads sample the same map, by material name (the columns share their look but must not be darkened by the cell they stand in).
const AO_BY_MATERIAL: Record<string, number> = { stairs: 0.85 };
const white = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat);
white.needsUpdate = true;
const bakedAO = { value: white as THREE.Texture };

// The night's baked light (night-light.ts, scripts/build-light.mts): the sky's glow through the atrium pyramids and the
// street's through the shutters, with their shadows. Floors read the map with every shadow at their own spot; walls,
// ceilings, columns and the kit pieces the one with the blockout's shadows only, a little out from their face, upright
// faces at NIGHT_LIGHT_LOOK.upright of it and downward ones at .down. Added to the diffuse light (the bake already holds
// its own occlusion, so the AO map does not dim it). Until the map has loaded it is one black pixel: no light.
const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
black.needsUpdate = true;
const bakedLight = { value: black as THREE.Texture };
/** The baked light's strength (debug: ?nightlight=<factor>); 0 turns it off. */
const nightLightGain = { value: 1 };

/** Gives the mall's surfaces the night's baked light (or none, for null). */
export function setNightLight(texture: THREE.Texture | null) {
  if (texture) {
    texture.colorSpace = THREE.NoColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.flipY = false; // image row f * H * RES + plan row
    texture.needsUpdate = true;
  }
  bakedLight.value = texture ?? black;
}
export function setNightLightGain(gain: number) {
  nightLightGain.value = gain;
}

const v3 = (c: readonly number[]) => `vec3(${c.map((x) => x.toFixed(3)).join(", ")})`;
const LIGHT_FRAGMENT = /* glsl */ `
uniform sampler2D bakedLight;
uniform float nightLightGain;
uniform mat4 mallFrame;
// The baked light at world point p (the mall's frame): layer 0 every shadow, 1 the blockout's only. R sky, G street,
// stored as square roots.
vec3 nightLightAt(vec3 p, float layer) {
  float f = clamp(floor(p.y / ${NIGHT_LIGHT.FLOOR_H.toFixed(1)} + 0.001), 0.0, ${(NIGHT_LIGHT.FLOORS - 1).toFixed(1)});
  vec2 t = (vec2(p.x, -p.z) - vec2(${NIGHT_LIGHT.X0.toFixed(2)}, ${NIGHT_LIGHT.Y0.toFixed(2)})) * ${NIGHT_LIGHT.RES.toFixed(1)}; // texels in the tile
  if (t.x < 0.0 || t.y < 0.0 || t.x > ${(NIGHT_LIGHT.W * NIGHT_LIGHT.RES).toFixed(1)} || t.y > ${(NIGHT_LIGHT.H * NIGHT_LIGHT.RES).toFixed(1)}) return vec3(0.0);
  t = clamp(t, vec2(0.5), vec2(${(NIGHT_LIGHT.W * NIGHT_LIGHT.RES - 0.5).toFixed(1)}, ${(NIGHT_LIGHT.H * NIGHT_LIGHT.RES - 0.5).toFixed(1)})); // never into the next tile
  vec2 uv = vec2((layer * ${(NIGHT_LIGHT.W * NIGHT_LIGHT.RES).toFixed(1)} + t.x) / ${LIGHT_TEX.w.toFixed(1)}, (f * ${(NIGHT_LIGHT.H * NIGHT_LIGHT.RES).toFixed(1)} + t.y) / ${LIGHT_TEX.h.toFixed(1)});
  vec2 s = texture2D(bakedLight, uv).rg;
  s *= s;
  return (${v3(NIGHT_LIGHT_LOOK.sky)} * s.r + ${v3(NIGHT_LIGHT_LOOK.street)} * s.g) * nightLightGain;
}
`;
/** The light on this fragment. An upward face within 30 cm of its storey's floor is the floor: layer 0 at its own spot
 *  (every shadow; a kit piece's own top, `wear`, never is). Anything else: layer 1 (the blockout's shadows only) a
 *  little out from its face, less on upright and downward faces, and in a kit piece's crevices (its baked occlusion). */
const LIGHT_APPLY = (wear: boolean) => /* glsl */ `
{
  // the world normal (normal is in view space, already turned to the side seen)
  vec3 wn = normalize(mat3(mallFrame) * (vec4(normal, 0.0) * viewMatrix).xyz);
  vec3 nl;
  if (${wear ? "false" : "wn.y > 0.9 && mod(vWPos.y + 0.001, " + NIGHT_LIGHT.FLOOR_H.toFixed(1) + ") < 0.3"}) nl = nightLightAt(vWPos, 0.0);
  else {
    float k = wn.y >= 0.0 ? mix(${NIGHT_LIGHT_LOOK.upright.toFixed(2)}, 1.0, wn.y) : mix(${NIGHT_LIGHT_LOOK.upright.toFixed(2)}, ${NIGHT_LIGHT_LOOK.down.toFixed(2)}, -wn.y);
    // (a downward face reads the storey under it: a slab's underside is the ceiling of the floor below)
    nl = nightLightAt(vWPos + vec3(wn.x * 0.3, min(wn.y, 0.0) * 0.5, wn.z * 0.3), 1.0) * k${wear ? " * mix(0.3, 1.0, vWear.x)" : ""};
  }
  reflectedLight.directDiffuse += diffuseColor.rgb * nl;
}
`;

/**
 * Where the mall is drawn when it is seen from another frame (through a ramp garage's exit doorway: the mall turned and
 * moved). The surface shaders look their patterns and the baked occlusion up by the mall's own world position, so they
 * map back through this matrix (the identity while the mall is where it belongs).
 */
const mallFrame = { value: new THREE.Matrix4() };
export function setMallFrame(root: THREE.Object3D | null) {
  if (root) mallFrame.value.copy(root.matrixWorld).invert();
  else mallFrame.value.identity();
}

/** Gives the floors and ceilings their baked occlusion map (or back the white one for null). */
export function setBakedAO(texture: THREE.Texture | null) {
  if (texture) {
    texture.colorSpace = THREE.NoColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.flipY = false; // image row f * 420 + j is floor f, plan row j
    texture.needsUpdate = true;
  }
  bakedAO.value = texture ?? white;
}

const AO_FRAGMENT = (strength: number) => /* glsl */ `
uniform sampler2D bakedAO;
float aoAt() {
  float f = clamp(floor(vWPos.y / 5.0 + 0.001), 0.0, ${(AO_SIZE.floors - 1).toFixed(1)});
  vec2 c = vec2(vWPos.x, -vWPos.z) / ${AO_CELL.toFixed(2)};
  vec2 uv = vec2(c.x / ${AO_SIZE.x.toFixed(1)}, (f * ${AO_SIZE.y.toFixed(1)} + clamp(c.y, 0.5, ${(AO_SIZE.y - 0.5).toFixed(1)})) / ${(AO_SIZE.y * AO_SIZE.floors).toFixed(1)});
  return mix(1.0, texture2D(bakedAO, uv).r, ${strength.toFixed(2)});
}
`;

const HEADER = /* glsl */ `
varying vec3 vWPos;
float gGrout = 0.0;
float gBlack = 0.0;
float gEdge = 0.0;  // kit wear: worn-through edge (0..1)
float gGrime = 0.0; // kit wear: dirt in recesses (0..1)
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return 0.55 * vnoise(p) + 0.3 * vnoise(p * 2.1) + 0.15 * vnoise(p * 4.3); }
// Perturbs the surface normal by a height field h (meters), from its screen-space derivatives: the surface wear
// of the kit pieces (leather grain, orange peel, scratches) with no texture files.
vec3 bumpN(vec3 n, float h) {
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, n);
  vec3 r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  vec3 b = abs(det) * n - grad;
  // tiny or edge-on triangles (bolt heads far off) can give a zero vector: a NaN there spreads through the bloom
  return dot(b, b) > 1e-24 ? normalize(b) : n;
}
`;

/** Large-format tiles with grout lines, black granite stripes and the odd black tile. `shift` (m, in the turned frame)
 *  moves the grid: the diagonal hall's is set so its tiles sit centred between its walls and a stripe runs down the
 *  middle of the hall to the side exit (scripts/blockout/diag.mts). */
const tiles = (size: number, angle: number, stripe: boolean, shift: [number, number] = [0, 0]) => /* glsl */ `
  {
    float c = ${Math.cos(angle).toFixed(5)}; float s = ${Math.sin(angle).toFixed(5)};
    vec2 q = mat2(c, -s, s, c) * vWPos.xz + vec2(${shift[0].toFixed(3)}, ${shift[1].toFixed(3)});
    vec2 g = q / ${size.toFixed(3)}; vec2 id = floor(g); vec2 f = fract(g);
    float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * ${size.toFixed(3)};
    float grout = 1.0 - smoothstep(0.004, 0.011, edge);
    float black = max(${stripe ? "step(mod(id.x, 7.0), 0.5)" : "0.0"}, step(h12(id), 0.045));
    vec3 base = diffuseColor.rgb * (0.95 + 0.1 * h12(id + 7.3)) * (0.96 + 0.08 * vnoise(vWPos * 3.0));
    vec3 granite = vec3(0.03, 0.031, 0.034) * (0.85 + 0.3 * vnoise(vWPos * 45.0));
    diffuseColor.rgb = mix(base, granite, black) * (1.0 - 0.5 * grout);
    gGrout = grout; gBlack = black;
  }
`;

/** Ceiling tiles (0.6 m) in a T-bar grid, turned by `angle`. */
const panels = (angle: number) => /* glsl */ `
  {
    float c = ${Math.cos(angle).toFixed(5)}; float s = ${Math.sin(angle).toFixed(5)};
    vec2 g = (mat2(c, -s, s, c) * vWPos.xz) / 0.6; vec2 f = fract(g);
    float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 0.6;
    float joint = 1.0 - smoothstep(0.004, 0.012, edge);
    diffuseColor.rgb *= (0.92 + 0.12 * fbm(vWPos * 2.5)) * (1.0 - 0.5 * joint);
  }`;

const COLOR: Record<Kind, string> = {
  // artificial turf: blades in clumps, the darker thatch showing between them, paths matted flat and paler by feet
  turf: /* glsl */ `
  {
    float blades = vnoise(vec3(vWPos.x * 210.0, vWPos.y * 30.0, vWPos.z * 210.0));
    float clump = fbm(vWPos * 3.0);
    float matted = smoothstep(0.5, 0.85, fbm(vec3(vWPos.x * 0.9, 0.0, vWPos.z * 0.9) + 11.0));
    vec3 c = diffuseColor.rgb * (0.65 + 0.7 * blades) * (0.82 + 0.36 * clump);
    c = mix(c, diffuseColor.rgb * vec3(1.15, 1.1, 0.78), matted * 0.45);
    c = mix(c, vec3(0.07, 0.065, 0.03), smoothstep(0.72, 0.95, vnoise(vWPos * 95.0)) * 0.45 * (1.0 - matted));
    diffuseColor.rgb = c;
    gGrout = matted;
  }`,
  // EVA foam: a fine pebbled skin, scuffed grey where shoes and socks have been
  foam: /* glsl */ `
  {
    float peb = vnoise(vWPos * 260.0);
    float scuff = smoothstep(0.62, 0.9, fbm(vec3(vWPos.x * 3.5, vWPos.y * 2.0, vWPos.z * 3.5) + 3.0));
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.92 + 0.12 * peb), vec3(0.32, 0.3, 0.27), scuff * 0.35);
    gGrout = scuff;
  }`,
  // plush pile (the animal ride-ons): tufts in clumps, the nap brushed darker one way, matted and greyed where
  // hands and knees have rubbed it
  plush: /* glsl */ `
  {
    float tuft = vnoise(vWPos * 330.0);
    float clump = fbm(vWPos * 40.0);
    float matted = smoothstep(0.55, 0.85, fbm(vWPos * 6.0 + 4.0));
    vec3 c = diffuseColor.rgb * (0.78 + 0.3 * tuft) * (0.86 + 0.24 * clump);
    c = mix(c, c * 0.8 + vec3(0.03, 0.028, 0.025), matted * 0.6);
    diffuseColor.rgb = c;
    gGrout = matted;
  }`,
  porcelain: tiles(1.2, 0, true),
  porcelain45: tiles(1.2, Math.PI / 4, false),
  porcelainDiag: tiles(1.2, Math.PI / 4, true, [-1.436, 0.08]),
  tile: /* glsl */ `
  {
    vec2 g = vWPos.xz / 0.3; vec2 id = floor(g); vec2 f = fract(g);
    float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 0.3;
    gGrout = 1.0 - smoothstep(0.003, 0.008, edge);
    float check = mod(id.x + id.y, 2.0);
    diffuseColor.rgb *= (0.8 + 0.25 * check) * (0.95 + 0.1 * h12(id)) * (1.0 - 0.45 * gGrout);
  }`,
  concrete: /* glsl */ `
  {
    float n = fbm(vWPos * 1.6);
    float stain = smoothstep(0.58, 0.8, fbm(vWPos * 0.35 + 3.1));
    diffuseColor.rgb *= (0.72 + 0.5 * n) * (1.0 - 0.55 * stain);
    float seam = 1.0 - smoothstep(0.01, 0.03, min(abs(fract(vWPos.x / 4.0 - 0.5) - 0.5), abs(fract(vWPos.z / 4.0 - 0.5) - 0.5)) * 4.0);
    diffuseColor.rgb *= 1.0 - 0.4 * seam;
    gGrout = stain * 0.3;
  }`,
  smoothceil: /* glsl */ `
  {
    // smooth painted board: barely-there mottling, the odd faint joint between boards (1.2 x 2.4 m), a few old stains
    diffuseColor.rgb *= 0.94 + 0.08 * fbm(vWPos * 1.3);
    vec2 g = vec2(vWPos.x / 1.2, vWPos.z / 2.4); vec2 f = fract(g);
    float joint = 1.0 - smoothstep(0.0, 0.006, min(min(f.x, 1.0 - f.x) * 1.2, min(f.y, 1.0 - f.y) * 2.4));
    diffuseColor.rgb *= 1.0 - 0.08 * joint;
    float stain = smoothstep(0.66, 0.84, fbm(vWPos * 0.4 + 7.3));
    diffuseColor.rgb *= 1.0 - 0.25 * stain;
  }`,
  panels: panels(0),
  panelsDiag: panels(Math.PI / 4),
  plaster: /* glsl */ `
  {
    float h = mod(vWPos.y + 0.001, 5.0); // height within the storey
    float n = fbm(vWPos * 2.2);
    diffuseColor.rgb *= 0.9 + 0.2 * n;
    float skirt = 1.0 - smoothstep(0.1, 0.115, h);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.42, 0.45), skirt);
    // fake ambient occlusion: darker toward the floor and under the ceiling
    float ao = mix(0.55, 1.0, smoothstep(0.0, 1.5, h)) * mix(0.72, 1.0, smoothstep(3.5, 2.6, h));
    diffuseColor.rgb *= ao;
  }`,
  gravel: /* glsl */ `
  {
    // River-stone gravel: cells of rounded stones with their own brightness and tint, dark crevices between.
    // Two scales of stones (pebbles and a few larger ones), each with its own size, brightness and tint.
    float big = step(0.8, h12(floor(vWPos.xz * 3.0) + 5.1));
    vec2 p = vWPos.xz * mix(20.0, 9.0, big); vec2 i = floor(p); float md = 8.0; vec2 mid = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = i + vec2(float(x), float(y));
      vec2 d = g + vec2(h12(g), h12(g + 17.3)) * 0.9 - p;
      float dd = dot(d, d);
      if (dd < md) { md = dd; mid = g; }
    }
    float shade = 0.4 + 0.9 * h12(mid + 3.7);
    vec3 tint = mix(vec3(1.0, 0.93, 0.84), vec3(0.8, 0.88, 1.0), h12(mid + 9.1));
    float r0 = 0.3 + 0.25 * h12(mid + 21.7); // each stone has its own size
    float rim = smoothstep(r0, r0 + 0.14, sqrt(md));
    diffuseColor.rgb *= shade * tint * (1.0 - 0.7 * rim) * (0.85 + 0.3 * vnoise(vWPos * 5.0));
    gGrout = rim;
  }`,
  planter: /* glsl */ `
  {
    // Cast concrete: mottled, with formwork lines every 30 cm and darker toward the ground.
    float h = mod(vWPos.y + 0.001, 5.0);
    float form = 1.0 - smoothstep(0.004, 0.012, abs(fract(vWPos.y / 0.3) - 0.5) * 0.3 - 0.145 + 0.0);
    diffuseColor.rgb *= (0.8 + 0.4 * fbm(vWPos * 3.0)) * mix(0.62, 1.0, smoothstep(0.0, 0.35, h)) * (1.0 - 0.18 * form);
  }`,
  foliage: /* glsl */ `
  {
    diffuseColor.rgb *= 0.6 + 0.8 * vnoise(vWPos * 8.0);
  }`,
  rock: /* glsl */ `
  {
    diffuseColor.rgb *= (0.65 + 0.7 * fbm(vWPos * 7.0)) * mix(0.7, 1.0, vnoise(vWPos * 30.0));
  }`,
  // the stage's white porcelain treads: 60 cm tiles across the tread (one tile deep), a pale grey cloud, and the
  // greyed, scuffed middle that shoes have worn into them
  steptile: /* glsl */ `
  {
    float fx = fract(vWPos.x / 0.6);
    gGrout = 1.0 - smoothstep(0.002, 0.005, min(fx, 1.0 - fx) * 0.6);
    float worn = smoothstep(0.55, 0.85, fbm(vec3(vWPos.x * 1.5, 0.0, vWPos.z * 6.0)));
    diffuseColor.rgb *= (0.93 + 0.1 * h12(floor(vWPos.xz / vec2(0.6, 0.32)))) * (0.95 + 0.08 * fbm(vWPos * 3.0)) * (1.0 - 0.16 * worn) * (1.0 - 0.5 * gGrout);
  }`,
  // the garden pit's walls (photos AtriumGarden1/2): large beige stone tiles set upright (40 x 60 cm), each a shade
  // off its neighbours, with dark streaks where the cascades have run down them for years
  walltile: /* glsl */ `
  {
    float u = vWPos.x + vWPos.z; // along the face, whichever way it runs (on the curve it only has to vary)
    float h = vWPos.y + 10.0;
    float fu = fract(u / 0.4);
    float fh = fract(h / 0.6);
    gGrout = 1.0 - smoothstep(0.002, 0.006, min(min(fu, 1.0 - fu) * 0.4, min(fh, 1.0 - fh) * 0.6));
    float stain = smoothstep(0.45, 0.85, fbm(vec3(u * 2.5, h * 0.35, 0.0)));
    diffuseColor.rgb *= (0.9 + 0.14 * h12(vec2(floor(u / 0.4), floor(h / 0.6)))) * (1.0 - 0.3 * stain) * (1.0 - 0.45 * gGrout);
  }`,
  // the risers and the stage's sides: the same tiles stood on edge, 15 cm courses, dirtier low down (kicked)
  risertile: /* glsl */ `
  {
    float u = vWPos.x + vWPos.z; // along the face, whichever way an axis-aligned face runs
    float h = mod(vWPos.y + 0.001, 5.0);
    float fu = fract(u / 0.6);
    float fh = fract(h / 0.15);
    gGrout = 1.0 - smoothstep(0.002, 0.005, min(min(fu, 1.0 - fu) * 0.6, min(fh, 1.0 - fh) * 0.15));
    float kick = smoothstep(0.6, 0.9, fbm(vec3(u * 4.0, h * 9.0, 0.0))) * (1.0 - smoothstep(0.0, 0.12, fract(h / 0.15) * 0.15));
    diffuseColor.rgb *= (0.93 + 0.1 * h12(vec2(floor(u / 0.6), floor(h / 0.15)))) * (1.0 - 0.3 * kick) * (1.0 - 0.5 * gGrout);
  }`,
  stair: /* glsl */ `
  {
    diffuseColor.rgb *= (0.86 + 0.28 * fbm(vWPos * 3.5)) * (0.9 + 0.1 * h13(floor(vWPos * 8.0)));
  }`,
  vinyl: /* glsl */ `
  {
    float wear = smoothstep(0.58, 0.9, fbm(vWPos * 9.0 + 3.0));
    diffuseColor.rgb *= (0.84 + 0.28 * vnoise(vWPos * 45.0)) * (1.0 - 0.3 * wear);
    gGrout = wear;
  }`,
  molded: /* glsl */ `
  {
    float scuff = smoothstep(0.7, 0.9, vnoise(vec3(vWPos.x * 34.0, vWPos.y * 4.0, vWPos.z * 34.0)) * 0.6 + vnoise(vWPos * 55.0) * 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.9 + 0.2 * vnoise(vWPos * 22.0)), diffuseColor.rgb * 1.4 + 0.06, scuff * 0.7);
    gGrout = scuff;
  }`,
  painted: /* glsl */ `
  {
    float scratch = smoothstep(0.84, 0.96, vnoise(vec3(vWPos.x * 90.0, vWPos.y * 9.0, vWPos.z * 90.0)) * 0.7 + vnoise(vWPos * 60.0) * 0.3);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.85 + 0.3 * vnoise(vWPos * 28.0)), vec3(0.42, 0.43, 0.45), scratch * 0.3);
    gGrout = scratch;
  }`,
  laminate: /* glsl */ `
  {
    diffuseColor.rgb *= 0.93 + 0.12 * h13(floor(vWPos * 260.0)) + 0.04 * vnoise(vWPos * 12.0);
    gGrout = smoothstep(0.7, 0.95, vnoise(vWPos * 40.0)) * 0.5;
  }`,
  // polished black granite (the elevator walls in the photos): a fine grain of dark and grey crystals with the odd
  // pale fleck, slow cloudy variation, and dull patches where the polish has worn (gGrout)
  granite: /* glsl */ `
  {
    float grain = h13(floor(vWPos * 600.0));
    vec3 c = diffuseColor.rgb * (0.75 + 0.5 * grain) * (0.85 + 0.3 * fbm(vWPos * 3.0));
    c = mix(c, vec3(0.13, 0.13, 0.14), step(0.975, grain) * 0.6);
    diffuseColor.rgb = c;
    gGrout = smoothstep(0.6, 0.85, fbm(vWPos * 2.5 + 7.0));
  }`,
  // black housing plastic (TVs): a faint mottle and a film of dust (gGrout); the chair plastic's chalky scuffs would
  // read as blotches on black
  darkplastic: /* glsl */ `
  {
    diffuseColor.rgb *= 0.85 + 0.3 * vnoise(vWPos * 40.0);
    gGrout = smoothstep(0.6, 0.9, fbm(vWPos * 6.0));
    diffuseColor.rgb += vec3(0.018, 0.017, 0.016) * gGrout;
  }`,
  // glazed ceramic (the cinema stand's mosaic): each tile a shade off its neighbours, a faint glaze ripple; its only
  // wear is the common grime in the joints and low down (no chips: every small tile would be all edge)
  glazed: /* glsl */ `
  {
    diffuseColor.rgb *= (0.9 + 0.2 * h13(floor(vWPos * 5.0 + 0.5))) * (0.96 + 0.08 * vnoise(vWPos * 30.0));
  }`,
  // the bathrooms' walls: cream 20 cm glazed tiles to the ceiling, each a shade off its neighbours, a course of dark
  // accent tiles at 1.2 m, grout gone grey and darker low down where the mop reaches, yellowed patches and drips
  bathtile: /* glsl */ `
  {
    float u = vWPos.x + vWPos.z; // along the face, whichever way an axis-aligned wall runs
    float h = mod(vWPos.y + 0.001, 5.0);
    float fu = fract(u / 0.2);
    float fh = fract(h / 0.2);
    gGrout = 1.0 - smoothstep(0.0015, 0.004, min(min(fu, 1.0 - fu), min(fh, 1.0 - fh)) * 0.2);
    float accent = step(1.2, h) * step(h, 1.4);
    float stain = smoothstep(0.55, 0.85, fbm(vec3(u * 1.5, h * 0.6, 0.0)));
    float drip = smoothstep(0.75, 0.95, vnoise(vec3(u * 40.0, h * 1.2, 0.0))) * (1.0 - smoothstep(0.6, 1.6, h));
    vec3 c = diffuseColor.rgb * (0.93 + 0.09 * h12(vec2(floor(u / 0.2), floor(h / 0.2)))) * (0.97 + 0.05 * vnoise(vWPos * 25.0));
    c = mix(c, vec3(0.05, 0.075, 0.08) * (0.9 + 0.2 * h12(vec2(floor(u / 0.2), 3.0))), accent);
    c *= (1.0 - 0.14 * stain) * (1.0 - 0.18 * drip);
    c = mix(c, c * vec3(0.5, 0.46, 0.4), gGrout * (0.55 + 0.4 * (1.0 - smoothstep(0.0, 0.6, h))));
    c *= mix(0.62, 1.0, smoothstep(0.0, 0.45, h)) * mix(0.75, 1.0, smoothstep(3.5, 2.7, h));
    diffuseColor.rgb = c;
  }`,
  // vitreous china (toilets, urinals, basins): an even glaze with the faintest mottle; its age is in the wear below
  china: /* glsl */ `
  {
    diffuseColor.rgb *= 0.96 + 0.06 * vnoise(vWPos * 18.0);
  }`,
  // a mirror at night: dark glass that only shows the flashlight's glint; smudged and spotted (gGrout), desilvering in blotches
  mirror: /* glsl */ `
  {
    gGrout = smoothstep(0.55, 0.85, fbm(vWPos * 3.0 + 2.0)) * 0.7 + smoothstep(0.8, 0.95, vnoise(vWPos * 70.0)) * 0.3;
    float silver = smoothstep(0.7, 0.9, fbm(vWPos * 6.0 + 9.0));
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.85 + 0.3 * vnoise(vWPos * 4.0)), vec3(0.09, 0.085, 0.07), silver * 0.7);
  }`,
  // escalator steps: cleats (ribs along the travel, which is world x, 8.5 mm apart) on the treads and risers, grime
  // packed in the grooves; the ribs fade out with distance, where they would only shimmer
  escstep: /* glsl */ `
  {
    float q = vWPos.z / 0.011; // a little coarser than real (8.5 mm), so the ribs still read at a few meters
    float w = fwidth(q);
    float groove = (1.0 - smoothstep(0.22, 0.22 + max(w, 0.03), abs(fract(q) - 0.5))) * (1.0 - smoothstep(0.6, 1.3, w));
    // grime packed into the grooves in patches, and a dull worn path down the middle where feet stand
    float grime = smoothstep(0.5, 0.85, fbm(vWPos * 14.0));
    diffuseColor.rgb *= (0.92 + 0.12 * vnoise(vWPos * 40.0)) * (1.0 - 0.7 * groove * (0.6 + 0.4 * grime)) * (1.0 - 0.18 * grime);
    gGrout = groove;
  }`,
  // escalator floor plates: ribbed aluminium, access-cover seams every 0.8 m along the travel, dulled where shoes cross
  escplate: /* glsl */ `
  {
    float q = vWPos.z / 0.02;
    float w = fwidth(q);
    float rib = (1.0 - smoothstep(0.15, 0.15 + max(w, 0.03), abs(fract(q) - 0.5))) * (1.0 - smoothstep(0.3, 0.8, w));
    float fx = fract(vWPos.x / 0.8);
    float seam = 1.0 - smoothstep(0.003, 0.008, min(fx, 1.0 - fx) * 0.8);
    float worn = smoothstep(0.5, 0.85, fbm(vec3(vWPos.x * 3.0, 0.0, vWPos.z * 1.5)));
    gGrout = max(seam, worn * 0.6);
    diffuseColor.rgb *= (0.88 + 0.2 * vnoise(vWPos * 15.0)) * (1.0 - 0.25 * rib) * (1.0 - 0.6 * seam) * (1.0 - 0.2 * worn);
  }`,
  // the escalator trusses' cladding: painted metal panels (1.2 m along, 0.9 m high) with dark joints, faint drip
  // streaks, and dirtier toward the floor
  escclad: /* glsl */ `
  {
    float fx = fract(vWPos.x / 1.2);
    float fy = fract((vWPos.y + 0.3) / 0.9);
    gGrout = 1.0 - smoothstep(0.004, 0.012, min(min(fx, 1.0 - fx) * 1.2, min(fy, 1.0 - fy) * 0.9));
    float streak = smoothstep(0.6, 0.9, vnoise(vec3(vWPos.x * 30.0, vWPos.y * 1.5, vWPos.z * 30.0)));
    float h = mod(vWPos.y + 0.001, 5.0);
    diffuseColor.rgb *= (0.9 + 0.15 * fbm(vWPos * 2.0)) * (1.0 - 0.5 * gGrout) * (1.0 - 0.15 * streak) * mix(0.75, 1.0, smoothstep(0.0, 0.6, h));
  }`,
  // brushed stainless: fine vertical grain, and smudges where hands push and pry at hand height (gGrout)
  brushed: /* glsl */ `
  {
    float grain = vnoise(vec3(vWPos.x * 900.0, vWPos.y * 6.0, vWPos.z * 900.0));
    diffuseColor.rgb *= 0.9 + 0.2 * grain;
    float hgt = mod(vWPos.y + 0.001, 5.0);
    gGrout = smoothstep(0.55, 0.8, fbm(vWPos * 9.0)) * smoothstep(0.7, 1.0, hgt) * (1.0 - smoothstep(1.5, 1.9, hgt));
    diffuseColor.rgb *= 1.0 - 0.18 * gGrout;
  }`,
  // car paint (tinted per car by the instance colour): a film of garage dust in blotches (gGrout), thicker low down
  carpaint: /* glsl */ `
  {
    float hgt = mod(vWPos.y + 0.001, 5.0);
    gGrout = clamp(smoothstep(0.5, 0.85, fbm(vWPos * 6.0)) + (1.0 - smoothstep(0.1, 0.5, hgt)) * 0.35, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.28, 0.25), gGrout * 0.12);
  }`,
  // car glass: dust and dried water spots that catch the light
  carglass: /* glsl */ `
  {
    float spot = step(0.93, h13(floor(vWPos * 70.0))) * 0.6;
    gGrout = clamp(smoothstep(0.5, 0.9, fbm(vWPos * 5.0)) + spot, 0.0, 1.0);
    diffuseColor.rgb += vec3(0.035, 0.034, 0.032) * gGrout;
  }`,
};

// Wear on kit pieces, from the per-vertex bake in scripts/kit/wear.mts (vWear: occlusion, convex edge, concave
// crease). This is our version of the reference props' texture sets: their base color has paint rubbed through
// on every edge and grime in every recess, their normal map has dents and chips. Runs after the kind's own color.
const WEAR_COMMON = /* glsl */ `
  {
    float hgt = mod(vWPos.y + 0.001, 5.0); // height above the floor
    float breakup = fbm(vWPos * 31.0) + 0.15 * vnoise(vWPos * 150.0);
    // chips and rubbed patches only on tight edges, and even there only in scattered islands (thin tubes are
    // "edge" all round, so the noise has to carry most of the decision)
    gEdge = smoothstep(0.9, 0.97, vWear.y * 0.5 + breakup * 0.7);
    // grime: hidden places, inside corners, and a band of floor dirt kicked up by shoes and mops
    float floorBand = (1.0 - smoothstep(0.0, 0.14, hgt)) * (0.4 + 0.6 * vnoise(vWPos * 18.0));
    gGrime = clamp((1.0 - vWear.x) * 1.25 + vWear.z * 0.7 + floorBand * 0.6, 0.0, 1.0) * (0.55 + 0.6 * fbm(vWPos * 7.0 + 11.0));
    gGrime = clamp(gGrime, 0.0, 1.0);
    vec3 dirt = vec3(0.12, 0.1, 0.08) * (0.8 + 0.4 * vnoise(vWPos * 40.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, dirt, gGrime * 0.6) * mix(0.6, 1.0, vWear.x);
  }
`;
const WEAR: Partial<Record<Kind, string>> = {
  // mats lie on the floor, inside the common wear's band of floor dirt: keep half of their own colour
  turf: "diffuseColor.rgb = mix(diffuseColor.rgb, preWear, 0.5);",
  foam: "diffuseColor.rgb = mix(diffuseColor.rgb, preWear, 0.55);",
  // plush keeps its colour under the dirt (it is dirt-coloured where it is matted)
  plush: "diffuseColor.rgb = mix(diffuseColor.rgb, preWear, 0.45);",
  // powder-coated steel: chips down to bare grey metal on edges, a little rust where the dirt sits low
  painted: /* glsl */ `
  {
    vec3 bare = vec3(0.52, 0.52, 0.54) * (0.75 + 0.5 * vnoise(vWPos * 220.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, bare, gEdge);
    float rust = gGrime * smoothstep(0.55, 0.8, fbm(vWPos * 23.0 + 5.0)) * (1.0 - smoothstep(0.0, 0.3, mod(vWPos.y + 0.001, 5.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.06, 0.035), rust * 0.5);
  }`,
  // molded plastic: rubbed edges go pale and chalky (stress whitening)
  molded: /* glsl */ `
  {
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + vec3(0.1, 0.08, 0.08), gEdge * 0.75);
  }`,
  // vinyl: rubbed lighter and glossy along the edges, with a fine crazing of cracks there
  vinyl: /* glsl */ `
  {
    vec2 p = vWPos.xz * 55.0 + vWPos.y * 37.0; vec2 i = floor(p); float m1 = 8.0; float m2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = i + vec2(float(x), float(y));
      vec2 d = g + vec2(h12(g), h12(g + 7.7)) - p; float dd = dot(d, d);
      if (dd < m1) { m2 = m1; m1 = dd; } else if (dd < m2) m2 = dd;
    }
    float crack = (1.0 - smoothstep(0.0, 0.12, sqrt(m2) - sqrt(m1))) * smoothstep(0.35, 0.8, vWear.y + vnoise(vWPos * 9.0) * 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + vec3(0.05, 0.03, 0.03), gEdge * 0.7);
    diffuseColor.rgb *= 1.0 - 0.6 * crack;
    gGrout = max(gGrout, crack);
  }`,
  // laminate: cup rings and wipe marks on the top
  laminate: /* glsl */ `
  {
    vec2 cell = floor(vWPos.xz / 0.3);
    vec2 c = (cell + 0.25 + 0.5 * vec2(h12(cell + 3.1), h12(cell + 8.4))) * 0.3;
    float r = length(vWPos.xz - c);
    float r0 = 0.03 + 0.015 * h12(cell + 1.9);
    float ring = (1.0 - smoothstep(0.0, 0.003, abs(r - r0))) * step(0.72, h12(cell + 4.4)) * (0.5 + 0.5 * vnoise(vWPos * 90.0));
    float wipe = smoothstep(0.6, 0.85, vnoise(vec3(vWPos.x * 6.0 + vWPos.z * 2.0, 0.0, vWPos.z * 30.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.33, 0.22), ring * 0.45);
    diffuseColor.rgb *= 1.0 - 0.06 * wipe;
  }`,
  // granite: chipped corners and arrises showing the paler stone inside
  granite: /* glsl */ `
  {
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.09, 0.095) * (0.7 + 0.6 * vnoise(vWPos * 300.0)), gEdge * 0.6);
  }`,
  darkplastic: /* glsl */ `
  {
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.6 + 0.012, gEdge * 0.5);
  }`,
  // car paint: a clear coat holds little of the common grime (on dark paint it read as pale clouds), only where it is
  // hidden; chips through to pale primer on the edges
  carpaint: /* glsl */ `
  {
    diffuseColor.rgb = mix(preWear * mix(0.55, 1.0, vWear.x), diffuseColor.rgb, 0.3);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.55, 0.53) * (0.8 + 0.4 * vnoise(vWPos * 260.0)), gEdge * 0.7);
  }`,
  // brushed steel: edges rubbed bright, dark tarnish in the creases
  brushed: /* glsl */ `
  {
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25, gEdge * 0.6);
  }`,
  // china: glaze does not chip like paint or hold dirt like a crease, so the common wear is mostly undone: a faint
  // limescale tint where water stands and runs (low in the bowl, down from the rim), the odd grey nick on a rim
  china: /* glsl */ `
  {
    // only the ray-traced occlusion (vWear.x) drives it: glaze holds no dirt in its curves, only where it is hidden
    vec3 clean = mix(preWear * mix(0.8, 1.0, vWear.x), diffuseColor.rgb, 0.08);
    float hidden = clamp((1.0 - vWear.x) * 1.4, 0.0, 1.0) * (0.55 + 0.6 * fbm(vWPos * 7.0 + 11.0));
    float scale = smoothstep(0.45, 0.8, fbm(vWPos * 9.0 + 4.0)) * (1.0 - vWear.x * 0.6);
    diffuseColor.rgb = mix(clean, clean * vec3(0.86, 0.8, 0.66), clamp(hidden * 0.35 + scale * 0.35, 0.0, 0.6));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.45, 0.43), step(0.985, h13(floor(vWPos * 60.0))) * gEdge * 0.6);
  }`,
  // cast concrete: chipped arrises showing paler aggregate, rain-like streaks running down from the lip
  planter: /* glsl */ `
  {
    vec3 aggregate = vec3(0.78, 0.76, 0.7) * (0.7 + 0.6 * h13(floor(vWPos * 400.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, aggregate, gEdge * 0.8);
    float streak = smoothstep(0.55, 0.9, vnoise(vec3(vWPos.x * 45.0, vWPos.y * 2.0, vWPos.z * 45.0))) * smoothstep(0.05, 0.45, mod(vWPos.y + 0.001, 5.0));
    diffuseColor.rgb *= 1.0 - 0.3 * streak;
  }`,
};
// Leaf detail from the leaf's own coordinates (vLeaf: along 0 at the stalk to 1 at the tip, across 0..1, with the
// midrib at 0.5): a pale midrib, side veins sweeping toward the tip, yellowing and dry brown tips and margins.
const LEAF = /* glsl */ `
  {
    float along = vLeaf.x; float across = abs(vLeaf.y - 0.5) * 2.0;
    float rib = 1.0 - smoothstep(0.03, 0.07, across);
    float veins = (1.0 - smoothstep(0.0, 0.09, abs(fract((along - across * 0.35) * 7.0) - 0.5))) * (1.0 - rib) * (1.0 - smoothstep(0.75, 1.0, across));
    float n = vnoise(vWPos * 25.0);
    // dry tips and margins on about one leaf in four
    float dry = clamp(smoothstep(0.88, 0.99, along + n * 0.1) + smoothstep(0.9, 1.0, across + n * 0.15) * 0.7, 0.0, 1.0) * step(0.75, h13(floor(vWPos * 5.0)));
    // pale cream variegation along the middle, like the planters' broad-leaf plants in the photos
    float vari = smoothstep(0.7, 0.85, (1.0 - across) * 0.75 + vnoise(vec3(along * 11.0, across * 5.0, h13(floor(vWPos * 5.0)) * 50.0)) * 0.4) * smoothstep(0.08, 0.3, along) * (1.0 - smoothstep(0.7, 0.9, along));
    vec3 c = diffuseColor.rgb * mix(1.15, 0.8, along) * (0.85 + 0.3 * n);
    c = mix(c, diffuseColor.rgb * vec3(1.9, 1.75, 1.0), vari * 0.55);
    c = mix(c, c * vec3(1.35, 1.3, 0.75), rib * 0.6);
    c = mix(c, c * 0.72, veins * 0.6);
    c = mix(c, vec3(0.36, 0.26, 0.11), dry * 0.85);
    diffuseColor.rgb = c;
    gGrout = veins + rib;
  }
`;

// Normal perturbation, run after the normal map chunk (kit pieces only).
const NORMAL: Partial<Record<Kind, string>> = {
  turf: "normal = bumpN(normal, vnoise(vec3(vWPos.x * 240.0, vWPos.y * 30.0, vWPos.z * 240.0)) * 0.0011 * (1.0 - 0.6 * gGrout));",
  foam: "normal = bumpN(normal, vnoise(vWPos * 260.0) * 0.00035);",
  plush: "normal = bumpN(normal, (vnoise(vWPos * 330.0) * 0.6 + vnoise(vWPos * 120.0) * 0.4) * 0.0016 * (1.0 - 0.6 * gGrout));",
  vinyl: "normal = bumpN(normal, (vnoise(vWPos * 260.0) * 0.5 + vnoise(vWPos * 90.0) * 0.5) * 0.0007 + 0.0014 * fbm(vWPos * 18.0));",
  molded: "normal = bumpN(normal, vnoise(vWPos * 160.0) * 0.0003 + 0.0006 * vnoise(vWPos * 60.0));",
  painted: "normal = bumpN(normal, vnoise(vWPos * 300.0) * 0.0004 - gGrout * 0.0008);",
  laminate: "normal = bumpN(normal, vnoise(vWPos * 500.0) * 0.00025);",
  brushed: "normal = bumpN(normal, vnoise(vec3(vWPos.x * 1200.0, vWPos.y * 8.0, vWPos.z * 1200.0)) * 0.00012);",
  escstep: "normal = bumpN(normal, -gGrout * 0.0015);",
  carpaint: "normal = bumpN(normal, vnoise(vWPos * 420.0) * 0.00006);", // orange peel
};

// With the bake: dents, and chips that sit a hair below the surface around them.
const WEAR_NORMAL = "normal = bumpN(normal, -gEdge * 0.0005 - 0.0012 * smoothstep(0.7, 0.95, vnoise(vWPos * 11.0)));";
const LEAF_NORMAL = "normal = bumpN(normal, gGrout * 0.0004);";
const WEAR_ROUGH: Partial<Record<Kind, string>> = {
  painted: "roughnessFactor = mix(mix(roughnessFactor, 0.35, gEdge), 0.95, gGrime * 0.7);",
  molded: "roughnessFactor = mix(mix(roughnessFactor, 0.7, gEdge), 0.9, gGrime * 0.6);",
  vinyl: "roughnessFactor = mix(mix(roughnessFactor, 0.22, gEdge), 0.85, gGrime * 0.6);",
  laminate: "roughnessFactor = mix(roughnessFactor, 0.9, gGrime * 0.6);",
  planter: "roughnessFactor = mix(roughnessFactor, 1.0, gGrime * 0.5);",
  granite: "roughnessFactor = mix(roughnessFactor, 0.9, gGrime * 0.6);",
  brushed: "roughnessFactor = mix(roughnessFactor, 0.8, gGrime * 0.6);",
  carpaint: "roughnessFactor = mix(mix(roughnessFactor, 0.6, gEdge), 0.9, gGrime * 0.6);",
  china: "roughnessFactor = mix(mix(roughnessFactor, 0.5, gEdge), 0.75, clamp((1.0 - vWear.x) * 0.8, 0.0, 0.6));",
};
const WEAR_METAL: Partial<Record<Kind, string>> = {
  painted: "metalnessFactor = mix(metalnessFactor, 0.85, gEdge);",
};

const SLAB = "vec3(0.3, 0.29, 0.27)"; // the underside of a floor
const BACK: Partial<Record<Kind, string>> = {
  porcelain: SLAB,
  porcelain45: SLAB,
  porcelainDiag: SLAB,
  tile: SLAB,
  concrete: SLAB,
  panels: "vec3(0.12, 0.12, 0.13)", // the top of a ceiling, seen from the floor above
  panelsDiag: "vec3(0.12, 0.12, 0.13)",
  smoothceil: "vec3(0.12, 0.12, 0.13)",
};

const ROUGHNESS: Partial<Record<Kind, string>> = {
  turf: "roughnessFactor = mix(0.95, 0.7, gGrout);",
  foam: "roughnessFactor = mix(0.72, 0.88, gGrout);",
  plush: "roughnessFactor = mix(0.98, 0.85, gGrout);",
  porcelain: "roughnessFactor = mix(mix(0.26, 0.1, gBlack), 0.85, gGrout);",
  porcelain45: "roughnessFactor = mix(mix(0.26, 0.1, gBlack), 0.85, gGrout);",
  porcelainDiag: "roughnessFactor = mix(mix(0.26, 0.1, gBlack), 0.85, gGrout);",
  tile: "roughnessFactor = mix(0.3, 0.85, gGrout);",
  concrete: "roughnessFactor = mix(0.92, 0.55, gGrout);",
  gravel: "roughnessFactor = mix(0.55, 0.95, gGrout);",
  vinyl: "roughnessFactor = mix(0.34, 0.62, gGrout);",
  molded: "roughnessFactor = mix(0.26, 0.6, gGrout);",
  painted: "roughnessFactor = mix(0.55, 0.3, gGrout);",
  laminate: "roughnessFactor = mix(0.3, 0.5, gGrout);",
  granite: "roughnessFactor = mix(0.1, 0.4, gGrout);",
  brushed: "roughnessFactor = mix(0.3, 0.55, gGrout);",
  darkplastic: "roughnessFactor = mix(0.4, 0.75, gGrout);",
  steptile: "roughnessFactor = mix(0.22, 0.85, gGrout);",
  risertile: "roughnessFactor = mix(0.28, 0.85, gGrout);",
  walltile: "roughnessFactor = mix(0.45, 0.9, gGrout);",
  glazed: "roughnessFactor = mix(roughnessFactor, 0.8, gGrime * 0.7);",
  escstep: "roughnessFactor = mix(0.35, 0.85, gGrout);",
  escplate: "roughnessFactor = mix(0.3, 0.7, gGrout);",
  escclad: "roughnessFactor = mix(0.5, 0.85, gGrout);",
  bathtile: "roughnessFactor = mix(0.16, 0.85, gGrout);",
  china: "roughnessFactor = 0.09;",
  mirror: "roughnessFactor = mix(0.03, 0.35, gGrout);",
  carpaint: "roughnessFactor = mix(0.24, 0.62, gGrout);",
  carglass: "roughnessFactor = mix(0.05, 0.5, gGrout);",
};

/** `wear`: the geometry carries the kit bake (_wear). `leaf`: it also carries leaf coordinates (uv). `light`: it takes the
 *  mall's baked night light (not what stands in another level: the garage's cars, the office level's copy room). */
function patch(material: THREE.Material, kind: Kind, wear: boolean, leaf: boolean, light: boolean) {
  const m = material as THREE.MeshStandardMaterial;
  const varyings = `varying vec3 vWPos;${wear ? "\nvarying vec3 vWear;" : ""}${leaf ? "\nvarying vec2 vLeaf;" : ""}`;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.mallFrame = mallFrame;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nuniform mat4 mallFrame;\n${varyings}${wear ? "\nattribute vec3 _wear;" : ""}`)
      .replace("#include <uv_vertex>", `#include <uv_vertex>${wear ? "\nvWear = _wear;" : ""}${leaf ? "\nvLeaf = uv;" : ""}`)
      // instanced pieces (the kit) are placed by their instance matrix, so it counts toward the world position
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvec4 wp = vec4(position, 1.0);\n#ifdef USE_INSTANCING\nwp = instanceMatrix * wp;\n#endif\nvWPos = (mallFrame * modelMatrix * wp).xyz;");
    // Floors and ceilings are double-sided: their back is a slab seen from the other floor.
    const back = BACK[kind];
    let color = back ? `if (!gl_FrontFacing) { diffuseColor.rgb = ${back}; } else ${COLOR[kind]}` : COLOR[kind];
    if (leaf) color += LEAF;
    if (wear) color += "\nvec3 preWear = diffuseColor.rgb;" + WEAR_COMMON + (WEAR[kind] ?? ""); // preWear: the colour before the common wear, for kinds that keep less of it
    const ao = AO_STRENGTH[kind] ?? AO_BY_MATERIAL[m.name];
    if (light) {
      shader.uniforms.bakedLight = bakedLight;
      shader.uniforms.nightLightGain = nightLightGain;
    }
    let frag = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${HEADER.replace("varying vec3 vWPos;", varyings)}${ao ? AO_FRAGMENT(ao) : ""}${light ? LIGHT_FRAGMENT : ""}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${color}`);
    if (ao) {
      shader.uniforms.bakedAO = bakedAO;
      frag = frag
        .replace("#include <aomap_fragment>", `#include <aomap_fragment>\nif (gl_FrontFacing) { float ao = aoAt(); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; }`);
    }
    if (wear)
      // the baked occlusion dims the ambient light too, like the occlusion map of a textured prop
      frag = frag.replace("#include <aomap_fragment>", "#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix(0.25, 1.0, vWear.x); reflectedLight.indirectSpecular *= vWear.x;");
    // the night's baked light, after the occlusion (the bake has its own); a kit piece's own crevices still dim it
    if (light) frag = frag.replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${LIGHT_APPLY(wear)}`);
    // glaze and glass do not dent, and on their gloss the dents' value-noise edges show as boxes and lines
    const dents = wear && !leaf && kind !== "china" && kind !== "mirror" && kind !== "carglass";
    const normalMap = [NORMAL[kind], dents ? WEAR_NORMAL : "", leaf ? LEAF_NORMAL : ""].join("\n");
    frag = frag.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${normalMap}`);
    const rough = [ROUGHNESS[kind] ?? "", wear ? (WEAR_ROUGH[kind] ?? "") : ""].join("\n");
    frag = frag.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${rough}`);
    if (wear && WEAR_METAL[kind]) frag = frag.replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\n${WEAR_METAL[kind]}`);
    shader.fragmentShader = frag;
  };
  // Programs are cached by this key; the closure above differs per kind but its source does not.
  const aoKey = AO_STRENGTH[kind] === undefined && AO_BY_MATERIAL[m.name] !== undefined ? "-ao" : ""; // the stairs and the columns share a kind but not a program
  m.customProgramCacheKey = () => `mallstyle-${kind}${aoKey}${wear ? "-wear" : ""}${leaf ? "-leaf" : ""}${light ? "" : "-nolight"}`;
  m.needsUpdate = true;
}

function unpatch(material: THREE.Material) {
  const m = material as THREE.MeshStandardMaterial;
  m.onBeforeCompile = () => {};
  m.customProgramCacheKey = () => "plain";
  m.needsUpdate = true;
}

/**
 * The outside glass (the blockout's "glass": the street doors, the food court's windows) turns opaque in the fog: the
 * fog darkens its colour, and here its alpha rises with the same factor, so from past the fog a window is the fog's
 * colour like the walls round it. Without this the sky (unfogged, behind everything) shows through it at full
 * strength from any distance, and a far window reads as a hole in the mall onto the night.
 */
export function fogGlass(material: THREE.Material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <fog_fragment>", "#include <fog_fragment>\n#ifdef USE_FOG\ngl_FragColor.a = mix(gl_FragColor.a, 1.0, fogFactor);\n#endif");
  };
  material.customProgramCacheKey = () => "fogglass";
  material.needsUpdate = true;
}

/**
 * Adds (or removes, for the low preset) the procedural surface detail on the blockout's materials, and the night's
 * baked light (`light: false` for what stands in another level, where the mall's light map means nothing).
 * Safe to call again when the quality changes.
 */
export function styleBlockout(root: THREE.Object3D, detail: boolean, opts: { light?: boolean } = {}) {
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mat = o.material as THREE.Material;
    const kind = KINDS[mat.name] ?? KINDS[o.name];
    if (!kind || seen.has(mat)) return;
    seen.add(mat);
    const wear = !!o.geometry.attributes._wear;
    if (detail) patch(mat, kind, wear, wear && !!o.geometry.attributes.uv, opts.light ?? true);
    else unpatch(mat);
  });
}
