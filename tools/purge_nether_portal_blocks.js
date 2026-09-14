import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

nether_portal_keywords = [
    'obsidian', 'crying_obsidian', 'netherrack', 'magma_block', 'magma',
    'stationary_lava', 'flowing_lava', 'lava', 'block_of_gold', 'gold_block',
    'nether_brick', 'nether_bricks', 'soul_sand', 'soul_soil', 'blackstone',
    'gilded_blackstone', 'chiseled_nether_bricks', 'cracked_nether_bricks'
]

protected_keywords = ['campfire', 'camera']

deleted_stats = {}
total_faces_removed = 0

objs_to_delete = []
for o in bpy.context.scene.objects:
    if o.type != 'MESH':
        continue
    name_lower = o.name.lower()
    
    if any(pk in name_lower for pk in protected_keywords):
        continue
        
    if any(nk in name_lower for nk in nether_portal_keywords):
        objs_to_delete.append(o)

for o in objs_to_delete:
    name = o.name
    fc = len(o.data.polygons)
    total_faces_removed += fc
    deleted_stats[name] = fc
    bpy.data.objects.remove(o, do_unlink=True)

all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_current_faces = sum(len(o.data.polygons) for o in all_mesh_objs)
total_current_verts = sum(len(o.data.vertices) for o in all_mesh_objs)

# Master OBJ Original counts from OBJ file header
original_faces = 3741452
original_verts = 8110642

__result__ = {
    'status': 'All abandoned Nether portals and nether/lava/gold blocks removed',
    'total_nether_faces_removed': total_faces_removed,
    'deleted_objects': deleted_stats,
    'stats_comparison': {
        'original_faces': original_faces,
        'current_faces': total_current_faces,
        'faces_culled': original_faces - total_current_faces,
        'faces_culled_percent': round(((original_faces - total_current_faces) / original_faces) * 100, 2),
        'original_verts': original_verts,
        'current_verts': total_current_verts,
        'verts_culled': original_verts - total_current_verts,
        'verts_culled_percent': round(((original_verts - total_current_verts) / original_verts) * 100, 2),
        'total_mesh_objects_remaining': len(all_mesh_objs)
    }
}
`;

async function main() {
    console.log('Purging abandoned nether portals and computing scene stats in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
