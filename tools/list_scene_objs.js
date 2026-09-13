import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
__result__ = {
    'objects': [obj.name for obj in bpy.context.scene.objects]
}
`;

async function main() {
    const result = await runBlenderPy(script);
    console.log('Scene objects:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
