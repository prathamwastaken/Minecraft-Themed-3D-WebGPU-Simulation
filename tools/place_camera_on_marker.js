import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils
import math

cursor_pos = mathutils.Vector((-960.4434, 76.4875, 76.0000))

# Standard Minecraft standing eye height is +1.62m above ground
eye_pos = cursor_pos + mathutils.Vector((0.0, 0.0, 1.62))

cam = bpy.data.objects.get('Camera')
if not cam:
    cam_data = bpy.data.cameras.new('Camera')
    cam = bpy.data.objects.new('Camera', cam_data)
    bpy.context.scene.collection.objects.link(cam)

cam.location = eye_pos

# Orient camera looking forward over the valley (+X direction) with natural 4.5 deg downward tilt
target = eye_pos + mathutils.Vector((100.0, 0.0, -8.0))
rot_quat = (target - eye_pos).to_track_quat('-Z', 'Y')
cam.rotation_euler = rot_quat.to_euler()

cam.data.lens = 24 # 24mm wide Minecraft FOV
cam.data.clip_end = 2000.0

bpy.context.scene.camera = cam

# Lock active 3D Viewport to Camera View & Material Preview
for window in bpy.context.window_manager.windows:
    for area in window.screen.areas:
        if area.type == 'VIEW_3D':
            for space in area.spaces:
                if space.type == 'VIEW_3D':
                    space.region_3d.view_perspective = 'CAMERA'
                    space.shading.type = 'MATERIAL'

__result__ = {
    'status': 'Camera placed on marker with 1.62m player eye height!',
    'ground_marker_pos': list(cursor_pos),
    'camera_eye_pos': list(eye_pos),
    'camera_rotation_deg': [math.degrees(a) for a in cam.rotation_euler]
}
`;

async function main() {
    console.log('Placing camera on 3D cursor marker in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Camera Placement Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
