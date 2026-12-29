// The night's baked light (scripts/build-light.mts writes it, materials.ts draws it): the glow of the night sky through
// the two atrium pyramids' glazing and the street's light through the south front's shutters, with the shadows of
// everything in the way (balconies, the roof's steel, columns, kiosks, tables, chairs). Pure numbers, shared by the
// bake and the game: no DOM, no three.js.
//
// One map in plan space over the part of the mall either light reaches (the box below; the rest of the mall gets none),
// RES texels a metre. Per texel, what share of an upward-facing point a few centimetres over the floor's sky sees is
// the pyramids' glass (R) and the shutters (G), cosine-weighted, by ray tracing; B is unused. Stored as the square
// root (finer steps in the dark), one tile per floor and per layer:
//   layer 0 (left)   every shadow, the kit pieces' included: what the floors get;
//   layer 1 (right)  the blockout's shadows only: what the kit pieces themselves and the walls get (a table's top must
//                    not be dark with the shadow it casts on the floor under it).
// Image row f * H * RES + plan row (floor 1 first, the texture loaded with flipY off).

export const NIGHT_LIGHT = {
  PATH: "public/models/light.png",
  URL: "./models/light.png",
  /** Texels a metre. */
  RES: 4,
  /** The box the map covers (plan metres): everything the light reaches with any strength (`npm run light` warns if
   *  it finds light at the box's edge). */
  X0: 12,
  Y0: -2,
  W: 86,
  H: 170,
  FLOORS: 3,
  FLOOR_H: 5,
  /** The height over the floor the bake looks from (m). */
  RECEIVER: 0.05,
} as const;

/** The map's size in texels. */
export const LIGHT_TEX = { w: 2 * NIGHT_LIGHT.W * NIGHT_LIGHT.RES, h: NIGHT_LIGHT.FLOORS * NIGHT_LIGHT.H * NIGHT_LIGHT.RES } as const;

/** How the game draws it (linear colour times the stored share; my numbers, for Augusto to judge). The sky's glow is the
 *  art doc's cool grey-blue (#3a4658), the street's the shutters' sodium orange. */
export const NIGHT_LIGHT_LOOK = {
  sky: [0.16, 0.2, 0.3] as const,
  street: [0.42, 0.24, 0.09] as const,
  /** Walls and other upright faces get this much of what the floor in front of them gets, ceilings and other
   *  downward faces this much (a little bounced back up). */
  upright: 0.55,
  down: 0.12,
} as const;
