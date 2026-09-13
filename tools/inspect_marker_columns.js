import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

cursor = mathutils.Vector((-332.0, 274.36, 11.3))

dirt = bpy.data.objects.get('Dirt')
grass = bpy.data.objects.get('Grass_Block')

# Let's inspect the structure of faces in a 40m radius around cursor
sample_faces = []

# Collect all faces in area
for obj in [dirt, grass]:
    if not obj:
        continue
    mw = obj.matrix_world
    for f in obj.data.polygons:
        wc = mw @ f.center
        if (wc - cursor).length <= 40:
            sample_faces.append({
                'obj': obj.name,
                'center': [round(wc.x, 2), round(wc.y, 2), round(wc.z, 2)],
                'normal': [round(f.normal.x, 2), round(f.normal.y, 2), round(f.normal.z, 2)]
            })

# Let's check min and max Z at different (X, Y) clusters
xy_grid = {}
for sf in sample_faces:
    key = (round(sf['center'][0] / 2) * 2, round(sf['center'][1] / 2) * 2)
    if key not in xy_grid:
        xy_grid[key] = []
    xy_grid[key].append(sf)

grid_summary = []
for k, faces in list(xy_grid.items())[:15]:
    z_vals = [f['center'][2] for f in faces]
    grid_summary.append({
        'grid_xy': k,
        'count': len(faces),
        'min_z': min(z_vals),
        'max_z': max(z_vals),
        'z_spread': round(max(z_vals) - min(z_vals), 2),
        'faces': faces[:4]
    })

__result__ = {
    'total_faces_in_40m': len(sample_faces),
    'sample_grid_columns': grid_summary
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
