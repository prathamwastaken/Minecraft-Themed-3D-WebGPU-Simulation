import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

# Keywords that define man-made / village / crafting table / unnatural items
unnatural_keywords = [
    'door', 'fence', 'pressure_plate', 'sapling', 'planks',
    'slab', 'stairs', 'wall_banner', 'carpet', 'glazed_terracotta',
    'bed', 'bell', 'bookshelf', 'brewing_stand', 'cartography_table',
    'cauldron', 'chest', 'crafting_table', 'grindstone', 'lectern',
    'stone_cutter', 'piston', 'blast_furnace', 'ladder', 'iron_bars',
    'torch', 'hay_bale', 'farmland', 'wheat', 'melon', 'pumpkin',
    'cobblestone', 'bricks', 'stone_bricks', 'cracked_stone_bricks',
    'mossy_cobblestone', 'mossy_stone_bricks', 'smooth_stone', 'mud_bricks',
    'stripped_', 'wood'
]

# Specifically preserve natural items and campfire
protected_exact = ['campfire__4', 'campfire__4.001', 'camera', 'light']

to_purge = []
to_keep = []

for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        n_low = o.name.lower()
        if n_low in protected_exact:
            to_keep.append((o.name, len(o.data.polygons), "PROTECTED"))
            continue
            
        is_unnatural = any(k in n_low for k in unnatural_keywords)
        
        # Make sure Acacia_Wood is caught while Acacia_Log is preserved
        if 'log' in n_low and 'stripped' not in n_low:
            is_unnatural = False
            
        if is_unnatural:
            to_purge.append((o.name, len(o.data.polygons)))
        else:
            to_keep.append((o.name, len(o.data.polygons), "NATURE"))

__result__ = {
    'to_purge': to_purge,
    'to_keep': to_keep
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Classification check:");
    console.log("TO PURGE (" + res.output.to_purge.length + " objects):", JSON.stringify(res.output.to_purge, null, 2));
    console.log("TO KEEP (" + res.output.to_keep.length + " objects):", JSON.stringify(res.output.to_keep, null, 2));
}

main().catch(console.error);
