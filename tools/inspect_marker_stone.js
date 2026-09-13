import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

marker = mathutils.Vector((-841.8207, -17.9914, 18.6149))

# Let's inspect mesh objects and faces around this marker
info = []
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        mw = obj.matrix_world
        near_faces = 0
        z_values = []
        for f in obj.data.polygons:
            c = mw @ f.center
            # check within 40m radius of marker
            if (c - marker).length <= 50.0:
                near_faces += 1
                z_values.append(c.z)
        if near_faces > 0:
            info.append({
                'name': obj.name,
                'faces_near_marker': near_faces,
                'min_z': min(z_values),
                'max_z': max(z_values)
            })

__result__ = {
    'marker': list(marker),
    'objects_near_marker': sorted(info, key=lambda x: x['faces_near_marker'], reverse=True)
}
`;

async function main() {
    console.log('Inspecting underground stone around marker...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Inspection Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
