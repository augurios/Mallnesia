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
from mathutils.bvhtree import BVHTree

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
    leg_iks = globals().setdefault("leg_iks", [])
    leg_iks.append((s, ik))
    cons += [(f"calf_{s}", ik), (f"foot_{s}", ft), (f"lowerarm_{s}", ak), (f"hand_{s}", dt), (f"hand_{s}", lt)]
    palms = [c for c in cons if c[1].type == "LOCKED_TRACK"]
    arm_iks = [(n[-1], c) for n, c in cons if n.startswith("lowerarm")]

# ---- stand ----------------------------------------------------------------------------------------------------------
# the legs as they rest; the arms hanging straight down at the sides, just clear of the hips and thighs, palms in
arm_len = (world("upperarm_l", "tail") - world("upperarm_l")).length + (world("lowerarm_l", "tail") - world("lowerarm_l")).length
# the hands beside the thighs, at the body's mid-depth, just clear of the widest the body and clothes get over the
# forearm's height (a fixed hand's width from the hip joints sank the shopper's arms into her hips: they showed behind);
# then moved out until the posed skin clears the torso (see arm_overlap)
ARM = ("clavicle", "upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky")


def torso_points(o):
    """The mesh's points that do not move with the arms (in the rest pose the arms hang over the hips' height)."""
    arm = {g.index for g in o.vertex_groups if g.name.startswith(ARM)}
    return [o.matrix_world @ v.co for v in o.data.vertices if sum(e.weight for e in v.groups if e.group in arm) < 0.2]


# the watcher's own meshes (the animation library's mannequin is in the scene too)
dressed = [o for o in bpy.data.objects if o.type == "MESH" and o.find_armature() == rig and o.vertex_groups and not o.name.lower().endswith(("hair", "eyes", "eyebrows", "eyelashes"))]  # noqa: F821
side_co = np.array([p for o in dressed for p in torso_points(o)])
hip_y = world("thigh_l").y


def group_weight(o, prefixes):
    ids = {g.index for g in o.vertex_groups if g.name.startswith(prefixes)}
    return np.array([sum(e.weight for e in v.groups if e.group in ids) for v in o.data.vertices])


# per mesh: how much each vertex moves with any arm, and with each forearm and hand (the upper arm's skin runs into
# the armpit, where the chest's own points carry its weight)
arm_w = {o.name: group_weight(o, ARM) for o in dressed}
side_w = {s: {o.name: group_weight(o, (f"lowerarm_{s}", f"hand_{s}")) for o in dressed} for s in ("l", "r")}


def shown(o):
    """Which vertices the mesh's masks keep (the body's helper geometry and the skin under the clothes go)."""
    keep = np.ones(len(o.data.vertices), bool)
    for md in o.modifiers:
        if md.type == "MASK" and md.mode == "VERTEX_GROUP" and md.vertex_group in o.vertex_groups:
            gi = o.vertex_groups[md.vertex_group].index
            inside = np.array([any(e.group == gi and e.weight > md.threshold for e in v.groups) for v in o.data.vertices])
            keep &= ~inside if md.invert_vertex_group else inside
    return keep


visible = {o.name: shown(o) for o in dressed}


def place_hand(s, wrist):
    sx = 1 if s == "l" else -1
    sh = world(f"upperarm_{s}")
    t = targets[s]
    t["wrist"].location = wrist
    t["elbow"].location = Vector((sx * (hip_w + 0.12), sh.y + 0.45, sh.z - arm_len * 0.45))
    t["tips"].location = wrist + Vector((-sx * 0.07, -0.01, -0.3))  # the hand falls in along the thigh
    t["palm"].location = wrist + Vector((-sx * 0.3, 0, 0))


