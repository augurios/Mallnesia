# Builds one of the watchers with MPFB (the MakeHuman plugin for Blender) and exports it as glTF. Everything MPFB and
# the MakeHuman system assets produce is CC0; the hoodie's hood and cords are our own (hood.py).
#
# Run (Blender 4.2+ with the MPFB extension and the makehuman_system_assets pack installed):
#   blender -b --python scripts/watchers/build_watcher.py -- <look> <out.glb> [<out.blend>]
# <look> is shopper, jacket or hoodie. The fourth look, guardlike, is the guard himself with a blank face: it is built
# by scripts/guard/build_guard.py --faceless.
#
# The watchers are ordinary people in what anyone wears to a mall, and every one of them has no face: skin pulled
# smooth over where the eyes, nostrils and mouth should be (blank_face.py). Feet on the floor, facing -y.
import os
import sys

import bpy
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
LOOK = argv[0] if argv else "jacket"
OUT_GLB = argv[1] if len(argv) > 1 else f"/tmp/watcher_{LOOK}.glb"
OUT_BLEND = argv[2] if len(argv) > 2 else None

sys.path.insert(0, os.path.dirname(__file__))
import blank_face  # noqa: E402
import common as c  # noqa: E402

from bl_ext.blender_org.mpfb.services.humanservice import HumanService  # noqa: E402

# Costa Rican mestizo, like the guard: mostly European and Indigenous features (MakeHuman's "asian" covers the latter)
RACE = {"caucasian": 0.6, "asian": 0.3, "african": 0.1}

# Age: 0.5 is 25 years, 1.0 is 90.
LOOKS = {
    # a woman of about forty, out shopping: a mauve tee, dark jeans, white sneakers, her hair tied back
    "shopper": {
        "phenotype": {"gender": 0.0, "age": 0.62, "muscle": 0.4, "weight": 0.62, "proportions": 0.5, "height": 0.42, "cupsize": 0.55, "firmness": 0.45},
        "skin": "middleage_caucasian_female.mhmat",
        "tint": (0.9, 0.77, 0.66),
        "hair": "ponytail01",
        "hair_tint": 0.35,
        "clothes": ["female_casualsuit01", "shoes05"],
    },
    # a man in his thirties: an olive quilted vest over a plain dark shirt, dark jeans, brown shoes
    "jacket": {
        "phenotype": {"gender": 1.0, "age": 0.6, "muscle": 0.55, "weight": 0.62, "proportions": 0.5, "height": 0.56, "cupsize": 0.5, "firmness": 0.5},
        "skin": "middleage_caucasian_male.mhmat",
        "tint": (0.8, 0.65, 0.54),
        "hair": "short03",
        "hair_tint": 0.4,
        "clothes": ["male_casualsuit05", "shoes01"],
    },
    # a young man of about twenty, in a dark red hoodie with the hood up, jeans, sneakers
    "hoodie": {
        "phenotype": {"gender": 1.0, "age": 0.44, "muscle": 0.45, "weight": 0.45, "proportions": 0.55, "height": 0.6, "cupsize": 0.5, "firmness": 0.5},
        "skin": "young_caucasian_male.mhmat",
        "tint": (0.87, 0.73, 0.62),
        "hair": "short02",
        "hair_tint": 0.3,
        "clothes": ["male_casualsuit01", "shoes06"],
    },
}
spec = LOOKS[LOOK]

HUMAN = {
    "name": LOOK,
    "phenotype": {**spec["phenotype"], "race": RACE},
    "targets": [],
    "rig": "game_engine",
    "eyes": "low-poly.mhclo",  # only to find the face by (blank_face.py); removed before export
    "eyebrows": "",
    "eyelashes": "",
    "teeth": "",
    "tongue": "",
    "hair": spec["hair"] + ".mhclo",
    "proxy": "",
    "clothes": [n + ".mhclo" for n in spec["clothes"]],
    "skin_mhmat": spec["skin"],
    "skin_material_type": "MAKESKIN",
    "eyes_material_type": "MAKESKIN",
    "clothes_material_type": "MAKESKIN",
    "skin_material_settings": {},
    "eyes_material_settings": {},
    "expressions": [],
}

