// The elevators' shapes and places, shared by the kit pieces (scripts/kit/pieces.mts: the landings, the leaves, the car),
// the blockout (scripts/blockout/shell.mts: the doorways cut in the shafts) and the game (elevators.ts, elevators-view.ts).
// No DOM and no Three.js.
//
// Everything is in a landing's own frame, the frame of the `elevator_landing` piece: x out of the shaft toward the
// hall (the landing's face at +EL.hx, the shaft wall just behind -EL.hx), y up from the floor, z along the wall. The
// car stands behind the doors, in -x.

/** The landing: cladding, door, frame and the leaves' plane. */
export const EL = {
  hx: 0.08, // half the depth: the cladding stands 16 cm out from the shaft wall (deeper and it would crowd the atrium railing beside it)
  hz: 2.25, // half the bay: a quarter of the towers' 9 m elevator wall (one bay per shaft)
  top: 3.47,
  door: 0.55, // half the clear opening (1.1 m)
  doorH: 2.2,
  frame: 0.1, // the frame's face width round the opening
  /** The leaves' front face: just behind the shaft wall's plane (-0.085), so they slide away behind the frame and the wall. */
  leaf: -0.09,
  leafT: 0.03,
};

/** The car, behind the leaves. Inside faces: the front return's at x0, the back wall's at x1, the sides at ±hz. */
export const CAR = {
  front: -0.14, // the hall side of the car's front return (the leaves run between it and the shaft wall)
  x0: -0.2,
  x1: -1.7,
  hz: 0.95,
  h: 2.4, // floor to ceiling inside
  roof: 2.46,
  wall: 0.05, // the walls' thickness behind the inside face
  floor: 0.012, // the rubber floor's top, just over the shaft's floor slab (y 0)
};

/** The car operating panel: on the inside face of the front return, right of the door seen from inside. */
export const COP = { x: CAR.x0, z: 0.75, y0: 0.82, y1: 1.62, hz: 0.11 };

export type CarButton = "1" | "2" | "3" | "4" | "S" | "open" | "close" | "alarm";
/** The car's buttons: their centres (on the panel's face) and radius. */
export const CAR_BUTTONS: { id: CarButton; y: number; z: number; r: number }[] = [
  { id: "alarm", y: 1.53, z: COP.z, r: 0.024 },
  { id: "4", y: 1.43, z: COP.z, r: 0.022 },
  { id: "3", y: 1.33, z: COP.z, r: 0.022 },
  { id: "2", y: 1.23, z: COP.z, r: 0.022 },
  { id: "1", y: 1.13, z: COP.z, r: 0.022 },
  { id: "S", y: 1.03, z: COP.z, r: 0.022 },
  { id: "open", y: 0.93, z: COP.z - 0.045, r: 0.02 },
  { id: "close", y: 0.93, z: COP.z + 0.045, r: 0.02 },
];
/** The panel plate's face (the buttons' rings stand on it), x in the landing's frame: the plate stands 9 mm proud of the return's 16 mm panelling. */
export const COP_FACE = COP.x - 0.025;

/** The landing's call panel (hall side): its up button's centre. */
export const CALL = { x: EL.hx + 0.006, y: 1.18, z: EL.door + EL.frame + 0.32 };
/** The indicator over the landing's door (hall side), and the one over the car's door inside. */
export const LANDING_INDICATOR = { x: EL.hx + 0.039, y: 2.46, w: 0.4, h: 0.15 }; // under the garage's 2.7 m ceiling too
export const CAR_INDICATOR = { x: CAR.x0 - 0.009, y: 2.305, w: 0.22, h: 0.085 };

/** A landing: where its piece stands (plan meters: y is the plan's, north up) and its turn (three.js yaw, the props' own). */
export interface LandingPlace {
  x: number;
  y: number;
  yaw: number;
}

/**
 * The mall's elevator shafts: the two pairs in the towers (docs/floorplans: `a_elevators`, `b_elevators`, x 63 to 72),
 * one landing per shaft and floor, the same on every floor. Tower A's (south) open onto the south hall, tower B's
 * (north) onto the north hall. These are the landings the "fronts" rule in docs/floorplans/props.json places
 * (scripts/test-elevators.mts checks that they agree with public/models/props.json).
 */
export const SHAFTS: (LandingPlace & { id: string; tower: "a" | "b" })[] = [
  { id: "a_w", tower: "a", x: 65.25, y: 50.915, yaw: -Math.PI / 2 },
  { id: "a_e", tower: "a", x: 69.75, y: 50.915, yaw: -Math.PI / 2 },
  { id: "b_w", tower: "b", x: 65.25, y: 159.085, yaw: Math.PI / 2 },
  { id: "b_e", tower: "b", x: 69.75, y: 159.085, yaw: Math.PI / 2 },
];
/** The shafts' wall lines (plan y) and the doorway cut in each (plan x, half its width): the blockout opens them. */
export const SHAFT_WALLS = { a: 51, b: 159 };
export const SHAFT_HOLE = 0.75;
/**
 * The doorway a dock (the office level's, a garage's: elevators.ts `dock`) cuts in its wall: as wide as the car and up to
 * just over its roof, so the wall never shows inside it, however thick (the landing's cladding covers the rest outside).
 */
export const DOCK_HOLE = { half: CAR.hz + CAR.wall + 0.02, top: CAR.roof + 0.04 };

/** A point in a landing's frame (lx out toward the hall, lz along the wall) to plan meters. */
export function toPlan(p: LandingPlace, lx: number, lz: number): [number, number] {
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  // three.js: world x = lx cos + lz sin, world z = -lx sin + lz cos; plan y = -world z
  return [p.x + lx * c + lz * s, p.y + lx * s - lz * c];
}
/** A plan point to a landing's frame: [lx, lz]. */
export function toLocal(p: LandingPlace, x: number, y: number): [number, number] {
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  const dx = x - p.x;
  const dy = y - p.y;
  return [dx * c + dy * s, dx * s - dy * c];
}
/** A plan heading (radians, 0 = +x, counter-clockwise) to the landing's frame, and back. */
export const headingToLocal = (p: LandingPlace, h: number) => h - p.yaw;
export const headingToPlan = (p: LandingPlace, h: number) => h + p.yaw;
