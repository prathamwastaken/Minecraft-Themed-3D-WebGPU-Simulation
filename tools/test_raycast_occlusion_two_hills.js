import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils
import bmesh
import gc
from mathutils.bvhtree import BVHTree

eye = mathutils.Vector((-963.0408935546875, 77.89613342285156, 78.49366760253906))

# Sector of the two distant hills
min_x, max_x = -480.0, -280.0
min_y, max_y = -620.0, -420.0

print(f"Analyzing hill sector: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}] from Viewport Eye {eye}")

# Build BVH tree of solid terrain
combined_bm = bmesh.new()
terrain_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and len(o.data.polygons) > 0 and o.name in ['Stone', 'Dirt', 'Grass_Block']
]

for o in terrain_objs:
    mw = o.matrix_world
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.transform(mw)
    # Append verts and faces to combined_bm
    vert_map = {}
    for v in bm.verts:
        vert_map[v] = combined_bm.verts.new(v.co)
    for f in bm.faces:
        try:
            combined_bm.faces.new([vert_map[v] for v in f.verts])
        except ValueError:
            pass
    bm.free()

combined_bm.verts.ensure_lookup_table()
combined_bm.faces.ensure_lookup_table()
bvh = BVHTree.FromBMesh(combined_bm)
combined_bm.free()

# Now check all objects in the hill sector
target_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and len(o.data.polygons) > 0 and o.name in ['Stone', 'Dirt', 'Grass_Block', 'Birch_Leaves', 'Birch_Log', 'Oak_Leaves', 'Oak_Log', 'Sand', 'Gravel', 'Andesite']
]

results = {}
total_hidden = 0
total_visible = 0

for o in target_objs:
    mesh = o.data
    mw = o.matrix_world
    
    hidden_count = 0
    vis_count = 0
    
    for f in mesh.polygons:
        wc = mw @ f.center
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
            to_eye = eye - wc
            dist = to_eye.length
            ray_dir = (wc - eye).normalized()
            
            # Raycast from eye towards this face center
            # Check if hit occurs significantly before the face
            hit, hit_loc, hit_norm, hit_idx = bvh.ray_cast(eye, ray_dir, dist - 0.8)
            if hit:
                hidden_count += 1
            else:
                vis_count += 1
                
    if hidden_count > 0 or vis_count > 0:
        results[o.name] = { 'hidden_behind_hill': hidden_count, 'visible_facing_eye': vis_count }
        total_hidden += hidden_count
        total_visible += vis_count

gc.collect()

__result__ = {
    'total_hidden_faces': total_hidden,
    'total_visible_faces': total_visible,
    'details': results
}
`;

async function main() {
    console.log("Running BVH raycast occlusion analysis on the two distant hills...");
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 180000);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