def posed():
    """Every visible vertex of the watcher's meshes where the current pose puts it (world space; hidden ones NaN)."""
    # (only the skinning, with the masks applied by hand: as modifiers they would change the vertex count)
    off = [md for o in dressed for md in o.modifiers if md.type != "ARMATURE" and md.show_viewport]
    for md in off:
        md.show_viewport = False
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    co = {}
    for o in dressed:
        e = o.evaluated_get(dg)
        m = e.to_mesh()
        mw_o = np.array(o.matrix_world)
        p = np.empty(len(m.vertices) * 3, np.float32)
        m.vertices.foreach_get("co", p)
        p = p.reshape(-1, 3) @ mw_o[:3, :3].T + mw_o[:3, 3]
        e.to_mesh_clear()
        co[o.name] = np.where(visible[o.name][:, None], p, np.nan)
    for md in off:
        md.show_viewport = True
    return co


def arm_overlap(margin=0.008):
    """For each side, how far the hand has to move out so the posed forearm and hand clear the posed torso: each of
    their points must lie outside the torso's points at its height and depth, by a margin (a point part way
    down the arm moves out by that part of the hand's move)."""
    co = posed()
    torso = np.concatenate([co[n][arm_w[n] < 0.05] for n in co])
    need = {}
    for s, sx in (("l", 1), ("r", -1)):
        sh = world(f"upperarm_{s}")
        wz = targets[s]["wrist"].location.z
        arm = np.concatenate([co[n][side_w[s][n] > 0.5] for n in co])
        # skin has to clear everything; a sleeve may press a little into the clothes it rests on (a padded jacket's
        # cuffs clearing its own hem held the arms out stiff)
        give = np.concatenate([np.full(int((side_w[s][n] > 0.5).sum()), 0.0 if n.endswith(".body") else 0.02) for n in co])
        keep = (arm[:, 2] < sh.z - 0.2) & (arm[:, 2] > wz - 0.05)
        arm, give = arm[keep], give[keep]
        tor = torso[torso[:, 0] * sx > 0.02]
        worst = 0.0
        for a, g in zip(arm, give):
            near = tor[(np.abs(tor[:, 2] - a[2]) < 0.015) & (np.abs(tor[:, 1] - a[1]) < 0.025)]
            if not len(near):
                continue
            pen = float(np.max(near[:, 0] * sx)) + margin - g - a[0] * sx
            if pen > 0:
                f = max((sh.z - a[2]) / (sh.z - wz), 0.35)
                worst = max(worst, pen / f)
        need[s] = worst
    return need


# ---- hands --------------------------------------------------------------------------------------------------------
# MakeHuman's rest hands are splayed flat, which reads as fake at once: every pose curls the fingers a little toward
# the palm (more toward the little finger), closes their spread and brings the thumb in beside the index finger
CURL = {"index": (10, 16, 10), "middle": (13, 20, 12), "ring": (16, 23, 14), "pinky": (20, 26, 16)}
CLOSE = 0.6  # of each finger's spread from the middle finger, in the palm's plane


def relaxed_fingers():
    adds = {}
    for side in ("l", "r"):
        if f"middle_01_{side}" not in bones:
            continue

        def d(name):
            return (world(name, "tail") - world(name)).normalized()

        knuckles = world(f"pinky_01_{side}") - world(f"index_01_{side}")
        palm_n = knuckles.cross(d(f"middle_01_{side}")).normalized()
        # the palm's side is the side the thumb sits on
        if palm_n.dot(world(f"thumb_02_{side}", "tail") - world(f"index_01_{side}")) < 0:
            palm_n = -palm_n
        mid = d(f"middle_01_{side}")
        for f, angles in CURL.items():
            for k, a in enumerate(angles, 1):
                name = f"{f}_0{k}_{side}"
                q = local_rot(name, d(name).cross(palm_n), math.radians(a))
                if k == 1 and f != "middle":
                    y = d(name)
                    yp, mp = y - palm_n * y.dot(palm_n), mid - palm_n * mid.dot(palm_n)
                    ang = yp.angle(mp, 0.0)
                    if ang > 1e-3:
                        q = local_rot(name, yp.cross(mp), ang * CLOSE) @ q
                adds[name] = q
        # the thumb in toward the index finger, its joints a touch bent
        th, ix = d(f"thumb_01_{side}"), d(f"index_01_{side}")
        adds[f"thumb_01_{side}"] = local_rot(f"thumb_01_{side}", th.cross(ix), th.angle(ix) * 0.55)
        for k, a in ((2, 4), (3, 8)):
            name = f"thumb_0{k}_{side}"
            adds[name] = local_rot(name, d(name).cross(palm_n), math.radians(a))
    return adds


