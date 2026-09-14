import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import mathutils
import math

# Find active 3D viewport region
r3d = None
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        for space in area.spaces:
            if space.type == 'VIEW_3D':
                r3d = space.region_3d
                break
        if r3d:
            break

# If not in context.screen, check all windows/screens
if not r3d:
    for wm in bpy.data.window_managers:
        for win in wm.windows:
            for area in win.screen.areas:
                if area.type == 'VIEW_3D':
                    for space in area.spaces:
                        if space.type == 'VIEW_3D':
                            r3d = space.region_3d
                            break
                    if r3d:
                        break

if not r3d:
    raise Exception("No 3D Viewport found")

# Calculate Viewport Camera Eye position and forward direction
pivot = r3d.view_location.copy()
rot = r3d.view_rotation.copy()
dist = r3d.view_distance

# Viewport eye is pivot + rot * (0, 0, dist)
eye = pivot + (rot @ mathutils.Vector((0.0, 0.0, dist)))
forward = (rot @ mathutils.Vector((0.0, 0.0, -1.0))).normalized()
up = (rot @ mathutils.Vector((0.0, 1.0, 0.0))).normalized()
right = (rot @ mathutils.Vector((1.0, 0.0, 0.0))).normalized()

# Remove previous viewport guide
old_vp = bpy.data.objects.get("VIEWPORT_LOOK_GUIDE")
if old_vp:
    bpy.data.objects.remove(old_vp, do_unlink=True)

# Create a 3D guide showing where the user is looking
mesh = bpy.data.meshes.new("VIEWPORT_LOOK_GUIDE_MESH")
bm = bmesh.new()

v_eye = bm.verts.new(eye)
v_pivot = bm.verts.new(pivot)

# Target far out along look direction (500 blocks)
D = 500.0
far_center = eye + forward * D
v_far = bm.verts.new(far_center)

# Edge from eye to pivot to far
bm.edges.new([v_eye, v_pivot])
bm.edges.new([v_pivot, v_far])

# Create 4 corner rays simulating standard viewport FOV (~60 deg)
fov_rad = math.radians(60.0)
hx = D * math.tan(fov_rad / 2)
hy = hx * (9.0 / 16.0)

c_tl = bm.verts.new(far_center - right * hx + up * hy)
c_tr = bm.verts.new(far_center + right * hx + up * hy)
c_br = bm.verts.new(far_center + right * hx - up * hy)
c_bl = bm.verts.new(far_center - right * hx - up * hy)

bm.edges.new([v_eye, c_tl])
bm.edges.new([v_eye, c_tr])
bm.edges.new([v_eye, c_br])
bm.edges.new([v_eye, c_bl])

bm.edges.new([c_tl, c_tr])
bm.edges.new([c_tr, c_br])
bm.edges.new([c_br, c_bl])
bm.edges.new([c_bl, c_tl])

bm.to_mesh(mesh)
bm.free()

vp_obj = bpy.data.objects.new("VIEWPORT_LOOK_GUIDE", mesh)
bpy.context.scene.collection.objects.link(vp_obj)
vp_obj.display_type = 'WIRE'
vp_obj.show_in_front = True

__result__ = {
    "viewport_eye": list(eye),
    "viewport_pivot": list(pivot),
    "look_direction": list(forward),
    "view_distance": dist,
    "perspective": r3d.view_perspective
}
`;

async function main() {
    console.log("Reading active 3D Viewport user camera...");
    const res = await runBlenderPy(pyScript);
    console.log("Viewport State:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
