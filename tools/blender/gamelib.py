# Helpers for building the station in the game's own coordinates (x east, y up, z south),
# on top of lib.py. Game (x, y, z) maps to Blender (x, -z, y).
# Needs REPO in globals and lib.py already exec'd.
import json, random

LAYOUT = json.load(open(os.path.join(REPO, "src", "layout.json")))
FY = LAYOUT["FY"]


def gv(x, y, z):
    return Vector((x, -z, y))


M_ = {}


def gm(name, color=(0.6, 0.6, 0.6), rough=0.6, metal=0.0, emit=None):
    """Material by name. The game replaces these with its own by name; colours here are for the viewport."""
    if name not in M_:
        M_[name] = mat(name, color, rough, metal, emit)
    return M_[name]


PAL = {
    "wall_ext": (0.80, 0.79, 0.74), "wall_ext_b": (0.55, 0.66, 0.65), "wall_ext_c": (0.73, 0.66, 0.48), "wall_int": (0.76, 0.72, 0.62),
    "ceiling": (0.74, 0.72, 0.65), "floor_lino": (0.5, 0.42, 0.33), "roof": (0.5, 0.51, 0.5), "trim": (0.2, 0.23, 0.25), "frame": (0.16, 0.19, 0.2),
    "wood": (0.55, 0.5, 0.45), "wood_dark": (0.36, 0.27, 0.18), "metal_grey": (0.42, 0.45, 0.47), "metal_green": (0.2, 0.33, 0.24),
    "metal_blue": (0.15, 0.25, 0.38), "metal_red": (0.5, 0.14, 0.09), "metal_black": (0.04, 0.045, 0.05), "rubber": (0.02, 0.02, 0.02),
    "plastic_cream": (0.78, 0.74, 0.62), "plastic_dark": (0.06, 0.065, 0.07), "cloth_grey": (0.3, 0.34, 0.4), "cloth_olive": (0.3, 0.3, 0.2),
    "cloth_red": (0.45, 0.14, 0.11), "mattress": (0.74, 0.7, 0.6), "paper": (0.85, 0.82, 0.7), "brass": (0.6, 0.45, 0.15), "enamel_white": (0.85, 0.84, 0.8),
    "glass": (0.6, 0.7, 0.75), "concrete": (0.55, 0.54, 0.51), "paint_yellow": (0.85, 0.62, 0.08), "paint_white": (0.86, 0.85, 0.80),
    "steel_galv": (0.55, 0.57, 0.58), "steel_dark": (0.12, 0.13, 0.14), "paint_red": (0.62, 0.12, 0.08), "grating": (0.2, 0.21, 0.22),
    "emit_lamp": (1.0, 0.9, 0.7), "emit_led": (0.2, 1.0, 0.4), "emit_red": (1.0, 0.2, 0.1), "emit_screen": (0.1, 0.3, 0.2),
}
METAL = {"roof": 0.5, "trim": 0.5, "frame": 0.6, "metal_grey": 0.6, "metal_green": 0.3, "metal_blue": 0.3, "metal_red": 0.3, "metal_black": 0.5, "brass": 0.9, "steel_galv": 0.75, "steel_dark": 0.6, "grating": 0.7}


def m(name):
    return gm(name, PAL.get(name, (0.6, 0.6, 0.6)), 0.6, METAL.get(name, 0.0), PAL[name] if name.startswith("emit") else None)


