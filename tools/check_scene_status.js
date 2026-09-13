import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

# Check if any temp objects were left or scene status
stats = {
    'total_objects': len(bpy.context.scene.objects),
    'collections': [c.name for c in bpy.data.collections],
    'sample_objs': [o.name for o in bpy.context.scene.objects[:15]]
}

__result__ = stats
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Scene status:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
