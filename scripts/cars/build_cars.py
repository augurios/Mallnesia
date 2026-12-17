# The garage's parked cars, modeled by script in Blender (run by scripts/cars/build.sh; see scripts/cars/README.md).
#
#   blender -b --python scripts/cars/build_cars.py -- <out dir> [--only sedan,van] [--preview <dir>]
#
# Each car is carved the way a car is drawn from blueprints: the side, top and front silhouettes are extruded and
# intersected, which gives flat panels and crisp feature lines (the shoulder, the beltline, the roof's edges) instead of
# an inflated blob; the edges are then rounded with a bevel. Booleans cut the rest: a hollow cabin (seats, dashboard
# and steering wheel behind tinted glass), the window openings (their reveals are the black seals), the wheel wells,
# door, hood and trunk shut lines. Lamps, grille, bumper strips, cladding and the blacked-out pillars are skins lifted
# off the body's own surface, so they follow it exactly. Wheels are closed solids: tyre, rim barrel, a face with real
# spoke openings, a brake disc behind.
#
# Out: <out dir>/car_<type>.glb, one node per material for the near version ("car_paint", ...) and one per material for
# the far version ("car_paint_far", ...), in Blender's frame turned to glTF's (nose +x, up +y, the car's left -z).
# scripts/kit/cars.mts reads them as kit pieces; `npm run props` bakes the wear and compresses them like any other piece.
# Sizes must match src/engine/garage-cars.ts (CAR_TYPES); the plate places measured here are printed for it.
import bpy
import bmesh
import json
import math
import os
import sys
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/cars"
ONLY = argv[argv.index("--only") + 1].split(",") if "--only" in argv else None
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None
os.makedirs(OUT, exist_ok=True)

MATS = ["car_paint", "car_glass", "car_trim", "car_metal", "car_lamp", "car_interior", "cut"]
COLORS = {
    "car_paint": (0.55, 0.56, 0.58, 1),
    "car_glass": (0.05, 0.07, 0.08, 1),
    "car_trim": (0.03, 0.03, 0.03, 1),
    "car_metal": (0.7, 0.7, 0.72, 1),
    "car_lamp": (0.5, 0.02, 0.02, 1),
    "car_interior": (0.09, 0.085, 0.08, 1),
    "cut": (1, 0, 1, 1),
}


def material(name):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.diffuse_color = COLORS[name]
    return m


# ---- 2D helpers -----------------------------------------------------------------------------------------------------


def area(poly):
    return 0.5 * sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))


def ccw(poly):
    return poly if area(poly) > 0 else poly[::-1]


def tidy(poly, eps=2e-3):
    """Drops points closer than eps to the one before and points on a straight line between their neighbours."""
    out = []
    for p in poly:
        if not out or (Vector(p[:2]) - Vector(out[-1][:2])).length > eps:
            out.append(p)
    while len(out) > 3 and (Vector(out[0][:2]) - Vector(out[-1][:2])).length <= eps:
        out.pop()
    k = 0
    while k < len(out) and len(out) > 3:
        a = Vector(out[k - 1][:2])
        b = Vector(out[k][:2])
        c = Vector(out[(k + 1) % len(out)][:2])
        if abs((b - a).cross(c - b)) < 1e-7:
            out.pop(k)
        else:
            k += 1
    return out


def fillet(pts, steps=4):
    """A polygon given as (u, v, r) corners: each corner with r > 0 is rounded by a curve that starts r before it."""
    pts = tidy(pts)
    out = []
    n = len(pts)
    for i, p in enumerate(pts):
        r = p[2] if len(p) > 2 else 0
        P = Vector((p[0], p[1]))
        if r <= 0:
            out.append((P.x, P.y))
            continue
        A = Vector(pts[i - 1][:2])
        B = Vector(pts[(i + 1) % n][:2])
        da = (A - P).length
        db = (B - P).length
        t = min(r, 0.45 * da, 0.45 * db)
        a = P + (A - P).normalized() * t
        b = P + (B - P).normalized() * t
        for k in range(steps + 1):
            s = k / steps
            q = (1 - s) ** 2 * a + 2 * (1 - s) * s * P + s * s * b
            out.append((q.x, q.y))
    return out


def mirror_half(half):
    """A half profile (u >= 0, from one end of the axis to the other) closed by its mirror image."""
    return half + [(-p[0], p[1], *p[2:]) for p in reversed(half) if abs(p[0]) > 1e-6]


def offset(poly, d):
    """The polygon (CCW, of corners (u, v[, r])) moved inward by d (mitred); corner radii shrink by d."""
    poly = ccw(tidy(poly))
    n = len(poly)
    out = []
    for i in range(n):
        p0 = Vector(poly[i - 1][:2])
        p1 = Vector(poly[i][:2])
        p2 = Vector(poly[(i + 1) % n][:2])
        e1 = (p1 - p0).normalized()
        e2 = (p2 - p1).normalized()
        n1 = Vector((-e1.y, e1.x))
        n2 = Vector((-e2.y, e2.x))
        m = n1 + n2
        k = 1 + n1.dot(n2)
        q = p1 + m * (d / k) if k > 0.2 else p1 + n1 * d
        r = poly[i][2] if len(poly[i]) > 2 else 0
        out.append((q.x, q.y, max(r - d, 0.0) if r else 0.0))
    return out


def clip(poly, a, b, c):
    """Keeps the part of the polygon where a*u + b*v + c >= 0."""
    out = []
    n = len(poly)
    for i in range(n):
        p = poly[i]
        q = poly[(i + 1) % n]
        fp = a * p[0] + b * p[1] + c
        fq = a * q[0] + b * q[1] + c
        if fp >= 0:
            out.append(p)
        if (fp >= 0) != (fq >= 0):
            t = fp / (fp - fq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


# ---- solids ---------------------------------------------------------------------------------------------------------


def obj_from_bm(bm, name, mat="car_paint"):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for m in MATS:
        me.materials.append(material(m))
    for f in me.polygons:
        f.material_index = MATS.index(mat)
    return o


def prism(poly, plane, lo, hi, name="prism", mat="car_paint"):
    """A 2D polygon extruded: 'side' (x, z) along y, 'top' (x, y) along z, 'front' (y, z) along x, from lo to hi."""
    poly = ccw(tidy([p[:2] for p in poly]))
    bm = bmesh.new()

    def p3(u, v, w):
        if plane == "side":
            return (u, w, v)
        if plane == "top":
            return (u, v, w)
        return (w, u, v)

    a = [bm.verts.new(p3(u, v, lo)) for u, v in poly]
    b = [bm.verts.new(p3(u, v, hi)) for u, v in poly]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    n = len(poly)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name, mat)


