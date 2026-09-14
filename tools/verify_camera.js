import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

cam = bpy.data.objects.get('Camera')
__result__ = {
    'name': cam.name if cam else None,
    'location': [round(cam.location.x, 2), round(cam.location.y, 2), round(cam.location.z, 2)] if cam else None,
    'rotation_deg': [round(r * 180 / 3.14159265, 2) for r in cam.rotation_euler] if cam else None,
    'lens_fov_deg': round(cam.data.angle * 180 / 3.14159265, 2) if cam else None,
    'active_camera': bpy.context.scene.camera.name if bpy.context.scene.camera else None
}
`;

async function main() {
    const res = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(res, null, 2));
}

main().catch(console.error);
