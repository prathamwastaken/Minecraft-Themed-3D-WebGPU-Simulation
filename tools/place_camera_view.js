import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils
import math

# 1. Locate campfire
campfire = bpy.data.objects.get('Campfire__4')
if campfire:
    mw = campfire.matrix_world
    verts = [mw @ v.co for v in campfire.data.vertices]
    min_x = min(v.x for v in verts)
    max_x = max(v.x for v in verts)
    min_y = min(v.y for v in verts)
    max_y = max(v.y for v in verts)
    min_z = min(v.z for v in verts)
    max_z = max(v.z for v in verts)
    camp_pos = mathutils.Vector(((min_x + max_x) / 2, (min_y + max_y) / 2, max_z))
else:
    camp_pos = mathutils.Vector((-958.5, 73.5, 76.5))

# Standing position: 1.5 blocks back / to the side of campfire, eye height at ~1.62 above ground
# Ground z is ~76.0, so eye z is ~77.62
cam_pos = mathutils.Vector((-960.5, 74.0, 77.62))

# 2. Look target: Towards +X into the expansive landscape
# Vector pointing along +X with a slight 4-degree downward tilt to see both foreground campfire and horizon
target = cam_pos + mathutils.Vector((100.0, 0.0, -8.0))

cam = bpy.data.objects.get('Camera')
if not cam:
    cam_data = bpy.data.cameras.new('Camera')
    cam = bpy.data.objects.new('Camera', cam_data)
    bpy.context.scene.collection.objects.link(cam)

cam.location = cam_pos

# Calculate look-at rotation matrix
direction = target - cam_pos
rot_quat = direction.to_track_quat('-Z', 'Y')
cam.rotation_euler = rot_quat.to_euler()

# Set camera lens / FOV
cam.data.lens = 24 # Nice cinematic wide Minecraft FOV (~75-80 deg)
cam.data.clip_end = 2000.0 # See full 1.5km horizon

bpy.context.scene.camera = cam

# 3. Lock active 3D Viewport to Camera View & Material Preview
for window in bpy.context.window_manager.windows:
    for area in window.screen.areas:
        if area.type == 'VIEW_3D':
            for space in area.spaces:
                if space.type == 'VIEW_3D':
                    space.region_3d.view_perspective = 'CAMERA'
                    space.shading.type = 'MATERIAL'

__result__ = {
    'status': 'Camera placed on standing block facing towards +X',
    'campfire_pos': list(camp_pos),
    'camera_pos': list(cam_pos),
    'camera_rotation_deg': [math.degrees(a) for a in cam.rotation_euler],
    'target': list(target)
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Camera Placement Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
