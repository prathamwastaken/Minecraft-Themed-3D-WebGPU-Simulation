import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

# Outer wall line is along Y <= -536.5 (the outer edge of the map along X)
y_boundary = -536.0

print(f"--- INSPECTING OUTER WALL LINE (Y <= {y_boundary}) ---")

wall_faces = 0
wall_breakdown = {}

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        mw = obj.matrix_world
        count = 0
        for f in obj.data.polygons:
            c = mw @ f.center
            # Check if this face sits right on the outer boundary cut line
            if c.y <= y_boundary:
                count += 1
                wall_faces += 1
        if count > 0:
            wall_breakdown[obj.name] = count

__result__ = {
    'y_boundary': y_boundary,
    'total_wall_faces': wall_faces,
    'breakdown': sorted(wall_breakdown.items(), key=lambda x: x[1], reverse=True)
}
`;

async function main() {
    console.log('Inspecting outer perimeter wall line in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
