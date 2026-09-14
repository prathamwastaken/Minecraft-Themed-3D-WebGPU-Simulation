import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

underwater_names = {
    'kelp', 'seagrass', 'tall_seagrass', 'sea_pickle', 'bubble_column'
}

deleted_stats = {}
total_faces_removed = 0

objs_to_delete = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and any(un in o.name.lower() for un in underwater_names)
]

for o in objs_to_delete:
    name = o.name
    fc = len(o.data.polygons)
    total_faces_removed += fc
    deleted_stats[name] = fc
    bpy.data.objects.remove(o, do_unlink=True)

all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_scene_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'status': 'All underwater foliage & items deleted across the entire map',
    'total_faces_removed': total_faces_removed,
    'total_scene_faces_remaining': total_scene_faces,
    'deleted_objects': deleted_stats
}
`;

async function main() {
    console.log('Purging all underwater foliage across the map in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
