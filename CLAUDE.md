# CLAUDE.md — El Mall Vivo (working title)

## Project overview

A first-person, browser-based horror game inspired by *Amnesia: The Dark Descent*: no combat, vulnerability, darkness, a sanity system, and environmental storytelling. The setting is a hand-built recreation of an old shopping mall in Costa Rica, based on the urban legends that surround it, plus a procedurally generated parking garage where the player gets lost.

### Real-world reference

- **Place:** Mall San Pedro, San Pedro, Montes de Oca, San José, Costa Rica. Opened in 1995; known for its confusing architecture, multi-level parking garage, food court, and the local legends compiled in the legends reference.
- **Use:** the real mall is the reference for layout, architecture, materials, signage, and atmosphere. Reference photos are in `reference/photos/`; spatial accuracy to the real building matters for the hand-built areas.
- **Era (decided):** the game is set in the **present day**, which is more canon and closer to the player. The mall's 90s bones stay, with decades of renovation on top. A mid-90s prequel is a possible later project. See `docs/art_style_reference.md`.
- **Time of day (decided):** **night**, mall closed, lights mostly off. Very little light, mostly coming from outside (street, sky glow through glass and roof), plus tiny standby lights and a few deliberately placed stuck-on fixtures. Dark tones. The reference photos were taken during the day with the mall open and lit, so they show materials and layout, not in-game lighting.
- **In-game name:** a lightly fictionalized name that locals will recognize as Mall San Pedro (final name undecided). Do not use the real name in game content until Augusto decides otherwise, since the game links a real, operating business to crimes and hauntings.

- **Release:** free, on the web (itch.io or similar), as a **static export** (plain files, no server).
- **Platforms:** desktop browsers first; mobile touch support where practical.
- **Owner:** Augusto. He makes all creative decisions; propose, don't decide.

## Key documents

- `docs/El_Mall_Vivo_Design_Doc.pdf` — **legends reference.** 17 selected legends, each with what the legend says, the game mechanic it becomes, its area, and its priority (Vertical slice / Core / Later). This is the source of truth for game content. Read it before designing any area, threat, note, or mechanic.
  - **Where they conflict, this file wins.** The PDF predates the decision to drop item pickup, inventory, and player-operated doors (except the secret doors) and drawers. Adapt these legend mechanics:
    - Legend 8 (gym): physics props can still be pushed; the player just doesn't pick anything up.
    - Legend 9 (gray corridors): no keys or access cards; the mall opens sections itself.
    - Legend 16 (fifth floor): the weapons cache is a scene to look at, not an item to take.
    - Legend 17 (laughing-drug photo): examined where it lies, not picked up. Not yet redesigned (Later).
