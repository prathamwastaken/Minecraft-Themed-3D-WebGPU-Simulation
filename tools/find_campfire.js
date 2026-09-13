import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy

campfires = [obj for obj in bpy.context.scene.objects if 'Campfire' in obj.name or 'campfire' in obj.name.lower()]
info = []
for c in campfires:
    mw = c.matrix_world
    verts = [mw @ v.co for v in c.data.vertices]
    if verts:
        min_x = min(v.x for v in verts)
        max_x = max(v.x for v in verts)
        min_y = min(v.y for v in verts)
        max_y = max(v.y for v in verts)
        min_z = min(v.z for v in verts)
        max_z = max(v.z for v in verts)
        info.append({
            'name': c.name,
            'center': [(min_x+max_x)/2, (min_y+max_y)/2, (min_z+max_z)/2],
            'bounds': {'x': [min_x, max_x], 'y': [min_y, max_y], 'z': [min_z, max_z]}
        })

# Also check camera if exists
cams = [{'name': c.name, 'loc': list(c.location)} for c in bpy.context.scene.objects if c.type == 'CAMERA']

__result__ = {
    'campfires': info,
    'cameras': cams
}
`;

async function main() {
    const result = await runBlenderPy(script);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
