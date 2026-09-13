import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils
import math

# To frame BOTH the tree on the left and campfire on the right:
# Camera pulled back to X = -965.5, Y = 68.5 (centered between tree at Y=58 and campfire at Y=74), 
# elevated to Z = 78.8 with a 20mm wide lens.

cam_pos = mathutils.Vector((-966.0, 68.0, 79.0))
target = mathutils.Vector((-866.0, 68.0, 72.0))

cam = bpy.data.objects.get('Camera')
if not cam:
    cam_data = bpy.data.cameras.new('Camera')
    cam = bpy.data.objects.new('Camera', cam_data)
    bpy.context.scene.collection.objects.link(cam)

cam.location = cam_pos

direction = target - cam_pos
rot_quat = direction.to_track_quat('-Z', 'Y')
cam.rotation_euler = rot_quat.to_euler()

# 20mm wide angle to comfortably fit the wide tree canopy and campfire in frame
cam.data.lens = 20.0
cam.data.clip_end = 2000.0

bpy.context.scene.camera = cam

__result__ = {
    'status': 'Camera reframed with 20mm wide-angle lens centered on vista!',
    'camera_pos': list(cam_pos),
    'target': list(target),
    'lens_mm': cam.data.lens
}
`;

async function main() {
    console.log('Re-framing camera to encapsulate tree and campfire...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Camera Reframe Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
