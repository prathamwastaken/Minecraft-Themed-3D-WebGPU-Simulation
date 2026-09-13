import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

cam_loc = mathutils.Vector((-960.46, 76.56, 77.62))

mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']

# Let's categorize faces across all terrain objects
bottom_faces = 0
away_facing_faces = 0
total_faces = 0

# Test on major terrain meshes
for o in mesh_objs:
    mw = o.matrix_world
    for f in o.data.polygons:
        total_faces += 1
        # World normal
        wn = (mw.to_3x3() @ f.normal).normalized()
        wc = mw @ f.center
        
        # 1. Bottom faces (pointing down)
        if wn.z < -0.7:
            bottom_faces += 1
            continue
            
        # 2. Facing strictly away from Steve
        # Direction from Steve to face
        to_face = (wc - cam_loc).normalized()
        # If dot with normal > 0.3, it is facing significantly away from Steve
        if to_face.dot(wn) > 0.35 and (wc - cam_loc).length > 15:
            away_facing_faces += 1

__result__ = {
    'total_faces': total_faces,
    'bottom_faces_invisible': bottom_faces,
    'away_facing_faces_invisible': away_facing_faces,
    'total_culled': bottom_faces + away_facing_faces,
    'potential_remaining': total_faces - (bottom_faces + away_facing_faces)
}
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
