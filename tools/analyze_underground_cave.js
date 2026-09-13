import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-943.4319, -7.9494, 7.9638))
p2 = mathutils.Vector((-960.5342, 91.9109, 53.8470))

min_x = min(p1.x, p2.x) - 5.0
max_x = max(p1.x, p2.x) + 5.0
min_y = min(p1.y, p2.y) - 5.0
max_y = max(p1.y, p2.y) + 5.0
min_z = -5.0
max_z = 66.0  # Everything below the surface grass layer (which sits at Z >= 68)

print(f"--- ANALYZING UNDERGROUND CAVE INTERIOR X:[{min_x:.1f}, {max_x:.1f}], Y:[{min_y:.1f}, {max_y:.1f}], Z:[{min_z:.1f}, {max_z:.1f}] ---")

cave_faces = 0
cave_breakdown = {}

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        mw = obj.matrix_world
        count = 0
        for f in obj.data.polygons:
            c = mw @ f.center
            # Must be inside underground cave box below surface level (Z <= 66.0)
            if (min_x <= c.x <= max_x) and (min_y <= c.y <= max_y) and (min_z <= c.z <= max_z):
                # Never touch surface Grass_Block
                if 'Grass_Block' not in obj.name:
                    count += 1
                    cave_faces += 1
        if count > 0:
            cave_breakdown[obj.name] = count

__result__ = {
    'box': {'x': [min_x, max_x], 'y': [min_y, max_y], 'z': [min_z, max_z]},
    'total_underground_faces': cave_faces,
    'objects_in_cave': sorted(cave_breakdown.items(), key=lambda x: x[1], reverse=True)
}
`;

async function main() {
    console.log('Inspecting underground cave elements...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Underground Analysis Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
