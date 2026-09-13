import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

cam = bpy.data.objects.get('Camera')
cam_info = None
if cam:
    cam_info = {
        'location': [round(v, 2) for v in cam.location],
        'rotation_euler': [round(v, 2) for v in cam.rotation_euler],
    }

# Also let's check total faces in scene right now
mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_faces = sum(len(o.data.polygons) for o in mesh_objs)

__result__ = {
    'camera': cam_info,
    'total_mesh_objects': len(mesh_objs),
    'total_faces': total_faces,
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
