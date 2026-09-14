import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

grass_objs = []
for o in bpy.data.objects:
    name_lower = o.name.lower()
    if 'grass' in name_lower or 'flower' in name_lower or 'bush' in name_lower or 'dandelion' in name_lower or 'poppy' in name_lower:
        grass_objs.append({
            "name": o.name,
            "type": o.type,
            "polys": len(o.data.polygons) if o.type == 'MESH' and o.data else 0
        })

__result__ = {
    "grass_foliage_objs_in_blender": grass_objs
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log(JSON.stringify(res, null, 2));
}

main().catch(console.error);
