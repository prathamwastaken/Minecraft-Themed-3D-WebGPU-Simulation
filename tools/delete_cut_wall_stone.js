import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

# Delete the large underground cut wall Stone object (24,689 faces) 
# while keeping Stone.001 (49 faces on Steve's cliff ledge)
stone_obj = bpy.data.objects.get('Stone')
purged_stone_faces = 0

if stone_obj:
    purged_stone_faces = len(stone_obj.data.polygons)
    bpy.data.objects.remove(stone_obj, do_unlink=True)

remaining_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
remaining_objs = sum(1 for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Underground stone cut wall object removed successfully!',
    'purged_stone_faces': purged_stone_faces,
    'remaining_faces': remaining_faces,
    'remaining_mesh_objects': remaining_objs
}
`;

async function main() {
    console.log('Deleting underground stone cut wall in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Purge Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
