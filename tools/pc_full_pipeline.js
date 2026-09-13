import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils
import os

print("=== STARTING PC BLENDER HIGH-PERFORMANCE LANDSCAPE PIPELINE ===")

# 1. Clear Default Objects
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

# 2. Import Full 1.5km Landscape render.obj
obj_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj"
print(f"Importing {obj_path} into PC Blender...")
bpy.ops.wm.obj_import(filepath=obj_path)

print("OBJ Import Complete! Cleaning underground & sub-water geometry...")

# 3. Locate Viewpoint & Sub-Water Purge
cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))
water_level = 7.0

underground_names = [
    'Infested_Stone', 'Packed_Mud', 'Dark_Oak_Fence', 'Dark_Oak_Planks',
    'Oak_Fence', 'Spruce_Fence', 'Birch_Fence', 'Ladder', 'Torch', 'Rail',
    'Deepslate', 'Cobblestone', 'Bedrock', 'Iron_Ore', 'Coal_Ore', 'Copper_Ore',
    'Lapis_Ore', 'Redstone_Ore', 'Gold_Ore', 'Diamond_Ore', 'Emerald_Ore'
]

removed_underground_objs = 0
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH':
        if any(u.lower() in obj.name.lower() for u in underground_names):
            bpy.data.objects.remove(obj, do_unlink=True)
            removed_underground_objs += 1

purged_subwater_faces = 0
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH' and 'Water' not in obj.name and len(obj.data.polygons) > 0:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        
        mw = obj.matrix_world
        del_faces = [f for f in bm.faces if (mw @ f.calc_center_median()).z < (water_level - 0.05)]
        if del_faces:
            purged_subwater_faces += len(del_faces)
            bmesh.ops.delete(bm, geom=del_faces, context='FACES')
            bm.to_mesh(obj.data)
            obj.data.update()
        bm.free()

# 4. Cull Distant Sub-Pixel Foliage (>75m)
print("Culling distant 2D sub-pixel foliage (>75m)...")
foliage_names = [
    'Leaf_Litter', 'Short_Grass', 'Wildflowers', 'Pink_Petals', 
    'Tall_Grass', 'Dandelion', 'Poppy', 'Cornflower', 'Oxeye_Daisy', 'Azure_Bluet',
    'Lily_of_the_Valley', 'Allium', 'Blue_Orchid', 'Tulip'
]

purged_foliage_faces = 0
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        if any(f.lower() in obj.name.lower() for f in foliage_names):
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bm.faces.ensure_lookup_table()
            
            mw = obj.matrix_world
            del_faces = [f for f in bm.faces if (mw @ f.calc_center_median() - cam_pos).length > 75.0]
            if del_faces:
                purged_foliage_faces += len(del_faces)
                bmesh.ops.delete(bm, geom=del_faces, context='FACES')
                bm.to_mesh(obj.data)
                obj.data.update()
            bm.free()

# 5. Progressive Radial Distance Decimation
print("Applying Progressive Distance-Based LOD...")
def compute_weight(dist):
    if dist <= 35.0:
        return 1.0
    elif dist <= 100.0:
        return 1.0 - 0.6 * ((dist - 35.0) / 65.0)
    elif dist <= 300.0:
        return 0.4 - 0.32 * ((dist - 100.0) / 200.0)
    else:
        return 0.0

skip_names = ['Campfire', 'Water', 'Camera', 'Sun', 'Light']
decimated_objs_count = 0

for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue
    if any(s.lower() in obj.name.lower() for s in skip_names):
        continue
        
    mw = obj.matrix_world
    vg = obj.vertex_groups.new(name='LOD_Distance')
    for i, v in enumerate(obj.data.vertices):
        world_v = mw @ v.co
        d = (world_v - cam_pos).length
        w = compute_weight(d)
        vg.add([i], w, 'REPLACE')
        
    mod = obj.modifiers.new(name='LOD_Decimate', type='DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = 0.08
    mod.vertex_group = 'LOD_Distance'
    mod.invert_vertex_group = True
    
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier='LOD_Decimate')
    obj.select_set(False)
    decimated_objs_count += 1

# 6. Fix Foliage Materials & Alpha Clipping
print("Configuring material alpha transparency...")
for mat in bpy.data.materials:
    if mat.use_nodes and mat.node_tree:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        main_tex = next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.name != 'Image Texture.001'), None)
        if bsdf and main_tex:
            mat.node_tree.links.new(main_tex.outputs['Alpha'], bsdf.inputs['Alpha'])
            if hasattr(mat, 'blend_method'):
                mat.blend_method = 'CLIP'

# 7. Create/Position Camera at Steve's Vantage Point
cam = bpy.data.objects.get('Camera')
if not cam:
    cam_data = bpy.data.cameras.new('Camera')
    cam = bpy.data.objects.new('Camera', cam_data)
    bpy.context.scene.collection.objects.link(cam)

cam.location = (-960.5, 76.5, 77.62)
cam.rotation_euler = (1.45, 0.0, -1.57) # Look forward over valley
bpy.context.scene.camera = cam

final_faces = sum(len(obj.data.polygons) for obj in bpy.context.scene.objects if obj.type == 'MESH')
final_verts = sum(len(obj.data.vertices) for obj in bpy.context.scene.objects if obj.type == 'MESH')

__result__ = {
    'status': 'PC Blender Landscape Optimization Pipeline Completed Successfully!',
    'underground_objects_removed': removed_underground_objs,
    'subwater_faces_purged': purged_subwater_faces,
    'distant_foliage_faces_purged': purged_foliage_faces,
    'decimated_terrain_objects': decimated_objs_count,
    'final_total_faces': final_faces,
    'final_total_vertices': final_verts
}
`;

async function main() {
    console.log('Sending full pipeline to PC Blender (127.0.0.1:9876)...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 600000);
    console.log('Pipeline Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
