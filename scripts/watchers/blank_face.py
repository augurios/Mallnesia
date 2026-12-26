# The watchers' blank face: skin pulled smooth over the shape of a face. The brow, a soft nose, the cheeks and the chin
# stay; the eyes, nostrils and mouth are sealed over with plain skin, and the eyebrows and lashes are gone.
#
#   import blank_face; blank_face.blank_face(body, eyes)
#
# `body` is an MPFB body (its shape keys are baked into the mesh here), `eyes` its eye proxy (only used to find the
# eyes; delete it afterwards). How:
#   1. each feature (each eye with its socket, the mouth with its lips and the inside of the mouth, the nostrils) is a
#      patch of the closed body mesh; its inside is refilled as a harmonic membrane over its rim (uniform weights, so
#      it cannot fold: the socket and the mouth's lining spread out flat inside the rim instead of hiding behind it);
#   2. the patches are rounded a little (a closed lid over a ball, not a flat plate), and the whole face is smoothed
#      (Taubin, so it does not shrink) under a soft mask: the creases at the patches' rims, the lip line, the
#      philtrum, the corners of the nose go, and the big shapes remain;
#   3. the face's texels are repainted plain skin (`paint_face`), so no lips, lids or brows show on the smoothed skin.
import math

import bpy
import numpy as np


def _bake_shape_keys(o):
    """Writes the shape keys' mix into the mesh and drops them, so vertex positions can be edited."""
    if o.data.shape_keys is None:
        return
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mods = [m for m in o.modifiers if m.show_viewport]
    for m in mods:
        m.show_viewport = False
    bpy.context.view_layer.update()
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    co = [v.co.copy() for v in me.vertices]
    e.to_mesh_clear()
    for m in mods:
        m.show_viewport = True
    o.shape_key_clear()
    for v, c in zip(o.data.vertices, co):
        v.co = c
    o.data.update()


def _neighbours(me):
    nbr = [[] for _ in me.vertices]
    for e in me.edges:
        a, b = e.vertices
        nbr[a].append(b)
        nbr[b].append(a)
    return nbr


def _ellipsoid(co, c, r):
    """Normalized squared distance of each point from centre c, radii r (x, y, z)."""
    d = (co - c) / r
    return (d * d).sum(1)


def _harmonic_fill(co, region, nbr, iters=1500):
    """Moves every vertex of `region` (bool mask) to the average of its neighbours, the rest fixed (its rim)."""
    idx = np.nonzero(region)[0]
    pad = max(len(nbr[i]) for i in idx)
    table = np.array([nbr[i] + [nbr[i][0]] * (pad - len(nbr[i])) for i in idx])
    count = np.array([len(nbr[i]) for i in idx], float)[:, None]
    weight = np.array([[1.0] * len(nbr[i]) + [0.0] * (pad - len(nbr[i])) for i in idx])[..., None]
    p = co.copy()
    for _ in range(iters):
        p[idx] = (p[table] * weight).sum(1) / count
    return p


def _components(mask, nbr):
    """Connected pieces of a vertex mask, largest first."""
    seen = np.zeros(len(mask), bool)
    out = []
    for s in np.nonzero(mask)[0]:
        if seen[s]:
            continue
        piece, stack = [], [s]
        seen[s] = True
        while stack:
            i = stack.pop()
            piece.append(i)
            for j in nbr[i]:
                if mask[j] and not seen[j]:
                    seen[j] = True
                    stack.append(j)
        out.append(piece)
    return sorted(out, key=len, reverse=True)


def _disk(region, skin, nbr):
    """Makes a region a disk, as a fill needs: pockets it encloses join it, and only its main piece is kept."""
    region = region.copy()
    outside = _components(skin & ~region, nbr)
    for piece in outside[1:]:
        region[piece] = True
    keep = np.zeros(len(region), bool)
    keep[_components(region, nbr)[0]] = True
    return keep


