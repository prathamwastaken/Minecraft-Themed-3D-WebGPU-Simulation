import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
__result__ = {
    'object_count': len(bpy.context.scene.objects),
    'sample_objects': [o.name for o in bpy.context.scene.objects[:20]],
    'total_mesh_polys': sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Scene check:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
