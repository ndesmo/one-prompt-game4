# Builds the station's buildings and props and exports one GLB each into public/models.
# Run in Blender:  exec(open(REPO + "/tools/blender/station.py").read(), {"REPO": REPO, "WHAT": ["quarters"]})
# WHAT may list any of: door, quarters, shed, control, yard, truck. Missing WHAT builds everything.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

exec(open(os.path.join(REPO, "tools", "blender", "lib.py")).read())
exec(open(os.path.join(REPO, "tools", "blender", "gamelib.py")).read())

try:
    WHAT
except NameError:
    WHAT = ["door", "quarters", "shed", "control", "yard", "truck"]
B = LAYOUT["buildings"]
rnd = random.Random(11)


def mug(g, x, y, z, mn="enamel_white"):
    g.gcyl(0.04, 0.036, 0.09, x, y + 0.045, z, mn, segs=10)
    g.gcyl(0.033, 0.033, 0.005, x, y + 0.088, z, "metal_black", segs=10)
    g.gbox(0.012, 0.05, 0.03, x + 0.048, y + 0.045, z, mn)


def stool(g, x, z, y=FY):
    g.gcyl(0.17, 0.17, 0.04, x, y + 0.46, z, "wood", segs=14)
    for a in range(4):
        an = a * math.pi / 2 + 0.6
        g.gtube((x + math.cos(an) * 0.12, y + 0.44, z + math.sin(an) * 0.12), (x + math.cos(an) * 0.17, y, z + math.sin(an) * 0.17), 0.013, "metal_grey", 6)
    g.gcyl(0.15, 0.15, 0.012, x, y + 0.2, z, "metal_grey", segs=12, caps=False)


def chair(g, x, z, ry, y=FY, cloth="cloth_grey"):
    """Swivel office chair."""
    c, s = math.cos(ry), math.sin(ry)
    g.gcyl(0.03, 0.03, 0.34, x, y + 0.25, z, "metal_grey", segs=8)
    for a in range(5):
        an = a * math.tau / 5 + ry
        g.gbeam((x, y + 0.08, z), (x + math.cos(an) * 0.3, y + 0.05, z + math.sin(an) * 0.3), 0.035, "metal_black")
        g.gcyl(0.03, 0.03, 0.04, x + math.cos(an) * 0.3, y + 0.03, z + math.sin(an) * 0.3, "rubber", segs=8, axis="x", ry=an)
    g.gbox(0.48, 0.08, 0.46, x, y + 0.46, z, cloth, ry=ry, bevel=0.025)
    bx, bz = x + s * 0.24, z + c * 0.24
    g.gbox(0.05, 0.3, 0.03, bx, y + 0.6, bz, "metal_black", ry=ry)
    g.gbox(0.44, 0.46, 0.07, bx + s * 0.02, y + 0.92, bz + c * 0.02, cloth, ry=ry, rx=-0.12, bevel=0.025)


def drum(g, x, z, y=0.0, mn="metal_red", lean=0.0):
    g.gcyl(0.29, 0.29, 0.88, x, y + 0.44, z, mn, segs=18)
    for yy in (0.02, 0.3, 0.58, 0.86):
        g.gcyl(0.3, 0.3, 0.03, x, y + yy, z, mn, segs=18, caps=False)
    g.gcyl(0.04, 0.04, 0.02, x + 0.18, y + 0.89, z, "metal_black", segs=8)


def crate(g, x, y, z, w, h, d, ry=0.0):
    g.gbox(w, h, d, x, y + h / 2, z, "wood", ry=ry)
    c, s = math.cos(ry), math.sin(ry)
    for sy in (0.06, h - 0.06):
        for sgn in (-1, 1):
            g.gbox(w + 0.03, 0.08, 0.025, x + sgn * s * d / 2, y + sy, z + sgn * c * d / 2, "wood_dark", ry=ry)
            g.gbox(0.025, 0.08, d + 0.03, x + sgn * c * w / 2, y + sy, z - sgn * s * w / 2, "wood_dark", ry=ry)


def jerry(g, x, y, z, ry=0.0, mn="metal_green"):
    g.gbox(0.34, 0.42, 0.16, x, y + 0.21, z, mn, ry=ry, bevel=0.03)
    g.gbox(0.2, 0.04, 0.04, x, y + 0.45, z, mn, ry=ry)
    g.gcyl(0.025, 0.025, 0.06, x + math.cos(ry) * 0.12, y + 0.44, z - math.sin(ry) * 0.12, "metal_black", segs=8)


def bunk(g, x, z, y=FY, blankets=("cloth_olive", "cloth_red")):
    """Double bunk, long axis along z, head toward -z. x is the centre."""
    w, L = 0.92, 2.0
    for sx in (-1, 1):
        for sz in (-1, 1):
            g.gtube((x + sx * w / 2, y, z + sz * L / 2), (x + sx * w / 2, y + 1.75, z + sz * L / 2), 0.022, "metal_grey", 8)
    for i, by in enumerate((0.36, 1.32)):
        for sx in (-1, 1):
            g.gbeam((x + sx * w / 2, y + by, z - L / 2), (x + sx * w / 2, y + by, z + L / 2), 0.035, "metal_grey", h=0.05)
        for sz in (-1, 1):
            g.gbeam((x - w / 2, y + by, z + sz * L / 2), (x + w / 2, y + by, z + sz * L / 2), 0.035, "metal_grey", h=0.05)
            g.gtube((x - w / 2, y + by + 0.3, z + sz * L / 2), (x + w / 2, y + by + 0.3, z + sz * L / 2), 0.015, "metal_grey", 6)
        g.gbox(w - 0.06, 0.13, L - 0.06, x, y + by + 0.09, z, "mattress", bevel=0.035)
        g.gbox(w - 0.02, 0.05, L * 0.62, x, y + by + 0.17, z + L * 0.17, blankets[i], bevel=0.02, ry=0.02 * (1 - 2 * i))
        g.gbox(w - 0.3, 0.06, 0.3, x + 0.05, y + by + 0.2, z + L * 0.02 - 0.2, blankets[i], ry=0.3, bevel=0.02)
        g.gbox(0.56, 0.1, 0.36, x, y + by + 0.2, z - L / 2 + 0.28, "enamel_white", ry=0.08 * (2 * i - 1), bevel=0.04)
    # ladder at the foot
    for sx in (-0.18, 0.18):
        g.gtube((x + w / 2 + 0.02, y + 0.05, z + L / 2 - 0.3 + sx), (x + w / 2 + 0.02, y + 1.6, z + L / 2 - 0.3 + sx), 0.014, "metal_grey", 6)
    for ry_ in (0.45, 0.8, 1.15):
        g.gtube((x + w / 2 + 0.02, y + ry_, z + L / 2 - 0.48), (x + w / 2 + 0.02, y + ry_, z + L / 2 - 0.12), 0.012, "metal_grey", 6)


def table(g, x, z, w, d, y=FY, h=0.76, top="wood"):
    g.gbox(w, 0.04, d, x, y + h - 0.02, z, top, bevel=0.008)
    for sx in (-1, 1):
        for sz in (-1, 1):
            g.gtube((x + sx * (w / 2 - 0.07), y, z + sz * (d / 2 - 0.07)), (x + sx * (w / 2 - 0.07), y + h - 0.04, z + sz * (d / 2 - 0.07)), 0.02, "metal_grey", 8)
    g.gbeam((x - w / 2 + 0.07, y + h - 0.08, z - d / 2 + 0.07), (x + w / 2 - 0.07, y + h - 0.08, z - d / 2 + 0.07), 0.03, "metal_grey")
    g.gbeam((x - w / 2 + 0.07, y + h - 0.08, z + d / 2 - 0.07), (x + w / 2 - 0.07, y + h - 0.08, z + d / 2 - 0.07), 0.03, "metal_grey")


def book(g, x, y, z, ry, w=0.3, d=0.42, mn="cloth_red", t=0.04):
    g.gbox(w, t, d, x, y + t / 2, z, mn, ry=ry, bevel=0.006)
    g.gbox(w - 0.02, t - 0.012, d - 0.015, x + 0.008 * math.cos(ry), y + t / 2, z, "paper", ry=ry)


