import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

y_boundary = -536.0
stone_types = ['stone', 'granite', 'diorite', 'andesite', 'deepslate']

print(f"--- DELETING FLAT OUTER CUT WALL ALONG Y <= {y_boundary} ---")

purged_faces = 0

for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue
    
    is_stone = any(k in obj.name.lower() for k in stone_types)
    if not is_stone:
        continue

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = obj.matrix_world
    del_faces = []
    
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        # Delete only the flat stone faces on this perimeter border wall line
        if c.y <= y_boundary:
            del_faces.append(f)
            purged_faces += 1
            
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        bm.to_mesh(obj.data)
        obj.data.update()
    bm.free()

remaining_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Outer perimeter stone cut wall line removed successfully!',
    'purged_wall_faces': purged_faces,
    'remaining_faces': remaining_faces
}
`;

async function main() {
    console.log('Removing outer perimeter cut wall line in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
