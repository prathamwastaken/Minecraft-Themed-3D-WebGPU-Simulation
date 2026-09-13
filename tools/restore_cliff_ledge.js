import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

obj_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj"

# Ledge Bounding Box around Steve (-960.5, 74.0, 77.62):
# X: [-990, -940], Y: [30, 120], Z: [55, 95]
min_x, max_x = -990.0, -940.0
min_y, max_y = 30.0, 120.0
min_z, max_z = 55.0, 95.0

print("Importing authentic cliff ledge from render.obj...")

# Create temp collection
temp_col = bpy.data.collections.new("Temp_Ledge_Import")
bpy.context.scene.collection.children.link(temp_col)

# Fast OBJ import
bpy.ops.wm.obj_import(filepath=obj_path)

imported_objs = [o for o in bpy.context.selected_objects if o.type == 'MESH']
for o in imported_objs:
    for col in o.users_collection:
        col.objects.unlink(o)
    temp_col.objects.link(o)

restored_ledge = {}

for obj in imported_objs:
    mw = obj.matrix_world
    verts = [mw @ v.co for v in obj.data.vertices]
    if not verts:
        bpy.data.objects.remove(obj, do_unlink=True)
        continue
        
    in_box = [v for v in verts if (min_x <= v.x <= max_x and min_y <= v.y <= max_y and min_z <= v.z <= max_z)]
    if not in_box:
        bpy.data.objects.remove(obj, do_unlink=True)
        continue
        
    # Crop to exact ledge bounding box
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    keep_faces = []
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        if (min_x <= c.x <= max_x) and (min_y <= c.y <= max_y) and (min_z <= c.z <= max_z):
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
        obj.name = f"Ledge_{obj.name}"
        restored_ledge[obj.name] = len(obj.data.polygons)
    else:
        bpy.data.objects.remove(obj, do_unlink=True)

bpy.data.collections.remove(temp_col)

__result__ = {
    'status': 'Ledge terrain successfully imported from render.obj!',
    'restored_objects': restored_ledge,
    'total_scene_objects': len([o for o in bpy.context.scene.objects if o.type == 'MESH'])
}
`;

async function main() {
    console.log('Restoring authentic cliff ledge terrain from render.obj...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 300000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
