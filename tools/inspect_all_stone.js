import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

stone_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and 'stone' in o.name.lower()]
stone_data = []

for o in stone_objs:
    mw = o.matrix_world
    verts = [mw @ v.co for v in o.data.vertices]
    if verts:
        stone_data.append({
            'name': o.name,
            'faces': len(o.data.polygons),
            'min_x': min(v.x for v in verts),
            'max_x': max(v.x for v in verts),
            'min_y': min(v.y for v in verts),
            'max_y': max(v.y for v in verts),
            'min_z': min(v.z for v in verts),
            'max_z': max(v.z for v in verts),
        })

__result__ = {
    'total_stone_objects': len(stone_data),
    'total_stone_faces': sum(s['faces'] for s in stone_data),
    'stone_objects': stone_data
}
`;

async function main() {
    console.log('Inspecting all remaining stone in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Remaining Stone:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
