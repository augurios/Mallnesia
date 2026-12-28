import { paintTowers } from "./towers.mts";
import { paintBridge } from "./bridge.mts";
import { paintPit } from "./pit.mts";
import { paintEscalators } from "./escalators.mts";
import { paintWell } from "./fcstair.mts";
import { paintDiag } from "./diag.mts";

/**
 * Everything that changes the floor grid after the plans are rasterized (the stair zones, the bridge arc, the escalators,
 * the cells the south-west's straight diagonal walls cut through).
 * The builder, the props builder and the walk test all call this, so they all see the grid the mall is built from.
 * Add new painting steps here, not in the callers.
 */
export function paintGrid() {
  paintTowers();
  paintBridge();
  paintPit();
  paintEscalators();
  paintWell();
  paintDiag();
}
