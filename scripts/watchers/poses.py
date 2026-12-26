# The watchers' poses, authored by script: they are only ever seen holding still, so each is a single held frame.
#   stand   bolt upright, weight even, arms hanging straight at the sides, head level: the stillness of a mannequin
#   sit45   sitting bolt upright on a seat 0.45 m high (the food court chairs), hands flat on the thighs, feet flat
#   sit50   the same on a seat 0.50 m high (the red benches)
# Seat heights follow SEATS in src/engine/watchers.ts. The hips (the pelvis bone's head) are over the model's origin,
# so the game puts the origin on the seat's plan point, at floor level.
#
# Run by scripts/guard/retarget.py as its --post step (it provides `rig`, `made` and `scene`); the baked idle is
# replaced by these clips (only they are exported).
import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

SEATS = (0.45, 0.50)

mw = rig.matrix_world  # noqa: F821 (provided by retarget.py)
bones = rig.data.bones  # noqa: F821
pbs = rig.pose.bones  # noqa: F821
idle = next(a for a in made if a.name == "idle")  # noqa: F821


def world(name, which="head"):
    b = bones[name]
    return mw @ (b.head_local if which == "head" else b.tail_local)


def local_rot(name, axis_world, angle):
    rest = (mw @ bones[name].matrix_local).to_3x3().normalized()
    return Quaternion(rest.inverted() @ Vector(axis_world), angle)


# the base of every pose: MPFB's rest (upright; the library's idle slouches, the chest forward, the head bowed). The
# arms and legs are placed by IK below.
rig.animation_data.action = None  # noqa: F821
for pb in pbs:
    pb.matrix_basis = Matrix.Identity(4)
base = {pb.name: (Vector(), Quaternion()) for pb in pbs}


def apply_base(adds=None):
    for pb in pbs:
        loc, q = base[pb.name]
        pb.location = loc
        if adds and pb.name in adds:
            q = q @ adds[pb.name]
        pb.rotation_quaternion = q


def bake():
    """The current (constrained) pose, read back as plain local transforms."""
    bpy.context.view_layer.update()
    out = {}
    for pb in pbs:
        m = rig.convert_space(pose_bone=pb, matrix=pb.matrix, from_space="POSE", to_space="LOCAL")  # noqa: F821
        loc, q, _ = m.decompose()
        out[pb.name] = (loc, q)
    return out


