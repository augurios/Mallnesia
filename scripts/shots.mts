// Screenshots of fixed views of the built game, for checking a change by eye. Needs a build first:
//   npm run build && npm run shots        (writes shots/*.png; open them or compare with the last run)
// Uses headless Chrome with software rendering, so the look is close to the game's but not identical to a real GPU.
// Each view is captured after 15 s of virtual time (BUDGET=<ms> changes it), which stands still while files download
// and while the page works, so a shot shows the same moment every run. ONLY=a,b shoots just those views.
// CHROME=/path/to/chrome overrides the default macOS location.
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { extname, join } from "node:path";
import { plans } from "./blockout/grid.mts";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT_DIR = "out";
const SHOTS = "shots";
if (!existsSync(join(OUT_DIR, "index.html"))) throw new Error("no out/ folder: run npm run build first");
if (!existsSync(CHROME)) throw new Error(`Chrome not found at ${CHROME}: set CHROME=/path/to/chrome`);

const box = (id: string) => plans[0].boxes.find((b) => b.id === id)!;
const a = box("a_stairs");
const b = box("b_stairs");
const c = box("b_center_stair");

// floor is 1-3; x, y are plan meters; yaw 0 looks north, 90 west; pitch up is positive (degrees).
const VIEWS: { name: string; floor: number; x: number; y: number; yaw: number; pitch: number; extra?: string }[] = [
  { name: "spawn", floor: 1, x: 72, y: 28, yaw: 0, pitch: 0 },
  // the escalators between the atriums (scripts/blockout/escalators.mts, src/engine/escalators-view.ts), running
  { name: "esc_from_atrium", floor: 1, x: 64.5, y: 90, yaw: 0, pitch: 14, extra: "&escalators=on&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "esc_foot", floor: 1, x: 51.2, y: 108.9, yaw: 270, pitch: 8, extra: "&escalators=on&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "esc_foot_east", floor: 1, x: 77.8, y: 107.1, yaw: 90, pitch: 8, extra: "&escalators=on&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "esc_landing_floor2", floor: 2, x: 77.5, y: 108, yaw: 90, pitch: 0, extra: "&escalators=on&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "esc_landing_floor2_west", floor: 2, x: 51.5, y: 108, yaw: 270, pitch: 4, extra: "&escalators=on&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "esc_from_floor3", floor: 3, x: 77, y: 108.9, yaw: 95, pitch: -28, extra: "&escalators=on&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "esc_close_night", floor: 1, x: 53.6, y: 108.9, yaw: 270, pitch: -32, extra: "&escalators=on&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=4" },
  { name: "esc_under", floor: 1, x: 64, y: 98, yaw: 330, pitch: 25, extra: "&escalators=on&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "stairs_a_from_hall", floor: 1, x: a.x0 + 1.5, y: a.y0 - 4, yaw: 0, pitch: 12 },
  { name: "stairs_b_from_hall", floor: 1, x: b.x0 + 1.5, y: b.y1 + 4, yaw: 180, pitch: 12 },
  { name: "stairs_a_mid_flight", floor: 2, x: a.x0 + 4.5, y: a.y0 + 4, yaw: 0, pitch: -15 },
  // Atrium A's floor: the play area between the jeweller's island and the tech kiosk (play_*, kiosk_isla_*), lit up to see it,
  // from the atrium's middle, close in the flashlight at night, each kiosk, and from floor 2's east hall
  { name: "atrium_a_play", floor: 1, x: 64.5, y: 92, yaw: 180, pitch: -8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_a_play_night", floor: 1, x: 68.2, y: 81.6, yaw: 205, pitch: -22, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&ambient=3&fov=75" },
  { name: "atrium_a_jewel", floor: 1, x: 60.5, y: 75, yaw: 140, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_a_tech", floor: 1, x: 68.5, y: 76, yaw: 215, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  // the play area and the tech kiosk from the north-east, like reference/photos/stairs_southern-tower-and-elevators-from-ground
  { name: "atrium_a_south", floor: 1, x: 67, y: 83, yaw: 200, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_a_from_floor2", floor: 2, x: 79.5, y: 95, yaw: 140, pitch: -32, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  // Atrium B's floor and bridge (scripts/kit/atrium-b.mts): the walk-in watch kiosk under the bridge, the showcase island
  // by the center stair, the ottomans, the donut kiosk and its cafe on the bridge
  { name: "atrium_b_floor1", floor: 1, x: 75.5, y: 125.5, yaw: 55, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_b_pulso", floor: 1, x: 66, y: 134.5, yaw: 10, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_b_voltio", floor: 1, x: 58.5, y: 134, yaw: 150, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_b_pulso_night", floor: 1, x: 64.5, y: 137.2, yaw: 0, pitch: -14, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&ambient=3&fov=75" },
  { name: "atrium_b_bridge_cafe", floor: 2, x: 77, y: 142, yaw: 95, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_b_donas", floor: 2, x: 61, y: 139.2, yaw: 35, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_b_bridge_night", floor: 2, x: 62.5, y: 139.4, yaw: 20, pitch: -8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&ambient=3&fov=75" },
  { name: "atrium_b_from_floor3", floor: 3, x: 77, y: 141, yaw: 105, pitch: -32, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  // the atriums' floor 1 dressing (scripts/kit/atrium-floor.mts): Atrium A's middle from the escalators, the ride-ons
  // close in the flashlight at night, Atrium B's promo stand by the bridge's south-east column, both from floor 2
  { name: "planter_close", floor: 1, x: 59.3, y: 98.7, yaw: 45, pitch: -22, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=70" },
  { name: "planter_close2", floor: 1, x: 69.0, y: 98.4, yaw: 0, pitch: -8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=70" },
  { name: "planter_close3", floor: 1, x: 75.6, y: 85.0, yaw: 0, pitch: -35, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=70" },
  { name: "atrium_a_kiosk_row", floor: 1, x: 61.5, y: 101.0, yaw: 25, pitch: -12, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&ambient=3&fov=75" },
  { name: "atrium_a_north_edge", floor: 1, x: 64.5, y: 90, yaw: 0, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_a_middle", floor: 1, x: 64.5, y: 103.5, yaw: 180, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_a_rideons", floor: 1, x: 58.2, y: 91.0, yaw: 110, pitch: -12, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=75" },
  { name: "atrium_a_rideons_night", floor: 1, x: 57.0, y: 93.5, yaw: 90, pitch: -14, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&ambient=3&fov=75" },
  { name: "atrium_a_middle_floor2", floor: 2, x: 77, y: 100, yaw: 135, pitch: -28, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_b_promo", floor: 1, x: 70.5, y: 130.0, yaw: 300, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  { name: "atrium_b_promo_night", floor: 1, x: 72.8, y: 131.6, yaw: 315, pitch: -16, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&ambient=3&fov=75" },
  { name: "atrium_b_east", floor: 1, x: 66.0, y: 128.0, yaw: 330, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=8&fov=80" },
  // the garden pit in front of the south tower (scripts/blockout/pit.mts), lit up to see it
  { name: "pit_from_atrium", floor: 1, x: 64.5, y: 82, yaw: 180, pitch: 8, extra: "&ambient=8&fov=80" },
  { name: "pit_over_rail", floor: 1, x: 64.5, y: 68.6, yaw: 180, pitch: -38, extra: "&ambient=8&fov=80" },
  { name: "pit_from_floor2", floor: 2, x: 79.5, y: 70, yaw: 128, pitch: -32, extra: "&ambient=8&fov=80" },
  // the atrium edge rails (glass + stainless handrail) and the north tower's sealed flight to floor 4
  { name: "atrium_rail_floor2", floor: 2, x: 49, y: 95, yaw: 340, pitch: -10, extra: "&ambient=8&fov=80" },
  { name: "stairs_b_floor3_gate", floor: 3, x: b.x0 + 1.5, y: b.y1 + 2, yaw: 180, pitch: 15, extra: "&ambient=8&fov=80" },
  { name: "pit_gate", floor: 1, x: a.x0 + 4.5, y: a.y0 - 0.8, yaw: 0, pitch: -22, extra: "&ambient=8&fov=80" },
  { name: "pit_kiosk_spot", floor: 1, x: a.x0 - 3, y: a.y0 + 9, yaw: 160, pitch: 5, extra: "&ambient=8&fov=80" },
  { name: "stairs_center_from_atrium", floor: 1, x: c.x0 + 3, y: c.y0 - 8, yaw: 0, pitch: 18 },
  // the food court stairs (scripts/blockout/fcstair.mts), lit up to see them; the first is the photo's view (stairs_southern-to-foodcourt)
  { name: "fcstairs_from_top", floor: 3, x: 76.5, y: 21.8, yaw: 0, pitch: -38, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "fcstairs_from_floor2", floor: 2, x: 64, y: 16, yaw: 320, pitch: 14, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "fcstairs_under", floor: 2, x: 77, y: 34, yaw: 180, pitch: 22, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "fcstairs_foot", floor: 2, x: 74.5, y: 17.5, yaw: 0, pitch: 12, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=10&fov=80" },
  { name: "fcstairs_side", floor: 2, x: 65.5, y: 26, yaw: 270, pitch: 14, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=10&fov=80" },
  // where the flights meet the round landing, from under the second flight (looking north) and under the landing (south)
  { name: "fcstairs_joint", floor: 2, x: 76.5, y: 25, yaw: 0, pitch: 30, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=25&flash=1&fov=80" },
  { name: "fcstairs_joint_back", floor: 2, x: 73.5, y: 30.5, yaw: 180, pitch: 30, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=25&flash=1&fov=80" },
  { name: "fcstairs_opening_floor3", floor: 3, x: 62, y: 21, yaw: 315, pitch: -18, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  // floor 3's candy and toy coin machines (claw_*, capsule_tower, gumball_stand, coin_changer, rules_banner): the photo's
  // view from the top of the food court stairs, the west block from the food court, the north rows from the south hall,
  // and a close look by flashlight
  { name: "machines_from_stairs", floor: 3, x: 76.5, y: 22.5, yaw: 0, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "machines_west_block", floor: 3, x: 58, y: 32.5, yaw: 25, pitch: -2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "machines_from_hall", floor: 3, x: 64.5, y: 47.5, yaw: 235, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "machines_close_night", floor: 3, x: 72.2, y: 37.6, yaw: 15, pitch: -12, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&ambient=2&fov=75" },
  { name: "foodcourt_tables", floor: 2, x: 60, y: 33, yaw: 180, pitch: 4 },
  { name: "foodcourt_tables_floor3", floor: 3, x: 66, y: 22, yaw: 180, pitch: 4 },
  // the food court's restaurants (scripts/kit/restaurants.mts, pieces.mts "the food court's restaurants"), lit up to see them
  { name: "rest_west_floor2", floor: 2, x: 67, y: 18, yaw: 90, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "rest_east_floor2", floor: 2, x: 79.5, y: 25.5, yaw: 270, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "rest_kiosks_floor2", floor: 2, x: 64.5, y: 28, yaw: 0, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "corner_floor2", floor: 2, x: 75, y: 21, yaw: 228, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "corner_floor3", floor: 3, x: 78.7, y: 14.1, yaw: 290, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "corner_close", floor: 2, x: 80, y: 15.5, yaw: 230, pitch: 10, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=14&fov=80" },
  { name: "kiosk_polar", floor: 2, x: 48.5, y: 31.5, yaw: 318, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "kiosk_luna", floor: 2, x: 66, y: 32, yaw: 325, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "kiosk_close", floor: 2, x: 55.5, y: 33.2, yaw: 0, pitch: -8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=14&fov=75" },
  { name: "kiosk_menu_corner", floor: 2, x: 70.6, y: 36.5, yaw: 315, pitch: 8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "kiosk_tables", floor: 2, x: 64.5, y: 48, yaw: 180, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "east_rest_floor2", floor: 2, x: 76, y: 37, yaw: 305, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "east_rest_floor3", floor: 3, x: 76, y: 37, yaw: 305, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "diag_lane_floor2", floor: 2, x: 47.5, y: 52, yaw: 120, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "diag_lane_floor3", floor: 3, x: 47.5, y: 52, yaw: 120, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "diag_lane_back", floor: 2, x: 30.5, y: 67, yaw: 228, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  // the south-west: the diagonal hall on each floor both ways, floor 1's short hall to the side exit both ways, the outer
  // west hall's south end, and the parking strip's south end (lit up to judge shapes)
  ...[1, 2, 3].flatMap((floor) => [
    { name: `sw_diag_f${floor}_nw`, floor, x: 45.5, y: 51.5, yaw: 45, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
    { name: `sw_diag_f${floor}_se`, floor, x: 29, y: 67.5, yaw: 225, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
    { name: `sw_diag_f${floor}_ne_side`, floor, x: 35, y: 59.5, yaw: 315, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
    { name: `sw_diag_f${floor}_sw_side`, floor, x: 37.5, y: 61, yaw: 140, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
    { name: `sw_outer_hall_f${floor}`, floor, x: 30, y: 80, yaw: 180, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  ]),
  { name: "sw_spur_f1_out", floor: 1, x: 41.5, y: 50.5, yaw: 135, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "sw_spur_f1_back", floor: 1, x: 33, y: 41.5, yaw: 315, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "sw_spur_f1_window", floor: 1, x: 34, y: 42.5, yaw: 70, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "sw_exit_night", floor: 1, x: 36.5, y: 45.5, yaw: 135, pitch: 4, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&fov=75" },
  { name: "sw_yard_wall_f1", floor: 1, x: 48.5, y: 32.5, yaw: 90, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "n_exit_f2", floor: 2, x: 51, y: 193, yaw: 0, pitch: 4, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&fov=75" },
  { name: "n_exit_f2_close", floor: 2, x: 51, y: 197.5, yaw: 0, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=75" },
  { name: "sw_exit_close", floor: 1, x: 32.6, y: 41.6, yaw: 135, pitch: -10, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=75" },
  { name: "sw_strip_f1_south", floor: 1, x: 9, y: 90, yaw: 160, pitch: 2, extra: "&stripswap=off&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "sw_secret_f2", floor: 2, x: 13.5, y: 70, yaw: 180, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "west_hall_end", floor: 2, x: 48, y: 50, yaw: 180, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "west_corner_floor2", floor: 2, x: 52.8, y: 37.8, yaw: 135, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "west_corner_floor3", floor: 3, x: 52.8, y: 37.8, yaw: 135, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "walkin_front", floor: 2, x: 60.5, y: 5.5, yaw: 100, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "walkin_behind", floor: 2, x: 56, y: 1.9, yaw: 90, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "secret2_hall", floor: 2, x: 40, y: 2.5, yaw: 90, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "unit_back", floor: 2, x: 57.9, y: 26.1, yaw: 100, pitch: 8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=20&fov=80" },
  { name: "cols_rancho", floor: 2, x: 60.4, y: 29.2, yaw: 35, pitch: 5, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=20&fov=80" },
  { name: "cols_west_hall", floor: 2, x: 50, y: 41, yaw: 160, pitch: 5, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=20&fov=80" },
  { name: "cols_diag_corner", floor: 3, x: 49, y: 43.5, yaw: 45, pitch: 5, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=20&fov=80" },
  { name: "cols_east", floor: 2, x: 79, y: 36, yaw: 285, pitch: 5, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=20&fov=80" },
  { name: "cols_diag_end", floor: 3, x: 31.5, y: 62.5, yaw: 70, pitch: 5, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=20&fov=80" },
  { name: "cols_south_floor3", floor: 3, x: 60.5, y: 4, yaw: 115, pitch: 5, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=20&fov=80" },
  { name: "flicker_corner", floor: 2, x: 58.6, y: 4.5, yaw: 28, pitch: 30, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=20&fov=60" },
  { name: "flicker_corner_wide", floor: 2, x: 58.6, y: 4.5, yaw: 40, pitch: 18, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=20&fov=90" },
  { name: "unit_back_night", floor: 2, x: 57.9, y: 26.1, yaw: 100, pitch: 8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&fov=80" },
  { name: "unit_back_wide", floor: 2, x: 59.5, y: 25, yaw: 90, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=20&fov=80" },
  // the bathrooms (men's and women's rooms off an entry hall; scripts/blockout/baths.mts, pieces.mts "the bathrooms")
  { name: "bath_nw_entry", floor: 1, x: 18.5, y: 162.5, yaw: 0, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "bath_ne_entry", floor: 1, x: 97.5, y: 162.5, yaw: 180, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "bath_se_entry", floor: 1, x: 90, y: 36, yaw: 270, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "bath_se_men", floor: 1, x: 101.6, y: 31.2, yaw: 300, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "bath_se_women", floor: 1, x: 101.8, y: 40.2, yaw: 300, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "bath_ne_men", floor: 2, x: 101, y: 152.8, yaw: 0, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "bath_nw_women", floor: 3, x: 20.6, y: 171, yaw: 270, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "bath_ne_corridor_f3", floor: 3, x: 97.2, y: 148.5, yaw: 270, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "bath_stalls_night", floor: 1, x: 104.2, y: 32.3, yaw: 270, pitch: -8, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off" },
  { name: "bath_east_floor2", floor: 2, x: 102, y: 37, yaw: 90, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "bath_east_floor3", floor: 3, x: 102, y: 33, yaw: 90, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "secret3_north", floor: 3, x: 60, y: 199.5, yaw: 270, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "secret3_nw", floor: 3, x: 16.5, y: 180, yaw: 0, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "secret3_east", floor: 3, x: 109.5, y: 192, yaw: 180, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "walkin_posters", floor: 2, x: 52, y: 4.3, yaw: 0, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "walkin_aisle", floor: 2, x: 49.5, y: 2.2, yaw: 80, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "walkin_door", floor: 2, x: 50.5, y: 5.6, yaw: 125, pitch: -10, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12&fov=80" },
  { name: "spur_walls", floor: 2, x: 80, y: 36, yaw: 270, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "kiosk_from_hall", floor: 2, x: 58, y: 49, yaw: 200, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "rest_west_floor3", floor: 3, x: 67, y: 12, yaw: 90, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "rest_close", floor: 2, x: 60.5, y: 16, yaw: 90, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=14&fov=75" },
  { name: "rest_close_night", floor: 2, x: 60.5, y: 16, yaw: 90, pitch: -6, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=3&fov=75" },
  { name: "sky_foodcourt", floor: 2, x: 62, y: 6, yaw: 180, pitch: 3, extra: "&fov=80" },
  { name: "sky_foodcourt_up", floor: 3, x: 62, y: 6, yaw: 180, pitch: 4, extra: "&fov=80" },
  { name: "ao_hall", floor: 2, x: 80.5, y: 113, yaw: 90, pitch: -28, extra: "&ambient=2.4&fov=90&exposure=3" },
  { name: "piece_bench_red", floor: 2, x: 51.30, y: 170.25, yaw: 270, pitch: -12, extra: "&ambient=8&fov=70" },
  { name: "piece_trash_bin", floor: 2, x: 51.33, y: 166.25, yaw: 270, pitch: -12, extra: "&ambient=8&fov=70" },
  { name: "piece_planter_plant", floor: 2, x: 44.75, y: 162.31, yaw: 360, pitch: -12, extra: "&ambient=8&fov=70" },
  { name: "piece_tray_stand", floor: 2, x: 59.74, y: 29.75, yaw: 90, pitch: -12, extra: "&ambient=8&fov=70" },
  { name: "chair_closeup", floor: 2, x: 64.4, y: 24.5, yaw: 231, pitch: -22, extra: "&ambient=30&fov=70" },
  // shop fronts along the hall between the W1 and W2 store blocks (floor 1): lit, at night by flashlight, close up
  { name: "shops_hall", floor: 1, x: 30, y: 80, yaw: 0, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "shops_hall_night", floor: 1, x: 30, y: 80, yaw: 0, pitch: 0, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "lod_shops", floor: 1, x: 30, y: 80, yaw: 0, pitch: 2, extra: "&stats=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=14" },
  // ?sky=holes: the sky magenta, so a hole onto it shows down the whole hall (none may; the south front's shutters
  // let a little of it through their holes at the far south end, as they should)
  { name: "holes_f1_north", floor: 1, x: 30, y: 80, yaw: 0, pitch: 1, extra: "&sky=holes&stats=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "holes_f1_south", floor: 1, x: 30, y: 160, yaw: 180, pitch: 1, extra: "&sky=holes&stats=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "holes_f2_north", floor: 2, x: 80.5, y: 40, yaw: 0, pitch: 1, extra: "&sky=holes&stats=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "holes_f2_south", floor: 2, x: 80.5, y: 160, yaw: 180, pitch: 1, extra: "&sky=holes&stats=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "holes_f3_south", floor: 3, x: 80.5, y: 160, yaw: 180, pitch: 1, extra: "&sky=holes&stats=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "shops_close", floor: 1, x: 30.5, y: 86, yaw: 300, pitch: -4, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=4" },
  // the stores (store_* in scripts/kit/pieces.mts): the east hall on floor 2, a unit seen square on, the hall kiosks
  // under their discs (cross-corridor, a kiosk spot), the wood kiosk by the W2 N elevators, the entrance's multitienda
  { name: "stores_east_f2", floor: 2, x: 80.5, y: 75, yaw: 0, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "stores_unit", floor: 1, x: 31.2, y: 95, yaw: 270, pitch: -2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=20&fov=80" },
  { name: "stores_unit_night", floor: 1, x: 31.5, y: 101, yaw: 280, pitch: -6, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=4" },
  // floor 3: the cross corridor's dropped ceiling with its fascia (asked by Augusto, 2026-12-16), and the wall over the
  // stores where the halls open to the roof
  { name: "cross_f3", floor: 3, x: 47.5, y: 117, yaw: 270, pitch: 8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=16&fov=80" },
  { name: "stores_f3_wall", floor: 3, x: 49.5, y: 95, yaw: 60, pitch: 22, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=16&fov=80" },
  { name: "kiosks_cross_f1", floor: 1, x: 52, y: 119, yaw: 265, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=14&fov=80" },
  // the photo's view (hall_kiosks-first-floor): from the east end of the cross corridor looking west down its kiosks
  { name: "kiosks_cross_photo", floor: 1, x: 77, y: 113, yaw: 90, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=14&fov=80" },
  { name: "kiosks_west_hall_f2", floor: 2, x: 48, y: 100, yaw: 0, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=14&fov=80" },
  { name: "kiosk_spot_f2", floor: 2, x: 58, y: 61, yaw: 200, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=16&fov=80" },
  { name: "wood_kiosk", floor: 1, x: 28.5, y: 141, yaw: 325, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=16&fov=80" },
  { name: "multitienda", floor: 1, x: 72.5, y: 15, yaw: 225, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=16&fov=80" },
  { name: "multitienda_close", floor: 1, x: 75.6, y: 12.6, yaw: 210, pitch: -5, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=16&fov=80" },
  // the entrance lobby's kiosks and columns, from the photos' places (entrance_from-inside, entrance_concourse-near-entrance)
  { name: "lobby_to_bank", floor: 1, x: 73, y: 14, yaw: 280, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=16&fov=80" },
  { name: "lobby_concourse", floor: 1, x: 79, y: 12.5, yaw: 40, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=16&fov=80" },
  { name: "lobby_from_hall", floor: 1, x: 72, y: 34, yaw: 180, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=16&fov=80" },
  { name: "elevators_a", floor: 1, x: 71.25, y: 47.5, yaw: 0, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "elevators_a_night", floor: 1, x: 70, y: 47, yaw: 10, pitch: -2, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=4" },
  { name: "elevators_b_night", floor: 2, x: 73, y: 164, yaw: 160, pitch: 0, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=4" },
  { name: "foodcourt_ceiling", floor: 2, x: 72, y: 7.5, yaw: 20, pitch: 16, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12" },
  { name: "foodcourt_ceiling_up", floor: 2, x: 69, y: 9, yaw: 20, pitch: 45, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12" },
  { name: "foodcourt_trays", floor: 2, x: 61.5, y: 16.5, yaw: 10, pitch: -8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10" },
  { name: "foodcourt_ceiling_night", floor: 3, x: 72, y: 7.5, yaw: 20, pitch: 16, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=3" },
  { name: "foodcourt_balcony", floor: 2, x: 68, y: 23.5, yaw: 175, pitch: 12, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=12" },
  { name: "foodcourt_columns", floor: 2, x: 80, y: 6, yaw: 45, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=10" },
  { name: "foodcourt_column_tv", floor: 2, x: 67, y: 12, yaw: 90, pitch: 12, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=10" },
  { name: "foodcourt_column_tv_s", floor: 2, x: 71.5, y: 14, yaw: 0, pitch: 14, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=10" },
  { name: "foodcourt_column_signs", floor: 2, x: 60.6, y: 18.6, yaw: 0, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=10" },
  { name: "foodcourt_columns_night", floor: 2, x: 67, y: 12, yaw: 90, pitch: 10, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=3" },
  { name: "screen_static", floor: 2, x: 65, y: 11, yaw: 90, pitch: 14, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=3&screens=show" },
  { name: "screen_frozen", floor: 2, x: 65, y: 11, yaw: 90, pitch: 14, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=3&flash=1&screens=show&screenshow=frozen" },
  { name: "screen_cinema", floor: 3, x: 64, y: 163, yaw: 0, pitch: 14, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=3&screens=show" },
  { name: "cinema_stand", floor: 3, x: 61, y: 165.4, yaw: 330, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_stage", floor: 3, x: 47, y: 160, yaw: 320, pitch: -8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_stage_front", floor: 3, x: 62, y: 161.5, yaw: 8, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_kiosk", floor: 3, x: 68.4, y: 161.5, yaw: 42, pitch: -20, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_stage_top", floor: 3, x: 60.5, y: 167.6, yaw: 200, pitch: -22, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_doors_1", floor: 3, x: 51, y: 167, yaw: 0, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_doors_2", floor: 3, x: 81, y: 167, yaw: 0, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_sticker", floor: 3, x: 59.6, y: 162.9, yaw: 8, pitch: -32, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_bath_women", floor: 3, x: 47, y: 167.5, yaw: 90, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_bath_men", floor: 3, x: 85, y: 168.5, yaw: 270, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_posters_west", floor: 3, x: 45, y: 166.2, yaw: 0, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_posters_east", floor: 3, x: 87, y: 166.2, yaw: 0, pitch: 4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12" },
  { name: "cinema_posters_night", floor: 3, x: 46.5, y: 168.6, yaw: 20, pitch: 2, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=3" },
  { name: "cinema_stand_night", floor: 3, x: 64, y: 165.6, yaw: 345, pitch: 2, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=3" },
  // kit piece LOD: the triangle counter on, near everywhere against the normal switch (?lod=999 vs the preset)
  { name: "lod_foodcourt_near", floor: 2, x: 60, y: 33, yaw: 180, pitch: 4, extra: "&stats=1&lod=999&ambient=8" },
  { name: "lod_foodcourt", floor: 2, x: 60, y: 33, yaw: 180, pitch: 4, extra: "&stats=1&ambient=8" },
  // the sanity tiers (?sanity= shows a level at once): calm, wobble, aberration, tunnel and ghost, the end
  { name: "sanity_100", floor: 2, x: 60, y: 33, yaw: 180, pitch: 4, extra: "&sanity=1&ambient=8" },
  { name: "sanity_55", floor: 2, x: 60, y: 33, yaw: 180, pitch: 4, extra: "&sanity=0.55&ambient=8" },
  { name: "sanity_35", floor: 2, x: 60, y: 33, yaw: 180, pitch: 4, extra: "&sanity=0.35&ambient=8" },
  { name: "sanity_15", floor: 2, x: 60, y: 33, yaw: 180, pitch: 4, extra: "&sanity=0.15&ambient=8" },
  { name: "sanity_0", floor: 2, x: 60, y: 33, yaw: 180, pitch: 4, extra: "&sanity=0&ambient=8" },
  // the shadow, placed with ?shadowat= (the director off so it stays), flashlight on at the start
  { name: "shadow_near", floor: 2, x: 60, y: 33, yaw: 180, pitch: 2, extra: "&shadow=off&shadowat=60,26&ambient=4" },
  { name: "shadow_far", floor: 2, x: 60, y: 33, yaw: 180, pitch: 2, extra: "&shadow=off&shadowat=60,12" },
  { name: "shadow_dark_near", floor: 2, x: 60, y: 33, yaw: 180, pitch: 2, extra: "&shadow=off&shadowat=62,27&ambient=0.6" },
  // hidden under a food court table (?hide=1 starts inside the first spot on the floor), looking out
  { name: "hidden_under_table", floor: 2, x: 60, y: 10, yaw: 0, pitch: 0, extra: "&hide=1&shadow=off&ambient=3" },
  // crouched behind the cinema food stand's counter (?hide=<piece>: the first of that piece on the floor), facing the back counter
  { name: "hidden_counter", floor: 3, x: 63, y: 167.9, yaw: 0, pitch: 0, extra: "&hide=cinema_counter_popcorn&shadow=off&girl=off&watchers=off&guard=off&noise=off&ambient=12" },
  { name: "hidden_look_up", floor: 2, x: 60, y: 10, yaw: 0, pitch: 55, extra: "&hide=1&shadow=off&ambient=30" },
  { name: "hide_table_outside", floor: 2, x: 63.4, y: 5.2, yaw: 0, pitch: -12, extra: "&shadow=off&ambient=30" },
  // the atrium roofs (scripts/blockout/roof.mts): the glazed pyramids, their hubs and rafters, the white soffit over the
  // floor 3 halls; lit up to see them, then at night. The first ones are the photos' views (atrium_* in reference/photos)
  { name: "roof_a_up", floor: 1, x: 64.5, y: 66, yaw: 0, pitch: 62, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12&fov=80" },
  { name: "roof_b_from_se", floor: 1, x: 75, y: 126, yaw: 40, pitch: 48, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12&fov=80" },
  { name: "roof_b_hub", floor: 2, x: 66, y: 139, yaw: 0, pitch: 80, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12&fov=45" },
  { name: "roof_a_hub", floor: 1, x: 64.5, y: 74, yaw: 0, pitch: 82, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12&fov=35" },
  { name: "roof_f3_edge", floor: 3, x: 49.5, y: 128, yaw: 300, pitch: 24, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12&fov=80" },
  { name: "roof_f3_soffit", floor: 3, x: 82, y: 90, yaw: 90, pitch: 30, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12&fov=80" },
  { name: "roof_f3_cross", floor: 3, x: 48, y: 114, yaw: 290, pitch: 22, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12&fov=80" },
  { name: "roof_a_tower", floor: 2, x: 64.5, y: 80, yaw: 180, pitch: 32, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12&fov=80" },
  { name: "roof_a_night", floor: 1, x: 64.5, y: 66, yaw: 0, pitch: 62, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&fov=80" },
  { name: "roof_b_night", floor: 1, x: 75, y: 126, yaw: 40, pitch: 48, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&fov=80" },
  { name: "roof_holes", floor: 3, x: 48, y: 100, yaw: 290, pitch: 35, extra: "&sky=holes&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=12&fov=90" },
  // the guard of the opening, 7 m ahead of the start (?guard=now plays it from wherever the game starts)
  { name: "guard_opening", floor: 1, x: 72, y: 28, yaw: 0, pitch: 0, extra: "&guard=now&shadow=off&ambient=2" },
  { name: "guard_opening_lit", floor: 1, x: 72, y: 28, yaw: 0, pitch: 0, extra: "&guard=now&shadow=off&ambient=25" },
  // night-noise leftovers: a chair tipped over, a bin on its side, a chair slid away (?noiserest=1)
  // the same on the cinema stand's stage (floor 3): they lie on the platform, not sunk to the concourse
  { name: "noise_on_stage", floor: 3, x: 45, y: 162.6, yaw: 0, pitch: -14, extra: "&noiserest=1&noise=off&shadow=off&guard=off&girl=off&watchers=off&ambient=14" },
  { name: "noise_aftermath", floor: 2, x: 60, y: 14, yaw: 0, pitch: -8, extra: "&noiserest=1&noise=off&shadow=off&guard=off&ambient=14" },
  // the loading screen held at 45% (?loading=0.45), and a normal start to check the screen goes away by itself
  { name: "loading_screen", floor: 1, x: 72, y: 28, yaw: 0, pitch: 0, extra: "&loading=0.45&guard=off" },
  // the parking garage (?area=garage, x/y in garage coordinates; yaw 270 looks east)
  { name: "garage_spawn", floor: 1, x: 1.8, y: 18, yaw: 270, pitch: 0, extra: "&area=garage&shadow=off&guard=off&noise=off" },
  { name: "garage_hall", floor: 1, x: 38, y: 18, yaw: 270, pitch: 0, extra: "&area=garage&shadow=off&guard=off&noise=off" },
  { name: "garage_van", floor: 1, x: 52.5, y: 2.5, yaw: 340, pitch: -2, extra: "&area=garage&shadow=off&guard=off&noise=off" },
  // a row of cars nosed into a wall across the drive aisle; the round windows open onto the night (south and east
  // outer walls) and louvred (column 0's east wall, seen from column 1); a car up close in the torch
  { name: "garage_row", floor: 1, x: 39, y: 19, yaw: 250, pitch: -4, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "garage_windows_south", floor: 1, x: 37, y: 9.5, yaw: 180, pitch: 2, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "garage_windows_east", floor: 1, x: 75, y: 21, yaw: 250, pitch: 2, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "garage_header", floor: 1, x: 19, y: 18, yaw: 90, pitch: 14, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "garage_dock_tall", floor: 1, x: 42, y: 39, yaw: 0, pitch: 12, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "garage_louvres", floor: 1, x: 21, y: 17, yaw: 100, pitch: 2, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "garage_car_torch", floor: 1, x: 41.5, y: 17.5, yaw: 250, pitch: -14, extra: "&area=garage&flash=1&shadow=off&guard=off&noise=off" },
  { name: "garage_booth", floor: 1, x: 68, y: 8, yaw: 270, pitch: 0, extra: "&area=garage&shadow=off&guard=off&noise=off" },
  // the parking strip dressed as the garage's first column (?stripswap=off keeps the mall there), and the same place in the garage
  { name: "strip_from_hall", floor: 1, x: 22, y: 114, yaw: 90, pitch: 0, extra: "&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "strip_inside", floor: 1, x: 11, y: 114, yaw: 90, pitch: 0, extra: "&stripswap=off&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "strip_inside_match", floor: 1, x: 4, y: 18, yaw: 270, pitch: 0, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "strip_inside_back", floor: 1, x: 7, y: 120, yaw: 270, pitch: 0, extra: "&stripswap=off&shadow=off&guard=off&noise=off&ambient=14" },
  // the moment of the swap, turned left from the entry cell: the same view in the strip (mall) and in the garage
  { name: "strip_turn_mall", floor: 1, x: 11, y: 112.4, yaw: 180, pitch: 0, extra: "&stripswap=off&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "strip_turn_garage", floor: 1, x: 4, y: 19.6, yaw: 0, pitch: 0, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14" },
  // ramps: from the doorway, halfway up, and the arrival garage's open doorway
  { name: "ramp_foot", floor: 1, x: 38.5, y: 42, yaw: 90, pitch: 4, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "ramp_up", floor: 1, x: 26, y: 42, yaw: 90, pitch: 6, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14&forcerun=1" },
  // the same pose just over the swap height, without and with the swap (the two must look the same)
  { name: "ramp_above_prep", floor: 1, x: 16.5, y: 42, yaw: 90, pitch: 12, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14&forcerun=1&rampseed=5&rampswap=off" },
  { name: "ramp_above_swapped", floor: 1, x: 16.5, y: 42, yaw: 90, pitch: 12, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=14&forcerun=1&rampseed=5" },
  { name: "ramp_exit_door", floor: 1, x: 6, y: 18, yaw: 90, pitch: 0, extra: "&area=ramp&rampseed=5&ramptarget=north:3&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "strip_floor3", floor: 3, x: 11, y: 162, yaw: 90, pitch: 0, extra: "&stripswap=off&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "garage_lit", floor: 1, x: 38, y: 18, yaw: 270, pitch: 0, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=12&stats=1" },
  // the girl in white ahead of the start (?girlat=x,y): 5 m in the dark, 7 m lit, 3 m close, 1.9 m (her hair and face)
  { name: "girl_dark", floor: 1, x: 72, y: 28, yaw: 0, pitch: 0, extra: "&girlat=72,33&girl=off&shadow=off&guard=off&noise=off&ambient=2" },
  { name: "girl_lit", floor: 1, x: 72, y: 28, yaw: 0, pitch: 0, extra: "&girlat=72,35&girl=off&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "girl_close", floor: 1, x: 72, y: 28, yaw: 0, pitch: -10, extra: "&girlat=72,31&girl=off&shadow=off&guard=off&noise=off&ambient=10" },
  { name: "girl_near", floor: 1, x: 72, y: 28, yaw: 0, pitch: -16, extra: "&girlat=72,29.9&girl=off&shadow=off&guard=off&noise=off&ambient=6" },
  // the watchers: four looks (public/models/watchers/, the last the guard with a blank face), standing where the player looks (?watchersat=x,y,look); watchers=off so no more come
  { name: "watchers_lit", floor: 1, x: 72, y: 28, yaw: 0, pitch: 0, extra: "&watchersat=71,34,shopper&watchers=off&girl=off&shadow=off&guard=off&noise=off&ambient=14" },
  // each look up close in the flashlight (flash=1, the beam on its head: after 15 s it has tilted all the way over), and
  // one far off in the dark, the way a hint is first seen
  ...(["shopper", "jacket", "hoodie", "guardlike"] as const).map((look) => ({ name: `watchers_${look}_close`, floor: 1, x: 72, y: 28, yaw: 0, pitch: 0, extra: `&watchersat=72,29.7,${look}&flash=1&watchers=off&girl=off&shadow=off&guard=off&noise=off&ambient=3` })),
  // its head as the beam leaves it after a few seconds (...,tilt: time stands still in screenshots, so it is placed tilted)
  { name: "watchers_tilt", floor: 1, x: 72, y: 28, yaw: 0, pitch: 0, extra: "&watchersat=72,30.2,hoodie,tilt&flash=1&watchers=off&girl=off&shadow=off&guard=off&noise=off&ambient=3" },
  { name: "watchers_far_dark", floor: 1, x: 72, y: 28, yaw: 0, pitch: 0, extra: "&watchersat=72,35.5,jacket&watchers=off&girl=off&shadow=off&guard=off&noise=off&ambient=2" },
  // sitting: on a food court chair, and on a red bench (watchersat=...,sit takes the seat nearest the point)
  { name: "watchers_seated_table", floor: 2, x: 62.4, y: 14.8, yaw: 0, pitch: -6, extra: "&watchersat=63.5,18.7,jacket,sit&watchers=off&girl=off&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "watchers_seated_bench", floor: 2, x: 95.75, y: 35, yaw: 0, pitch: -8, extra: "&watchersat=95.75,38.7,hoodie,sit&watchers=off&girl=off&shadow=off&guard=off&noise=off&ambient=14" },
  { name: "watchers_guardlike", floor: 1, x: 72, y: 28, yaw: 0, pitch: 0, extra: "&watchersat=72,36,guardlike&watchers=off&girl=off&shadow=off&guard=off&noise=off&ambient=14" },
  // a note on the floor at the start (notes.ts), seen from 2 m
  { name: "note_floor", floor: 1, x: 66, y: 22, yaw: 0, pitch: -35, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=4" },
  // the security office (floor 3, north end of W1 N): from the north hall through its doorway, the console from the
  // player's side, and monitor feeds (?monitor=1&cam=n; the overlay is hidden by hud=off)
  { name: "office_doorway", floor: 3, x: 24, y: 162.5, yaw: 200, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8" },
  // its door (Augusto, 2026-12-27): shut and locked, close from the hall; opened (?secdoor=open); from inside
  { name: "office_door_close", floor: 3, x: 24.6, y: 161.2, yaw: 190, pitch: -4, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&flash=1" },
  { name: "office_door_open", floor: 3, x: 24, y: 162.5, yaw: 200, pitch: -6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&secdoor=open" },
  { name: "office_door_inside", floor: 3, x: 23.2, y: 154.5, yaw: 0, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&flash=1" },
  { name: "console", floor: 3, x: 21, y: 152.4, yaw: 180, pitch: -12, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8" },
  { name: "console_flash", floor: 3, x: 21.3, y: 152.6, yaw: 190, pitch: -18, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  // the flashlight against a wall (the bank's west wall, floor 1) from 0.4 m, 1 m and 3 m: close must not wash out
  { name: "flash_wall_04", floor: 1, x: 83.6, y: 22, yaw: 270, pitch: 0, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "flash_wall_1m", floor: 1, x: 83, y: 22, yaw: 270, pitch: 0, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "flash_wall_3m", floor: 1, x: 81, y: 22, yaw: 270, pitch: 0, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "console_dark", floor: 3, x: 22.5, y: 156, yaw: 200, pitch: -8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "feed_lobby", floor: 3, x: 21, y: 152.4, yaw: 180, pitch: 0, extra: "&monitor=1&cam=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "feed_shadow", floor: 3, x: 21, y: 152.4, yaw: 180, pitch: 0, extra: "&monitor=1&cam=7&girl=off&watchers=off&shadow=off&guard=off&noise=off&shadowat=62,27" },
  { name: "feed_food_court", floor: 3, x: 21, y: 152.4, yaw: 180, pitch: 0, extra: "&monitor=1&cam=4&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "feed_office", floor: 3, x: 21, y: 152.4, yaw: 180, pitch: 0, extra: "&monitor=1&cam=8&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "feed_office_shadow", floor: 3, x: 21, y: 152.4, yaw: 180, pitch: 0, extra: "&monitor=1&cam=8&shadowat=21,161.5&girl=off&watchers=off&guard=off&noise=off" },
  // the guard on his rounds, 11 m down the hall with his flashlight (?roundsat=x,y,floor)
  { name: "guard_rounds", floor: 1, x: 72, y: 20, yaw: 0, pitch: 0, extra: "&roundsat=72,32,1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=1.5" },
  // the guard met on floor 2 (placed 2.5 m ahead, so the meeting starts by itself); headless runs too few frames for the walk
  { name: "guard_meet", floor: 2, x: 48, y: 100, yaw: 0, pitch: 0, extra: "&roundsat=48,102.5,2&forcerun=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=1.5" },
  // the garage's way out: the gate shut (light leaking under it) and raised; the main doors' light at the end of the east
  // hall, held (?exit=main puts the player there with the note read)
  // the security office's key at the booth (Augusto, 2026-12-27), and the east wall where the street gate was
  { name: "garage_key", floor: 1, x: 77.6, y: 43.4, yaw: 270, pitch: -6, extra: "&area=garage&shadow=off&guard=off&noise=off" },
  { name: "garage_key_close", floor: 1, x: 79.6, y: 43.3, yaw: 270, pitch: -12, extra: "&area=garage&shadow=off&guard=off&noise=off&flash=1" },
  { name: "garage_key_gone", floor: 1, x: 79.6, y: 43.3, yaw: 270, pitch: -12, extra: "&area=garage&shadow=off&guard=off&noise=off&flash=1&key=1" },
  { name: "garage_east_wall", floor: 1, x: 76, y: 2.2, yaw: 270, pitch: 0, extra: "&area=garage&shadow=off&guard=off&noise=off&ambient=3" },
  // the south front closed for the night (perforated roll-down shutters): the main entrance from the lobby, up close and
  // its ceiling; the balcony on floor 2 from the food court, along it, and its ceiling
  { name: "south_entrance_lobby", floor: 1, x: 66, y: 22, yaw: 215, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "south_entrance_close", floor: 1, x: 72.2, y: 10.2, yaw: 222, pitch: 8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "south_entrance_ceiling", floor: 1, x: 72.2, y: 10.2, yaw: 222, pitch: 40, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "south_entrance_night", floor: 1, x: 66, y: 22, yaw: 215, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off" },
  { name: "south_balcony_from_fc", floor: 2, x: 64, y: 10, yaw: 185, pitch: 8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "south_balcony_along", floor: 2, x: 59, y: -1, yaw: 265, pitch: 6, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "south_balcony_ceiling", floor: 2, x: 63, y: 0, yaw: 185, pitch: 40, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "south_balcony_night", floor: 2, x: 64, y: 10, yaw: 185, pitch: 8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off" },
  { name: "south_entrance_door_night", floor: 1, x: 72.5, y: 9.5, yaw: 225, pitch: 2, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off" },
  { name: "south_curtain_macro", floor: 1, x: 70.9, y: 3.6, yaw: 210, pitch: -8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&fov=60" },
  { name: "south_curtain_foot", floor: 1, x: 70.6, y: 4.2, yaw: 210, pitch: -40, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&fov=70" },
  { name: "south_doors_open", floor: 1, x: 70, y: 14, yaw: 215, pitch: 4, extra: "&shutters=open&forcerun=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off" },
  // the run's west end, where it meets the west block: floor 1 and floor 3 (its half column)
  { name: "south_west_end", floor: 1, x: 60, y: 5, yaw: 143, pitch: 5, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "south_west_end_floor3", floor: 3, x: 60, y: 5, yaw: 143, pitch: 5, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&ambient=10&fov=80" },
  { name: "main_doors_far", floor: 1, x: 81, y: 120, yaw: 180, pitch: 0, extra: "&exit=main&forcerun=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "main_doors_idle", floor: 1, x: 80, y: 30, yaw: 180, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  // the office level (?area=offices; x, y in office coordinates): the arrival corridor, and the light well east of it,
  // looking down and up the stacked galleries
  // the false wall into the office level (src/engine/false-wall.ts): the floor 3 north hall's east end, and its corner
  // seen from the bathroom stub (the secret door closes the hallway beyond)
  { name: "false_wall_hall", floor: 3, x: 99, y: 162, yaw: 270, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  { name: "false_wall_corner", floor: 3, x: 103.5, y: 156.5, yaw: 315, pitch: 0, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=80" },
  // the false wall (src/engine/false-wall.ts): walked into from the hall (?autowalk=1 holds W), the player is in the offices
  { name: "false_wall_through", floor: 3, x: 107.6, y: 162, yaw: 270, pitch: 0, extra: "&stats=1&forcerun=1&autowalk=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "offices_corridor", floor: 1, x: 0.8, y: 4, yaw: 270, pitch: 0, extra: "&area=offices" },
  // the security office's copy in the offices (?secnear=1 puts it next to the arrival; ?atcopy=1 at its console, =door
  // just outside its doorway), and its monitors: CAM 8 is the copy room itself, CAM 1 the mall's lobby
  { name: "copy_doorway", floor: 1, x: 0, y: 0, yaw: 0, pitch: -6, extra: "&area=offices&secnear=1&atcopy=door&ambient=8" },
  { name: "copy_console", floor: 1, x: 0, y: 0, yaw: 0, pitch: -12, extra: "&area=offices&secnear=1&atcopy=1&ambient=8" },
  { name: "copy_feed_room", floor: 1, x: 0, y: 0, yaw: 0, pitch: 0, extra: "&area=offices&secnear=1&atcopy=1&monitor=1&cam=8" },
  { name: "copy_feed_lobby", floor: 1, x: 0, y: 0, yaw: 0, pitch: 0, extra: "&area=offices&secnear=1&atcopy=1&monitor=1&cam=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "cam8_mall", floor: 3, x: 24.5, y: 162.6, yaw: 330, pitch: 30, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&flash=1" },
  { name: "copy_real_door", floor: 1, x: 0, y: 0, yaw: 0, pitch: -6, extra: "&area=offices&secseed=3&atcopy=door" },
  { name: "copy_real_door2", floor: 1, x: 0, y: 0, yaw: 0, pitch: -6, extra: "&area=offices&secseed=11&atcopy=door" },
  { name: "copy_far", floor: 1, x: 0, y: 0, yaw: 0, pitch: -4, extra: "&area=offices&secseed=3&atcopy=far" },
  { name: "copy_far2", floor: 1, x: 0, y: 0, yaw: 0, pitch: -4, extra: "&area=offices&secseed=11&atcopy=far" },
  { name: "office_board", floor: 3, x: 16.45, y: 155.93, yaw: 90, pitch: -8, extra: "&flash=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "copy_board", floor: 1, x: 0, y: 0, yaw: 0, pitch: -8, extra: "&area=offices&secseed=3&atcopy=board&flash=1" },
  { name: "office_back", floor: 3, x: 21, y: 155, yaw: 0, pitch: -10, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=90" },
  { name: "office_west", floor: 3, x: 22, y: 153, yaw: 80, pitch: -8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=90" },
  { name: "office_east", floor: 3, x: 20, y: 154, yaw: 280, pitch: -8, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8&fov=90" },
  // the elevators: a landing with the doors open (tower A, west shaft), the car inside (its panel, its back), the docks
  { name: "elev_landing_open", floor: 1, x: 65.25, y: 47.2, yaw: 0, pitch: 6, extra: "&elevopen=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&ambient=8" },
  { name: "elev_landing_night", floor: 2, x: 66.5, y: 48.6, yaw: 20, pitch: 4, extra: "&elevopen=1&girl=off&watchers=off&shadow=off&guard=off&noise=off&flash=1" },
  { name: "elev_car_panel", floor: 1, x: 64.5, y: 51.55, yaw: 180, pitch: -22, extra: "&elevopen=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "elev_car_back", floor: 1, x: 65.25, y: 51.25, yaw: 0, pitch: -6, extra: "&elevopen=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "elev_car_out", floor: 1, x: 65.25, y: 52.2, yaw: 180, pitch: -4, extra: "&elevopen=1&girl=off&watchers=off&shadow=off&guard=off&noise=off" },
  { name: "elev_offices_dock", floor: 1, x: 3.6, y: -4, yaw: 90, pitch: 2, extra: "&area=offices&elevopen=1" },
  { name: "elev_offices_dock_shut", floor: 1, x: 3.6, y: -3, yaw: 80, pitch: 2, extra: "&area=offices" },
  { name: "elev_garage_dock", floor: 1, x: 30.5, y: 4.2, yaw: 180, pitch: 4, extra: "&area=garage&elevopen=1&flash=1" },
  { name: "offices_well_down", floor: 1, x: 44, y: -0.9, yaw: 180, pitch: -38, extra: "&area=offices" },
  // stray escalators in the offices (offices-escalator.ts): an up one climbing into the ceiling (chunk 2, 0), a down one sinking into the floor (chunk 0, -2)
  { name: "offices_escalator_up", floor: 1, x: 64.9, y: 16.8, yaw: 328, pitch: 8, extra: "&area=offices&flash=1" },
  { name: "offices_escalator_steps", floor: 1, x: 64.6, y: 20.3, yaw: 290, pitch: 14, extra: "&area=offices&flash=1" },
  { name: "offices_escalator_down", floor: 1, x: 22.6, y: -46.8, yaw: 35, pitch: -12, extra: "&area=offices&flash=1" },
  { name: "offices_exit", floor: 1, x: 4, y: 14.5, yaw: 180, pitch: 0, extra: "&area=offices&exitseed=7&exitnear=1" },
  { name: "offices_well_up", floor: 1, x: 44, y: -0.9, yaw: 180, pitch: 40, extra: "&area=offices" },
  // close up where flicker showed before (coplanar faces): a doorway's foot (casing, skirting, threshold) and a corner post
  { name: "offices_doorway_foot", floor: 1, x: 9.0, y: 9.2, yaw: 208, pitch: -35, extra: "&area=offices&flash=1" },
  { name: "offices_corner", floor: 1, x: 14.5, y: 6.5, yaw: 315, pitch: -12, extra: "&area=offices&flash=1" },
  { name: "atrium_floor2", floor: 2, x: 48, y: 100, yaw: 270, pitch: 0 },
  // lit up (ambient) to judge shapes, not the night look
  { name: "bridge_from_floor3", floor: 3, x: 48.5, y: 126, yaw: 320, pitch: -28, extra: "&ambient=30&fov=80" },
  { name: "bridge_from_ground", floor: 1, x: 73, y: 125, yaw: 25, pitch: 32, extra: "&ambient=30&fov=80" },
  { name: "bridge_hood_close", floor: 3, x: 49, y: 131, yaw: 300, pitch: -22, extra: "&ambient=30&fov=70" },
  { name: "north_hall_f3", floor: 3, x: 48, y: 162, yaw: 90, pitch: 8, extra: "&ambient=30&fov=80" },
  { name: "bridge_strip_f3", floor: 3, x: 52.2, y: 146, yaw: 180, pitch: -8, extra: "&ambient=30&fov=80" },
  { name: "bridge_strip_f3_east", floor: 3, x: 76.8, y: 138, yaw: 0, pitch: -8, extra: "&ambient=30&fov=80" },
  { name: "bridge_deck", floor: 2, x: 48.5, y: 138, yaw: 270, pitch: 5, extra: "&ambient=30&fov=80" },
  // the night's baked light (night-light.ts, scripts/build-light.mts) at the game's own night levels: the sky's glow down
  // through Atrium A and B with the balconies' and kiosks' shadows, the street's through the shutters into the food court
  // and the lobby; each also as `_off` (?nightlight=0) to compare. Then the flashlight's shadow (torch-shadow.ts) close up.
  ...[
    { name: "nl_atrium_a", floor: 1, x: 64.5, y: 103.5, yaw: 180, pitch: -6 },
    { name: "nl_atrium_a_floor2", floor: 2, x: 77, y: 100, yaw: 135, pitch: -28 },
    { name: "nl_atrium_b", floor: 1, x: 75.5, y: 125.5, yaw: 55, pitch: 2 },
    { name: "nl_foodcourt", floor: 2, x: 64, y: 34, yaw: 175, pitch: -8 },
    { name: "nl_lobby", floor: 1, x: 70, y: 26, yaw: 190, pitch: -6 },
  ].flatMap((v) => [
    { ...v, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&fov=80" },
    { ...v, name: `${v.name}_off`, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&fov=80&nightlight=0" },
  ]),
  ...[
    { name: "torch_kiosks", floor: 1, x: 61.5, y: 101.0, yaw: 25, pitch: -12 },
    { name: "torch_tables", floor: 2, x: 62, y: 30, yaw: 200, pitch: -22 },
    { name: "torch_hall", floor: 1, x: 40, y: 100, yaw: 0, pitch: -8 },
  ].flatMap((v) => [
    { ...v, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&fov=75" },
    { ...v, name: `${v.name}_off`, extra: "&girl=off&watchers=off&shadow=off&guard=off&noise=off&screens=off&flash=1&fov=75&torchshadow=0&torchheld=0" },
  ]),
];

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".glb": "model/gltf-binary", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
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
const port = (server.address() as { port: number }).port;

// One Chrome, driven over the DevTools protocol (Node's built-in WebSocket). Each view: navigate, then run 15 s of
// virtual time (it stands still while files download and while the page works, so the shot is taken the same time
// after loading every run), then capture. Async throughout: the server above lives in this process and has to answer
// Chrome while it waits.
const PORT = 9300 + Math.floor(Math.random() * 400);
const BUDGET = parseInt(process.env.BUDGET ?? "15000", 10) || 15000; // virtual ms before the capture (BUDGET=3000: sooner)
const chrome = spawn(CHROME, ["--headless=new", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--window-size=1280,720", `--remote-debugging-port=${PORT}`, "about:blank"], { stdio: "ignore" });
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
const pending = new Map<number, (result: Record<string, unknown>) => void>();
const expired = new Set<string>(); // sessions whose virtual time ran out
socket.onmessage = (m) => {
  const msg = JSON.parse(String(m.data)) as { id?: number; method?: string; sessionId?: string; result?: Record<string, unknown> };
  if (msg.id !== undefined) {
    pending.get(msg.id)?.(msg.result ?? {});
    pending.delete(msg.id);
  }
  if (msg.method === "Emulation.virtualTimeBudgetExpired" && msg.sessionId) expired.add(msg.sessionId);
  // LOGS=1: the page's console warnings and errors, and uncaught exceptions (for finding why a view looks wrong)
  if (process.env.LOGS && (msg.method === "Runtime.consoleAPICalled" || msg.method === "Runtime.exceptionThrown")) {
    const p = (msg as { params?: { type?: string; args?: { value?: unknown; description?: string }[]; exceptionDetails?: { text?: string; exception?: { description?: string } } } }).params;
    if (msg.method === "Runtime.exceptionThrown") console.log("  page exception:", p?.exceptionDetails?.exception?.description ?? p?.exceptionDetails?.text);
    else if (p?.type === "error" || p?.type === "warning") console.log(`  page ${p.type}:`, (p.args ?? []).map((a) => a.value ?? a.description).join(" "));
  }
};
function send(method: string, params: object = {}, session?: string): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, resolve);
    socket.send(JSON.stringify({ id, method, params, sessionId: session }));
  });
}

mkdirSync(SHOTS, { recursive: true });
const only = process.env.ONLY?.split(","); // e.g. ONLY=ao_hall,chair_closeup: just those views
for (const v of VIEWS) {
  if (only && !only.includes(v.name)) continue;
  // quality pinned: headless Chrome has a software renderer, which the automatic preset would put on low.
  // precompile=sync: see the warm-up in runtime.ts (virtual time and a parallel compile do not mix).
  const url = `http://127.0.0.1:${port}/?hud=off&precompile=sync&floor=${v.floor}&x=${v.x}&y=${v.y}&yaw=${v.yaw}&pitch=${v.pitch}${v.extra?.includes("quality=") ? "" : "&quality=high"}${v.extra ?? ""}`;
  const file = `${SHOTS}/${v.name}.png`;
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = (await send("Target.attachToTarget", { targetId, flatten: true })) as { sessionId: string };
  await send("Page.enable", {}, sessionId);
  // No createImageBitmap: under virtual time its decode never finishes once no file is downloading (it is not a fetch,
  // so time races past it), and a kit piece with a picture (the cinema posters) would hold the loading screen forever.
  // Without it GLTFLoader reads textures through <img> elements, whose loads virtual time waits for. Real browsers are fine.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(window, 'createImageBitmap', { value: undefined, configurable: true });" }, sessionId);
  if (process.env.LOGS) await send("Runtime.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }, sessionId);
  const navigating = send("Page.navigate", { url }, sessionId);
  await send("Emulation.setVirtualTimePolicy", { policy: "pauseIfNetworkFetchesPending", budget: BUDGET }, sessionId); // after navigating: set before, it runs out on the blank page
  await navigating;
  const started = Date.now();
  while (!expired.has(sessionId) && Date.now() - started < 180_000) await new Promise((r) => setTimeout(r, 100));
  const ok = expired.has(sessionId);
  if (ok) writeFileSync(file, Buffer.from(((await send("Page.captureScreenshot", { format: "png" }, sessionId)) as { data: string }).data, "base64"));
  await send("Target.closeTarget", { targetId });
  console.log(`${ok ? "ok  " : "FAIL"} ${file}`);
  if (!ok) process.exitCode = 1;
}
chrome.kill();
socket.close();
server.close();
