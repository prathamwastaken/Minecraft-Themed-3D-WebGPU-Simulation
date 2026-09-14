import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import gc

# Ensure object mode before bmesh operations
if bpy.context.object and bpy.context.object.mode == 'EDIT':
    bpy.ops.object.mode_set(mode='OBJECT')

min_x, max_x = -985.0, -975.0
min_y, max_y = 90.0, 120.0

target_names = ["Stone", "Dirt", "Andesite", "Granite", "Diorite"]
results = {}
total_deleted = 0

for name in target_names:
    obj = bpy.data.objects.get(name)
    if not obj or obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue
        
    mesh = obj.data
    mw = obj.matrix_world
    
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
            faces_to_delete.append(f)
            
    if faces_to_delete:
        count = len(faces_to_delete)
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES_ONLY')
        
        orphans = [v for v in bm.verts if len(v.link_faces) == 0]
        if orphans:
            bmesh.ops.delete(bm, geom=orphans, context='VERTS')
            
        bm.to_mesh(mesh)
        mesh.update()
        results[name] = { 'deleted': count, 'remaining': len(mesh.polygons) }
        total_deleted += count
    else:
        results[name] = { 'deleted': 0, 'remaining': len(mesh.polygons) }
        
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
    console.log("Purging all slice line remnants at X in [-985, -975]...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
