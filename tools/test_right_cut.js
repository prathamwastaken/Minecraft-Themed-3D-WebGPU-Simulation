import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-962.0, 98.2355, 75.878))
p2 = mathutils.Vector((-802.246, 424.153, 116.862))

dx = p2.x - p1.x
dy = p2.y - p1.y

# Directed vector P1 -> P2:
# cross = dx * (y - p1.y) - dy * (x - p1.x)
# cross > 0: Left side of directed line P1->P2 (Outer flank)
# cross < 0: Right side of directed line P1->P2 (Main valley & Steve)

count_outer_left = 0
count_main_right = 0

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        mw = obj.matrix_world
        for f in obj.data.polygons:
            c = mw @ f.center
            cross = dx * (c.y - p1.y) - dy * (c.x - p1.x)
            if cross > 0:
                count_outer_left += 1
            else:
                count_main_right += 1

__result__ = {
    'p1': list(p1),
    'p2': list(p2),
    'line_dx_dy': [dx, dy],
    'faces_on_outer_left (cross > 0, to be deleted)': count_outer_left,
    'faces_on_main_right (cross < 0, preserved)': count_main_right
}
`;

async function main() {
    console.log('Testing line cut calculation for right boundary in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Boundary test result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
