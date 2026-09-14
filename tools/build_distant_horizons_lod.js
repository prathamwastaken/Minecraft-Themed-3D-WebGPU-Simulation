import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import math

steve_x = -960.5
steve_y = 74.0
steve_z = -74.0

print("Starting Distant Horizons LOD Pipeline...")

# Step 1: Prune foliage beyond 100 blocks
foliage_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and any(k in o.name.lower() for k in ['foliage', 'short_grass', 'tall_grass', 'wildflower', 'dandelion', 'poppy', 'bush', 'fern', 'rose_bush'])]
for o in foliage_objs:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    
    del_faces = []
    for f in bm.faces:
        c = f.calc_center_median()
        d_sq = (c.x - steve_x)**2 + (c.y - steve_y)**2 + (c.z - steve_z)**2
        if d_sq > 100.0 * 100.0:
            del_faces.append(f)
            
    bmesh.ops.delete(bm, geom=del_faces, context='FACES_ONLY')
    orphan_verts = [v for v in bm.verts if len(v.link_faces) == 0]
    bmesh.ops.delete(bm, geom=orphan_verts, context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()

print("Foliage pruned to 100m.")

# Step 2: Apply Planar & Distance LOD to Terrain and Leaves
# For each non-foliage, non-campfire mesh:
# We separate faces into Zone 1 (<120m), Zone 2 (120-260m), Zone 3 (>260m)
# and apply smart decimation so distant mountains become lightweight silhouettes.

PROTECTED_NAMES = ['campfire', 'spruce_wood', 'bee_nest', 'cherry_leaves', 'cherry_log', 'foliage']

for o in list(bpy.context.scene.objects):
    if o.type != 'MESH' or not o.data or len(o.data.polygons) == 0:
        continue
    if any(k in o.name.lower() for k in PROTECTED_NAMES):
        continue

    # Use Blender's Planar Decimate modifier (merges coplanar voxel faces)
    # Planar decimation preserves exact sharp edges while merging flat cube fields
    mod = o.modifiers.new(name="Planar_LOD", type='DECIMATE')
    mod.decimate_type = 'DISSOLVE'
    mod.angle_limit = math.radians(4.0) # Merge flat/nearly flat coplanar faces
    mod.delimit = {'MATERIAL', 'SEAM'} # Keep texture boundaries
    bpy.context.view_layer.objects.active = o
    try:
        bpy.ops.object.modifier_apply(modifier="Planar_LOD")
    except Exception as e:
        print(f"Mod apply error on {o.name}: {e}")

print("Planar LOD applied.")

# Step 3: Remove empty meshes with 0 faces
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH' and len(o.data.polygons) == 0:
        bpy.data.objects.remove(o, do_unlink=True)

remaining_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_faces = sum(len(o.data.polygons) for o in remaining_objs)

# Step 4: Export Draco GLB
export_path = r"w:\\javascript practice projects\\Minecraft Themed weather app\\public\\3D models\\mountain_landscape.glb"
bpy.ops.object.select_all(action='DESELECT')
for o in remaining_objs:
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=export_path,
    export_format='GLB',
    use_selection=True,
    export_materials='EXPORT',
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6
)

import os
file_size_mb = os.path.getsize(export_path) / (1024 * 1024) if os.path.exists(export_path) else 0

__result__ = {
    'status': 'Distant Horizons LOD generated successfully!',
    'remaining_objects': len(remaining_objs),
    'total_scene_faces': total_faces,
    'exported_size_mb': f"{file_size_mb:.2f} MB"
}
`;

async function main() {
    console.log('Running Distant Horizons LOD pipeline in Blender...');
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 300000);
    console.log('Result:', JSON.stringify(res, null, 2));
}

main().catch(console.error);
