# Build Kaya's 3D man with MPFB 2 + the MakeHuman system assets (CC0) and export a skinned GLB.
# See tools/3d/README.md for the exact setup. Run:
#   blender -b --factory-startup -noaudio --python tools/3d/build_man.py -- public/models/man.glb
# Writes man.glb and man.zones.json (muscle outlines) next to it.
import importlib, sys, os, math, tempfile
import bpy
from mathutils import Vector


def dyn(pkg, key):
    for m in list(sys.modules):
        if m.endswith(pkg):
            return getattr(importlib.import_module(m), key)
    raise ValueError(pkg)


import addon_utils
addon_utils.enable("bl_ext.user_default.mpfb", default_set=True)

HumanService = dyn("mpfb.services.humanservice", "HumanService")
AssetService = dyn("mpfb.services.assetservice", "AssetService")
ExportService = dyn("mpfb.services.exportservice", "ExportService")
ObjectService = dyn("mpfb.services.objectservice", "ObjectService")

OUT = sys.argv[sys.argv.index("--") + 1]

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

macro = {
    "gender": 1.0, "age": 0.5, "muscle": 0.85, "weight": 0.55, "proportions": 0.75,
    "height": 0.55, "cupsize": 0.5, "firmness": 0.5,
    "race": {"asian": 0.34, "caucasian": 0.33, "african": 0.33},
}
basemesh = HumanService.create_human(macro_detail_dict=macro)

skin = AssetService.find_asset_absolute_path("young_asian_male.mhmat", asset_subdir="skins")
HumanService.set_character_skin(skin, basemesh, skin_type="GAMEENGINE")
HumanService.add_builtin_rig(basemesh, "game_engine")

for subdir, fname, atype in [
    ("eyes", "low-poly.mhclo", "Eyes"),
    ("eyebrows", "eyebrow001.mhclo", "Eyebrows"),
    ("eyelashes", "eyelashes01.mhclo", "Eyelashes"),
    ("hair", "short02.mhclo", "Hair"),
    ("clothes", "shoes05.mhclo", "Clothes"),
]:
    p = AssetService.find_asset_absolute_path(fname, asset_subdir=subdir)
    if p:
        HumanService.add_mhclo_asset(p, basemesh, asset_type=atype, material_type="GAMEENGINE")
    else:
        print("MISSING", fname)

root = ExportService.create_character_copy(basemesh, name_suffix="_export")
body = ObjectService.find_object_of_type_amongst_nearest_relatives(root, "Basemesh")
ExportService.bake_modifiers_remove_helpers(body, bake_masks=True, bake_subdiv=False, remove_helpers=True, also_proxy=True)

# Remove the original (non-export) character.
keep = {root} | set(ObjectService.get_list_of_children(root))
for o in list(bpy.data.objects):
    if o not in keep:
        bpy.data.objects.remove(o, do_unlink=True)

# ---- landmarks from the rig (rest pose, world space; Blender: Z up, front = -Y) ----
arm = root if root.type == "ARMATURE" else next(o for o in keep if o.type == "ARMATURE")
B = {b.name: (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local) for b in arm.data.bones}
for n in ["pelvis", "spine_03", "neck_01", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "thigh_l", "calf_l", "foot_l"]:
    print("BONE", n, tuple(round(v, 3) for v in B[n][0]), tuple(round(v, 3) for v in B[n][1]))

sh_l = B["upperarm_l"][0]
sh_r = B["upperarm_r"][0]
neck = B["neck_01"][0]
hip_z = B["thigh_l"][0].z
knee_z = B["calf_l"][0].z
half_sh = abs(sh_l.x - sh_r.x) / 2

# ---- bake the body shape (MPFB keeps the sliders as shape keys) so the file holds one mesh ----
for o in keep:
    if o.type == "MESH" and o.data.shape_keys:
        bpy.context.view_layer.objects.active = o
        o.shape_key_add(name="kaya_mix", from_mix=True)
        keys = o.data.shape_keys.key_blocks
        mix = [v.co.copy() for v in keys["kaya_mix"].data]
        o.shape_key_clear()
        for v, co in zip(o.data.vertices, mix):
            v.co = co
        o.data.update()

# ---- skin landmarks and rig joints (rest pose, world space; Blender: Z up, front = -Y) ----
me = body.data
mw = body.matrix_world
nm = mw.to_3x3()
gi = (body.vertex_groups["nippleTip"] if "nippleTip" in body.vertex_groups else body.vertex_groups["nipple"]).index
tips = [mw @ v.co for v in me.vertices if v.co.x > 0 and any(g.group == gi and g.weight > 0.5 for g in v.groups)]
nx = sum(t.x for t in tips) / len(tips)
nz = sum(t.z for t in tips) / len(tips)
sx = abs(sh_l.x)
P = lambda name: (B[name][0].x, B[name][0].z)
SH, EL, WR = P("upperarm_l"), P("lowerarm_l"), P("hand_l")
HIP, KN, AN = P("thigh_l"), P("calf_l"), P("foot_l")
pz = B["pelvis"][0].z
SZ = sh_l.z  # shoulder joint height
shorts_top = hip_z + 0.10
print("LANDMARKS nipple", round(nx, 3), round(nz, 3), "shoulder", round(sx, 3), "pelvis", round(pz, 3))

