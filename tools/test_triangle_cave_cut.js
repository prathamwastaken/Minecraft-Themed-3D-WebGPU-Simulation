import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-945.9775, -8.5186, 9.9833))
p2 = mathutils.Vector((-949.9710, 33.5521, 47.2534))
p3 = mathutils.Vector((-946.0162, 61.8883, 0.7185))

# 2D Triangle Test in YZ plane
def point_in_triangle_2d(py, pz, y1, z1, y2, z2, y3, z3):
    d1 = (py - y2) * (z1 - z2) - (y1 - y2) * (pz - z2)
    d2 = (py - y3) * (z2 - z3) - (y2 - y3) * (pz - z3)
    d3 = (py - y1) * (z3 - z1) - (y3 - y1) * (pz - z1)
    has_neg = (d1 < 0) or (d2 < 0) or (d3 < 0)
    has_pos = (d1 > 0) or (d2 > 0) or (d3 > 0)
    return not (has_neg and has_pos)

inside_faces = 0
inside_objects = {}

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        mw = obj.matrix_world
        count = 0
        for f in obj.data.polygons:
            c = mw @ f.center
            # Must be inside YZ triangle and underground (Z < 50) and cliff volume (X < -940)
            if c.x <= -940.0 and c.z <= 50.0:
                if point_in_triangle_2d(c.y, c.z, p1.y, p1.z, p2.y, p2.z, p3.y, p3.z):
                    count += 1
                    inside_faces += 1
        if count > 0:
            inside_objects[obj.name] = count

__result__ = {
    'p1': list(p1),
    'p2': list(p2),
    'p3': list(p3),
    'total_faces_inside_cave_triangle': inside_faces,
    'objects_in_cave_triangle': sorted(inside_objects.items(), key=lambda x: x[1], reverse=True)[:10]
}
`;

async function main() {
    console.log('Testing triangle cave cut calculation...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Cave Triangle Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
