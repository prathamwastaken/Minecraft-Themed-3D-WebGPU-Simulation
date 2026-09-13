import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

cursor = mathutils.Vector((-332.0, 274.36, 11.3))

dirt = bpy.data.objects.get('Dirt')
grass = bpy.data.objects.get('Grass_Block')
diorite = bpy.data.objects.get('Diorite')

# Let's find all terrain faces in 60m radius around cursor
area_faces = []
for obj in [dirt, grass, diorite]:
    if not obj:
        continue
    mw = obj.matrix_world
    for f in obj.data.polygons:
        wc = mw @ f.center
        if (wc - cursor).length <= 60:
            area_faces.append({
                'obj': obj.name,
                'poly_index': f.index,
                'wc': wc,
                'normal': f.normal
            })

# Build a top surface height map grid (resolution 1m x 1m)
height_grid = {}
for item in area_faces:
    # 1m voxel grid cell
    gx = round(item['wc'].x)
    gy = round(item['wc'].y)
    key = (gx, gy)
    if key not in height_grid or item['wc'].z > height_grid[key]:
        height_grid[key] = item['wc'].z

# A face is underground if:
# 1. Its Z is at least 3m below the top surface at its (X, Y)
# 2. OR its Z < 14.0 and the hill above it is at Z > 20.0
underground_candidates = []
surface_kept = []

for item in area_faces:
    gx = round(item['wc'].x)
    gy = round(item['wc'].y)
    top_z = height_grid.get((gx, gy), item['wc'].z)
    
    # Check if there is a ceiling above it
    is_underground = False
    if (top_z - item['wc'].z) >= 3.0 and item['wc'].z < 16.0:
        is_underground = True
        
    if is_underground:
        underground_candidates.append(item)
    else:
        surface_kept.append(item)

__result__ = {
    'total_faces_checked': len(area_faces),
    'underground_faces_detected': len(underground_candidates),
    'surface_faces_kept': len(surface_kept),
    'underground_by_obj': {
        'Dirt': len([x for x in underground_candidates if x['obj'] == 'Dirt']),
        'Grass_Block': len([x for x in underground_candidates if x['obj'] == 'Grass_Block']),
        'Diorite': len([x for x in underground_candidates if x['obj'] == 'Diorite']),
    },
    'sample_underground_z_range': [
        round(min(x['wc'].z for x in underground_candidates), 1) if underground_candidates else None,
        round(max(x['wc'].z for x in underground_candidates), 1) if underground_candidates else None
    ],
    'sample_surface_z_range': [
        round(min(x['wc'].z for x in surface_kept), 1) if surface_kept else None,
        round(max(x['wc'].z for x in surface_kept), 1) if surface_kept else None
    ]
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
