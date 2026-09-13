import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-955.4392, 51.4783, 63.0019))
p2 = mathutils.Vector((-928.8326, -134.0648, 65.0103))
steve = mathutils.Vector((-960.5, 74.0, 77.62))

dx = p2.x - p1.x
dy = p2.y - p1.y

# Directed vector P1 -> P2:
# When traveling from P1 to P2, a point P(x, y) has signed distance/cross product:
# cross = dx * (y - p1.y) - dy * (x - p1.x)
# If cross < 0 -> Right side of line P1->P2
# If cross > 0 -> Left side of line P1->P2

# Let's count faces on side A (cross < 0) vs side B (cross > 0)
count_right = 0
count_left = 0

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        mw = obj.matrix_world
        for f in obj.data.polygons:
            c = mw @ f.center
            cross = dx * (c.y - p1.y) - dy * (c.x - p1.x)
            if cross < 0:
                count_right += 1
            else:
                count_left += 1

__result__ = {
    'p1': list(p1),
    'p2': list(p2),
    'line_dx_dy': [dx, dy],
    'faces_on_right_side (cross < 0)': count_right,
    'faces_on_left_side (cross > 0)': count_left
}
`;

async function main() {
    console.log('Testing line cut calculation in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Line test result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