# ------------------------------------------------------------------ door leaf
if "door" in WHAT:
    clear_scene()
    g = G("door")
    # hinge at the origin, leaf extends +x, 1.0 wide, 2.05 high; outside face is +z
    g.gbox(1.0, 2.03, 0.045, 0.5, 1.025, 0, "metal_grey")
    for (yy, hh) in ((0.55, 0.75), (1.45, 0.85)):
        g.gbox(0.74, hh, 0.012, 0.5, yy, 0.026, "metal_grey", bevel=0.01)
        g.gbox(0.74, hh, 0.012, 0.5, yy, -0.026, "metal_grey", bevel=0.01)
    g.gbox(0.96, 0.2, 0.01, 0.5, 0.12, 0.027, "steel_galv")
    for sgn in (-1, 1):
        g.gcyl(0.02, 0.02, 0.06, 0.9, 1.02, sgn * 0.05, "steel_galv", segs=8, axis="z")
        g.gbox(0.13, 0.025, 0.025, 0.85, 1.02, sgn * 0.08, "steel_galv")
    for yy in (0.25, 1.02, 1.8):
        g.gcyl(0.018, 0.018, 0.12, 0.0, yy, 0.03, "steel_dark", segs=8)
    o = g.finish()
    bake_and_export("door", [o], dist=1.0, rays=16)

# ------------------------------------------------------------------ crew quarters
if "quarters" in WHAT:
    clear_scene()
    sp = B["quarters"]
    g = G("quarters")
    x0, x1, z0, z1 = cabin(g, sp, ext="wall_ext_b", lights=((-14, 4.3, "z"), (-14, 9.6, "z")))
    steps(g, x1 + 0.5, 9.0, 1.4, 0.9, (1, 0))
    # bunks along the west wall
    bunk(g, x0 + 0.56, 11.4)
    bunk(g, x0 + 0.56, 5.3, blankets=("cloth_grey", "cloth_olive"))
    # table, stools
    table(g, -13.7, 3.3, 1.7, 0.85)
    stool(g, -13.3, 4.25)
    stool(g, -14.25, 4.2)
    book(g, -13.5, FY + 0.76, 3.25, 0.3)
    for i, (mx, mz) in enumerate(((-14.2, 3.05), (-14.05, 3.5), (-13.05, 3.1), (-13.9, 3.2))):
        mug(g, mx, FY + 0.76, mz, ("enamel_white", "metal_blue", "metal_green", "metal_red")[i])
    g.gbox(0.09, 0.012, 0.06, -13.2, FY + 0.766, 3.55, "paper", ry=0.5)   # playing cards
    g.gbox(0.09, 0.006, 0.06, -13.12, FY + 0.763, 3.5, "paper", ry=1.1)
    g.gcyl(0.05, 0.06, 0.16, -14.35, FY + 0.84, 3.42, "brass", segs=10)    # hurricane lamp
    g.gcyl(0.04, 0.045, 0.12, -14.35, FY + 0.98, 3.42, "glass", segs=10)
    g.gcyl(0.03, 0.05, 0.04, -14.35, FY + 1.06, 3.42, "brass", segs=10)
    # kitchenette on the west wall by the table
    kx = x0 + 0.33
    g.gbox(0.6, 0.86, 2.2, kx, FY + 0.43, 2.85, "plastic_cream")
    g.gbox(0.64, 0.04, 2.24, kx, FY + 0.88, 2.85, "metal_grey", bevel=0.008)
    for i in range(4):
        g.gbox(0.012, 0.6, 0.5, kx + 0.305, FY + 0.48, 2.02 + i * 0.55, "plastic_cream", bevel=0.004)
        g.gbox(0.02, 0.1, 0.015, kx + 0.32, FY + 0.7, 2.2 + i * 0.55, "metal_grey")
    g.gbox(0.4, 0.02, 0.5, kx, FY + 0.895, 2.3, "metal_black")              # sink
    g.gpoly([(kx - 0.2, FY + 0.9, 2.3), (kx - 0.2, FY + 1.12, 2.3), (kx - 0.05, FY + 1.12, 2.3), (kx - 0.05, FY + 1.06, 2.3)], 0.012, "steel_galv")
    g.gbox(0.34, 0.06, 0.5, kx, FY + 0.93, 3.2, "metal_black", bevel=0.01)  # gas ring
    g.gcyl(0.09, 0.11, 0.16, kx, FY + 1.04, 3.1, "steel_galv", segs=12)       # kettle
    g.gcyl(0.02, 0.05, 0.05, kx, FY + 1.14, 3.1, "metal_black", segs=8)
    g.gbox(0.03, 0.03, 0.14, kx + 0.1, FY + 1.1, 3.1, "steel_galv", ry=0.2)
    for i in range(3):
        g.gcyl(0.045, 0.045, 0.11, kx - 0.1, FY + 0.955, 3.6 + i * 0.11, ("metal_red", "metal_blue", "brass")[i], segs=10)
    g.gbox(0.22, 0.03, 2.0, x0 + 0.19, FY + 1.5, 2.85, "wood")              # shelf
    for i in range(7):
        g.gcyl(0.04, 0.04, 0.12, x0 + 0.2, FY + 1.575, 2.0 + i * 0.26, ("metal_red", "enamel_white", "metal_green", "brass")[i % 4], segs=10)
    # lockers on the east wall, north end
    for i in range(3):
        lz = 1.95 + i * 0.52
        g.gbox(0.5, 1.85, 0.5, x1 - 0.33, FY + 0.925, lz, "metal_blue")
        g.gbox(0.012, 1.75, 0.44, x1 - 0.585, FY + 0.93, lz, "metal_blue", bevel=0.004)
        g.gbox(0.02, 0.08, 0.02, x1 - 0.6, FY + 1.0, lz + 0.16, "steel_galv")
        for k in range(3):
            g.gbox(0.014, 0.012, 0.3, x1 - 0.592, FY + 1.6 + k * 0.04, lz, "metal_black")
    # whiteboard frame on the north wall
    g.gbox(2.1, 1.25, 0.03, -14.3, FY + 1.55, z0 + 0.085, "steel_galv")
    g.gbox(2.0, 0.03, 0.07, -14.3, FY + 0.95, z0 + 0.12, "steel_galv")
    # coats and boots by the door
    g.gbox(0.03, 0.08, 0.9, x1 - 0.09, FY + 1.7, 10.6, "wood_dark")
    for i, cn in enumerate(("cloth_olive", "cloth_red", "cloth_grey")):
        cz = 10.3 + i * 0.3
        g.gcyl(0.012, 0.012, 0.07, x1 - 0.12, FY + 1.7, cz, "steel_galv", segs=6, axis="x")
        if i != 1:
            g.gbox(0.12, 0.75, 0.26, x1 - 0.17, FY + 1.3, cz, cn, bevel=0.04)
            g.gbox(0.1, 0.5, 0.08, x1 - 0.17, FY + 1.2, cz - 0.16, cn, bevel=0.03, rx=0.08)
    for i in range(2):
        g.gbox(0.11, 0.26, 0.26, x1 - 0.3, FY + 0.13, 10.2 + i * 0.16, "rubber", bevel=0.03, ry=0.1 * i)
        g.gbox(0.11, 0.09, 0.14, x1 - 0.3, FY + 0.045, 10.02 + i * 0.16, "rubber", bevel=0.03)
    # desk under the south window with a radio, and a rug
    table(g, -14.0, z1 - 0.5, 1.5, 0.6, h=0.74, top="wood_dark")
    g.gbox(0.36, 0.22, 0.16, -14.3, FY + 0.85, z1 - 0.42, "plastic_cream", bevel=0.02, ry=0.15)
    g.gbox(0.2, 0.12, 0.012, -14.31, FY + 0.86, z1 - 0.5, "metal_black", ry=0.15)
    g.gtube((-14.16, FY + 0.96, z1 - 0.42), (-14.05, FY + 1.5, z1 - 0.4), 0.004, "steel_galv", 4)
    book(g, -13.6, FY + 0.74, z1 - 0.5, -0.4, mn="metal_blue")
    book(g, -13.58, FY + 0.78, z1 - 0.5, -0.1, mn="cloth_olive", w=0.26, d=0.36)
    stool(g, -13.9, z1 - 1.25)
    g.gbox(1.6, 0.012, 2.6, -13.6, FY + 0.006, 7.6, "cloth_red", ry=0.04)
    g.gbox(1.4, 0.014, 2.4, -13.6, FY + 0.007, 7.6, "cloth_olive", ry=0.04)
    # curtains
    for (wx, wz, ax, half) in ((x1 - 0.09, 4.5, "z", 0.9), (x0 + 0.09, 7.5, "z", 1.1)):
        for sgn in (-1, 1):
            g.gbox(0.03, 1.1, 0.3, wx, FY + 1.5, wz + sgn * (half - 0.05), "cloth_grey", bevel=0.01)
        g.gtube((wx, FY + 2.07, wz - half - 0.1), (wx, FY + 2.07, wz + half + 0.1), 0.01, "steel_galv", 5)
    # a duffel half packed on the lower bunk, a crate of tins by the door
    g.gcyl(0.16, 0.16, 0.6, x0 + 0.6, FY + 0.7, 11.9, "cloth_olive", segs=12, axis="z")
    crate(g, x1 - 0.5, FY, 7.5, 0.6, 0.4, 0.45, ry=0.1)
    o = g.finish()
    bake_and_export("quarters", [o])

