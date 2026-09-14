import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils
import bmesh
import gc
from mathutils.bvhtree import BVHTree

eye = mathutils.Vector((-960.766, 74.246, 77.299))

poly_pts = [
    (-758.78, 535.72), # M1
    (-813.45, 423.94), # M2
    (-817.65, 308.42), # M3
    (-891.75, 336.41), # M4 (Hill)
    (-897.39, 503.45), # M5
]

min_x = min(p[0] for p in poly_pts) - 5.0
max_x = max(p[0] for p in poly_pts) + 5.0
min_y = min(p[1] for p in poly_pts) - 5.0
max_y = max(p[1] for p in poly_pts) + 5.0

def point_in_poly(x, y, poly):
    n = len(poly)
    inside = False
    p1x, p1y = poly[0]
    for i in range(n + 1):
        p2x, p2y = poly[i % n]
        if y > min(p1y, p2y):
            if y <= max(p1y, p2y):
                if x <= max(p1x, p2x):
                    if p1y != p2y:
                        xinters = (y - p1y) * (p2x - p1x) / (p2y - p1y) + p1x
                    if p1x == p2x or x <= xinters:
                        inside = not inside
        p1x, p1y = p2x, p2y
    return inside

# Build BVH of solid terrain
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

# Target objects (exclude water completely)
target_names = [
    "Grass_Block", "Dirt", "Stone", "Acacia_Leaves", "Acacia_Log", "Acacia_Wood",
    "Oak_Leaves", "Oak_Log", "Sand", "Andesite", "Clay", "Gravel"
]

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
            if point_in_poly(wc.x, wc.y, poly_pts):
                dist = (eye - wc).length
                ray_dir = (wc - eye).normalized()
                
                # Check if occluded by intervening terrain
                hit, hit_loc, hit_norm, hit_idx = bvh.ray_cast(eye, ray_dir, dist - 0.8)
                if hit:
                    faces_to_delete.append(f)
                else:
                    # In this village area, user requested removing the village ground entirely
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
    console.log("Executing village area line-of-sight culling...");
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 180000);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
