# The hoodie watcher's hoodie, modeled by script (MakeHuman ships no hoodie): MakeHuman's long-sleeve shirt
# (male_casualsuit01) is repainted as dark red cotton fleece (`paint_hoodie`: ribbed cuffs and waistband, a kangaroo
# pocket with its hand openings), and `add_hood` adds the hood, up, and its drawstrings.
#
# The hood is a shell of fabric around the head, built row by row from the crown down to the neckline: each row is an
# arc around the head, from the face opening's left edge round the back to its right edge (above the forehead the rows
# close into rings). Each point sits a little way out from the head, the hair and the collar (`OFFSET`, marched out
# along the row's direction until the cloth clears them), and below the jaw the back and sides fall in a taut line from
# the back of the head to the neckline instead of hugging the neck. It has an inside (a lining, darker) and a rolled
# hem round the face, and it ends in a seam lying on the hoodie's neckline. Two cords come out of the hem under the
# chin and hang down the chest, with metal tips. Skinned to the head, easing into the neck and the chest toward the
# neckline. The hair (all under the hood) is removed by the caller, after the hood is fitted round it.
import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import common as c

FLEECE = np.array([0.36, 0.105, 0.095])  # dark red (sRGB), a little faded
OFFSET = 0.014  # how far the cloth stands off the head and hair at the face (m)
ROOM = 0.016  # and how much more it stands off round the back and over the crown (a hood is roomy)
THICK = 0.006  # the fabric's thickness: the lining is this far inside
COLS = 72  # points per row
ROWS_UP = 26  # rows from the crown to the jaw
ROWS_DOWN = 8  # rows from the jaw to the neckline


