import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
__result__ = {
    'status': 'PC Blender Connected!',
    'blender_version': bpy.app.version_string,
    'scene_objects': [o.name for o in bpy.context.scene.objects]
}
`;

async function main() {
    console.log('Connecting to PC Blender on 127.0.0.1:9876...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
