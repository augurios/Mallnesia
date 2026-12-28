# The watchers' models

`public/models/watchers/{shopper,jacket,hoodie,guardlike}.glb` are built by `scripts/watchers/build.sh` and
**committed** (they need Blender, so they are not part of `npm run assets`). Rebuild them only when a look changes:
`scripts/watchers/build.sh` builds all four, `scripts/watchers/build.sh hoodie` just one. Setup is the same as the
guard's (`scripts/guard/README.md`).

## Look (decided by Augusto)

Ordinary people, in the game's realistic style (like the guard), made wrong by one thing: **a blank face**. The shape
of a face stays (brow, a soft nose, cheeks, chin), but the eyes, nostrils and mouth are sealed over with plain skin, and
there are no eyebrows or eyelashes. Four looks:

- `shopper`: a woman in her forties, mauve top, jeans, ponytail.
- `jacket`: a man in his forties, a dark green vest over a dark shirt, jeans.
- `hoodie`: a younger man in a dark red hoodie, its hood up around the blank face, with drawstrings.
- `guardlike`: **an exact copy of the guard** (same body, uniform, cap and badge), faceless and without the flashlight:
  what lets a watcher pass for him on a camera feed.

In the game (`src/engine/watchers-view.ts`) they hold still poses: standing, or sitting (on a food court chair or a
bench). While watched the body holds still and only the head follows the player; when the flashlight lands on one, its
head slowly tilts over.

## Sources (all CC0)

- **Characters:** MPFB and the MakeHuman system assets: base bodies, skins (tinted), clothes `female_casualsuit01`,
  `male_casualsuit05` and `male_casualsuit01` (repainted), shoes `shoes05`, `shoes01` and `shoes06`, hair `ponytail01`
  and `short03` (the hoodie's hair is removed: the hood covers it). The guard-like is the guard's own build
  (`scripts/guard/build_guard.py --faceless`).
- **Hood:** our own, modeled by script in `hood.py` (MakeHuman has no hoodie): a grid of rows around the head, held off
  the skull, hair and suit, with an oval opening that narrows to a V at the neckline, a lining, a rolled hem, a seam to
  the body and drawstrings with aglets. The hoodie's body, cuffs, waistband and kangaroo pocket are painted onto the
  suit's texture.
- **Poses:** our own, authored in `poses.py` with IK from the rest pose: `stand` (arms hanging at the sides, palms
  toward the thighs; the hands start beside the thighs at the body's own mid-depth, then move out until the posed skin
  of the forearms and hands clears the posed torso, checked point by point (a sleeve may press 2 cm into the clothes
  it rests on): MakeHuman's bones run near the back of the body and along the top of the arms, so placing the bones
  alone sank the arms into the clothes. The palms' turn is shared between the wrists and a 45 degree roll of the whole
  arm, since either alone crumpled the wrist or twisted the upper arm out of the sleeve), `sit45` and `sit50` (seat
  heights of 0.45 and 0.50 m: the knees set at their width, since the legs' IK let them fall in and the thighs
  crossed. The hands rest flat on the thighs: each palm on its thigh's crest (found with rays at the posed trousers)
  or up to 6 cm out toward its outer top, its fingertips short of the kneecap. The elbow is placed by a search around
  the shoulder-to-wrist line, with the hand's place: the least bend at the wrist, the forearm along the thigh rather
  than across it, the elbow close to the body but clear of it, and the upper arm between hanging 12 degrees back and
  leaning 50 forward (swung further back, the elbows stuck out behind and the arms vanished into the body seen from
  the front; a hanging elbow left the men's forearms steep and their wrists bent back 50 degrees). The hand lies on
  its forearm's line, tipped down along the thigh, its skin centred on the spot and lowered until it touches (twice
  over: the fit moves the wrist). Then the posed skin of the forearm and the upper arm's lower half is tested against
  the body's surface, and wherever it sinks in, the hand slides out across the thigh (where the forearm clears a
  fuller belly and hips) and only then the elbow swings out; the armpit, where skin always meets the chest, and the
  hands, which rest on the lap, are not tested). The hands are aimed
  by their skin (the palm's middle to the fingers', and the palm's flat), not their bones: MakeHuman's hand bone
  points about 45 degrees off the hand and its wrist joint sits a few centimetres up the forearm, so hands aimed by
  the bone were left askew. Every pose relaxes the hands: MakeHuman's rest hands are splayed flat, so the fingers
  curl a little toward the palm and close up, and the thumb comes in beside the index finger (seated, the fingers
  lie along the thigh with only a third of that curl; curled, they propped the hand up like a claw). The retarget
  step needs one library clip to run (`Idle_Loop`, Quaternius' Universal Animation Library), which is then dropped.
- **Forearm twist bones:** MPFB's game rig has none, so a palm turned down (60 to 80 degrees of turn on a seated
  watcher) all landed at the wrist and wrung it. `poses.py` adds three per forearm (`lowerarm_twist_01..03_l/r`, at
  0.3, 0.6 and 0.9 of its length), hands the forearm's skin over to them by where it lies along the arm, and gives
  each its share of the hand's twist in every pose, so the wrist keeps a tenth of it; the last also takes 30% of the
  hand's bend, which softens the fold at the back of the wrist. The game reads no bone but `neck_01` and `head`, so
  the extra bones cost only their weights.

## Steps (`build.sh`)

1. `build_watcher.py <look>` (Blender), or `build_guard.py --faceless` for the guard-like: makes the character, then
   `blank_face.py` seals the face: each eye, the mouth and the nostrils is filled with a smooth patch of the
   surrounding skin (a harmonic fill that cannot fold), smoothed into the face, and its texture repainted from the
   skin around it. Then the body under the clothes is hidden (up to 10 cm under them, for loose sleeves, with the
   ragged edge filled in: skin left inside a sleeve pokes through when the arm turns), the clothes repainted
   (`common.py`; each piece of cloth, a UV island, is the trousers or the top as a whole, by the bones it follows and,
   for a piece in between, its colour: labelling triangles one by one made a zigzag at the hems; `PIECES_DEBUG=1`
   prints the pieces), the hood added (`hood.py`; the hoodie under it is hidden except where it moves with the
   shoulders), and glTF exported.
2. `scripts/guard/retarget.py --post scripts/watchers/poses.py`: the poses, baked to held clips.
3. `scripts/guard/finish.mts`: hair alpha-tested, vertex data quantized, meshopt compression.

`KEEP=<dir> scripts/watchers/build.sh` keeps the intermediate files.