- `docs/art_style_reference.md` — the look. **Kit pieces (tables, chairs, benches, bins, planters, stands) must follow its "Kit piece detail standard": the level of the reference repo's props (`console-table.glb`, `house-phone.glb`, `grandfather-clock.glb`): rounded real profiles, ornament (moldings, framed panels, beads), hardware, and a textured, worn surface (baked wear: chipped edges, grime in creases, dents). Never stacks of plain boxes and never clean plain surfaces. Augusto has asked for this twice.**
- **New models (decided):** before building a kit piece or prop from scratch, check [Poly Haven](https://polyhaven.com) (CC0, API at `api.polyhaven.com`) for one that fits; build it ourselves only if nothing does. Propose the candidate to Augusto before importing. Imported files are committed (not generated), keep the source noted, and need a far version and collider like the generated pieces.
- `docs/engine-architecture.md` — the engine module map (Next.js + TypeScript, plain Three.js). The original base project's CLAUDE.md is not in this repo.

## Task tracking

- **Trello board (decided):** we track work on the Trello board named **"Mallnesia"**, reached through the Trello connector. Look up its board and list IDs by name when needed. Propose card and list changes to Augusto before making big ones. **One card per system or feature (decided):** keep cards focused. When a card covers several things, split it into one card each when work starts; never bundle.

## Central premise

**The mall is alive.** It has absorbed so much tragedy that it became a living thing: it changes the number of floors, moves its exits, and shows each visitor something different. This is the game's true antagonist and the justification for every unusual mechanic (shifting layout, wrong-floor elevators, the unreachable exit, the procedural garage). Every other threat is one of its manifestations. Keep new content consistent with this premise.

Backstory (revealed gradually through notes): the land was a coffee plantation, construction began without permits, a worker died during construction, and rumors say bodies lie beneath the foundations.

## Tech stack and base project

- **Base (decided):** a **Next.js (App Router) + TypeScript** project, exported statically (`output: 'export'`). The 3D engine is **plain Three.js** in framework-free TypeScript (`src/engine/`); React/Next handles only menu, HUD, pause and settings. [dirien/backrooms](https://github.com/dirien/backrooms) (Three.js + Vite) is a **reference for architecture only**. It has no license, so we do not copy its code; we rebuild the ideas in our own code.
- **Planned additions:** the mall as a blockout GLB generated from the floor-plan JSON by a Node script, later hand-modeled; mesh collision with `three-mesh-bvh`; KTX2/Basis texture compression.

### Module plan (relative to the backrooms reference)

| Action | Modules |
|---|---|
| Keep (rebuilt in TypeScript) | Sanity system and effects, audio pipeline (`audio.ts`), input and mobile controls (`input.ts`), HUD, quality presets, shaders and fade transitions, lint setup |
| Adapt | chunk streaming (`world.js` in the reference) → parking-garage chunk generator. `entity.js` → the shadow, the girl in white, the watchers. `levels.js` → mall areas plus the garage as its own level |
| Add | Hand-built mall from GLB, mesh collision, self-moving doors (driven by the mall), physics props for night-noise events, hiding spots, readable notes, flashlight with limited charge, stealth and detection (noise, light, line of sight), the guard NPC, security camera room, win and fail states, save/load |

## Game mechanics

- **No combat.** Threats are avoided, hidden from, or endured. Never add weapons the player can use.
- **Sanity:** drained by darkness, apparitions, the watchers, and the garage (there even with the flashlight on). Low sanity increases hallucinations and makes the mall shift more (e.g., more wrong-floor elevator results).
- **Light:** a flashlight with limited charge (equivalent of Amnesia's lantern oil). Charge drains while it is on (2 minutes for a full charge) and **recharges by itself while it is off** (90 seconds to refill; decided by Augusto, replacing lit areas and charging points). There are no battery pickups.
- **Locked zones:** no access cards, and **one key only (decided by Augusto, 2026-12-27): the security office's** (below). Otherwise the mall opens and locks sections on its own, tied to story beats.
- **Doors:** the mall opens and closes doors on its own: doors that were open are now closed, and vice versa. Door state is a tool of the mall's shifting (see "Central premise"), driven by scripted events and by sanity. Drawers are not interactive. **The only doors the player can use are the secret-hallway doors and the security office's door, once unlocked** (below), with **E**; no other door is operable.
  - **Where doors exist (decided):** at the ends of the secret hallway on each floor (double service doors, 6 in total, placed in `docs/floorplans/secret_doors.json`). The floor 2 door at the south end of the parking strip is an entrance to the procedural garage level, and so are the two openings onto the parking strip on every floor (decided: any of them, any time). **Each of the six openings (2 per floor, 3 floors) leads to its own garage (decided): the seed depends on the door, and the same door always gives the same garage** (`entranceSeed`; the debug seed is the base). The entry is **seamless**: the strip is dressed as the garage's first column (two walled 48 m blocks) and is **closed** (decided: no doorways to the outside; the opening's cell has a solid far wall and doorways left and right). Once the player is inside and the opening is out of view (turning left or right does it), the world swaps to the real garage with the same view, with no blink; the garage's doorways out of the first column start walled and open one by one while the player isn't looking (the mall shifting). The way out is seamless too: after the booth (the key), back in the first column, the doorways wall up again while unseen and the world swaps to the mall at the same opening. Everywhere else is open or walled. The mall moves them only when the player isn't watching (`src/engine/doors.ts`).
  - **Secret doors (decided):** closed, they use the wall material and blend into the wall. The player finds them by walking up to one (a "Presiona E para interactuar" prompt appears when close and facing it) or by seeing the mall open one; **E** opens or closes it. The garage door is **locked to the player**: only the mall opens it (pressing E gives a rattle and "No cede"), so the garage can be entered only when the mall allows it.
  - **The cleaning storeroom's door (decided by Augusto, 2026-12-29):** floor 1, the 3 x 3 m block at the south end of the SE bathrooms' entry hall is a small cleaning storeroom (`cleaning_closet` in `build_floorplans.py`), with one grey steel leaf ("ASEO · CUARTO DE LIMPIEZA", kit piece `closet_door_leaf`; `f1_closet` in `secret_doors.json`). **Only the mall opens it** (E: a rattle and "No cede"), while the player isn't watching, like the others. Inside, on a clipboard nailed to the west wall, is the night cleaner's log (`limpieza`), the note for legend 7 (the food court's night noises; lore only, it wakes nothing). **Dressed (2026-12-29)** with steel shelving, cleaning products, brooms, a mop sink, a mop bucket and a cleaning cart (the `closet_room` kit piece, `scripts/kit/closet.mts`; debug `?dooropen=f1_closet` opens the door).
  - **The security office's door (decided by Augusto, 2026-12-27):** the floor 3 guard's office has a door now, a pair of grey steel doors with wired-glass vision panels and a "SEGURIDAD · SOLO PERSONAL AUTORIZADO" placard (kit pieces `sec_door_leaf_a`/`_b`; `f3_security` in `secret_doors.json`), **closed and locked from the start**. E without the key: a rattle and "Cerrada con llave."; the mall never opens it while it is locked. **Its key hangs at the attendant's booth in the garage** (below); holding it, the first E turns the lock and opens the door ("La llave entra."), and from then on it is a plain player door that the mall also moves while unseen. (The copy room in the office level stays open.)
- **Interaction (E):** limited to the secret doors and the security office's door, the security office's key (taken at a garage's booth; the only item the player picks up, decided 2026-12-27), hiding spots (food court tables, the cinema food stand's counter; abandoned cars in the garage later), readable notes, security-room monitors, and the elevators (a landing's call panel; in a car, E opens its button panel on screen). **No inventory and no other item pickup**: the key is a saved flag, shown only by a notice when taken.
- **Elevators (decided, 2026-12-14):** the four tower shafts are rideable. E at a landing's call panel calls the car; inside, E opens the car's button panel as an on-screen menu (decided: aiming at the buttons was hard), where the player clicks or taps a button: 1, 2 and 3 are the floors, and 4 and S ride too but **always go wrong** (decided 2026-12-16), plus open, close and an alarm nobody answers. **The mall picks where the doors open:** a ride to 1, 2 or 3 goes wrong 40% of the time at full sanity, rising steadily to 70% at empty (lowered on 2026-12-16 from 90%–97%; the numbers are a proposal); a wrong ride opens onto the office level (1 in 3), a garage (1 in 3; proposal, to confirm) or another mall floor (1 in 3). **Dark at night (decided, 2026-12-14):** the cars are off (no indicators, call lamps or light) and a dark one's call panel does nothing ("No responde"; now and then it wakes a moment later). The mall wakes one at random every so often: it flickers on, stays lit a while, then goes dark once idle. **Extras (decided):** the mall runs empty cars to landings the player is not looking at (a chime, the doors open, then close), and below 35% sanity the indicators lie during a ride (impossible floors flash up). The car docked in the office level is dead. **In a garage (decided, 2026-12-14)** the car the player arrived in keeps working while they stay inside it: they can press a floor and the mall picks again (the floor, another mall floor, the office level, or a deeper garage); once they step out it is dead. The levels keep their own ways out. See `src/engine/elevators.ts`.
- **Security room:** monitors the player can use to scout other areas; the shadow can appear on the feeds. The player can also spot the guard here (see "The guard"). **Location (decided):** the guard's office on floor 3, at the north end of the W1 N block, with a doorway onto the north hall, **locked until the player has its key from the garage** (decided 2026-12-27; see "Doors"); the desk, CRT monitors and chair are CC0 Poly Haven models. **Dressed (approved 2026-12-27)** with lockers, a key cabinet, a corkboard, a rack, a clock that runs (backwards below 30% sanity) and more (`dressing` in `src/engine/security.ts`). **A copy in the office level (decided 2026-12-27):** one each visit, in a dark dead-end room 1 to 2 chunks from the arrival, the same room with working monitors: CAM 1 to 7 show the mall, its CAM 8 shows the copy room itself. The guard's log (the shadow's note) is pinned on the corkboard of both rooms (decided 2026-12-27), readable with E. Findable (proposal, after Augusto could not find it): its screens' green light spills into the corridor, a radio crackle from it can be followed (the hum was removed by Augusto), and if the player strays more than 3 chunks the mall moves it near them, out of sight.
- **Stealth:** the player survives by staying quiet, hidden, and out of sight. The flashlight must be off to avoid being noticed by a major threat. See "Failure".

## Areas and the procedural garage

### The main atrium (hub)

- **The main atrium is a defining feature of the real mall** and the game's central hub. It is the **most static place in the game**: the rest of the mall shifts, but the atrium keeps its layout, so the player always has a place to orient themselves.
- **It is where the player chooses a path:** an elevator, a corridor, stairs, or an open door. Each leads to a different area.
- **The unreachable exit** (legend 2): the main doors' street light is seen from far off, at the end of the floor 1 east hall (on the plans the atrium railings cannot see the doors), and they shut whenever the player looks away (see "Finding an elusive exit").
- **South front shutters (decided by Augusto, 2026-12-26):** at night the whole street side is closed by perforated steel roll-down shutters: the floor 1 entrance (the main doors are two of its bays) and the food court's edge onto the balcony on floors 2 and 3 (the balcony is outside them, not walkable). Small holes let a little of the night and the street's light through. The main doors' shutters roll up while the player holds them in sight and drop when they look away. See `docs/engine-architecture.md`, "South front shutters".
- **Checkpoints:** the game auto-saves when the player enters the atrium (both atriums, A and B, count as "the main atrium"; decided) (see "Save, load, and checkpoints").
- **Floor plans (decided):** `docs/floorplans/` holds the plans, generated by `build_floorplans.py` (floor 1 is final; floors 2 and 3 follow it, with changes). On floors 2 and 3 the entrance lobby becomes a food court with restaurant windows, and balconies replace the street doors. See `docs/floorplans/floor1_notes.md`.
- **Escalators (decided):** two up/down pairs between Atrium A and Atrium B, each pair a cross (up and down start at opposite ends, an X seen from the side), the 2->3 X stacked right above the 1->2 X: every up escalator climbs west to east, so on floor 2 the rider walks back west to the next one. Landings 3 m deep at both ends of floors 2 and 3, long gentle trusses. Stopped at night and walked like stairs; **the mall switches them on and off by itself** while the player isn't watching (more of them run as sanity drops), and running ones carry the player. See `docs/floorplans/floor1_notes.md`, "Escalators".
- **Intermittent elevators and stairs (decided):** a mechanic where some elevators and stairs appear and disappear at fixed places, on every floor. Three so far (W2 N north-west corner, south end of W1 N, north end of W1 S); see `docs/floorplans/floor1_notes.md`. The timing and trigger are not decided.
- **Start (decided):** the main building has **3 floors**. The player starts on the **first floor at the main entrance, which is closed** when the game begins. The two stair towers carry a sealed set of stairs up to a **future floor 4**, closed off by a gate on floor 3, to leave room for an expansion. The south tower also has a sealed set of stairs **down** to a future lower level, closed by a bar gate on floor 1, beside a sunken garden one floor down in front of the tower (decided; see `docs/floorplans/floor1_notes.md`, "Compact towers, kiosk spots and the garden pit"). The food court is in the southern part of floors 2 and 3, and the player reaches it, and the atrium, from there.

### Other areas

- **Hand-built areas** carry the place's identity: food court (first area), abandoned gym, gray service corridors (shortcuts and stealth network), upper-floor offices with an empty pool, TV station offices, bathrooms and elevators, fifth floor, atriums.
- **Bathrooms (first pass built, 2026-12-14):** each bathroom area (NW, NE, SE, every floor) is an entry hall plus a men's and a women's room (stalls, urinals, basins and mirror, dryer, baby changer, signs), with open privacy-screen entries and no doors. The secret doors stay at the entry halls' ends. Layout in `docs/floorplans/baths.json`; see `docs/floorplans/floor1_notes.md`, "Bathrooms".
- **The parking garage** is procedural and treated as its own level, entered via the wrong-floor elevator or a stairwell door, with a fade transition. (First pass built: it is entered through the strip openings and the floor 2 garage door when the mall opens it, and by a wrong elevator ride, which opens onto the garage behind the strip opening on the boarding tower's side, on the floor pressed. See `docs/engine-architecture.md`.) A seamless ramp connection is a later goal.
  - Built from a small chunk set: column bays, ramps, dead ends, stairwell doors, painted lines, fluorescent lights, parked cars.
  - Starts looking normal; then level signs skip (P2, P3, P7, P-12) and "Salida" arrows point into walls.
  - A recurring generic minivan landmark signals the player is going in circles.
  - **Goal (decided by Augusto, 2026-12-27): the attendant's booth, where the security office's key hangs** on a hook beside the lit window, before sanity runs out. E takes it: sanity goes back up to 75% ("Tiene la llave de la oficina de seguridad.") and the garage lets the player go: back in the first column the doorways wall up and the world swaps to the mall. The key is at the booth of any door's garage until taken; with the key already held, reaching the booth finds the hook empty ("El gancho está vacío.") and still lets the player go (proposal). **No ringing** in any garage (the payphone is gone) and **no street exit** (the gate and the ramp to the street were removed). **Sanity drains the whole time in a garage, flashlight on or off**: the light gives nothing back there (the key's 75% included; the drain keeps going). Failure → wake up elsewhere in the mall.
  - **Ramps (decided):** every door's garage has at least 2 ramps, each running through two cells in a line (a dead end and the cell before it), 6 m wide and about 23 m long, that the player really **walks up** (the floor rises 5.7 m, through a hole in the ceiling; no cars or stalls on them). **Spread out (decided, 2026-12-18):** two ramps never sit next to each other: a whole cell (12 m) stays between them, feet included (`RAMP_GAP`), if the first ramp placed crowds out the rest, other placements are tried first, and the gap is loosened only if none fits two. **Ceiling (decided, 2026-12-17):** 5.4 m, doubled from 2.7 m, except the first column (the parking strip), which is at the mall's own ceiling (3.5 m; decided 2026-12-17, it was 2.7 m and looked lower than the mall); a header wall closes the step. **Going up is seamless, one continuous place (decided):** the next garage is drawn right above the ramp, turned and placed so its own ramp *from below* (a pit in its floor, through a dead end and the cell before it, top flush with the floor at their only doorway) is the very ramp the player is climbing; through the ceiling's hole they see where they are going, and when their eye is above the ceiling (in the dark) the world just becomes that garage, with no change on screen. It is **another garage with a random seed, different every time**: no booth, no key, no ramps of its own (one level deep). Its way out is an **open doorway, always open** (in the first column's west wall, with an "Escalera" sign beside it) **with the real mall visible beyond it** (drawn in the garage's frame, so the way out is the same place the whole way); the world swaps to the mall once the player is about 2 m past the doorway and the garage is behind them (off camera), at a **random one of the six strip openings**. The strips are never changed: the door's own garage is as it was. The sanity drain keeps running until the player is out. The pit closes behind the player (nobody walks back down).
  - Contained, guided sequence, not endless wandering. Seed: **fixed by default**, with a config flag to randomize.
- **The office level (decided, 2026-12-13):** the real mall's office tower is not built whole; it is a **separate procedural level**, an endless maze of office corridors (the idea of the backrooms reference's "The Lobby": a deterministic infinite maze in chunks, rebuilt in our own code), in the look of the real tower's atrium: white walls, teal railings, round balcony pods, office fronts. **One walkable floor with light wells** (voids where identical floors repeat above and below; railings stop a fall). Layout seed fixed by default, like the garage. First pass: **no threat and no ringing mechanic**.
  - **Ways in:** walking through a **false wall** (looks like plaster, no collision) at the east end of the floor 3 north hall, where the hall used to open straight into the secret hallway; and the **elevators**: a wrong-floor ride has a chance to deliver the player here, into a car docked in a wall near the arrival.
  - **Way out:** one **exit door** at a random spot each visit, which the player can eventually find (the mall keeps it within reach); it returns the player **where they came in** (out of the false wall, or out of the elevator).
  - Built so far: the maze, the exit door (a SALIDA door 2 to 3 chunks from the arrival; it moves to an unseen wall near the player once they stray more than 4 chunks from it) and the false wall (x 108, y 159 to 165 on floor 3; it works from both sides, with no fade, and the shadow and guard treat it as a wall; `src/engine/false-wall.ts`). See `docs/engine-architecture.md`; debug key L, `?area=offices`. The elevator entrance is built too: the exit door brings an elevator rider back inside the car they rode, at the floor they rode from (`?elev=offices` forces it). **Stray escalators (decided, 2026-12-14):** now and then a room holds a stopped mall escalator, out of place, climbing into the ceiling or sinking into the floor, with **no collision** (the player walks through it).

## Threats

- **The shadow:** appears on security camera feeds, approaches figures; radio voice warns to look behind. Later appears on the feed of the player's own room. **It is the only threat that can catch the player** (see "Failure").
- **The girl in white:** a lost child crying for her parents. She appears out of the player's view (behind them, or ahead but hidden behind something), crying and calling; seeing her drains sanity, more the closer the player is, and seeing her from right next to her takes all of it (a faint). She leaves only once the player has looked and walked away. Never moves, never chases. **Look (decided):** an eight-year-old in a first communion dress (white lace, short veil on a flower wreath, white socks and shoes), ragged and dirty (torn hems and lace, mud, stains), long dark hair loose and messy, falling over her face and hands, pale with hollow eyes, crying with her hands over her face; a ghost: a little see-through, with a subtle cold glow and aura. Later: elevators, mirrors, bathroom corridors.
- **The watchers:** ordinary-looking people who never attack; they move closer when not observed, freeze when looked at directly, and drain sanity while in view the way the girl in white does (decided): a jolt the first time each one is seen, then a drain that grows sharply the closer it is. **Look (decided, 2026-12-26):** realistic people like the guard, with a **blank face**: brow, nose, cheeks and chin keep their shape, but the eyes, nostrils and mouth are sealed over with plain skin, with no brows or lashes. Four looks: a shopper, a man in a jacket, a man in a hoodie with the hood up, and an **exact copy of the guard** (uniform, cap, badge; no flashlight), which is how a watcher passes for him on a feed. **Head tilt (decided):** when the flashlight lands on one, its head slowly tilts over. **Watched, the body holds still (decided, 2026-12-26):** a standing one keeps facing wherever it faced when it froze, and only its head follows the player (as far as a neck turns); unwatched it turns to face them whole. See `scripts/watchers/README.md`.
- **Legend cycles (decided):** every threat is in the mall from the start, but only as a **hint** until its legend wakes; the note explains what the player already met. Hints: the girl in white and the shadow are seen far away and vanish the moment the player walks toward them or points the flashlight at them (the shadow's hint never hunts or catches); a watcher is one still, far figure now and then, gone when the player gets close. **What wakes a legend, for good:** reading its note (the shadow's note also needs some exploration first, so the player has learned to hide), or a **backup** after enough exploration, so a player who skips notes still meets every legend. **Below 50% sanity every threat is fully awake** (while it lasts). See `src/engine/legends.ts`.

## Save, load, and checkpoints

- **Auto-save checkpoint:** created whenever the player **enters the main atrium** (decided: not when leaving it). This is the "last checkpoint" the player returns to after being caught by the shadow.
- **Manual save and load:** available from the **pause menu**.
- **What a save stores (decided):** player position and current area, which notes were read, which legends are awake, whether the player holds the security office's key (kept in the last checkpoint at once when taken), and guard and exit progress. Sanity and flashlight charge are **not** saved (reset on load). Keep it small and versioned so saves survive updates.
- **Storage:** browser local storage, since the game is free and web-only. Keep it working if storage is blocked.
- **Manual saves (decided):** allowed anywhere except while the shadow is hunting the player.

## Opening and the guard

- **The guard is a real, ordinary mall worker.** He is not a ghost and not a manifestation of the mall. He is fictional (no real person); see the content guidelines.
- **Opening:** when the game starts, the guard is the first thing the player sees. He tells the player the mall is already closed for the day and they have to leave. He disappears once he is out of the player's camera view. The player is then alone in the mall.
- **Return:** he reappears later, once the player has done some scouting for an exit (the trigger is tied to exploration progress, not a timer).
- **Rounds:** he walks a loose patrol between fixed checkpoints (e.g., food court, an atrium, the garage stairwell door). The mall reshuffles the order, so the route is never the same twice.
- **Finding him is audio-first:** keys jingling, a radio crackling, footsteps, a flashlight beam far down a hall. Sound comes before sight.
- **Scouting him:** the security room monitors show him on a feed. The player decides whether to go meet him.
- **The mall interferes:** at low sanity the cues go quiet or point the wrong way. A watcher can pass for him on a camera feed, so the player has to check before trusting it.
- **Pity rule:** if the player has been lost for several minutes, the cues get clearer, so a long search doesn't become frustrating.
- **Meeting him** is the guard win condition (see "Winning").

## Failure

- **No combat and no health.** The player fails by being caught by the shadow. To avoid this, the player must stay quiet, hidden, and out of sight, with the flashlight off.
- **The shadow is the only threat that can catch the player.** The girl in white never chases, and the watchers drain sanity but never catch the player.
- **Being caught restarts the player at the last checkpoint** (see "Save, load, and checkpoints").
- **Other failure (decided):** sanity running out, anywhere (the mall or the garage), makes the player faint and wake at a random spot elsewhere in the mall, with some sanity back (not a restart).

## Winning

There are two ways to win. Either one ends the game.

### Finding the guard

- He escorts the player out; the player just follows, with no puzzle.
- **To the nearest exit (decided):** the shortest walk from where they meet, among the main entrance, the side exit (floor 1) and the north exit at the end of floor 2's narrow hall. He really walks there, up or down the stairs; no fade.
- **The mall fights to keep the player (decided):** during the walk the legends manifest, harder as the exit nears: the watchers gather, the girl in white waits on the way ahead, the shadow hunts (his flashlight gives the player away, so they must break off and hide), night noises, falling objects, flickering lights, and the radio's "mire atrás". See `src/engine/escort.ts`.
- **He sees nothing (decided):** he is an ordinary worker and the mall shows each visitor something different; he stays calm, a bit impatient, when the player stops.
- **Losing him (decided):** fall too far behind for too long, faint, or be caught by the shadow, and the mall takes him; he returns to his rounds elsewhere later and has to be found again.
- It is the easier, social ending, and it depends on luck, timing, and good scouting.
- **Ending tone:** the mall lets the player go.

### Finding an elusive exit

- **Each exit is seen first, then earned.** Following legend 2, the player sees it from afar (e.g., the main doors from an atrium railing, or a strip of street light at the end of a service corridor). The obvious route to it always leads somewhere else.
- **Each exit has a rule the player has to learn.** The rule is hinted at in the notes (legend 15) and in how the mall behaves. Starting ideas, none decided:
  - **Main entrance (decided, 2026-12-13):** "don't take your eyes off them". The mall only changes what nobody watches, so the doors stay open only while the player keeps them in sight: caught from far off (35 m or more, down the floor 1 east hall) their shutters roll up, and looking away even for a moment slams them shut, so the player starts again from far off. Live once the `puerta` note is read. Replaced "going up when the exit is below", which was confusing.
  - **Garage:** removed by Augusto on 2026-12-27 (it was the payphone, then a gate and a ramp to the street): the booth now holds the security office's key, and the garage's way out is back into the mall.
  - **Service corridor or dock door:** opens only after the mall has opened its sections in sequence.
- **Exits fade as sanity drops,** so the player needs enough composure to find them.
- **Count:** start with 3; any one wins. Build them in the order their areas get built. (Built: the main doors (keep them in sight). The garage exit was removed on 2026-12-27; the other two are not built.)
- **Ending tone:** the player understood the mall and got out on their own.

## Current priority: vertical slice

1. Replace the procedural world with one hand-built test room loaded from GLB, with working collision.
2. Self-moving doors: doors open, close, and slam on their own, triggered by script (and later by sanity).
3. The food court as the first real area (night noises: physics events that trigger when the player isn't looking), starting with the guard's opening scene.
4. Wrong-floor elevator → procedural parking garage with the recurring van.

Work in small, testable steps. Augusto playtests; after each feature, tell him exactly what to try and what to look for, since feel and scares can only be judged by playing.

## Content guidelines (must follow)

Some legends are tied to real tragedies and real people. When writing notes, dialogue, signage, events, or any content:

- **Never depict suicide** or use it as a scare.
- **No real crimes or real victims** (shootings, bodies found, muggings, taxi crimes). Fictionalize or omit.
- **No real names:** use fictional names for the mall (see "Real-world reference"), its businesses (e.g., the betting company, the TV station), and people (e.g., the TV host).
- **No sexual content** or prostitution rumors.
- The game draws on the **legends**, not the narration of the source YouTube video; never reproduce its script. Credit the video as a source.
- The minivan is generic, never a copy of the cartoon mystery van.

## Language

- In-world text (signs, labels such as "Salida", "Nivel", "Parqueo") is in **Costa Rican Spanish**, matching the real mall.
- UI and notes language: **Costa Rican Spanish**. Keep strings in one place so localization stays easy.

## Web performance rules

- Bake lighting where possible; keep the flashlight and only a few lights dynamic.
- Compress textures (KTX2) and keep the initial download small; load areas as the player moves.
- Respect the base project's quality presets; test on low-end and mobile settings.
- Avoid heavy post-processing that breaks on weak GPUs.

## Repository conventions

- **No Git LFS (decided):** binaries are committed as plain files. Everything `npm run assets` writes (`public/models/mall_blockout.glb`, `ao.png`, `props.json`, `nav.json` and `kit/*.glb`) is generated from `docs/floorplans/` and `scripts/`, so it is gitignored and rebuilt by `predev` (if any is missing) and `prebuild`. A hand-modeled file that replaces a generated one has to be committed and taken out of `.gitignore`. Revisit LFS if the repo passes about 500 MB.
- **Characters (decided):** realistic, built with Blender + MPFB (MakeHuman, CC0) and animated with CC0 clips (Quaternius' Universal Animation Library), all scripted (`scripts/guard/`, `scripts/girl/`, `scripts/watchers/`); no Adobe/Mixamo. Clothing MakeHuman lacks is modeled by script. The built `public/models/guard.glb`, `girl.glb` and `watchers/*.glb` are committed, since they need Blender to rebuild. The garage's parked cars are modeled by script in Blender too (`scripts/cars/`, decided 2026-12-16); their `scripts/cars/models/*.glb` are committed the same way.
- Reference photos of the real mall: `reference/photos/`.
- Design docs, floor plans, and legend notes: `docs/`.
- Update this file when decisions change (license status, seed choice, language, priorities).
