import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = (-950.68, 96.61, 64.00)
p2 = (-907.01, 51.48, 7.22)

min_x = min(p1[0], p2[0])
max_x = max(p1[0], p2[0])
min_y = min(p1[1], p2[1])
max_y = max(p1[1], p2[1])
min_z = min(p1[2], p2[2])
max_z = max(p1[2], p2[2])

print(f"Purging box: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}], Z=[{min_z}, {max_z}]")

deleted_per_object = {}
total_faces_deleted = 0

for obj in bpy.context.scene.objects:
    if obj.type != 'MESH':
        continue
    if 'camera' in obj.name.lower() or 'campfire' in obj.name.lower():
        continue
        
    mesh = obj.data
    if len(mesh.polygons) == 0:
        continue
        
    mw = obj.matrix_world
    
    # Check if object bounding box intersects box
    obj_xs = [ (mw @ mathutils.Vector(b)).x for b in obj.bound_box ]
    obj_ys = [ (mw @ mathutils.Vector(b)).y for b in obj.bound_box ]
    obj_zs = [ (mw @ mathutils.Vector(b)).z for b in obj.bound_box ]
    
    if max(obj_xs) < min_x or min(obj_xs) > max_x:
        continue
    if max(obj_ys) < min_y or min(obj_ys) > max_y:
        continue
    if max(obj_zs) < min_z or min(obj_zs) > max_z:
        continue
        
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y and min_z <= wc.z <= max_z:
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
    'status': 'Box region deleted successfully',
    'box_bounds': {
        'x': [round(min_x, 2), round(max_x, 2)],
        'y': [round(min_y, 2), round(max_y, 2)],
        'z': [round(min_z, 2), round(max_z, 2)]
    },
    'total_faces_deleted': total_faces_deleted,
    'affected_objects': deleted_per_object
}
`;

async function main() {
    console.log('Deleting box region in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
