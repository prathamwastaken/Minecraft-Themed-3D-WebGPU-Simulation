import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))

def compute_weight(dist):
    # 0 - 35m: 1.0 (Full 100% voxel detail)
    # 35 - 100m: 1.0 -> 0.4
    # 100 - 300m: 0.4 -> 0.08
    # 300m+: 0.0 (Max decimate 5-8% ratio)
    if dist <= 35.0:
        return 1.0
    elif dist <= 100.0:
        return 1.0 - 0.6 * ((dist - 35.0) / 65.0)
    elif dist <= 300.0:
        return 0.4 - 0.32 * ((dist - 100.0) / 200.0)
    else:
        return 0.0

# Skip items like Campfire or Camera
skip_names = ['Campfire', 'Camera']

processed = []
for obj in bpy.context.scene.objects:
    if obj.type != 'MESH':
        continue
    if any(s.lower() in obj.name.lower() for s in skip_names):
        continue
    if len(obj.data.polygons) == 0:
        continue

    orig_faces = len(obj.data.polygons)
    mw = obj.matrix_world
    
    # 1. Create / update vertex group
    vg = obj.vertex_groups.get('LOD_Distance')
    if not vg:
        vg = obj.vertex_groups.new(name='LOD_Distance')
        
    for i, v in enumerate(obj.data.vertices):
        world_v = mw @ v.co
        d = (world_v - cam_pos).length
        w = compute_weight(d)
        vg.add([i], w, 'REPLACE')
        
    # 2. Add / configure Decimate modifier
    mod = obj.modifiers.get('LOD_Decimate')
    if not mod:
        mod = obj.modifiers.new(name='LOD_Decimate', type='DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = 0.06 # 6% for far horizon
    mod.vertex_group = 'LOD_Distance'
    mod.invert_vertex_group = True
    
    processed.append({'name': obj.name, 'orig_faces': orig_faces})

__result__ = {
    'processed_mesh_count': len(processed),
    'status': 'Progressive distance LOD modifiers applied across all terrain meshes!'
}
`;

async function main() {
    console.log('Applying progressive distance LOD to all terrain meshes in Blender...');
    const result = await runBlenderPy(script);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
