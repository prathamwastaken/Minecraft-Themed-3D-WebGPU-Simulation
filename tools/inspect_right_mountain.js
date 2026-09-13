import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

cam_loc = mathutils.Vector((-960.46, 76.56, 77.62))

# Find the mesh objects on the right side (positive Y relative to camera direction)
# Look vector is roughly (+1, 0, 0), so right is (-Y) in Blender
# Let's find vertices with high X and far right Y
tall_right_objs = []
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        mw = o.matrix_world
        verts = [mw @ v.co for v in o.data.vertices]
        if verts:
            # Check if any vert is on the far right cut edge
            right_verts = [v for v in verts if v.x > -600 and v.y > 200]
            if right_verts:
                tall_right_objs.append({
                    'name': o.name,
                    'verts_count': len(right_verts),
                    'min_x': round(min(v.x for v in right_verts), 1),
                    'max_x': round(max(v.x for v in right_verts), 1),
                    'min_y': round(min(v.y for v in right_verts), 1),
                    'max_y': round(max(v.y for v in right_verts), 1),
                    'max_z': round(max(v.z for v in right_verts), 1),
                })

__result__ = {
    'tall_right_objs': tall_right_objs[:10]
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
