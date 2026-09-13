import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

stats = []
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        f = len(obj.data.polygons)
        if f > 0:
            stats.append({'name': obj.name, 'faces': f})

__result__ = {
    'total_active_meshes': len(stats),
    'total_faces': sum(s['faces'] for s in stats),
    'top_15': sorted(stats, key=lambda x: x['faces'], reverse=True)[:15]
}
`;

async function main() {
    const result = await runBlenderPy(script);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
