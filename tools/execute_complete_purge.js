import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

cam_loc = mathutils.Vector((-960.46, 76.56, 77.62))

foliage_names = {
    'Cherry_Leaves', 'Oak_Leaves', 'Birch_Leaves', 'Dark_Oak_Leaves', 
    'Bush', 'Short_Grass', 'Tall_Seagrass', 'Seagrass', 'Pink_Petals', 
    'Campfire__4.001', 'Campfire__4', 'Stationary_Water', 'Stationary_Lava', 'Lily_Pad',
    'Brown_Mushroom', 'Red_Mushroom', 'Lilac', 'Peony', 'Lily_of_the_Valley',
    'Sugar_Cane', 'Vines', 'Firefly_Bush'
}

solid_mesh_objs = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and not any(fn.lower() in o.name.lower() for fn in foliage_names)
]

# 1. Build global top-surface heightmap across all solid terrain
height_grid = {}
for obj in solid_mesh_objs:
    mw = obj.matrix_world
    for f in obj.data.polygons:
        wc = mw @ f.center
        gx = round(wc.x)
        gy = round(wc.y)
        key = (gx, gy)
        if key not in height_grid or wc.z > height_grid[key]:
            height_grid[key] = wc.z

# 2. Cull underground and non-visible faces in Edit Mode with bmesh
cull_stats = {}
total_deleted = 0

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
        gx = round(wc.x)
        gy = round(wc.y)
        
        # Rule 1: Bottom face (pointing down into the ground/void)
        if wn.z < -0.7:
            faces_to_delete.append(f)
            continue
            
        # Rule 2: Underground / cave interior (solid ceiling at least 3m above)
        top_z = height_grid.get((gx, gy), wc.z)
        local_top_z = top_z
        for dx in [-1, 0, 1]:
            for dy in [-1, 0, 1]:
                n_top = height_grid.get((gx + dx, gy + dy))
                if n_top is not None and n_top > local_top_z:
                    local_top_z = n_top
                    
        if (local_top_z - wc.z) >= 3.0 and wc.z < 65.0:
            faces_to_delete.append(f)
            continue
            
        # Rule 3: Facing significantly away from Steve's camera on distant hills
        to_face = (wc - cam_loc).normalized()
        dist = (wc - cam_loc).length
        if dist > 25.0 and to_face.dot(wn) > 0.38:
            faces_to_delete.append(f)
            continue
            
    count = len(faces_to_delete)
    if count > 0:
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
        # Remove loose vertices
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        
    bmesh.update_edit_mesh(obj.data)
    bpy.ops.object.mode_set(mode='OBJECT')
    
    total_deleted += count
    cull_stats[obj.name] = {
        'deleted': count,
        'remaining': len(obj.data.polygons)
    }

# Total remaining scene faces
all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
final_scene_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'total_deleted_faces': total_deleted,
    'final_scene_faces': final_scene_faces,
    'top_cleaned_objects': dict(sorted(cull_stats.items(), key=lambda item: item[1]['deleted'], reverse=True)[:10])
}
`;

async function main() {
    console.log('Executing complete underground & camera visibility purge in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 300000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
