import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

depsgraph = bpy.context.evaluated_depsgraph_get()

total_orig = 0
total_eval = 0

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH' and len(obj.data.polygons) > 0:
        orig = len(obj.data.polygons)
        eval_obj = obj.evaluated_get(depsgraph)
        eval_f = len(eval_obj.data.polygons)
        total_orig += orig
        total_eval += eval_f

__result__ = {
    'total_original_faces_before_lod': total_orig,
    'total_evaluated_faces_with_lod': total_eval,
    'overall_reduction_percentage': f"{((1 - total_eval/total_orig)*100):.1f}%"
}
`;

async function main() {
    const result = await runBlenderPy(script);
    console.log('Overall Evaluated Stats:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
