import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

glass = bpy.data.objects.get("Glass")
glass_info = None
if glass:
    glass_info = {
        "location": list(glass.location),
        "polys": len(glass.data.polygons),
        "verts": len(glass.data.vertices)
    }

# Check all empties or newly created objects
all_objs = [(o.name, o.type, list(o.location)) for o in bpy.data.objects if o.type not in ['CAMERA', 'LIGHT'] and (o.type == 'EMPTY' or 'marker' in o.name.lower() or 'empty' in o.name.lower() or 'cube' in o.name.lower() or 'plane' in o.name.lower())]

__result__ = {
    "cursor": list(bpy.context.scene.cursor.location),
    "active_object": bpy.context.active_object.name if bpy.context.active_object else None,
    "selected_objects": [o.name for o in bpy.context.selected_objects],
    "glass_info": glass_info,
    "marker_objs": all_objs
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Details:", JSON.stringify(res, null, 2));
}
main();
