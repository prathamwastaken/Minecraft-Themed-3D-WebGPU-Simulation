import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils
import math
import os

print("=== OPTIMIZING GRASS & LEAF TRANSPARENCY ===")

# 1. Clear Scene & Re-import clean base
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

obj_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj"
print(f"Loading {obj_path}...")
bpy.ops.wm.obj_import(filepath=obj_path)

cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))

# 2. Delete underground clutter
underground_clutter = [
    'Infested_Stone', 'Packed_Mud', 'Dark_Oak_Fence', 'Dark_Oak_Planks',
    'Oak_Fence', 'Spruce_Fence', 'Birch_Fence', 'Ladder', 'Torch', 'Rail',
    'Deepslate', 'Bedrock', 'Iron_Ore', 'Coal_Ore', 'Copper_Ore',
    'Lapis_Ore', 'Redstone_Ore', 'Gold_Ore', 'Diamond_Ore', 'Emerald_Ore'
]
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH' and any(u.lower() in obj.name.lower() for u in underground_clutter):
        bpy.data.objects.remove(obj, do_unlink=True)

# 3. Aggressive 2D Grass & Wildflower Culling:
# Only keep grass / flowers in the immediate cliff foreground (< 25m from Steve), delete across the entire wide plains!
plains_grass_names = [
    'Short_Grass', 'Tall_Grass', 'Wildflowers', 'Leaf_Litter', 
    'Pink_Petals', 'Azure_Bluet', 'Dandelion', 'Poppy', 'Cornflower', 'Oxeye_Daisy'
]

purged_grass_faces = 0
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH' and any(g.lower() in obj.name.lower() for g in plains_grass_names):
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        
        mw = obj.matrix_world
        del_faces = [f for f in bm.faces if (mw @ f.calc_center_median() - cam_pos).length > 25.0]
        if del_faces:
            purged_grass_faces += len(del_faces)
            bmesh.ops.delete(bm, geom=del_faces, context='FACES')
            bm.to_mesh(obj.data)
            obj.data.update()
        bm.free()

# 4. Planar Decimation on solid terrain blocks (Grass_Block, Dirt, Stone, Sand)
skip_planar = ['Campfire', 'Camera', 'Light', 'Water', 'Leaves', 'Petals', 'Cherry']
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH' and len(obj.data.polygons) > 0:
        if any(s.lower() in obj.name.lower() for s in skip_planar):
            continue
            
        mod = obj.modifiers.new(name='Planar_Decimate', type='DECIMATE')
        mod.decimate_type = 'DISSOLVE'
        mod.angle_limit = math.radians(2.0)
        mod.delimit = {'MATERIAL', 'SEAM'}
        
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier='Planar_Decimate')
        obj.select_set(False)

# 5. Tree Leaves Transparency Setup:
# ONLY Cherry leaves (foreground tree) gets Alpha Transparency.
# All distant plain trees (Oak, Birch, Spruce, Acacia) stay solid OPAQUE (Fast Graphics style) for maximum GPU early-Z performance!
for mat in bpy.data.materials:
    if mat.use_nodes and mat.node_tree:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        main_tex = next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.name != 'Image Texture.001'), None)
        mat_name = mat.name.lower()
        
        if 'cherry' in mat_name or 'petal' in mat_name or 'fire' in mat_name:
            if bsdf and main_tex:
                mat.node_tree.links.new(main_tex.outputs['Alpha'], bsdf.inputs['Alpha'])
                if hasattr(mat, 'blend_method'):
                    mat.blend_method = 'CLIP'
        else:
            # Distant tree leaves & terrain: Solid Opaque (No expensive alpha overdraw)
            if hasattr(mat, 'blend_method'):
                mat.blend_method = 'OPAQUE'

# 6. Export GLB
raw_export_path = r"w:\\javascript practice projects\\Minecraft Themed weather app\\public\\3D models\\mountain_landscape_raw.glb"
print(f"Exporting to {raw_export_path}...")

bpy.ops.object.select_all(action='DESELECT')
mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in mesh_objs:
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=raw_export_path,
    export_format='GLB',
    use_selection=True,
    export_materials='EXPORT',
    export_apply=True
)

total_faces = sum(len(o.data.polygons) for o in mesh_objs)

__result__ = {
    'status': 'Optimized GLB Exported Successfully!',
    'purged_grass_faces': purged_grass_faces,
    'total_faces': total_faces
}
`;

async function main() {
    console.log('Running Fast-Graphics Leaf & Plains Grass Optimization...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 600000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
