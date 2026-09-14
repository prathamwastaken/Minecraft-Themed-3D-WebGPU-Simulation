import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

leaf_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and 'leaves' in o.name.lower()]

stats = []
total_leaf_faces = 0
for o in leaf_objs:
    fc = len(o.data.polygons)
    total_leaf_faces += fc
    stats.append({
        'name': o.name,
        'faces': fc
    })

stats.sort(key=lambda x: x['faces'], reverse=True)

__result__ = {
    'total_leaf_objects': len(stats),
    'total_leaf_faces': total_leaf_faces,
    'leaves': stats
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
