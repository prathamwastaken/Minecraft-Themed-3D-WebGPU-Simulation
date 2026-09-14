import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

village_block_keywords = [
    'plank', 'planks', 'stairs', 'slab', 'cobblestone', 'stone_brick', 'stone_bricks',
    'brick', 'bricks', 'glazed_terracotta', 'terracotta', 'stripped_', 'glass',
    'glass_pane', 'hay_block', 'mossy_cobblestone', 'mossy_stone_bricks'
]

protected_keywords = [
    'campfire', 'camera', 'cherry', 'water', 'leaves', 'grass_block', 'dirt', 
    'sand', 'gravel', 'ore', 'calcite', 'dripstone'
]

objs_to_delete = []
deleted_stats = {}
total_faces_removed = 0

for o in bpy.context.scene.objects:
    if o.type != 'MESH':
        continue
    name_lower = o.name.lower()
    
    if any(pk in name_lower for pk in protected_keywords):
        continue
    if name_lower in {'stone', 'granite', 'diorite', 'andesite', 'sandstone', 'deepslate', 'tuff', 'coal_block'}:
        continue
    if name_lower in {'oak_log', 'birch_log', 'spruce_log', 'acacia_log', 'dark_oak_log', 'cherry_log'}:
        continue
    if name_lower in {'oak_wood', 'birch_wood', 'spruce_wood', 'acacia_wood', 'dark_oak_wood', 'cherry_wood'}:
        continue
        
    if any(vk in name_lower for vk in village_block_keywords):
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
    'status': 'All village building blocks (stairs, planks, slabs, bricks, glass, cobblestone) removed',
    'total_faces_removed': total_faces_removed,
    'total_scene_faces_remaining': total_scene_faces,
    'deleted_objects': dict(sorted(deleted_stats.items(), key=lambda x: x[1], reverse=True)[:20])
}
`;

async function main() {
    console.log('Purging all village building blocks in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
