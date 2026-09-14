import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

mesh_objs = [(o.name, len(o.data.polygons)) for o in bpy.context.scene.objects if o.type == 'MESH']
mesh_objs.sort(key=lambda x: x[1], reverse=True)

__result__ = {
    "total_objects": len(mesh_objs),
    "total_faces": sum(x[1] for x in mesh_objs),
    "top_objects": mesh_objs[:10]
}
`;

async function main() {
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 30000);
    console.log("Current Blender state:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
