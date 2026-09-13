import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))

foliage_names = ['Leaf_Litter', 'Short_Grass', 'Wildflowers', 'Pink_Petals', 'Tall_Grass', 'Dandelion', 'Poppy', 'Cornflower', 'Oxeye_Daisy', 'Azure_Bluet']

foliage_removed_faces = 0
# 1. Cull far 2D decorative foliage > 75m
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        is_foliage = any(f.lower() in obj.name.lower() for f in foliage_names)
        if is_foliage:
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bm.faces.ensure_lookup_table()
            
            mw = obj.matrix_world
            faces_to_del = []
            for face in bm.faces:
                # center of face in world coords
                center_world = mw @ face.calc_center_median()
                dist = (center_world - cam_pos).length
                if dist > 75.0:
                    faces_to_del.append(face)
            
            if faces_to_del:
                foliage_removed_faces += len(faces_to_del)
                bmesh.ops.delete(bm, geom=faces_to_del, context='FACES')
                bm.to_mesh(obj.data)
                obj.data.update()
            bm.free()

# 2. Count remaining faces
remaining_faces = sum(len(obj.data.polygons) for obj in bpy.context.scene.objects if obj.type == 'MESH')

__result__ = {
    'culled_distant_foliage_faces': foliage_removed_faces,
    'total_remaining_faces': remaining_faces
}
`;

async function main() {
    console.log('Running Step 1: Culling distant sub-pixel foliage (>75m)...');
    const result = await runBlenderPy(script);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
