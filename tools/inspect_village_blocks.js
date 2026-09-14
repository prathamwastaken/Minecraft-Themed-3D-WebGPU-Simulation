import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

village_block_keywords = [
    'plank', 'planks', 'stairs', 'slab', 'cobblestone', 'stone_brick', 'stone_bricks',
    'brick', 'bricks', 'glazed_terracotta', 'terracotta', 'stripped_', 'glass',
    'glass_pane', 'hay_block', 'mossy_cobblestone', 'mossy_stone_bricks'
]

# Explicitly PROTECT natural landscape elements, campfire, camera, trees, water
protected_keywords = [
    'campfire', 'camera', 'cherry', 'water', 'leaves', 'grass_block', 'dirt', 
    'sand', 'gravel', 'ore', 'calcite', 'dripstone'
]

# Note: We must distinguish pure 'Stone' from 'Stone_Bricks' or 'Stone_Stairs' or 'Stone_Slab'
# So 'Stone' itself is natural, but 'Stone_Stairs', 'Stone_Slab', 'Stone_Bricks' are village blocks.

matching_objs = []
for o in bpy.context.scene.objects:
    if o.type != 'MESH':
        continue
    name_lower = o.name.lower()
    
    if any(pk in name_lower for pk in protected_keywords):
        continue
    # Keep natural stone, granite, diorite, andesite, sandstone, deepslate, tuff, coal, copper, iron
    if name_lower in {'stone', 'granite', 'diorite', 'andesite', 'sandstone', 'deepslate', 'tuff', 'coal_block'}:
        continue
    if name_lower in {'oak_log', 'birch_log', 'spruce_log', 'acacia_log', 'dark_oak_log', 'cherry_log'}:
        continue
    if name_lower in {'oak_wood', 'birch_wood', 'spruce_wood', 'acacia_wood', 'dark_oak_wood', 'cherry_wood'}:
        continue
        
    if any(vk in name_lower for vk in village_block_keywords):
        matching_objs.append({
            'name': o.name,
            'faces': len(o.data.polygons)
        })

__result__ = {
    'total_matching_objects': len(matching_objs),
    'objects': matching_objs
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
