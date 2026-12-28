// Builds the blockout GLB of the mall from docs/floorplans/floor{1,2,3}_plan.json.
// Run: npm run blockout   (writes public/models/mall_blockout.glb)
//
// Plan coordinates are meters, x east, y north. In the GLB: x = plan x, z = -plan y, y up.
// Method: rasterize each floor onto a 0.5 m grid, classify cells (walkable / solid / hole),
// then emit floor, ceiling and wall quads along the borders, merging runs of equal edges.
//
// The work is split by what a part is (see scripts/blockout/):
//   config   constants, cell classes, plan types      palette  materials (colors, roughness)
//   grid     plans, rasterizing, cell lookups         shell    floors, ceilings, walls
//   geo      geometry accumulator and primitives      towers   stair towers, gardens, elevator piers
//   walls    edge runs merged into wall quads         doors    the secret-hallway doors
//   check    spawn check, reachability debug image    write    chunking, meshopt, GLB output
//   ao       baked ambient occlusion map (ao.png)    stage    the cinema food stand's stage
//   pit      the sunken garden by the south tower    rail     glass rails with stainless handrails
//   escalators  the escalator pairs between the atriums (static parts; the steps move in src/engine)
//   fcstair  the food court stairs (floors 2 to 3) and the opening round them in floor 3
//   diag     the south-west's 45-degree walls built straight, its diagonal halls floored exactly, the side exit
//   roof     the glazed pyramids over the atriums and the white soffit over the floor 3 halls
//   shutters the south front's roll-down shutters: bulkhead, posts, guides, sill (the curtains are drawn by the game)
import { buildShell } from "./blockout/shell.mts";
import { buildDiag } from "./blockout/diag.mts";
import { buildRoof } from "./blockout/roof.mts";
import { paintGrid } from "./blockout/paint.mts";
import { buildTowers, buildElevatorPiers } from "./blockout/towers.mts";
import { buildEscalators } from "./blockout/escalators.mts";
import { checkSpawns, debugReachability } from "./blockout/check.mts";
import { buildBridge } from "./blockout/bridge.mts";
import { buildPit } from "./blockout/pit.mts";
import { buildStage } from "./blockout/stage.mts";
import { buildWell } from "./blockout/fcstair.mts";
import { buildDoors } from "./blockout/doors.mts";
import { buildShutters } from "./blockout/shutters.mts";
import { bakeAO } from "./blockout/ao.mts";
import { writeGlb } from "./blockout/write.mts";

// The order matters: it is the order of the triangles in the file.
paintGrid();
buildShell();
buildDiag();
buildRoof();
buildTowers();
buildElevatorPiers();
buildEscalators();
buildPit();
buildBridge();
buildStage();
buildWell();
buildShutters();
checkSpawns();
debugReachability();
const doorNodes = buildDoors();
await writeGlb(doorNodes);
bakeAO(); // a separate file next to the GLB: the floors and ceilings sample it by world position
