import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import mathutils
import math

cam = bpy.data.objects.get("Camera")
if not cam:
    raise Exception("Camera not found")

# Remove previous guide if exists
old_guide = bpy.data.objects.get("CAMERA_VIEW_GUIDE")
if old_guide:
    bpy.data.objects.remove(old_guide, do_unlink=True)

# Calculate camera frustum rays
cam_loc = cam.location.copy()
mw = cam.matrix_world

# Create wireframe frustum mesh
mesh = bpy.data.meshes.new("CAMERA_VIEW_GUIDE_MESH")
bm = bmesh.new()

# Camera origin vertex
v_origin = bm.verts.new(cam_loc)

# Calculate 4 corner vectors at distance D (e.g. D = 400 blocks)
D = 500.0
# Using camera sensor and lens
lens = cam.data.lens
sw = cam.data.sensor_width
sh = sw * (9.0 / 16.0) # 16:9 ratio

fov_x = 2 * math.atan((sw / 2) / lens)
fov_y = 2 * math.atan((sh / 2) / lens)

# 4 local corners at distance D
hx = D * math.tan(fov_x / 2)
hy = D * math.tan(fov_y / 2)

local_corners = [
    mathutils.Vector((-hx, -hy, -D)), # Bottom-Left
    mathutils.Vector(( hx, -hy, -D)), # Bottom-Right
    mathutils.Vector(( hx,  hy, -D)), # Top-Right
    mathutils.Vector((-hx,  hy, -D)), # Top-Left
]

world_corners = []
for c in local_corners:
    # Blender camera looks along local -Z, Up is +Y, Right is +X
    wc = mw @ c
    world_corners.append(bm.verts.new(wc))

# Add center target point
wc_center = mw @ mathutils.Vector((0, 0, -D))
v_center = bm.verts.new(wc_center)

# Add edges from origin to corners
for vc in world_corners:
    bm.edges.new([v_origin, vc])

# Add edge from origin to center sight line
bm.edges.new([v_origin, v_center])

# Add bounding rectangle at distance D
for i in range(4):
    bm.edges.new([world_corners[i], world_corners[(i+1)%4]])

# Intermediate rectangle at distance D/2 (250 blocks)
inter_corners = []
for c in local_corners:
    wc = mw @ (c * 0.5)
    inter_corners.append(bm.verts.new(wc))
for i in range(4):
    bm.edges.new([inter_corners[i], inter_corners[(i+1)%4]])

bm.to_mesh(mesh)
bm.free()

guide_obj = bpy.data.objects.new("CAMERA_VIEW_GUIDE", mesh)
bpy.context.scene.collection.objects.link(guide_obj)
guide_obj.display_type = 'WIRE'
guide_obj.show_in_front = True

__result__ = {
    'guide_created': True,
    'camera_location': list(cam_loc),
    'distance': D
}
`;

async function main() {
    console.log("Creating 3D camera sight line & frustum guides in Blender...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
