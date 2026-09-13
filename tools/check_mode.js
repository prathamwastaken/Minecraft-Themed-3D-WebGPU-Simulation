import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

mode = bpy.context.mode
active = bpy.context.active_object.name if bpy.context.active_object else None
selected = [o.name for o in bpy.context.selected_objects]

__result__ = {
    'mode': mode,
    'active_object': active,
    'selected_objects': selected,
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
