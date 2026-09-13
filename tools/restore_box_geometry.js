import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-962.5378, 86.5616, 77.2182))
p2 = mathutils.Vector((-955.9509, 64.7353, 78.3781))

min_x = min(p1.x, p2.x) - 2.0
max_x = max(p1.x, p2.x) + 2.0
min_y = min(p1.y, p2.y) - 2.0
max_y = max(p1.y, p2.y) + 2.0
min_z = 50.0
max_z = 95.0

print(f"--- RESTORING GEOMETRY IN BOX X:[{min_x:.1f}, {max_x:.1f}], Y:[{min_y:.1f}, {max_y:.1f}] ---")

# We can import render.obj into a temporary collection, extract only the geometry in this box, and merge it with current scene
obj_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj"

# Create temp collection
temp_col = bpy.data.collections.new('Temp_Restore')
bpy.context.scene.collection.children.link(temp_col)

# Import into active collection
bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children['Temp_Restore']
bpy.ops.wm.obj_import(filepath=obj_path)

imported_temp_objs = list(temp_col.objects)
restored_faces = 0

for temp_obj in imported_temp_objs:
    if temp_obj.type != 'MESH' or len(temp_obj.data.polygons) == 0:
        bpy.data.objects.remove(temp_obj, do_unlink=True)
        continue
        
    bm = bmesh.new()
    bm.from_mesh(temp_obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = temp_obj.matrix_world
    keep_faces = []
    
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        if (min_x <= c.x <= max_x) and (min_y <= c.y <= max_y) and (min_z <= c.z <= max_z):
            keep_faces.append(f)
            
    del_faces = [f for f in bm.faces if f not in set(keep_faces)]
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        bm.to_mesh(temp_obj.data)
        temp_obj.data.update()
    bm.free()
    
    # If there are restored faces in this box:
    if len(temp_obj.data.polygons) > 0:
        restored_faces += len(temp_obj.data.polygons)
        # Find corresponding target object in scene or keep it
        target_name = temp_obj.name.split('.')[0]
        target_obj = bpy.context.scene.collection.objects.get(target_name)
        
        if target_obj and target_obj != temp_obj:
            # Join mesh into target_obj
            bm_target = bmesh.new()
            bm_target.from_mesh(target_obj.data)
            bm_target.from_mesh(temp_obj.data)
            # Remove doubles/duplicates
            bmesh.ops.remove_doubles(bm_target, verts=bm_target.verts, dist=0.001)
            bm_target.to_mesh(target_obj.data)
            target_obj.data.update()
            bm_target.free()
            bpy.data.objects.remove(temp_obj, do_unlink=True)
        else:
            # Move to main scene collection
            bpy.context.scene.collection.objects.link(temp_obj)
            temp_col.objects.unlink(temp_obj)
    else:
        bpy.data.objects.remove(temp_obj, do_unlink=True)

bpy.data.collections.remove(temp_col)

# Re-link alpha transparency if cherry leaves
for mat in bpy.data.materials:
    if mat.use_nodes and mat.node_tree:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        main_tex = next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.name != 'Image Texture.001'), None)
        if bsdf and main_tex and ('cherry' in mat.name.lower() or 'fire' in mat.name.lower()):
            mat.node_tree.links.new(main_tex.outputs['Alpha'], bsdf.inputs['Alpha'])
            if hasattr(mat, 'blend_method'):
                mat.blend_method = 'CLIP'

total_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Geometry Restored Successfully!',
    'restored_faces_count': restored_faces,
    'total_scene_faces': total_faces,
    'box': {
        'x': [min_x, max_x],
        'y': [min_y, max_y],
        'z': [min_z, max_z]
    }
}
`;

async function main() {
    console.log('Restoring geometry between Marker 1 and Marker 2 from render.obj...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 300000);
    console.log('Restore Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
