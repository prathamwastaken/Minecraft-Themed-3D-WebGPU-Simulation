import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import mathutils

obj = bpy.data.objects.get('Stone')
if not obj:
    __result__ = {'error': 'No Stone object'}
else:
    mw = obj.matrix_world
    # Break into grid cells or check bounding boxes
    faces = obj.data.polygons
    verts = obj.data.vertices
    
    # Analyze face centers
    face_centers = [mw @ f.center for f in faces]
    
    # Range stats
    min_x = min(c.x for c in face_centers)
    max_x = max(c.x for c in face_centers)
    min_y = min(c.y for c in face_centers)
    max_y = max(c.y for c in face_centers)
    min_z = min(c.z for c in face_centers)
    max_z = max(c.z for c in face_centers)
    
    # Check faces relative to Marker 1 (-366.4, -500.0) and Marker 2 (-331.3, -494.5)
    # Line equation: (Y - Y1) * (X2 - X1) - (X - X1) * (Y2 - Y1)
    p1 = mathutils.Vector((-366.42, -500.01, 0))
    p2 = mathutils.Vector((-331.33, -494.53, 0))
    line_dir = (p2 - p1).normalized()
    line_normal = mathutils.Vector((-line_dir.y, line_dir.x, 0))
    
    side_pos = 0
    side_neg = 0
    for c in face_centers:
        diff = mathutils.Vector((c.x - p1.x, c.y - p1.y, 0))
        dot = diff.dot(line_normal)
        if dot > 0:
            side_pos += 1
        else:
            side_neg += 1
            
    __result__ = {
        'total_faces': len(faces),
        'bounds': {
            'min_x': round(min_x, 1), 'max_x': round(max_x, 1),
            'min_y': round(min_y, 1), 'max_y': round(max_y, 1),
            'min_z': round(min_z, 1), 'max_z': round(max_z, 1),
        },
        'm1': [-366.42, -500.01, 16.35],
        'm2': [-331.33, -494.53, 36.98],
        'faces_side_positive_normal': side_pos,
        'faces_side_negative_normal': side_neg,
    }
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
