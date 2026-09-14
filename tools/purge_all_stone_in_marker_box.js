import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import gc

min_x, max_x = -999.11, -943.33
min_y, max_y = 30.00, 87.72
min_z, max_z = -64.00, 55.00 # Up to height 55 (below player ledge Z >= 65)

print(f"Purging ALL stone materials in: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}], Z=[{min_z}, {max_z}]")

target_names = ["Stone", "Andesite", "Diorite", "Granite", "Sandstone", "Cobblestone", "Smooth_Stone"]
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
        # Strictly protect player ledge height
        if wc.z >= 65.0:
            continue
            
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y and min_z <= wc.z <= max_z:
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
    'box': { 'min_x': min_x, 'max_x': max_x, 'min_y': min_y, 'max_y': max_y, 'min_z': min_z, 'max_z': max_z },
    'results': results,
    'total_deleted': total_deleted,
    'total_scene_faces': total_scene_faces,
    'total_scene_verts': total_scene_verts
}
`;

async function main() {
    console.log("Purging all stone in marker region...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
