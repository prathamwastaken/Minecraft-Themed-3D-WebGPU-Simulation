import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import gc

empty_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and len(o.data.polygons) == 0 and o.name not in ['Camera', 'Light', 'Campfire__4', 'Campfire__4.001']
]

deleted_names = []
for o in empty_objs:
    name = o.name
    mesh_data = o.data
    bpy.data.objects.remove(o, do_unlink=True)
    if mesh_data and mesh_data.users == 0:
        bpy.data.meshes.remove(mesh_data)
    deleted_names.append(name)

gc.collect()

# Remaining active objects
remaining = [(o.name, len(o.data.polygons)) for o in bpy.context.scene.objects if o.type == 'MESH']
remaining.sort(key=lambda x: x[0].lower())

__result__ = {
    'total_removed_from_outliner': len(deleted_names),
    'deleted_names': deleted_names,
    'total_remaining_objects': len(remaining),
    'remaining_objects': remaining
}
`;

async function main() {
    console.log("Removing all 0-polygon empty object containers from Blender Outliner...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
