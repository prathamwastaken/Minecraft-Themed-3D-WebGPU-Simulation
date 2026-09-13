import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

cursor = mathutils.Vector((-626.0, -403.75, 41.67))

nearby = []
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        mw = o.matrix_world
        near_verts = [mw @ v.co for v in o.data.vertices if (mw @ v.co - cursor).length <= 50]
        if near_verts:
            nearby.append({
                'name': o.name,
                'verts': len(near_verts),
                'min_x': round(min(v.x for v in near_verts), 1),
                'max_x': round(max(v.x for v in near_verts), 1),
                'min_y': round(min(v.y for v in near_verts), 1),
                'max_y': round(max(v.y for v in near_verts), 1),
                'min_z': round(min(v.z for v in near_verts), 1),
                'max_z': round(max(v.z for v in near_verts), 1),
            })

__result__ = {
    'marker': [-626.0, -403.75, 41.67],
    'nearby_objects': nearby
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
