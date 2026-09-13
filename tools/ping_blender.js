import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
__result__ = {
    'status': 'alive',
    'active_objects': len(bpy.context.scene.objects)
}
`;

async function main() {
    const result = await runBlenderPy(script);
    console.log('Ping response:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