def box(x0, x1, y0, y1, z0, z1, name="box", mat="cut"):
    return prism([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], "side", y0, y1, name, mat)


def cylinder_y(x, z, r, y0, y1, name="cyl", mat="cut", seg=32):
    poly = [(x + r * math.cos(2 * math.pi * k / seg), z + r * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
    return prism(poly, "side", y0, y1, name, mat)


def bake(o):
    """Applies the object's modifiers."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    old = o.data
    o.modifiers.clear()
    o.data = me
    bpy.data.meshes.remove(old)
    return o


def boolean(o, other, op, keep=False):
    m = o.modifiers.new("bool", "BOOLEAN")
    m.operation = op
    m.solver = "EXACT"
    m.object = other
    if hasattr(m, "material_mode"):
        m.material_mode = "TRANSFER"
    bake(o)
    if not keep:
        bpy.data.objects.remove(other)
    return o


def copy(o, name):
    c = o.copy()
    c.data = o.data.copy()
    c.name = name
    bpy.context.scene.collection.objects.link(c)
    return c


def bevel(o, width, segments=3, angle=30):
    m = o.modifiers.new("bevel", "BEVEL")
    m.width = width
    m.segments = segments
    m.limit_method = "ANGLE"
    m.angle_limit = math.radians(angle)
    m.profile = 0.5
    m.miter_outer = "MITER_ARC"
    m.harden_normals = False
    return bake(o)


def keep_faces(o, mats):
    """Deletes the faces whose material is not in mats."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    idx = {MATS.index(m) for m in mats}
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in idx], context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    return o


def set_mat(o, mat):
    for f in o.data.polygons:
        f.material_index = MATS.index(mat)
    return o


def push(o, d):
    """Moves every vertex d along its normal (out for d > 0)."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * d
    bm.to_mesh(o.data)
    bm.free()
    return o


def skin(shell, cutter, mat, d=0.003, keep=("car_paint",)):
    """The part of the shell's surface inside the cutter, lifted off it by d: a lamp, a grille, a strip of cladding."""
    s = copy(shell, f"skin_{mat}")
    boolean(s, cutter, "INTERSECT")
    keep_faces(s, keep)
    push(s, d)
    return set_mat(s, mat)


def rounded_box(x0, x1, y0, y1, z0, z1, r, mat, name="rbox", seg=2):
    o = box(x0, x1, y0, y1, z0, z1, name, mat)
    if r > 0:
        bevel(o, r, seg, 30)
    return o


def lathe(profile, seg, name, mat, axis="y"):
    """A closed (r, h) profile turned about the y axis (h along y); points on the axis (r = 0) are shared."""
    bm = bmesh.new()
    axis_v = {}
    rings = []
    for k in range(seg):
        a = 2 * math.pi * k / seg
        ring = []
        for i, (r, h) in enumerate(profile):
            if r < 1e-6:
                if i not in axis_v:
                    axis_v[i] = bm.verts.new((0, h, 0))
                ring.append(axis_v[i])
            else:
                ring.append(bm.verts.new((r * math.cos(a), h, r * math.sin(a))))
        rings.append(ring)
    n = len(profile)
    for k in range(seg):
        A = rings[k]
        B = rings[(k + 1) % seg]
        for i in range(n):
            j = (i + 1) % n
            vs = []
            for v in (A[i], A[j], B[j], B[i]):
                if v not in vs:
                    vs.append(v)
            if len(vs) >= 3:
                try:
                    bm.faces.new(vs)
                except ValueError:
                    pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name, mat)


def place(o, mx):
    o.data.transform(mx)
    o.data.update()
    return o


def join(objs, name):
    objs = [o for o in objs if o and len(o.data.polygons)]
    if not objs:
        return None
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


# ---- the cars -------------------------------------------------------------------------------------------------------
# Plan of a spec: lengths in metres; x along the car (nose +x), y across (the car's left +y), z up. "side" is the
# silhouette from the side (x, z, corner radius), "front" the half silhouette from the front (y, z, r) from the bottom
# centre to the roof centre, "top" the half plan (x, y, r) from the tail centre to the nose centre. "belt" is the
# windows' sill; "pillars" splits the side glass (B and C pillars, x); "cabin" is the hollow inside (x range, floor z).

