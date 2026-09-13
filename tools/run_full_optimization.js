import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils
import os

print("--- Starting High-Performance Terrain Optimization Pipeline ---")

# Step 1: Clean Scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

# Step 2: Import render.obj
obj_path = "/sdcard/Download/blender/perfect place render/render.obj"
print(f"Importing {obj_path}...")
bpy.ops.wm.obj_import(filepath=obj_path)

# Locate Camera / Campfire
cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))
water_level = 7.0

# Underground object names to delete completely
underground_names = [
    'Infested_Stone', 'Packed_Mud', 'Dark_Oak_Fence', 'Dark_Oak_Planks',
    'Oak_Fence', 'Spruce_Fence', 'Birch_Fence', 'Ladder', 'Torch', 'Rail',
    'Deepslate', 'Cobblestone', 'Bedrock', 'Iron_Ore', 'Coal_Ore', 'Copper_Ore'
]

# Delete purely underground objects
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH':
        if any(u.lower() in obj.name.lower() for u in underground_names):
            bpy.data.objects.remove(obj, do_unlink=True)

# Step 3: Sub-Water Face Purge (Z < 7.0)
print("Purging sub-water geometry (z < 7.0)...")
purged_subwater = 0
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH' and 'Water' not in obj.name and len(obj.data.polygons) > 0:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        
        mw = obj.matrix_world
        del_faces = []
        for f in bm.faces:
            # check center z
            z = (mw @ f.calc_center_median()).z
            if z < (water_level - 0.05):
                del_faces.append(f)
                
        if del_faces:
            purged_subwater += len(del_faces)
            bmesh.ops.delete(bm, geom=del_faces, context='FACES')
            bm.to_mesh(obj.data)
            obj.data.update()
        bm.free()

# Step 4: Cull Distant Sub-Pixel Foliage (>75m)
foliage_names = ['Leaf_Litter', 'Short_Grass', 'Wildflowers', 'Pink_Petals', 'Tall_Grass', 'Dandelion', 'Poppy', 'Cornflower', 'Oxeye_Daisy', 'Azure_Bluet']
purged_foliage = 0
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        if any(f.lower() in obj.name.lower() for f in foliage_names):
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bm.faces.ensure_lookup_table()
            
            mw = obj.matrix_world
            del_faces = []
            for f in bm.faces:
                center_world = mw @ f.calc_center_median()
                dist = (center_world - cam_pos).length
                if dist > 75.0:
                    del_faces.append(f)
                    
            if del_faces:
                purged_foliage += len(del_faces)
                bmesh.ops.delete(bm, geom=del_faces, context='FACES')
                bm.to_mesh(obj.data)
                obj.data.update()
            bm.free()

# Step 5: Distance Weight Function & Progressive Decimation (Applied One-by-One)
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
decimated_objects = 0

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
        
    # Add modifier and apply immediately
    mod = obj.modifiers.new(name='LOD_Decimate', type='DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = 0.08
    mod.vertex_group = 'LOD_Distance'
    mod.invert_vertex_group = True
    
    # Apply modifier safely
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier='LOD_Decimate')
    obj.select_set(False)
    decimated_objects += 1

# Step 6: Fix Foliage Transparency
for mat in bpy.data.materials:
    if mat.use_nodes and mat.node_tree:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        main_tex = next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.name != 'Image Texture.001'), None)
        if bsdf and main_tex:
            mat.node_tree.links.new(main_tex.outputs['Alpha'], bsdf.inputs['Alpha'])
            if hasattr(mat, 'blend_method'):
                mat.blend_method = 'CLIP'

# Step 7: Final Counts
final_faces = sum(len(obj.data.polygons) for obj in bpy.context.scene.objects if obj.type == 'MESH')
final_verts = sum(len(obj.data.vertices) for obj in bpy.context.scene.objects if obj.type == 'MESH')

__result__ = {
    'status': 'Complete Pipeline Success!',
    'purged_subwater_faces': purged_subwater,
    'purged_distant_foliage_faces': purged_foliage,
    'decimated_objects_count': decimated_objects,
    'final_total_faces': final_faces,
    'final_total_verts': final_verts
}
`;

async function main() {
    console.log('Launching automated low-memory optimization pipeline...');
    const result = await runBlenderPy(script);
    console.log('Pipeline Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
