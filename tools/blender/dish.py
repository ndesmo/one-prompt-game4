# The hero model: a 15 m radio dish in three moving parts (base, az, el).
# Run in Blender with REPO set in globals:  exec(open(REPO + "/tools/blender/dish.py").read(), {"REPO": REPO})
# Blender axes: Z up, the dish looks along +Y at elevation 0 (exports as three.js -Z).
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

exec(open(os.path.join(REPO, "tools", "blender", "lib.py")).read())

clear_scene()
WHITE = mat("paint_white", (0.86, 0.85, 0.80), 0.5, 0.05)
PANEL = mat("panel_white", (0.90, 0.89, 0.85), 0.42, 0.08)
BACK = mat("panel_back", (0.62, 0.63, 0.62), 0.55, 0.3)
STEEL = mat("steel_galv", (0.55, 0.57, 0.58), 0.45, 0.75)
DARK = mat("steel_dark", (0.12, 0.13, 0.14), 0.5, 0.6)
YELLOW = mat("paint_yellow", (0.85, 0.62, 0.08), 0.55, 0.1)
CONC = mat("concrete", (0.55, 0.54, 0.51), 0.95, 0.0)
RED = mat("paint_red", (0.62, 0.12, 0.08), 0.5, 0.1)
GRATE = mat("grating", (0.2, 0.21, 0.22), 0.6, 0.7)

AZ_Z = 8.7     # top of the fixed tower
EL_Z = 11.0    # elevation axis
F = 5.4        # focal length
R = 7.5        # dish radius
VY = 1.5       # paraboloid vertex, metres in front of the axis


def para(r):
    return VY + r * r / (4 * F)


# ---------------------------------------------------------------- base
b = Part("dish_base")
# pad with chamfered top and a round plinth
b.box((9.0, 9.0, 0.5), (0, 0, -0.05), CONC)
b.box((8.6, 8.6, 0.06), (0, 0, 0.21), CONC)
b.cyl(1.62, 1.55, 0.36, (0, 0, 0.38), CONC, segs=24)
for i in range(12):
    a = i * math.tau / 12 + 0.13
    b.cyl(0.035, 0.035, 0.1, (math.cos(a) * 1.42, math.sin(a) * 1.42, 0.6), DARK, segs=6)
# tower: three tapered courses with flanges
zs = [0.56, 3.2, 5.9, AZ_Z - 0.45]
rs = [1.25, 1.14, 1.04, 0.96]
for i in range(3):
    h = zs[i + 1] - zs[i]
    b.cyl(rs[i], rs[i + 1], h, (0, 0, zs[i] + h / 2), WHITE, segs=28)
    b.cyl(rs[i + 1] + 0.07, rs[i + 1] + 0.07, 0.09, (0, 0, zs[i + 1]), WHITE, segs=28)
    for k in range(20):
        a = k * math.tau / 20
        b.cyl(0.022, 0.022, 0.14, (math.cos(a) * (rs[i + 1] + 0.035), math.sin(a) * (rs[i + 1] + 0.035), zs[i + 1]), DARK, segs=5)
b.cyl(1.33, 1.33, 0.1, (0, 0, 0.6), WHITE, segs=28)
# bearing housing at the top
b.cyl(1.18, 1.05, 0.3, (0, 0, AZ_Z - 0.3), DARK, segs=28)
b.cyl(1.24, 1.24, 0.16, (0, 0, AZ_Z - 0.08), STEEL, segs=28)
# access door, facing -Y
b.box((0.78, 0.1, 1.85), (0, -1.2, 1.55), WHITE)
b.box((0.9, 0.06, 1.97), (0, -1.17, 1.55), STEEL)
b.box((0.05, 0.06, 0.16), (0.28, -1.27, 1.5), DARK)
b.box((0.5, 0.03, 0.22), (0, -1.255, 2.15), DARK)
# cable conduit and junction boxes up the +X side
b.tube((1.3, 0.25, 0.6), (1.02, 0.2, AZ_Z - 0.5), 0.045, STEEL)
b.tube((1.33, 0.38, 0.6), (1.05, 0.31, AZ_Z - 0.5), 0.03, DARK)
b.box((0.16, 0.5, 0.7), (1.3, 0.3, 1.45), STEEL)
b.box((0.14, 0.34, 0.4), (1.22, 0.3, 4.4), STEEL)
# ladder with safety cage on -X side
lx = -1.62
for sy in (-0.23, 0.23):
    b.beam((lx, sy, 0.56), (lx, sy, AZ_Z - 0.9), 0.045, STEEL)