SPECS = {
    "hatch": dict(
        L=3.6, W=1.6, H=1.49, R=0.285, tyreW=0.175, rimR=0.18, wheels=(1.2, -1.21), steel=False,
        side=[(-1.76, 0.21, 0.05), (1.72, 0.21, 0.05), (1.8, 0.32, 0.07), (1.8, 0.52, 0.06), (1.72, 0.7, 0.1), (0.78, 0.86, 0.22), (0.64, 0.88, 0.02),
              (-0.1, 1.46, 0.14), (-0.8, 1.49, 0.3), (-1.5, 1.45, 0.08), (-1.68, 1.04, 0.05), (-1.8, 0.96, 0.05), (-1.8, 0.33, 0.07)],
        front=[(0, 0.19), (0.72, 0.19, 0.04), (0.8, 0.38, 0.06), (0.8, 0.84, 0.03), (0.77, 0.91, 0.03), (0.63, 1.5, 0.06), (0, 1.52)],
        top=[(-1.8, 0), (-1.8, 0.74, 0.22), (-1.6, 0.8, 0.25), (1.35, 0.8, 0.4), (1.8, 0.7, 0.22), (1.8, 0)],
        belt=0.93, belt_rise=0.06, pillars=[-0.48], cabin=(0.62, -1.68, 0.33),
        head=(1.55, 0.42, 0.79, 0.56, 0.7), tail=(-1.55, 0.5, 0.8, 0.8, 1.02), grille=(0.34, 0.5, 0.64), intake=(0.55, 0.26, 0.4),
        plates=(0.4, 0.5), seats=2, extras=["wiper_rear"],
    ),
    "sedan": dict(
        L=4.38, W=1.71, H=1.46, R=0.305, tyreW=0.19, rimR=0.19, wheels=(1.31, -1.31), steel=False,
        side=[(-2.12, 0.22, 0.05), (2.1, 0.22, 0.05), (2.19, 0.33, 0.07), (2.19, 0.56, 0.06), (2.1, 0.7, 0.1), (0.98, 0.87, 0.3), (0.8, 0.89, 0.02),
              (-0.02, 1.43, 0.14), (-0.55, 1.46, 0.35), (-1.05, 1.42, 0.14), (-1.62, 1.01, 0.06), (-2.08, 0.99, 0.08), (-2.19, 0.9, 0.05), (-2.19, 0.35, 0.07)],
        front=[(0, 0.2), (0.78, 0.2, 0.04), (0.855, 0.4, 0.06), (0.855, 0.85, 0.03), (0.83, 0.92, 0.03), (0.65, 1.47, 0.06), (0, 1.49)],
        top=[(-2.19, 0), (-2.19, 0.8, 0.2), (-1.95, 0.855, 0.3), (1.65, 0.855, 0.45), (2.19, 0.76, 0.22), (2.19, 0)],
        belt=0.94, belt_rise=0.04, pillars=[-0.38], cabin=(0.78, -1.55, 0.33),
        head=(1.92, 0.42, 0.84, 0.58, 0.7), tail=(-1.95, 0.48, 0.86, 0.76, 0.95), grille=(0.38, 0.5, 0.66), intake=(0.6, 0.26, 0.42),
        plates=(0.42, 0.6), seats=2, extras=["antenna", "trunk"],
    ),
    "suv": dict(
        L=4.2, W=1.76, H=1.62, R=0.33, tyreW=0.205, rimR=0.2, wheels=(1.28, -1.26), steel=False,
        side=[(-2.06, 0.3, 0.06), (2.0, 0.3, 0.06), (2.1, 0.4, 0.08), (2.1, 0.62, 0.06), (2.0, 0.84, 0.12), (0.92, 1.0, 0.25), (0.78, 1.02, 0.02),
              (0.05, 1.56, 0.14), (-0.8, 1.6, 0.4), (-1.82, 1.57, 0.1), (-2.02, 1.12, 0.06), (-2.1, 1.02, 0.05), (-2.1, 0.42, 0.08)],
        front=[(0, 0.28), (0.8, 0.28, 0.04), (0.88, 0.46, 0.06), (0.88, 0.98, 0.03), (0.85, 1.05, 0.03), (0.7, 1.62, 0.07), (0, 1.64)],
        top=[(-2.1, 0), (-2.1, 0.8, 0.25), (-1.85, 0.88, 0.3), (1.5, 0.88, 0.45), (2.1, 0.78, 0.25), (2.1, 0)],
        belt=1.06, belt_rise=0.05, pillars=[-0.35, -1.38], cabin=(0.76, -1.95, 0.42),
        head=(1.85, 0.44, 0.86, 0.68, 0.84), tail=(-1.92, 0.55, 0.88, 0.88, 1.1), grille=(0.42, 0.6, 0.8), intake=(0.62, 0.34, 0.5),
        plates=(0.5, 0.64), seats=2, cladding=0.5, extras=["rails", "wiper_rear"],
    ),
    "4x4": dict(
        L=4.75, W=1.86, H=1.85, R=0.38, tyreW=0.235, rimR=0.21, wheels=(1.4, -1.33), steel=True,
        side=[(-2.2, 0.38, 0.04), (2.25, 0.38, 0.04), (2.3, 0.45, 0.05), (2.3, 0.68, 0.04), (2.24, 1.0, 0.06), (1.05, 1.1, 0.1), (0.98, 1.12, 0.02),
              (0.55, 1.76, 0.08), (-0.4, 1.8, 0.2), (-2.12, 1.78, 0.06), (-2.2, 1.7, 0.04), (-2.2, 0.45, 0.05)],
        front=[(0, 0.36), (0.86, 0.36, 0.03), (0.93, 0.5, 0.04), (0.93, 1.1, 0.02), (0.9, 1.16, 0.02), (0.8, 1.82, 0.05), (0, 1.84)],
        top=[(-2.2, 0), (-2.2, 0.88, 0.12), (-2.0, 0.93, 0.15), (2.0, 0.93, 0.22), (2.3, 0.86, 0.12), (2.3, 0)],
        belt=1.17, belt_rise=0.0, pillars=[-0.25, -1.3], cabin=(0.94, -2.1, 0.55),
        head=(2.12, 0.5, 0.86, 0.86, 1.0), tail=(-2.08, 0.72, 0.9, 0.95, 1.3), grille=(0.48, 0.76, 1.0), intake=(0.7, 0.42, 0.6),
        plates=(0.62, 0.62), seats=2, cladding=0.55, flares=True, extras=["rails", "spare", "step", "wiper_rear"],
    ),
    "pickup": dict(
        L=4.5, W=1.67, H=1.62, R=0.33, tyreW=0.195, rimR=0.19, wheels=(1.42, -1.38), steel=True,
        side=[(-2.25, 0.36, 0.03), (2.2, 0.36, 0.04), (2.25, 0.45, 0.05), (2.25, 0.66, 0.04), (2.2, 0.9, 0.07), (1.0, 1.02, 0.12), (0.9, 1.04, 0.02),
              (0.42, 1.58, 0.1), (-0.15, 1.62, 0.15), (-0.62, 1.6, 0.06), (-0.66, 1.08, 0.03), (-2.25, 1.08, 0.03)],
        front=[(0, 0.34), (0.77, 0.34, 0.03), (0.835, 0.48, 0.04), (0.835, 1.02, 0.02), (0.81, 1.08, 0.02), (0.69, 1.63, 0.05), (0, 1.65)],
        top=[(-2.25, 0), (-2.25, 0.8, 0.06), (-2.15, 0.835, 0.08), (1.8, 0.835, 0.25), (2.25, 0.76, 0.14), (2.25, 0)],
        belt=1.1, belt_rise=0.0, pillars=[], cabin=(0.88, -0.6, 0.5),
        head=(2.08, 0.48, 0.8, 0.74, 0.88), tail=(-2.12, 0.62, 0.84, 0.72, 0.98), grille=(0.44, 0.66, 0.88), intake=(0.6, 0.4, 0.56),
        plates=(0.52, 0.6), seats=1, bed=(-2.25, -0.72, 0.72), chrome_bumpers=True, extras=["rack"],
    ),
    "van": dict(
        L=4.7, W=1.84, H=1.82, R=0.32, tyreW=0.2, rimR=0.19, wheels=(1.45, -1.43), steel=True,
        side=[(-2.3, 0.28, 0.05), (2.28, 0.28, 0.05), (2.35, 0.38, 0.07), (2.35, 0.6, 0.06), (2.22, 0.86, 0.15), (1.45, 1.06, 0.12), (1.38, 1.08, 0.02),
              (0.55, 1.74, 0.2), (-0.6, 1.82, 0.4), (-2.22, 1.78, 0.1), (-2.33, 1.0, 0.06), (-2.35, 0.4, 0.07)],
        front=[(0, 0.26), (0.84, 0.26, 0.04), (0.92, 0.44, 0.06), (0.92, 1.05, 0.03), (0.89, 1.12, 0.03), (0.76, 1.82, 0.08), (0, 1.84)],
        top=[(-2.35, 0), (-2.35, 0.84, 0.22), (-2.15, 0.92, 0.3), (1.7, 0.92, 0.5), (2.35, 0.8, 0.3), (2.35, 0)],
        belt=1.1, belt_rise=0.0, pillars=[0.72, -0.55, -1.55], cabin=(1.36, -2.25, 0.4),
        head=(2.08, 0.5, 0.88, 0.7, 0.86), tail=(-2.28, 0.68, 0.92, 0.85, 1.25), grille=(0.42, 0.6, 0.8), intake=(0.65, 0.32, 0.5),
        plates=(0.48, 0.62), seats=3, extras=["sliding", "bars", "wiper_rear"],
    ),
}


