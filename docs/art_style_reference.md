# Art style reference (DRAFT, proposed for Augusto's approval)

Purpose: keep every asset (hand-modeled, AI-generated, or from free libraries) looking like the same game. Paste the **Style prompt** below into any AI 3D or texture generator, then add the object description.

Status: proposal. Items marked **[decide]** are Augusto's call. Update this file as decisions are made.

## Mood in one line

A present-day Costa Rican mall **at night, after closing**: dark, clean, glossy, empty and slightly wrong. Almost all the light is gone; what remains comes mostly from outside, plus a few stray sources inside. Familiar enough that the player recognizes it from their own life, which is what makes it tense. The public areas are well kept; the dirt and decay live in the back-of-house spaces (garage, emergency stairs), so the contrast between sterile front and grimy back is part of the dread. Ordinary first, uncanny second. The mall is alive, so the wrongness is in arrangement and repetition, not in gore.

## Time of day: night (decided by Augusto)

- The game takes place **at night, with the mall closed and its lights mostly off**. Dark tones dominate; the player's flashlight is the main light.
- **The reference photos were taken during the day while the mall was open, so every interior light was on and the building was full of visitors.** They show the real materials and layout, but **not** the in-game lighting. Use them for shapes, materials and base colors; never for how bright a space should be.
- Everything below that describes color is split into two things: the material's own color (from the photos) and the light that falls on it (night, defined below). Darkness comes from the lighting, not from darkening the textures.
- Dark does not mean black. Keep enough readable shape (silhouettes of columns, railings, kiosks) so the player can navigate and the scares have something to hide in.

### Where the little light comes from

In rough order of how much each contributes:

1. **From outside** (the main source; the entrance photo, taken on a dark, rainy afternoon, is a good reference for how little light reaches the glass and how wet pavement and headlights look through it): street and parking-lot lights and passing headlights coming through the folding glass entrance wall, glass storefronts and any windows; faint sky glow through the translucent atrium roof panels. Cool grey-blue sky glow with warmer yellow-orange spill from street lamps near the entrance. It is weak, directional, and fades fast with distance from the glass. The garage, being half open to the outside, gets some of this too.
2. **Standby and emergency lights inside:** green exit signs, small red LEDs (fire alarm detectors, camera domes), a few security lights left on, glowing display screens on standby, refrigerator and vending lights in the food court, and the security room monitors. These are tiny, saturated points that make the dark feel inhabited.
3. **A few stuck-on fixtures:** one or two ceiling lights per area that were left on (sometimes flickering). These are the "lit areas" where the flashlight recharges, so their positions are gameplay, not decoration. Place them deliberately.
4. **The mall itself** can turn lights on or off as part of its shifting (scripted events, low sanity).
5. **The flashlight:** a warm cone, the only strong light. The glossy floors and glass will catch and bounce it, which is a big part of the look.

## Era and condition

- **Setting (decided by Augusto): the present day.** It is more canon and closer to the player. A mid-90s version is a possible prequel later, not part of this game.
- The building is from 1995, so the bones are 90s (terrazzo and ceramic tile, painted concrete, drop-ceiling panels, tinted glass) with decades of renovation layered on top: newer floor finishes, LED fixtures beside old fluorescent tubes, modern store fronts, mismatched signage, security cameras, digital screens, plastic and metal furniture of recent years. The patchwork of renovated and neglected is part of the look.
- **Condition (from the reference photos): well preserved and renovated.** Public areas are clean and glossy (by day; at night this reads as dark mirrors): polished porcelain floors with strong reflections, freshly painted white plaster, intact glass and stainless railings. Nothing is broken. The mall is closed for the day, not abandoned.
- Wear is concentrated in back-of-house: the parking garage (cracked and patched concrete, oil and water stains, grime on stairs, exposed pipes) and the emergency stairs (scuffed grey paint, worn handrails, dirty steps). Keep the grime there and keep the front clean.
- Small signs of use in the public areas are fine and even useful: wet-floor cones, plastic sheeting over a vacant unit, taped-off event areas, cables and equipment left out.
- Temporary event clutter appears in the atrium (play area, themed seasonal displays). This is a good source for creepy props, but use invented themes and no real brands.
- No smartphone-era gimmicks that date or distract (QR codes, readable social media, etc.) unless used deliberately as a story element.

