import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import os

# Set camera to look at the campfire and glass markers from above/front
cam = bpy.data.objects.get("Camera")
if not cam:
    cam_data = bpy.data.cameras.new(name="Camera")
    cam = bpy.data.objects.new("Camera", cam_data)
    bpy.context.scene.collection.objects.link(cam)

bpy.context.scene.camera = cam

# Position camera above and slightly back from campfire looking at the markers
# Campfire is at [-958.5, 76.5, -73.5]
# Let's place camera at [-965, 80, -68] looking towards [-955, 72, -78]
cam.location = (-965, 80, -65)
direction = (-957 - cam.location[0], 73 - cam.location[1], -78 - cam.location[2])
# Set camera rotation to look at target
import math
import mathutils

rot_quat = mathutils.Vector(direction).to_track_quat('-Z', 'Y')
cam.rotation_euler = rot_quat.to_euler()

# Render viewport screenshot
render_path = r"C:\\Users\\tembu\\.gemini\\antigravity-ide\\brain\\1630aa72-f2c3-4589-86b2-ee7ccc189e90\\campfire_gap_check.png"
bpy.context.scene.render.image_settings.file_format = 'PNG'
bpy.context.scene.render.filepath = render_path
bpy.context.scene.render.resolution_x = 1280
bpy.context.scene.render.resolution_y = 720

# Use workbench or eevee
bpy.context.scene.render.engine = 'BLENDER_WORKBENCH'
bpy.ops.render.render(write_still=True)

__result__ = {
    "rendered": render_path,
    "exists": os.path.exists(render_path)
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log(JSON.stringify(res, null, 2));
}

main().catch(console.error);
