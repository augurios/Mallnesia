

export const PLANS = "docs/floorplans";
export const OUT = "public/models/mall_blockout.glb";

export const CELL = 0.5;
export const NX = 300; // 150 m
export const NY = 420; // 210 m
export const FLOOR_H = 5;
export const CEIL_H = 3.5;
/** The food courts' ceiling is higher (food court photo): their discs hang from it. Where it meets a lower ceiling
 *  (the balcony, the halls) a soffit steps down. */
export const FOODCOURT_CEIL_H = 4.2;
/** Rooms with a ceiling higher than CEIL_H: the food courts, and the cinema concourse, whose food stand stands on a
 *  0.45 m stage (src/engine/stage.ts) and would otherwise reach the ceiling. */
export const HIGH_CEIL: Record<string, number> = { foodcourt: FOODCOURT_CEIL_H, cinema_lobby: 4.2, cinema_hall: 4.2 };
export const ceilFor = (kind: string) => HIGH_CEIL[kind] ?? CEIL_H;
export const RAIL_H = 1.1;
// Meshes the player collides with (walls, glass, rails, stairs and their steel and columns). Keep in sync with src/engine/runtime.ts.
export const COLLIDERS = ["walls", "wall_orange", "bath_tile", "glass", "rails", "stairs", "elev", "column", "steel", "planter", "barrier", "esc_clad", "stair_band"];

export type Box = { id: string; kind: string; x0: number; x1: number; y0: number; y1: number };
export type Poly = { id: string; kind: string; points: [number, number][] };
export type Plan = { boxes: Box[]; polygons: Poly[] };

// Not "balcony": the food court's balcony (floors 2 and 3) is outside, behind the south front's shutters (closed at night,
// src/engine/shutters-geom.ts), and so not built.
export const WALKABLE = new Set(["hall", "office", "closet", "foodcourt", "bath", "restroom", "secret", "garage", "cinema_lobby", "cinema_hall", "restaurant_open", "bridge"]);
export const SOLID = new Set([
  "shop", "restaurant", "cinema", "kiosk", "elevator", "escalator", "intermittent", "machines", "stairs", "wall",
]);

// Cell classes
export const EMPTY = 0;
export const WALK = 1;
export const SOLIDC = 2;
export const HOLE = 3;
