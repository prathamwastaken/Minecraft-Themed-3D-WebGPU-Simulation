import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

# Structure, village, man-made furniture, farm items, fences, doors, props
village_item_keywords = [
    'chest', 'grindstone', 'stone_cutter', 'stonecutter', 'cartography_table', 
    'crafting_table', 'blast_furnace', 'furnace', 'smoker', 'brewing_stand', 
    'cauldron', 'anvil', 'loom', 'composter', 'bed', 'bookshelf', 'bell',
    'door', 'trapdoor', 'fence', 'fence_gate', 'torch', 'wall_torch', 'lantern',
    'farmland', 'wheat', 'carrots', 'potatoes', 'beetroots', 'dirt_path',
    'pressure_plate', 'button', 'lever', 'banner', 'wall_banner', 'carpet',
    'hay_block', 'barrel', 'lectern', 'fletching_table', 'smithing_table'
]

# Explicitly PROTECT natural items and campfire/camera
protected_keywords = [
    'campfire', 'camera', 'cherry', 'water', 'leaves', 'log', 'wood', 
    'stone', 'dirt', 'grass_block', 'sand', 'gravel', 'diorite', 'andesite', 
    'granite', 'ore', 'flower', 'mushroom', 'bush', 'vines', 'lily'
]

deleted_stats = {}
total_faces_removed = 0

objs_to_delete = []
for o in bpy.context.scene.objects:
    if o.type != 'MESH':
        continue
    name_lower = o.name.lower()
    
    # Check if protected
    if any(pk in name_lower for pk in protected_keywords):
        continue
        
    # Check if it matches village/man-made items
    if any(vk in name_lower for vk in village_item_keywords):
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
    'status': 'All village structures, furniture, fences, doors, torches & farm items removed',
    'total_village_faces_removed': total_faces_removed,
    'total_scene_faces_remaining': total_scene_faces,
    'deleted_objects': dict(sorted(deleted_stats.items(), key=lambda x: x[1], reverse=True))
}
`;

async function main() {
    console.log('Purging all village structures and man-made items in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