def _taubin(co, mask, nbr, iters, lam=0.5, mu=-0.53):
    """Taubin smoothing, each vertex moved by `mask` (0 to 1) of the step."""
    pad = max(len(n) for n in nbr)
    table = np.array([n + [n[0]] * (pad - len(n)) for n in nbr])
    weight = np.array([[1.0] * len(n) + [0.0] * (pad - len(n)) for n in nbr])[..., None]
    count = weight.sum(1)
    m = mask[:, None]
    p = co.copy()
    for _ in range(iters):
        for f in (lam, mu):
            avg = (p[table] * weight).sum(1) / count
            p = p + f * m * (avg - p)
    return p


class Face:
    """Where the face is, in the body's rest pose (world space, -y is forward)."""

    def __init__(self, co, eyes_co, lips_co):
        self.eye_l = eyes_co[eyes_co[:, 0] > 0].mean(0)
        self.eye_r = eyes_co[eyes_co[:, 0] < 0].mean(0)
        self.eye_z = float((self.eye_l[2] + self.eye_r[2]) / 2)
        self.front = float(eyes_co[:, 1].min())
        self.mouth = lips_co.mean(0)
        self.mouth[1] = lips_co[:, 1].min()
        self.mouth_w = float(lips_co[:, 0].max() - lips_co[:, 0].min()) / 2
        # the nose's tip: the front-most skin between the eyes and the mouth, near the middle
        band = (np.abs(co[:, 0]) < 0.012) & (co[:, 2] < self.eye_z - 0.02) & (co[:, 2] > self.mouth[2] + 0.012) & (co[:, 1] < self.front + 0.02)
        tip = co[band][np.argmin(co[band][:, 1])]
        self.nose_tip = tip
        self.centre = np.array([0.0, self.front, (self.eye_z + self.mouth[2]) / 2])

    def mask(self, p):
        """0 to 1: how much of the face a point (N, 3) is: 1 over the features, fading out to the hairline, ears, jaw."""
        d = (p - self.centre) / np.array([0.072, 0.06, 0.095])
        r = np.sqrt((d * d).sum(-1))
        front = np.clip((self.front + 0.075 - p[..., 1]) / 0.03, 0, 1)  # only the front of the head
        return np.clip((1.25 - r) / 0.45, 0, 1) ** 1.5 * front


def _box(a, r):
    """A box blur of radius r over the first two axes of a (h, w, c) array (edges clamped)."""
    for axis in (0, 1):
        pad = [(0, 0)] * a.ndim
        pad[axis] = (r + 1, r)
        c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis)
        n = a.shape[axis]
        a = (np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis) - np.take(c, np.arange(0, n), axis=axis)) / (2 * r + 1)
    return a


