import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

objs = []
for o in bpy.data.objects:
    objs.append({
        "name": o.name,
        "type": o.type,
        "location": [round(c, 2) for c in o.location],
        "verts": len(o.data.vertices) if o.type == 'MESH' and o.data else 0,
        "polys": len(o.data.polygons) if o.type == 'MESH' and o.data else 0
    })

__result__ = {
    "cursor": [round(c, 2) for c in bpy.context.scene.cursor.location],
    "selected": [o.name for o in bpy.context.selected_objects],
    "active": bpy.context.active_object.name if bpy.context.active_object else None,
    "mode": bpy.context.mode,
    "objects": objs
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Scene objects and cursor:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
