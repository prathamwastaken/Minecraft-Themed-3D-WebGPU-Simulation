import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import gc

# Delete all cherry leaves and logs in the canopy cluster around Y in [210, 250], X in [-960, -920]
leaves = bpy.data.objects.get("Cherry_Leaves")
logs = bpy.data.objects.get("Cherry_Log")

min_x, max_x = -960.0, -920.0
min_y, max_y = 210.0, 250.0

total_deleted = 0
results = {}

for obj in [leaves, logs]:
    if not obj or len(obj.data.polygons) == 0:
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
        results[obj.name] = count
        total_deleted += count
        
    bm.free()

gc.collect()

__result__ = {
    'results': results,
    'total_deleted': total_deleted,
    'remaining_cherry_leaves': len(leaves.data.polygons) if leaves else 0,
    'remaining_cherry_logs': len(logs.data.polygons) if logs else 0
}
`;

async function main() {
    console.log("Removing remaining cherry canopy around marker...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
