import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils
import gc

p1 = (-960.07, 81.01)
p2 = (-988.65, 30.08)

min_x = min(p1[0], p2[0]) - 0.5
max_x = max(p1[0], p2[0]) + 0.5
min_y = min(p1[1], p2[1]) - 0.5
max_y = max(p1[1], p2[1]) + 0.5

print(f"Targeting cherry & flower objects in bounding box: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}]")

# Target objects: cherry logs, cherry leaves, pink petals, and small flowers
target_keywords = ['cherry', 'petal', 'pink_petals']

target_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and any(k in o.name.lower() for k in target_keywords)
]

# Also check for any flower objects that might be present
flower_keywords = ['flower', 'dandelion', 'poppy', 'bluet', 'tulip', 'daisy', 'peony', 'lilac', 'rose']
for o in bpy.context.scene.objects:
    if o.type == 'MESH' and any(k in o.name.lower() for k in flower_keywords) and o not in target_objs:
        target_objs.append(o)

deleted_per_obj = {}
total_deleted = 0

for obj in target_objs:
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
        
        # Clean up orphan vertices/edges
        orphans = [v for v in bm.verts if len(v.link_faces) == 0]
        if orphans:
            bmesh.ops.delete(bm, geom=orphans, context='VERTS')
            
        bm.to_mesh(mesh)
        mesh.update()
        deleted_per_obj[obj.name] = count
        total_deleted += count
        
    bm.free()

gc.collect()

# Get current scene totals
total_scene_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    "min_x": min_x,
    "max_x": max_x,
    "min_y": min_y,
    "max_y": max_y,
    "deleted_per_obj": deleted_per_obj,
    "total_deleted": total_deleted,
    "total_scene_faces": total_scene_faces
}
`;

async function main() {
    console.log("Purging cherry logs, cherry leaves, and flowers in marker region...");
    const res = await runBlenderPy(script);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