def build(t):
    s = SPECS[t]
    hw = s["W"] / 2
    side_r = s["side"]
    fh = list(s["front"])
    if t not in ("4x4", "pickup"):
        # tumblehome: the sides swell to their full width at the shoulder and tuck in above and below
        (w2, z2, *r2), (w3, z3, *r3) = fh[2], fh[3]
        fh[2:4] = [(w2 - 0.025, z2, *r2), (w2, z2 + (z3 - z2) * 0.62, 0.35), (w3 - 0.012, z3, *r3)]
    front_r = mirror_half(fh)
    top_r = [(p[1], p[0], *p[2:]) for p in mirror_half([(p[1], p[0], *p[2:]) for p in s["top"]])]  # mirrored across y = 0
    side = fillet(side_r)
    front = fillet(front_r)
    top = fillet(top_r)

    # ---- the body: the three silhouettes intersected, the edges rounded
    body = prism(side, "side", -2, 2, "body")
    boolean(body, prism(top, "top", -1, 4), "INTERSECT")
    boolean(body, prism(front, "front", -4, 4), "INTERSECT")
    bevel(body, 0.035, 3, 28)

    # the windows, in the side view: what of the silhouette is above the belt (rising toward the back), inset by the pillars
    belt = s["belt"]
    rise = s["belt_rise"]
    x_front = max(p[0] for p in s["side"])
    x_rear = min(p[0] for p in s["side"])
    # the windscreen and the back window: bands across the car round the silhouette's sloping lines, as wide as the
    # silhouette from the front inset by the pillars' width
    roof_z = max(p[1] for p in s["side"])
    cs = s["side"]
    segs = [(Vector(cs[i][:2]), Vector(cs[(i + 1) % len(cs)][:2])) for i in range(len(cs))]
    ws0, ws1 = max((g for g in segs if g[0].x > -0.5 and g[1].x > -0.5), key=lambda g: g[1].y - g[0].y)
    back_line = max((g for g in segs if g[0].x < 0 and g[1].x < 0 and g[0].y > belt + 0.2), key=lambda g: g[0].y - g[1].y)
    if back_line[0].y - back_line[1].y < 0.2:
        back_line = None

    def behind(poly, line, dist):
        """Keeps what is at least dist inside the silhouette's edge along the line (the silhouette is CCW)."""
        A, B = line
        d = (B - A).normalized()
        return clip(poly, -d.y, d.x, d.y * A.x - d.x * A.y - dist)

    # the side glass: the silhouette inset by the roof rail, above the belt (rising toward the back), behind the
    # A pillar, ahead of the C pillar
    k = rise / (x_front - x_rear)
    gh = offset(side_r, 0.075)
    gh = clip(gh, k, 1, -(belt + 0.02 + rise + k * x_front - rise))
    gh = behind(gh, (ws0, ws1), 0.1)
    if back_line:
        gh = behind(gh, back_line, 0.13)
    if "bed" in s:
        gh = clip(gh, 1, 0, -(s["bed"][1] + 0.1))  # (the pickup: the cab only)
    front_in = fillet(offset(front_r, 0.08))

    def band(a, b, inset):
        d = (b - a).normalized()
        n = Vector((-d.y, d.x))
        a2 = a + d * inset
        b2 = b - d * inset
        return [tuple(a2 - n * 0.15), tuple(b2 - n * 0.15), tuple(b2 + n * 0.07), tuple(a2 + n * 0.07)]

    cutters = []
    ws = prism(band(ws0, ws1, 0.06), "side", -2, 2, "ws", "cut")
    boolean(ws, prism(front_in, "front", -4, 4), "INTERSECT")
    cutters.append(ws)
    if "bed" not in s:
        if back_line:
            bw = prism(clip(band(back_line[0], back_line[1], 0.07), 0, 1, -(belt + 0.05)), "side", -2, 2, "bw", "cut")
            boolean(bw, prism(front_in, "front", -4, 4), "INTERSECT")
            cutters.append(bw)
    else:
        # the pickup's cab: a back window in the cab's rear wall
        xb = s["bed"][1] + 0.06
        bw = box(xb - 0.2, xb + 0.12, -0.5, 0.5, belt + 0.06, roof_z - 0.12, "bw", "cut")
        cutters.append(bw)
    # the side windows: the greenhouse split at the pillars
    edges = sorted(s["pillars"], reverse=True)
    lo_x = -9
    pieces = []
    bounds = [9] + edges + [-9]
    for k in range(len(bounds) - 1):
        hi, lo = bounds[k], bounds[k + 1]
        g = gh
        if hi < 9:
            g = clip(g, -1, 0, hi - 0.05)
        if lo > -9:
            g = clip(g, 1, 0, -(lo + 0.05))
        if len(g) >= 3 and abs(area(g)) > 0.02:
            pieces.append(g)
    for k, g in enumerate(pieces):
        print("DLO", k, [tuple(round(c, 3) for c in p[:2]) for p in g])
        cutters.append(prism(fillet([(*p[:2], 0.05) for p in g], 2), "side", -2, 2, f"dlo{k}", "cut"))

    # the glass: the body's own surface where the openings go, set back a little
    glass = []
    for c in cutters:
        g = copy(body, "glass")
        boolean(g, c, "INTERSECT", keep=True)
        keep_faces(g, ["car_paint"])
        push(g, -0.007)
        glass.append(set_mat(g, "car_glass"))

    # the cabin: hollow, its walls 5 cm thick
    cx0, cx1, cfloor = s["cabin"]
    cab_side = clip(clip(clip(side_r, -1, 0, cx0), 1, 0, -cx1), 0, 1, -cfloor)
    cab = prism(fillet(offset(cab_side, 0.05)), "side", -2, 2, "cab", "car_interior")
    boolean(cab, prism(fillet(offset(front_r, 0.05)), "front", -4, 4), "INTERSECT")
    boolean(cab, prism(fillet(offset(top_r, 0.05)), "top", -1, 4), "INTERSECT")
    shell = copy(body, "shell")
    boolean(shell, cab, "DIFFERENCE")
    if "bed" in s:
        bx0, bx1, bz = s["bed"]
        boolean(shell, set_mat(box(bx0 - 0.5, bx1, -hw + 0.06, hw - 0.06, bz, 3), "car_trim"), "DIFFERENCE")
    for c in cutters:
        set_mat(c, "car_trim")
        boolean(shell, c, "DIFFERENCE")

    # wheel wells
    R = s["R"]
    for x in s["wheels"]:
        for sg in (1, -1):
            y0, y1 = sorted((sg * (hw - 0.3), sg * (hw + 0.4)))
            boolean(shell, set_mat(cylinder_y(x, R, R + 0.055, y0, y1), "car_trim"), "DIFFERENCE")

    # shut lines: the doors, the hood, the trunk or hatch, the fuel flap
    grooves = []
    door_x = [ws0.x - 0.06] + [p for p in s["pillars"]]
    if t == "pickup":
        door_x = [ws0.x - 0.06, s["bed"][1] + 0.12]
    if t == "van":
        door_x = [ws0.x - 0.06, 0.72, -0.6]
    top_z = belt + 0.02
    for x in door_x[: (2 if t in ("pickup", "hatch") else 3)]:
        for sg in (1, -1):
            y0, y1 = sorted((sg * (hw - 0.035), sg * (hw + 0.4)))
            grooves.append(box(x - 0.003, x + 0.003, y0, y1, 0.3 if t != "4x4" else 0.42, roof_z - 0.08))
    # the hood: across at the cowl, and along each side
    hx = ws0.x + 0.06
    grooves.append(box(hx - 0.003, hx + 0.003, -hw + 0.12, hw - 0.12, 0.5, ws0.y + 0.05))
    for sg in (1, -1):
        y = sg * (hw - 0.13)
        grooves.append(box(hx, x_front + 1, y - 0.003, y + 0.003, s["head"][4] - 0.03, 2))
    if "trunk" in s["extras"]:
        tx = back_line[1].x - 0.02
        grooves.append(box(tx - 0.003, tx + 0.003, -hw + 0.12, hw - 0.12, 0.5, 2))
        for sg in (1, -1):
            y = sg * (hw - 0.12)
            grooves.append(box(x_rear - 1, tx, y - 0.003, y + 0.003, s["tail"][3], 2))
    if "bed" not in s and "trunk" not in s["extras"]:
        # the hatch or tailgate: round the back, below the back window down to the bumper
        tz = s["tail"][3] - 0.12
        for sg in (1, -1):
            y = sg * (hw - 0.14)
            grooves.append(box(x_rear - 1, x_rear + 0.35, y - 0.003, y + 0.003, tz, roof_z - 0.05))
        grooves.append(box(x_rear - 1, x_rear + 0.25, -hw + 0.14, hw - 0.14, tz - 0.003, tz + 0.003))
    if "sliding" in s["extras"]:
        # the van's sliding door: its rail along the side below the windows
        grooves.append(box(-1.55, 0.2, hw - 0.02, hw + 0.4, belt - 0.07, belt - 0.064))
    for g in grooves:
        set_mat(g, "car_trim")
        boolean(shell, g, "DIFFERENCE")

    # ---- skins lifted off the body: lamps, grille, bumpers, cladding, blacked-out pillars
    parts = [shell] + glass
    hx0, hy0, hy1, hz0, hz1 = s["head"]
    for sg in (1, -1):
        y0, y1 = sorted((sg * hy0, sg * (hy1 + 0.3)))
        parts.append(skin(shell, box(hx0, x_front + 1, y0, y1, hz0, hz1), "car_metal", 0.004))  # the reflector behind its clear lens
        tx0, ty0, ty1, tz0, tz1 = s["tail"]
        y0, y1 = sorted((sg * ty0, sg * (ty1 + 0.3)))
        parts.append(skin(shell, box(x_rear - 1, tx0, y0, y1, tz0, tz1), "car_lamp", 0.004))
        # the indicator and the reverse lamp: small, at the bottom of the tail lamp
    gw, gz0, gz1 = s["grille"]
    parts.append(skin(shell, box(x_front - 0.4, x_front + 1, -gw, gw, gz0, gz1), "car_trim", 0.003))
    iw, iz0, iz1 = s["intake"]
    parts.append(skin(shell, box(x_front - 0.3, x_front + 1, -iw, iw, iz0, iz1), "car_trim", 0.003))
    # bumpers: body colour with a black rubbing strip, a black valance under them (the old pickup's are chrome bars)
    fz = s["intake"][2] + 0.04
    rz = s["plates"][1] - 0.13
    if s.get("chrome_bumpers"):
        for xe, sg in ((x_front, 1), (x_rear, -1)):
            b = rounded_box(xe - 0.06 if sg > 0 else xe - 0.08, xe + 0.08 if sg > 0 else xe + 0.06, -hw + 0.02, hw - 0.02, 0.42, 0.6, 0.03, "car_metal", "bumper")
            parts.append(b)
    else:
        parts.append(skin(shell, box(x_front - 0.45, x_front + 1, -hw - 1, hw + 1, fz, fz + 0.06), "car_trim", 0.006))
        parts.append(skin(shell, box(x_rear - 1, x_rear + 0.45, -hw - 1, hw + 1, rz, rz + 0.06), "car_trim", 0.006))
        parts.append(skin(shell, box(x_rear - 1, x_rear + 0.25, -hw - 1, hw + 1, 0, 0.3), "car_trim", 0.003))
    # the body-side moulding along the doors (not on the 4x4 and the pickup, which have cladding or nothing)
    if not s.get("cladding") and t != "pickup":
        mz = s["side_strip"] if "side_strip" in s else 0.5
        for sg in (1, -1):
            y0, y1 = sorted((sg * (hw - 0.06), sg * (hw + 1)))
            for x0, x1 in ((s["wheels"][1] + R + 0.12, s["wheels"][0] - R - 0.12),):
                parts.append(skin(shell, box(x0, x1, y0, y1, mz, mz + 0.045), "car_trim", 0.007))
    # the fuel flap, on the right behind the back door
    fx = s["wheels"][1] + 0.05
    parts.append(skin(shell, box(fx - 0.08, fx + 0.08, -hw - 1, -hw + 0.1, belt - 0.22, belt - 0.08), "car_paint", 0.0015))
    # the B pillar blacked out
    for x in s["pillars"][:1] if t not in ("pickup",) else []:
        parts.append(skin(shell, box(x - 0.045, x + 0.045, -hw - 1, hw + 1, belt + 0.02, roof_z - 0.07), "car_trim", 0.002))
    if s.get("cladding"):
        parts.append(skin(shell, box(x_rear + 0.2, x_front - 0.2, -hw - 1, hw + 1, 0, s["cladding"]), "car_trim", 0.004))
    if s.get("flares"):
        for x in s["wheels"]:
            ring = cylinder_y(x, R, R + 0.14, -hw - 1, hw + 1)
            parts.append(skin(shell, ring, "car_trim", 0.012))

    # ---- placed details: mirrors, handles, wipers, plates measured
    shell_bvh = BVHTree.FromObject(shell, bpy.context.evaluated_depsgraph_get())

    def hit_side(x, z, sg):
        r = shell_bvh.ray_cast(Vector((x, sg * 3, z)), Vector((0, -sg, 0)))
        return r[0]

    def hit_end(y, z, sg):
        r = shell_bvh.ray_cast(Vector((sg * 4, y, z)), Vector((-sg, 0, 0)))
        return r[0]

    for sg in (1, -1):
        # the door mirror, on its stalk at the windscreen's foot
        mx = ws0.x - 0.18
        p = hit_side(mx, belt + 0.06, sg) or Vector((mx, sg * hw, belt + 0.06))
        housing = rounded_box(-0.07, 0.07, 0, 0.17, -0.055, 0.055, 0.03, "car_paint", "mirror")
        if sg < 0:
            place(housing, Matrix.Scale(-1, 4, (0, 1, 0)))
        place(housing, Matrix.Translation(p + Vector((0, sg * 0.03, 0.08))))
        stalk = rounded_box(-0.03, 0.03, 0, 0.06, -0.02, 0.02, 0.01, "car_trim", "stalk")
        if sg < 0:
            place(stalk, Matrix.Scale(-1, 4, (0, 1, 0)))
        place(stalk, Matrix.Translation(p + Vector((0, 0, 0.06))))
        face = rounded_box(-0.074, -0.068, sg * 0.01 if sg > 0 else -0.16, 0.16 if sg > 0 else -0.01, -0.045, 0.045, 0.0, "car_metal", "mirror_glass")
        place(face, Matrix.Translation(p + Vector((0, sg * 0.03, 0.08))))
        parts += [housing, stalk, face]
        # door handles: under the belt, at the back of each door
        hxs = [d - 0.12 for d in door_x[1:]] if len(door_x) > 1 else []
        hxs = [door_x[0] - 0.35] + ([door_x[1] - 0.12] if t in ("sedan", "suv", "4x4", "van") and len(door_x) > 1 else [])
        if t == "van":
            hxs = [0.72 - 0.15, -0.55 - 0.15]
        for x in hxs:
            q = hit_side(x, belt - 0.1, sg)
            if q:
                h = rounded_box(-0.075, 0.075, -0.012, 0.012, -0.016, 0.016, 0.008, "car_trim" if t in ("4x4", "pickup") else "car_paint", "handle")
                place(h, Matrix.Translation(q + Vector((0, sg * 0.008, 0))))
                parts.append(h)
    # wipers on the cowl
    for y in (-0.08, 0.45):
        w = box(-0.3, 0.3, -0.008, 0.008, -0.006, 0.006, "wiper", "car_trim")
        d = (ws1 - ws0).normalized()
        place(w, Matrix.Rotation(-0.25, 4, "Z"))
        place(w, Matrix.Rotation(-math.atan2(d.y, d.x) + math.pi, 4, "Y") if False else Matrix())
        place(w, Matrix.Translation((ws0.x - 0.02 + 0.04, y, ws0.y + 0.03)))
        parts.append(w)
    plates = {}
    for key, sg, z in (("front", 1, s["plates"][0]), ("rear", -1, s["plates"][1])):
        if s.get("chrome_bumpers"):
            # on the bumper bar's face
            z = 0.51
            p = Vector(((x_front + 0.08) if sg > 0 else (x_rear - 0.08), 0, z))
        else:
            p = hit_end(0, z, sg) or Vector((sg * s["L"] / 2, 0, z))
        # a flat black frame for the plate; the game hangs the plate itself 3 mm in front of it
        f = rounded_box(-0.012, 0.012, -0.165, 0.165, -0.085, 0.085, 0.006, "car_trim", "plate_frame")
        place(f, Matrix.Translation(p + Vector((sg * 0.004, 0, 0))))
        parts.append(f)
        plates[key] = {"x": round(p.x + sg * 0.007, 3), "y": round(z, 3)}

    # ---- extras
    ex = s["extras"]
    if "antenna" in ex:
        a = rounded_box(-0.004, 0.004, -0.004, 0.004, 0, 0.55, 0.0, "car_trim", "antenna")
        place(a, Matrix.Rotation(-0.35, 4, "Y"))
        place(a, Matrix.Translation((-1.0, -0.4, 1.4)))
        parts.append(a)
    if "rails" in ex or "bars" in ex:
        for sg in (1, -1):
            y = sg * (hw - 0.2 if t != "4x4" else hw - 0.14)
            xs = [ws1.x - 0.1, x_rear + 0.2]
            z = roof_z + 0.0
            for xx in xs:
                foot = rounded_box(xx - 0.05, xx + 0.05, y - 0.02, y + 0.02, z - 0.06, z + 0.05, 0.015, "car_trim", "foot")
                parts.append(foot)
            parts.append(rounded_box(xs[1], xs[0], y - 0.016, y + 0.016, z + 0.03, z + 0.06, 0.012, "car_trim" if t != "van" else "car_metal", "rail"))
    if "wiper_rear" in ex:
        w = box(-0.004, 0.004, -0.25, 0.05, -0.006, 0.006, "rwiper", "car_trim")
        place(w, Matrix.Translation((x_rear - 0.01, 0, (s["tail"][4] + roof_z) / 2 - 0.05)))
        parts.append(w)
    if "step" in ex:
        for sg in (1, -1):
            parts.append(rounded_box(s["wheels"][1] + R + 0.1, s["wheels"][0] - R - 0.1, sg * hw - 0.12 if sg > 0 else -hw - 0.04, sg * hw + 0.04 if sg > 0 else -hw + 0.12, 0.36, 0.41, 0.015, "car_trim", "step"))
    if "rack" in ex:
        # a black pipe rack over the bed
        bx0, bx1, bz = s["bed"]
        hr = hw - 0.05
        for xx in (bx1 + 0.02, x_rear + 0.06):
            for sg in (1, -1):
                parts.append(rounded_box(xx - 0.02, xx + 0.02, sg * hr - 0.02, sg * hr + 0.02, 1.0, 1.66 if xx > -1 else 1.55, 0.01, "car_trim", "post"))
        parts.append(rounded_box(bx1 - 0.02, bx1 + 0.06, -hr, hr, 1.64, 1.68, 0.01, "car_trim", "bar"))
        for sg in (1, -1):
            for z in (1.3, 1.53):
                parts.append(rounded_box(x_rear + 0.06, bx1 + 0.02, sg * hr - 0.02, sg * hr + 0.02, z - 0.02, z + 0.02, 0.01, "car_trim", "rail"))
        parts.append(rounded_box(x_rear + 0.04, x_rear + 0.08, -hr, hr, 1.53, 1.57, 0.01, "car_trim", "bar"))
    # the exhaust under the back, on the right
    e = lathe([(0.026, -0.3), (0.03, -0.3), (0.03, 0.0), (0.026, 0.0)], 12, "exhaust", "car_metal")
    place(e, Matrix.Rotation(math.pi / 2, 4, "Z"))
    place(e, Matrix.Translation((x_rear + 0.27, -0.45, 0.26 if t not in ("4x4", "pickup") else 0.36)))
    parts.append(e)

    # ---- the cabin's furniture
    inner = []
    seats_x = ws0.x - 0.75
    cab_floor = cfloor
    sw = 0.24

    def seat(x, y, w=0.5):
        out = []
        out.append(rounded_box(x - 0.22, x + 0.26, y - w / 2, y + w / 2, cab_floor, cab_floor + 0.16, 0.05, "car_interior", "cushion"))
        back = rounded_box(-0.06, 0.06, y - w / 2 + 0.02, y + w / 2 - 0.02, 0, 0.62, 0.05, "car_interior", "back")
        place(back, Matrix.Translation((0, 0, 0)) @ Matrix.Rotation(-0.25, 4, "Y"))
        place(back, Matrix.Translation((x - 0.26, 0, cab_floor + 0.12)))
        head = rounded_box(-0.05, 0.05, y - 0.13, y + 0.13, 0, 0.18, 0.04, "car_interior", "head")
        place(head, Matrix.Translation((x - 0.42, 0, cab_floor + 0.76)))
        return out + [back, head]

    for y in (0.36, -0.36):
        inner += seat(seats_x, y)
    rows = s.get("seats", 2)
    for r in range(1, rows):
        rx = seats_x - 0.85 * r
        if rx - 0.4 > cx1:
            inner += seat(rx, 0, 1.3)
    # dashboard, console, steering wheel (the driver sits on the left)
    dz = belt + 0.02
    inner.append(rounded_box(ws0.x - 0.55, ws0.x - 0.16, -hw + 0.1, hw - 0.1, dz - 0.3, dz, 0.06, "car_interior", "dash"))
    inner.append(rounded_box(seats_x - 0.3, ws0.x - 0.4, -0.1, 0.1, cab_floor, cab_floor + 0.22, 0.04, "car_interior", "console"))
    wheel = lathe([(0.17, -0.016), (0.2, -0.016), (0.2, 0.016), (0.17, 0.016)], 20, "steering", "car_trim")
    place(wheel, Matrix.Rotation(math.radians(65), 4, "X") @ Matrix.Rotation(math.pi / 2, 4, "X"))
    place(wheel, Matrix.Rotation(math.radians(-25), 4, "Y"))
    place(wheel, Matrix.Translation((ws0.x - 0.55, 0.36, dz + 0.02)))
    inner.append(wheel)
    # the rear-view mirror
    inner.append(rounded_box(ws1.x + 0.02, ws1.x + 0.06, -0.12, 0.12, ws1.y - 0.14, ws1.y - 0.08, 0.01, "car_trim", "rvm"))

    # ---- the wheels
    wheels = []
    for x in s["wheels"]:
        for sg in (1, -1):
            wheels += wheel_parts(s, x, sg * (hw - s["tyreW"] / 2 - 0.035), sg)
    if "spare" in ex:
        sp = wheel_parts(s, 0, 0, 1)
        for o in sp:
            place(o, Matrix.Rotation(math.pi / 2, 4, "Z"))
            place(o, Matrix.Translation((x_rear - s["tyreW"] / 2 - 0.04, 0, 1.0)))
        wheels += sp
        wheels.append(skin(shell, cylinder_y(0, 0, 0.0, 0, 0), "car_trim") if False else None)

    return dict(near=parts + inner + wheels, coarse=parts + wheels, plates=plates, size=(s["L"], s["W"], s["H"]))


