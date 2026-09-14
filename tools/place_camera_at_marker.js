import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import math
import mathutils

cursor_loc = bpy.context.scene.cursor.location
print(f"Reading cursor location: {cursor_loc}")

# Find or create Camera
cam = bpy.data.objects.get('Camera')
if not cam:
    cam_data = bpy.data.cameras.new(name='Camera')
    cam = bpy.data.objects.new('Camera', cam_data)
    bpy.context.scene.collection.objects.link(cam)

# Place Camera at exact cursor location
cam.location = (cursor_loc.x, cursor_loc.y, cursor_loc.z)

# Align camera looking towards +X (horizon vista) with slight downward tilt
# Euler angles in Blender: (pitch_x = 88-90 deg, roll_y = 0, yaw_z = -90 to look +X)
# In Blender camera coords: X=Pitch (approx 85 deg / 1.48 rad), Y=Roll (0), Z=Yaw (-90 deg / -1.57 rad)
cam.rotation_euler = (math.radians(85.0), 0.0, math.radians(-90.0))

# Set Camera FOV / focal length (95 deg FOV -> ~15mm focal length)
cam.data.lens_unit = 'FOV'
cam.data.angle = math.radians(95.0)

# Make this the active camera in the scene
bpy.context.scene.camera = cam

# Set viewport to look through camera if 3D view is available
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        for space in area.spaces:
            if space.type == 'VIEW_3D':
                space.region_3d.view_perspective = 'CAMERA'

__result__ = {
    'status': 'Camera placed at marker and aligned!',
    'marker_coords': [round(cursor_loc.x, 2), round(cursor_loc.y, 2), round(cursor_loc.z, 2)],
    'camera_location': [round(cam.location.x, 2), round(cam.location.y, 2), round(cam.location.z, 2)],
    'camera_fov': 95.0,
    'total_scene_objects': len(bpy.context.scene.objects)
}
`;

async function main() {
    console.log('Querying marker and placing Blender camera...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
