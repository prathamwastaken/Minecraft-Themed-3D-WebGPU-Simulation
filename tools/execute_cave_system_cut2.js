import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
from mathutils.kdtree import KDTree
import gc

p1 = (-948.33, 35.00, 41.39)
p2 = (-994.11, 82.72, 1.08)

min_x = min(p1[0], p2[0]) - 5.0
max_x = max(p1[0], p2[0]) + 5.0
min_y = min(p1[1], p2[1]) - 5.0
max_y = max(p1[1], p2[1]) + 5.0
min_z = -64.0 # Deep underground
max_z = max(p1[2], p2[2]) + 5.0 # Max height for this underground cave cut (~46)

print(f"Purging cave system in: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}], Z=[{min_z}, {max_z}]")

# Build KDTree of Dirt and Grass_Block vertices
surface_pts = []
for name in ['Grass_Block', 'Dirt']:
    obj = bpy.data.objects.get(name)
    if obj and len(obj.data.polygons) > 0:
        mw = obj.matrix_world
        for v in obj.data.vertices:
            wc = mw @ v.co
            if min_x - 10 <= wc.x <= max_x + 10 and min_y - 10 <= wc.y <= max_y + 10:
                surface_pts.append(wc)

kd = None
if surface_pts:
    kd = KDTree(len(surface_pts))
    for i, pt in enumerate(surface_pts):
        kd.insert(pt, i)
    kd.balance()

target_names = ["Stone", "Andesite", "Diorite", "Granite", "Sandstone"]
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
        # Protect player ledge height (Z >= 65)
        if wc.z >= 65.0:
            continue
            
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y and min_z <= wc.z <= max_z:
            if kd:
                co, index, dist = kd.find(wc)
                if dist > 2.0: # Isolated cave stone not touching dirt/grass
                    faces_to_delete.append(f)
            else:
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
    console.log("Purging isolated cave stone in marker region...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
