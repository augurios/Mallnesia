# Helpers shared by the watchers' build (build_watcher.py, hood.py). The same steps as the guard's build
# (scripts/guard/build_guard.py), gathered as functions.
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def world_coords(o):
    """Vertex positions with shape keys applied, indexed like the original mesh (modifiers that drop vertices are off)."""
    masks = [m for m in o.modifiers if m.type == "MASK"]
    for m in masks:
        m.show_viewport = False
    bpy.context.view_layer.update()
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    co = np.array([(o.matrix_world @ v.co)[:] for v in me.vertices])
    e.to_mesh_clear()
    for m in masks:
        m.show_viewport = True
    return co


def lift(rig):
    """Puts the feet on the floor: MPFB's own feet_on_ground moves the mesh after the rig is fitted (see the guard)."""
    lowest = min((o.matrix_world @ v.co).z for o in bpy.data.objects if o.type == "MESH" for v in o.data.vertices)
    rig.location.z -= lowest
    bpy.context.view_layer.update()
    print("lifted by", round(-lowest, 3))


def fit_fingers(rig, body):
    """Moves each finger joint to the middle of the ring of skin that blends between its two bones (MPFB's fitted joints
    are centimetres off, which stretches curled fingers into claws). As in the guard's build."""
    co = world_coords(body)
    names = {g.index: g.name for g in body.vertex_groups}
    weights = [{names[g.group]: g.weight for g in v.groups} for v in body.data.vertices]
    inv = rig.matrix_world.inverted()

    def ring(a, b):
        pts = [co[i] for i, w in enumerate(weights) if 0.2 < w.get(a, 0) < 0.8 and 0.2 < w.get(b, 0) < 0.8]
        return inv @ Vector(np.mean(pts, axis=0)) if len(pts) >= 4 else None

    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    eb = rig.data.edit_bones
    for f in ("thumb", "index", "middle", "ring", "pinky"):
        for s in "lr":
            names3 = [f"{f}_0{i}_{s}" for i in (1, 2, 3)]
            chain = [eb.get(n) for n in names3]
            if None in chain:
                continue
            j0 = ring(chain[0].parent.name, names3[0])
            j1 = ring(names3[0], names3[1])
            j2 = ring(names3[1], names3[2])
            if j1 is None or j2 is None:
                continue
            if j0 is None:
                j0 = chain[0].head.copy()
            axis = (j2 - j1).normalized()
            tip_verts = [co[i] for i, w in enumerate(weights) if w.get(names3[2], 0) > 0.5]
            reach = max((inv @ Vector(p) - j2).dot(axis) for p in tip_verts) - 0.005
            for b, h, t in zip(chain, (j0, j1, j2), (j1, j2, j2 + axis * reach)):
                b.use_connect = False
                b.head, b.tail = h, t
    bpy.ops.object.mode_set(mode="OBJECT")


def hide_under(body, covers, name="under_clothes", erode=2, keep=None, reach=0.06):
    """Masks off the body wherever the given meshes cover it (it pokes through at the knees and belly, and costs
    triangles), eroded by a few rings so the skin stays a little way under every hem. Covered means a ray out of the
    skin along its normal meets the cloth within `reach`, so the skin under an open collar stays. `keep`, a per-vertex
    bool array, marks vertices never hidden."""
    trees = []
    for o in covers:
        co = world_coords(o)
        trees.append(BVHTree.FromPolygons([tuple(map(float, c)) for c in co], [tuple(p.vertices) for p in o.data.polygons]))
    bco = world_coords(body)
    me = body.data
    # the normals of the shaped body (shape keys applied): a mesh rebuilt from the evaluated positions
    tmp = bpy.data.meshes.new("normals_tmp")
    tmp.from_pydata([tuple(map(float, v)) for v in bco], [], [tuple(p.vertices) for p in me.polygons])
    normals = np.array([v.normal[:] for v in tmp.vertices])
    bpy.data.meshes.remove(tmp)
    under = np.zeros(len(bco), bool)
    for i, c in enumerate(bco):
        n = Vector(normals[i])
        origin = Vector(c) - n * 0.003
        for tree in trees:
            if tree.ray_cast(origin, n, reach)[0] is not None:
                under[i] = True
                break
    nbr = [[] for _ in bco]
    for e in body.data.edges:
        a, b = e.vertices
        nbr[a].append(b)
        nbr[b].append(a)
    # close the ragged edge first: skin mostly ringed by covered skin goes too (rays out of a sleeve's opening miss,
    # and the teeth they leave poke through the cloth once the arm turns)
    for _ in range(3):
        under = under | np.array([bool(nbr[i]) and np.mean(under[nbr[i]]) >= 0.5 for i in range(len(bco))])
    if keep is not None:
        under &= ~keep
    for _ in range(erode):
        under = np.array([under[i] and all(under[j] for j in nbr[i]) for i in range(len(bco))])
    group = body.vertex_groups.new(name=name)
    group.add([int(i) for i in np.nonzero(under)[0]], 1.0, "REPLACE")
    mask = body.modifiers.new("Hide " + name, "MASK")
    mask.vertex_group = name
    mask.invert_vertex_group = True
    print("hidden body vertices", int(under.sum()), "of", len(bco))


