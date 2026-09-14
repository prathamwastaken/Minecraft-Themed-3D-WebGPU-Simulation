import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import mathutils
import gc

cx = -937.869140625
cy = 234.607421875
cz = 70.99809265136719

# 10x10 block area centered on cursor
half_w = 5.0
min_x = cx - half_w
max_x = cx + half_w
min_y = cy - half_w
max_y = cy + half_w

print(f"Purging cherry objects in 10x10 area: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}]")

target_keywords = ['cherry', 'pink_petals']
targets = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and any(k in o.name.lower() for k in target_keywords)
]

results = {}
total_deleted = 0

for obj in targets:
    mesh = obj.data
    if len(mesh.polygons) == 0:
        continue
        
    mw = obj.matrix_world
    
    # Quick AABB check
    obj_xs = [(mw @ mathutils.Vector(b)).x for b in obj.bound_box]
    obj_ys = [(mw @ mathutils.Vector(b)).y for b in obj.bound_box]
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

total_scene_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'center': [cx, cy, cz],
    'bounds': { 'min_x': min_x, 'max_x': max_x, 'min_y': min_y, 'max_y': max_y },
    'results': results,
    'total_deleted': total_deleted,
    'total_scene_faces': total_scene_faces
}
`;

async function main() {
    console.log("Executing 10x10 cherry removal at marker...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