def wheel_parts(s, x, y, sg):
    """Tyre, rim and brake disc of one wheel at (x, y), its outer face toward sg (+1 the left)."""
    R = s["R"]
    w = s["tyreW"]
    rim = s["rimR"]
    out = []
    tyre = lathe(
        [(rim + 0.004, -w / 2 + 0.012), (R - 0.07, -w / 2), (R - 0.022, -w / 2 + 0.014), (R, -w / 2 + 0.045), (R, w / 2 - 0.045), (R - 0.022, w / 2 - 0.014), (R - 0.07, w / 2), (rim + 0.004, w / 2 - 0.012)],
        24, "tyre", "car_trim")
    out.append(tyre)
    # the rim: a barrel, and its face at the outer side, dished, with the openings between the spokes
    face_y = w / 2 - 0.028
    barrel = lathe([(rim - 0.012, -w / 2 + 0.02), (rim + 0.006, -w / 2 + 0.014), (rim + 0.006, w / 2 - 0.006), (rim - 0.012, w / 2 - 0.016)], 24, "barrel", "car_metal")
    out.append(barrel)
    face = lathe([(0.0, face_y - 0.03), (rim - 0.01, face_y - 0.012), (rim + 0.002, face_y + 0.004), (rim - 0.02, face_y + 0.012), (rim * 0.45, face_y + 0.002), (0.06, face_y + 0.016), (0.0, face_y + 0.02)], 24, "face", "car_metal")
    count = 8 if s["steel"] else 5
    hole_r = rim * (0.11 if s["steel"] else 0.2)
    hole_at = rim * (0.66 if s["steel"] else 0.6)
    for k in range(count):
        a = 2 * math.pi * (k + 0.5) / count
        c = cylinder_y(hole_at * math.cos(a), hole_at * math.sin(a), hole_r, face_y - 0.1, face_y + 0.1, "hole", "car_trim", 10)
        # (the circle in x, z: turned to the wheel's frame below, so this is its own (r cos, r sin))
        boolean(face, c, "DIFFERENCE")
    out.append(face)
    # the brake disc and hub behind the face, dark, so nothing shows through the openings
    out.append(lathe([(0.0, -0.02), (rim * 0.82, -0.02), (rim * 0.82, 0.0), (0.0, 0.0)], 20, "disc", "car_trim"))
    # wheel nuts
    for k in range(4 if s["steel"] else 5):
        a = 2 * math.pi * k / (4 if s["steel"] else 5)
        n = lathe([(0.0, 0.0), (0.011, 0.0), (0.011, 0.014), (0.0, 0.016)], 6, "nut", "car_metal")
        place(n, Matrix.Translation((math.cos(a) * 0.06, face_y + 0.014, math.sin(a) * 0.06)))
        out.append(n)
    # into place: the lathe's axis (y) is the axle; the outer face at +y, turned for the other side
    for o in out:
        if sg < 0:
            place(o, Matrix.Rotation(math.pi, 4, "Z"))
        place(o, Matrix.Translation((x, y, R)))
    return out


