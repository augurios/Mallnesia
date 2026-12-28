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

# ---- forearm twist bones ------------------------------------------------------------------------------------------
# MPFB's game rig has none, so a palm turned down (about 130 degrees of turn on a seated watcher) all lands at the
# wrist and wrings it like a sweet wrapper. Three twist bones along each forearm, children of it, carry the turn
# along it the way the forearm's bones roll in a real arm; each takes its share of the hand's own twist, and the
# forearm's skin passes from one to the next by where it lies along the arm (the elbow's stays on the forearm bone).
TWIST = (0.3, 0.6, 0.9)  # each bone's place along the forearm, and its share of the hand's twist
TWIST_FROM = 0.08  # the skin nearer the elbow than this stays on the forearm bone itself
WRIST_BEND = 0.3  # of the hand's bend taken by the last twist bone


def twist_name(k, s):
    return f"lowerarm_twist_0{k}_{s}"


bpy.context.view_layer.objects.active = rig  # noqa: F821
bpy.ops.object.mode_set(mode="EDIT")
for s in ("l", "r"):
    la = rig.data.edit_bones[f"lowerarm_{s}"]  # noqa: F821
    d = la.tail - la.head
    for k, u in enumerate(TWIST, 1):
        b = rig.data.edit_bones.new(twist_name(k, s))  # noqa: F821
        b.head = la.head + d * u
        b.tail = b.head + d * 0.08
        b.roll = la.roll
        b.parent = la
        b.use_deform = True
bpy.ops.object.mode_set(mode="OBJECT")
pbs = rig.pose.bones  # noqa: F821 (the pose has the new bones now)
for o in bpy.data.objects:
    if o.type != "MESH" or o.find_armature() != rig:  # noqa: F821
        continue
    for s in ("l", "r"):
        g = o.vertex_groups.get(f"lowerarm_{s}")
        if g is None:
            continue
        a = rig.matrix_world @ rig.data.bones[f"lowerarm_{s}"].head_local  # noqa: F821
        d = rig.matrix_world @ rig.data.bones[f"lowerarm_{s}"].tail_local - a  # noqa: F821
        tw = [o.vertex_groups.new(name=twist_name(k, s)) for k in (1, 2, 3)]
        nodes = (TWIST_FROM, *TWIST)
        for v in o.data.vertices:
            w = next((e.weight for e in v.groups if e.group == g.index), 0.0)
            if w <= 0:
                continue
            u = (o.matrix_world @ v.co - a).dot(d) / d.length_squared
            if u <= nodes[0]:
                continue
            share = [0.0] * 4  # forearm, twist 1, 2, 3
            if u >= nodes[-1]:
                share[3] = 1.0
            else:
                i = next(i for i in range(3) if u < nodes[i + 1])
                f = (u - nodes[i]) / (nodes[i + 1] - nodes[i])
                share[i], share[i + 1] = 1 - f, f
            g.add([v.index], w * share[0], "REPLACE")
            for k in range(3):
                if share[k + 1] > 0:
                    tw[k].add([v.index], w * share[k + 1], "REPLACE")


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


def distribute_twist(frame):
    """Each forearm twist bone takes its share of the hand's twist (about the forearm's line), so the turn is spread
    along the forearm and the wrist keeps only the last of it; the last one also takes WRIST_BEND of the hand's bend,
    so the forearm's end curves into it and the skin at the back of the wrist folds less sharply."""
    for side in ("l", "r"):
        la, hd = bones[f"lowerarm_{side}"], bones[f"hand_{side}"]
        rest = (la.matrix_local.inverted() @ hd.matrix_local).to_quaternion()
        q = rest @ frame[f"hand_{side}"][1] @ rest.inverted()  # the hand's turn, in the forearm's frame
        tw = (2 * math.atan2(q.y, q.w) + math.pi) % (2 * math.pi) - math.pi
        swing = q @ Quaternion((0, 1, 0), tw).inverted()
        for k, u in enumerate(TWIST, 1):
            bend = Quaternion().slerp(swing, WRIST_BEND if k == len(TWIST) else 0.0)
            frame[twist_name(k, side)] = (Vector(), bend @ Quaternion((0, 1, 0), tw * u))
        left = math.degrees(tw * (1 - TWIST[-1]))
        print(f"  wrist {side}: twist {math.degrees(tw):.0f}, at the wrist {left:.0f} degrees")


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
side_w = {s: {o.name: group_weight(o, (f"lowerarm_{s}", f"hand_{s}", *(twist_name(k, s) for k in (1, 2, 3))))
              for o in dressed} for s in ("l", "r")}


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


