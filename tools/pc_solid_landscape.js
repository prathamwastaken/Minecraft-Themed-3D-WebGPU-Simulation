import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils
import math
import os

print("=== STARTING SOLID VOID-FREE LANDSCAPE PIPELINE ===")

# 1. Clear Scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

# 2. Import Full render.obj
obj_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj"
print(f"Importing {obj_path}...")
bpy.ops.wm.obj_import(filepath=obj_path)

# 3. Only delete purely underground hidden clutter objects (mineshafts, underground ores)
underground_clutter = [
    'Infested_Stone', 'Packed_Mud', 'Dark_Oak_Fence', 'Dark_Oak_Planks',
    'Oak_Fence', 'Spruce_Fence', 'Birch_Fence', 'Ladder', 'Torch', 'Rail',
    'Deepslate', 'Bedrock', 'Iron_Ore', 'Coal_Ore', 'Copper_Ore',
    'Lapis_Ore', 'Redstone_Ore', 'Gold_Ore', 'Diamond_Ore', 'Emerald_Ore'
]

for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH':
        if any(u.lower() in obj.name.lower() for u in underground_clutter):
            bpy.data.objects.remove(obj, do_unlink=True)

# 4. Clean up sub-pixel flat ground litter (>120m) while keeping all trees and terrain intact
cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))
tiny_ground_litter = ['Leaf_Litter', 'Pink_Petals', 'Azure_Bluet', 'Dandelion', 'Oxeye_Daisy']

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH' and any(t.lower() in obj.name.lower() for t in tiny_ground_litter):
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        
        mw = obj.matrix_world
        del_faces = [f for f in bm.faces if (mw @ f.calc_center_median() - cam_pos).length > 120.0]
        if del_faces:
            bmesh.ops.delete(bm, geom=del_faces, context='FACES')
            bm.to_mesh(obj.data)
            obj.data.update()
        bm.free()

# 5. Planar Decimation (Limited Dissolve):
# Merges flat co-planar faces without ANY distortion, holes, or triangular tearing!
print("Applying Planar Decimation to merge coplanar faces...")
skip_planar = ['Campfire', 'Camera', 'Light', 'Water']
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH' and len(obj.data.polygons) > 0:
        if any(s.lower() in obj.name.lower() for s in skip_planar):
            continue
            
        mod = obj.modifiers.new(name='Planar_Decimate', type='DECIMATE')
        mod.decimate_type = 'DISSOLVE'
        mod.angle_limit = math.radians(2.0)
        mod.delimit = {'MATERIAL', 'SEAM'} # Preserve material boundaries and UVs
        
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier='Planar_Decimate')
        obj.select_set(False)

# 6. Fix Alpha transparency for all foliage
for mat in bpy.data.materials:
    if mat.use_nodes and mat.node_tree:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        main_tex = next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.name != 'Image Texture.001'), None)
        if bsdf and main_tex:
            mat.node_tree.links.new(main_tex.outputs['Alpha'], bsdf.inputs['Alpha'])
            if hasattr(mat, 'blend_method'):
                mat.blend_method = 'CLIP'

# 7. Export solid, seamless GLB directly
export_path = r"w:\\javascript practice projects\\Minecraft Themed weather app\\public\\3D models\\mountain_landscape.glb"
print(f"Exporting solid landscape to {export_path}...")

bpy.ops.object.select_all(action='DESELECT')
mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in mesh_objs:
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=export_path,
    export_format='GLB',
    use_selection=True,
    export_materials='EXPORT',
    export_apply=True
)

file_size_mb = os.path.getsize(export_path) / (1024 * 1024) if os.path.exists(export_path) else 0
total_faces = sum(len(o.data.polygons) for o in mesh_objs)

__result__ = {
    'status': 'Solid, Seamless Landscape Exported Successfully!',
    'file_path': export_path,
    'file_size_mb': f"{file_size_mb:.2f} MB",
    'total_faces': total_faces
}
`;

async function main() {
    console.log('Running Solid Void-Free Landscape Pipeline on PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 600000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