def finish(objs, suffix):
    """Joins by material: one object per material, named for it (plus the suffix)."""
    objs = [o for o in objs if o]
    # split every object by material first
    for o in list(objs):
        o.data.update()
    by = {m: [] for m in MATS}
    for o in objs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        for k, m in enumerate(MATS):
            faces = [f for f in bm.faces if f.material_index == k]
            if not faces:
                continue
            nb = bmesh.new()
            vmap = {}
            for f in faces:
                vs = []
                for v in f.verts:
                    if v.index not in vmap:
                        vmap[v.index] = nb.verts.new(v.co)
                    vs.append(vmap[v.index])
                try:
                    nf = nb.faces.new(vs)
                    nf.smooth = True
                except ValueError:
                    pass
            me = bpy.data.meshes.new(m)
            nb.to_mesh(me)
            me.materials.append(material(m))
            nb.free()
            me.set_sharp_from_angle(angle=math.radians(32))
            no = bpy.data.objects.new(m + suffix, me)
            bpy.context.scene.collection.objects.link(no)
            by[m].append(no)
        bm.free()
    out = []
    for m, lst in by.items():
        if m == "cut" or not lst:
            continue
        j = join(lst, m + suffix)
        out.append(j)
    return out


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)


def decimated(objs, ratio):
    out = []
    for o in objs:
        c = copy(o, o.name.replace("_near", "") + "_far")
        if o.name.startswith("car_glass") or o.name.startswith("car_lamp"):
            out.append(c)
            continue
        m = c.modifiers.new("dec", "DECIMATE")
        m.ratio = ratio
        m.use_collapse_triangulate = True
        bake(c)
        c.data.set_sharp_from_angle(angle=math.radians(32))
        out.append(c)
    return out