def relaxed_fingers(curl=1.0):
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
                q = local_rot(name, d(name).cross(palm_n), math.radians(a * curl))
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
# resting on a thigh the fingers lie along it, only a little curled (curled as they hang, they propped the hand up on
# its fingertips like a claw)
flat_fingers = relaxed_fingers(0.35)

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
frame = bake()
distribute_twist(frame)
stand = held_clip("stand", frame)
for _, c in palms:
    c.influence = 1
for _, c in arm_iks:
    c.pole_angle = math.radians(-90)

# ---- sit: the hands -------------------------------------------------------------------------------------------------
# the hands resting flat on the thighs: each palm on the crest of its thigh as posed (rays at the trousers), the elbow
# where the wrist bends least, the hand aimed by its own skin; then its skin centred over the crest and lowered until
# the palm just touches
hand_w = {s: {o.name: group_weight(o, (f"hand_{s}",)) for o in dressed} for s in ("l", "r")}
thigh_w = {s: {o.name: group_weight(o, (f"thigh_{s}",)) for o in dressed} for s in ("l", "r")}


# the hand as its skin has it, in the hand bone's frame: its line (the palm's middle to the fingers'), its palm's
# normal (the palm's thin axis, out of the palm) and its reach. The bones do not show it: MakeHuman's hand bone points
# some 45 degrees off the hand, its wrist joint sits a few centimetres up the forearm and the knuckle bones are not in
# a line with the wrist, so a hand aimed by them was left askew
hand_frame = {}
skin = next(o for o in dressed if o.name.endswith(".body"))
for side in ("l", "r"):
    gw = {g.index: g.name for g in skin.vertex_groups}
    palm_pts, finger_pts = [], []
    for v in skin.data.vertices:
        ws = {gw[e.group]: e.weight for e in v.groups}
        p = skin.matrix_world @ v.co
        if ws.get(f"hand_{side}", 0) > 0.6:
            palm_pts.append(p)
        fingers_w = (x for k, x in ws.items() if k.startswith(("index_", "middle_", "ring_", "pinky_")) and k.endswith(f"_{side}"))
        if any(x > 0.5 for x in fingers_w):
            finger_pts.append(p)
    pp, fp = np.array(palm_pts), np.array(finger_pts)
    centre = Vector(pp.mean(0))
    line = (Vector(fp.mean(0)) - centre).normalized()
    normal = Vector(np.linalg.svd(pp - pp.mean(0))[2][2])
    # out of the palm: the side the thumb sits on
    if normal.dot(world(f"thumb_02_{side}", "tail") - world(f"index_01_{side}")) < 0:
        normal = -normal
    normal = (normal - line * normal.dot(line)).normalized()
    rot = (mw.to_3x3() @ bones[f"hand_{side}"].matrix_local.to_3x3()).normalized()
    wrist = world(f"hand_{side}")
    hand_frame[side] = (rot.inverted() @ line, rot.inverted() @ normal)
    if side == "l":
        palm_off = (centre - wrist).length  # the wrist joint to the palm's middle
        reach = float(np.max((fp - np.array(centre)) @ np.array(line)))  # the palm's middle to the fingertips
print(f"hand: palm {palm_off:.3f} from the wrist joint, fingertips {reach:.3f} beyond")
aims = {}


def basis(x, y):
    y = (y - x * y.dot(x)).normalized()
    return Matrix((x, y, x.cross(y))).transposed()


def aim_hands():
    """Turns each hand (its constraints off) so its own line and palm point where aims[side] says."""
    for side, (line, normal) in aims.items():
        bpy.context.view_layer.update()
        hl, nl = hand_frame[side]
        rot = mw.to_3x3().inverted() @ basis(line, normal) @ basis(hl, nl).inverted()
        pb = pbs[f"hand_{side}"]
        pb.matrix = Matrix.Translation(pb.matrix.translation) @ rot.to_4x4()
    bpy.context.view_layer.update()


def sit_hand(s, wrist, fwd, pitch=0.0):
    """The wrist at `wrist`, the hand along `fwd` (in plan) tipped down by `pitch` (a slope), the palm down and a
    little in (the thumb's side a touch higher, as a hand lies on a rounded thigh)."""
    sx = 1 if s == "l" else -1
    targets[s]["wrist"].location = wrist
    aims[s] = ((fwd + Vector((0, 0, -pitch))).normalized(), Vector((-sx * 0.2, 0, -1)).normalized())
    aim_hands()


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


up_len = (world("upperarm_l", "tail") - world("upperarm_l")).length
fo_len = (world("lowerarm_l", "tail") - world("lowerarm_l")).length
# the farthest along the thigh (hip to knee) the palm goes: its fingertips short of the kneecap (where the thigh's top
# falls away; a hand reaching onto it gripped it, the fingers hanging down its front)
HAND_MAX = 1.0 - reach / thigh_len


