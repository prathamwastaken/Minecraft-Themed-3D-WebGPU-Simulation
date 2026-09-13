import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-955.4392, 51.4783, 63.0019))
p2 = mathutils.Vector((-928.8326, -134.0648, 65.0103))

dx = p2.x - p1.x
dy = p2.y - p1.y

print("--- PRUNING RIGHT SIDE OF LINE P1 -> P2 ---")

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
        c = mw @ f.calc_center_median()
        cross = dx * (c.y - p1.y) - dy * (c.x - p1.x)
        # Delete right side of directed line P1 -> P2
        if cross < 0:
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
    'status': 'Line cut completed successfully!',
    'marker1': list(p1),
    'marker2': list(p2),
    'purged_outer_faces': purged_faces,
    'empty_objects_removed': len(empty_objs),
    'remaining_faces': remaining_faces,
    'remaining_mesh_objects': remaining_objs
}
`;

async function main() {
    console.log('Executing line cut on PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Cut Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
