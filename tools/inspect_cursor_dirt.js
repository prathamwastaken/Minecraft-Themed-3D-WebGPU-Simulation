import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

cursor = mathutils.Vector((-332.0, 274.36, 11.3))

# Check objects within 80m of cursor
nearby_info = []
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        mw = o.matrix_world
        # Check faces near cursor
        near_faces = []
        for f in o.data.polygons:
            w_c = mw @ f.center
            dist = (w_c - cursor).length
            if dist <= 80:
                near_faces.append(w_c)
        if near_faces:
            nearby_info.append({
                'name': o.name,
                'near_face_count': len(near_faces),
                'total_faces': len(o.data.polygons),
                'min_z': round(min(c.z for c in near_faces), 1),
                'max_z': round(max(c.z for c in near_faces), 1),
                'min_x': round(min(c.x for c in near_faces), 1),
                'max_x': round(max(c.x for c in near_faces), 1),
                'min_y': round(min(c.y for c in near_faces), 1),
                'max_y': round(max(c.y for c in near_faces), 1),
            })

__result__ = {
    'cursor': [-332.0, 274.36, 11.3],
    'nearby_objects': nearby_info
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
