import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

# Clean up any temporary restored objects if present
for o in list(bpy.context.scene.objects):
    if 'Restored_Cliff' in o.name:
        bpy.data.objects.remove(o, do_unlink=True)

objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_faces = sum(len(o.data.polygons) for o in objs)

__result__ = {
    'total_mesh_objects': len(objs),
    'total_scene_faces': total_faces,
    'camera_present': bpy.data.objects.get('Camera') is not None,
    'campfire_present': any('campfire' in o.name.lower() for o in bpy.context.scene.objects)
}
`;

async function main() {
    const res = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(res, null, 2));
}

main().catch(console.error);
