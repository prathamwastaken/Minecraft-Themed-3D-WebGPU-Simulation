import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils
import gc

cam = bpy.data.objects.get('Camera')
if not cam:
    raise Exception("Camera object not found!")

cam_loc = cam.location.copy()

min_x = -197.13
max_x = -6.68
min_y = -604.09
max_y = 521.82

mid_x = (min_x + max_x) / 2.0

grid_boxes = [
    {'name': 'North Box 1 (West: X in [-197.1, -101.9], Y in [0, 521.8])', 'min_x': min_x, 'max_x': mid_x, 'min_y': 0.0, 'max_y': max_y},
    {'name': 'North Box 2 (East: X in [-101.9, -6.7], Y in [0, 521.8])', 'min_x': mid_x, 'max_x': max_x, 'min_y': 0.0, 'max_y': max_y},
    {'name': 'South Box 1 (West: X in [-197.1, -101.9], Y in [-604.1, 0])', 'min_x': min_x, 'max_x': mid_x, 'min_y': min_y, 'max_y': 0.0},
    {'name': 'South Box 2 (East: X in [-101.9, -6.7], Y in [-604.1, 0])', 'min_x': mid_x, 'max_x': max_x, 'min_y': min_y, 'max_y': 0.0},
]

# Explicitly PROTECT WATER and Campfire/Camera/Cherry Leaves
protected_names = {'campfire', 'camera', 'cherry_leaves', 'water', 'stationary_water', 'flowing_water'}
solid_terrain_names = {'grass_block', 'dirt', 'stone', 'sand', 'gravel', 'terracotta', 'andesite', 'diorite', 'granite'}

# 1. Build local surface heightmap across the sector
height_grid = {}
for obj in bpy.context.scene.objects:
    if obj.type != 'MESH':
        continue
    if not any(stn in obj.name.lower() for stn in solid_terrain_names):
        continue
        
    mw = obj.matrix_world
    obj_xs = [ (mw @ mathutils.Vector(b)).x for b in obj.bound_box ]
    obj_ys = [ (mw @ mathutils.Vector(b)).y for b in obj.bound_box ]
    if max(obj_xs) < min_x - 3 or min(obj_xs) > max_x + 3:
        continue
    if max(obj_ys) < min_y - 3 or min(obj_ys) > max_y + 3:
        continue
        
    for f in obj.data.polygons:
        wc = mw @ f.center
        if min_x - 3 <= wc.x <= max_x + 3 and min_y - 3 <= wc.y <= max_y + 3:
            gx = int(round(wc.x))
            gy = int(round(wc.y))
            key = (gx, gy)
            if key not in height_grid or wc.z > height_grid[key]:
                height_grid[key] = wc.z

# 2. Process ONE box at a time
box_results = []
total_all_deleted = 0

for box in grid_boxes:
    b_min_x, b_max_x = box['min_x'], box['max_x']
    b_min_y, b_max_y = box['min_y'], box['max_y']
    b_deleted = 0
    b_stats = {}
    
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        # Water is 100% protected
        if any(pn in obj.name.lower() for pn in protected_names):
            continue
            
        mesh = obj.data
        if len(mesh.polygons) == 0:
            continue
            
        mw = obj.matrix_world
        rot_mat = mw.to_3x3()
        
        # Bounding box test
        obj_xs = [ (mw @ mathutils.Vector(b)).x for b in obj.bound_box ]
        obj_ys = [ (mw @ mathutils.Vector(b)).y for b in obj.bound_box ]
        if max(obj_xs) < b_min_x or min(obj_xs) > b_max_x:
            continue
        if max(obj_ys) < b_min_y or min(obj_ys) > b_max_y:
            continue
            
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bm.faces.ensure_lookup_table()
        
        is_solid = any(stn in obj.name.lower() for stn in solid_terrain_names)
        
        faces_to_delete = []
        for f in bm.faces:
            wc = mw @ f.calc_center_median()
            if b_min_x <= wc.x <= b_max_x and b_min_y <= wc.y <= b_max_y:
                wn = (rot_mat @ f.normal).normalized()
                
                # 1. Purge bottom faces
                if wn.z < -0.7:
                    faces_to_delete.append(f)
                    continue
                    
                # 2. Away-facing / backfaces relative to camera
                vec_to_cam = wc - cam_loc
                dir_to_face = vec_to_cam.normalized()
                if dir_to_face.dot(wn) > 0.15:
                    faces_to_delete.append(f)
                    continue
                    
                # 3. Deep underground cave purge (including blocks deep under riverbed > 2.5 buffer)
                if is_solid:
                    gx = int(round(wc.x))
                    gy = int(round(wc.y))
                    top_z = height_grid.get((gx, gy), wc.z)
                    if (top_z - wc.z) > 2.5:
                        faces_to_delete.append(f)
                        
        count = len(faces_to_delete)
        if count > 0:
            bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
            loose = [v for v in bm.verts if not v.link_faces]
            bmesh.ops.delete(bm, geom=loose, context='VERTS')
            
            bm.to_mesh(mesh)
            mesh.update()
            
            b_deleted += count
            b_stats[obj.name] = count
            
        bm.free()
        
    gc.collect()
    total_all_deleted += b_deleted
    box_results.append({
        'box': box['name'],
        'bounds': {'x': [round(b_min_x, 1), round(b_max_x, 1)], 'y': [round(b_min_y, 1), round(b_max_y, 1)]},
        'faces_deleted': b_deleted,
        'top_cleaned': dict(sorted(b_stats.items(), key=lambda x: x[1], reverse=True)[:5])
    })

all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_scene_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'status': 'Near-valley band culling complete with water 100% preserved',
    'total_faces_deleted': total_all_deleted,
    'total_scene_faces_remaining': total_scene_faces,
    'boxes': box_results
}
`;

async function main() {
    console.log('Running near-valley band culling in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 180000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