def pw(name, which="head"):
    pb = pbs[name]
    return rig.matrix_world @ (pb.head if which == "head" else pb.tail)  # noqa: F821


def crest(tree, c):
    """The thigh's crest across it at c, by rays (the bone runs toward the thigh's outside: a palm over it slid off;
    the men's trousers have too few vertices to take the highest of them): its x and height."""
    prof = [(x, surface_z(tree, x, c.y, c.z + 0.4)) for x in np.arange(c.x - 0.1, c.x + 0.1, 0.004)]
    prof = [(x, z) for x, z in prof if z is not None]
    if not prof:
        return c.x, c.z + r_thigh
    top = max(z for _, z in prof)
    return float(np.mean([x for x, z in prof if z > top - 0.006])), top


def hand_pitch(tree, h0, h1, f):
    """How far the hand tips down (a slope) lying on the thigh at f: its slope toward the knee, and a little more (the
    fingers down over its curve, the wrist bent back less)."""
    c0, c1 = h0.lerp(h1, f - 0.08), h0.lerp(h1, f + 0.08)
    rise = crest(tree, c1)[1] - crest(tree, c0)[1]
    return min(max(-rise / Vector((c1.x - c0.x, c1.y - c0.y, 0)).length + 0.1, -0.1), 0.25)


def wrist_bend(s):
    """How far the hand bends back from the forearm, and how far it turns aside, in degrees."""
    fa = (pw(f"lowerarm_{s}", "tail") - pw(f"lowerarm_{s}")).normalized()
    return math.degrees(fa.angle(hand_line(s), 0.0))


def hand_line(s):
    return (mw.to_3x3() @ pbs[f"hand_{s}"].matrix.to_3x3() @ hand_frame[s][0]).normalized()


BACK_MAX = 12  # degrees the upper arm may swing back from hanging straight down
OUTER_MAX = 0.06  # how far a hand may sit out from its thigh's crest


def seat_overlap(margin=0.004):
    """For each side, how deep the posed arm (the upper arm's lower half and the forearm) sinks into the posed body: each
    of its points against the body's surface nearest it (the thighs left out: the hands rest on them)."""
    co = posed()
    verts, faces = [], []
    for o in dressed:
        n = o.name
        ok = ~np.isnan(co[n][:, 0]) & (arm_w[n] < 0.05) & (thigh_w["l"][n] < 0.3) & (thigh_w["r"][n] < 0.3)
        idx = np.full(len(ok), -1)
        idx[ok] = np.arange(int(ok.sum())) + len(verts)
        verts += [tuple(map(float, v)) for v in co[n][ok]]
        for f in o.data.polygons:
            ids = [idx[k] for k in f.vertices]
            if min(ids) >= 0:
                faces.append(ids)
    tree = BVHTree.FromPolygons(verts, faces)
    pen = {}
    for s in ("l", "r"):
        sh = pw(f"upperarm_{s}")
        el = np.array(pw(f"lowerarm_{s}"))
        # (not the hands: they rest on the lap, and the fit already sets them on it)
        groups = (f"upperarm_{s}", f"lowerarm_{s}", *(twist_name(k, s) for k in (1, 2, 3)))
        worst = 0.0
        for o in dressed:
            n = o.name
            give = 0.0 if n.endswith(".body") else 0.02  # a sleeve may press a little into the clothes it rests on
            # the upper arm only from half way down: nearer the shoulder its skin and sleeve run into the armpit
            t = (co[n] - np.array(sh)) @ (el - np.array(sh)) / float(np.dot(el - np.array(sh), el - np.array(sh)))
            sel = (group_weight(o, groups) > 0.5) & ~np.isnan(co[n][:, 0]) & (t > 0.5)
            for p in co[n][sel]:
                hit = tree.find_nearest(Vector(p.tolist()), 0.1)
                if hit[0] is not None:
                    depth = -(Vector(p.tolist()) - hit[0]).dot(hit[1])
                    worst = max(worst, depth + margin - give)
        pen[s] = worst
    return pen


