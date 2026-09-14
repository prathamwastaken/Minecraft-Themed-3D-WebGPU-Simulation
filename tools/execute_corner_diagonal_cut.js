import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import gc

p1 = (-753.16, 544.13)
p2 = (-945.80, 348.77)

dx = p2[0] - p1[0]
dy = p2[1] - p1[1]

def is_in_corner(x, y):
    val = dx * (y - p1[1]) - dy * (x - p1[0])
    return val < 0

target_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and len(o.data.polygons) > 0 and o.name not in ['Camera', 'Light', 'Campfire__4', 'Campfire__4.001']
]

results = {}
total_deleted = 0

for obj in target_objs:
    mesh = obj.data
    mw = obj.matrix_world
    
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        if is_in_corner(wc.x, wc.y):
            faces_to_delete.append(f)
            
    if faces_to_delete:
        count = len(faces_to_delete)
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES_ONLY')
        
        orphans = [v for v in bm.verts if len(v.link_faces) == 0]
        if orphans:
            bmesh.ops.delete(bm, geom=orphans, context='VERTS')
            
        bm.to_mesh(mesh)
        mesh.update()
        results[obj.name] = { 'deleted': count, 'remaining': len(mesh.polygons) }
        total_deleted += count
    else:
        results[obj.name] = { 'deleted': 0, 'remaining': len(mesh.polygons) }
        
    bm.free()

gc.collect()

total_scene_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
total_scene_verts = sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'results': results,
    'total_deleted': total_deleted,
    'total_scene_faces': total_scene_faces,
    'total_scene_verts': total_scene_verts
}
`;

async function main() {
    console.log("Executing corner diagonal cut between Marker 1 and Marker 2...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