# ---- the hoodie's body: the shirt repainted -------------------------------------------------------------------------
def _smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def paint_hoodie(src, label, pos, tri, bone, rig):
    """The suit's texture repainted: label 0 (the shirt) as fleece with ribbed hem and cuffs and a kangaroo pocket,
    label 1 (the jeans) a little darker. `pos` is each texel's place on the suit (world, rest pose)."""
    h, w, _ = src.shape
    L = c.lum(src)
    top = label == 0
    ref = float(np.median(L[top])) if top.any() else 0.3
    fold = np.clip((L / max(ref, 1e-3)) ** 0.4, 0.88, 1.1)  # the shirt's folds, its buttons, placket and yoke pressed flat
    heather = 0.93 + 0.1 * c.noise(h, w, 384, 11) + 0.04 * (np.random.default_rng(3).random((h, w)) - 0.5)
    fleece = FLEECE[None, None, :] * (fold * heather)[..., None]
    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
    tops = pos[top & (tri >= 0)]
    hem_z = float(np.percentile(tops[:, 2], 0.5))
    # the torso's middle (front to back) at each height, to tell the front from the back
    cy = float(np.median(tops[(tops[:, 2] > hem_z + 0.05) & (tops[:, 2] < hem_z + 0.3), 1]))
    is_arm = np.zeros((h, w), bool)
    arm_names = np.array([n.startswith(("upperarm", "lowerarm", "hand")) for n in bone])
    is_arm[tri >= 0] = arm_names[tri[tri >= 0]]
    shade = np.ones((h, w))
    # waistband: the bottom 6 cm of the body, vertical ribs, a little tighter (darker)
    az = np.arctan2(x, y - cy)
    band = top & ~is_arm & (z < hem_z + 0.06)
    rib = 0.86 + 0.14 * (0.5 + 0.5 * np.sin(az * 150))
    shade = np.where(band, 0.9 * rib, shade)
    shade = np.where(top & ~is_arm & (np.abs(z - (hem_z + 0.06)) < 0.003), 0.7, shade)  # the band's seam
    # cuffs: the last 7 cm of each sleeve, ribbed along the sleeve
    mw = rig.matrix_world
    for s in "lr":
        wrist = np.array((mw @ rig.data.bones[f"hand_{s}"].head_local)[:])
        elbow = np.array((mw @ rig.data.bones[f"lowerarm_{s}"].head_local)[:])
        axis = (wrist - elbow) / np.linalg.norm(wrist - elbow)
        d = (pos - wrist) @ axis  # along the forearm, 0 at the wrist, negative toward the elbow
        side = (x > 0) if s == "l" else (x < 0)
        cuff = top & is_arm & side & (d > -0.075)
        radial = pos - wrist - d[..., None] * axis
        ang = np.arctan2(radial[..., 2], radial[..., 0] * np.sign(axis[0] + 1e-6))
        shade = np.where(cuff, 0.9 * (0.86 + 0.14 * (0.5 + 0.5 * np.sin(ang * 26))), shade)
        shade = np.where(top & is_arm & side & (np.abs(d + 0.075) < 0.003), 0.7, shade)
    # the kangaroo pocket: on the front, above the waistband, 30 cm wide at the bottom and 24 at the top, 17 cm high;
    # its top edge sewn across, its sides open for the hands (curved slits), its other edges a double seam
    front = top & ~is_arm & (y < cy - 0.02)
    pz0, pz1 = hem_z + 0.07, hem_z + 0.24
    t = np.clip((z - pz0) / (pz1 - pz0), 0, 1)
    half = 0.15 - 0.03 * t
    inside = front & (z > pz0) & (z < pz1) & (np.abs(x) < half)
    edge = np.minimum.reduce([np.abs(np.abs(x) - half), np.abs(z - pz0) * 1.0, np.abs(z - pz1) * 1.0])
    shade = np.where(inside, shade * 0.95, shade)  # a second layer of cloth, a shade darker
    slit = inside & (np.abs(np.abs(x) - (half - 0.045 * (1 - t) ** 0.7 - 0.012)) < 0.004) & (t > 0.15)
    shade = np.where(slit, 0.45, shade)  # the hand openings
    seam = front & (z > pz0 - 0.004) & (z < pz1 + 0.004) & (np.abs(x) < half + 0.004) & (edge < 0.004) & ~slit
    shade = np.where(seam, 0.68, shade)
    stitch = seam & (np.sin((x + z) * 900) > 0.3)
    shade = np.where(stitch, 0.95, shade)
    fleece = fleece * shade[..., None]
    jeans = src[..., :3] * 0.75
    return np.where((label == 1)[..., None], jeans, fleece)


# ---- the hood -----------------------------------------------------------------------------------------------------
def _skin_tree(body):
    """A BVH of the body's own skin (the helper geometry inside it left out), rest pose."""
    co = c.world_coords(body)
    gi = body.vertex_groups["body"].index
    skin = np.array([any(g.group == gi and g.weight > 0 for g in v.groups) for v in body.data.vertices])
    polys = [tuple(p.vertices) for p in body.data.polygons if all(skin[i] for i in p.vertices)]
    return co, polys


