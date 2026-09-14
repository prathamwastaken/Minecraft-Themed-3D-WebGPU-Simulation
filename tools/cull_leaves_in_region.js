import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

cam = bpy.data.objects.get('Camera')
if not cam:
    raise Exception("Camera object not found!")

cam_loc = cam.location.copy()

p1 = (630.05, 71.77)
p2 = (70.59, -198.39)

min_x = min(p1[0], p2[0])
max_x = max(p1[0], p2[0])
min_y = min(p1[1], p2[1])
max_y = max(p1[1], p2[1])

print(f"Culling tree leaves (all heights) in: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}]")

leaf_objs = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and 'leaves' in o.name.lower() and 'cherry' not in o.name.lower()
]

deleted_per_object = {}
total_faces_deleted = 0

for obj in leaf_objs:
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
    'status': 'Leaf visibility cull complete across all heights',
    'region_bounds': {
        'x': [round(min_x, 2), round(max_x, 2)],
        'y': [round(min_y, 2), round(max_y, 2)],
        'z': 'unlimited'
    },
    'total_leaf_faces_deleted': total_faces_deleted,
    'affected_leaves': deleted_per_object
}
`;

async function main() {
    console.log('Culling leaves in region across all heights in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
