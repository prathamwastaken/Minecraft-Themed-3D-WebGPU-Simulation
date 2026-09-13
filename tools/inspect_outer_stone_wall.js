import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

marker = mathutils.Vector((-369.5564, -538.1058, 33.8977))

print(f"--- INSPECTING STONE CUT WALL ALONG Y <= -530.0 ---")

stone_keywords = ['stone', 'granite', 'diorite', 'andesite', 'deepslate']
wall_faces = 0

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        is_stone = any(k in obj.name.lower() for k in stone_keywords)
        if not is_stone:
            continue
        mw = obj.matrix_world
        count = 0
        for f in obj.data.polygons:
            c = mw @ f.center
            # Check along the outer cut wall (Y <= -530.0 or near marker)
            if c.y <= -530.0:
                count += 1
                wall_faces += 1

__result__ = {
    'marker': list(marker),
    'stone_faces_on_outer_wall': wall_faces
}
`;

async function main() {
    console.log('Inspecting outer stone cut wall in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
