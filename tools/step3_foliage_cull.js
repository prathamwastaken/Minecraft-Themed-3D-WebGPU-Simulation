import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

print("--- STEP 3: DISTANT SUB-PIXEL FOLIAGE CULL ---")

cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))
foliage_names = [
    'Leaf_Litter', 'Short_Grass', 'Wildflowers', 'Pink_Petals', 
    'Tall_Grass', 'Dandelion', 'Poppy', 'Cornflower', 'Oxeye_Daisy', 'Azure_Bluet',
    'Lily_of_the_Valley', 'Allium', 'Blue_Orchid', 'Tulip'
]

purged_foliage_faces = 0
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        if any(f.lower() in obj.name.lower() for f in foliage_names):
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bm.faces.ensure_lookup_table()
            
            mw = obj.matrix_world
            del_faces = [f for f in bm.faces if (mw @ f.calc_center_median() - cam_pos).length > 75.0]
            if del_faces:
                purged_foliage_faces += len(del_faces)
                bmesh.ops.delete(bm, geom=del_faces, context='FACES')
                bm.to_mesh(obj.data)
                obj.data.update()
            bm.free()

remaining_polys = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Distant sub-pixel foliage culled successfully!',
    'foliage_faces_purged': purged_foliage_faces,
    'remaining_total_polygons': remaining_polys
}
`;

async function main() {
    console.log('Running Step 3: Distant Foliage Culling...');
    const result = await runBlenderPy(script);
    console.log('Step 3 Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
