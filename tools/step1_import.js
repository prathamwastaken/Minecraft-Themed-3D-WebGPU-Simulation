import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import os

print("--- STEP 1: IMPORTING RENDER.OBJ ---")
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

obj_path = "/sdcard/Download/blender/perfect place render/render.obj"
print(f"Loading from {obj_path}...")
bpy.ops.wm.obj_import(filepath=obj_path)

mesh_count = sum(1 for o in bpy.context.scene.objects if o.type == 'MESH')
poly_count = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'OBJ Imported Successfully!',
    'mesh_objects': mesh_count,
    'total_polygons': poly_count
}
`;

async function main() {
    console.log('Sending Step 1 (Import render.obj) to Blender...');
    const result = await runBlenderPy(script);
    console.log('Import Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