# ------------------------------------------------------------------ generator shed
if "shed" in WHAT:
    clear_scene()
    sp = B["shed"]
    g = G("shed")
    x0, x1, z0, z1 = cabin(g, sp, ext="wall_ext_c", lights=((13.0, 9.0, "z"),))
    steps(g, x0 - 0.5, 9.0, 1.9, 0.9, (-1, 0))
    # sliding door, left open
    g.gbox(0.05, 2.3, 1.62, x0 - 0.13, FY + 1.15, 10.62, "wall_ext_c")
    for i in range(5):
        g.gbox(0.03, 2.2, 0.08, x0 - 0.165, FY + 1.15, 9.95 + i * 0.33, "wall_ext_c")
    g.gbox(0.06, 0.08, 3.5, x0 - 0.13, FY + 2.36, 9.75, "trim")
    for zz in (10.1, 11.1):
        g.gcyl(0.05, 0.05, 0.03, x0 - 0.13, FY + 2.31, zz, "steel_dark", segs=8, axis="x")
    g.gbox(0.04, 0.3, 0.04, x0 - 0.17, FY + 1.1, 9.95, "steel_galv")
    # the genset
    gx = 14.0
    g.gbox(1.42, 0.14, 3.3, gx + 0.7, FY + 0.07, 9.0, "trim")
    for zz in (7.6, 9.0, 10.4):
        g.gbox(1.5, 0.06, 0.12, gx + 0.7, FY + 0.03, zz, "metal_black")
    # engine block
    g.gbox(0.72, 0.62, 1.25, gx + 0.74, FY + 0.5, 9.05, "metal_green", bevel=0.03)
    g.gbox(0.5, 0.26, 1.15, gx + 0.74, FY + 0.94, 9.05, "metal_green", bevel=0.03)
    g.gbox(0.4, 0.1, 1.1, gx + 0.74, FY + 1.11, 9.05, "metal_grey", bevel=0.03)
    for i in range(4):
        g.gcyl(0.035, 0.035, 0.1, gx + 0.74, FY + 1.2, 8.63 + i * 0.28, "steel_galv", segs=8)
        g.gtube((gx + 0.74, FY + 1.24, 8.63 + i * 0.28), (gx + 0.48, FY + 1.02, 8.63 + i * 0.28), 0.01, "brass", 5)
    g.gcyl(0.07, 0.07, 1.2, gx + 1.14, FY + 0.92, 9.05, "metal_black", segs=10, axis="z")   # exhaust manifold
    g.gpoly([(gx + 1.14, FY + 0.92, 9.6), (gx + 1.18, FY + 1.5, 9.75), (gx + 1.18, FY + 1.95, 9.75)], 0.06, "metal_black", 8)
    g.gcyl(0.13, 0.13, 0.7, gx + 1.18, FY + 2.2, 9.75, "metal_black", segs=12)
    g.gcyl(0.055, 0.055, 0.9, gx + 1.18, FY + 2.95, 9.75, "metal_black", segs=8)
    g.gcyl(0.14, 0.14, 0.4, gx + 0.3, FY + 0.95, 8.75, "metal_black", segs=12, axis="z")   # air filter
    g.gtube((gx + 0.3, FY + 0.95, 8.95), (gx + 0.5, FY + 0.95, 9.1), 0.04, "rubber", 6)
    g.gbox(0.3, 0.2, 0.3, gx + 0.3, FY + 0.5, 9.35, "metal_black", bevel=0.02)           # starter
    g.gcyl(0.09, 0.09, 0.34, gx + 0.3, FY + 0.38, 8.8, "steel_galv", segs=10, axis="z")   # oil filter
    # flywheel housing and alternator
    g.gcyl(0.4, 0.4, 0.22, gx + 0.74, FY + 0.56, 9.78, "metal_green", segs=20, axis="z")
    g.gcyl(0.36, 0.36, 0.78, gx + 0.74, FY + 0.56, 10.27, "metal_grey", segs=20, axis="z")
    g.gcyl(0.3, 0.3, 0.06, gx + 0.74, FY + 0.56, 10.68, "metal_black", segs=20, axis="z")
    for i in range(8):
        an = i * math.tau / 8
        g.gbox(0.03, 0.03, 0.74, gx + 0.74 + math.cos(an) * 0.365, FY + 0.56 + math.sin(an) * 0.365, 10.27, "metal_grey")
    g.gbox(0.36, 0.26, 0.4, gx + 0.74, FY + 1.02, 10.25, "metal_grey", bevel=0.02)
    for sx in (-1, 1):
        g.gbox(0.1, 0.14, 0.5, gx + 0.74 + sx * 0.38, FY + 0.2, 10.27, "metal_black")
        g.gbox(0.1, 0.14, 0.9, gx + 0.74 + sx * 0.36, FY + 0.2, 9.05, "metal_black")
    # radiator and fan
    g.gbox(1.0, 1.05, 0.2, gx + 0.74, FY + 0.72, 7.62, "metal_green", bevel=0.02)
    g.gbox(0.86, 0.9, 0.03, gx + 0.74, FY + 0.72, 7.5, "metal_black")
    for i in range(12):
        g.gbox(0.86, 0.014, 0.02, gx + 0.74, FY + 0.32 + i * 0.073, 7.475, "steel_galv")
    g.gcyl(0.42, 0.42, 0.2, gx + 0.74, FY + 0.72, 7.85, "metal_black", segs=18, axis="z", caps=False)
    for i in range(6):
        an = i * math.tau / 6
        g.gbox(0.36, 0.1, 0.015, gx + 0.74 + math.cos(an) * 0.2, FY + 0.72 + math.sin(an) * 0.2, 7.9, "steel_galv", rz=an, rx=0.35)
    g.gcyl(0.08, 0.08, 0.5, gx + 0.74, FY + 0.72, 8.1, "steel_galv", segs=8, axis="z")
    g.gcyl(0.05, 0.05, 0.05, gx + 0.74, FY + 1.27, 7.62, "brass", segs=8)
    g.gpoly([(gx + 0.5, FY + 1.1, 7.75), (gx + 0.5, FY + 1.18, 8.2), (gx + 0.6, FY + 1.0, 8.45)], 0.035, "rubber", 6)
    # control panel on its stand, west side
    g.gbox(0.1, 0.78, 2.32, gx - 0.0, FY + 1.3, 8.75, "metal_grey", bevel=0.015)
    g.gbox(0.02, 0.7, 2.24, gx - 0.052, FY + 1.3, 8.75, "plastic_cream")
    for zz in (7.75, 9.75):
        g.gbox(0.06, 0.92, 0.06, gx, FY + 0.46, zz, "metal_grey")
    g.gbox(0.03, 0.26, 0.26, gx - 0.065, FY + 1.36, 8.0, "steel_galv", bevel=0.01)      # relay socket surround
    g.gbox(0.02, 0.16, 0.16, gx - 0.07, FY + 1.36, 8.0, "metal_black")
    for (zz, r) in ((8.5, 0.11), (9.0, 0.07), (9.5, 0.075)):
        g.gcyl(r, r, 0.02, gx - 0.06, FY + (1.36 if zz != 9.0 else 1.3), zz, "steel_galv", segs=14, axis="x")
    g.gcyl(0.05, 0.05, 0.02, gx - 0.06, FY + 1.48, 9.0, "steel_galv", segs=12, axis="x")
    for i in range(3):                                                                    # gauges
        g.gcyl(0.075, 0.075, 0.03, gx - 0.065, FY + 1.05, 8.2 + i * 0.3, "metal_black", segs=14, axis="x")
        g.gcyl(0.062, 0.062, 0.032, gx - 0.068, FY + 1.05, 8.2 + i * 0.3, "enamel_white", segs=14, axis="x")
        g.gbox(0.01, 0.05, 0.006, gx - 0.086, FY + 1.065, 8.2 + i * 0.3, "paint_red", rx=0.5 * (i - 1))
    g.gpoly([(gx, FY + 0.95, 8.0), (gx + 0.2, FY + 0.6, 8.0), (gx + 0.3, FY + 0.5, 9.2)], 0.025, "rubber", 6)
    # fuel line with the valve position, running to the east wall and out
    g.gpoly([(gx + 0.3, FY + 0.55, 9.2), (gx - 0.06, FY + 0.95, 9.4), (gx - 0.06, FY + 0.95, 11.9), (x1 + 0.3, FY + 0.95, 11.9), (x1 + 0.3, FY + 0.95, 10.2)], 0.022, "brass", 6)
    g.gbox(0.07, 0.09, 0.12, gx - 0.06, FY + 0.95, 10.3, "brass", bevel=0.01)
    for zz in (9.7, 11.0):
        g.gbox(0.05, 0.95, 0.04, gx - 0.03, FY + 0.47, zz, "metal_grey")
    # battery box
    g.gbox(0.34, 0.26, 0.5, gx - 0.3, FY + 0.13, 7.75, "plastic_dark", bevel=0.02)
    for zz in (7.62, 7.88):
        g.gcyl(0.02, 0.02, 0.04, gx - 0.3, FY + 0.28, zz, "brass", segs=6)
    g.gpoly([(gx - 0.3, FY + 0.3, 7.62), (gx - 0.15, FY + 0.45, 7.7), (gx + 0.2, FY + 0.4, 8.6)], 0.012, "paint_red", 5)
    # workbench on the north wall
    g.gbox(2.4, 0.05, 0.62, 12.85, FY + 0.88, z0 + 0.4, "wood", bevel=0.008)
    for xx in (11.75, 13.95):
        for zz in (z0 + 0.15, z0 + 0.65):
            g.gbox(0.06, 0.86, 0.06, xx, FY + 0.43, zz, "metal_grey")
    g.gbox(2.3, 0.03, 0.55, 12.85, FY + 0.25, z0 + 0.4, "wood_dark")
    g.gbox(0.2, 0.14, 0.14, 12.2, FY + 0.98, z0 + 0.55, "metal_blue", bevel=0.02)          # vise
    g.gbox(0.1, 0.18, 0.1, 12.2, FY + 1.0, z0 + 0.42, "metal_blue")
    g.gtube((12.0, FY + 0.98, z0 + 0.7), (12.4, FY + 0.98, z0 + 0.7), 0.012, "steel_galv", 5)
    g.gbox(0.5, 0.22, 0.24, 13.3, FY + 1.02, z0 + 0.35, "metal_red", bevel=0.02)           # toolbox
    g.gbox(0.2, 0.03, 0.03, 13.3, FY + 1.16, z0 + 0.35, "steel_galv")
    g.gbox(2.2, 1.0, 0.02, 12.85, FY + 1.7, z0 + 0.085, "wood_dark")                       # pegboard
    for i, (px, ln) in enumerate(((12.0, 0.4), (12.25, 0.3), (12.5, 0.5), (12.8, 0.34), (13.1, 0.42), (13.45, 0.25), (13.7, 0.36))):
        g.gbox(0.045, ln, 0.02, px, FY + 1.95 - ln / 2, z0 + 0.105, "steel_galv" if i % 2 else "metal_black", rz=0.06 * (i % 3 - 1))
        g.gbox(0.09, 0.07, 0.03, px, FY + 1.95, z0 + 0.105, "metal_red" if i % 3 == 0 else "steel_galv")
    g.gcyl(0.14, 0.14, 0.2, 13.8, FY + 0.35, z0 + 0.4, "metal_black", segs=12)              # paint tins under
    g.gcyl(0.1, 0.1, 0.16, 12.3, FY + 0.34, z0 + 0.35, "steel_galv", segs=10)
    # shelving in the south-east corner
    for yy in (0.1, 0.65, 1.2, 1.75):
        g.gbox(0.5, 0.03, 1.2, x1 - 0.36, FY + yy, 11.55, "metal_grey")
    for sx in (x1 - 0.59, x1 - 0.13):
        for zz in (10.97, 12.13):
            g.gbox(0.035, 1.9, 0.035, sx, FY + 0.95, zz, "metal_grey")
    for i in range(4):
        g.gcyl(0.09, 0.09, 0.22, x1 - 0.36, FY + 0.78, 11.15 + i * 0.26, ("metal_blue", "metal_red", "steel_galv", "metal_green")[i], segs=10)
    g.gbox(0.34, 0.24, 0.5, x1 - 0.36, FY + 1.33, 11.3, "wood", bevel=0.01)
    g.gbox(0.3, 0.2, 0.3, x1 - 0.36, FY + 1.31, 11.85, "plastic_dark", bevel=0.02)
    g.gcyl(0.12, 0.12, 0.3, x1 - 0.36, FY + 0.27, 11.2, "metal_black", segs=10)
    g.gbox(0.4, 0.3, 0.5, x1 - 0.36, FY + 0.27, 11.75, "wood")
    # drum, jerry cans, extinguisher, breaker box, funnel
    drum(g, 12.15, 11.6, y=FY, mn="metal_blue")
    jerry(g, 12.0, FY, 10.55, ry=1.57)
    jerry(g, 12.25, FY, 10.6, ry=1.4, mn="metal_red")
    g.gcyl(0.075, 0.075, 0.45, x0 + 0.17, FY + 1.1, 7.95, "paint_red", segs=10)
    g.gcyl(0.03, 0.05, 0.08, x0 + 0.17, FY + 1.36, 7.95, "metal_black", segs=8)
    g.gbox(0.14, 0.5, 0.38, x0 + 0.14, FY + 1.5, 10.3, "metal_grey", bevel=0.01)
    g.gtube((x0 + 0.1, FY + 1.75, 10.3), (x0 + 0.1, FY + sp["h"], 10.3), 0.02, "steel_galv", 6)
    g.gbox(0.9, 0.004, 0.7, 13.3, FY + 0.003, 9.2, "metal_black", ry=0.3)                  # oil stain mat
    o = g.finish()
    bake_and_export("shed", [o])

