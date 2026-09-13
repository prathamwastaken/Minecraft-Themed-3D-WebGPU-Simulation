import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-943.4319, -7.9494, 7.9638))
p2 = mathutils.Vector((-960.5342, 91.9109, 53.8470))

min_x = min(p1.x, p2.x) - 5.0
max_x = max(p1.x, p2.x) + 5.0
min_y = min(p1.y, p2.y) - 5.0
max_y = max(p1.y, p2.y) + 5.0
min_z = -5.0
max_z = 66.0

print("--- PURGING UNDERGROUND CAVE INTERIOR GEOMETRY ---")

purged_faces = 0
empty_objs = []

for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue
    # Preserve surface grass
    if 'Grass_Block' in obj.name:
        continue

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = obj.matrix_world
    del_faces = []
    
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        if (min_x <= c.x <= max_x) and (min_y <= c.y <= max_y) and (min_z <= c.z <= max_z):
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
    'status': 'Underground cave elements purged successfully!',
    'purged_cave_faces': purged_faces,
    'empty_objects_removed': len(empty_objs),
    'remaining_faces': remaining_faces,
    'remaining_mesh_objects': remaining_objs
}
`;

async function main() {
    console.log('Executing underground cave interior purge on PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Purge Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
