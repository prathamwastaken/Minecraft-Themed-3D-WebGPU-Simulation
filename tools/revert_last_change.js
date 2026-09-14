import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

all_mesh_objs_before = [o for o in bpy.context.scene.objects if o.type == 'MESH']
faces_before = sum(len(o.data.polygons) for o in all_mesh_objs_before)

try:
    res = list(bpy.ops.ed.undo())
except Exception as e:
    res = str(e)

all_mesh_objs_after = [o for o in bpy.context.scene.objects if o.type == 'MESH']
faces_after = sum(len(o.data.polygons) for o in all_mesh_objs_after)

__result__ = {
    'undo_result': res,
    'faces_before_undo': faces_before,
    'faces_after_undo': faces_after
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