def _mesh(name, verts, faces, uvs, rig, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    layer = me.uv_layers.new(name="UVMap")
    for i, uv in enumerate(uvs):
        layer.data[i].uv = uv
    me.validate()
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = rig
    o.matrix_parent_inverse = rig.matrix_world.inverted()
    o.modifiers.new("Armature", "ARMATURE").object = rig
    return o


def _paint_hood(n=1024):
    """The hood's texture: top half the outside (u around the head, v from the crown down), bottom half the lining,
    darker, with a thin strip for the hem. Fleece with a seam down the middle of the back."""
    h = n // 2
    img = np.zeros((n, n, 3))
    u = np.arange(n)[None, :] / n
    heather = 0.93 + 0.1 * c.noise(n, n, 192, 21) + 0.05 * (np.random.default_rng(5).random((n, n)) - 0.5)
    folds = 0.92 + 0.12 * c.noise(n, n, 6, 22)
    base = FLEECE[None, None, :] * (heather * folds)[..., None]
    seam = np.abs(u - 0.5) < 0.0035
    stitches = (np.abs(np.abs(u - 0.5) - 0.008) < 0.0015) & (np.sin(np.arange(n)[:, None] * 0.9) > 0.2)
    shade = np.where(seam, 0.62, np.where(stitches, 0.85, 1.0))
    img[:] = base * shade[..., None]
    img[:h] *= 0.62  # the lining (rows 0 .. h-1, v < 0.5), in the hood's shadow
    img[: n // 16] = base[: n // 16] * 0.8  # the hem strip
    return img


def add_hood(rig, body, suit, hair, face):
    bco, bpolys = _skin_tree(body)
    sco = c.world_coords(suit)
    hco = c.world_coords(hair)
    verts = [Vector(v) for v in bco]
    polys = list(bpolys)
    for co, o in ((hco, hair), (sco, suit)):
        k = len(verts)
        verts += [Vector(v) for v in co]
        polys += [tuple(i + k for i in p.vertices) for p in o.data.polygons]
    tree = BVHTree.FromPolygons(verts, polys)
    mw = rig.matrix_world

    def bone_z(name, which="head"):
        b = rig.data.bones[name]
        return (mw @ (b.head_local if which == "head" else b.tail_local)).z

    head_co = bco[(bco[:, 2] > face.mouth[2] - 0.06) & (np.abs(bco[:, 0]) < 0.12)]
    crown = float(max(head_co[:, 2].max(), hco[:, 2].max()))
    ax_y = float((head_co[:, 1].min() + head_co[:, 1].max()) / 2) + 0.01  # the head's middle, front to back
    z_top = crown + OFFSET * 0.9
    z_jaw = float(face.mouth[2] - 0.045)
    z_neck = bone_z("neck_01")  # the base of the neck
    zc = (face.eye_z + face.mouth[2]) / 2  # the opening's middle
    z_brow = face.eye_z + 0.055  # its top, low over the forehead (the hairline stays under it)
    print(f"hood: crown {crown:.3f}, jaw {z_jaw:.3f}, neck {z_neck:.3f}")

    def clear(origin, d, offset=OFFSET, reach=0.2):
        """How far out from `origin` along the unit direction `d` the cloth stands: past the surface, and `offset` clear.
        Only surfaces within `reach` count (never the arms; round the neck, never the tops of the shoulders)."""
        hit = tree.ray_cast(origin, d, reach)
        t = 0.0
        if hit[0] is not None:
            # the ray leaves the head: march from its last crossing (rays start inside the head, so take the farthest)
            far = hit
            while True:
                left = reach - (far[0] - origin).length
                nxt = tree.ray_cast(far[0] + d * 0.0005, d, left) if left > 0.001 else (None,)
                if nxt[0] is None:
                    break
                far = nxt
            t = (far[0] - origin).length
        for _ in range(200):
            p = origin + d * t
            nearest = tree.find_nearest(p, offset * 1.5)
            if nearest[0] is None or (nearest[0] - p).length >= offset or t > reach:
                return t
            t += 0.0015
        return t

    # the opening's half-angle (radians round the vertical axis) at each height: the upper half of an ellipse above
    # the opening's middle (its top over the forehead), then a taper below to a V at the neckline in front
    face_half = math.radians(62)

    def opening(z, u_low):
        if z >= z_brow:
            return 0.0
        if z >= zc:
            return face_half * math.sqrt(max(0.0, 1 - ((z - zc) / (z_brow - zc)) ** 2)) ** 0.8
        return face_half * (1 - u_low) ** 1.2 if u_low > 0 else face_half

    # the neckline: a ring round the base of the neck, lower in front (the notch of the collarbones)
    def neckline(phi):
        z = z_neck + 0.005 - 0.05 * (0.5 + 0.5 * math.cos(phi))
        d = Vector((math.sin(phi), -math.cos(phi), 0))
        return z, clear(Vector((0, ax_y, z)), d, 0.004, 0.1)  # round the neck, lying on the hoodie

    rows = []
    for j in range(ROWS_UP + ROWS_DOWN + 1):
        if j <= ROWS_UP:
            z_row = z_top - (z_top - z_jaw) * (j / ROWS_UP) ** 0.85
            u_low = 0.0
        else:
            u_low = (j - ROWS_UP) / ROWS_DOWN
            z_row = None
        rows.append((z_row, u_low))

    grid = np.zeros((len(rows), COLS + 1, 3))
    phis = np.zeros((len(rows), COLS + 1))
    jaw_r = np.zeros(COLS + 1)
    for j, (z_row, u_low) in enumerate(rows):
        zr = z_row if z_row is not None else z_jaw
        pe = opening(zr if u_low == 0 else z_jaw, u_low)
        for i in range(COLS + 1):
            s = i / COLS
            phi = pe + s * (2 * math.pi - 2 * pe)  # from the left edge, round the back, to the right edge
            phis[j, i] = phi
            d = Vector((math.sin(phi), -math.cos(phi), 0))
            if z_row is not None:
                o = Vector((0, ax_y, z_row))
                from_edge = min(phi - pe, 2 * math.pi - pe - phi) if pe > 0 else math.pi
                r = clear(o, d, OFFSET + ROOM * _smooth(0.0, 1.2, from_edge) * _smooth(z_jaw, zc, z_row))
                if j == ROWS_UP:
                    jaw_r[i] = r
                grid[j, i] = o + d * r
            else:
                # below the jaw: a taut line from the jaw row down to the neckline, pushed out of the collar and neck
                zn, rn = neckline(phi)
                z = z_jaw + (zn - z_jaw) * u_low
                back = _smooth(math.radians(50), math.radians(110), abs(math.pi - abs(phi - math.pi)))  # 0 at the front
                r_line = jaw_r[i] + (rn - jaw_r[i]) * u_low
                o = Vector((0, ax_y, z))
                r_close = clear(o, d, OFFSET * (1 - u_low) + 0.0045, 0.13)
                r = max(r_close, r_line * back + r_close * (1 - back)) if j < len(rows) - 1 else max(rn, r_close)
                grid[j, i] = o + d * r

    # smoothed (the hair's clumps and the skull's bumps do not show through cloth): each point eased toward the mean
    # of its neighbours, the edges held, then pushed out again wherever it came too close (only above the jaw: below
    # it the cloth lies on the shoulders)
    J = ROWS_UP
    for _ in range(6):
        g = grid.copy()
        g[1:J, 1:-1] = 0.5 * grid[1:J, 1:-1] + 0.125 * (grid[:J - 1, 1:-1] + grid[2:J + 1, 1:-1] + grid[1:J, :-2] + grid[1:J, 2:])
        grid = g
    for j in range(1, J):
        for i in range(1, grid.shape[1] - 1):
            p = Vector(grid[j, i])
            near = tree.find_nearest(p, OFFSET)
            if near[0] is not None:
                away = p - near[0]
                if away.length > 1e-6:
                    grid[j, i] = np.array(near[0] + away.normalized() * OFFSET)

    # the top: a small cap over the crown
    top_pt = np.array([0.0, ax_y, z_top + 0.002])

    # ---- the mesh: outside, lining, hem ---------------------------------------------------------------------------
    R, C = grid.shape[:2]
    out_v = [tuple(p) for p in grid.reshape(-1, 3)]
    nrm = np.zeros_like(grid)
    for j in range(R):
        for i in range(C):
            a = grid[min(j + 1, R - 1), i] - grid[max(j - 1, 0), i]
            b = grid[j, min(i + 1, C - 1)] - grid[j, max(i - 1, 0)]
            n = np.cross(b, a)
            ln = np.linalg.norm(n)
            if ln < 1e-9:
                n = grid[j, i] - np.array([0, ax_y, grid[j, i][2]])
                ln = np.linalg.norm(n) + 1e-9
            nrm[j, i] = n / ln
    # the grid runs the same way everywhere, so one sign turns every normal outward (point by point, a test against
    # the head's middle goes wrong where the hood lies nearly flat on the shoulders)
    if np.sum(nrm * (grid - np.array([0, ax_y, zc]))) < 0:
        nrm = -nrm
    # the lining: THICK inside, thinner below the jaw, where the hood lies just above the hoodie (it must not sink into it)
    u_rows = np.array([u for _, u in rows])[:, None, None]
    inner = grid - nrm * (THICK * (1 - u_rows) + 0.0022 * u_rows)
    verts, faces, uvs = [], [], []

    def add(p):
        verts.append(tuple(map(float, p)))
        return len(verts) - 1

    oid = np.array([[add(grid[j, i]) for i in range(C)] for j in range(R)])
    iid = np.array([[add(inner[j, i]) for i in range(C)] for j in range(R)])
    top_o = add(top_pt)
    top_i = add(top_pt - np.array([0, 0, THICK]))

    def ov(j, i):  # outside: the top half of the texture (clear of the lining, so no mipmap brings its shade in)
        return (i / (C - 1), 0.99 - 0.44 * j / (R - 1))

    def iv(j, i):  # lining: the bottom half, above the hem strip
        return (i / (C - 1), 0.08 + 0.38 * (1 - j / (R - 1)))

    for j in range(R - 1):
        for i in range(C - 1):
            faces.append((oid[j, i], oid[j + 1, i], oid[j + 1, i + 1], oid[j, i + 1]))
            uvs += [ov(j, i), ov(j + 1, i), ov(j + 1, i + 1), ov(j, i + 1)]
            faces.append((iid[j, i], iid[j, i + 1], iid[j + 1, i + 1], iid[j + 1, i]))
            uvs += [iv(j, i), iv(j, i + 1), iv(j + 1, i + 1), iv(j + 1, i)]
    for i in range(C - 1):  # the crown
        faces.append((top_o, oid[0, i], oid[0, i + 1]))
        uvs += [((i + 0.5) / (C - 1), 0.995), ov(0, i), ov(0, i + 1)]
        faces.append((top_i, iid[0, i + 1], iid[0, i]))
        uvs += [((i + 0.5) / (C - 1), 0.465), iv(0, i + 1), iv(0, i)]
    # the hem: the opening's edges (the first and last column, on the open rows), rolled from the outside to the lining
    open_rows = [j for j in range(R) if phis[j, 0] > 1e-4]
    for col, flip in ((0, False), (C - 1, True)):
        for a, b in zip(open_rows, open_rows[1:]):
            mids = []
            for j in (a, b):
                roll = grid[j, col] + (inner[j, col] - grid[j, col]) * 0.5
                side = np.cross(nrm[j, col], grid[min(j + 1, R - 1), col] - grid[max(j - 1, 0), col])
                side = side / (np.linalg.norm(side) + 1e-9) * (1 if not flip else -1)
                mids.append(add(roll - side * 0.004 + nrm[j, col] * 0.001))
            q1 = (oid[a, col], mids[0], mids[1], oid[b, col])
            q2 = (mids[0], iid[a, col], iid[b, col], mids[1])
            v0, v1 = 0.005, 0.055
            ua, ub = a / (R - 1), b / (R - 1)
            for q, (va, vb) in ((q1, (v0, (v0 + v1) / 2)), (q2, ((v0 + v1) / 2, v1))):
                faces.append(q if not flip else q[::-1])
                corner = [(ua, va), (ua, vb), (ub, vb), (ub, va)]
                uvs += corner if not flip else corner[::-1]
    # the seam at the neckline: the bottom row's outside and lining joined, lying on the hoodie
    for i in range(C - 1):
        faces.append((oid[R - 1, i], iid[R - 1, i], iid[R - 1, i + 1], oid[R - 1, i + 1]))
        uvs += [(i / (C - 1), 0.005), (i / (C - 1), 0.055), ((i + 1) / (C - 1), 0.055), ((i + 1) / (C - 1), 0.005)]
    # the closed rows meet at the front: weld their two edge columns
    hood = _mesh("hoodie_hood", verts, faces, uvs, rig)
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(hood.data)
    bm.verts.ensure_lookup_table()
    closed = [bm.verts[int(oid[j, k])] for j in range(R) if phis[j, 0] <= 1e-4 for k in (0, C - 1)]
    closed += [bm.verts[int(iid[j, k])] for j in range(R) if phis[j, 0] <= 1e-4 for k in (0, C - 1)]
    bmesh.ops.remove_doubles(bm, verts=closed, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(hood.data)
    bm.free()
    for p in hood.data.polygons:
        p.use_smooth = True

    # skin weights: the head, easing into the neck and then the chest toward the neckline
    zs = np.array([(hood.matrix_world @ v.co).z for v in hood.data.vertices])
    t = np.clip((zs - z_neck) / (z_jaw - z_neck), 0, 1)
    groups = {n: hood.vertex_groups.new(name=n) for n in ("head", "neck_01", "spine_03")}
    for k, tk in enumerate(t):
        wh, wn, ws = tk ** 1.5, 2.2 * tk * (1 - tk), (1 - tk) ** 2
        s = wh + wn + ws
        for n, wv in (("head", wh), ("neck_01", wn), ("spine_03", ws)):
            if wv / s > 0.01:
                groups[n].add([k], wv / s, "REPLACE")
    image = c.new_image("hoodie_hood", np.concatenate([_paint_hood(), np.ones((1024, 1024, 1))], axis=2))
    hood.data.materials.append(c.simple_material("hoodie_hood", image, None, 0.95))
    print("hood:", len(hood.data.vertices), "vertices,", len(hood.data.polygons), "faces")

    # the hoodie under the hood is hidden (its folds would poke through where the hood lies on the shoulders), but not
    # where it moves with the shoulders and arms: the hood follows the spine, and once the arms come down from the rest
    # pose the shoulders slide out from under it (a hidden patch there opened onto the skin). Same fleece, so a fold
    # poking through there hardly shows.
    arm_groups = {g.index for g in suit.vertex_groups if g.name.startswith(("clavicle", "upperarm", "lowerarm", "hand"))}
    on_arm = np.array([sum(e.weight for e in v.groups if e.group in arm_groups) > 0.2 for v in suit.data.vertices])
    c.hide_under(suit, [hood], name="under_hood", erode=1, keep=on_arm)

    _add_cords(rig, grid, open_rows, phis, sco, suit, face, ax_y)


def _add_cords(rig, grid, open_rows, phis, sco, suit, face, ax_y):
    """The drawstrings: out of the hem on each side under the chin, down the chest, with metal tips."""
    stree = BVHTree.FromPolygons([Vector(v) for v in sco], [tuple(p.vertices) for p in suit.data.polygons])
    C = grid.shape[1]
    verts, faces, uvs = [], [], []
    tips_v, tips_f, tips_uv = [], [], []
    RADIUS, SEG = 0.0032, 6
    j = min(open_rows, key=lambda r: abs(grid[r, 0][2] - (face.mouth[2] - 0.05)))
    for col, sx in ((0, 1), (C - 1, -1)):
        start = Vector(grid[j, col]) + Vector((sx * -0.006, -0.004, 0))
        path = [start]
        z = start.z
        for k in range(1, 15):
            z = start.z - 0.018 * k
            x = start.x + sx * 0.004 * k / 14
            hit = stree.ray_cast(Vector((x, ax_y - 0.4, z)), Vector((0, 1, 0)), 0.6)
            y = (hit[0].y - 0.006) if hit[0] is not None else path[-1].y
            path.append(Vector((x, min(y, path[-1].y + 0.01), z)))
        rings = []
        for k, p in enumerate(path):
            tan = (path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)]).normalized()
            a = tan.orthogonal().normalized()
            b = tan.cross(a)
            ring = []
            for s in range(SEG):
                ang = 2 * math.pi * s / SEG
                ring.append(len(verts))
                verts.append(p + (a * math.cos(ang) + b * math.sin(ang)) * RADIUS)
            rings.append(ring)
        for k in range(len(rings) - 2):  # the cord (the last segment is the metal tip)
            for s in range(SEG):
                s1 = (s + 1) % SEG
                faces.append((rings[k][s], rings[k + 1][s], rings[k + 1][s1], rings[k][s1]))
                uvs += [(s / SEG, k / 14), (s / SEG, (k + 1) / 14), ((s + 1) / SEG, (k + 1) / 14), ((s + 1) / SEG, k / 14)]
        # the tip: a slightly thicker tube over the last segment, capped
        p0, p1 = path[-2], path[-1] + (path[-1] - path[-2]).normalized() * 0.008
        tan = (p1 - p0).normalized()
        a = tan.orthogonal().normalized()
        b = tan.cross(a)
        base = len(tips_v)
        for p in (p0, p1):
            for s in range(SEG):
                ang = 2 * math.pi * s / SEG
                tips_v.append(p + (a * math.cos(ang) + b * math.sin(ang)) * RADIUS * 1.25)
        for s in range(SEG):
            s1 = (s + 1) % SEG
            tips_f.append((base + s, base + SEG + s, base + SEG + s1, base + s1))
            tips_uv += [(0, 0), (0, 1), (1, 1), (1, 0)]
        tips_f.append(tuple(base + SEG + s for s in range(SEG)))
        tips_uv += [(0.5, 0.5)] * SEG
    cord = _mesh("hoodie_cord", verts, faces, uvs, rig)
    cord.data.materials.append(c.simple_material("hoodie_cord", c.new_image("hoodie_cord", np.ones((8, 8, 4)) * [0.3, 0.09, 0.08, 1], 8), None, 0.9))
    tip = _mesh("hoodie_aglet", tips_v, tips_f, tips_uv, rig)
    m = bpy.data.materials.new("hoodie_aglet")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.45, 0.45, 0.43, 1)
    bsdf.inputs["Metallic"].default_value = 0.8
    bsdf.inputs["Roughness"].default_value = 0.45
    tip.data.materials.append(m)
    for o in (cord, tip):
        idx = list(range(len(o.data.vertices)))
        o.vertex_groups.new(name="spine_03").add(idx, 0.8, "REPLACE")
        o.vertex_groups.new(name="neck_01").add(idx, 0.2, "REPLACE")