# the hands are turned by aim_hands in the sits, not by their constraints
for n, c in cons:
    if n.startswith("hand"):
        c.influence = 0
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
        # a first guess for the hands (replaced once the thighs are measured)
        top = hips_z + r_thigh * 0.85
        t["elbow"].location = Vector((sx * 0.3, 0.3, hips_z + 0.2))
        sit_hand(s, Vector((sx * hip_w, knee_y * 0.55, top + 0.03)), Vector((0, -1, 0)))
    # the pelvis lowered onto the seat, over the origin (the hips' plan point); the back straight, the head level
    pb = pbs["pelvis"]
    apply_base({
        "spine_01": local_rot("spine_01", (1, 0, 0), math.radians(-3)),
        "head": local_rot("head", (1, 0, 0), math.radians(2)),
        **flat_fingers,
    })
    rest_loc = bones["pelvis"].matrix_local.translation
    # (the hips' height is the hip joints'; the pelvis bone's head sits a little off them)
    target = rig.matrix_world.inverted() @ Vector((0, 0, hips_z - (world("thigh_l").z - pelvis_rest.z)))  # noqa: F821
    # the pelvis bone's location channel is in its own rest frame
    pb.location = bones["pelvis"].matrix_local.to_3x3().inverted() @ (target - rest_loc)
    # the knees where they were meant to be: the legs' IK leaves them falling in (knock-kneed, the thighs crossing), so
    # each leg is rolled about its hip-to-ankle line until its knee is at its width
    for side, ik in leg_iks:
        want = knee_x[side]
        best = None
        for a in range(-90, 91, 5):
            ik.pole_angle = math.radians(-90 + a)
            bpy.context.view_layer.update()
            kn = pw(f"calf_{side}")
            if best is None or abs(kn.x - want) < best[0]:
                best = (abs(kn.x - want), a, kn.x)
        ik.pole_angle = math.radians(-90 + best[1])
        print(f"  knee {side}: roll {best[1]}, x {best[2]:.3f} (meant {want:.3f})")
    # the arms as a seated person rests them: the upper arm hanging by the body, the forearm reaching down and forward
    # onto the thigh at a gentle slope, the hand carrying on its line, flat on the thigh's crest. So the wrist only
    # bends back by the forearm's slope, and the palm faces down with little twist (an elbow pointing back bends the
    # rest pose's palms-down forearm straight into palms down; elbows held out wide needed 120 degrees of it). With
    # the hand's place set, the elbow can still swing about the shoulder-to-wrist line: a hanging elbow left the men's
    # forearms steep (50 degrees, the wrists bent back as far), so both are searched for: the least bend at the wrist
    # with the hand near the thigh's middle, the elbow clear of the body, the upper arm within a natural swing
    # (fitting the palm onto the thigh moves the wrist from where the search put it, lower mostly, which steepens the
    # forearm: a second round searches again with the wrist as high above the thigh as the fit left it)
    # the whole arm's posed skin is then checked against the body (the bones run off the flesh: an elbow clear of the
    # body by its bone could still sink the arm into it), and the elbows swung out until it clears
    lift, planned = {"l": 0.03, "r": 0.03}, {}
    out_min = {"l": -5.0, "r": -5.0}
    outer = {"l": 0.0, "r": 0.0}
    for attempt in range(6):
        for rnd in range(2):
            bpy.context.view_layer.update()
            trees, co = thigh_surfaces()
            torso = np.concatenate([co[n][(arm_w[n] < 0.05) & (thigh_w["l"][n] < 0.3) & (thigh_w["r"][n] < 0.3)] for n in co])
            torso = torso[~np.isnan(torso[:, 0])]
            fwds, crest_x, elbows, pitches = {}, {}, {}, {}
            for s, sx in (("l", 1), ("r", -1)):
                sh = pw(f"upperarm_{s}")
                h0, h1 = pw(f"thigh_{s}"), pw(f"thigh_{s}", "tail")
                along = Vector((h1.x - h0.x, h1.y - h0.y, 0)).normalized()
                side = torso[torso[:, 0] * sx > 0]
                best = None
                spots = []
                for f in np.arange(0.45, HAND_MAX + 1e-6, 0.01):
                    c = h0.lerp(h1, float(f))
                    cx0, top0 = crest(trees[s], c)
                    # the hand on the crest or out toward the thigh's outer top (under an elbow held out by a wide
                    # waist; and where the forearm clears a fuller belly and hips), at least outer[s] out
                    for o in np.arange(outer[s], OUTER_MAX + 1e-6, 0.01):
                        cx = cx0 + sx * float(o)
                        spots.append((float(f), float(o), c, cx, surface_z(trees[s], cx, c.y, c.z + 0.4) or top0))
                for f, o, c, cx, top in spots:
                    # the hand's line in plan to start with: half the forearm's (from below the shoulder), half the thigh's
                    fwd = (Vector((cx - sh.x, c.y - sh.y, 0)).normalized() + along).normalized()
                    w = Vector((cx, c.y, top)) - fwd * palm_off + Vector((0, 0, lift[s]))
                    pitch = hand_pitch(trees[s], h0, h1, f)
                    n = w - sh
                    d = n.length
                    if d > up_len + fo_len - 0.01:
                        continue
                    n.normalize()
                    x = (up_len ** 2 - fo_len ** 2 + d ** 2) / (2 * d)
                    r = math.sqrt(max(up_len ** 2 - x ** 2, 0.0))
                    u = n.cross(Vector((1, 0, 0))).normalized()
                    v = n.cross(u)
                    for phi in range(0, 360, 5):
                        el = sh + n * x + (u * math.cos(math.radians(phi)) + v * math.sin(math.radians(phi))) * r
                        up = (el - sh) / up_len
                        back = math.degrees(math.atan2(up.y, -up.z))
                        out = math.degrees(math.atan2(up.x * sx, -up.z))
                        # the upper arm hangs straight or a little forward, never back (swung back, the elbow stuck out
                        # behind and the arm vanished into the body seen from the front), and out no less than out_min
                        off = max(back - BACK_MAX, 0) + max(-50 - back, 0) + max(out_min[s] - out, 0) + max(out - 45, 0)
                        band = side[(np.abs(side[:, 2] - el.z) < 0.05) & (np.abs(side[:, 1] - el.y) < 0.07)]
                        if len(band):
                            # the elbow inside the body (a first guess: the posed skin is checked after)
                            off += 1000 * max(float(np.max(band[:, 0] * sx)) + 0.025 - el.x * sx, 0)
                        slope = math.degrees(math.asin(max(-1.0, min(1.0, (el.z - w.z) / fo_len))))
                        # the hand's line: half the forearm's in plan, half the thigh's; tipped down along the thigh
                        fa = w - el
                        fwd = (Vector((fa.x, fa.y, 0)).normalized() + along).normalized()
                        line = (fwd + Vector((0, 0, -pitch))).normalized()
                        bend = math.degrees(fa.angle(line, 0.0))
                        # and the forearm along the thigh in plan, not across it (arms bowed out like hands on hips)
                        across = math.degrees(Vector((fa.x, fa.y, 0)).angle(along, 0.0))
                        score = bend + 0.5 * across + 40 * abs(f - 0.68) + 30 * o + 3 * max(out - 10, 0) + 10 * off
                        if best is None or score < best[0]:
                            best = (score, f, cx, w, fwd, el, slope)
                _, f, cx, w, fwd, el, slope = best
                elbows[s] = el
                pitches[s] = hand_pitch(trees[s], h0, h1, f)
                crest_x[s], fwds[s] = cx, fwd
                # the pole beyond the elbow, away from the shoulder-to-wrist line, so the IK bends it right there
                targets[s]["elbow"].location = el + (el - (sh + w) / 2).normalized() * 0.3
                planned[s] = w.z
                sit_hand(s, w, fwd, pitches[s])
                print(f"  {s}: elbow {tuple(round(v, 3) for v in el)}, hand {f:.2f} along the thigh (at most {HAND_MAX:.2f}), "
                      f"forearm meant at {slope:.0f} degrees, pitch {pitches[s]:.2f}")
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
                    sit_hand(s, targets[s]["wrist"].location + Vector((dx, 0, -dz)), fwds[s], pitches[s])
                print(f"sit{int(round(seat * 100))} round {rnd} hands pass {it}: moved {moved:.3f}")
                if moved < 0.002:
                    break
            for s in ("l", "r"):
                lift[s] += targets[s]["wrist"].location.z - planned[s]
        pen = seat_overlap()
        print(f"sit{int(round(seat * 100))} arms {attempt}: into the body l {pen['l']:.3f}, r {pen['r']:.3f}")
        if max(pen.values()) < 0.003:
            break
        for s in ("l", "r"):
            if pen[s] >= 0.003:
                # first the hand slides out across the thigh (up to OUTER_MAX), then the elbow swings out
                step = min(pen[s], OUTER_MAX - outer[s])
                outer[s] += step
                if pen[s] - step > 0.002:
                    out_min[s] += math.degrees((pen[s] - step) / up_len) + 2

    bpy.context.view_layer.update()
    for s in ("l", "r"):
        fa = pw(f"lowerarm_{s}", "tail") - pw(f"lowerarm_{s}")
        slope = math.degrees(math.asin(max(-1.0, min(1.0, -fa.z / fa.length))))
        off = (pw(f"lowerarm_{s}") - elbows[s]).length
        print(f"  {s}: forearm slope {slope:.0f}, wrist bend {wrist_bend(s):.0f} degrees, elbow off by {off:.3f}")
    frame = bake()
    distribute_twist(frame)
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
