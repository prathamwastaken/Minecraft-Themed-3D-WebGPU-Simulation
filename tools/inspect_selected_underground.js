import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

selected = bpy.context.selected_objects
res = []
for o in selected:
    if o.type == 'MESH':
        mw = o.matrix_world
        verts = [mw @ v.co for v in o.data.vertices]
        if verts:
            res.append({
                'name': o.name,
                'faces': len(o.data.polygons),
                'min_x': round(min(v.x for v in verts), 2),
                'max_x': round(max(v.x for v in verts), 2),
                'min_y': round(min(v.y for v in verts), 2),
                'max_y': round(max(v.y for v in verts), 2),
                'min_z': round(min(v.z for v in verts), 2),
                'max_z': round(max(v.z for v in verts), 2),
            })

# Also find all objects within the box bounded by X in [-550, -320] and Y in [-550, -350]
all_in_area = []
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        mw = o.matrix_world
        verts = [mw @ v.co for v in o.data.vertices]
        if verts:
            min_x = min(v.x for v in verts)
            max_x = max(v.x for v in verts)
            min_y = min(v.y for v in verts)
            max_y = max(v.y for v in verts)
            if max_x >= -550 and min_x <= -320 and max_y >= -550 and min_y <= -350:
                all_in_area.append({
                    'name': o.name,
                    'faces': len(o.data.polygons),
                    'min_z': round(min(v.z for v in verts), 2),
                    'max_z': round(max(v.z for v in verts), 2)
                })

__result__ = {
    'selected': res,
    'all_in_area': all_in_area
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
