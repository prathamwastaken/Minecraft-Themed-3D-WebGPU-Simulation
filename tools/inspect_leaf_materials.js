import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

# Check material settings for tree leaves
leaf_mats = [m for m in bpy.data.materials if any(k in m.name.lower() for k in ['leaf', 'leaves'])]
mat_info = []

for m in leaf_mats:
    mat_info.append({
        'name': m.name,
        'blend_method': m.blend_method if hasattr(m, 'blend_method') else None,
        'shadow_method': m.shadow_method if hasattr(m, 'shadow_method') else None,
        'use_backface_culling': m.use_backface_culling
    })

__result__ = {
    'leaf_materials': mat_info
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Leaf materials in Blender:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
