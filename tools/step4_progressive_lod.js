import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

print("--- STEP 4: PROGRESSIVE RADIAL DISTANCE LOD (MESH-BY-MESH) ---")

cam_pos = mathutils.Vector((-960.5, 76.5, 77.62))

def compute_weight(dist):
    if dist <= 35.0:
        return 1.0
    elif dist <= 100.0:
        return 1.0 - 0.6 * ((dist - 35.0) / 65.0)
    elif dist <= 300.0:
        return 0.4 - 0.32 * ((dist - 100.0) / 200.0)
    else:
        return 0.0

skip_names = ['Campfire', 'Water', 'Camera', 'Sun', 'Light']

processed = []
for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue
    if any(s.lower() in obj.name.lower() for s in skip_names):
        continue
        
    orig_f = len(obj.data.polygons)
    mw = obj.matrix_world
    
    # 1. Assign distance vertex weights
    vg = obj.vertex_groups.get('LOD_Distance')
    if not vg:
        vg = obj.vertex_groups.new(name='LOD_Distance')
    
    for i, v in enumerate(obj.data.vertices):
        world_v = mw @ v.co
        d = (world_v - cam_pos).length
        w = compute_weight(d)
        vg.add([i], w, 'REPLACE')
        
    # 2. Add Decimate Modifier
    mod = obj.modifiers.new(name='LOD_Decimate', type='DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = 0.08
    mod.vertex_group = 'LOD_Distance'
    mod.invert_vertex_group = True
    
    # 3. Apply modifier directly
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier='LOD_Decimate')
    obj.select_set(False)
    
    final_f = len(obj.data.polygons)
    processed.append({
        'name': obj.name,
        'orig': orig_f,
        'final': final_f,
        'reduction': f"{((1 - final_f/orig_f)*100):.1f}%" if orig_f > 0 else "0%"
    })

remaining_polys = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
remaining_verts = sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Progressive Distance LOD Applied Successfully!',
    'processed_objects_count': len(processed),
    'remaining_total_polygons': remaining_polys,
    'remaining_total_vertices': remaining_verts,
    'top_decimated': sorted(processed, key=lambda x: x['orig'], reverse=True)[:10]
}
`;

async function main() {
    console.log('Running Step 4: Progressive Radial Distance LOD (Mesh-by-Mesh)...');
    const result = await runBlenderPy(script);
    console.log('Step 4 Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
