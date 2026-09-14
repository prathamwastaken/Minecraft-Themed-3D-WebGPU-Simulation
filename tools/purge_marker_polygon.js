import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

# 7 Markers provided by user
markers_xy = [
    (-966.05, 75.09),
    (-960.83, 46.35),
    (-990.59, -21.17),
    (-970.18, 90.83),
    (-963.38, 102.31),
    (-950.97, 113.62),
    (-998.27, 140.87)
]

# Convex hull in 2D (Monotone Chain)
def convex_hull_2d(points):
    points = sorted(set(points))
    if len(points) <= 1:
        return points
    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower = []
    for p in points:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    upper = []
    for p in reversed(points):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]

hull_poly = convex_hull_2d(markers_xy)
print(f"Convex Hull Polygon: {hull_poly}")

def is_point_in_poly(x, y, poly):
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

cam = bpy.data.objects.get('Camera')
cam_loc = cam.location.copy() if cam else mathutils.Vector((-963.60, 76.71, 77.71))
campfire = bpy.data.objects.get('Campfire__4')
campfire_loc = campfire.location.copy() if campfire else mathutils.Vector((-959.0, 74.0, 76.0))

min_x = min(p[0] for p in hull_poly)
max_x = max(p[0] for p in hull_poly)
min_y = min(p[1] for p in hull_poly)
max_y = max(p[1] for p in hull_poly)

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
    obj_xs = [ (mw @ mathutils.Vector(b)).x for b in obj.bound_box ]
    obj_ys = [ (mw @ mathutils.Vector(b)).y for b in obj.bound_box ]
    if max(obj_xs) < min_x or min(obj_xs) > max_x:
        continue
    if max(obj_ys) < min_y or min(obj_ys) > max_y:
        continue
        
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        # Protect player ledge around camera & campfire (within 2.5 blocks)
        dist_to_cam = (wc - cam_loc).length
        dist_to_fire = (wc - campfire_loc).length
        if dist_to_cam < 2.8 or dist_to_fire < 2.5:
            continue
            
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
            if is_point_in_poly(wc.x, wc.y, hull_poly):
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
    'status': 'Polygon area formed by 7 markers deleted top to bottom',
    'hull_polygon_vertices': [[round(x, 2), round(y, 2)] for x, y in hull_poly],
    'total_faces_deleted': total_faces_deleted,
    'total_scene_faces_remaining': total_scene_faces,
    'affected_objects': dict(sorted(deleted_per_object.items(), key=lambda item: item[1]['deleted'], reverse=True)[:15])
}
`;

async function main() {
    console.log('Purging polygon area formed by 7 markers in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
