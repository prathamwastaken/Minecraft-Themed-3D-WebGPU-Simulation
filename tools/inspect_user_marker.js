import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

glass = bpy.data.objects.get("Glass")
glass_verts = []
if glass and glass.type == 'MESH':
    glass_verts = [[round(c, 2) for c in v.co] for v in glass.data.vertices]

# Check if there are any objects with 'marker', 'cube', 'empty', 'test', 'line', 'guide' in name
markers = []
for o in bpy.data.objects:
    name_lower = o.name.lower()
    if any(k in name_lower for k in ['marker', 'empty', 'cube', 'plane', 'cylinder', 'sphere', 'cone', 'guide', 'line']):
        markers.append({
            "name": o.name,
            "type": o.type,
            "location": [round(c, 2) for c in o.location],
            "verts": len(o.data.vertices) if o.type == 'MESH' else 0
        })

# Check all selected objects and their modes
selected = [o.name for o in bpy.context.selected_objects]
active = bpy.context.active_object.name if bpy.context.active_object else None

# Check 3D cursor
cursor = [round(c, 2) for c in bpy.context.scene.cursor.location]

__result__ = {
    "cursor": cursor,
    "glass_verts": glass_verts,
    "markers": markers,
    "selected": selected,
    "active": active,
    "mode": bpy.context.mode
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Marker inspection result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
