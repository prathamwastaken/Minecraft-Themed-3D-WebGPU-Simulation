import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

# Check wm.obj_import parameters and import clean_master_landscape.obj properly
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

extracted_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\clean_master_landscape.obj"

# In Blender 4/5 wm.obj_import:
# use_split_objects=True, use_split_groups=True
bpy.ops.wm.obj_import(
    filepath=extracted_path,
    use_split_objects=True,
    use_split_groups=True
)

objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_faces = sum(len(o.data.polygons) for o in objs)

__result__ = {
    'total_imported_objects': len(objs),
    'total_imported_faces': total_faces,
    'objects_sample': [{
        'name': o.name,
        'faces': len(o.data.polygons),
        'min_x': round(min((o.matrix_world @ v.co).x for v in o.data.vertices), 1) if o.data.vertices else None,
        'max_x': round(max((o.matrix_world @ v.co).x for v in o.data.vertices), 1) if o.data.vertices else None,
    } for o in objs[:15]]
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