def blank_face(body, eyes, report=print):
    _bake_shape_keys(body)
    me = body.data
    mw = np.array(body.matrix_world)
    co = np.array([v.co[:] for v in me.vertices])
    world = co @ mw[:3, :3].T + mw[:3, 3]
    eyes_co = np.array([(eyes.matrix_world @ v.co)[:] for v in eyes.data.vertices])
    lips_g = body.vertex_groups["lips"].index
    body_g = body.vertex_groups["body"].index
    lips = np.array([any(g.group == lips_g for g in v.groups) for v in me.vertices])
    skin = np.array([any(g.group == body_g and g.weight > 0 for g in v.groups) for v in me.vertices])
    face = Face(world, eyes_co, world[lips])
    nbr = _neighbours(me)
    # only the body's own skin moves (the helper geometry is masked off and never exported)
    nbr = [[j for j in n if skin[j]] or n for n in nbr]

    p = world.copy()
    # each feature is a cylinder through the front of the head (an ellipse seen from the front), deep enough to take
    # in the eye's socket or the mouth's inside
    front = skin & (world[:, 1] < face.front + 0.09) & (world[:, 1] > face.front - 0.05)

    def cylinder(c, rx, rz):
        d = ((world[:, 0] - c[0]) / rx) ** 2 + ((world[:, 2] - c[2]) / rz) ** 2
        return front & (d < 1)

    regions = {}
    for name, c in (("eye_l", face.eye_l), ("eye_r", face.eye_r)):  # the lids and the socket's lining
        inner = -np.sign(c[0]) * 0.003  # reaching into the inner corner (the tear duct)
        regions[name] = cylinder(c + [inner, 0, 0.001], 0.026, 0.0165)
    regions["mouth"] = cylinder(face.mouth, face.mouth_w + 0.005, 0.017) | (lips & front)  # the lips and the mouth's inside
    t = face.nose_tip
    regions["nostrils"] = cylinder(t + [0, 0, -0.014], 0.02, 0.0105) & (world[:, 1] > t[1] + 0.004)  # under the nose, between its wings
    for name in regions:
        regions[name] = _disk(regions[name], skin, nbr)
        report(f"blank face: {name} {int(regions[name].sum())} vertices")
        p = _harmonic_fill(p, regions[name], nbr)

    # shape each filled patch, most in its middle (how far it is from its rim, by hops): the eyes sink a little, so from
    # afar there is still the shadow of a socket under the brow; the mouth swells out to where the lips were
    for name, height in (("eye_l", -0.0025), ("eye_r", -0.0025), ("mouth", 0.008)):
        reg = regions[name]
        rim = np.array([i for i in np.nonzero(reg)[0] if any(not reg[j] for j in nbr[i])])
        lo, hi = world[rim].min(0), world[rim].max(0)
        c, r = (lo + hi) / 2, np.maximum((hi - lo) / 2, 1e-3)
        q = ((p[:, 0] - c[0]) / r[0]) ** 2 + ((p[:, 2] - c[2]) / r[2]) ** 2  # by where it lies over the patch, not by hops
        p[:, 1] -= np.where(reg, height * np.clip(1 - q, 0, 1) ** 2, 0)

    # the whole face, smoothed under a soft mask
    mask = face.mask(world) * skin
    p = _taubin(p, np.clip(mask * 1.0, 0, 1) * 0.9, nbr, 15)
    feat = np.zeros(len(p), bool)
    for reg in regions.values():
        feat |= reg
    p = _taubin(p, np.where(feat, 1.0, 0.0), nbr, 40)  # the patches themselves, a little more
    # and the band from the nose's base down over the mouth: no crease under the nose, no lip line left
    t = face.nose_tip
    dz = np.clip((world[:, 2] - (face.mouth[2] - 0.02)) / (t[2] - 0.004 - (face.mouth[2] - 0.02)), -1, 2)
    band = front & (np.abs(world[:, 0]) < face.mouth_w + 0.012) & (dz > -0.3) & (dz < 1.0)
    soft = np.clip(1 - np.abs(world[:, 0]) / (face.mouth_w + 0.012), 0, 1) ** 0.5
    p = _taubin(p, np.where(band, soft, 0.0), nbr, 30)

    # the patches' texture coordinates, refilled the same way from their rims: the sockets' and the mouth's lining
    # keep their own big islands in the atlas otherwise, squeezed into a few millimetres of face, and the GPU then
    # samples a coarse mipmap (an average of the atlas, grey) there
    uv_layer = me.uv_layers.active.data
    uv = np.zeros((len(p), 3))
    for loop in me.loops:
        uv[loop.vertex_index, :2] = uv_layer[loop.index].uv
    for reg in regions.values():
        uv = _harmonic_fill(uv, reg, nbr)
    for loop in me.loops:
        if feat[loop.vertex_index]:
            uv_layer[loop.index].uv = uv[loop.vertex_index, :2]

    inv = np.linalg.inv(mw)
    local = p @ inv[:3, :3].T + inv[:3, 3]
    for v, c in zip(me.vertices, local):
        v.co = c
    me.update()
    return face


