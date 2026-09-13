import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))

def compute_weight(dist):
    # 0 - 35m: 1.0 (Full detail)
    # 35 - 120m: 1.0 -> 0.5
    # 120 - 300m: 0.5 -> 0.1
    # 300m+: 0.0 (Max decimate)
    if dist <= 35.0:
        return 1.0
    elif dist <= 120.0:
        return 1.0 - 0.5 * ((dist - 35.0) / 85.0)
    elif dist <= 300.0:
        return 0.5 - 0.4 * ((dist - 120.0) / 180.0)
    else:
        return 0.0

test_objs = ['Grass_Block', 'Stone']
results = []

for name in test_objs:
    obj = bpy.data.objects.get(name)
    if not obj:
        continue
    
    orig_faces = len(obj.data.polygons)
    mw = obj.matrix_world
    
    # 1. Create or get vertex group
    vg = obj.vertex_groups.get('LOD_Distance')
    if not vg:
        vg = obj.vertex_groups.new(name='LOD_Distance')
    
    # 2. Assign weights per vertex
    for i, v in enumerate(obj.data.vertices):
        world_v = mw @ v.co
        d = (world_v - cam_pos).length
        w = compute_weight(d)
        vg.add([i], w, 'REPLACE')
        
    # 3. Add Decimate modifier using the vertex group
    mod = obj.modifiers.get('LOD_Decimate')
    if not mod:
        mod = obj.modifiers.new(name='LOD_Decimate', type='DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = 0.08 # 8% on far horizon
    mod.vertex_group = 'LOD_Distance'
    mod.invert_vertex_group = True # Low weight in group = high decimation
    
    results.append({
        'name': name,
        'original_faces': orig_faces,
        'modifier_added': True
    })

__result__ = {
    'status': 'LOD Distance Weights and Decimate Modifier assigned to test objects',
    'objects': results
}
`;

async function main() {
    console.log('Testing Progressive LOD on Grass_Block and Stone...');
    const result = await runBlenderPy(script);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