## Palette

Muted and desaturated, dark overall, with a cool blue-grey base and a few small warm and saturated accents.

### Material colors (reference, as photographed with the lights on)

These are the surfaces' own colors, sampled from the photos. In the game they are lit by night lighting (next section), so they will look far darker and bluer than listed here. Approximate values (phone auto white balance and glossy reflections shift them, so treat them as a guide and tint by eye):

| Surface | Where | Look |
|---|---|---|
| Public walls and ceilings | atrium, halls | near-white plaster, slightly warm (about #a8a59c in shade, brighter under lights) |
| Public floors | atrium, halls, food court | large-format glossy off-white porcelain with black granite inserts (about #5c5d5d) in rectangles and diagonal squares; the food court floor reads warmer cream (about #c9b28e) |
| Columns | atrium, food court | painted mid-grey (about #656363), round |
| Roof | atrium | pale grey-silver painted steel truss (about #797872) with translucent panels |
| Elevator walls | halls | dark speckled granite cladding (about #403d3a) with brass or gold-toned doors |
| Wood accents | older kiosks, store fronts | dark brown stained wood |
| Food court chairs | food court | saturated red plastic (about #b04c3a); the one strong color in the building, with white tables on black pedestals |
| Signage and kiosks | everywhere | saturated brand colors (reds, yellows, blues). Keep them as invented, unbranded colors |
| Garage ceiling | garage | dark raw concrete with exposed beams (about #392e22 in shadow) and black pipes |
| Garage columns | garage | white with an orange band at the base (about #a57f4d), painted arrows and yellow lines |
| Garage floor | garage | grey patched concrete with dark stains (about #817c77) |
| Garage back lobby | garage | grey-and-white checkerboard tile, dark grey elevator doors, orange traffic cones |
| Emergency stairs | service | white walls, grey painted concrete floor and steps (about #aca8a3), grey handrails with worn paint |

### Night lighting palette (what the player actually sees)

Starting values to tune by playtesting. The reference for the *fixtures* is the photos; their *state* is mostly off.

| Light | Color | Notes |
|---|---|---|
| Ambient / shadow fill | very dark blue-grey, about #0b0f14 to #141a21 | never pure black; just enough to read shapes |
| Sky glow through roof panels and glass | cool grey-blue, about #3a4658 | faint, directional, strongest near the atrium roof and glass |
| Street lamp spill at the entrance | warm sodium yellow-orange, about #c8853a | low intensity; sets the "outside world" color |
| Passing headlights | cold white, short sweeps | brief events, useful for scares and timing |
| Stuck-on indoor fixtures | cold LED white, about #c9d6e0, or old fluorescent green-white | few, deliberately placed; these are the recharge spots |
| Exit signs | green, about #2fbf6b | small bright points |
| Fire alarm and camera LEDs | red, about #d02a2a | tiny |
| Standby screens, fridges, vending | blue-white or teal glow | tiny, flicker occasionally |
| Flashlight | warm white, about #ffedcc | the one strong, dynamic light |

Fixture types still matter for how the few stuck-on lights look, even if most are off:
- Public areas: recessed round LED downlights and long rectangular LED panels in a white drywall ceiling; curved suspended ceiling discs (some red, some grey) around the food court and entrance.
- Garage: sparse linear fluorescent tubes, with long pools of darkness between them.

Colors to avoid: bright saturated colors, neon, pure black (use the very dark blue-grey above) and pure white (use dirty off-white). Saturation lives only in the tiny standby lights and, faintly, the red food court chairs.

## Architecture signature (from the photos)

Things that make the building recognizable and should survive into the level:

- **Octagonal steel-truss roof** over the atrium, radiating from a central hub ring, with translucent panels. A bridge of truss crosses the atrium at upper level.
- **Curved ("spiral") staircases** with glass balustrades and stainless posts, stacked as rounded landings with grey undersides, next to **glass elevators in black shafts**. Confirmed by Augusto: there are **two** stair-and-elevator towers (north and south) plus a **third, separate** curved stair in the center of the atrium (with a planter at its base). The photos are named by tower (`stairs_northern_*`, `stairs_southern_*`, `stairs_center_*`).
- **Stacked curved balcony edges** around the atrium (white, rounded fascias with glass railings), 4 levels visible.
- **Round grey columns**, some with distinctive white capital brackets holding a large wooden or stone-colored sphere. This is a strong, unusual landmark; use it.
- **Glossy light floors with black inserts** laid out as stripes and squares, which also work as navigation cues (the pattern changes by area).
- **Curved suspended ceiling discs** over the food court and entrance.
- **Entrance** (confirmed): the main entrance is a retractable folding glass wall, with a street beyond. The glass doors seen in `entrance_from-inside` belong to a store beside it, not the entrance. Good for the "closed at start" entrance and the unreachable-exit view.
- **Elevator bank** in a granite-clad wall with brass doors, near a dark wood kiosk.
- **Island kiosks** (glass display cases) lining the halls, with some vacant units covered in plastic sheeting.
- **Garage layout (confirmed by Augusto):** the garage is a **spiral ramp**. Parking bays sit on the ramp itself: in the same view the near plane slopes up and the far plane slopes down, and because it spirals the tilt is barely noticeable. Photos `garage_spiral-ramp-parking-bay` and `garage_ramp-up-curving-lane` show this. This fits the "lost in the garage" idea well, since the player can't easily tell which way is up. Worth bringing into the procedural chunk design (curved lanes, gentle slope, bays on the slope).
- **Garage details**: orange-banded columns, painted arrows, round convex mirrors on walls, curving lanes, an elevator lobby with checkerboard tile, a stairwell door.

## How the base project gets its look (dirien/backrooms, read Oct 2026)

The base game is realistic low-poly, not PS1: simple box geometry, standard PBR materials, small textures, and a stack of cheap tricks that make it look better than its polygon count.

- **Geometry:** plain boxes for walls, floors and ceilings, merged into one mesh per chunk. Light panels are one instanced mesh. Props are a few small GLBs (each about 100 to 300 KB, decimated, with 512 px WebP textures).
- **Textures:** a handful of small WebP files (about 6 to 350 KB each). The whole `public/` folder is 9.4 MB including 5.3 MB of audio. Some surfaces (carpet fibre, stains) are procedural in the shader rather than textures.
- **Lighting:** the main trick is **baked per-vertex lighting**. At chunk build time the code computes how much light each vertex receives from every ceiling fixture (distance falloff, angle, and a ray test against walls so light doesn't pass through them) and stores it in a vertex attribute that the material adds on top. Result: many lights, zero per-frame cost. Only the **flashlight is a real dynamic light**, with one shadow map (512 px). No other light casts shadows.
- **Atmosphere:** exponential fog (also hides the draw distance), ACES filmic tone mapping, a bloom pass, and one custom post shader for film grain, vignette, color drain and the sanity distortions. Antialiasing is off and render scale is reduced on weaker presets.
- **Performance:** quality presets (desktop, mobile, low) change render scale, bloom, post effects and streaming distance. Chunks stream in and out. Collision and line of sight use a spatial index, not the render meshes. The code avoids per-frame allocations (enforced by lint).

What this means for this project:
- Our look target is the same recipe, with one big difference: the base game is a lit office space with a flashlight added, while ours is a **night scene lit mostly from outside**. In its baking code each fixture has a `powered` flag, so most fixtures can simply be unpowered, and a few stuck-on ones plus the exterior glow are what actually get baked. Exterior light through the glass can be treated as extra baked "fixtures" placed outside the windows, or as a handful of cheap dynamic lights; this is an engine decision to test early, since it drives the whole look.
- Fog stays dark (near black with a blue tint, not grey) and does double duty: it hides draw distance and it is the night. Exposure will need tuning much lower than the base game's.
- The baked-vertex trick works on procedural chunks. For a hand-built GLB, big flat floors have only a few vertices, so we'd either subdivide them, or bake lightmaps in Blender, or run the same bake at load time on a subdivided mesh. This is a decision for the engine step, not for art.
- The atrium is a large open vertical space with long sightlines, unlike the backrooms' short corridors. Fog and per-area loading will matter more.
- The base repo has no LICENSE file, so its reuse terms are undefined. See CLAUDE.md "license status".

## Rules of thumb for assets

- **Generic and fictional.** No real brand names, logos or signage from the real mall. Invented businesses only (see CLAUDE.md content guidelines). This matters more with a present-day setting: the real mall is an operating business today, so store fronts, food court counters and signage must be clearly invented, not copied from reference photos.
- **Costa Rican context.** In-world text is Costa Rican Spanish ("Salida", "Nivel", "Parqueo"). Furniture and objects should look regionally plausible: plastic chairs, metal food court tables, local-style signage.
- **Low-poly friendly.** Target well under a few thousand triangles per prop; textures 512 to 1024 px, compressed to KTX2. Simple silhouettes read better in the dark.
- **Readable in darkness.** Mostly dark scenes, so shape and a few lit edges matter more than surface detail.
- **Neutral albedo, no baked light.** Textures and generated assets should show the material's own color, evenly lit, with no painted-on shadows, highlights or glow. Night comes from the game's lighting. Exceptions: emissive parts (exit signs, standby screens, LEDs) can be authored as emissive maps.
- **No weapons the player can use, no gore, no real victims.**
- **The minivan is a generic minivan**, never a copy of the cartoon mystery van.

## Style prompt (paste into AI generators)

> Low-poly game prop, present-day Costa Rican shopping mall, clean and well maintained, light scuffs only, muted colors, off-white and grey tones, plain unbranded design, no logos or text, realistic proportions, clean simple geometry, PBR textures, evenly lit neutral albedo with no baked shadows or highlights, single object, neutral pose.

Add the object after it, for example: "plastic food court chair, stackable, red, simple molded shape". For characters add: "ordinary person in everyday clothes, neutral expression, A-pose" (A-pose or T-pose so Mixamo can auto-rig it).

## Texture notes

- Prefer tileable CC0 textures (Poly Haven, ambientCG) for floors, walls and ceilings. Tint toward the palette above rather than generating from scratch.
- Grime levels: clean in public areas (light scuffs at most), heavy only in the garage, emergency stairs and service corridors.
- Glossy floors are a defining look but real-time reflections are expensive on weak GPUs. At night they matter even more: the dark floor mirroring the flashlight, the exit signs and the glow from outside is a big part of the mood. Plan to fake them: a high-gloss material with a baked reflection probe or cubemap that holds those few light sources, and low roughness only where it matters. Test on the low-end preset.
- Photos taken in daytime with the lights on contain strong reflections and a mixed warm and cool color cast. When using them for textures, remove the lighting first or prefer CC0 library textures, so the material doesn't carry daytime light into a night scene.

## Per-area mood (starting points)

| Area | Look |
|---|---|
| Food court | dark red chairs and pale tables as silhouettes; blue glow from fridges and standby screens; sky and street glow through the big windows on one side; a huge room that is normally full of people and is now silent |
| Main atrium | tall octagonal truss roof catching faint blue-grey sky glow, four stacked curved balconies fading into black, glass elevators, curved stairs, sphere-capped columns; the most static and recognizable space; the main doors are a faint warm-orange rectangle of street light that never gets closer |
| Halls and kiosks | long dark glossy corridors with black floor inserts, glass kiosks, repeated store fronts; one or two stuck-on lights far apart; repetition is the scare (the mall can quietly add a few meters) |
| Gray service corridors | bare concrete, pipes, almost no light, cramped and utilitarian; the opposite of the polished front |
| Emergency stairs | white walls turned grey-blue in the dark, scuffed concrete, worn handrails; a green exit sign is the only light; mundane and tight |
| Parking garage | half open to the night, so cold outside glow at the edges; sparse fluorescent tubes (a few on, some flickering), orange-banded columns, painted arrows, round mirrors, patched floor; starts normal, then signs skip and arrows point into walls |

## Where the look stands (first pass, Nov 2026)

Done: the blockout's base colors are the muted values from the material table above; world-space procedural detail on floors, walls, ceilings, stairs and concrete; ACES tone mapping with a dark blue fog; a faint hemisphere sky glow; bloom, film grain, vignette and color drain on medium and high.

Not done yet, in the order I would do them: baked per-vertex lighting for the few stuck-on fixtures and the exterior glow (needs subdivided floors and walls); real small textures where procedural patterns are not enough (the food court floor, signage); exit signs, standby LEDs and other tiny lights; the sanity effects driving the post pass; reflections on the glossy floors.

## Open decisions

- **Decided:** present-day setting (see "Era and condition").
- **Decided (Augusto):** the game is set at night, mall closed, lights mostly off, little light mostly from outside, dark tones (see "Time of day: night").
- **[decide]** Whether the exterior glow is baked or dynamic (engine test, early). Also which fixtures are "stuck on" in each area, since they double as flashlight recharge points.
- **Decided (Augusto):** realistic low-poly, not PS1. This is the same approach as the base project (dirien/backrooms); see "How the base project gets its look".
- **Decided (Augusto, 2026-11-05):** the graphic style is similar to the reference repo (dirien/backrooms), as described in "How the base project gets its look". Kit pieces (tables, chairs, benches, bins) are modelled from the reference photos with their real silhouette and curvature, at the detail, ornament and wear set by the "Kit piece detail standard" below (palette colors are only the base under the wear). Example: food court chairs are curved one-piece molded red shells for one person (not benches) on grey tube legs, and the tables are white rectangles with a black edge on a black post and cross foot (`reference/photos/foodcourt_second-floor.jpg`).
- **[decide]** Resolution budget for characters (guard, watchers).
- **[decide]** Whether AI-generated assets are acceptable for the released game (check each service's licence terms first, and keep a record of what was generated where).

## Asset log

Record each non-original asset here so licences are traceable.

| Asset | Source (service or library) | Date | Licence / terms checked |
|---|---|---|---|
| Guard character (`public/models/guard.glb`): body, skin, hair, clothes | MPFB + MakeHuman system assets pack | 2026-11-08 | CC0 (MakeHuman assets and output) |
| Guard animations (idle, talk, torch idle, walk) | Quaternius, Universal Animation Library (Standard), via OpenGameArt | 2026-11-08 | CC0 (License.txt in the pack) |
| Guard cap ("SEGURIDAD") and chest badge | Our own, modeled by script (`scripts/guard/gear.py`); nothing fitting on Poly Haven or in MakeHuman | 2026-11-08 | Ours |
| Security office desk (`public/models/security/desk.glb`) | Poly Haven, "Metal Office Desk" (`metal_office_desk`, https://polyhaven.com/a/metal_office_desk), 1k glTF via `scripts/security/import.mts` | 2026-11-22 | CC0 |
| Security office monitors (`public/models/security/crt.glb`) | Poly Haven, "Television 02" (`television_02`, https://polyhaven.com/a/television_02), 1k glTF, textures 512 | 2026-11-22 | CC0 |
| Security office chair (`public/models/security/chair.glb`) | Poly Haven, "Plastic Monobloc Chair 01" (`plastic_monobloc_chair_01`, https://polyhaven.com/a/plastic_monobloc_chair_01), 1k glTF, textures 512 | 2026-11-22 | CC0 |
| Security office rack (`public/models/security/rack.glb`) | Poly Haven, "Worn Metal Rack" (`worn_metal_rack`, https://polyhaven.com/a/worn_metal_rack), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office cardboard boxes (`public/models/security/box.glb`) | Poly Haven, "Cardboard Box 01" (`cardboard_box_01`, https://polyhaven.com/a/cardboard_box_01), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office storage bin (`public/models/security/tub.glb`) | Poly Haven, "Plastic Container" (`plastic_container`, https://polyhaven.com/a/plastic_container), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office wall clock (hands animated) (`public/models/security/clock.glb`) | Poly Haven, "Wall Clock" (`wall_clock`, https://polyhaven.com/a/wall_clock), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office breaker panel (`public/models/security/breakers.glb`) | Poly Haven, "Power Box 01" (`power_box_01`, https://polyhaven.com/a/power_box_01), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office first-aid box (`public/models/security/first_aid.glb`) | Poly Haven, "Medical Box" (`medical_box`, https://polyhaven.com/a/medical_box), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office megaphone (`public/models/security/megaphone.glb`) | Poly Haven, "Megaphone 01" (`Megaphone_01`, https://polyhaven.com/a/Megaphone_01), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office spare flashlight (`public/models/security/torch.glb`) | Poly Haven, "Plastic Torch 6V" (`pastic_torch_6v`, https://polyhaven.com/a/pastic_torch_6v), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office thermos (`public/models/security/thermos.glb`) | Poly Haven, "Plastic Thermos" (`plastic_thermos`, https://polyhaven.com/a/plastic_thermos), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office clipboard (`public/models/security/clipboard.glb`) | Poly Haven, "Clipboard" (`clipboard`, https://polyhaven.com/a/clipboard), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office pencil cup and pens (`public/models/security/pencilcup.glb`, `pens.glb`) | Poly Haven, "Stationery Supplies" (`stationery_supplies`, https://polyhaven.com/a/stationery_supplies), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office papers, yellow pad, sticky notes (`public/models/security/papers.glb`, `notepad.glb`, `sticky.glb`) | Poly Haven, "Office Notepads" (`office_notepads`, https://polyhaven.com/a/office_notepads), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| CAM 8's camera (mall office and the copy) (`public/models/security/camera.glb`) | Poly Haven, "Security Camera 02" (`security_camera_02`, https://polyhaven.com/a/security_camera_02), 1k glTF via `scripts/security/import.mts` | 2026-12-27 | CC0 |
| Security office lockers, key cabinet, corkboard, calendar, water dispenser, DVR (`sec_*` kit pieces) | Our own, modeled by script (`scripts/kit/pieces.mts`, papers in `scripts/kit/security-papers.mts`); nothing fitting on Poly Haven | 2026-12-27 | Ours |
| Shop front roller shutter (`scripts/kit/polyhaven/rollershutter_door.glb`, used by the `store_front_shutter` and `restaurant_vacant` kit pieces) | Poly Haven, "Rollershutter Door" (`rollershutter_door`, https://polyhaven.com/a/rollershutter_door), 1k glTF via `scripts/kit/import-polyhaven.mts`, the clean copy only, textures 512 | 2026-12-06 | CC0 |
| Atrium B bridge cafe's folding bistro table and chairs (`scripts/kit/polyhaven/cafe_table.glb`, `cafe_chair.glb`, used by the `cafe_set` and `cafe_set_closed` kit pieces) | Poly Haven, "Outdoor Table Chair Set 01" (`outdoor_table_chair_set_01`, https://polyhaven.com/a/outdoor_table_chair_set_01, by James Ray Cock), 1k glTF via `scripts/kit/import-polyhaven.mts`, split by material (the table, one chair), textures 512 | 2026-12-28 | CC0 |
| Atrium B ottomans (`scripts/kit/polyhaven/ottoman.glb`, the `ottoman` kit piece) | Poly Haven, "Ottoman 01" (`Ottoman_01`, https://polyhaven.com/a/Ottoman_01, by Caspian Fortune), 1k glTF via `scripts/kit/import-polyhaven.mts`, textures 512 | 2026-12-28 | CC0 |
| Cleaning storeroom shelving (`scripts/kit/polyhaven/closet_shelves.glb`, in the `closet_room` kit piece) | Poly Haven, "Steel Frame Shelves 02" (`steel_frame_shelves_02`, https://polyhaven.com/a/steel_frame_shelves_02), 1k glTF via `scripts/kit/import-polyhaven.mts`, textures 512 | 2026-12-29 | CC0 |
| Cleaning storeroom bleach (`bleach_bottle.glb`) | Poly Haven, "Bleach Bottle" (`bleach_bottle`, https://polyhaven.com/a/bleach_bottle), 1k glTF via `scripts/kit/import-polyhaven.mts`, simplified, textures 256, its label repainted in Spanish ("BLANQUITO cloro") | 2026-12-29 | CC0 |
| Cleaning storeroom spray cleaner (`spray_cleaner.glb`) | Poly Haven, "All Purpose Cleaner" (`all_purpose_cleaner`, https://polyhaven.com/a/all_purpose_cleaner), 1k glTF via `scripts/kit/import-polyhaven.mts`, simplified, textures 256, label repainted ("SÚPER LIMPIADOR Relumbre") | 2026-12-29 | CC0 |
| Cleaning storeroom cleaner bottle and 5 L jug (`cleaner_bottle.glb`, `cleaner_5l.glb`) | Poly Haven, "Multi Cleaner Bottle / Multi Cleaner 5 Litre" (`multi_cleaner_bottle` and `multi_cleaner_5_litre`, https://polyhaven.com/a/multi_cleaner_bottle, https://polyhaven.com/a/multi_cleaner_5_litre), 1k glTF via `scripts/kit/import-polyhaven.mts`, simplified, textures 256, labels repainted ("PULCRO limpiador multiuso") | 2026-12-29 | CC0 |
| Cleaning storeroom gallon jug (`gallon_bottle.glb`) | Poly Haven, "Plastic Bottle Gallon" (`plastic_bottle_gallon`, https://polyhaven.com/a/plastic_bottle_gallon), 1k glTF via `scripts/kit/import-polyhaven.mts`, simplified, textures 256 | 2026-12-29 | CC0 |
| Cleaning storeroom drain cleaner (`drain_cleaner.glb`) | Poly Haven, "Drain Cleaner" (`drain_cleaner`, https://polyhaven.com/a/drain_cleaner), 1k glTF via `scripts/kit/import-polyhaven.mts`, simplified, textures 256, label repainted ("DESTAQUEADOR de cañerías") | 2026-12-29 | CC0 |
| Cleaning storeroom push broom (`broom_plastic.glb`, `broom_plastic_bristles.glb`) | Poly Haven, "Plastic Broom" (`plastic_broom`, https://polyhaven.com/a/plastic_broom), 1k glTF via `scripts/kit/import-polyhaven.mts`, split by material, simplified, textures 256, bristles alpha-masked | 2026-12-29 | CC0 |
| Cleaning storeroom wooden broom (`broom_wood.glb`, `broom_wood_bristles.glb`) | Poly Haven, "Wooden Broom" (`wooden_broom`, https://polyhaven.com/a/wooden_broom), 1k glTF via `scripts/kit/import-polyhaven.mts`, split by material, simplified, textures 256, bristles alpha-masked | 2026-12-29 | CC0 |
| Cleaning storeroom dustpan (`dustpan.glb`) | Poly Haven, "Dustpan" (`dustpan`, https://polyhaven.com/a/dustpan), 1k glTF via `scripts/kit/import-polyhaven.mts`, simplified, textures 256 | 2026-12-29 | CC0 |
| Cleaning storeroom plunger (`plunger.glb`) | Poly Haven, "Plunger" (`plunger`, https://polyhaven.com/a/plunger), 1k glTF via `scripts/kit/import-polyhaven.mts`, simplified, textures 256 | 2026-12-29 | CC0 |
| Cleaning storeroom rubber boots (`rubber_boots.glb`) | Poly Haven, "Rubber Boots" (`rubber_boots`, https://polyhaven.com/a/rubber_boots), 1k glTF via `scripts/kit/import-polyhaven.mts`, the dirty pair only, simplified, textures 256 | 2026-12-29 | CC0 |
| Cleaning storeroom cardboard boxes (`cardboard_box.glb`) | Poly Haven, "Cardboard Box 01" (`cardboard_box_01`, https://polyhaven.com/a/cardboard_box_01), 1k glTF via `scripts/kit/import-polyhaven.mts`, simplified, textures 256 | 2026-12-29 | CC0 |
| Cleaning storeroom clipboard, holding the night cleaner's log (`clipboard.glb`) | Poly Haven, "Clipboard" (`clipboard`, https://polyhaven.com/a/clipboard), 1k glTF via `scripts/kit/import-polyhaven.mts`, simplified, textures 256 | 2026-12-29 | CC0 |
| Cleaning storeroom mop sink, mop bucket and wringer, mop, cleaning cart, rail, door leaf (`closet_door_leaf`) | Our own, modeled by script (`scripts/kit/closet.mts`, `scripts/kit/pieces.mts`, the log's page and the placard in `scripts/kit/closet-papers.mts` and `security-papers.mts`); nothing fitting on Poly Haven (its wet-floor sign carries English text) | 2026-12-29 | Ours |

## Kit piece detail standard (decided by Augusto, 2026-11-06; strengthened the same day)

**This is a hard requirement, stated twice by Augusto.** Every kit piece (tables, chairs, benches, bins, planters, stands, later shop fronts, elevator cars, signs) must reach the level of the base project's props: `dirien/backrooms` `public/models/hotel/console-table.glb`, `house-phone.glb` and `grandfather-clock.glb`. They are Poly Haven models (`ClassicConsole_01`, `vintage_grandfather_clock_01`); we use them as the bar to reach, never copy them. The first benches, bins and planters were stacks of plain boxes ("too blocky, lego like"). The second pass had rounded shapes but clean, plain surfaces and no ornament, and Augusto asked again for **textures, wear and detailed ornaments**.

What the reference props have, measured from their files and close-up renders:

- **Shape:** 3,000 to 5,000 triangles each (the clock 3,300, the table and phone about 4,800). Rounded and beveled edges everywhere, and real profiles: the clock's hood is a stepped cornice, its door a raised panel inside a molded frame, and its columns are turned with bases and capitals.
- **Ornament:** carved bands and scrollwork (the console table's apron is pierced acanthus scrolls; the clock has a carved band under the hood and at the base), beads and inlay lines picked out in a lighter color, framed panels on every face.
- **Hardware:** brass hinges and an escutcheon on the clock door, bells, a cranked bar and hooks on the phone, the porthole ring with its screws.
- **Texture sets:** one material per prop, with a 512 x 512 base color, normal map and occlusion/roughness/metal map packed in one atlas (WebP). The base color is never flat. Wood shows grain and tone variation, and the red paint is mottled, rubbed through to a lighter layer on every edge and corner, with grime collected in every recess. The normal map adds dents, chips and the carving. The occlusion darkens every crease.

What this means here (no Blender: pieces are built in code in `scripts/kit/`):

1. **No plain boxes for anything a hand or eye meets.** Use the soft primitives in `scripts/kit/soft.mts`: `softBox`, `loft`, `turned` lathes, `tubePath`, `plate`. A flat sharp edge is allowed only where the real object has one.
2. **Every piece carries ornament and hardware, matched to the object.** The mall is modern, so ornament means its own language: moldings and beads (`band`, `cord`), framed and raised panels (`sweep` along a `rectPath`), welts and piping on upholstery, fluting, stepped cornices and plinths, chamfers, shadow gaps. Hardware means bolts and screws with washers (`boltHead` placed with `oriented`), hinges, handles with roses, lock escutcheons, rivets, casters, levelling glides, weld beads and mounting tabs. Ask what a real one has, and look at the photo.
3. **Every piece is textured and worn.** `scripts/kit/wear.mts` bakes per-vertex occlusion, convex edges and concave creases into each kit file (`_WEAR`), and `src/engine/materials.ts` turns them into the texture-set look: chipped paint showing bare metal, chalky rubbed plastic edges, glossy worn and crazed vinyl, chipped concrete arrises, rain streaks, cup rings on laminate, dirt in creases and a floor-dirt band, dents. It also carries grain, scuffs and bump for every kit material. Leaves get veins, a pale midrib, variegation and dry tips from their own coordinates. Keep the front-of-house pieces "used but kept": wear in islands, not everywhere.
4. **Model for the bake.** The wear sits on vertices, so put support loops (an extra row a centimetre in from a rim or edge) where wear must stop sharply, as the chair shell does. Long flat faces are split automatically (`REFINE` in `scripts/build-props.mts`).
5. **Budget about 3,000 to 8,000 triangles per piece** (the table set with four chairs is about 17,000). Pieces are instanced; distant ones will get a lower level of detail with area streaming (step 5).
6. **Check before reporting done:** `npm run pieces` renders each piece with the game's own materials (solid, wireframe, from behind, and a flashlight close-up). Look at the close-up next to the reference photo and next to the reference props. If it looks clean and plain, or like boxes, it is not done.
7. The truest route to the references' quality is real UV-mapped, baked texture sets. That needs a modelling tool (Blender, run headless from a script, would do) or CC0 models (Poly Haven, the references' own source) reduced with `gltf-transform`, with the license noted next to each file. Any generated piece can be replaced by such a file; the layout is the same (one node per material plus `collider`).
