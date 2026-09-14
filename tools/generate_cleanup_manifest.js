import { runBlenderPy } from './run_blender_helper.js';
import fs from 'fs';

const pyScript = `
import bpy

min_x, max_x = -975.0, -945.0
min_y, max_y = 60.0, 90.0
min_z, max_z = 55.0, 95.0

objects_data = []

for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        name = o.name
        polys = len(o.data.polygons)
        verts = len(o.data.vertices)
        
        # Check if has vertices on the campfire ledge
        mw = o.matrix_world
        has_in_ledge = False
        ledge_verts = 0
        if verts > 0 and polys > 0:
            for v in o.data.vertices:
                wc = mw @ v.co
                if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y and min_z <= wc.z <= max_z:
                    has_in_ledge = True
                    ledge_verts += 1
                    if ledge_verts > 20:
                        break
                        
        objects_data.append({
            'name': name,
            'polys': polys,
            'verts': verts,
            'has_in_ledge': has_in_ledge
        })

objects_data.sort(key=lambda x: x['name'].lower())

__result__ = {
    'total_mesh_objects': len(objects_data),
    'objects': objects_data
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    const objs = res.output.objects;
    
    const categories = {
        "1. Village Building & Crafting Blocks (Recommend REMOVING elsewhere, KEEP on Ledge)": { defaultAction: "[REMOVE]", list: [] },
        "2. Underground, Ores, Glass & Cave Minerals (Recommend REMOVING elsewhere)": { defaultAction: "[REMOVE]", list: [] },
        "3. Farmland & Crops (Recommend REMOVING elsewhere)": { defaultAction: "[REMOVE]", list: [] },
        "4. Props, Furniture & Workstations (Recommend REMOVING elsewhere)": { defaultAction: "[REMOVE]", list: [] },
        "5. Natural Terrain & Rocks (Recommend KEEPING)": { defaultAction: "[KEEP]", list: [] },
        "6. Trees, Leaves & Natural Wood (Recommend KEEPING)": { defaultAction: "[KEEP]", list: [] },
        "7. Ground Foliage, Flowers & Water (Recommend KEEPING or Selective)": { defaultAction: "[KEEP]", list: [] },
        "8. Protected Campfire & Essentials (ALWAYS KEEP)": { defaultAction: "[KEEP]", list: [] }
    };
    
    const villageKeywords = ['door', 'fence', 'pressure_plate', 'sapling', 'planks', 'slab', 'stairs', 'cobblestone', 'bricks', 'stone_bricks', 'cracked_stone_bricks', 'mossy_cobblestone', 'mossy_stone_bricks', 'smooth_stone', 'mud_bricks', 'stripped_'];
    const undergroundKeywords = ['ore', 'lichen', 'calcite', 'glass', 'dripstone', 'sulfur', 'cinnabar', 'spawner', 'infested', 'netherrack', 'magma', 'obsidian', 'lava'];
    const farmKeywords = ['farmland', 'wheat', 'melon', 'pumpkin', 'hay_bale'];
    const propKeywords = ['bed', 'bell', 'bookshelf', 'brewing_stand', 'cartography_table', 'cauldron', 'chest', 'crafting_table', 'grindstone', 'lectern', 'stone_cutter', 'piston', 'blast_furnace', 'ladder', 'iron_bars', 'torch', 'carpet', 'glazed_terracotta', 'wall_banner'];
    const treeKeywords = ['leaves', 'log', 'wood'];
    const terrainKeywords = ['grass_block', 'stone', 'dirt', 'dirt_path', 'sand', 'sandstone', 'gravel', 'granite', 'diorite', 'andesite', 'clay', 'snow', 'snow_block', 'powder_snow', 'terracotta', 'podzol', 'coarse_dirt'];
    
    for (const o of objs) {
        const nLow = o.name.toLowerCase();
        
        if (nLow.includes('campfire') || nLow === 'fire' || nLow === 'firefly_bush' || nLow === 'bee_nest') {
            categories["8. Protected Campfire & Essentials (ALWAYS KEEP)"].list.push(o);
        } else if (villageKeywords.some(k => nLow.includes(k))) {
            categories["1. Village Building & Crafting Blocks (Recommend REMOVING elsewhere, KEEP on Ledge)"].list.push(o);
        } else if (undergroundKeywords.some(k => nLow.includes(k))) {
            categories["2. Underground, Ores, Glass & Cave Minerals (Recommend REMOVING elsewhere)"].list.push(o);
        } else if (farmKeywords.some(k => nLow.includes(k))) {
            categories["3. Farmland & Crops (Recommend REMOVING elsewhere)"].list.push(o);
        } else if (propKeywords.some(k => nLow.includes(k))) {
            categories["4. Props, Furniture & Workstations (Recommend REMOVING elsewhere)"].list.push(o);
        } else if (terrainKeywords.some(k => nLow.includes(k))) {
            categories["5. Natural Terrain & Rocks (Recommend KEEPING)"].list.push(o);
        } else if (treeKeywords.some(k => nLow.includes(k))) {
            categories["6. Trees, Leaves & Natural Wood (Recommend KEEPING)"].list.push(o);
        } else {
            categories["7. Ground Foliage, Flowers & Water (Recommend KEEPING or Selective)"].list.push(o);
        }
    }
    
    let md = `# Scene Cleanup Manifest & Action List\n\n`;
    md += `> **How to Use This File**:\n`;
    md += `> 1. Review the categories below.\n`;
    md += `> 2. Change \`[REMOVE]\` to \`[KEEP]\` for any object you wish to preserve.\n`;
    md += `> 3. Change \`[KEEP]\` to \`[REMOVE]\` for any object you wish to delete.\n`;
    md += `> 4. **Campfire Ledge Protection**: Any object with **🛡️ YES (Immune on Ledge)** is **100% immune** inside your campsite area (\`X in [-975, -945], Y in [60, 90]\`) even if marked \`[REMOVE]\` elsewhere.\n`;
    md += `> 5. Save the file and tell me when you're ready to execute!\n\n`;
    
    for (const [cat, data] of Object.entries(categories)) {
        md += `## ${cat}\n\n`;
        md += `| Action | Object Name | Faces | Verts | Campfire Ledge | Recommendation |\n`;
        md += `| :--- | :--- | :--- | :--- | :--- | :--- |\n`;
        
        for (const item of data.list) {
            const ledgeTag = item.has_in_ledge ? '🛡️ YES (Immune on Ledge)' : 'No';
            const rec = data.defaultAction === '[REMOVE]' ? 'Remove outside ledge' : 'Keep intact';
            md += `| ${data.defaultAction} | \`${item.name}\` | ${item.polys.toLocaleString()} | ${item.verts.toLocaleString()} | ${ledgeTag} | ${rec} |\n`;
        }
        md += `\n`;
    }
    
    fs.writeFileSync('CLEANUP_MANIFEST.md', md, 'utf8');
    console.log("Wrote CLEANUP_MANIFEST.md successfully!");
}

main().catch(console.error);
