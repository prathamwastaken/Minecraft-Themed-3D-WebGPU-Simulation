import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

x_start = -945.488
x_end = -862.0546

print(f"--- DELETING SLICE IN BETWEEN X = {x_start:.2f} AND X = {x_end:.2f} ---")

purged_faces = 0
empty_objs = []

for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = obj.matrix_world
    del_faces = []
    
    for f in bm.faces:
        c_x = (mw @ f.calc_center_median()).x
        if x_start <= c_x <= x_end:
            del_faces.append(f)
            purged_faces += 1
            
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        bm.to_mesh(obj.data)
        obj.data.update()
    bm.free()
    
    if len(obj.data.polygons) == 0:
        empty_objs.append(obj.name)
        bpy.data.objects.remove(obj, do_unlink=True)

remaining_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
remaining_objs = sum(1 for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': f'Slice from X = {x_start:.2f} to X = {x_end:.2f} removed successfully!',
    'purged_faces_in_slice': purged_faces,
    'empty_objects_removed': len(empty_objs),
    'remaining_faces': remaining_faces,
    'remaining_mesh_objects': remaining_objs
}
`;

async function main() {
    console.log('Executing slice removal on PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Slice Removal Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
