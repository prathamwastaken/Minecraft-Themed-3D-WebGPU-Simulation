import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import math

# Steve cliff position in Blender coordinates
steve_x = -960.5
steve_y = 74.0
steve_z = -74.0
max_dist = 100.0
max_dist_sq = max_dist * max_dist

# Find all foliage objects in Blender
foliage_objs = []
for o in bpy.data.objects:
    if o.type == 'MESH':
        name_lower = o.name.lower()
        if any(k in name_lower for k in ['foliage', 'short_grass', 'tall_grass', 'wildflower', 'dandelion', 'poppy', 'bush', 'fern', 'rose_bush']):
            foliage_objs.append(o)

total_before = sum(len(o.data.polygons) for o in foliage_objs)
total_deleted = 0

for o in foliage_objs:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        # Calculate face centroid distance from Steve
        cx = f.calc_center_median().x
        cy = f.calc_center_median().y
        cz = f.calc_center_median().z
        
        dx = cx - steve_x
        dy = cy - steve_y
        dz = cz - steve_z
        d_sq = dx*dx + dy*dy + dz*dz
        
        if d_sq > max_dist_sq:
            faces_to_delete.append(f)
            
    total_deleted += len(faces_to_delete)
    bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES_ONLY')
    
    # Delete unused isolated vertices
    orphan_verts = [v for v in bm.verts if len(v.link_faces) == 0]
    bmesh.ops.delete(bm, geom=orphan_verts, context='VERTS')
    
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()

total_after = sum(len(o.data.polygons) for o in foliage_objs)

# Export clean Draco GLB
export_path = r"w:\\javascript practice projects\\Minecraft Themed weather app\\public\\3D models\\mountain_landscape.glb"
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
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
    'foliage_faces_before': total_before,
    'foliage_faces_deleted': total_deleted,
    'foliage_faces_kept_within_100_blocks': total_after,
    'total_scene_faces': sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'),
    'exported_size_mb': f"{file_size_mb:.2f} MB"
}
`;

async function main() {
    console.log('Pruning foliage in Blender to 100 blocks and exporting GLB...');
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 300000);
    console.log('Result:', JSON.stringify(res, null, 2));
}

main().catch(console.error);