def Q(x, dz):
    """A point at x across, dz above the nipple line."""
    return (x, nz + dz)

def limb(a, b, t0, t1, w):
    """Outline along a limb segment a→b (front view) from t0 to t1 of its length, max half-width w."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    ln = math.hypot(dx, dz)
    ux, uz = dx / ln, dz / ln
    px, pz_ = -uz, ux
    at = lambda t: (a[0] + dx * t, a[1] + dz * t)
    s, m, e = at(t0), at((t0 + t1) / 2), at(t1)
    off = lambda p, k: (p[0] + px * k, p[1] + pz_ * k)
    return [off(s, -0.6 * w), off(m, -w), off(e, -0.7 * w), off(e, 0.7 * w), off(m, w), off(s, 0.6 * w)]

def on_arm(t, k):
    """A point t of the way from the shoulder joint to the elbow, k metres outward (+) or inward (-)."""
    dx, dz = EL[0] - SH[0], EL[1] - SH[1]
    ln = math.hypot(dx, dz)
    return (SH[0] + dx * t - dz / ln * k, SH[1] + dz * t + dx / ln * k)

# Each region: which way the skin must face, and outlines in the front view (x = |x|, z up).
# Checked against StatPearls / UW Muscle Atlas / Physiopedia / Elsevier anatomy references.
REGIONS = {
    # Pectoralis major: inner half of the collarbone, breastbone and rib cartilages down to the
    # 6th rib (lowest beside the breastbone), lower edge under the nipple (4th intercostal
    # space), narrowing through the front armpit fold to the upper arm (intertubercular sulcus).
    "chest": ("front", [[
        Q(0.004, 0.180), Q(0.060, 0.190), Q(0.110, 0.186), Q(0.150, 0.165),
        Q(sx + 0.012, 0.110), Q(sx - 0.015, 0.045), Q(nx + 0.060, -0.025),
        Q(nx, -0.050), Q(0.030, -0.066), Q(0.004, -0.064),
    ]]),
    # All three deltoid heads taper down to one insertion, the deltoid tuberosity, about halfway
    # down the outer upper arm (13-15 cm below the shoulder joint): arm(0.45-0.5, ...).
    # Anterior deltoid: outer third of the collarbone, outside the deltopectoral groove, down
    # the front of the shoulder cap onto the upper arm.
    "front_delts": ("front", [[
        Q(0.135, 0.180), Q(0.165, 0.204), Q(sx + 0.040, 0.190), Q(sx + 0.065, 0.130),
        on_arm(0.30, 0.035), on_arm(0.47, 0.012), on_arm(0.32, -0.010), Q(sx + 0.010, 0.112),
        Q(0.158, 0.160),
    ]]),
    # Lateral deltoid: the outer cap of the shoulder, from the acromion down to the tuberosity.
    "side_delts": ("lateral", [[
        Q(sx - 0.010, 0.215), Q(sx + 0.050, 0.200), Q(sx + 0.078, 0.120),
        on_arm(0.30, 0.045), on_arm(0.50, 0.020), on_arm(0.32, -0.005), Q(sx + 0.000, 0.120),
    ]]),
    # Posterior deltoid: the back of the shoulder cap (spine of the scapula) down to the arm.
    "rear_delts": ("back", [[
        Q(0.140, 0.190), Q(0.170, 0.205), Q(sx + 0.040, 0.190), Q(sx + 0.065, 0.130),
        on_arm(0.30, 0.035), on_arm(0.47, 0.012), on_arm(0.32, -0.012), Q(sx + 0.005, 0.100),
        Q(0.150, 0.150),
    ]]),
    # Back: trapezius (from the base of the neck out to the shoulder tip and down between the
    # shoulder blades) and latissimus dorsi (from behind the armpit, widest below it, tapering
    # in a V to the lower back above the hips). Measured from the shoulder joint (SZ).
    "back": ("back", [[
        (0.000, SZ + 0.070), (0.050, SZ + 0.075), (0.130, SZ + 0.040), (sx - 0.010, SZ + 0.000),
        (sx - 0.030, SZ - 0.100), (0.170, SZ - 0.200), (0.140, pz + 0.120), (0.030, pz + 0.060),
        (0.000, pz + 0.060),
    ]]),
    # Biceps brachii: front of the upper arm, from below the shoulder to just above the elbow.
    "biceps": ("front", [limb(SH, EL, 0.25, 0.92, 0.036)]),
    # Triceps brachii: back of the upper arm, from the armpit level to the elbow.
    "triceps": ("back", [limb(SH, EL, 0.15, 0.95, 0.038)]),
    # Forearm flexors and extensors: upper two thirds of the forearm, all round.
    "forearms": ("any", [limb(EL, WR, 0.05, 0.62, 0.034)]),
    # Rectus abdominis and the obliques' front edge: below the chest to the waistband.
    "abs": ("front", [[
        Q(0.000, -0.072), Q(0.072, -0.068), Q(0.080, shorts_top - nz + 0.01),
        Q(0.000, shorts_top - nz + 0.01),
    ]]),
    # Quadriceps: front of the thigh, hip crease to just above the kneecap.
    "quads": ("front", [limb(HIP, KN, 0.10, 0.93, 0.074)]),
    # Hamstrings: back of the thigh, below the buttock fold to behind the knee.
    "hamstrings": ("back", [limb(HIP, KN, 0.30, 0.95, 0.066)]),
    # Gluteus maximus: the buttock, from the top of the pelvis to the buttock fold.
    "glutes": ("back", [[
        (0.005, pz + 0.080), (0.120, pz + 0.070), (0.178, pz - 0.030), (0.165, pz - 0.150),
        (0.085, pz - 0.185), (0.005, pz - 0.160),
    ]]),
    # Gastrocnemius and soleus: back of the lower leg, upper half to mid-shin.
    "calves": ("back", [limb(KN, AN, 0.08, 0.58, 0.050)]),
}

import json
zones = {"version": 1, "regions": {m: {"facing": f, "polys": [[list(p) for p in poly] for poly in polys]} for m, (f, polys) in REGIONS.items()}}
with open(os.path.splitext(OUT)[0] + ".zones.json", "w") as f:
    json.dump(zones, f, separators=(",", ":"))

def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)

# COLOR_0 = (front-facing, back-facing, lateral-facing, gym shorts); COLOR_1 = rest position.
for name in ("kaya_zones", "kaya_rest"):
    if name in me.color_attributes:
        me.color_attributes.remove(me.color_attributes[name])
zones_attr = me.color_attributes.new("kaya_zones", "FLOAT_COLOR", "POINT")
rest_attr = me.color_attributes.new("kaya_rest", "FLOAT_COLOR", "POINT")
me.color_attributes.active_color = zones_attr
me.color_attributes.render_color_index = me.color_attributes.find("kaya_zones")
for i, v in enumerate(me.vertices):
    c = mw @ v.co
    n = (nm @ v.normal).normalized()
    ax = abs(c.x)
    shorts = smooth(knee_z + 0.17, knee_z + 0.19, c.z) * (1 - smooth(shorts_top - 0.01, shorts_top + 0.01, c.z)) * (1 - smooth(0.20, 0.23, ax))
    zones_attr.data[i].color = (smooth(0.05, 0.35, -n.y), smooth(0.05, 0.35, n.y), smooth(0.35, 0.65, abs(n.x)), shorts)
    rest_attr.data[i].color = ((c.x + 1.0) / 2.0, c.z / 2.0, (c.y + 1.0) / 2.0, 1.0)

# ---- smaller textures for the phone: 1024 px for the skin, 512 px for everything else ----
for img in bpy.data.images:
    if img.type != "IMAGE" or img.size[0] == 0:
        continue  # Blender's own Render Result / Viewer Node
    cap = 1024 if "skin" in img.name.lower() or "diffuse" in img.name.lower() and "young" in img.name.lower() else 512
    needs_alpha = any(k in img.name.lower() for k in ("eyebrow", "eyelash", "short02"))
    if img.size[0] > cap:
        img.scale(cap, int(cap * img.size[1] / img.size[0]))
    if needs_alpha:
        img.pack()
        continue
    # No transparency needed: write a real JPEG file and use it (far smaller than PNG).
    jpg = os.path.join(tempfile.gettempdir(), "kaya_" + os.path.splitext(img.name)[0] + ".jpg")
    scene = bpy.context.scene
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 82
    img.save_render(jpg, scene=scene)
    if img.packed_file:
        img.unpack(method="REMOVE")
    img.source = "FILE"
    img.filepath = jpg
    img.reload()
    img.file_format = "JPEG"
    img.alpha_mode = "NONE"

bpy.ops.object.select_all(action="DESELECT")
for o in keep:
    o.select_set(True)
bpy.context.view_layer.objects.active = arm

bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    use_selection=True,
    export_skins=True,
    export_animations=False,
    export_attributes=True,
    export_vertex_color="ACTIVE",
    export_all_vertex_colors=True,
    export_image_format="JPEG",  # transparent images (hair, brows, lashes) stay PNG
    export_jpeg_quality=82,
    export_yup=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
    export_draco_position_quantization=14,
    export_draco_normal_quantization=10,
    export_draco_texcoord_quantization=12,
    export_draco_color_quantization=12,
    export_draco_generic_quantization=12,
)
print("WROTE", OUT, os.path.getsize(OUT))
for img in bpy.data.images:
    print("IMAGE", img.name, img.size[0], img.size[1])
