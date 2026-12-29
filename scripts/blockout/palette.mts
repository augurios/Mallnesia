/** sRGB hex to the linear factors glTF expects. */
export const hex = (h: string, alpha = 1): [number, number, number, number] => {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const n = parseInt(h.slice(1), 16);
  return [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255), alpha];
};

// Base colors are the surfaces' own colors from docs/art_style_reference.md (muted, as photographed), not
// the night: darkness comes from the lighting. Surface detail (tiles, plaster, panels) is added at run time
// by src/engine/materials.ts, keyed by these material names.
// `glow`: an emissive color (linear), for the few things that give light of their own at night (standby LEDs).
export const MATERIALS: Record<string, { color: [number, number, number, number]; rough: number; blend?: boolean; double?: boolean; glow?: [number, number, number] }> = {
  // Floors and ceilings are drawn on both sides (their back is the slab seen from the other floor).
  floors: { color: hex("#b4b1a8"), rough: 0.3, double: true }, // glossy off-white porcelain
  floor_atrium: { color: hex("#aaa79e"), rough: 0.3, double: true },
  floor_diag: { color: hex("#b4b1a8"), rough: 0.3, double: true }, // the floors' porcelain, laid square to the diagonal hall (diag.mts)
  floor_bath: { color: hex("#7f8a88"), rough: 0.35, double: true },
  floor_garage: { color: hex("#817c77"), rough: 0.95, double: true }, // patched concrete
  // the cinema food stand's stage (scripts/blockout/stage.mts): black granite platform, white porcelain steps
  floor_granite: { color: hex("#1f2023"), rough: 0.12 },
  floor_step: { color: hex("#c3c1ba"), rough: 0.25 },
  stage_riser: { color: hex("#c3c1ba"), rough: 0.3 },
  stage_strip: { color: hex("#151516"), rough: 0.85 }, // the black anti-slip strips
  // the food court stairs (scripts/blockout/fcstair.mts; photo stairs_southern-to-foodcourt): the same white porcelain
  // treads and black strips as the stage, tiled risers, and a taupe painted band on the curbs and the landing's edge
  fc_riser: { color: hex("#c3c1ba"), rough: 0.3 },
  stair_band: { color: hex("#6e645d"), rough: 0.75 },
  ceilings: { color: hex("#9a9890"), rough: 0.9, double: true },
  ceiling_diag: { color: hex("#9a9890"), rough: 0.9, double: true }, // the ceilings' grid, square to the diagonal hall (diag.mts)
  ceiling_smooth: { color: hex("#a8a397"), rough: 0.9, double: true }, // the food courts: smooth painted ceiling
  slab: { color: hex("#a8a59c"), rough: 0.92 }, // the edge band of a floor structure, plaster like the walls
  // the atrium roofs (scripts/blockout/roof.mts; photos atrium_roof-truss-ceiling, atrium_upper-floors-from-center-*)
  roof: { color: hex("#9a9b97"), rough: 0.6 }, // the light grey painted steel: rafters, purlins, glazing bars, the hub, the eave trusses
  roof_plate: { color: hex("#9a9b97"), rough: 0.6, double: true }, // the scalloped plates between the rafters at the hub (thin)
  // the glazing's grey translucent panels, with the night sky's faint city glow coming through them
  roof_glass: { color: hex("#6f7779"), rough: 0.5, glow: [0.022, 0.025, 0.035] },
  soffit: { color: hex("#a8a59c"), rough: 0.92 }, // the white plaster soffit sloping up from the floor 3 halls to the glazing
  lamp_trim: { color: hex("#3a3a3c"), rough: 0.6 }, // the slot lights' recessed trim
  walls: { color: hex("#a8a59c"), rough: 0.92 },
  falsewall: { color: hex("#a8a59c"), rough: 0.92 }, // the false wall into the office level: the walls' plaster, but no collider (src/engine/false-wall.ts)
  wall_orange: { color: hex("#c4561c"), rough: 0.85 }, // the cinema's concourse and hallways: painted the stand's orange (cin_orange) // near-white plaster, slightly warm
  glass: { color: [0.5, 0.65, 0.8, 0.22], rough: 0.05, blend: true },
  rails: { color: [0.5, 0.65, 0.8, 0.28], rough: 0.05, blend: true },
  stairs: { color: hex("#aca8a3"), rough: 0.7 },
  steel: { color: hex("#1d1d21"), rough: 0.45 },
  chrome: { color: hex("#a4a7ac"), rough: 0.22 }, // stainless handrails and posts
  // the garage's parked cars (scripts/kit/cars.mts): the paint is tinted per car by the game (garage-view.ts), so its
  // colour here is only what the piece viewer shows
  car_paint: { color: hex("#9a9da1"), rough: 0.3 },
  car_glass: { color: hex("#0b0e11"), rough: 0.06 }, // tinted glass at night: black, only the flashlight's glint
  car_trim: { color: hex("#151617"), rough: 0.72 }, // black plastic, rubber seals, tyres
  car_metal: { color: hex("#a9acb1"), rough: 0.26 }, // chrome, alloy rims, the lamps' reflectors
  car_lamp: { color: hex("#5c0a0b"), rough: 0.16 }, // red lenses
  car_interior: { color: hex("#25231f"), rough: 0.85 }, // seats, dashboard and door cards, seen through the glass
  barrier: { color: [1, 1, 1, 0], rough: 1, blend: true }, // never drawn: the runtime hides it, but it still collides
  fascia: { color: hex("#5b565a"), rough: 0.7 },
  lamp: { color: hex("#c9c9c2"), rough: 0.6 },
  sphere: { color: hex("#7d6a52"), rough: 0.95 }, // cork-brown balls on the bridge columns
  column: { color: hex("#656363"), rough: 0.6 }, // painted mid-grey
  elev: { color: hex("#1b1a1a"), rough: 0.2 }, // black glass shafts
  garden: { color: hex("#3c5b34"), rough: 0.8, double: true }, // leaves are one-sided ribbons
  garden_dark: { color: hex("#223f27"), rough: 0.8, double: true },
  stone: { color: hex("#555759"), rough: 0.9 }, // boulders
  planter: { color: hex("#8d887e"), rough: 0.85 }, // concrete planters
  laminate: { color: hex("#d9d6cd"), rough: 0.4 }, // white table tops
  plastic: { color: hex("#c3281e"), rough: 0.3, double: true }, // red molded chair shells (one-sided surface)
  vinyl: { color: hex("#a5231d"), rough: 0.45 }, // red padded benches
  chair_leg: { color: hex("#8f918a"), rough: 0.5 }, // painted grey tube legs
  gravel: { color: hex("#837d72"), rough: 0.9 }, // river-stone beds (pattern added in materials.ts)
  // the garden pit in front of the south tower (scripts/blockout/pit.mts; photos AtriumGarden1/2)
  pit_tile: { color: hex("#a39c8f"), rough: 0.6 }, // beige stone tiles on its walls and terraces
  water: { color: [0.32, 0.4, 0.42, 0.45], rough: 0.04, blend: true }, // the cascades' sheets and the basins
  trunk: { color: hex("#6a6155"), rough: 0.9 }, // palm trunks
  // shop fronts (scripts/kit/pieces.mts)
  shop_paint: { color: hex("#8e8a84"), rough: 0.6 }, // painted pilasters and bulkhead
  alu: { color: hex("#9a9da0"), rough: 0.35 }, // anodised aluminium frames
  kick: { color: hex("#8c2b22"), rough: 0.5 }, // red painted kick plates, as in the hall photo
  sign: { color: hex("#d2cec3"), rough: 0.3 }, // the acrylic face of an unlit sign box, display forms
  interior: { color: hex("#0c0c0d"), rough: 0.95 }, // the dark of a closed shop behind its glass
  shop_glass: { color: [0.32, 0.38, 0.42, 0.1], rough: 0.12, blend: true }, // clearer than the outside glass, so the display shows
  // elevator landings (scripts/kit/pieces.mts)
  granite: { color: hex("#2a2b2e"), rough: 0.12 }, // polished black granite cladding, as in the elevator bank photo
  brushed: { color: hex("#9b9a96"), rough: 0.3 }, // brushed stainless doors, frames and plates
  display: { color: hex("#060607"), rough: 0.08 }, // dark glass: an unlit floor indicator, a TV screen that is off
  // the elevator cars and the garage's and office tower's landings (elevator_car, elevator_landing_* in scripts/kit/pieces.mts)
  car_rubber: { color: hex("#1e1e1f"), rough: 0.75 }, // the cars' studded rubber floor
  car_light: { color: hex("#d8d4c4"), rough: 0.4, glow: [1.6, 1.45, 1.1] }, // the car's ceiling diffuser: lit all night
  elev_block: { color: hex("#8f8c86"), rough: 0.85 }, // the garage lobby's painted block wall
  elev_grey: { color: hex("#45484b"), rough: 0.5 }, // the garage's dark grey painted elevator doors and frame
  office_white: { color: hex("#c9c7c0"), rough: 0.85 }, // the office tower's white plaster
  tile_white: { color: hex("#c8c6c0"), rough: 0.3 }, // the garage lobby's checkerboard
  tile_grey: { color: hex("#5d5f61"), rough: 0.3 },
  // wall TVs
  tv_plastic: { color: hex("#151517"), rough: 0.45 }, // black molded TV housing
  mount: { color: hex("#1a1a1d"), rough: 0.5 }, // black powder-coated TV mount (thin parts: the painted chips would cover them)
  // the cinema food stand (reference/other photos/cinema-food-stand-*)
  kiosk_blue: { color: hex("#1d63c9"), rough: 0.3 }, // the ticket kiosk: glossy blue paint
  kiosk_sky: { color: hex("#3b93df"), rough: 0.3 }, // and its sky-blue trim
  cin_paint: { color: hex("#d9d6cf"), rough: 0.5 }, // the numbers painted on the cinemas' doors
  sticker_blue: { color: hex("#1d4ea8"), rough: 0.35 }, // the stage's "prohibido sentarse" sticker: blue vinyl
  sticker_sky: { color: hex("#3c86d8"), rough: 0.35 }, // and the paler band along its top
  cin_orange: { color: hex("#c4561c"), rough: 0.35 }, // orange laminate counter, cupboards and mosaic tiles
  cin_navy: { color: hex("#1d2752"), rough: 0.55 }, // navy fascia, the queue belts
  mos_orange: { color: hex("#d0601e"), rough: 0.15 }, // the back wall's glazed mosaic
  mos_red: { color: hex("#a3231a"), rough: 0.15 },
  mos_white: { color: hex("#d8d4ca"), rough: 0.15 },
  mos_black: { color: hex("#18181a"), rough: 0.15 },
  disc_white: { color: hex("#b4afa4"), rough: 0.8 }, // the food court's suspended ceiling discs: painted gypsum
  disc_red: { color: hex("#a5281d"), rough: 0.6 },
  disc_dark: { color: hex("#3d3532"), rough: 0.7 },
  disc_cove: { color: hex("#c2bba9"), rough: 0.9 }, // the recess in the middle of a cove ring, lit in the day
  led_red: { color: hex("#5a0a06"), rough: 0.3, glow: [1, 0.04, 0.02] }, // a standby light, on all night
  // the food court's restaurants (restaurant_* in scripts/kit/pieces.mts): brand laminates on counters and tiles
  rest_yellow: { color: hex("#d9a21c"), rough: 0.35 },
  rest_green: { color: hex("#2f7a3a"), rough: 0.35 },
  rest_blue: { color: hex("#1f5fa8"), rough: 0.35 },
  rest_purple: { color: hex("#5a2a85"), rough: 0.35 },
  rest_brown: { color: hex("#4a2a18"), rough: 0.4 },
  rest_quarry: { color: hex("#7a3a26"), rough: 0.6 }, // the kitchens' red quarry-tile floor
  // food behind the glass and on the shelves, days old (it reads by colour; the shapes carry the rest)
  food_bun: { color: hex("#b77a34"), rough: 0.6 },
  food_meat: { color: hex("#4a2614"), rough: 0.55 },
  food_green: { color: hex("#4f7a2a"), rough: 0.5 },
  food_red: { color: hex("#9e2a1c"), rough: 0.45 },
  food_cream: { color: hex("#ddd0b0"), rough: 0.5 },
  food_pink: { color: hex("#d68296"), rough: 0.5 },
  // the escalators (scripts/blockout/escalators.mts)
  esc_clad: { color: hex("#b3b0a8"), rough: 0.55 }, // the trusses' white painted cladding panels
  floor_escplate: { color: hex("#8d9093"), rough: 0.35 }, // the aluminium floor plates (ground)
  esc_yellow: { color: hex("#c39a1e"), rough: 0.5 }, // the combs and the steps' demarcation edges
  esc_rubber: { color: hex("#101011"), rough: 0.6 }, // the handrail inlets
  esc_red: { color: hex("#8e1611"), rough: 0.3 }, // the emergency stop buttons
  esc_pit: { color: hex("#0b0b0c"), rough: 0.95 }, // the dark inside under the steps
  // the bathrooms (docs/floorplans/baths.json; pieces.mts "the bathrooms"): the rooms' wall tiles, vitreous china, the
  // stalls' powder-coated partitions, the mirrors, the yellow wet-floor sign
  bath_tile: { color: hex("#c9c4b6"), rough: 0.2 }, // cream 20 cm wall tiles, a dark accent course (materials.ts)
  china: { color: hex("#d6d4cc"), rough: 0.1 }, // toilets, urinals, basins: glazed white, yellowed with age
  partition: { color: hex("#7b8d90"), rough: 0.5 }, // the stalls and urinal screens: grey-teal powder coat
  mirror: { color: hex("#14171a"), rough: 0.04 }, // a mirror at night: dark, with the flashlight's glint in it
  caution: { color: hex("#d6a61a"), rough: 0.35 }, // the wet-floor sign's yellow plastic
  floor_ramp: { color: [1, 1, 1, 0], rough: 1, blend: true },
  // the stores (store_* in scripts/kit/pieces.mts, scripts/kit/stores.mts) and the hall kiosks
  store_floor: { color: hex("#b7b1a5"), rough: 0.3 }, // the units' own floor tiles
  store_wall: { color: hex("#b9b5ac"), rough: 0.85 }, // painted drywall: partitions, back walls
  store_ceil: { color: hex("#aeaaa1"), rough: 0.9 }, // the suspended ceiling's tiles
  store_door: { color: hex("#8e8b84"), rough: 0.6 }, // the staff doors' painted leaves
  wood_dark: { color: hex("#3b2418"), rough: 0.35 }, // varnished mahogany: the 90s fronts, the wood kiosk
  wood_light: { color: hex("#a07a4c"), rough: 0.45 }, // light oak shelving and tables
  frosted: { color: hex("#cfcdc6"), rough: 0.5 }, // the empty units' frosted panels
  red_paint: { color: hex("#a8261e"), rough: 0.45 }, // their red painted posts and plinth (hall_storefronts photo)
  cream: { color: hex("#cbbf9f"), rough: 0.6 }, // the wood kiosk's cornice
  magenta: { color: hex("#a8205e"), rough: 0.4 }, // the entrance kiosk's base and cornice
  pink_paint: { color: hex("#e3b8c9"), rough: 0.4 }, // and its posts and rails
  gold: { color: hex("#a5833d"), rough: 0.3 }, // brass hardware, gilt, jewellery
  velvet: { color: hex("#2a1830"), rough: 0.95 }, // the jewellers' trays and busts
  neon_off: { color: hex("#8f8490"), rough: 0.2 }, // neon tubes, off
  sheet_white: { color: hex("#bdb8ad"), rough: 0.95, double: true }, // the sheets over a kiosk shut for the night
  sheet_blue: { color: hex("#3c5677"), rough: 0.95, double: true },
  leather_brown: { color: hex("#5a3622"), rough: 0.5 },
  leather_black: { color: hex("#1c1a1b"), rough: 0.45 },
  // clothes and plush (dull fabric)
  cloth_blue: { color: hex("#34507a"), rough: 0.95 },
  cloth_pink: { color: hex("#c98398"), rough: 0.95 },
  cloth_white: { color: hex("#c9c6bd"), rough: 0.95 },
  cloth_black: { color: hex("#1f1e21"), rough: 0.95 },
  cloth_khaki: { color: hex("#8f7e5e"), rough: 0.95 },
  cloth_red: { color: hex("#8e2a2a"), rough: 0.95 },
  cloth_green: { color: hex("#3f5d3a"), rough: 0.95 },
  cloth_sky: { color: hex("#8fb3cf"), rough: 0.95 },
  cloth_yellow: { color: hex("#d4b452"), rough: 0.95 }, // the smooth ground over the steps: never drawn (the runtime hides it)
  // floor 3's candy and toy coin machines (claw_*, claw_double, capsule_tower, gumball_stand, coin_changer in
  // scripts/kit/pieces.mts): molded and painted cabinets, as in the photo stairs_southern-to-foodcourt
  arcade_pink: { color: hex("#d4569a"), rough: 0.35 },
  arcade_white: { color: hex("#d8d5ce"), rough: 0.35 },
  arcade_purple: { color: hex("#5e2f8e"), rough: 0.35 },
  arcade_red: { color: hex("#b8222a"), rough: 0.4 }, // the coin changer and the globe machines' cast bodies
  led_strip: { color: hex("#b9b3c2"), rough: 0.25 }, // the cabinets' edge LED strips, off: a milky diffuser
  candy_white: { color: hex("#dcd6c8"), rough: 0.3 }, // glossy candy and capsule halves
  candy_red: { color: hex("#c2232a"), rough: 0.3 },
  candy_orange: { color: hex("#e0761c"), rough: 0.3 },
  candy_yellow: { color: hex("#e3c02a"), rough: 0.3 },
  candy_green: { color: hex("#3d9a3c"), rough: 0.3 },
  candy_blue: { color: hex("#2a6ec4"), rough: 0.3 },
  candy_purple: { color: hex("#7a3ab0"), rough: 0.3 },
  // the guard's office (sec_* in scripts/kit/pieces.mts): grey-green powder-coated lockers and key cabinet, a cork board,
  // the water dispenser's blue jug, the recorder's green standby lights
  locker_paint: { color: hex("#7b827d"), rough: 0.5 },
  cork: { color: hex("#9a7350"), rough: 0.95 },
  water_jug: { color: [0.32, 0.52, 0.78, 0.5], rough: 0.12, blend: true },
  door_steel: { color: hex("#6b7176"), rough: 0.45 }, // the security office's painted steel door
  key_tag: { color: hex("#b0281d"), rough: 0.4, glow: [0.05, 0.006, 0.004] }, // the key's red plastic tag, faintly catching the booth's light
  led_green: { color: hex("#0a4a14"), rough: 0.3, glow: [0.05, 1, 0.15] },
  // Atrium A's floor (play_* and kiosk_isla_* in scripts/kit/pieces.mts; photos stairs_southern-tower-and-elevators-
  // from-ground, atrium_upper-floors-from-center-1/2): the play area's turf and EVA puzzle mat, the vinyl (PVC) of the
  // foam blocks, cushions and the slumped inflatables, their black mesh windows; the jeweller's dark green lacquer, the
  // tech kiosk's yellow lightbox (off)
  turf: { color: hex("#3e6a2d"), rough: 0.95 },
  foam_yellow: { color: hex("#dcb01e"), rough: 0.75 },
  foam_blue: { color: hex("#2b5cb2"), rough: 0.75 },
  foam_red: { color: hex("#bf2b25"), rough: 0.75 },
  pvc_red: { color: hex("#c0262a"), rough: 0.4 },
  pvc_blue: { color: hex("#2356b4"), rough: 0.4 },
  pvc_yellow: { color: hex("#e0b422"), rough: 0.4 },
  pvc_green: { color: hex("#36963a"), rough: 0.4 },
  pvc_purple: { color: hex("#6a34a6"), rough: 0.4 },
  net_black: { color: hex("#18181a"), rough: 0.9 },
  jewel_green: { color: hex("#1c2a24"), rough: 0.35 },
  tech_yellow: { color: hex("#e0bb22"), rough: 0.4 },
  // Atrium B's floor and bridge (scripts/kit/atrium-b.mts): the showcase island's violet bands, the donut kiosk's grey
  // wood-grain laminate (atrium_third-floor-looking-down)
  volt_indigo: { color: hex("#2f2a78"), rough: 0.35 },
  wood_grey: { color: hex("#8a857b"), rough: 0.5 },
  // the atriums' floor 1 (scripts/kit/atrium-floor.mts; photos hall_atrium-side-below-second-floor,
  // atrium_third-floor-looking-down, stairs_center-curved-from-third-floor): the animal ride-ons' plush, the deflated
  // mascot's vinyl, the promo bench's grey upholstery, the round planters' soil
  plush_white: { color: hex("#d6d0c3"), rough: 0.98 },
  plush_grey: { color: hex("#46474d"), rough: 0.98 },
  plush_tan: { color: hex("#c38846"), rough: 0.98 },
  plush_orange: { color: hex("#c75f22"), rough: 0.98 },
  plush_gold: { color: hex("#c79d4c"), rough: 0.98 },
  plush_brown: { color: hex("#62402a"), rough: 0.98 },
  pvc_orange: { color: hex("#e2671c"), rough: 0.4 },
  pvc_white: { color: hex("#e4e2dc"), rough: 0.4 },
  cloth_grey: { color: hex("#5e6064"), rough: 0.95 },
  soil: { color: hex("#2c241c"), rough: 0.95 },
};
