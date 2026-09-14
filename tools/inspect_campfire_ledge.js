import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils

cursor_loc = list(bpy.context.scene.cursor.location)

# Check all campfire related objects
campfires = [o for o in bpy.context.scene.objects if 'campfire' in o.name.lower() or 'fire' in o.name.lower()]
camp_info = []
for c in campfires:
    if c.type == 'MESH':
        camp_info.append({
            'name': c.name,
            'polys': len(c.data.polygons),
            'verts': len(c.data.vertices),
            'loc': list(c.location)
        })

# Check what objects exist in the player ledge zone: X in [-970, -950], Y in [65, 85], Z in [65, 85]
ledge_objs = []
min_x, max_x = -970, -950
min_y, max_y = 65, 85
min_z, max_z = 65, 85

for o in bpy.context.scene.objects:
    if o.type == 'MESH' and len(o.data.polygons) > 0:
        mw = o.matrix_world
        # Check if any vert is in ledge zone
        in_ledge = False
        vert_count_in_ledge = 0
        for v in o.data.vertices:
            wc = mw @ v.co
            if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y and min_z <= wc.z <= max_z:
                in_ledge = True
                vert_count_in_ledge += 1
        if in_ledge:
            ledge_objs.append({
                'name': o.name,
                'verts_in_ledge': vert_count_in_ledge,
                'total_polys': len(o.data.polygons)
            })

__result__ = {
    'cursor_location': cursor_loc,
    'camp_info': camp_info,
    'ledge_objs': ledge_objs
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Player ledge and campfire status:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
