import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-866.0947, -295.4923, 1.9936))
p2 = mathutils.Vector((-508.1912, 297.8484, 10.1695))

min_x = min(p1.x, p2.x) - 5.0
max_x = max(p1.x, p2.x) + 5.0
min_y = min(p1.y, p2.y) - 5.0
max_y = max(p1.y, p2.y) + 5.0

print(f"--- INSPECTING STONE IN PLAINS REGION X:[{min_x:.1f}, {max_x:.1f}], Y:[{min_y:.1f}, {max_y:.1f}] ---")

stone_types = ['Stone', 'Granite', 'Diorite', 'Andesite', 'Deepslate']
stone_face_counts = {}

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        mw = obj.matrix_world
        count = 0
        for f in obj.data.polygons:
            c = mw @ f.center
            if (min_x <= c.x <= max_x) and (min_y <= c.y <= max_y):
                if any(st.lower() in obj.name.lower() for st in stone_types):
                    count += 1
        if count > 0:
            stone_face_counts[obj.name] = count

__result__ = {
    'box': {'x': [min_x, max_x], 'y': [min_y, max_y]},
    'total_stone_faces_in_region': sum(stone_face_counts.values()),
    'breakdown': stone_face_counts
}
`;

async function main() {
    console.log('Inspecting plains stone faces...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Stone Inspection Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
