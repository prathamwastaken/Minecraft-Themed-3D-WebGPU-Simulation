import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils
import bmesh
import math
import gc
from mathutils.bvhtree import BVHTree

eye = mathutils.Vector((-960.766, 74.246, 77.299))

# Polygon points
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

# Target objects (exclude water completely as requested)
target_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and len(o.data.polygons) > 0 and o.name not in ['Stationary_Water', 'Camera', 'Light', 'Campfire__4', 'Campfire__4.001']
]

# Build BVH of solid terrain to raycast line of sight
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

results = {}
total_occluded = 0
total_visible_hill = 0

for o in target_objs:
    mesh = o.data
    mw = o.matrix_world
    
    occ = 0
    vis = 0
    
    for f in mesh.polygons:
        wc = mw @ f.center
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
            if point_in_poly(wc.x, wc.y, poly_pts):
                dist = (eye - wc).length
                ray_dir = (wc - eye).normalized()
                
                # Check if occluded by front hill
                hit, hit_loc, hit_norm, hit_idx = bvh.ray_cast(eye, ray_dir, dist - 0.8)
                if hit:
                    occ += 1
                else:
                    vis += 1
                    
    if occ > 0 or vis > 0:
        results[o.name] = { 'occluded_behind_hill': occ, 'visible_hill_front': vis }
        total_occluded += occ
        total_visible_hill += vis

gc.collect()

__result__ = {
    'total_occluded_behind_hill': total_occluded,
    'total_visible_hill_preserved': total_visible_hill,
    'details': results
}
`;

async function main() {
    console.log("Simulating line of sight occlusion culling in village polygon...");
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 180000);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
