import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils
import math
import os

print("=== REFRESHING CLEAN BLENDER SCENE ===")

# 1. Clear All Old Objects
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

# 2. Import Fresh render.obj
obj_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj"
print(f"Importing {obj_path}...")
bpy.ops.wm.obj_import(filepath=obj_path)

MAX_X = -330.0  # Far cutoff boundary
MIN_X = -963.0  # Behind Steve
cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))

# 3. Purge Underground Clutter
underground_clutter = [
    'Infested_Stone', 'Packed_Mud', 'Dark_Oak_Fence', 'Dark_Oak_Planks',
    'Oak_Fence', 'Spruce_Fence', 'Birch_Fence', 'Ladder', 'Torch', 'Rail',
    'Deepslate', 'Bedrock', 'Iron_Ore', 'Coal_Ore', 'Copper_Ore',
    'Lapis_Ore', 'Redstone_Ore', 'Gold_Ore', 'Diamond_Ore', 'Emerald_Ore'
]
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH' and any(u.lower() in obj.name.lower() for u in underground_clutter):
        bpy.data.objects.remove(obj, do_unlink=True)

# 4. Prune Beyond X-Cutoff (X > -330) and Behind Steve (X < -963)
print("Pruning beyond X boundaries...")
for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = obj.matrix_world
    del_faces = [f for f in bm.faces if (mw @ f.calc_center_median()).x > MAX_X or (mw @ f.calc_center_median()).x < MIN_X]
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        bm.to_mesh(obj.data)
        obj.data.update()
    bm.free()
    
    if len(obj.data.polygons) == 0:
        bpy.data.objects.remove(obj, do_unlink=True)

# 5. Cull Distant 2D Plains Grass (> 25m from Steve)
plains_grass_names = [
    'Short_Grass', 'Tall_Grass', 'Wildflowers', 'Leaf_Litter', 
    'Pink_Petals', 'Azure_Bluet', 'Dandelion', 'Poppy', 'Cornflower', 'Oxeye_Daisy'
]
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH' and any(g.lower() in obj.name.lower() for g in plains_grass_names):
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        
        mw = obj.matrix_world
        del_faces = [f for f in bm.faces if (mw @ f.calc_center_median() - cam_pos).length > 25.0]
        if del_faces:
            bmesh.ops.delete(bm, geom=del_faces, context='FACES')
            bm.to_mesh(obj.data)
            obj.data.update()
        bm.free()
        
        if len(obj.data.polygons) == 0:
            bpy.data.objects.remove(obj, do_unlink=True)

# 6. Configure Crisp Materials & Foliage Alpha Transparency
for mat in bpy.data.materials:
    if mat.use_nodes and mat.node_tree:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        main_tex = next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.name != 'Image Texture.001'), None)
        mat_name = mat.name.lower()
        
        if bsdf and main_tex:
            if hasattr(main_tex, 'interpolation'):
                main_tex.interpolation = 'Closest'
            
            # Alpha cutout for Cherry leaves & campfire
            if 'cherry' in mat_name or 'fire' in mat_name:
                mat.node_tree.links.new(main_tex.outputs['Alpha'], bsdf.inputs['Alpha'])
                if hasattr(mat, 'blend_method'):
                    mat.blend_method = 'CLIP'
            else:
                if hasattr(mat, 'blend_method'):
                    mat.blend_method = 'OPAQUE'

# 7. Setup Camera at Steve's Standing Point
cam = bpy.data.objects.get('Camera')
if not cam:
    cam_data = bpy.data.cameras.new('Camera')
    cam = bpy.data.objects.new('Camera', cam_data)
    bpy.context.scene.collection.objects.link(cam)

cam.location = (-960.5, 74.0, 77.62)
target = cam.location + mathutils.Vector((100.0, 0.0, -8.0))
rot_quat = (target - cam.location).to_track_quat('-Z', 'Y')
cam.rotation_euler = rot_quat.to_euler()
cam.data.lens = 24
cam.data.clip_end = 2000.0
bpy.context.scene.camera = cam

# 8. Switch Viewport to Camera View & Material Preview
for window in bpy.context.window_manager.windows:
    for area in window.screen.areas:
        if area.type == 'VIEW_3D':
            for space in area.spaces:
                if space.type == 'VIEW_3D':
                    space.region_3d.view_perspective = 'CAMERA'
                    space.shading.type = 'MATERIAL'

final_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
final_objs = sum(1 for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Clean Authentic Voxel Scene Loaded!',
    'remaining_mesh_objects': final_objs,
    'total_clean_faces': final_faces,
    'camera_location': list(cam.location)
}
`;

async function main() {
    console.log('Sending clean scene refresh to PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 600000);
    console.log('Refresh Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
