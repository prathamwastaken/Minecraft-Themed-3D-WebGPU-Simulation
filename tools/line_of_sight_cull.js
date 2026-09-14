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

p1 = (308.07, -546.51, 6.78)
p2 = (613.51, -229.38, 6.20)

min_x = min(p1[0], p2[0])
max_x = max(p1[0], p2[0])
min_y = min(p1[1], p2[1])
max_y = max(p1[1], p2[1])

print(f"Executing Visibility & Occlusion Cull in: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}]")

foliage_names = {
    'cherry_leaves', 'oak_leaves', 'birch_leaves', 'dark_oak_leaves', 'acacia_leaves',
    'bush', 'short_grass', 'tall_grass', 'tall_seagrass', 'seagrass', 'pink_petals',
    'campfire', 'stationary_water', 'stationary_lava', 'lily_pad', 'water',
    'brown_mushroom', 'red_mushroom', 'lilac', 'peony', 'lily_of_the_valley',
    'sugar_cane', 'vines', 'firefly_bush', 'wildflowers', 'dandelion', 'poppy',
    'azure_bluet', 'cornflower', 'tulip', 'sunflower', 'rose_bush', 'sweet_berry_bush',
    'camera'
}

solid_mesh_objs = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and not any(fn in o.name.lower() for fn in foliage_names)
]

# 1. Build high-resolution global terrain heightmap between camera and the region
height_grid = {}
for obj in solid_mesh_objs:
    mw = obj.matrix_world
    obj_xs = [ (mw @ mathutils.Vector(b)).x for b in obj.bound_box ]
    obj_ys = [ (mw @ mathutils.Vector(b)).y for b in obj.bound_box ]
    
    hull_min_x = min(cam_loc.x, min_x) - 5
    hull_max_x = max(cam_loc.x, max_x) + 5
    hull_min_y = min(cam_loc.y, min_y) - 5
    hull_max_y = max(cam_loc.y, max_y) + 5
    
    if max(obj_xs) < hull_min_x or min(obj_xs) > hull_max_x:
        continue
    if max(obj_ys) < hull_min_y or min(obj_ys) > hull_max_y:
        continue
        
    for f in obj.data.polygons:
        wc = mw @ f.center
        if hull_min_x <= wc.x <= hull_max_x and hull_min_y <= wc.y <= hull_max_y:
            gx = round(wc.x)
            gy = round(wc.y)
            key = (gx, gy)
            if key not in height_grid or wc.z > height_grid[key]:
                height_grid[key] = wc.z

print(f"Heightmap built with {len(height_grid)} samples.")

# 2. Raycast Line-of-Sight function from Camera to Target Point
def is_occluded_from_camera(target_pos):
    vec = target_pos - cam_loc
    dist_xy = math.hypot(vec.x, vec.y)
    if dist_xy < 3.0:
        return False
        
    steps = int(max(5, dist_xy / 1.5))
    for i in range(2, steps - 1):
        t = i / steps
        sample_x = cam_loc.x + t * vec.x
        sample_y = cam_loc.y + t * vec.y
        sample_z = cam_loc.z + t * vec.z
        
        gx = round(sample_x)
        gy = round(sample_y)
        
        top_h = height_grid.get((gx, gy))
        if top_h is not None:
            if top_h > sample_z + 0.8:
                return True
    return False

# 3. Process objects in the target region
deleted_per_object = {}
total_faces_deleted = 0
occluded_count = 0
backface_count = 0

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
    
    obj_xs = [ (mw @ mathutils.Vector(b)).x for b in obj.bound_box ]
    obj_ys = [ (mw @ mathutils.Vector(b)).y for b in obj.bound_box ]
    if max(obj_xs) < min_x or min(obj_xs) > max_x:
        continue
    if max(obj_ys) < min_y or min(obj_ys) > max_y:
        continue
        
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    is_foliage = any(fn in obj.name.lower() for fn in foliage_names)
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
            wn = (rot_mat @ f.normal).normalized()
            
            # 1. Bottom faces on solid blocks
            if not is_foliage and wn.z < -0.7:
                faces_to_delete.append(f)
                continue
                
            # 2. Backfaces pointing away from camera
            vec_to_cam = wc - cam_loc
            dir_to_face = vec_to_cam.normalized()
            if not is_foliage and dir_to_face.dot(wn) > 0.08:
                faces_to_delete.append(f)
                backface_count += 1
                continue
                
            # 3. Raycast Line-of-Sight occlusion test
            if is_occluded_from_camera(wc):
                faces_to_delete.append(f)
                occluded_count += 1
                
    count = len(faces_to_delete)
    if count > 0:
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        
        bm.to_mesh(mesh)
        mesh.update()
        
        total_faces_deleted += count
        deleted_per_object[obj.name] = {
            'deleted': count,
            'remaining': len(mesh.polygons)
        }
        
    bm.free()

__result__ = {
    'status': 'Line-of-Sight and Visibility Cull complete',
    'region_bounds': {
        'x': [round(min_x, 2), round(max_x, 2)],
        'y': [round(min_y, 2), round(max_y, 2)]
    },
    'total_faces_deleted': total_faces_deleted,
    'occluded_behind_terrain_count': occluded_count,
    'backfaces_count': backface_count,
    'affected_objects': dict(sorted(deleted_per_object.items(), key=lambda item: item[1]['deleted'], reverse=True)[:15])
}
`;

async function main() {
    console.log('Running Visibility and Line-of-Sight Cull in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
