import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

all_objs = []
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        all_objs.append((o.name, len(o.data.polygons)))

# Sort by polygon count descending
all_objs.sort(key=lambda x: x[1], reverse=True)

__result__ = {
    'total_objects': len(all_objs),
    'objects': all_objs
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("All meshes in scene:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
