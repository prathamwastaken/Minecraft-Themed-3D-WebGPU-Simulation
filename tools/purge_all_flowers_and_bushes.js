import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

flower_and_bush_keywords = [
    'wildflower', 'wildflowers', 'dandelion', 'poppy', 'azure_bluet', 'cornflower',
    'tulip', 'peony', 'lilac', 'rose_bush', 'sunflower', 'lily_of_the_valley',
    'dead_bush', 'deadbush', 'bush', 'sweet_berry_bush', 'firefly_bush', 
    'oxeye_daisy', 'allium', 'blue_orchid', 'wither_rose', 'torchflower',
    'pitcher_plant', 'brown_mushroom', 'red_mushroom', 'sugar_cane'
]

# Explicitly protect campfire, camera, trees, water, and terrain blocks
protected_keywords = [
    'campfire', 'camera', 'leaves', 'log', 'wood', 'stone', 'dirt', 
    'grass_block', 'water', 'sand', 'gravel'
]

deleted_stats = {}
total_faces_removed = 0

objs_to_delete = []
for o in bpy.context.scene.objects:
    if o.type != 'MESH':
        continue
    name_lower = o.name.lower()
    
    if any(pk in name_lower for pk in protected_keywords):
        continue
        
    if any(fk in name_lower for fk in flower_and_bush_keywords):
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
    'status': 'All flowers, dead bushes, and ground plants removed across the map',
    'total_flower_faces_removed': total_faces_removed,
    'total_scene_faces_remaining': total_scene_faces,
    'deleted_objects': dict(sorted(deleted_stats.items(), key=lambda x: x[1], reverse=True))
}
`;

async function main() {
    console.log('Purging all flowers, dead bushes, and ground plants in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
