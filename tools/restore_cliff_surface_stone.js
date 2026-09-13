import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

# Target Mountain Box around marker (-380.0, -507.1, 51.65):
# X: [-520, -330], Y: [-538, -380], Z: [0, 120]
min_x = -520.0
max_x = -330.0
min_y = -538.0
max_y = -380.0
min_z = 0.0
max_z = 120.0

print(f"--- RESTORING CLIFF SURFACE STONE IN BOX X:[{min_x}, {max_x}], Y:[{min_y}, {max_y}] ---")

obj_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj"

# Create temporary collection
temp_col = bpy.data.collections.new('Temp_Stone_Restore')
bpy.context.scene.collection.children.link(temp_col)
bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children['Temp_Stone_Restore']

bpy.ops.wm.obj_import(filepath=obj_path)

stone_types = ['stone', 'granite', 'diorite', 'andesite']
restored_faces = 0

for temp_obj in list(temp_col.objects):
    if temp_obj.type != 'MESH' or len(temp_obj.data.polygons) == 0:
        bpy.data.objects.remove(temp_obj, do_unlink=True)
        continue
        
    is_stone = any(k in temp_obj.name.lower() for k in stone_types)
    if not is_stone:
        bpy.data.objects.remove(temp_obj, do_unlink=True)
        continue

    bm = bmesh.new()
    bm.from_mesh(temp_obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = temp_obj.matrix_world
    keep_faces = []
    
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        # Keep stone in this mountain cliff zone
        if (min_x <= c.x <= max_x) and (min_y <= c.y <= max_y) and (min_z <= c.z <= max_z):
            keep_faces.append(f)
            
    del_faces = [f for f in bm.faces if f not in set(keep_faces)]
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        bm.to_mesh(temp_obj.data)
        temp_obj.data.update()
    bm.free()
    
    if len(temp_obj.data.polygons) > 0:
        restored_faces += len(temp_obj.data.polygons)
        # Move to main scene
        bpy.context.scene.collection.objects.link(temp_obj)
        temp_col.objects.unlink(temp_obj)
    else:
        bpy.data.objects.remove(temp_obj, do_unlink=True)

bpy.data.collections.remove(temp_col)

# Configure materials
for mat in bpy.data.materials:
    if mat.use_nodes and mat.node_tree:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        main_tex = next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.name != 'Image Texture.001'), None)
        if bsdf and main_tex and hasattr(mat, 'blend_method'):
            if 'cherry' in mat.name.lower() or 'fire' in mat.name.lower():
                mat.blend_method = 'CLIP'
            else:
                mat.blend_method = 'OPAQUE'

total_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
total_objs = sum(1 for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Cliff Stone Restored Successfully!',
    'restored_cliff_stone_faces': restored_faces,
    'total_scene_faces': total_faces,
    'total_mesh_objects': total_objs
}
`;

async function main() {
    console.log('Restoring cliff surface stone around marker in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 300000);
    console.log('Restore Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
