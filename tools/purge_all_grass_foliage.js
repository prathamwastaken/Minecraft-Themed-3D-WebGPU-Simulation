import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

# Identify plant grass objects (NOT Grass_Block)
grass_plant_names = {
    'short_grass', 'tall_grass', 'fern', 'large_fern', 'seagrass', 'tall_seagrass'
}

deleted_stats = {}
total_faces_removed = 0

objs_to_delete = []
for o in bpy.context.scene.objects:
    if o.type != 'MESH':
        continue
    name_lower = o.name.lower()
    # Explicitly protect Grass_Block
    if 'grass_block' in name_lower or 'block' in name_lower:
        continue
    if any(gpn == name_lower or gpn in name_lower.split('.') for gpn in grass_plant_names):
        objs_to_delete.append(o)

for o in objs_to_delete:
    name = o.name
    fc = len(o.data.polygons)
    total_faces_removed += fc
    deleted_stats[name] = fc
    bpy.data.objects.remove(o, do_unlink=True)

all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_scene_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'status': 'All grass plant foliage removed (Grass_Blocks strictly preserved)',
    'total_grass_faces_removed': total_faces_removed,
    'total_scene_faces_remaining': total_scene_faces,
    'deleted_grass_objects': deleted_stats
}
`;

async function main() {
    console.log('Purging all grass plant foliage in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