settings = HumanService.get_default_deserialization_settings()
settings["subdiv_levels"] = 0
settings["mask_helpers"] = True
settings["detailed_helpers"] = False
settings["feet_on_ground"] = False  # see the guard: lifted after, armature and all

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
HumanService.deserialize_from_dict(HUMAN, settings)

rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
c.lift(rig)
objs = {o.name.split(".", 1)[1] if "." in o.name else o.name: o for o in bpy.data.objects}
body = objs["body"]
eyes = objs["low-poly"]
suit = objs[spec["clothes"][0]]
shoes = objs[spec["clothes"][1]]
hair = objs[spec["hair"]]

c.fit_fingers(rig, body)
face = blank_face.blank_face(body, eyes)
if LOOK == "hoodie":
    import hood  # noqa: E402

    hood.strip_collar(suit, rig)
c.hide_under(body, (suit, shoes), reach=0.1)  # (loose sleeves stand off the arm: the turned arm pushed skin through)

# ---- skin: tinted, the face painted plain ---------------------------------------------------------------------------
skin = c.pixels(c.texture_of(body))
skin[..., :3] *= np.array(spec["tint"])[None, None, :]
skin = blank_face.paint_face(body, skin, face)
c.set_material(body, c.simple_material(f"{LOOK}_skin", c.new_image(f"{LOOK}_skin", skin), None, 0.6))
bpy.data.objects.remove(eyes, do_unlink=True)

# ---- clothes ------------------------------------------------------------------------------------------------------
src = c.pixels(c.texture_of(suit))
h, w, _ = src.shape
pos, tri, bone = c.raster(suit, (h, w))
covered = tri >= 0
LEGS = ("thigh", "calf", "foot", "ball")


def tri_mean(values):
    """Per loop triangle, the mean of a per-texel value over its texels."""
    n = len(bone)
    s = np.bincount(tri[covered], weights=values[covered], minlength=n)
    k = np.bincount(tri[covered], minlength=n)
    return s / np.maximum(k, 1), k


r, g, b = src[..., 0], src[..., 1], src[..., 2]
is_leg = np.array([n.startswith(LEGS) for n in bone])
is_hip = np.array([n == "pelvis" for n in bone])
blueness, _ = tri_mean(b - r)
# what each triangle is: 0 the top, 1 the trousers, 2 the top's second fabric (the shirt under the jacket's vest)
kind = np.where(is_leg, 1, 0)
# the waist (pelvis-weighted): trousers where the texture is denim-blue like the legs, else the top's hem
leg_blue = float(np.median(blueness[is_leg])) if is_leg.any() else 0.2
top_blue = float(np.median(blueness[~is_leg & ~is_hip])) if (~is_leg & ~is_hip).any() else 0.0
label = np.where(covered, kind[np.maximum(tri, 0)], -1)
# decided per texel, not per triangle: the triangles cross the hem, and labelling them whole made it a zigzag. The texture's
# blueness (smoothed a little, over covered texels only) follows the real hem line.
cov = covered.astype(np.float32)[..., None]
bl = (b - r)[..., None] * cov
for _ in range(2):
    bl, cov_s = blank_face._box(bl, 2), blank_face._box(cov, 2)
    bl = bl / np.maximum(cov_s, 1e-6) * cov
hip_texel = covered & is_hip[np.maximum(tri, 0)]
label = np.where(hip_texel, np.where(np.abs(bl[..., 0] - leg_blue) < np.abs(bl[..., 0] - top_blue), 1, 0), label)
# better still, by the piece of cloth: the jacket's knit band is as blue as the jeans. Each UV island is the trousers or
# the top as most of its triangles away from the waist vote (by area in the texture); a mixed island keeps the above.
island = c.uv_islands(suit)
_, texels = tri_mean(np.ones((h, w), np.float32))
votes = ~is_hip & (texels > 0)
leg_share = np.bincount(island, weights=np.where(votes & is_leg, texels, 0)) / np.maximum(np.bincount(island, weights=np.where(votes, texels, 0)), 1)
has_vote = np.bincount(island, weights=votes.astype(float)) > 0
# in between (a jacket's front hanging over the thighs, small pieces at the hips): the island's colour decides
island_blue = np.bincount(island, weights=blueness * texels) / np.maximum(np.bincount(island, weights=texels), 1)
denim = np.abs(island_blue - leg_blue) < np.abs(island_blue - top_blue)
piece = np.where(has_vote & (leg_share > 0.85), 1, np.where(has_vote & ((leg_share < 0.15) | ~denim), 0, -1))
piece = np.where(has_vote & (piece < 0), 1, piece)
by_piece = piece[island][np.maximum(tri, 0)]
label = np.where(covered & (by_piece >= 0), by_piece, label)
import os
if os.environ.get("PIECES_DEBUG"):
    area = np.bincount(island, weights=texels)
    hip_area = np.bincount(island, weights=np.where(is_hip, texels, 0))
    for k in np.argsort(-area)[:20]:
        print("cloth island", k, int(area[k]), "leg", round(float(leg_share[k]), 2), "hip", round(float(hip_area[k] / max(area[k], 1)), 2), "blue", round(float(island_blue[k]), 3), "->", piece[k])
