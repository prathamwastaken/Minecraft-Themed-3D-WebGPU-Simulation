import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils

cx = -982.0
cy = 105.5
cz = 62.95

# Search in a radius around the cursor (e.g. radius 15 blocks in X/Y, all Z heights)
search_radius = 15.0

stone_faces = []
dirt_faces = []
grass_faces = []

for name, lst in [('Stone', stone_faces), ('Dirt', dirt_faces), ('Grass_Block', grass_faces)]:
    obj = bpy.data.objects.get(name)
    if obj and len(obj.data.polygons) > 0:
        mw = obj.matrix_world
        rot_mat = mw.to_3x3()
        for f in obj.data.polygons:
            wc = mw @ f.center
            if (wc.x - cx)**2 + (wc.y - cy)**2 <= search_radius**2:
                wn = (rot_mat @ f.normal).normalized()
                lst.append({
                    'center': [round(wc.x, 2), round(wc.y, 2), round(wc.z, 2)],
                    'normal': [round(wn.x, 2), round(wn.y, 2), round(wn.z, 2)],
                    'area': f.area
                })

__result__ = {
    'cursor': [cx, cy, cz],
    'stone_faces_count': len(stone_faces),
    'stone_faces_sample': stone_faces[:30],
    'dirt_faces_count': len(dirt_faces),
    'grass_faces_count': len(grass_faces)
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Stone line inspection result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
