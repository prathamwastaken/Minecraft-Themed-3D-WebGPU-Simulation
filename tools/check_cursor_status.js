import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

res = {
    "cursor": list(bpy.context.scene.cursor.location),
    "mode": bpy.context.mode,
    "active": bpy.context.active_object.name if bpy.context.active_object else None,
    "selected": [o.name for o in bpy.context.selected_objects],
}
import json
print("JSON_RES:" + json.dumps(res))
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Blender response:", res);
}
main();
