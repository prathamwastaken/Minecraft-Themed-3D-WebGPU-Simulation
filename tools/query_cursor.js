import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
cursor_loc = list(bpy.context.scene.cursor.location)
active_obj = bpy.context.active_object.name if bpy.context.active_object else None
selected_objs = [o.name for o in bpy.context.selected_objects]

__result__ = {
    'cursor_location': cursor_loc,
    'active_object': active_obj,
    'selected_objects': selected_objs
}
`;

async function main() {
    console.log('Querying 3D Cursor from Blender...');
    // Try PC first (127.0.0.1) then phone (192.168.0.67)
    try {
        const resPC = await runBlenderPy(script, '127.0.0.1', 9876, 5000);
        console.log('From PC Blender:', JSON.stringify(resPC, null, 2));
    } catch (e) {
        console.log('PC failed, trying phone...');
        const resPhone = await runBlenderPy(script, '192.168.0.67', 9876, 5000);
        console.log('From Phone Blender:', JSON.stringify(resPhone, null, 2));
    }
}

main().catch(console.error);
