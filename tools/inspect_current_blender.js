import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

objs_info = []
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        mw = o.matrix_world
        verts = [mw @ v.co for v in o.data.vertices]
        if verts:
            objs_info.append({
                'name': o.name,
                'faces': len(o.data.polygons),
                'hidden': o.hide_viewport or o.hide_get(),
                'collections': [c.name for c in o.users_collection],
                'min_x': round(min(v.x for v in verts), 1),
                'max_x': round(max(v.x for v in verts), 1),
                'min_y': round(min(v.y for v in verts), 1),
                'max_y': round(max(v.y for v in verts), 1),
                'min_z': round(min(v.z for v in verts), 1),
                'max_z': round(max(v.z for v in verts), 1),
            })

__result__ = {
    'total_mesh_objects': len(objs_info),
    'objects': objs_info
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
