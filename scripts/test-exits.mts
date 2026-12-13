// Exits test: where the main doors are seen from, how exits fade with sanity, and the garage's way out (src/engine/exits.ts).
// Run: npm run test:exits   (the placement check needs npm run assets)
import { existsSync, readFileSync } from "node:fs";
import { EXIT_MIN, LOBBY_ARRIVAL, MAIN_DOORS, atMainDoors, exitVisibility, seesMainDoors } from "../src/engine/exits.ts";
import { NavGrid, type NavData } from "../src/engine/nav.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const south = -Math.PI / 2;

check("the doors are seen from the south railing of atrium A on floor 2, looking south", seesMainDoors(1, 64.5, 50.5, south));
check("and on floor 3", seesMainDoors(2, 64.5, 50.5, south + 0.3));
check("not from floor 1", !seesMainDoors(0, 64.5, 50.5, south));
check("not looking away", !seesMainDoors(1, 64.5, 50.5, Math.PI / 2));
check("not from outside the atrium", !seesMainDoors(1, 20, 50.5, south));
check("not looking sideways", !seesMainDoors(1, 64.5, 50.5, 0));

check("at the doors", atMainDoors(MAIN_DOORS[0].x, MAIN_DOORS[0].y + 1) && atMainDoors(MAIN_DOORS[1].x - 1, MAIN_DOORS[1].y));
check("not far from them", !atMainDoors(72, 28));

check("exits are fully visible at good sanity", exitVisibility(1) === 1 && exitVisibility(0.6) === 1);
check("and fade away as sanity falls", exitVisibility(0.35) > 0.4 && exitVisibility(0.35) < 0.6 && exitVisibility(0.1) === 0 && exitVisibility(0) === 0);
check("below the minimum they cannot be used", exitVisibility(0.15) < EXIT_MIN && exitVisibility(0.3) > EXIT_MIN);

if (existsSync("public/models/nav.json")) {
  const nav = NavGrid.fromData(JSON.parse(readFileSync("public/models/nav.json", "utf8")) as NavData);
  check("the lobby arrival spot is open floor", nav.walkable(0, LOBBY_ARRIVAL.x, LOBBY_ARRIVAL.y));
  check("it is within walking distance of the doors", nav.findPath(0, LOBBY_ARRIVAL.x, LOBBY_ARRIVAL.y, MAIN_DOORS[0].x + 0.5, MAIN_DOORS[0].y + 1.5) !== null);
  check("the railing has open floor on floors 2 and 3 where the doors are seen from", nav.walkable(1, 64.5, 50.5) && nav.walkable(2, 64.5, 50.5));
}

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
