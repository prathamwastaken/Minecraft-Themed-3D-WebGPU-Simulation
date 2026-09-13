import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

# 1. Switch 3D Viewport to Camera View and Material Preview
for window in bpy.context.window_manager.windows:
    for area in window.screen.areas:
        if area.type == 'VIEW_3D':
            for space in area.spaces:
                if space.type == 'VIEW_3D':
                    space.region_3d.view_perspective = 'CAMERA'
                    space.shading.type = 'MATERIAL'

# 2. Gather stats
stats = []
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        f = len(obj.data.polygons)
        if f > 0:
            stats.append({'name': obj.name, 'faces': f})

campfires = [o.name for o in bpy.context.scene.objects if 'campfire' in o.name.lower()]

__result__ = {
    'total_objects': len(bpy.context.scene.objects),
    'total_faces': sum(s['faces'] for s in stats),
    'top_10_meshes': sorted(stats, key=lambda x: x['faces'], reverse=True)[:10],
    'campfires': campfires,
    'camera_location': list(bpy.context.scene.camera.location) if bpy.context.scene.camera else None
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Viewport and stats result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
