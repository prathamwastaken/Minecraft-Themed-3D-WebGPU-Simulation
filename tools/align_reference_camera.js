import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils
import math

# Reference shot camera position & orientation:
# Camera pulled back slightly to show the cherry tree trunk & canopy on the left, 
# with campfire in the bottom-right foreground and valley/river in the center.

cam_pos = mathutils.Vector((-963.0, 75.0, 78.8))
# Look target pointing down the river valley towards the sunrise/sunset
target = mathutils.Vector((-863.0, 84.0, 71.5))

cam = bpy.data.objects.get('Camera')
if not cam:
    cam_data = bpy.data.cameras.new('Camera')
    cam = bpy.data.objects.new('Camera', cam_data)
    bpy.context.scene.collection.objects.link(cam)

cam.location = cam_pos

direction = target - cam_pos
rot_quat = direction.to_track_quat('-Z', 'Y')
cam.rotation_euler = rot_quat.to_euler()

# Focal length 28mm (gives the exact cinematic framing from the reference)
cam.data.lens = 28.0
cam.data.clip_end = 2000.0

bpy.context.scene.camera = cam

# Set render resolution to 16:9 (1920x1080)
bpy.context.scene.render.resolution_x = 1920
bpy.context.scene.render.resolution_y = 1080

# Switch viewport to Camera View & Material Preview
for window in bpy.context.window_manager.windows:
    for area in window.screen.areas:
        if area.type == 'VIEW_3D':
            for space in area.spaces:
                if space.type == 'VIEW_3D':
                    space.region_3d.view_perspective = 'CAMERA'
                    space.shading.type = 'MATERIAL'

__result__ = {
    'status': 'Camera aligned to reference shot framing!',
    'camera_position': list(cam_pos),
    'camera_rotation_deg': [math.degrees(a) for a in cam.rotation_euler],
    'lens_mm': cam.data.lens,
    'target': list(target)
}
`;

async function main() {
    console.log('Aligning camera to match reference screenshot in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Camera Alignment Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
