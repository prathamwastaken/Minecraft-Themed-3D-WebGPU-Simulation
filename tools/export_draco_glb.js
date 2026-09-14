import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import os

export_path = r"w:\\javascript practice projects\\Minecraft Themed weather app\\public\\3D models\\mountain_landscape.glb"

bpy.ops.object.select_all(action='DESELECT')
mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in mesh_objs:
    o.select_set(True)

print(f"Exporting with Draco Compression to {export_path}...")
bpy.ops.export_scene.gltf(
    filepath=export_path,
    export_format='GLB',
    use_selection=True,
    export_materials='EXPORT',
    export_apply=False,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6
)

file_size_mb = os.path.getsize(export_path) / (1024 * 1024) if os.path.exists(export_path) else 0

__result__ = {
    'status': 'Draco Compressed GLB Exported Successfully!',
    'file_path': export_path,
    'file_size_mb': f"{file_size_mb:.2f} MB"
}
`;

async function main() {
    console.log('Exporting Draco Compressed GLB...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 300000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