z = 0.85
while z < AZ_Z - 1.0:
    b.tube((lx, -0.23, z), (lx, 0.23, z), 0.016, STEEL, segs=5)
    z += 0.3
for z in (1.6, 3.2, 4.6, 5.9, 7.0):
    rr = 1.25 - (z - 0.56) / (AZ_Z - 1.0) * 0.29
    for sy in (-0.23, 0.23):
        b.beam((lx, sy, z), (-rr + 0.02, sy, z), 0.03, STEEL)
hoops = [2.6 + i * 0.85 for i in range(6)]
for z in hoops:
    pts = [(lx - 0.02 - math.sin(t) * 0.62, math.cos(t) * 0.36, z) for t in [i * math.pi / 6 for i in range(7)]]
    pts = [(lx, 0.36, z)] + [(lx - math.sin(i * math.pi / 6) * 0.66, math.cos(i * math.pi / 6) * 0.36, z) for i in range(1, 6)] + [(lx, -0.36, z)]
    b.polytube(pts, 0.014, YELLOW, segs=4)
for t in (math.pi / 6 * 1.5, math.pi / 2, math.pi / 6 * 4.5):
    b.beam((lx - math.sin(t) * 0.66, math.cos(t) * 0.36, hoops[0]), (lx - math.sin(t) * 0.66, math.cos(t) * 0.36, hoops[-1]), 0.03, YELLOW, h=0.008)
# service platform near the top, open where the ladder arrives
PZ = AZ_Z - 0.95
r0, r1 = 1.0, 2.25
gap = 0.33
n = 30
for i in range(n):
    a0 = math.pi + gap + i * (math.tau - 2 * gap) / n
    a1 = math.pi + gap + (i + 1) * (math.tau - 2 * gap) / n
    p = [(math.cos(a0) * r0, math.sin(a0) * r0), (math.cos(a0) * r1, math.sin(a0) * r1), (math.cos(a1) * r1, math.sin(a1) * r1), (math.cos(a1) * r0, math.sin(a1) * r0)]
    b.quad([(x, y, PZ) for x, y in p], GRATE)
    b.quad([(x, y, PZ - 0.06) for x, y in reversed(p)], GRATE)
    b.quad([(p[1][0], p[1][1], PZ - 0.06), (p[2][0], p[2][1], PZ - 0.06), (p[2][0], p[2][1], PZ), (p[1][0], p[1][1], PZ)], STEEL)
    for hz in (0.55, 1.08):
        b.tube((p[1][0], p[1][1], PZ + hz), (p[2][0], p[2][1], PZ + hz), 0.022, YELLOW, segs=5)
    if i % 3 == 0 or i == n - 1:
        for (x, y) in ((p[1],) if i < n - 1 else (p[1], p[2])):
            b.tube((x, y, PZ), (x, y, PZ + 1.08), 0.022, YELLOW, segs=5)
    if i % 5 == 2:
        am = (a0 + a1) / 2
        b.beam((math.cos(am) * 0.98, math.sin(am) * 0.98, PZ - 0.9), (math.cos(am) * 2.1, math.sin(am) * 2.1, PZ - 0.06), 0.05, STEEL)
base = b.finish((0, 0, 0))

# ---------------------------------------------------------------- az (turret and yoke)
a = Part("dish_az")
a.cyl(1.12, 1.12, 0.5, (0, 0, AZ_Z + 0.25), WHITE, segs=28)
a.cyl(1.2, 1.2, 0.08, (0, 0, AZ_Z + 0.04), DARK, segs=28)
a.box((3.9, 1.7, 0.4), (0, 0, AZ_Z + 0.66), WHITE)
for sx in (-1, 1):
    # tapered yoke arm
    a.box((0.5, 1.5, 0.9), (sx * 1.7, 0, AZ_Z + 1.2), WHITE)
    a.box((0.46, 1.15, 0.9), (sx * 1.7, 0, AZ_Z + 1.9), WHITE)
    a.box((0.42, 0.9, 0.7), (sx * 1.7, 0, EL_Z - 0.05), WHITE)
    a.cyl(0.42, 0.42, 0.52, (sx * 1.7, 0, EL_Z), STEEL, axis=(1, 0, 0), segs=20)
    a.cyl(0.2, 0.2, 0.6, (sx * 1.7, 0, EL_Z), DARK, axis=(1, 0, 0), segs=12)
    # elevation drive: motor and pinion housing by the gear arc
    a.box((0.34, 0.5, 0.5), (sx * 2.12, -0.55, AZ_Z + 0.95), STEEL)
    a.cyl(0.16, 0.16, 0.55, (sx * 2.12, -0.95, AZ_Z + 0.95), DARK, axis=(0, 1, 0), segs=12)
    a.cyl(0.2, 0.2, 0.14, (sx * 2.18, -0.3, AZ_Z + 1.32), DARK, axis=(1, 0, 0), segs=12)
    # gussets
    a.beam((sx * 1.45, 0.7, AZ_Z + 0.86), (sx * 0.5, 0.7, AZ_Z + 0.86), 0.08, WHITE)