print("cloth pieces:", int((piece == 1).sum()), "trousers,", int((piece == 0).sum()), "top,", int((piece == -1).sum()), "waist only")
if LOOK == "jacket":
    # the shirt under the jacket (seen at the open front and below the hem) is striped red and black: per texel, where
    # the red stripes are thick around it (the black ones between them included)
    stripes = ((r - g) > 0.06).astype(np.float32)[..., None]
    for _ in range(2):
        stripes = blank_face._box(stripes, 3)
    label = np.where(covered & (label == 0) & (stripes[..., 0] > 0.18), 2, label)
label = c.grow(label, covered)
L = c.lum(src)


def ref(k):
    sel = label == k
    return float(np.median(L[sel])) if sel.any() else 0.3


out = src.copy()
if LOOK == "shopper":
    top = c.recolor(src, (0.47, 0.4, 0.53), 0.75, 1.12, 0.8, ref(0))  # the logo and trims fold into the plain cloth
    jeans = src[..., :3] * 0.55 + c.lum(src)[..., None] * 0.08  # a darker wash
    out[..., :3] = np.where((label == 1)[..., None], jeans, top)
elif LOOK == "jacket":
    vest = c.recolor(src, (0.23, 0.29, 0.21), 0.72, 1.2, 1.0, ref(0))
    shirt = c.recolor(src, (0.17, 0.17, 0.19), 0.9, 1.05, 0.25, ref(2))  # the stripes pressed out of it
    jeans = c.recolor(src, (0.12, 0.13, 0.155), 0.7, 1.35, 0.6, ref(1))
    out[..., :3] = np.select([(label == 1)[..., None], (label == 2)[..., None]], [jeans, shirt], vest)
elif LOOK == "hoodie":
    out[..., :3] = hood.paint_hoodie(src, label, pos, tri, bone, rig)
c.set_material(suit, c.simple_material(f"{LOOK}_clothes", c.new_image(f"{LOOK}_clothes", out), c.texture_of(suit, "normalmapTexture"), 0.9))

sh = c.pixels(c.texture_of(shoes))
if LOOK == "hoodie":
    sh[..., :3] = sh[..., :3] * 0.45 + c.lum(sh)[..., None] * 0.15  # the blue sneakers worn dull
elif LOOK == "shopper":
    sh[..., :3] *= np.array([0.86, 0.85, 0.82])  # off-white, scuffed
c.set_material(shoes, c.simple_material(f"{LOOK}_shoes", c.new_image(f"{LOOK}_shoes", sh, 512), None, 0.6))

hp = c.pixels(c.texture_of(hair))
hp[..., :3] *= spec["hair_tint"]  # dark, nearly black
c.set_material(hair, c.simple_material(f"{LOOK}_hair", c.new_image(f"{LOOK}_hair", hp, 512), None, 0.8, alpha=True))

if LOOK == "hoodie":
    hood.add_hood(rig, body, suit, hair, face)
    bpy.data.objects.remove(hair, do_unlink=True)  # all of it under the hood (fitted round it, so it can go now)

bpy.ops.object.select_all(action="DESELECT")
if OUT_BLEND:
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format="GLB",
    use_selection=True,
    export_apply=True,  # applies the masks: the helpers and the body under the clothes
    export_skins=True,
    export_morph=False,
    export_animations=False,
    export_yup=True,
    export_image_format="JPEG",
    export_jpeg_quality=85,
)
print("exported", OUT_GLB)