fingers = relaxed_fingers()

# a first placement, refined below
for s, sx in (("l", 1), ("r", -1)):
    t = targets[s]
    sh = world(f"upperarm_{s}")
    t["ankle"].location = world(f"foot_{s}")
    t["knee"].location = world(f"calf_{s}") + Vector((0, -0.5, 0))
    t["toe"].location = world(f"ball_{s}") + (world(f"ball_{s}") - world(f"foot_{s}")) * 2
    wz = sh.z - arm_len * 0.985
    band = side_co[(side_co[:, 2] > wz - 0.02) & (side_co[:, 2] < wz + 0.3) & (np.abs(side_co[:, 1] - hip_y) < 0.15) & (side_co[:, 0] * sx > 0.04)]
    widest = float(np.max(band[:, 0] * sx)) if len(band) else hip_w + 0.07
    # front to back, the bones run near the body's back (on the shopper the clothes go from -0.15 to +0.08 m about
    # the hip joints): the hand hangs at the body's own mid-depth there, a touch forward
    deep = side_co[(side_co[:, 2] > wz - 0.02) & (side_co[:, 2] < wz + 0.3) & (side_co[:, 0] * sx > 0.04)]
    mid_y = float(np.percentile(deep[:, 1], 2) + np.percentile(deep[:, 1], 98)) / 2 if len(deep) else hip_y
    wrist = Vector((sx * max(widest + 0.04, hip_w + 0.06), mid_y - 0.015, wz))
    print(f"stand {s}: widest {widest:.3f}, wrist x {wrist.x:.3f}, y {wrist.y:.3f} (shoulder y {sh.y:.3f})")
    place_hand(s, wrist)
apply_base({"head": local_rot("head", (1, 0, 0), math.radians(2)), **fingers})  # the chin a touch down: looking at you
# palms toward the thighs, the turn shared out: half by the wrists (all of it there crumpled them), the rest by rolling
# the whole arm 45 degrees about the shoulder-to-wrist line (all of it there twisted the upper arm out of the sleeve)
for _, c in palms:
    c.influence = 0.5
for s, c in arm_iks:
    c.pole_angle = math.radians(-90 + (45 if s == "l" else -45))
# the bones run along the arm's top in the rest pose (arms out and down), so hanging, the flesh sits inward of them:
# the posed skin is checked against the posed torso and the hands moved out until every point of the arm clears it
for it in range(6):
    need = arm_overlap()
    print(f"stand pass {it}: overlap l {need['l']:.3f}, r {need['r']:.3f}")
    if max(need.values()) < 0.002:
        break
    for s, sx in (("l", 1), ("r", -1)):
        if need[s] > 0:
            place_hand(s, targets[s]["wrist"].location + Vector((sx * (need[s] + 0.003), 0, 0)))
for s in ("l", "r"):
    print(f"stand {s}: wrist at {tuple(round(v, 3) for v in targets[s]['wrist'].location)}")
stand = held_clip("stand", bake())
for _, c in palms:
    c.influence = 1
for _, c in arm_iks:
    c.pole_angle = math.radians(-90)

# ---- sit: the hands -------------------------------------------------------------------------------------------------
# the hands resting on the thighs: each palm on the crest of its thigh as posed (rays at the trousers), two thirds of
# the way to the knee (nearer the hips the elbows splayed out), fingers along the thigh and a touch in; then its skin
# centred over the crest and lowered until the palm just touches
hand_w = {s: {o.name: group_weight(o, (f"hand_{s}",)) for o in dressed} for s in ("l", "r")}
thigh_w = {s: {o.name: group_weight(o, (f"thigh_{s}",)) for o in dressed} for s in ("l", "r")}
# the wrist joint to the middle of the palm (the knuckles are the fingers' first joints)
palm_off = (world("middle_01_l") - world("hand_l")).length * 0.55


