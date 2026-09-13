import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

obj = bpy.data.objects.get('extracted_gap_slice')
info = {}
if obj:
    mw = obj.matrix_world
    verts = [mw @ v.co for v in obj.data.vertices]
    info = {
        'name': obj.name,
        'hide_viewport': obj.hide_viewport,
        'hide_get': obj.hide_get(),
        'users_collection': [c.name for c in obj.users_collection],
        'faces': len(obj.data.polygons),
        'verts': len(verts),
        'min_x': round(min(v.x for v in verts), 1) if verts else None,
        'max_x': round(max(v.x for v in verts), 1) if verts else None,
        'min_y': round(min(v.y for v in verts), 1) if verts else None,
        'max_y': round(max(v.y for v in verts), 1) if verts else None,
        'min_z': round(min(v.z for v in verts), 1) if verts else None,
        'max_z': round(max(v.z for v in verts), 1) if verts else None,
    }

# Also let's check cliff ledge X bounds and valley X bounds
cliff_x = []
valley_x = []

for o in bpy.context.scene.objects:
    if o.type == 'MESH' and o.name != 'extracted_gap_slice':
        mw = o.matrix_world
        for v in o.data.vertices:
            wx = (mw @ v.co).x
            if wx < -920:
                cliff_x.append(wx)
            elif wx > -860:
                valley_x.append(wx)

__result__ = {
    'extracted_gap_slice_obj': info,
    'cliff_bounds_x': [min(cliff_x), max(cliff_x)] if cliff_x else None,
    'valley_bounds_x': [min(valley_x), max(valley_x)] if valley_x else None,
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
