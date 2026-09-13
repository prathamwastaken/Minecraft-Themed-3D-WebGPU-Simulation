import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
__result__ = {
    'status': 'connected',
    'total_objects': len(bpy.context.scene.objects),
    'current_file': bpy.data.filepath
}
`;

async function main() {
    try {
        const result = await runBlenderPy(script, '127.0.0.1', 9876, 5000);
        console.log('Bridge Status:', JSON.stringify(result, null, 2));
    } catch (err) {
        console.log('Bridge connection failed:', err.message);
    }
}

main();
