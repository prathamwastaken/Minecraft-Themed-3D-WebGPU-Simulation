import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils

p1 = (-753.16, 544.13)
p2 = (-945.80, 348.77)

# Vector from p1 to p2
dx = p2[0] - p1[0]
dy = p2[1] - p1[1]

# Line slope: y = y1 + (dy/dx) * (x - x1)
# For a point (x, y), is it on the +Y / outer corner side of the line?
# When x = -945, line y = 348.77. The corner has y in [348.77, 600].
# So (y - p1[1]) * dx - (x - p1[0]) * dy
# Let's check test point (-945, 544): (544 - 544)*(-192.64) - (-945 - (-753.16))*(-195.36) = - (-192.64)*(-195.36) = -37634

def is_in_corner(x, y):
    # Cross product: (p2 - p1) x (p - p1)
    # dx * (y - p1[1]) - dy * (x - p1[0])
    val = dx * (y - p1[1]) - dy * (x - p1[0])
    # Corner has y > line(x), since dx < 0 and dy < 0:
    # y > p1[1] + (dy/dx)*(x - p1[0])  <=>  dx*(y - p1[1]) < dy*(x - p1[0])  <=>  val < 0
    return val < 0

target_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and len(o.data.polygons) > 0 and o.name not in ['Camera', 'Light', 'Campfire__4', 'Campfire__4.001']
]

results = {}
total_in_corner = 0

for o in target_objs:
    mesh = o.data
    mw = o.matrix_world
    count = 0
    for f in mesh.polygons:
        wc = mw @ f.center
        if is_in_corner(wc.x, wc.y):
            count += 1
    if count > 0:
        results[o.name] = count
        total_in_corner += count

__result__ = {
    'p1': p1,
    'p2': p2,
    'total_faces_in_corner': total_in_corner,
    'details': results
}
`;

async function main() {
    console.log("Simulating diagonal corner cut between Marker 1 and Marker 2...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
