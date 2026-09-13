import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils
import os

obj_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj"

# Bounding box for the full mountain around marker (-626, -403.75):
# We want to restore the outer slope beyond Y <= -400 down to Y = -650
min_x, max_x = -750.0, -500.0
min_y, max_y = -650.0, -400.0
min_z, max_z = 0.0, 100.0

print(f"Importing source OBJ from {obj_path}...")

# 1. Create a temporary collection
temp_col = bpy.data.collections.new("Temp_Mountain_Import")
bpy.context.scene.collection.children.link(temp_col)

# 2. Fast C++ OBJ Import
bpy.ops.wm.obj_import(filepath=obj_path)

# Move newly imported objects to temp_col
imported_objs = [o for o in bpy.context.selected_objects if o.type == 'MESH']
for o in imported_objs:
    # Unlink from current collection and link to temp_col
    for col in o.users_collection:
        col.objects.unlink(o)
    temp_col.objects.link(o)

print(f"Imported {len(imported_objs)} objects from OBJ. Filtering mountain bounding box...")

restored_stats = {}

for obj in imported_objs:
    mw = obj.matrix_world
    # Quick bounding check
    verts = [mw @ v.co for v in obj.data.vertices]
    if not verts:
        bpy.data.objects.remove(obj, do_unlink=True)
        continue
        
    in_box = [v for v in verts if (min_x <= v.x <= max_x and min_y <= v.y <= max_y and min_z <= v.z <= max_z)]
    if not in_box:
        bpy.data.objects.remove(obj, do_unlink=True)
        continue
        
    # Crop mesh to exact bounding box with bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    keep_faces = []
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        if (min_x <= c.x <= max_x) and (min_y <= c.y <= max_y) and (min_z <= c.z <= max_z):
            # Also cull bottom faces for performance
            if f.normal.z >= -0.7:
                keep_faces.append(f)
                
    del_faces = [f for f in bm.faces if f not in set(keep_faces)]
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bm.to_mesh(obj.data)
        obj.data.update()
    bm.free()
    
    if len(obj.data.polygons) > 0:
        # Move to main collection
        temp_col.objects.unlink(obj)
        bpy.context.scene.collection.objects.link(obj)
        restored_stats[obj.name] = len(obj.data.polygons)
    else:
        bpy.data.objects.remove(obj, do_unlink=True)

# Remove temp collection
bpy.data.collections.remove(temp_col)

# Total scene stats
all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'status': 'Right mountain restored successfully from source OBJ!',
    'restored_objects': restored_stats,
    'total_scene_faces': total_faces,
    'total_mesh_objects': len(all_mesh_objs)
}
`;

async function main() {
    console.log('Importing and restoring right mountain flank from render.obj...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 300000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