class G(Part):
    """Part with game-coordinate helpers. Signatures follow the game's own grey-box helpers."""

    def gbox(self, w, h, d, x, y, z, mn, ry=0.0, rx=0.0, rz=0.0, bevel=0.0):
        R = Matrix.Rotation(ry, 4, "Z") @ Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(-rz, 4, "Y")
        Mx = Matrix.Translation(gv(x, y, z)) @ R
        verts = self.box((w, d, h), None, m(mn), matrix=Mx)
        if bevel > 0:
            edges = set()
            for v in verts:
                edges.update(v.link_edges)
            r = bmesh.ops.bevel(self.bm, geom=list(edges), offset=bevel, segments=1, affect="EDGES", profile=0.5)
            i = self.mi(m(mn))
            for f in r["faces"]:
                f.material_index = i
        return verts

    def gcyl(self, rt, rb, h, x, y, z, mn, segs=16, axis="y", caps=True, ry=0.0):
        ax = {"y": (0, 0, 1), "x": (1, 0, 0), "z": (0, -1, 0)}[axis]
        if ry:
            ax = tuple(Matrix.Rotation(ry, 3, "Z") @ Vector(ax))
        # create_cone: radius1 at -depth/2. For axis y, bottom is rb.
        return self.cyl(rb, rt, h, gv(x, y, z), m(mn), axis=ax, segs=segs, caps=caps)

    def gbeam(self, p1, p2, w, mn, h=None):
        return self.beam(gv(*p1), gv(*p2), w, m(mn), h=h)

    def gtube(self, p1, p2, r, mn, segs=8):
        return self.tube(gv(*p1), gv(*p2), r, m(mn), segs)

    def gpoly(self, pts, r, mn, segs=6):
        return self.polytube([gv(*p) for p in pts], r, m(mn), segs)

    def ggrid(self, o, u, v, nu, nv, mn, flip=False):
        """Subdivided quad from origin o along vectors u and v (game coords). Faces o + u x v."""
        o, u, v = gv(*o), gv(*u), gv(*v)
        vs = [[self.bm.verts.new(o + u * (i / nu) + v * (j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
        mi = self.mi(m(mn))
        for i in range(nu):
            for j in range(nv):
                q = (vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1])
                f = self.bm.faces.new(q if not flip else q[::-1])
                f.material_index = mi
                f.tag = True


def split(a, b, step):
    n = max(1, math.ceil((b - a) / step - 1e-6))
    return [(a + (b - a) * i / n, a + (b - a) * (i + 1) / n) for i in range(n)]


def cabin(g, spec, ext="wall_ext", rib=0.3, lights=()):
    """Shell of a prefab cabin: skids, floor, ribbed outer skin, inner lining, openings, roof."""
    cx, cz, w, d, h = spec["cx"], spec["cz"], spec["w"], spec["d"], spec["h"]
    x0, x1, z0, z1 = cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2
    t = 0.14
    # skids and floor
    long_x = w > d
    for k in (-0.36, 0, 0.36):
        if long_x:
            g.gbox(w + 0.5, 0.14, 0.16, cx, 0.09, cz + k * d, "trim")
        else:
            g.gbox(0.16, 0.14, d + 0.5, cx + k * w, 0.09, cz, "trim")
    for ix in (-0.42, 0.42):
        for iz in (-0.42, 0, 0.42):
            g.gbox(0.5, 0.12, 0.5, cx + ix * w, 0.0, cz + iz * d, "concrete")
    g.gbox(w + 0.06, FY - 0.17, d + 0.06, cx, 0.16 + (FY - 0.17) / 2, cz, "trim")
    g.ggrid((x0, FY, z0), (0, 0, d), (w, 0, 0), max(2, round(d / 0.55)), max(2, round(w / 0.55)), "floor_lino")
    g.ggrid((x0, FY + h, z0), (w, 0, 0), (0, 0, d), max(2, round(w / 0.6)), max(2, round(d / 0.6)), "ceiling")
    # roof
    g.gbox(w + 0.5, 0.1, d + 0.5, cx, FY + h + 0.07, cz, "roof")
    for a, b2 in split(-(w + 0.5) / 2 if long_x else -(d + 0.5) / 2, (w + 0.5) / 2 if long_x else (d + 0.5) / 2, 0.42):
        mid = (a + b2) / 2
        if long_x:
            g.gbox(0.07, 0.035, d + 0.5, cx + mid, FY + h + 0.135, cz, "roof")
        else:
            g.gbox(w + 0.5, 0.035, 0.07, cx, FY + h + 0.135, cz + mid, "roof")
    for sx in (-1, 1):
        g.gbox(0.05, 0.2, d + 0.56, cx + sx * (w + 0.5) / 2, FY + h + 0.03, cz, "trim")
        g.gbox(w + 0.56, 0.2, 0.05, cx, FY + h + 0.03, cz + sx * (d + 0.5) / 2, "trim")
    # corner posts
    for px in (x0, x1):
        for pz in (z0, z1):
            g.gbox(0.2, h + 0.02, 0.2, px, FY + h / 2, pz, "trim")
    walls = {"N": (w, z0, "x", cx, -1), "S": (w, z1, "x", cx, 1), "W": (d, x0, "z", cz, -1), "E": (d, x1, "z", cz, 1)}
    for k, (L, fixed, axis, c, out) in walls.items():
        ops = sorted([o for o in spec["openings"] if o["wall"] == k], key=lambda o: o["at"])

        def piece(a, b2, y0, y1, ribs=True):
            if b2 - a < 0.01 or y1 - y0 < 0.01:
                return
            for (sa, sb) in split(a, b2, 0.62):
                for (ya, yb) in split(y0, y1, 0.9):
                    mid, ln, ym, hh = c + (sa + sb) / 2, sb - sa, FY + (ya + yb) / 2, yb - ya
                    for skin, mn in ((out * t / 4, ext), (-out * t / 4, "wall_int")):
                        if axis == "x":
                            g.gbox(ln, hh, t / 2, mid, ym, fixed + skin, mn)
                        else:
                            g.gbox(t / 2, hh, ln, fixed + skin, ym, mid, mn)
            if ribs:
                n = max(1, round((b2 - a) / rib))
                for i in range(n):
                    u = c + a + (i + 0.5) * (b2 - a) / n
                    if axis == "x":
                        g.gbox(0.11, y1 - y0, 0.03, u, FY + (y0 + y1) / 2, fixed + out * (t / 2 + 0.012), ext)
                    else:
                        g.gbox(0.03, y1 - y0, 0.11, fixed + out * (t / 2 + 0.012), FY + (y0 + y1) / 2, u, ext)

        def frame(a, b2, y0, y1, glass, sill):
            mid, ln = c + (a + b2) / 2, b2 - a
            fw, fd = 0.07, t + 0.08

            def fb(lenx, hh, u, y):
                if axis == "x":
                    g.gbox(lenx, hh, fd, u, FY + y, fixed, "frame")
                else:
                    g.gbox(fd, hh, lenx, fixed, FY + y, u, "frame")

            fb(fw, y1 - y0, c + a + fw / 2, (y0 + y1) / 2)
            fb(fw, y1 - y0, c + b2 - fw / 2, (y0 + y1) / 2)
            fb(ln, fw, mid, y1 - fw / 2)
            if sill:
                fb(ln, fw, mid, y0 + fw / 2)
                if axis == "x":
                    g.gbox(ln + 0.12, 0.04, 0.16, mid, FY + y0 - 0.01, fixed + out * 0.12, "frame")
                else:
                    g.gbox(0.16, 0.04, ln + 0.12, fixed + out * 0.12, FY + y0 - 0.01, mid, "frame")
            if glass:
                nm = max(1, round(ln / 1.15))
                for i in range(1, nm):
                    fb(0.05, y1 - y0, c + a + i * ln / nm, (y0 + y1) / 2)
                if axis == "x":
                    g.gbox(ln - 2 * fw, y1 - y0 - 2 * fw, 0.012, mid, FY + (y0 + y1) / 2, fixed, "glass")
                else:
                    g.gbox(0.012, y1 - y0 - 2 * fw, ln - 2 * fw, fixed, FY + (y0 + y1) / 2, mid, "glass")

        cur = -L / 2
        for o in ops:
            a, b2 = o["at"] - o["w"] / 2, o["at"] + o["w"] / 2
            piece(cur, a, 0, h)
            if o.get("door"):
                dh = o.get("h", 2.05)
                piece(a, b2, dh, h)
                frame(a - 0.0, b2 + 0.0, 0, dh + 0.07, False, False)
            else:
                piece(a, b2, 0, o["y0"])
                piece(a, b2, o["y1"], h)
                frame(a, b2, o["y0"], o["y1"], True, True)
            cur = b2
        piece(cur, L / 2, 0, h)
    # ceiling lights
    for (lx, lz, along) in lights:
        if along == "x":
            g.gbox(1.25, 0.05, 0.16, lx, FY + h - 0.03, lz, "enamel_white")
            g.gcyl(0.02, 0.02, 1.15, lx, FY + h - 0.075, lz - 0.035, "emit_lamp", segs=6, axis="x")
            g.gcyl(0.02, 0.02, 1.15, lx, FY + h - 0.075, lz + 0.035, "emit_lamp", segs=6, axis="x")
        else:
            g.gbox(0.16, 0.05, 1.25, lx, FY + h - 0.03, lz, "enamel_white")
            g.gcyl(0.02, 0.02, 1.15, lx - 0.035, FY + h - 0.075, lz, "emit_lamp", segs=6, axis="z")
            g.gcyl(0.02, 0.02, 1.15, lx + 0.035, FY + h - 0.075, lz, "emit_lamp", segs=6, axis="z")
    return x0, x1, z0, z1


def steps(g, x, z, w, d, along):
    """Two timber steps up to a door. (x, z) is the centre of the top step."""
    for i, (yy, off) in enumerate(((0.2, 0.0), (0.09, 0.5))):
        px, pz = (x + off * along[0], z + off * along[1])
        sw, sd = (w, d) if along[1] != 0 else (d, w)
        for k in range(3):
            if along[1] != 0:
                g.gbox(sw, 0.05, d / 3 - 0.015, px, yy + 0.035, pz + (k - 1) * d / 3, "wood")
            else:
                g.gbox(d / 3 - 0.015, 0.05, w, px + (k - 1) * d / 3, yy + 0.035, pz, "wood")
        g.gbox(sw * 0.9, yy, sd * 0.8, px, yy / 2, pz, "wood_dark")


def ground_tree_extra():
    """A ground polygon for the occlusion rays (not exported)."""
    s = 400
    return [Vector((-s, -s, 0)), Vector((s, -s, 0)), Vector((s, s, 0)), Vector((-s, s, 0))]


def bake_and_export(name, objs, dist=7.0, rays=28):
    # occlusion with the ground present
    gm_ = bpy.data.meshes.new("_ground")
    gm_.from_pydata(ground_tree_extra(), [], [(0, 1, 2, 3)])
    go = bpy.data.objects.new("_ground", gm_)
    bpy.context.scene.collection.objects.link(go)
    bpy.context.view_layer.update()
    # the ground only shades the others
    bake_vertex_ao(objs + [go], rays=rays, dist=dist)
    bpy.data.objects.remove(go, do_unlink=True)
    os.makedirs(os.path.join(REPO, "public", "models"), exist_ok=True)
    path = os.path.join(REPO, "public", "models", name + ".glb")
    export_glb(path, objs)
    print(name, "tris", tri_count(objs), "bytes", os.path.getsize(path))
    frame_view(objs)
