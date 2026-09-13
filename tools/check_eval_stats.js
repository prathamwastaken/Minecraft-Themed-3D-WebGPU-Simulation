import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

depsgraph = bpy.context.evaluated_depsgraph_get()

evaluated_stats = []
for name in ['Grass_Block', 'Stone']:
    obj = bpy.data.objects.get(name)
    if obj:
        eval_obj = obj.evaluated_get(depsgraph)
        eval_mesh = eval_obj.data
        evaluated_stats.append({
            'name': name,
            'original_faces': len(obj.data.polygons),
            'evaluated_faces': len(eval_mesh.polygons),
            'reduction': f"{((1 - len(eval_mesh.polygons)/len(obj.data.polygons))*100):.1f}%"
        })

__result__ = evaluated_stats
`;

async function main() {
    const result = await runBlenderPy(script);
    console.log('Evaluated stats:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
