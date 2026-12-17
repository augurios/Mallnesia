// The parked cars of the garage: their kinds and sizes, shared by the generator (garage-gen.ts: stalls and collision),
// the kit pieces that model them (scripts/kit/cars.mts: car_<type>.glb, modeled in scripts/cars/build_cars.py, which
// prints the plate places below) and the view that places them
// (garage-view.ts: paint colours, number plates). No DOM and no Three.js.
//
// The kinds follow the cars in the reference photos (reference/photos/garage_*.jpg): a small hatchback, a compact
// sedan, a compact crossover, a big old 4x4, an old compact pickup with a pipe rack on its bed, and the recurring
// minivan (generic, never the cartoon's van). Plan and kit frames: the nose points along +x, y is up.

export type CarType = "hatch" | "sedan" | "suv" | "4x4" | "pickup" | "van";

export interface CarSize {
  /** Overall length (along the nose), width (mirrors folded in) and height (m). */
  l: number;
  w: number;
  h: number;
  /** Where the number plates hang, in the car's own frame: x along the nose (the plate's face), y its centre height. */
  plateFront: { x: number; y: number };
  plateRear: { x: number; y: number };
}

export const CAR_TYPES: Record<CarType, CarSize> = {
  hatch: { l: 3.6, w: 1.6, h: 1.49, plateFront: { x: 1.807, y: 0.4 }, plateRear: { x: -1.807, y: 0.5 } },
  sedan: { l: 4.38, w: 1.71, h: 1.46, plateFront: { x: 2.197, y: 0.42 }, plateRear: { x: -2.197, y: 0.6 } },
  suv: { l: 4.2, w: 1.76, h: 1.62, plateFront: { x: 2.107, y: 0.5 }, plateRear: { x: -2.107, y: 0.64 } },
  "4x4": { l: 4.75, w: 1.86, h: 1.85, plateFront: { x: 2.307, y: 0.62 }, plateRear: { x: -2.207, y: 0.62 } },
  pickup: { l: 4.5, w: 1.67, h: 1.62, plateFront: { x: 2.337, y: 0.51 }, plateRear: { x: -2.337, y: 0.51 } },
  van: { l: 4.7, w: 1.84, h: 1.82, plateFront: { x: 2.357, y: 0.48 }, plateRear: { x: -2.35, y: 0.62 } },
};

/** How often each kind is parked (the van is placed on its own, along the guided path). */
export const CAR_MIX: [CarType, number][] = [
  ["hatch", 0.24],
  ["sedan", 0.26],
  ["suv", 0.27],
  ["4x4", 0.13],
  ["pickup", 0.1],
];

/** Paint colours (sRGB), as parked in the photos: silver, navy, charcoal, champagne, white, wine, blue, grey, bottle green. */
export const CAR_PAINT = [0x8b8e92, 0x1b2740, 0x1d1e21, 0x9c907b, 0xcfcfca, 0x561a1d, 0x22418a, 0x55595e, 0x2c3a31];
/** The recurring minivan's faded green: always the same, so it is recognised when it comes round again. */
export const VAN_PAINT = 0x5f7a6c;
