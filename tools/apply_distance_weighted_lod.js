import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import math

steve_x = -960.5
steve_y = 74.0
steve_z = -74.0

print("Applying Distance-Weighted LOD...")

PROTECTED_NAMES = ['campfire', 'spruce_wood', 'bee_nest', 'cherry_leaves', 'cherry_log', 'foliage', 'short_grass', 'tall_grass', 'water']

# For each large mesh (Oak_Leaves, Birch_Leaves, Grass_Block, Dirt, Stone):
# We split faces by distance:
# Zone 1 (<140m): 100% full original detail
# Zone 2 (140-260m): Decimate ratio 0.35
# Zone 3 (>260m): Decimate ratio 0.08 (low poly silhouette)

for o in list(bpy.context.scene.objects):
    if o.type != 'MESH' or not o.data or len(o.data.polygons) == 0:
        continue
    if any(k in o.name.lower() for k in PROTECTED_NAMES):
        continue

    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    
    mid_faces = []
    far_faces = []
    
    for f in bm.faces:
        c = f.calc_center_median()
        d = ((c.x - steve_x)**2 + (c.y - steve_y)**2 + (c.z - steve_z)**2)**0.5
        if d > 260.0:
            far_faces.append(f)
        elif d > 140.0:
            mid_faces.append(f)
            
    # If this mesh has significant mid/far faces, we separate them into LOD objects, decimate, and join back
    if len(mid_faces) + len(far_faces) > 500:
        # Create separate mesh for Far faces
        if len(far_faces) > 100:
            bm_far = bmesh.new()
            # extract far faces
            vert_map = {}
            for f in far_faces:
                new_verts = []
                for v in f.verts:
                    if v not in vert_map:
                        vert_map[v] = bm_far.verts.new(v.co)
                    new_verts.append(vert_map[v])
                try:
                    bm_far.faces.new(new_verts)
                except:
                    pass
            
            # delete from original bm
            bmesh.ops.delete(bm, geom=far_faces, context='FACES_ONLY')
            
            # create far object
            far_mesh = bpy.data.meshes.new(f"{o.name}_FAR_LOD")
            bm_far.to_mesh(far_mesh)
            bm_far.free()
            far_obj = bpy.data.objects.new(f"{o.name}_FAR_LOD", far_mesh)
            bpy.context.scene.collection.objects.link(far_obj)
            
            # copy materials
            for mat in o.data.materials:
                far_obj.data.materials.append(mat)
                
            # Decimate far object aggressively (ratio 0.08)
            mod = far_obj.modifiers.new(name="Far_LOD", type='DECIMATE')
            mod.ratio = 0.08
            bpy.context.view_layer.objects.active = far_obj
            try:
                bpy.ops.object.modifier_apply(modifier="Far_LOD")
            except Exception as e:
                print(f"Far LOD error: {e}")
                
        # Create separate mesh for Mid faces
        if len(mid_faces) > 100:
            bm_mid = bmesh.new()
            vert_map = {}
            for f in mid_faces:
                new_verts = []
                for v in f.verts:
                    if v not in vert_map:
                        vert_map[v] = bm_mid.verts.new(v.co)
                    new_verts.append(vert_map[v])
                try:
                    bm_mid.faces.new(new_verts)
                except:
                    pass
            
            bmesh.ops.delete(bm, geom=mid_faces, context='FACES_ONLY')
            
            mid_mesh = bpy.data.meshes.new(f"{o.name}_MID_LOD")
            bm_mid.to_mesh(mid_mesh)
            bm_mid.free()
            mid_obj = bpy.data.objects.new(f"{o.name}_MID_LOD", mid_mesh)
            bpy.context.scene.collection.objects.link(mid_obj)
            
            for mat in o.data.materials:
                mid_obj.data.materials.append(mat)
                
            # Decimate mid object (ratio 0.35)
            mod = mid_obj.modifiers.new(name="Mid_LOD", type='DECIMATE')
            mod.ratio = 0.35
            bpy.context.view_layer.objects.active = mid_obj
            try:
                bpy.ops.object.modifier_apply(modifier="Mid_LOD")
            except Exception as e:
                print(f"Mid LOD error: {e}")
                
        # Clean orphan verts in original bm
        orphan_verts = [v for v in bm.verts if len(v.link_faces) == 0]
        bmesh.ops.delete(bm, geom=orphan_verts, context='VERTS')
        bm.to_mesh(o.data)
        bm.free()
        o.data.update()
    else:
        bm.free()

print("Merging LOD objects back into main meshes...")
# Join corresponding LOD objects back into main base meshes
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH' and ('_FAR_LOD' in o.name or '_MID_LOD' in o.name):
        base_name = o.name.replace('_FAR_LOD', '').replace('_MID_LOD', '')
        target = bpy.data.objects.get(base_name)
        if target and target.type == 'MESH':
            bpy.ops.object.select_all(action='DESELECT')
            target.select_set(True)
            o.select_set(True)
            bpy.context.view_layer.objects.active = target
            bpy.ops.object.join()

remaining_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_faces = sum(len(o.data.polygons) for o in remaining_objs)

# Export Draco GLB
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
    'status': 'Distance-Weighted Distant Horizons LOD completed!',
    'remaining_objects': len(remaining_objs),
    'total_scene_faces': total_faces,
    'exported_size_mb': f"{file_size_mb:.2f} MB"
}
`;

async function main() {
    console.log('Running Distance-Weighted LOD pipeline in Blender...');
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 300000);
    console.log('Result:', JSON.stringify(res, null, 2));
}

main().catch(console.error);