# ------------------------------------------------------------------ control room
if "control" in WHAT:
    clear_scene()
    sp = B["control"]
    g = G("control")
    x0, x1, z0, z1 = cabin(g, sp, ext="wall_ext", lights=((-2.6, -13.6, "x"), (2.0, -13.6, "x")))
    steps(g, 3.0, z1 + 0.5, 1.5, 0.9, (0, 1))
    dz = z0 + 0.07
    # desk
    g.gbox(7.0, 0.05, 0.86, -1, FY + 0.72, dz + 0.43, "plastic_cream", bevel=0.01)
    g.gbox(6.9, 0.66, 0.04, -1, FY + 0.36, dz + 0.8, "metal_grey")
    for xx in (-4.46, -2.2, 0.2, 2.46):
        g.gbox(0.05, 0.7, 0.8, xx, FY + 0.35, dz + 0.42, "metal_grey")
    for xx in (-3.9, 1.9):
        for i in range(3):
            g.gbox(0.5, 0.19, 0.012, xx, FY + 0.16 + i * 0.21, dz + 0.825, "plastic_cream", bevel=0.004)
            g.gbox(0.12, 0.02, 0.02, xx, FY + 0.2 + i * 0.21, dz + 0.84, "steel_galv")
    # console: back panel with hood, cheeks and bezels
    g.gbox(6.6, 0.58, 0.1, -1, FY + 1.02, dz + 0.1, "metal_black")
    pz = dz + 0.16
    g.gbox(6.72, 0.04, 0.3, -1, FY + 1.33, dz + 0.15, "metal_grey", bevel=0.008)
    for xx in (-4.33, 2.33):
        g.gbox(0.06, 0.62, 0.3, xx, FY + 1.02, dz + 0.15, "metal_grey", bevel=0.008)
    for xx in (-3.05, -0.9, 1.55):
        g.gbox(0.03, 0.56, 0.02, xx, FY + 1.02, pz, "metal_grey")
    def bezel(cx_, w_, h_, cy_=1.13):
        for sx in (-1, 1):
            g.gbox(0.03, h_ + 0.06, 0.03, cx_ + sx * (w_ / 2 + 0.015), FY + cy_, pz + 0.005, "plastic_cream", bevel=0.006)
        for sy in (-1, 1):
            g.gbox(w_ + 0.06, 0.03, 0.03, cx_, FY + cy_ + sy * (h_ / 2 + 0.015), pz + 0.005, "plastic_cream", bevel=0.006)
    bezel(-2.0, 1.5, 0.3)
    bezel(0.3, 1.0, 0.3)
    # left bay: speaker grille and jack field
    g.gbox(0.6, 0.36, 0.01, -3.85, FY + 1.08, pz, "plastic_dark")
    for i in range(9):
        g.gbox(0.56, 0.012, 0.012, -3.85, FY + 0.93 + i * 0.0375, pz + 0.006, "metal_grey")
    for i in range(6):
        g.gcyl(0.012, 0.012, 0.015, -4.1 + i * 0.1, FY + 0.82, pz + 0.006, "brass", segs=6, axis="z")
    for i in range(4):
        g.gcyl(0.03, 0.03, 0.03, -3.42, FY + 0.92 + i * 0.1, pz + 0.012, "plastic_dark", segs=10, axis="z")
    # middle bay: toggle switches and indicator lamps
    for i in range(7):
        for j in range(2):
            xx, yy = -0.82 + i * 0.09, FY + 1.2 - j * 0.14
            g.gcyl(0.012, 0.012, 0.012, xx, yy, pz + 0.006, "steel_galv", segs=6, axis="z")
            g.gbox(0.012, 0.035, 0.03, xx, yy + (0.012 if (i + j) % 3 else -0.012), pz + 0.02, "steel_galv", rx=0.5 if (i + j) % 3 else -0.5)
            g.gcyl(0.009, 0.009, 0.012, xx, yy + 0.055, pz + 0.006, "emit_led" if (i * 3 + j) % 4 else "emit_red", segs=6, axis="z")
    # right bay: two meters and a clock
    for i, xx in enumerate((1.72, 2.05)):
        g.gbox(0.24, 0.2, 0.03, xx, FY + 1.16, pz + 0.01, "plastic_dark", bevel=0.008)
        g.gbox(0.2, 0.13, 0.032, xx, FY + 1.18, pz + 0.011, "enamel_white")
        g.gbox(0.006, 0.1, 0.004, xx + 0.02 * (1 - 2 * i), FY + 1.17, pz + 0.03, "paint_red", rz=0.5 * (1 - 2 * i))
    g.gcyl(0.02, 0.02, 0.02, 1.72, FY + 0.9, pz + 0.01, "plastic_dark", segs=8, axis="z")
    g.gcyl(0.02, 0.02, 0.02, 2.05, FY + 0.9, pz + 0.01, "plastic_dark", segs=8, axis="z")
    # bases for the wheels and buttons the game adds
    for xx in (-2.55, -2.05, 0.0, 0.5):
        g.gcyl(0.05, 0.05, 0.02, xx, FY + 0.87, pz + 0.008, "steel_galv", segs=12, axis="z")
    for xx in (-1.5, 1.2):
        g.gcyl(0.075, 0.075, 0.016, xx, FY + 0.87, pz + 0.006, "steel_galv", segs=14, axis="z")
    g.gcyl(0.045, 0.045, 0.012, 1.2, FY + 1.05, pz + 0.004, "steel_galv", segs=12, axis="z")
    # things on the desk
    g.gbox(0.075, 0.2, 0.045, -4.15, FY + 0.845, dz + 0.4, "plastic_dark", bevel=0.01, ry=0.2)  # handheld radio
    g.gcyl(0.006, 0.008, 0.16, -4.17, FY + 1.02, dz + 0.4, "rubber", segs=5)
    g.gbox(0.05, 0.05, 0.01, -4.15, FY + 0.9, dz + 0.425, "steel_galv", ry=0.2)
    mug(g, -2.95, FY + 0.745, dz + 0.55, "metal_blue")
    mug(g, 1.0, FY + 0.745, dz + 0.6)
    # headphones on a long lead
    for sx in (-1, 1):
        g.gcyl(0.045, 0.045, 0.035, -0.55 + sx * 0.085, FY + 0.79, dz + 0.5, "plastic_dark", segs=10, axis="x")
    g.gpoly([(-0.64, FY + 0.8, dz + 0.5), (-0.62, FY + 0.89, dz + 0.5), (-0.55, FY + 0.92, dz + 0.5), (-0.48, FY + 0.89, dz + 0.5), (-0.46, FY + 0.8, dz + 0.5)], 0.008, "metal_black", 5)
    g.gpoly([(-0.64, FY + 0.76, dz + 0.5), (-0.8, FY + 0.75, dz + 0.7), (-1.1, FY + 0.75, dz + 0.62), (-1.3, FY + 0.75, dz + 0.3)], 0.005, "metal_black", 4)
    # desk lamp, clipboard, pencils, ashtray
    g.gcyl(0.08, 0.09, 0.02, 1.9, FY + 0.755, dz + 0.3, "metal_black", segs=12)
    g.gpoly([(1.9, FY + 0.76, dz + 0.3), (1.95, FY + 1.05, dz + 0.32), (1.75, FY + 1.22, dz + 0.42)], 0.01, "steel_galv", 5)
    g.gcyl(0.03, 0.09, 0.12, 1.7, FY + 1.19, dz + 0.45, "metal_green", segs=12, axis="z")
    g.gbox(0.24, 0.012, 0.33, -1.9, FY + 0.752, dz + 0.55, "wood_dark", ry=-0.2)
    g.gbox(0.21, 0.004, 0.29, -1.9, FY + 0.76, dz + 0.55, "paper", ry=-0.2)
    g.gbox(0.24, 0.006, 0.32, -3.6, FY + 0.75, dz + 0.45, "paper", ry=-0.25)             # Ilse's note
    g.gbox(0.22, 0.004, 0.3, -3.3, FY + 0.748, dz + 0.5, "paper", ry=0.15)
    g.gtube((-3.35, FY + 0.756, dz + 0.62), (-3.2, FY + 0.756, dz + 0.58), 0.004, "paint_yellow", 4)
    g.gcyl(0.06, 0.05, 0.025, 0.95, FY + 0.76, dz + 0.3, "glass", segs=10)
    # equipment racks along the south wall, west end
    for i in range(3):
        rx_ = -4.3 + i * 0.68
        rz_ = z1 - 0.45
        g.gbox(0.62, 2.0, 0.72, rx_, FY + 1.0, rz_, "metal_grey")
        g.gbox(0.56, 1.9, 0.02, rx_, FY + 1.02, rz_ - 0.365, "metal_black")
        yy = 0.12
        k = 0
        while yy < 1.85:
            uh = (0.13, 0.22, 0.09, 0.18, 0.31)[(k + i * 2) % 5]
            if yy + uh > 1.93:
                break
            g.gbox(0.54, uh - 0.012, 0.012, rx_, FY + yy + uh / 2, rz_ - 0.378, ("plastic_cream", "metal_grey", "plastic_dark")[(k + i) % 3], bevel=0.004)
            for sx in (-1, 1):
                g.gbox(0.012, uh * 0.6, 0.03, rx_ + sx * 0.245, FY + yy + uh / 2, rz_ - 0.395, "steel_galv")
            if uh > 0.15:
                for q in range(5):
                    g.gcyl(0.008, 0.008, 0.01, rx_ - 0.16 + q * 0.045, FY + yy + uh - 0.04, rz_ - 0.386, "emit_led" if (q + k) % 3 else "emit_red", segs=6, axis="z")
                g.gcyl(0.022, 0.022, 0.02, rx_ + 0.12, FY + yy + uh / 2, rz_ - 0.39, "plastic_dark", segs=8, axis="z")
            if uh > 0.3:
                for sx in (-1, 1):
                    g.gcyl(0.1, 0.1, 0.012, rx_ + sx * 0.13, FY + yy + uh / 2 + 0.02, rz_ - 0.392, "steel_galv", segs=14, axis="z")
                    g.gcyl(0.03, 0.03, 0.02, rx_ + sx * 0.13, FY + yy + uh / 2 + 0.02, rz_ - 0.396, "plastic_dark", segs=8, axis="z")
            yy += uh
            k += 1
    g.gpoly([(-4.3, FY + 2.0, z1 - 0.2), (-4.3, FY + 2.45, z1 - 0.2), (-4.3, FY + 2.45, dz + 0.1), (-4.3, FY + 1.3, dz + 0.1)], 0.03, "rubber", 6)
    g.gbox(0.2, 0.04, 6.2, -4.3, FY + 2.48, -14.0, "steel_galv")                           # cable tray
    # chart recorder on a small table by the east wall
    table(g, x1 - 0.42, -13.2, 0.7, 1.0, h=0.7, top="metal_grey")
    g.gbox(0.5, 0.26, 0.6, x1 - 0.42, FY + 0.83, -13.2, "plastic_cream", bevel=0.02)
    g.gbox(0.4, 0.02, 0.4, x1 - 0.44, FY + 0.965, -13.2, "paper")
    g.gcyl(0.04, 0.04, 0.42, x1 - 0.24, FY + 0.95, -13.2, "steel_galv", segs=10, axis="z")
    g.gbox(0.03, 0.02, 0.44, x1 - 0.5, FY + 0.985, -13.2, "metal_black")
    g.gbox(0.4, 0.006, 0.34, x1 - 0.82, FY + 0.8, -13.2, "paper", rz=-0.9)                 # paper spilling over the edge
    g.gbox(0.4, 0.006, 0.5, x1 - 0.95, FY + 0.42, -13.2, "paper", rz=-1.45)
    g.gbox(0.7, 0.006, 0.4, x1 - 1.3, FY + 0.01, -13.15, "paper", ry=0.2)
    g.gbox(0.56, 1.56, 0.012, x1 - 0.078, FY + 1.42, -13.2, "wood_dark", ry=math.pi / 2)   # board the chart is pinned to
    # filing cabinet, shelf with binders, clock, coat
    g.gbox(0.5, 1.32, 0.62, x1 - 0.34, FY + 0.66, -11.5, "metal_green", bevel=0.01)
    for i in range(4):
        g.gbox(0.012, 0.28, 0.54, x1 - 0.595, FY + 0.2 + i * 0.32, -11.5, "metal_green", bevel=0.004)
        g.gbox(0.02, 0.025, 0.14, x1 - 0.605, FY + 0.27 + i * 0.32, -11.5, "steel_galv")
    g.gbox(0.24, 0.03, 1.5, x1 - 0.2, FY + 1.75, -15.4, "wood")
    for i in range(9):
        g.gbox(0.2, 0.3, 0.06, x1 - 0.2, FY + 1.92, -16.0 + i * 0.09, ("metal_blue", "cloth_red", "cloth_olive", "plastic_dark", "paper")[i % 5], rx=0.0 if i != 6 else 0.25)
    g.gcyl(0.16, 0.16, 0.03, -0.5, FY + 2.15, z1 - 0.09, "plastic_cream", segs=20, axis="z")
    g.gcyl(0.14, 0.14, 0.032, -0.5, FY + 2.15, z1 - 0.092, "enamel_white", segs=20, axis="z")
    g.gbox(0.008, 0.1, 0.006, -0.5, FY + 2.19, z1 - 0.112, "metal_black", rz=0.9)
    g.gbox(0.008, 0.07, 0.006, -0.47, FY + 2.17, z1 - 0.112, "metal_black", rz=-0.7)
    g.gbox(1.5, 1.0, 0.012, 0.9, FY + 1.6, z1 - 0.082, "paper")                            # sky chart
    g.gbox(1.56, 1.06, 0.01, 0.9, FY + 1.6, z1 - 0.076, "wood_dark")
    chair(g, -4.0, -15.6, 2.3)
    chair(g, 1.9, -15.3, -0.7, cloth="cloth_olive")
    # roof gear: small antenna mast, vents
    g.gcyl(0.03, 0.03, 2.4, -4.2, FY + sp["h"] + 1.3, -16.5, "steel_galv", segs=8)
    for i in range(5):
        g.gtube((-4.2 - 0.3 + i * 0.03, FY + sp["h"] + 1.6 + i * 0.18, -16.5), (-4.2 + 0.3 - i * 0.03, FY + sp["h"] + 1.6 + i * 0.18, -16.5), 0.008, "steel_galv", 4)
    g.gbox(0.7, 0.4, 0.6, 3.2, FY + sp["h"] + 0.33, -15.5, "metal_grey", bevel=0.02)
    g.gcyl(0.22, 0.22, 0.03, 3.2, FY + sp["h"] + 0.54, -15.5, "metal_black", segs=14)
    g.gcyl(0.1, 0.1, 0.3, -1.0, FY + sp["h"] + 0.25, -12.5, "steel_galv", segs=10)
    g.gcyl(0.16, 0.1, 0.08, -1.0, FY + sp["h"] + 0.43, -12.5, "steel_galv", segs=10)
    # keypad box by the door, outside
    g.gbox(0.17, 0.26, 0.05, 3.85, FY + 1.3, z1 + 0.09, "plastic_dark", bevel=0.01)
    g.gbox(0.2, 0.3, 0.02, 3.85, FY + 1.3, z1 + 0.075, "steel_galv")
    for i in range(12):
        g.gbox(0.028, 0.028, 0.012, 3.81 + (i % 3) * 0.04, FY + 1.33 - (i // 3) * 0.04, z1 + 0.118, "plastic_cream")
    g.gtube((3.85, FY + 1.43, z1 + 0.08), (3.85, FY + 2.5, z1 + 0.08), 0.012, "steel_galv", 5)
    o = g.finish()
    bake_and_export("control", [o])

# ------------------------------------------------------------------ yard, boardwalk, sign
if "yard" in WHAT:
    clear_scene()
    g = G("yard")
    # mast with lamp, anemometer, guys and the plaque
    mx, mz = 5.0, 3.0
    g.gbox(0.5, 0.12, 0.5, mx, 0.12, mz, "concrete")
    g.gcyl(0.06, 0.085, 9.0, mx, 4.6, mz, "steel_galv", segs=10)
    for yy in (3.1, 6.1):
        g.gcyl(0.095, 0.095, 0.08, mx, yy, mz, "steel_galv", segs=10)
    for i in range(3):
        an = i * math.tau / 3 + 0.4
        ex, ez = mx + math.cos(an) * 4.2, mz + math.sin(an) * 4.2
        g.gtube((mx, 7.6, mz), (ex, 0.1, ez), 0.008, "steel_dark", 4)
        g.gbox(0.22, 0.14, 0.22, ex, 0.1, ez, "concrete")
    g.gpoly([(mx, 8.75, mz), (mx + 0.35, 8.9, mz), (mx + 0.55, 8.8, mz)], 0.025, "steel_galv", 6)
    g.gcyl(0.06, 0.2, 0.16, mx + 0.55, 8.72, mz, "metal_grey", segs=12)
    g.gcyl(0.1, 0.1, 0.05, mx + 0.55, 8.62, mz, "emit_lamp", segs=10)
    g.gcyl(0.015, 0.015, 0.5, mx, 9.3, mz, "steel_galv", segs=6)
    for i in range(3):
        an = i * math.tau / 3
        g.gtube((mx, 9.5, mz), (mx + math.cos(an) * 0.22, 9.5, mz + math.sin(an) * 0.22), 0.006, "steel_galv", 4)
        g.gcyl(0.045, 0.045, 0.07, mx + math.cos(an) * 0.22, 9.5, mz + math.sin(an) * 0.22, "metal_black", segs=8, axis="x", ry=an + 1.57)
    g.gbox(0.6, 0.46, 0.03, mx, 1.4, mz + 0.1, "wood_dark")
    g.gbox(0.52, 0.38, 0.012, mx, 1.4, mz + 0.118, "brass", bevel=0.004)
    for sx in (-1, 1):
        g.gbox(0.04, 0.05, 0.12, mx + sx * 0.2, 1.4, mz + 0.05, "steel_galv")
    # water tower
    tx, tz = -7.0, -7.0
    for sx in (-1, 1):
        for sz in (-1, 1):
            g.gbeam((tx + sx * 1.05, 0.05, tz + sz * 1.05), (tx + sx * 0.85, 3.5, tz + sz * 0.85), 0.09, "steel_galv")
            g.gbox(0.4, 0.1, 0.4, tx + sx * 1.05, 0.1, tz + sz * 1.05, "concrete")
    for yy in (1.2, 2.4, 3.45):
        r = 1.05 - yy * 0.057
        for i in range(4):
            a0, a1 = [(1, 1), (-1, 1), (-1, -1), (1, -1)][i], [(1, 1), (-1, 1), (-1, -1), (1, -1)][(i + 1) % 4]
            g.gbeam((tx + a0[0] * r, yy, tz + a0[1] * r), (tx + a1[0] * r, yy, tz + a1[1] * r), 0.05, "steel_galv")
    for i in range(4):
        a0, a1 = [(1, 1), (-1, 1), (-1, -1), (1, -1)][i], [(1, 1), (-1, 1), (-1, -1), (1, -1)][(i + 1) % 4]
        g.gtube((tx + a0[0] * 0.98, 1.2, tz + a0[1] * 0.98), (tx + a1[0] * 0.92, 2.4, tz + a1[1] * 0.92), 0.012, "steel_dark", 4)
        g.gtube((tx + a1[0] * 0.98, 1.2, tz + a1[1] * 0.98), (tx + a0[0] * 0.92, 2.4, tz + a0[1] * 0.92), 0.012, "steel_dark", 4)
    g.gbox(2.3, 0.08, 2.3, tx, 3.55, tz, "wood_dark")
    g.gcyl(1.2, 1.2, 1.8, tx, 4.5, tz, "metal_grey", segs=24)
    for yy in (3.7, 4.5, 5.3):
        g.gcyl(1.215, 1.215, 0.05, tx, yy, tz, "steel_dark", segs=24, caps=False)
    g.gcyl(0.08, 1.24, 0.45, tx, 5.62, tz, "metal_grey", segs=24)
    g.gpoly([(tx + 0.4, 3.6, tz + 0.5), (tx + 0.4, 0.5, tz + 0.5), (tx + 0.4, 0.3, tz + 1.4)], 0.035, "steel_galv", 6)
    g.gcyl(0.03, 0.03, 0.12, tx + 0.4, 0.42, tz + 1.4, "brass", segs=6)
    for sx in (-0.2, 0.2):
        g.gtube((tx - 1.3, 0.1, tz + sx), (tx - 1.24, 5.4, tz + sx), 0.015, "steel_galv", 5)
    for i in range(16):
        g.gtube((tx - 1.3 + i * 0.004, 0.4 + i * 0.32, tz - 0.2), (tx - 1.3 + i * 0.004, 0.4 + i * 0.32, tz + 0.2), 0.011, "steel_galv", 4)
    # fuel tank on a cradle outside the shed
    fx, fz = 17.9, 9.3
    g.gcyl(0.75, 0.75, 2.5, fx, 1.25, fz, "enamel_white", segs=22, axis="z")
    for sz in (-1, 1):
        g.gcyl(0.4, 0.75, 0.16, fx, 1.25, fz + sz * 1.33, "enamel_white", segs=22, axis="z" , ry=0 if sz > 0 else math.pi)
        g.gbox(1.3, 0.5, 0.12, fx, 0.35, fz + sz * 0.8, "trim")
        g.gbox(1.5, 0.1, 0.3, fx, 0.08, fz + sz * 0.8, "concrete")
    g.gcyl(0.07, 0.07, 0.12, fx, 2.04, fz - 0.5, "paint_red", segs=8)
    g.gcyl(0.03, 0.03, 0.4, fx + 0.2, 2.15, fz + 0.6, "steel_galv", segs=6)
    g.gpoly([(fx - 0.6, 0.8, fz + 0.9), (16.8, 0.8, fz + 0.9), (16.8, FY + 0.95, 10.2)], 0.022, "brass", 6)
    g.gbox(0.5, 0.36, 0.012, fx - 0.76, 1.3, fz, "paint_yellow", ry=math.pi / 2)
    # drums, crates, pallets, cable drum
    drum(g, 9.5, 12.6)
    drum(g, 10.3, 12.9, mn="metal_blue")
    drum(g, 9.9, 13.6)
    g.gcyl(0.29, 0.29, 0.88, 8.6, 0.3, 14.2, "metal_red", segs=18, axis="x", ry=0.5)
    crate(g, -9.6, 0.1, 12.6, 1.0, 0.7, 0.8, ry=0.2)
    crate(g, -9.5, 0.8, 12.55, 0.6, 0.45, 0.6, ry=-0.3)
    for i in range(3):
        for k in range(5):
            g.gbox(1.1, 0.025, 0.14, -8.2, 0.16 + i * 0.14, 14.3 + (k - 2) * 0.24, "wood", ry=0.05 * i)
        for k in (-1, 0, 1):
            g.gbox(0.1, 0.09, 1.1, -8.2 + k * 0.48, 0.1 + i * 0.14, 14.3, "wood_dark", ry=0.05 * i)
    cdx, cdz = 9.0, -4.5
    for sx in (-1, 1):
        g.gcyl(0.75, 0.75, 0.06, cdx + sx * 0.38, 0.85, cdz, "wood", segs=22, axis="x")
    g.gcyl(0.4, 0.4, 0.7, cdx, 0.85, cdz, "rubber", segs=18, axis="x")
    g.gcyl(0.08, 0.08, 0.9, cdx, 0.85, cdz, "steel_dark", segs=8, axis="x")
    # picnic table
    px, pz = -3.6, 10.2
    for k in range(4):
        g.gbox(1.8, 0.04, 0.18, px, 0.86, pz + (k - 1.5) * 0.2, "wood", ry=0.0)
    for sz in (-1, 1):
        for k in range(2):
            g.gbox(1.8, 0.04, 0.16, px, 0.56, pz + sz * (0.62 + k * 0.17), "wood")
        for sx in (-1, 1):
            g.gbeam((px + sx * 0.7, 0.1, pz + sz * 0.75), (px + sx * 0.7, 0.84, pz - sz * 0.25), 0.07, "wood_dark", h=0.04)
    for sx in (-1, 1):
        g.gbox(0.05, 0.07, 1.6, px + sx * 0.7, 0.52, pz, "wood_dark")
    mug(g, px + 0.4, 0.88, pz + 0.1)
    # clothes line from the quarters to a pole
    lx0, lz0, lx1, lz1 = -11.3, 12.4, -7.2, 15.6
    g.gcyl(0.04, 0.05, 2.3, lx1, 1.2, lz1, "wood_dark", segs=8)
    g.gtube((lx0, 2.25, lz0), (lx1, 2.25, lz1), 0.005, "steel_dark", 4)
    for i, (tt, cn, ww, hh) in enumerate(((0.2, "cloth_olive", 0.55, 0.7), (0.42, "enamel_white", 0.5, 0.6), (0.62, "cloth_red", 0.4, 0.4), (0.8, "cloth_grey", 0.6, 0.8))):
        cx_, cz_ = lx0 + (lx1 - lx0) * tt, lz0 + (lz1 - lz0) * tt
        g.gbox(ww, hh, 0.012, cx_, 2.24 - hh / 2, cz_, cn, ry=-math.atan2(lz1 - lz0, lx1 - lx0) + 0.05 * i)
    # entry sign on two posts
    for sx in (1.5, 3.5):
        g.gbox(0.1, 2.5, 0.1, sx, 1.05, 41.0, "wood_dark", rz=0.02 * (sx - 2.5))
    g.gbox(2.16, 1.14, 0.05, 2.5, 1.6, 41.02, "wood_dark")
    g.gbox(2.04, 1.02, 0.02, 2.5, 1.6, 41.045, "metal_blue")
    # boardwalk
    wy = LAYOUT["walkY"]
    for (ax0, ax1, az0, az1) in LAYOUT["walks"]:
        along_z = (az1 - az0) > (ax1 - ax0)
        L = (az1 - az0) if along_z else (ax1 - ax0)
        wd = (ax1 - ax0) if along_z else (az1 - az0)
        n = int(L / 0.17)
        for i in range(n):
            u = (i + 0.5) * L / n
            jit = (rnd.random() - 0.5)
            ln = wd + 0.08 + jit * 0.07
            if along_z:
                g.gbox(ln, 0.035, L / n - 0.02, (ax0 + ax1) / 2 + jit * 0.03, wy - 0.018 + rnd.random() * 0.006, az0 + u, "wood", ry=jit * 0.03)
            else:
                g.gbox(L / n - 0.02, 0.035, ln, ax0 + u, wy - 0.018 + rnd.random() * 0.006, (az0 + az1) / 2 + jit * 0.03, "wood", ry=jit * 0.03)
        for s in (0.18, 0.82):
            if along_z:
                g.gbox(0.07, 0.12, L, ax0 + wd * s, wy - 0.095, (az0 + az1) / 2, "wood_dark")
            else:
                g.gbox(L, 0.12, 0.07, (ax0 + ax1) / 2, wy - 0.095, az0 + wd * s, "wood_dark")
        np_ = max(1, int(L / 2.4))
        for i in range(np_ + 1):
            u = i * L / np_
            for s in (0, 1):
                hh = 0.55 + rnd.random() * 0.12
                if along_z:
                    g.gbox(0.1, hh, 0.1, (ax1 + 0.07) if s else (ax0 - 0.07), hh / 2 - 0.2, az0 + u, "wood_dark", ry=rnd.random() * 0.2)
                else:
                    g.gbox(0.1, hh, 0.1, ax0 + u, hh / 2 - 0.2, (az1 + 0.07) if s else (az0 - 0.07), "wood_dark", ry=rnd.random() * 0.2)
    # cable conduit beside the boardwalk out to dish 4, with junction posts
    g.gtube((-1.15, 0.08, -80.0), (-1.15, 0.08, -33.0), 0.04, "rubber", 6)
    g.gpoly([(-1.15, 0.08, -33.0), (-1.15, 0.08, -17.6), (-3.0, 0.08, -17.6), (-3.0, FY + 0.4, -17.4)], 0.04, "rubber", 6)
    for zz in (-45.0, -60.0, -75.0):
        g.gbox(0.2, 0.5, 0.2, -1.15, 0.3, zz, "steel_galv", bevel=0.02)
    o = g.finish()
    bake_and_export("yard", [o], dist=3.0, rays=20)

# ------------------------------------------------------------------ the player's supply truck
if "truck" in WHAT:
    clear_scene()
    g = G("truck")
    # local frame: origin on the ground under the middle, nose toward -z
    g.gbox(0.9, 0.16, 5.2, 0, 0.62, 0.1, "metal_black")
    for sx in (-0.42, 0.42):
        g.gbox(0.09, 0.18, 5.3, sx, 0.6, 0.1, "trim")
    # cab
    g.gbox(1.95, 0.85, 1.7, 0, 1.2, -1.55, "wall_ext", bevel=0.06)
    g.gbox(1.86, 0.72, 1.35, 0, 1.95, -1.42, "wall_ext", bevel=0.08)
    g.gbox(1.7, 0.5, 0.02, 0, 1.97, -2.1, "glass", rx=0.12)
    for sx in (-1, 1):
        g.gbox(0.02, 0.46, 0.8, sx * 0.935, 1.97, -1.5, "glass")
        g.gbox(0.04, 0.2, 0.12, sx * 1.08, 1.9, -2.0, "metal_black", bevel=0.01)
        g.gtube((sx * 0.95, 1.8, -2.0), (sx * 1.08, 1.9, -2.0), 0.012, "metal_black", 5)
        g.gbox(0.03, 0.03, 0.16, sx * 0.985, 1.32, -1.3, "steel_galv")
        g.gbox(0.5, 0.06, 1.0, sx * 0.85, 0.98, -2.0, "metal_black", bevel=0.02)
        g.gcyl(0.09, 0.09, 0.05, sx * 0.68, 1.12, -2.41, "enamel_white", segs=10, axis="z")
    g.gbox(1.3, 0.42, 0.04, 0, 1.12, -2.41, "metal_black")
    for i in range(6):
        g.gbox(1.24, 0.02, 0.02, 0, 0.96 + i * 0.065, -2.435, "steel_galv")
    g.gbox(2.05, 0.16, 0.14, 0, 0.74, -2.47, "steel_galv", bevel=0.02)
    g.gbox(1.6, 0.05, 1.0, 0, 2.34, -1.4, "metal_grey")
    # cargo body with a canvas tilt
    g.gbox(2.05, 0.1, 3.1, 0, 0.78, 1.25, "wood_dark")
    for sx in (-1, 1):
        g.gbox(0.05, 0.5, 3.1, sx * 1.0, 1.05, 1.25, "wood")
    g.gbox(2.05, 0.5, 0.05, 0, 1.05, 2.78, "wood")
    g.gbox(2.0, 1.25, 3.0, 0, 1.92, 1.2, "cloth_olive", bevel=0.12)
    for zz in (0.0, 0.8, 1.6, 2.4):
        g.gbox(2.04, 1.29, 0.05, 0, 1.92, zz, "cloth_olive", bevel=0.12)
    # wheels
    for sx in (-1, 1):
        for zz in (-1.7, 1.55):
            g.gcyl(0.46, 0.46, 0.3, sx * 0.92, 0.4, zz, "rubber", segs=18, axis="x")
            g.gcyl(0.26, 0.26, 0.32, sx * 0.92, 0.4, zz, "steel_galv", segs=12, axis="x")
            g.gcyl(0.1, 0.1, 0.36, sx * 0.92, 0.4, zz, "metal_black", segs=8, axis="x")
            g.gbox(0.34, 0.05, 1.15, sx * 0.94, 0.95, zz, "metal_black", bevel=0.02)
    g.gcyl(0.44, 0.44, 0.26, 0, 1.4, -0.52, "rubber", segs=18, axis="z")
    jerry(g, 0.8, 0.72, -0.45, ry=1.57)
    o = g.finish()
    bake_and_export("truck", [o], dist=2.5, rays=20)