# azimuth drive motors on the turret
for ang in (0.7, 2.5, 4.3):
    a.box((0.34, 0.34, 0.5), (math.cos(ang) * 1.25, math.sin(ang) * 1.25, AZ_Z + 0.3), STEEL)
    a.cyl(0.13, 0.13, 0.3, (math.cos(ang) * 1.25, math.sin(ang) * 1.25, AZ_Z + 0.7), DARK, segs=10)
a.box((0.9, 0.6, 0.7), (0, -0.75, AZ_Z + 1.2), STEEL)
a.box((0.5, 0.04, 0.4), (0, -1.06, AZ_Z + 1.2), DARK)
az = a.finish((0, 0, AZ_Z))

# ---------------------------------------------------------------- el (reflector and its structure)
e = Part("dish_el")
C = Vector((0, 0, EL_Z))


def P(x, y, z):
    return Vector((x, y, z)) + C


# axle and hub
e.cyl(0.24, 0.24, 3.0, P(0, 0, 0), STEEL, axis=(1, 0, 0), segs=14)
e.box((2.5, 1.2, 1.2), P(0, 0.35, 0), WHITE)
e.cyl(1.3, 1.3, 0.9, P(0, 1.0, 0), WHITE, axis=(0, 1, 0), segs=24)
e.cyl(1.38, 1.38, 0.1, P(0, 1.42, 0), STEEL, axis=(0, 1, 0), segs=24)
# gear arcs outside the yoke arms
for sx in (-1, 1):
    x = sx * 2.18
    N = 22
    for i in range(N):
        t0 = math.radians(200) + i * math.radians(140) / N  # sweeps the back and underside
        t1 = math.radians(200) + (i + 1) * math.radians(140) / N
        for rr, w, m in ((2.3, 0.1, STEEL),):
            p0 = P(x, math.cos(t0) * rr, math.sin(t0) * rr)
            p1 = P(x, math.cos(t1) * rr, math.sin(t1) * rr)
            e.beam(p0, p1, 0.1, STEEL, h=0.16, up=(1, 0, 0))
        tm = (t0 + t1) / 2
        e.beam(P(x, math.cos(tm) * 2.36, math.sin(tm) * 2.36), P(x, math.cos(tm) * 2.46, math.sin(tm) * 2.46), 0.09, DARK, h=0.08, up=(1, 0, 0))
    for tdeg in (200, 235, 270, 305, 340):
        t = math.radians(tdeg)
        e.beam(P(x, 0, 0), P(x, math.cos(t) * 2.26, math.sin(t) * 2.26), 0.07, STEEL)
    e.cyl(0.3, 0.3, 0.12, P(x, 0, 0), STEEL, axis=(1, 0, 0), segs=14)
    # counterweight arm
    e.beam(P(sx * 1.15, 0.2, 0.25), P(sx * 1.15, -2.9, 0.1), 0.16, WHITE, h=0.3)
    e.beam(P(sx * 1.15, 0.2, -0.3), P(sx * 1.15, -2.6, -0.1), 0.1, WHITE)
    e.box((0.7, 0.9, 1.1), P(sx * 1.15, -3.0, 0.0), CONC)
    e.box((0.76, 0.1, 1.16), P(sx * 1.15, -2.72, 0.0), YELLOW)
e.beam(P(-1.15, -3.0, 0), P(1.15, -3.0, 0), 0.14, WHITE)

# reflector panels: separate, slightly gapped, over a darker backing skin
NB = 48
SEG = 32
RINGS = [0.95, 2.3, 3.75, 5.2, 6.4, R]
GAPA = 0.006  # radians
for ri in range(len(RINGS) - 1):
    ra, rb = RINGS[ri] + 0.018, RINGS[ri + 1] - 0.018
    nseg = SEG if ri > 0 else SEG // 2
    for s in range(nseg):
        a0 = s * math.tau / nseg + GAPA / max(0.4, ra) * 3
        a1 = (s + 1) * math.tau / nseg - GAPA / max(0.4, ra) * 3
        grid = []
        NR, NA = 3, (2 if ri > 1 else 2)
        for i in range(NR + 1):
            r = ra + (rb - ra) * i / NR
            row = []
            for j in range(NA + 1):
                an = a0 + (a1 - a0) * j / NA
                row.append(e.bm.verts.new(P(math.cos(an) * r, para(r), math.sin(an) * r)))
            grid.append(row)
        for i in range(NR):
            for j in range(NA):
                f = e.bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
                f.material_index = e.mi(PANEL)
                f.smooth = True
                f.tag = True
                f.normal_update()
                if f.normal.y < 0:
                    f.normal_flip()
