import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

center = mathutils.Vector((-3.5, -0.5, 72.0)) # Note Blender coordinates vs Three.js

# Let's check objects and their bounding box centers
info = []
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH' and len(obj.data.vertices) > 0:
        # get global bbox or sample vertices
        mw = obj.matrix_world
        verts = [mw @ v.co for v in obj.data.vertices[:min(100, len(obj.data.vertices))]]
        xs = [v.x for v in verts]
        ys = [v.y for v in verts]
        zs = [v.z for v in verts]
        info.append({
            'name': obj.name,
            'faces': len(obj.data.polygons),
            'sample_x': (min(xs) + max(xs))/2,
            'sample_y': (min(ys) + max(ys))/2,
            'sample_z': (min(zs) + max(zs))/2,
        })

__result__ = {
    'total_objects': len(info),
    'sample_info': sorted(info, key=lambda x: x['faces'], reverse=True)[:15]
}
`;

async function main() {
    const result = await runBlenderPy(script);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
