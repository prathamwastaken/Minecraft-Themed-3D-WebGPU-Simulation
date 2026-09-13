import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-866.0947, -295.4923, 1.9936))
p2 = mathutils.Vector((-508.1912, 297.8484, 10.1695))

min_x = min(p1.x, p2.x) - 5.0
max_x = max(p1.x, p2.x) + 5.0
min_y = min(p1.y, p2.y) - 5.0
max_y = max(p1.y, p2.y) + 5.0

print(f"--- PURGING UNDERGROUND STONE IN PLAINS REGION X:[{min_x:.1f}, {max_x:.1f}], Y:[{min_y:.1f}, {max_y:.1f}] ---")

stone_keywords = [
    'stone', 'granite', 'diorite', 'andesite', 'deepslate'
]

purged_faces = 0
empty_objs = []

for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue
    
    # Check if object name matches any stone type
    is_stone = any(k in obj.name.lower() for k in stone_keywords)
    if not is_stone:
        continue

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = obj.matrix_world
    del_faces = []
    
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        if (min_x <= c.x <= max_x) and (min_y <= c.y <= max_y):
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
    'status': 'Underground plains stone purged successfully!',
    'purged_stone_faces': purged_faces,
    'empty_objects_removed': len(empty_objs),
    'remaining_faces': remaining_faces,
    'remaining_mesh_objects': remaining_objs
}
`;

async function main() {
    console.log('Purging plains stone in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Purge Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