# rim tube
rim = [P(math.cos(k * math.tau / NB) * (R + 0.02), para(R) - 0.02, math.sin(k * math.tau / NB) * (R + 0.02)) for k in range(NB + 1)]
e.polytube(rim, 0.055, STEEL, segs=5)
# centre cover
e.cyl(0.98, 0.9, 0.12, P(0, para(0.9) + 0.02, 0), WHITE, axis=(0, 1, 0), segs=24)

# backup structure: 16 radial trusses and ring purlins
NT = 16
nodes_top, nodes_bot = [], []
rad = [1.3, 2.6, 3.9, 5.2, 6.4, 7.35]
for k in range(NT):
    an = k * math.tau / NT + math.tau / 64
    ca, sa = math.cos(an), math.sin(an)
    top = [P(ca * r, para(r) - 0.1, sa * r) for r in rad]
    # lower chord: from the hub back face out to meet the rim
    bot = []
    for i, r in enumerate(rad):
        t = i / (len(rad) - 1)
        depth = 1.05 * (1 - t) ** 1.4 * 1.0 + 0.0
        bot.append(P(ca * r, para(r) - 0.1 - depth * (1.0 if i < len(rad) - 1 else 0.0), sa * r))
    nodes_top.append(top)
    nodes_bot.append(bot)
    for i in range(len(rad) - 1):
        e.beam(top[i], top[i + 1], 0.07, STEEL)
        e.beam(bot[i], bot[i + 1], 0.06, STEEL)
        if i < len(rad) - 2:
            e.beam(top[i + 1], bot[i + 1], 0.045, STEEL)
            e.beam(bot[i], top[i + 1], 0.04, STEEL)
    e.beam(top[0], bot[0], 0.06, STEEL)
for i in (1, 2, 3, 4):
    for k in range(NT):
        e.beam(nodes_bot[k][i], nodes_bot[(k + 1) % NT][i], 0.045, STEEL)
        if i in (2, 4):
            e.beam(nodes_bot[k][i], nodes_top[(k + 1) % NT][i], 0.03, STEEL)

# quadrupod and feed
FOC = VY + F
for k in range(4):
    an = k * math.tau / 4 + math.tau / 8
    ca, sa = math.cos(an), math.sin(an)
    foot = P(ca * 5.3, para(5.3), sa * 5.3)
    head = P(ca * 0.45, FOC - 0.55, sa * 0.45)
    e.beam(foot, head, 0.11, WHITE, h=0.05)
    e.cyl(0.14, 0.1, 0.12, foot + Vector((0, 0.05, 0)), STEEL, axis=(0, 1, 0), segs=8)
e.cyl(0.62, 0.62, 0.5, P(0, FOC - 0.3, 0), WHITE, axis=(0, 1, 0), segs=20)
e.cyl(0.66, 0.66, 0.06, P(0, FOC - 0.56, 0), STEEL, axis=(0, 1, 0), segs=20)
e.cyl(0.2, 0.42, 0.55, P(0, FOC - 0.85, 0), DARK, axis=(0, 1, 0), segs=16)
e.cyl(0.5, 0.2, 0.22, P(0, FOC + 0.06, 0), WHITE, axis=(0, 1, 0), segs=20)
e.cyl(0.035, 0.035, 0.5, P(0, FOC + 0.4, 0), STEEL, axis=(0, 1, 0), segs=6)
el = e.finish((0, 0, EL_Z))

# beacon marker as its own node, so the game can light it
bk = Part("dish_beacon")
bk.cyl(0.1, 0.1, 0.16, (0, VY + F + 0.7, EL_Z), RED, axis=(0, 1, 0), segs=10)
beacon = bk.finish((0, VY + F + 0.7, EL_Z))

parent(az, base)
parent(el, az)
parent(beacon, el)
objs = [base, az, el, beacon]
print("tris", tri_count(objs))
ok = bake_vertex_ao([base, az, el])
print("ao baked", ok)
os.makedirs(os.path.join(REPO, "public", "models"), exist_ok=True)
export_glb(os.path.join(REPO, "public", "models", "dish.glb"), objs)
print("exported", os.path.getsize(os.path.join(REPO, "public", "models", "dish.glb")))
frame_view(objs)
