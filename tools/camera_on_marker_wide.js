import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils
import math

# Exact marker location: (-960.4565, 76.5639, 76.0003)
# Camera eye position: (+1.62m eye height)
cam_pos = mathutils.Vector((-960.4565, 76.5639, 77.6203))

# Look target angled naturally to encompass both the left tree and the forward valley
target = mathutils.Vector((-860.4565, 62.0, 72.5))

cam = bpy.data.objects.get('Camera')
if not cam:
    cam_data = bpy.data.cameras.new('Camera')
    cam = bpy.data.objects.new('Camera', cam_data)
    bpy.context.scene.collection.objects.link(cam)

cam.location = cam_pos

direction = target - cam_pos
rot_quat = direction.to_track_quat('-Z', 'Y')
cam.rotation_euler = rot_quat.to_euler()

# 18mm wide FOV (standard Minecraft 85-90 deg FOV) to capture full tree + campfire from this exact standing block
cam.data.lens = 18.0
cam.data.clip_end = 2000.0

bpy.context.scene.camera = cam

# Lock active viewport to Camera View & Material Preview
for window in bpy.context.window_manager.windows:
    for area in window.screen.areas:
        if area.type == 'VIEW_3D':
            for space in area.spaces:
                if space.type == 'VIEW_3D':
                    space.region_3d.view_perspective = 'CAMERA'
                    space.shading.type = 'MATERIAL'

__result__ = {
    'status': 'Camera locked directly to marker position with 18mm wide FOV!',
    'camera_pos': list(cam_pos),
    'target': list(target),
    'lens_mm': cam.data.lens,
    'camera_rotation_deg': [math.degrees(a) for a in cam.rotation_euler]
}
`;

async function main() {
    console.log('Placing camera directly on marker position in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
