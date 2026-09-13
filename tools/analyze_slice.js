import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

x_min = -945.4880
x_max = -862.0546

# Ensure x_min < x_max
x_start = min(x_min, x_max)
x_end = max(x_min, x_max)

print(f"--- ANALYZING SLICE IN BETWEEN X = {x_start:.2f} AND X = {x_end:.2f} ---")

slice_faces = 0
outside_faces = 0
slice_objects = {}

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        mw = obj.matrix_world
        count = 0
        for f in obj.data.polygons:
            c_x = (mw @ f.center).x
            if x_start <= c_x <= x_end:
                count += 1
                slice_faces += 1
            else:
                outside_faces += 1
        if count > 0:
            slice_objects[obj.name] = count

__result__ = {
    'x_start': x_start,
    'x_end': x_end,
    'width_in_meters': x_end - x_start,
    'faces_in_between_slice': slice_faces,
    'faces_outside_slice': outside_faces,
    'top_objects_in_slice': sorted(slice_objects.items(), key=lambda x: x[1], reverse=True)[:10]
}
`;

async function main() {
    console.log('Analyzing slice between Marker 1 and Marker 2...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Slice Analysis Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
