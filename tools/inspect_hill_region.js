import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

# Inspect all meshes in the region X in [-450, -330], Y in [150, 400]
x_min, x_max = -450, -330
y_min, y_max = 150, 400

objs_in_region = {}

for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        mw = o.matrix_world
        verts = [mw @ v.co for v in o.data.vertices]
        in_region = [v for v in verts if x_min <= v.x <= x_max and y_min <= v.y <= y_max]
        if in_region:
            objs_in_region[o.name] = {
                'total_faces': len(o.data.polygons),
                'verts_in_region': len(in_region),
                'min_z': round(min(v.z for v in in_region), 1),
                'max_z': round(max(v.z for v in in_region), 1),
            }

__result__ = {
    'region': {'x': [x_min, x_max], 'y': [y_min, y_max]},
    'objects': objs_in_region
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
