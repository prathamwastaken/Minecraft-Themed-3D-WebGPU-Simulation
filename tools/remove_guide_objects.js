import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import gc

guide_names = ["CAMERA_VIEW_GUIDE", "VIEWPORT_LOOK_GUIDE"]
removed = []

for name in guide_names:
    obj = bpy.data.objects.get(name)
    if obj:
        mesh_data = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if mesh_data and mesh_data.users == 0:
            bpy.data.meshes.remove(mesh_data)
        removed.append(name)

gc.collect()

__result__ = {
    "removed_guides": removed
}
`;

async function main() {
    console.log("Removing camera and viewport guide objects...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
