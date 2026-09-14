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

p1 = (637.27, 549.15)
p2 = (201.91, 102.51)

min_x = min(p1[0], p2[0])
max_x = max(p1[0], p2[0])
min_y = min(p1[1], p2[1])
max_y = max(p1[1], p2[1])

print(f"Executing comprehensive culling for EVERY block in: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}]")

protected_names = {
    'campfire', 'camera', 'cherry_leaves'
}

# 1. Build local terrain heightmap for underground culling
solid_terrain_names = {'grass_block', 'dirt', 'stone', 'sand', 'gravel', 'terracotta', 'andesite', 'diorite', 'granite'}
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

# 2. Process EVERY object in this region
deleted_per_object = {}
total_faces_deleted = 0

for obj in bpy.context.scene.objects:
    if obj.type != 'MESH':
        continue
    if any(pn in obj.name.lower() for pn in protected_names):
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
    
    is_solid_terrain = any(stn in obj.name.lower() for stn in solid_terrain_names)
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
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
                
            # 3. Underground cave purge (deeper than 2.5 blocks beneath top surface)
            if is_solid_terrain:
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
        
        total_faces_deleted += count
        deleted_per_object[obj.name] = {
            'deleted': count,
            'remaining': len(mesh.polygons)
        }
        
    bm.free()
    gc.collect()

all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_scene_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'status': 'Comprehensive culling for every block in region complete',
    'region_bounds': {
        'x': [round(min_x, 2), round(max_x, 2)],
        'y': [round(min_y, 2), round(max_y, 2)],
        'z': 'unlimited'
    },
    'total_faces_deleted': total_faces_deleted,
    'total_scene_faces_remaining': total_scene_faces,
    'affected_objects': dict(sorted(deleted_per_object.items(), key=lambda item: item[1]['deleted'], reverse=True)[:15])
}
`;

async function main() {
    console.log('Culling every block in region in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
