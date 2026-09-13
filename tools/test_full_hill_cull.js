import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

x_min, x_max = -450, -330
y_min, y_max = 150, 400

target_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name in ['Dirt', 'Grass_Block', 'Diorite', 'Granite', 'Sand', 'Gravel']]

all_region_faces = []
for obj in target_objs:
    mw = obj.matrix_world
    for f in obj.data.polygons:
        wc = mw @ f.center
        if x_min <= wc.x <= x_max and y_min <= wc.y <= y_max:
            all_region_faces.append({
                'obj': obj.name,
                'poly_index': f.index,
                'wc': wc,
                'normal': f.normal
            })

# Build heightmap of the top surface
height_grid = {}
for item in all_region_faces:
    gx = round(item['wc'].x)
    gy = round(item['wc'].y)
    key = (gx, gy)
    if key not in height_grid or item['wc'].z > height_grid[key]:
        height_grid[key] = item['wc'].z

underground_faces = []
surface_faces = []

for item in all_region_faces:
    gx = round(item['wc'].x)
    gy = round(item['wc'].y)
    top_z = height_grid.get((gx, gy), item['wc'].z)
    
    # Check 3x3 neighborhood top_z to be robust against steep slopes
    local_top_z = top_z
    for dx in [-1, 0, 1]:
        for dy in [-1, 0, 1]:
            n_top = height_grid.get((gx + dx, gy + dy))
            if n_top is not None and n_top > local_top_z:
                local_top_z = n_top
                
    # If the face is at least 3m (3 blocks) below the local top surface, it is strictly underground/cave
    if (local_top_z - item['wc'].z) >= 3.0:
        underground_faces.append(item)
    else:
        surface_faces.append(item)

__result__ = {
    'total_faces_in_hill_region': len(all_region_faces),
    'underground_faces_detected': len(underground_faces),
    'surface_faces_protected': len(surface_faces),
    'underground_breakdown': {
        'Dirt': len([x for x in underground_faces if x['obj'] == 'Dirt']),
        'Grass_Block': len([x for x in underground_faces if x['obj'] == 'Grass_Block']),
        'Diorite': len([x for x in underground_faces if x['obj'] == 'Diorite']),
        'Gravel': len([x for x in underground_faces if x['obj'] == 'Gravel']),
    }
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
