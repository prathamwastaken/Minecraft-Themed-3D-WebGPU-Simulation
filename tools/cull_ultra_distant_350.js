import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh

steve_x = -960.5
steve_y = 74.0
steve_z = -74.0
max_dist = 350.0
max_dist_sq = max_dist * max_dist

mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data]
total_before = sum(len(o.data.polygons) for o in mesh_objs)
total_deleted = 0

for o in mesh_objs:
    # Preserve campfire ledge objects completely
    if any(k in o.name.lower() for k in ['campfire', 'spruce_wood', 'bee_nest']):
        continue

    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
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
    
    # Clean orphan vertices
    orphan_verts = [v for v in bm.verts if len(v.link_faces) == 0]
    bmesh.ops.delete(bm, geom=orphan_verts, context='VERTS')
    
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()

# Remove empty meshes with 0 faces
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH' and len(o.data.polygons) == 0:
        bpy.data.objects.remove(o, do_unlink=True)

remaining_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_after = sum(len(o.data.polygons) for o in remaining_objs)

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
    'total_faces_before': total_before,
    'total_faces_deleted': total_deleted,
    'total_faces_remaining': total_after,
    'reduction_percent': f"{((total_deleted / total_before) * 100):.1f}%",
    'remaining_active_meshes': len(remaining_objs),
    'exported_size_mb': f"{file_size_mb:.2f} MB"
}
`;

async function main() {
    console.log('Pruning ultra-distant geometry beyond 350 blocks in Blender...');
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 300000);
    console.log('Result:', JSON.stringify(res, null, 2));
}

main().catch(console.error);
