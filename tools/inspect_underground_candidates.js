import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

candidates = []
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        name = o.name
        n_low = name.lower()
        polys = len(o.data.polygons)
        
        # Check if matches ores, lichen, calcite, glass, dripstone, spawners, etc.
        is_target = False
        if 'ore' in n_low:
            is_target = True
        elif 'lichen' in n_low:
            is_target = True
        elif 'calcite' in n_low:
            is_target = True
        elif 'glass' in n_low:
            is_target = True
        elif 'dripstone' in n_low:
            is_target = True
        elif 'infested' in n_low:
            is_target = True
        elif 'spawner' in n_low:
            is_target = True
        elif 'sulfur' in n_low or 'cinnabar' in n_low:
            is_target = True
            
        candidates.append({
            'name': name,
            'polys': polys,
            'is_target': is_target
        })

__result__ = {
    'all_mesh_objects': candidates
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Inspection result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
