import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils
import math

cursor_loc = list(bpy.context.scene.cursor.location)
cam = bpy.data.objects.get("Camera")

cam_info = None
if cam:
    cam_info = {
        "location": list(cam.location),
        "rotation_euler": [math.degrees(r) for r in cam.rotation_euler],
        "lens": cam.data.lens,
        "sensor_width": cam.data.sensor_width,
        "clip_end": cam.data.clip_end
    }

__result__ = {
    "marker_3": cursor_loc,
    "camera": cam_info
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Marker 3 and Camera status:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