def held_clip(name, frame):
    """A clip that holds one pose (two identical keys, so every exporter keeps it)."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data.action = act  # noqa: F821
    for f in (0, 1):
        for pb in pbs:
            loc, q = frame[pb.name]
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=f, group=pb.name)
            if pb.name == "pelvis":
                pb.location = loc
                pb.keyframe_insert("location", frame=f, group=pb.name)
    rig.animation_data.action = None  # noqa: F821
    return act


created = []


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)  # noqa: F821
    e.location = loc
    created.append(e)
    return e


# ---- sit --------------------------------------------------------------------------------------------------------------
# how far the hip joints sit above the seat: the thigh's radius below its bone (the flesh it sits on), from the mesh
body = next(o for o in bpy.data.objects if o.type == "MESH" and o.name.endswith(".body"))
gi = body.vertex_groups["thigh_l"].index
h0, h1 = world("thigh_l"), world("thigh_l", "tail")
axis = (h1 - h0).normalized()
radii = []
for v in body.data.vertices:
    if any(g.group == gi and g.weight > 0.9 for g in v.groups):
        p = body.matrix_world @ v.co
        t = (p - h0).dot(axis) / (h1 - h0).length
        if 0.3 < t < 0.6:
            radii.append(((p - h0) - axis * (p - h0).dot(axis)).length)
r_thigh = float(np.percentile(radii, 60)) + 0.01  # with the cloth and the seat's give
thigh_len = (h1 - h0).length
ankle_h = world("foot_l").z  # the ankle's height standing (the feet flat)
print(f"sit: thigh radius {r_thigh:.3f}, thigh {thigh_len:.3f}, ankle {ankle_h:.3f}")

pelvis_rest = world("pelvis")
hip_w = abs(world("thigh_l").x)
cons = []
targets = {}
for s, sx in (("l", 1), ("r", -1)):
    targets[s] = {
        "ankle": empty(f"ankle_{s}", Vector((0, 0, 0))),
        "knee": empty(f"knee_{s}", Vector((0, 0, 0))),
        "toe": empty(f"toe_{s}", Vector((0, 0, 0))),
        "wrist": empty(f"wrist_{s}", Vector((0, 0, 0))),
        "elbow": empty(f"elbow_{s}", Vector((0, 0, 0))),
        "tips": empty(f"tips_{s}", Vector((0, 0, 0))),
        "palm": empty(f"palm_{s}", Vector((0, 0, 0))),
    }
    t = targets[s]
    ik = pbs[f"calf_{s}"].constraints.new("IK")
    ik.target, ik.pole_target, ik.chain_count, ik.pole_angle = t["ankle"], t["knee"], 2, math.radians(-90)
    ft = pbs[f"foot_{s}"].constraints.new("DAMPED_TRACK")
    ft.target, ft.track_axis = t["toe"], "TRACK_Y"
    ak = pbs[f"lowerarm_{s}"].constraints.new("IK")
    ak.target, ak.pole_target, ak.chain_count, ak.pole_angle = t["wrist"], t["elbow"], 2, math.radians(-90)
    ak.use_tail = True
    dt = pbs[f"hand_{s}"].constraints.new("DAMPED_TRACK")
    dt.target, dt.track_axis = t["tips"], "TRACK_Y"
    lt = pbs[f"hand_{s}"].constraints.new("LOCKED_TRACK")
    lt.target, lt.lock_axis, lt.track_axis = t["palm"], "LOCK_Y", "TRACK_Z"
    cons += [(f"calf_{s}", ik), (f"foot_{s}", ft), (f"lowerarm_{s}", ak), (f"hand_{s}", dt), (f"hand_{s}", lt)]

# ---- stand ----------------------------------------------------------------------------------------------------------
# the legs as they rest; the arms hanging straight down at the sides, a hand's width out from the thighs, palms in
arm_len = (world("upperarm_l", "tail") - world("upperarm_l")).length + (world("lowerarm_l", "tail") - world("lowerarm_l")).length
for s, sx in (("l", 1), ("r", -1)):
    t = targets[s]
    sh = world(f"upperarm_{s}")
    t["ankle"].location = world(f"foot_{s}")
    t["knee"].location = world(f"calf_{s}") + Vector((0, -0.5, 0))
    t["toe"].location = world(f"ball_{s}") + (world(f"ball_{s}") - world(f"foot_{s}")) * 2
    wrist = Vector((sx * (hip_w + 0.1), sh.y + 0.01, sh.z - arm_len * 0.985))
    t["wrist"].location = wrist
    t["elbow"].location = Vector((sx * (hip_w + 0.12), sh.y + 0.45, sh.z - arm_len * 0.45))
    t["tips"].location = wrist + Vector((sx * 0.005, -0.01, -0.3))
    t["palm"].location = wrist + Vector((-sx * 0.3, 0, 0))
apply_base({"head": local_rot("head", (1, 0, 0), math.radians(2))})  # the chin a touch down: looking at you
stand = held_clip("stand", bake())

sits = []
for seat in SEATS:
    hips_z = seat + r_thigh
    knee_y = -thigh_len * 0.97  # the knees forward (the model faces -y), a little short of the thigh's full length
    for s, sx in (("l", 1), ("r", -1)):
        t = targets[s]
        kx = sx * (hip_w + 0.02)  # knees a little wider than the hips
        t["ankle"].location = Vector((kx + sx * 0.01, knee_y - 0.04, ankle_h))
        t["knee"].location = Vector((kx, knee_y - 0.5, hips_z + 0.1))
        t["toe"].location = Vector((kx + sx * 0.03, knee_y - 0.3, 0.0))
        # the hands flat on the thighs, two thirds of the way to the knees, fingers toward the knees
        top = hips_z + r_thigh * 0.85
        wy = knee_y * 0.55
        t["wrist"].location = Vector((sx * (hip_w + 0.0), wy, top + 0.025))
        t["tips"].location = Vector((sx * (hip_w + 0.01), wy - 0.3, top - 0.01))
        t["palm"].location = Vector((sx * (hip_w + 0.0), wy, top - 0.3))
        t["elbow"].location = Vector((sx * 0.45, 0.25, hips_z + 0.25))
    # the pelvis lowered onto the seat, over the origin (the hips' plan point); the back straight, the head level
    pb = pbs["pelvis"]
    apply_base({
        "spine_01": local_rot("spine_01", (1, 0, 0), math.radians(-3)),
        "head": local_rot("head", (1, 0, 0), math.radians(2)),
    })
    rest_loc = bones["pelvis"].matrix_local.translation
    # (the hips' height is the hip joints'; the pelvis bone's head sits a little off them)
    target = rig.matrix_world.inverted() @ Vector((0, 0, hips_z - (world("thigh_l").z - pelvis_rest.z)))  # noqa: F821
    # the pelvis bone's location channel is in its own rest frame
    pb.location = bones["pelvis"].matrix_local.to_3x3().inverted() @ (target - rest_loc)
    frame = bake()
    sits.append(held_clip(f"sit{int(round(seat * 100))}", frame))
    print(f"sit{int(round(seat * 100))}: hips at {hips_z:.3f}")

for name, c in cons:
    pbs[name].constraints.remove(c)
for e in created:
    bpy.data.objects.remove(e, do_unlink=True)
for pb in pbs:
    pb.matrix_basis = Matrix.Identity(4)

made.remove(idle)  # noqa: F821
made += [stand, *sits]  # noqa: F821
print("poses:", ", ".join(a.name for a in made))  # noqa: F821
