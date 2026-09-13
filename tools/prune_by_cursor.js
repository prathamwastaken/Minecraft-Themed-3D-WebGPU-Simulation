import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

MAX_X = -330.0  # Cursor max line for X
MIN_X = -963.0  # Behind Steve's back

print(f"--- PRUNING GEOMETRY (Keeping X between {MIN_X} and {MAX_X}) ---")

purged_faces = 0
purged_behind_faces = 0
empty_objects = []

for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or 'Camera' in obj.name or 'Light' in obj.name:
        continue
    if len(obj.data.polygons) == 0:
        continue

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = obj.matrix_world
    del_faces = []
    
    for f in bm.faces:
        center_x = (mw @ f.calc_center_median()).x
        if center_x > MAX_X:
            del_faces.append(f)
            purged_faces += 1
        elif center_x < MIN_X:
            del_faces.append(f)
            purged_behind_faces += 1
            
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        bm.to_mesh(obj.data)
        obj.data.update()
    bm.free()
    
    if len(obj.data.polygons) == 0:
        empty_objects.append(obj.name)
        bpy.data.objects.remove(obj, do_unlink=True)

remaining_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
remaining_objs = sum(1 for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': f'Pruned everything beyond X = {MAX_X:.1f} and behind Steve (X < {MIN_X:.1f})',
    'faces_beyond_max_x_removed': purged_faces,
    'faces_behind_steve_removed': purged_behind_faces,
    'empty_objects_removed': len(empty_objects),
    'remaining_faces': remaining_faces,
    'remaining_mesh_objects': remaining_objs
}
`;

async function main() {
    console.log('Running Prune by Cursor Boundary on PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Prune Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