def sit_hand(s, wrist, fwd):
    t = targets[s]
    t["wrist"].location = wrist
    t["tips"].location = wrist + fwd * 0.3 + Vector((0, 0, -0.02))
    t["palm"].location = wrist + Vector((0, 0, -0.3))


def thigh_surfaces():
    """Each thigh's surface as posed, to cast rays at (only what moves with it: a shirt or jacket hanging above is no
    seat for the hand, and the other thigh is not this hand's), and every point as posed."""
    co = posed()
    trees = {}
    for side in ("l", "r"):
        verts, faces = [], []
        for o in dressed:
            n = o.name
            ok = visible[n] & (arm_w[n] < 0.05) & (thigh_w[side][n] > 0.3)
            base = len(verts)
            idx = np.full(len(ok), -1)
            idx[ok] = np.arange(int(ok.sum())) + base
            verts += [tuple(map(float, v)) for v in co[n][ok]]
            for f in o.data.polygons:
                ids = [idx[k] for k in f.vertices]
                if min(ids) >= 0:
                    faces.append(ids)
        trees[side] = BVHTree.FromPolygons(verts, faces)
    return trees, co


def surface_z(tree, x, y, above):
    hit = tree.ray_cast(Vector((x, y, above)), Vector((0, 0, -1)), 1.0)[0]
    return None if hit is None else hit.z


def split_wrist_twist(frame, share=0.5):
    """Turning a palm down onto a thigh twists the hand against the forearm, and all of it at the wrist crumples the
    skin there: `share` of it goes to the forearm instead, rolled about its own axis (the wrist does not move), with the
    hand turned back so it stays where it is."""
    for side in ("l", "r"):
        la, hd = f"lowerarm_{side}", f"hand_{side}"
        loc_h, q_h = frame[hd]
        tw = 2 * math.atan2(q_h.y, q_h.w)
        tw = (tw + math.pi) % (2 * math.pi) - math.pi
        rest = (bones[la].matrix_local.inverted() @ bones[hd].matrix_local).to_quaternion()
        roll = Quaternion((0, 1, 0), tw * share)
        loc_l, q_l = frame[la]
        frame[la] = (loc_l, q_l @ roll)
        q2 = rest.inverted() @ roll.inverted() @ rest @ q_h
        frame[hd] = (loc_h, q2)
        left = (2 * math.atan2(q2.y, q2.w) + math.pi) % (2 * math.pi) - math.pi
        print(f"  wrist {side}: twist {math.degrees(tw):.0f} -> {math.degrees(left):.0f} degrees")


