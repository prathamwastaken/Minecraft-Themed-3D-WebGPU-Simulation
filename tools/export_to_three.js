import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils
import os

export_path = r"w:\\javascript practice projects\\Minecraft Themed weather app\\public\\3D models\\mountain_landscape.glb"

# Deselect all, select only mesh objects
bpy.ops.object.select_all(action='DESELECT')
mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']

for o in mesh_objs:
    o.select_set(True)

print(f"Exporting {len(mesh_objs)} meshes to {export_path}...")
bpy.ops.export_scene.gltf(
    filepath=export_path,
    export_format='GLB',
    use_selection=True,
    export_materials='EXPORT',
    export_apply=True
)

file_size_mb = os.path.getsize(export_path) / (1024 * 1024) if os.path.exists(export_path) else 0

__result__ = {
    'status': 'GLB Exported Successfully!',
    'file_path': export_path,
    'file_size_mb': f"{file_size_mb:.2f} MB",
    'mesh_count': len(mesh_objs)
}
`;

async function main() {
    console.log('Exporting landscape from PC Blender to Three.js GLB...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 300000);
    console.log('Export Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