def preview(t, near, path):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_cavity = True
    scene.render.resolution_x = 900
    scene.render.resolution_y = 600
    scene.world = scene.world or bpy.data.worlds.new("w")
    cam = bpy.data.objects.get("cam") or bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    if cam.name not in scene.collection.objects:
        scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.lens = 50
    for name, pos in (("front", (5.2, 3.8, 1.6)), ("back", (-5.2, 3.6, 1.8)), ("side", (0.0, -7.0, 1.0)), ("close", (2.6, 2.2, 1.3))):
        cam.location = pos
        target = Vector((0 if name != "close" else 1.2, 0, 0.75))
        d = target - Vector(pos)
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(path, f"car_{t}_{name}.png")
        bpy.ops.render.render(write_still=True)


for t in SPECS:
    if ONLY and t not in ONLY:
        continue
    clear()
    r = build(t)
    near = finish(r["near"], "")
    # remove the sources (finish copied them)
    for o in list(bpy.data.objects):
        if o not in near:
            bpy.data.objects.remove(o)
    coarse_names = {"car_paint", "car_glass", "car_trim", "car_metal", "car_lamp"}
    far = decimated([o for o in near if o.name in coarse_names], 0.22)
    if PREVIEW:
        os.makedirs(PREVIEW, exist_ok=True)
        for o in far:
            o.hide_render = True
        preview(t, near, PREVIEW)
        for o in far:
            o.hide_render = False
    # glTF: one node per material, near and far
    for o in bpy.data.objects:
        o.select_set(o in near or o in far)
    path = os.path.join(OUT, f"car_{t}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_materials="NONE", export_texcoords=False, export_normals=True)
    print(f"car {t}: near {sum(tris(o) for o in near)} tris, far {sum(tris(o) for o in far)} tris; plates {json.dumps(r['plates'])}; " + ", ".join(f"{o.name} {tris(o)}" for o in near))