sits = []
knee_x = {}
for seat in SEATS:
    hips_z = seat + r_thigh
    knee_y = -thigh_len * 0.97  # the knees forward (the model faces -y), a little short of the thigh's full length
    for s, sx in (("l", 1), ("r", -1)):
        t = targets[s]
        kx = sx * max(hip_w + 0.02, r_thigh * 1.25)  # knees a little wider than the hips, and the thighs never meet
        knee_x[s] = kx
        t["ankle"].location = Vector((kx + sx * 0.01, knee_y - 0.04, ankle_h))
        t["knee"].location = Vector((kx, knee_y - 0.5, hips_z + 0.1))
        t["toe"].location = Vector((kx + sx * 0.03, knee_y - 0.3, 0.0))
        t["elbow"].location = Vector((sx * 0.45, 0.25, hips_z + 0.25))
        # a first guess for the hands (replaced once the thighs are measured)
        top = hips_z + r_thigh * 0.85
        sit_hand(s, Vector((sx * hip_w, knee_y * 0.55, top + 0.03)), Vector((0, -1, 0)))
    # the pelvis lowered onto the seat, over the origin (the hips' plan point); the back straight, the head level
    pb = pbs["pelvis"]
    apply_base({
        "spine_01": local_rot("spine_01", (1, 0, 0), math.radians(-3)),
        "head": local_rot("head", (1, 0, 0), math.radians(2)),
        **fingers,
    })
    rest_loc = bones["pelvis"].matrix_local.translation
    # (the hips' height is the hip joints'; the pelvis bone's head sits a little off them)
    target = rig.matrix_world.inverted() @ Vector((0, 0, hips_z - (world("thigh_l").z - pelvis_rest.z)))  # noqa: F821
    # the pelvis bone's location channel is in its own rest frame
    pb.location = bones["pelvis"].matrix_local.to_3x3().inverted() @ (target - rest_loc)
    # the arms rolled 60 degrees about the shoulder-to-wrist line: the elbows still out at the sides, and a palm
    # turned down needs about 70 degrees of twist at the wrist instead of 120 (shared with the forearm, see below)
    for side, c in arm_iks:
        c.pole_angle = math.radians(-90 + (60 if side == "l" else -60))
    # the knees where they were meant to be: the legs' IK leaves them falling in (knock-kneed, the thighs crossing), so
    # each leg is rolled about its hip-to-ankle line until its knee is at its width
    for side, ik in leg_iks:
        want = knee_x[side]
        best = None
        for a in range(-90, 91, 5):
            ik.pole_angle = math.radians(-90 + a)
            bpy.context.view_layer.update()
            kn = rig.matrix_world @ pbs[f"calf_{side}"].head  # noqa: F821
            if best is None or abs(kn.x - want) < best[0]:
                best = (abs(kn.x - want), a, kn.x)
        ik.pole_angle = math.radians(-90 + best[1])
        print(f"  knee {side}: roll {best[1]}, x {best[2]:.3f} (meant {want:.3f})")
    trees, _ = thigh_surfaces()
    fwds, crest_x = {}, {}
    for s, sx in (("l", 1), ("r", -1)):
        h0 = rig.matrix_world @ pbs[f"thigh_{s}"].head  # noqa: F821
        h1 = rig.matrix_world @ pbs[f"thigh_{s}"].tail  # noqa: F821
        c = h0.lerp(h1, 0.68)
        # the thigh's crest across it there, by rays (the bone runs toward the thigh's outside: a palm over it slid
        # off; the men's trousers have too few vertices to take the highest of them)
        prof = [(x, surface_z(trees[s], x, c.y, c.z + 0.4)) for x in np.arange(c.x - 0.1, c.x + 0.1, 0.004)]
        prof = [(x, z) for x, z in prof if z is not None]
        if prof:
            top = max(z for _, z in prof)
            cx = float(np.mean([x for x, z in prof if z > top - 0.006]))
        else:
            cx, top = c.x, c.z + r_thigh
        crest_x[s] = cx
        print(f"  {s}: thigh bone x {c.x:.3f}, crest x {cx:.3f}, top {top:.3f}, knee x {h1.x:.3f}")
        along = Vector((h1.x - h0.x, h1.y - h0.y, 0)).normalized()
        fwds[s] = (along + Vector((-sx * 0.15, 0, 0))).normalized()
        sit_hand(s, Vector((cx, c.y, top)) - fwds[s] * palm_off + Vector((0, 0, 0.03)), fwds[s])
    # the palm's own skin centred over the crest (it hangs off the bones), then down (or up) until its lowest point
    # just touches the thigh under it
    for it in range(6):
        trees, co = thigh_surfaces()
        moved = 0.0
        for s in ("l", "r"):
            hand = np.concatenate([co[n][hand_w[s][n] > 0.5] for n in co])
            hand = hand[~np.isnan(hand[:, 0])]
            dx = crest_x[s] - float(np.mean(hand[:, 0]))
            gaps = []
            for h in hand:
                z = surface_z(trees[s], float(h[0]), float(h[1]), float(h[2]) + 0.3)
                if z is not None:
                    gaps.append(float(h[2]) - z)
            dz = min(gaps) - 0.004 if gaps else 0.0
            moved = max(moved, abs(dz), abs(dx))
            sit_hand(s, targets[s]["wrist"].location + Vector((dx, 0, -dz)), fwds[s])
        print(f"sit{int(round(seat * 100))} hands pass {it}: moved {moved:.3f}")
        if moved < 0.002:
            break
    frame = bake()
    split_wrist_twist(frame)
    sits.append(held_clip(f"sit{int(round(seat * 100))}", frame))
    for _, c in arm_iks + leg_iks:
        c.pole_angle = math.radians(-90)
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