def strip_collar(suit, rig):
    """Deletes the shirt's collar (a hoodie has none, and it would stand out through the hood): its own island in the
    texture, the one round the top of the neck. Run before the body is hidden under the clothes."""
    import bmesh

    neck = rig.matrix_world @ rig.data.bones["neck_01"].head_local
    bm = bmesh.new()
    bm.from_mesh(suit.data)
    uv = bm.loops.layers.uv.active
    bm.faces.ensure_lookup_table()
    parent = list(range(len(bm.faces)))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for e in bm.edges:  # faces join an island across every edge that is not a seam in the texture
        if len(e.link_faces) != 2:
            continue
        f0, f1 = e.link_faces
        u0 = {lp.vert.index: lp[uv].uv.copy() for lp in f0.loops}
        u1 = {lp.vert.index: lp[uv].uv.copy() for lp in f1.loops}
        if all((u0[v.index] - u1[v.index]).length < 1e-5 for v in e.verts):
            parent[find(f0.index)] = find(f1.index)
    islands = {}
    for f in bm.faces:
        islands.setdefault(find(f.index), []).append(f)
    mw = suit.matrix_world
    collar = []
    for faces in islands.values():
        centre = sum(((mw @ f.calc_center_median()) for f in faces), Vector()) / len(faces)
        if centre.z > neck.z + 0.05 and (centre - neck).length < 0.16 and len(faces) < 0.1 * len(bm.faces):
            collar += faces
    bmesh.ops.delete(bm, geom=collar, context="FACES")
    bm.to_mesh(suit.data)
    bm.free()
    print("hood: collar removed,", len(collar), "faces")
