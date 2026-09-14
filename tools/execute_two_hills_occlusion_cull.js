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

print(f"Executing BVH raycast occlusion cull on the two distant hills from Viewport Eye {eye}...")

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

target_objs = [
    "Grass_Block", "Stone", "Dirt", "Birch_Leaves", "Birch_Log", "Gravel", "Andesite", "Sand"
]

results = {}
total_deleted = 0

for name in target_objs:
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
            to_eye = eye - wc
            dist = to_eye.length
            ray_dir = (wc - eye).normalized()
            
            # Raycast from eye towards this face center
            hit, hit_loc, hit_norm, hit_idx = bvh.ray_cast(eye, ray_dir, dist - 0.8)
            if hit:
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
    console.log("Executing two hills occlusion culling in Blender...");
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 180000);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
