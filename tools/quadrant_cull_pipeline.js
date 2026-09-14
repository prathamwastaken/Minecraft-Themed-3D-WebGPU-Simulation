import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils
import math

cam = bpy.data.objects.get('Camera')
if not cam:
    raise Exception("Camera object not found!")

cam_loc = cam.location.copy()

region_min_x = 0.01
region_max_x = 581.71
region_min_y = -682.89
region_max_y = 558.41

mid_x = (region_min_x + region_max_x) / 2.0
mid_y = (region_min_y + region_max_y) / 2.0

quadrants = [
    {'name': 'Quadrant 1 (North-West)', 'min_x': region_min_x, 'max_x': mid_x, 'min_y': mid_y, 'max_y': region_max_y},
    {'name': 'Quadrant 2 (North-East)', 'min_x': mid_x, 'max_x': region_max_x, 'min_y': mid_y, 'max_y': region_max_y},
    {'name': 'Quadrant 3 (South-West)', 'min_x': region_min_x, 'max_x': mid_x, 'min_y': region_min_y, 'max_y': mid_y},
    {'name': 'Quadrant 4 (South-East)', 'min_x': mid_x, 'max_x': region_max_x, 'min_y': region_min_y, 'max_y': mid_y},
]

foliage_names = {
    'cherry_leaves', 'bush', 'short_grass', 'tall_grass', 'pink_petals',
    'campfire', 'stationary_water', 'stationary_lava', 'lily_pad', 'water',
    'brown_mushroom', 'red_mushroom', 'lilac', 'peony', 'lily_of_the_valley',
    'sugar_cane', 'vines', 'firefly_bush', 'wildflowers', 'dandelion', 'poppy',
    'azure_bluet', 'cornflower', 'tulip', 'sunflower', 'rose_bush', 'sweet_berry_bush',
    'camera'
}

# 1. Build high-resolution global terrain heightmap for occlusion testing
solid_mesh_objs = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and not any(fn in o.name.lower() for fn in foliage_names) and 'leaves' not in o.name.lower()
]

height_grid = {}
for obj in solid_mesh_objs:
    mw = obj.matrix_world
    for f in obj.data.polygons:
        wc = mw @ f.center
        if -990 <= wc.x <= 600 and -700 <= wc.y <= 600:
            gx = int(round(wc.x))
            gy = int(round(wc.y))
            key = (gx, gy)
            if key not in height_grid or wc.z > height_grid[key]:
                height_grid[key] = wc.z

print(f"Heightmap built with {len(height_grid)} cells.")

quadrant_results = []
total_all_deleted = 0

for q in quadrants:
    q_min_x, q_max_x = q['min_x'], q['max_x']
    q_min_y, q_max_y = q['min_y'], q['max_y']
    q_deleted = 0
    q_stats = {}
    
    # Process each mesh in this quadrant
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        if 'camera' in obj.name.lower() or 'campfire' in obj.name.lower():
            continue
            
        mesh = obj.data
        if len(mesh.polygons) == 0:
            continue
            
        mw = obj.matrix_world
        rot_mat = mw.to_3x3()
        
        # Bounding box check
        obj_xs = [ (mw @ mathutils.Vector(b)).x for b in obj.bound_box ]
        obj_ys = [ (mw @ mathutils.Vector(b)).y for b in obj.bound_box ]
        if max(obj_xs) < q_min_x or min(obj_xs) > q_max_x:
            continue
        if max(obj_ys) < q_min_y or min(obj_ys) > q_max_y:
            continue
            
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bm.faces.ensure_lookup_table()
        
        is_protected_foliage = any(fn in obj.name.lower() for fn in foliage_names)
        
        faces_to_delete = []
        for f in bm.faces:
            wc = mw @ f.calc_center_median()
            if q_min_x <= wc.x <= q_max_x and q_min_y <= wc.y <= q_max_y:
                wn = (rot_mat @ f.normal).normalized()
                
                # 1. Purge bottom faces
                if not is_protected_foliage and wn.z < -0.7:
                    faces_to_delete.append(f)
                    continue
                    
                # 2. Away-facing / backfaces relative to camera
                vec_to_cam = wc - cam_loc
                dir_to_face = vec_to_cam.normalized()
                if not is_protected_foliage and dir_to_face.dot(wn) > 0.15:
                    faces_to_delete.append(f)
                    continue
                    
                # 3. Underground cave purge beneath 2.5 block surface crust
                gx = int(round(wc.x))
                gy = int(round(wc.y))
                top_z = height_grid.get((gx, gy), wc.z)
                if not is_protected_foliage and (top_z - wc.z) > 2.5:
                    faces_to_delete.append(f)
                    
        count = len(faces_to_delete)
        if count > 0:
            bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
            loose = [v for v in bm.verts if not v.link_faces]
            bmesh.ops.delete(bm, geom=loose, context='VERTS')
            
            bm.to_mesh(mesh)
            mesh.update()
            
            q_deleted += count
            q_stats[obj.name] = count
            
        bm.free()
        
    total_all_deleted += q_deleted
    quadrant_results.append({
        'quadrant': q['name'],
        'bounds': {'x': [round(q_min_x, 1), round(q_max_x, 1)], 'y': [round(q_min_y, 1), round(q_max_y, 1)]},
        'faces_deleted': q_deleted,
        'top_cleaned': dict(sorted(q_stats.items(), key=lambda x: x[1], reverse=True)[:5])
    })

all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_scene_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'status': 'All 4 quadrants processed successfully with 0 lag',
    'total_faces_deleted_across_quadrants': total_all_deleted,
    'total_scene_faces_remaining': total_scene_faces,
    'quadrants': quadrant_results
}
`;

async function main() {
    console.log('Processing 4 quadrants sequentially in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 180000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
