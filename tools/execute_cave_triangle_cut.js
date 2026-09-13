import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-945.9775, -8.5186, 9.9833))
p2 = mathutils.Vector((-949.9710, 33.5521, 47.2534))
p3 = mathutils.Vector((-946.0162, 61.8883, 0.7185))

def point_in_triangle_2d(py, pz, y1, z1, y2, z2, y3, z3):
    d1 = (py - y2) * (z1 - z2) - (y1 - y2) * (pz - z2)
    d2 = (py - y3) * (z2 - z3) - (y2 - y3) * (pz - z3)
    d3 = (py - y1) * (z3 - z1) - (y3 - y1) * (pz - z1)
    has_neg = (d1 < 0) or (d2 < 0) or (d3 < 0)
    has_pos = (d1 > 0) or (d2 > 0) or (d3 > 0)
    return not (has_neg and has_pos)

print("--- EXECUTING UNDERGROUND CAVE TRIANGLE CUT ---")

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
        if c.x <= -940.0 and c.z <= 50.0:
            if point_in_triangle_2d(c.y, c.z, p1.y, p1.z, p2.y, p2.z, p3.y, p3.z):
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
    'status': 'Underground cave triangle removed successfully!',
    'purged_cave_faces': purged_faces,
    'empty_objects_removed': len(empty_objs),
    'remaining_faces': remaining_faces,
    'remaining_mesh_objects': remaining_objs
}
`;

async function main() {
    console.log('Executing cave triangle cut on PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Cut Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
