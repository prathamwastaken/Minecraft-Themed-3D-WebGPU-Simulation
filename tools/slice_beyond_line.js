import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = (601.12, -538.00)
p2 = (595.41, 540.33)

print(f"Slicing beyond straight line: P1={p1} to P2={p2}")

# Function to get line_x for a given y
def get_line_x(y):
    t = (y - p1[1]) / (p2[1] - p1[1])
    return p1[0] + t * (p2[0] - p1[0])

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
    
    # Check if object has any parts with X > min(p1[0], p2[0]) - 5
    obj_xs = [ (mw @ mathutils.Vector(b)).x for b in obj.bound_box ]
    if max(obj_xs) < min(p1[0], p2[0]) - 5:
        continue
        
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        cutoff_x = get_line_x(wc.y)
        # Delete everything beyond the cut line (X > cutoff_x)
        if wc.x > cutoff_x:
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

all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_scene_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'status': 'Slice beyond straight line completed successfully',
    'line_p1': p1,
    'line_p2': p2,
    'side_removed': 'X > line_x(y) (Far horizon beyond X=600)',
    'total_faces_deleted': total_faces_deleted,
    'total_scene_faces_remaining': total_scene_faces,
    'top_cleaned': dict(sorted(deleted_per_object.items(), key=lambda item: item[1]['deleted'], reverse=True)[:15])
}
`;

async function main() {
    console.log('Slicing beyond line in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
