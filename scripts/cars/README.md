# The garage's cars

`scripts/cars/models/car_<type>.glb` (hatch, sedan, suv, 4x4, pickup, van) are modeled by script in Blender
(`build_cars.py`, run by `build.sh`) and **committed**: they need Blender, so they are not part of `npm run assets`.
Rebuild them only when the cars change, then run `npm run props` (or
`ONLY=car_hatch,car_sedan,car_suv,car_4x4,car_pickup,car_van npm run props`), which reads them as kit pieces
(`scripts/kit/cars.mts`), bakes their wear and writes `public/models/kit/car_<type>.glb`.

```sh
scripts/cars/build.sh                          # all six (Blender 4.2+ on the PATH; no add-ons)
ONLY=sedan,van scripts/cars/build.sh           # some of them
PREVIEW=/tmp/cars scripts/cars/build.sh        # also four Workbench renders of each car, to check the look
```

## Sources

All our own: no downloaded models, textures or brands. The six kinds follow the cars in the garage photos
(`reference/photos/garage_*.jpg`), kept generic: no badges, no real model's face. The minivan is the recurring
landmark and is never the cartoon's van. (Poly Haven has no ordinary cars, and the CC0 car packs found are stylized or
toy-like.)

## How a car is made

- **Body:** the side, top and front silhouettes (`SPECS`: corner points with fillet radii) are extruded and
  intersected, then bevelled. This gives flat panels and crisp feature lines instead of a blob. Non-boxy types get
  tumblehome (the sides swell to the shoulder).
- **Cuts** (exact booleans, cut faces take the cutter's material):
  - a hollow cabin;
  - the windscreen, back window and side windows (their reveals are the black seals);
  - the wheel wells;
  - door, hood, trunk and hatch shut lines.
- **Glass:** the body's own surface inside each opening, set 7 mm in.
- **Skins** lifted a few millimetres off the body's surface: lamps, grille, intakes, bumper strips, valances, body-side
  mouldings, cladding, flares, the blacked-out B pillar and the fuel flap.
- **Placed parts:** mirrors and handles (on the surface, found by ray cast), wipers, plate frames, rails, the pickup's
  pipe rack, the 4x4's step and spare wheel, the exhaust.
- **Interior:** seats, dashboard, console, steering wheel on the left, rear-view mirror.
- **Wheels:** closed solids (tyre, rim barrel, a dished face with real openings between the spokes, and a dark brake
  disc behind, so nothing shows through), plus nuts.
- **Far version:** the exterior decimated to about 22% (glass and lamps kept as they are, no interior). It is drawn
  as is (`far` in `scripts/kit/pieces.mts`, not re-simplified).

The script prints each car's triangle counts and its plate places, which `src/engine/garage-cars.ts` (`CAR_TYPES`)
must match.
