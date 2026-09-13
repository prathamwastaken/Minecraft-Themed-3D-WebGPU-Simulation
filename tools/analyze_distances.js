import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils
import math

cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))

ranges = {
    '0_to_30m': 0,
    '30_to_100m': 0,
    '100_to_300m': 0,
    '300_to_600m': 0,
    '600m_plus': 0
}

all_min = [999999, 999999, 999999]
all_max = [-999999, -999999, -999999]

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        mw = obj.matrix_world
        for poly in obj.data.polygons:
            v_idx = poly.vertices[0]
            v_world = mw @ obj.data.vertices[v_idx].co
            all_min[0] = min(all_min[0], v_world.x)
            all_min[1] = min(all_min[1], v_world.y)
            all_min[2] = min(all_min[2], v_world.z)
            all_max[0] = max(all_max[0], v_world.x)
            all_max[1] = max(all_max[1], v_world.y)
            all_max[2] = max(all_max[2], v_world.z)
            
            d = (v_world - cam_pos).length
            if d <= 30:
                ranges['0_to_30m'] += 1
            elif d <= 100:
                ranges['30_to_100m'] += 1
            elif d <= 300:
                ranges['100_to_300m'] += 1
            elif d <= 600:
                ranges['300_to_600m'] += 1
            else:
                ranges['600m_plus'] += 1

__result__ = {
    'world_bounds_min': all_min,
    'world_bounds_max': all_max,
    'face_distance_distribution': ranges
}
`;

async function main() {
    const result = await runBlenderPy(script);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
