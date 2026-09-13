import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

cam_loc = mathutils.Vector((-960.46, 76.56, 77.62))

foliage_names = {
    'Cherry_Leaves', 'Oak_Leaves', 'Birch_Leaves', 'Dark_Oak_Leaves', 
    'Bush', 'Short_Grass', 'Tall_Seagrass', 'Seagrass', 'Pink_Petals', 
    'Campfire__4.001', 'Campfire__4', 'Stationary_Water', 'Stationary_Lava', 'Lily_Pad',
    'Brown_Mushroom', 'Red_Mushroom', 'Lilac', 'Peony', 'Lily_of_the_Valley',
    'Sugar_Cane', 'Vines', 'Firefly_Bush'
}

solid_mesh_objs = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and not any(fn.lower() in o.name.lower() for fn in foliage_names)
]

# 1. Build global top-surface heightmap across all solid terrain
height_grid = {}
all_solid_faces = []

for obj in solid_mesh_objs:
    mw = obj.matrix_world
    rot_mat = mw.to_3x3()
    for f in obj.data.polygons:
        wc = mw @ f.center
        wn = (rot_mat @ f.normal).normalized()
        gx = round(wc.x)
        gy = round(wc.y)
        key = (gx, gy)
        if key not in height_grid or wc.z > height_grid[key]:
            height_grid[key] = wc.z
            
        all_solid_faces.append({
            'obj': obj.name,
            'wc': wc,
            'wn': wn,
            'gx': gx,
            'gy': gy
        })

# 2. Evaluate faces
to_cull_underground = 0
to_cull_bottom = 0
to_cull_backfacing = 0
surface_kept = 0

for item in all_solid_faces:
    wc = item['wc']
    wn = item['wn']
    gx = item['gx']
    gy = item['gy']
    
    # 1. Bottom face check
    if wn.z < -0.7:
        to_cull_bottom += 1
        continue
        
    # 2. Underground depth check
    top_z = height_grid.get((gx, gy), wc.z)
    local_top_z = top_z
    for dx in [-1, 0, 1]:
        for dy in [-1, 0, 1]:
            n_top = height_grid.get((gx + dx, gy + dy))
            if n_top is not None and n_top > local_top_z:
                local_top_z = n_top
                
    if (local_top_z - wc.z) >= 3.0 and wc.z < 65.0:
        to_cull_underground += 1
        continue
        
    # 3. Back-facing check (facing away from Steve's camera)
    to_face = (wc - cam_loc).normalized()
    dist = (wc - cam_loc).length
    if dist > 25.0 and to_face.dot(wn) > 0.38:
        to_cull_backfacing += 1
        continue
        
    surface_kept += 1

total_scene_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'total_scene_faces_current': total_scene_faces,
    'total_solid_faces': len(all_solid_faces),
    'to_cull_bottom': to_cull_bottom,
    'to_cull_underground_caves': to_cull_underground,
    'to_cull_backfacing_away': to_cull_backfacing,
    'total_to_cull': to_cull_bottom + to_cull_underground + to_cull_backfacing,
    'surface_faces_kept': surface_kept,
    'projected_final_scene_faces': total_scene_faces - (to_cull_bottom + to_cull_underground + to_cull_backfacing)
}
`;

async function main() {
    console.log('Simulating full underground and camera visibility purge...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Simulation Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
