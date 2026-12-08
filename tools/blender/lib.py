# Small modelling helpers shared by the model scripts. Run inside Blender.
# The caller provides REPO (the repository folder) in globals; no machine paths live here.
import bpy, bmesh, math
from mathutils import Vector, Matrix, Quaternion

MATS = {}


def mat(name, color, rough=0.6, metal=0.0, emit=None):
    """Named Principled material; three.js re-creates materials by these names."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 1.0
    m.diffuse_color = (*color, 1)
    MATS[name] = m
    return m


class Part:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.mats = []

    def mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def _assign(self, verts, m, smooth_axis=None, smooth=False):
        faces = set()
        for v in verts:
            faces.update(v.link_faces)
        i = self.mi(m)
        for f in faces:
            f.material_index = i
            if smooth:
                f.smooth = True
            elif smooth_axis is not None:
                f.smooth = abs(f.normal.dot(smooth_axis)) < 0.5
        return faces

    def box(self, size, loc, m, rot=None, matrix=None):
        M = matrix if matrix is not None else Matrix.Translation(Vector(loc)) @ (rot.to_matrix().to_4x4() if rot is not None else Matrix.Identity(4))
        M = M @ Matrix.Diagonal((size[0], size[1], size[2], 1))
        r = bmesh.ops.create_cube(self.bm, size=1.0, matrix=M)
        self._assign(r["verts"], m)
        return r["verts"]

    def cyl(self, r1, r2, depth, loc, m, axis=(0, 0, 1), segs=16, caps=True, matrix=None):
        ax = Vector(axis).normalized()
        q = Vector((0, 0, 1)).rotation_difference(ax)
        M = matrix if matrix is not None else Matrix.Translation(Vector(loc)) @ q.to_matrix().to_4x4()
        r = bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=M)
        self._assign(r["verts"], m, smooth_axis=(M.to_3x3() @ Vector((0, 0, 1))).normalized())
        return r["verts"]

    def beam(self, p1, p2, w, m, h=None, up=None):
        p1, p2 = Vector(p1), Vector(p2)
        d = p2 - p1
        L = d.length
        if L < 1e-6:
            return
        z = d / L
        upv = Vector(up) if up is not None else (Vector((0, 0, 1)) if abs(z.z) < 0.9 else Vector((1, 0, 0)))
        x = upv.cross(z).normalized()
        y = z.cross(x)
        R = Matrix((x, y, z)).transposed().to_4x4()
        M = Matrix.Translation((p1 + p2) / 2) @ R
        return self.box((w, h or w, L), None, m, matrix=M)

    def tube(self, p1, p2, r, m, segs=8):
        p1, p2 = Vector(p1), Vector(p2)
        d = p2 - p1
        if d.length < 1e-6:
            return
        return self.cyl(r, r, d.length, (p1 + p2) / 2, m, axis=d, segs=segs, caps=False)

    def polytube(self, pts, r, m, segs=6):
        for a, b in zip(pts[:-1], pts[1:]):
            self.tube(a, b, r, m, segs)

    def quad(self, pts, m, smooth=False):
        vs = [self.bm.verts.new(Vector(p)) for p in pts]
        f = self.bm.faces.new(vs)
        f.material_index = self.mi(m)
        f.smooth = smooth
        return f

    def finish(self, origin=(0, 0, 0), collection=None):
        bmesh.ops.recalc_face_normals(self.bm, faces=[f for f in self.bm.faces if not f.tag])
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        o = bpy.data.objects.new(self.name, me)
        (collection or bpy.context.scene.collection).objects.link(o)
        me.transform(Matrix.Translation(-Vector(origin)))
        o.location = Vector(origin)
        return o


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)


def parent(child, par):
    bpy.context.view_layer.update()
    child.parent = par
    child.matrix_parent_inverse = par.matrix_world.inverted()


def tri_count(objs):
    n = 0
    for o in objs:
        if o.type == "MESH":
            n += sum(len(p.vertices) - 2 for p in o.data.polygons)
    return n


def bake_vertex_ao(objs, rays=24, dist=2.2, seed=3):
    """Ray-cast ambient occlusion into a colour attribute named 'Col' (per face corner).

    Samples sit slightly inside each face and off the surface, so corners that are buried in
    neighbouring parts do not come out black the way a renderer's vertex bake makes them."""
    import random
    from mathutils.bvhtree import BVHTree
    bpy.context.view_layer.update()
    verts, polys = [], []
    for o in objs:
        base = len(verts)
        mw = o.matrix_world
        verts += [mw @ v.co for v in o.data.vertices]
        polys += [[base + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0)
    rng = random.Random(seed)
    dirs = []
    while len(dirs) < rays:
        v = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.05, 1)))
        if 0.05 < v.length <= 1:
            dirs.append(v.normalized())
    wsum = sum(d.z for d in dirs)
    for o in objs:
        me = o.data
        mw = o.matrix_world
        nm = mw.to_3x3()
        if "Col" in me.color_attributes:
            me.color_attributes.remove(me.color_attributes["Col"])
        col = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
        for p in me.polygons:
            n = (nm @ p.normal).normalized()
            c = mw @ p.center
            t = n.orthogonal().normalized()
            bt = n.cross(t)
            for li in p.loop_indices:
                vw = mw @ me.vertices[me.loops[li].vertex_index].co
                pos = vw.lerp(c, 0.18) + n * 0.035
                occ = 0.0
                for d in dirs:
                    wd = t * d.x + bt * d.y + n * d.z
                    hit = tree.ray_cast(pos, wd, dist)
                    if hit[0] is not None:
                        occ += d.z * (1.0 - hit[3] / dist) ** 0.7
                ao = 1.0 - occ / wsum
                ao = 0.18 + 0.82 * ao
                col.data[li].color = (ao, ao, ao, 1.0)
        me.color_attributes.active_color = col
        me.color_attributes.render_color_index = me.color_attributes.find("Col")
    return True


def export_glb(path, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    kw = dict(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
    if "export_vertex_color" in props:
        kw["export_vertex_color"] = "ACTIVE"
    if "export_all_vertex_colors" in props:
        kw["export_all_vertex_colors"] = False
    if "export_active_vertex_color_when_no_material" in props:
        kw["export_active_vertex_color_when_no_material"] = True
    if "export_animations" in props:
        kw["export_animations"] = False
    bpy.ops.export_scene.gltf(**kw)


def frame_view(objs):
    """Point the user's viewport at what is being worked on."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    for win in bpy.context.window_manager.windows:
        for area in win.screen.areas:
            if area.type == "VIEW_3D":
                region = next((r for r in area.regions if r.type == "WINDOW"), None)
                if region:
                    with bpy.context.temp_override(window=win, area=area, region=region):
                        bpy.ops.view3d.view_selected()
                return
