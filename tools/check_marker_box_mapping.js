import fs from 'fs';
import readline from 'readline';
import { runBlenderPy } from './run_blender_helper.js';

// Blender 4 markers:
// M1: [-777.97, -201.62, 8.06]
// M2: [-777.95, -361.47, 8.93]
// M3: [-872.47, -358.35, 7.95]
// M4: [-873.64, -214.58, 8.77]

// Let's check Blender coordinate ranges
const minX_blender = -880, maxX_blender = -770;
const minY_blender = -370, maxY_blender = -195;
const minZ_blender = 0, maxZ_blender = 150;

async function checkMapping() {
    console.log("Checking Blender meshes in bounding box...");
    const pyScript = `
import bpy

min_x, max_x = ${minX_blender}, ${maxX_blender}
min_y, max_y = ${minY_blender}, ${maxY_blender}
min_z, max_z = ${minZ_blender}, ${maxZ_blender}

blender_objs = {}
for o in bpy.data.objects:
    if o.type == 'MESH' and o.data:
        c = 0
        for v in o.data.vertices:
            if min_x <= v.co.x <= max_x and min_y <= v.co.y <= max_y and min_z <= v.co.z <= max_z:
                c += 1
        if c > 0:
            blender_objs[o.name] = c

__result__ = {
    "blender_mesh_counts_in_box": blender_objs
}
`;
    const res = await runBlenderPy(pyScript);
    console.log("Blender meshes currently in box:", JSON.stringify(res, null, 2));

    console.log("Now checking render.obj for faces in this area...");
    // Let's check render.obj
    // When render.obj is imported with standard OBJ importer:
    // By default, Blender obj_import maps:
    // obj X -> blender X
    // obj Y (up) -> blender Z (up)
    // obj Z (depth) -> blender -Y or +Y depending on forward axis!
    // Let's test both!
}

checkMapping().catch(console.error);
