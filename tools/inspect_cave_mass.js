import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

# Inspect the 4 selected objects
selected_names = [o.name for o in bpy.context.selected_objects]

# Check their face counts and positions
stone_objs = [bpy.data.objects.get(name) for name in ['Stone', 'Andesite.001', 'Diorite.001', 'Granite.001'] if bpy.data.objects.get(name)]

info = []
for o in stone_objs:
    mw = o.matrix_world
    verts = [mw @ v.co for v in o.data.vertices]
    info.append({
        'name': o.name,
        'faces': len(o.data.polygons),
        'min_x': round(min(v.x for v in verts), 1),
        'max_x': round(max(v.x for v in verts), 1),
        'min_y': round(min(v.y for v in verts), 1),
        'max_y': round(max(v.y for v in verts), 1),
        'min_z': round(min(v.z for v in verts), 1),
        'max_z': round(max(v.z for v in verts), 1),
    })

__result__ = {
    'selected_names': selected_names,
    'objects_info': info
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