def pixels(img):
    a = np.empty(len(img.pixels), np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def new_image(name, arr, size=1024):
    h, w, _ = arr.shape
    im = bpy.data.images.new(name, w, h, alpha=True)
    im.pixels.foreach_set(np.clip(arr, 0, 1).astype(np.float32).ravel())
    if w > size:
        im.scale(size, size)
    im.pack()
    return im


def texture_of(o, node="diffuseTexture"):
    for n in o.material_slots[0].material.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.name == node:
            return n.image
    return None


def simple_material(name, image, normal=None, rough=0.85, alpha=False):
    """A plain Principled material the glTF exporter understands (MakeSkin node setups do not export cleanly)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rough
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha:
        nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    if normal is not None:
        nt_tex = nt.nodes.new("ShaderNodeTexImage")
        nt_tex.image = normal
        normal.colorspace_settings.name = "Non-Color"
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(nt_tex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def set_material(o, m):
    o.data.materials.clear()
    o.data.materials.append(m)


def lum(a):
    return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


def uv_islands(o):
    """The UV island (one piece of cloth in the texture) of each loop triangle: triangles that share a vertex at the
    same UV are joined."""
    me = o.data
    me.calc_loop_triangles()
    uv = me.uv_layers.active.data
    parent = list(range(len(me.loop_triangles)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    seen = {}
    for k, t in enumerate(me.loop_triangles):
        for vi, li in zip(t.vertices, t.loops):
            u, v = uv[li].uv
            key = (vi, round(u * 4096), round(v * 4096))
            if key in seen:
                a, b = find(seen[key]), find(k)
                if a != b:
                    parent[a] = b
            else:
                seen[key] = k
    roots = np.array([find(k) for k in range(len(parent))])
    return np.unique(roots, return_inverse=True)[1]


def raster(o, size, co=None):
    """Places every texel of a mesh's texture back on the mesh (rest pose, world space), through its triangle.
    Returns pos (h, w, 3), tri (h, w: the loop triangle's index, -1 where no triangle covers the texel) and the
    triangles' bone of most weight (one name per loop triangle)."""
    h, w = size
    me = o.data
    me.calc_loop_triangles()
    uv_layer = me.uv_layers.active.data
    if co is None:
        co = world_coords(o)
    names = {g.index: g.name for g in o.vertex_groups}
    pos = np.zeros((h, w, 3), np.float32)
    tri_of = np.full((h, w), -1, np.int32)
    bone = []
    for k, tri in enumerate(me.loop_triangles):
        acc = {}
        for vi in tri.vertices:
            for g in me.vertices[vi].groups:
                n = names.get(g.group, "")
                acc[n] = acc.get(n, 0) + g.weight
        bone.append(max(acc, key=acc.get) if acc else "")
        uv = np.array([uv_layer[li].uv[:] for li in tri.loops]) * [w, h]
        P = co[list(tri.vertices)]
        x0, y0 = np.floor(uv.min(0)).astype(int)
        x1, y1 = np.ceil(uv.max(0)).astype(int)
        xs, ys = np.meshgrid(np.arange(max(0, x0), min(w, x1 + 1)) + 0.5, np.arange(max(0, y0), min(h, y1 + 1)) + 0.5)
        if xs.size == 0:
            continue
        (ax, ay), (bx, by), (cx, cy) = uv
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9:
            continue
        l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den
        l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den
        l3 = 1 - l1 - l2
        m = (l1 >= -0.02) & (l2 >= -0.02) & (l3 >= -0.02)
        if not m.any():
            continue
        p = l1[..., None] * P[0] + l2[..., None] * P[1] + l3[..., None] * P[2]
        iy = (ys[m] - 0.5).astype(int)
        ix = (xs[m] - 0.5).astype(int)
        pos[iy, ix] = p[m]
        tri_of[iy, ix] = k
    return pos, tri_of, bone


def grow(label, covered, steps=6):
    """Spreads a per-texel label (int, -1 empty) into the gutters between UV islands, so mipmaps do not bleed."""
    for _ in range(steps):
        grown = label.copy()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            shifted = np.roll(np.roll(label, dy, 0), dx, 1)
            grown = np.where(grown < 0, shifted, grown)
        label = np.where(covered, label, grown)
        covered = label >= 0
    return label


def noise(h, w, cells, seed):
    """Smooth value noise in [0, 1] (bilinear upsampling of a coarse random grid)."""
    rng = np.random.default_rng(seed)
    g = rng.random((cells + 1, cells + 1))
    y = np.linspace(0, cells, h, endpoint=False)
    x = np.linspace(0, cells, w, endpoint=False)
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = (y - y0)[:, None], (x - x0)[None, :]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a, b = g[y0][:, x0], g[y0][:, x0 + 1]
    c, d = g[y0 + 1][:, x0], g[y0 + 1][:, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def recolor(src, color, lo=0.7, hi=1.15, gamma=1.0, ref=None):
    """A texture repainted one colour, its folds and wear kept from its luminance (relative to `ref`, its mean)."""
    L = lum(src)
    ref = float(L.mean()) if ref is None else ref
    fold = np.clip((L / max(ref, 1e-3)) ** gamma, lo, hi)
    return np.asarray(color)[None, None, :] * fold[..., None]