def paint_face(body, image_px, face, skin_rgb=None):
    """Repaints the face's texels in `image_px` (h, w, 4 floats, the body's diffuse) to plain skin: every texel of the
    head is placed back on the body (through its triangle, in the rest pose) and blended toward the skin's own colour,
    as much as the face mask says. Returns the new pixels."""
    me = body.data
    me.calc_loop_triangles()
    uv_layer = me.uv_layers.active.data
    mw = np.array(body.matrix_world)
    co = np.array([v.co[:] for v in me.vertices]) @ mw[:3, :3].T + mw[:3, 3]
    h, w, _ = image_px.shape
    weight = np.zeros((h, w), np.float32)
    covered = np.zeros((h, w), bool)  # texels of the head's skin (the atlas holds other parts, and gutters)
    for tri in me.loop_triangles:
        P = co[list(tri.vertices)]
        if P[:, 2].min() < face.mouth[2] - 0.08 or P[:, 1].min() > face.front + 0.1:
            continue
        m3 = face.mask(P)
        if m3.max() <= 0:
            continue
        uv = np.array([uv_layer[li].uv[:] for li in tri.loops]) * [w, h]
        x0, y0 = np.floor(uv.min(0)).astype(int)
        x1, y1 = np.ceil(uv.max(0)).astype(int)
        xs, ys = np.meshgrid(np.arange(max(0, x0), min(w, x1 + 1)) + 0.5, np.arange(max(0, y0), min(h, y1 + 1)) + 0.5)
        if xs.size == 0:
            continue
        (ax, ay), (bx, by), (cx, cy) = uv
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 8:
            # a tiny or degenerate triangle in the atlas (the mouth's lining): every texel it touches
            inside = np.ones(xs.shape, bool)
            l1 = l2 = l3 = np.full(xs.shape, 1 / 3)
        else:
            l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den
            l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den
            l3 = 1 - l1 - l2
            inside = (l1 >= -0.05) & (l2 >= -0.05) & (l3 >= -0.05)
        pos = l1[..., None] * P[0] + l2[..., None] * P[1] + l3[..., None] * P[2]
        wt = face.mask(pos)
        iy = (ys[inside] - 0.5).astype(int)
        ix = (xs[inside] - 0.5).astype(int)
        weight[iy, ix] = np.maximum(weight[iy, ix], wt[inside])
        covered[iy, ix] = True
    # the skin's own colour, from around the face: the texels outside the features (where the mask is low) are blurred
    # wide and spread inward over the face (a normalized, masked blur), so the cheeks keep their warmth, the forehead its
    # tone, and nothing of the lips, lids or brows comes along
    src = (covered & (weight > 0.01) & (weight < 0.25)).astype(np.float32)
    # wider and wider until every texel of the face has some skin around it in the atlas
    plain = np.zeros((h, w, 3), np.float32)
    filled = np.zeros((h, w), bool)
    radius = max(4, w // 128)
    while not filled[weight > 0].all() and radius < w:
        col = image_px[..., :3] * src[..., None]
        mass = src[..., None]
        for _ in range(2):
            col = _box(col, radius)
            mass = _box(mass, radius)
        ok = (mass[..., 0] > 0.05) & ~filled
        plain[ok] = col[ok] / mass[ok]
        filled |= ok
        radius *= 2
    if skin_rgb is not None:
        plain = plain * 0 + np.asarray(skin_rgb)[None, None, :]
    # with the fine grain of the original kept (its high frequencies, damped), so it is skin, not paint
    lum = image_px[..., :3].mean(-1)
    detail = lum - _box(lum[..., None], 3)[..., 0]
    k = np.clip((weight - 0.12) / 0.6, 0, 1)
    k = (k * k * (3 - 2 * k))[..., None]  # a long, soft blend into the skin around (no edge on the forehead)
    out = image_px.copy()
    out[..., :3] = image_px[..., :3] * (1 - k) + (plain + 0.35 * detail[..., None]) * k
    return out
