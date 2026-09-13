import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

cam_loc = mathutils.Vector((-960.46, 76.56, 77.62))

# Foliage and transparent/delicate items to protect from backface culling
foliage_names = {
    'Cherry_Leaves', 'Oak_Leaves', 'Birch_Leaves', 'Dark_Oak_Leaves', 
    'Bush', 'Short_Grass', 'Tall_Seagrass', 'Seagrass', 'Pink_Petals', 
    'Campfire__4.001', 'Stationary_Water', 'Stationary_Lava', 'Lily_Pad',
    'Brown_Mushroom', 'Red_Mushroom', 'Lilac', 'Peony', 'Lily_of_the_Valley',
    'Sugar_Cane', 'Vines', 'Firefly_Bush'
}

solid_mesh_objs = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and not any(fn.lower() in o.name.lower() for fn in foliage_names)
]

cull_stats = {}
total_removed = 0

for obj in solid_mesh_objs:
    mw = obj.matrix_world
    rot_mat = mw.to_3x3()
    
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(obj.data)
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        wn = (rot_mat @ f.normal).normalized()
        
        # 1. Bottom faces (pointing down into ground) - never visible from above
        if wn.z < -0.7:
            faces_to_delete.append(f)
            continue
            
        # 2. Away-facing faces on distant terrain (facing significantly away from Steve)
        to_face = (wc - cam_loc).normalized()
        dist = (wc - cam_loc).length
        if dist > 25.0 and to_face.dot(wn) > 0.38:
            faces_to_delete.append(f)
            
    count = len(faces_to_delete)
    if count > 0:
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
        # Clean loose verts
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        
    bmesh.update_edit_mesh(obj.data)
    bpy.ops.object.mode_set(mode='OBJECT')
    
    total_removed += count
    cull_stats[obj.name] = {
        'removed': count,
        'remaining': len(obj.data.polygons)
    }

# Final scene count
all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
final_scene_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'total_removed': total_removed,
    'final_scene_faces': final_scene_faces,
    'top_cleaned_objects': dict(sorted(cull_stats.items(), key=lambda item: item[1]['removed'], reverse=True)[:10])
}
`;

async function main() {
    console.log('Executing smart camera & bottom face culling in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
