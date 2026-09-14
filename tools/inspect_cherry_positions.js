import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils

cursor_loc = list(bpy.context.scene.cursor.location)

cherry_leaves = bpy.data.objects.get("Cherry_Leaves")
cherry_logs = bpy.data.objects.get("Cherry_Log")

leaves_info = []
if cherry_leaves and len(cherry_leaves.data.polygons) > 0:
    mw = cherry_leaves.matrix_world
    # Find all connected clusters or positions of faces
    for f in cherry_leaves.data.polygons:
        wc = mw @ f.center
        leaves_info.append(list(wc))

logs_info = []
if cherry_logs and len(cherry_logs.data.polygons) > 0:
    mw = cherry_logs.matrix_world
    for f in cherry_logs.data.polygons:
        wc = mw @ f.center
        logs_info.append(list(wc))

__result__ = {
    "cursor": cursor_loc,
    "total_cherry_leaves": len(leaves_info),
    "total_cherry_logs": len(logs_info),
    "leaves_sample": leaves_info[:20],
    "logs_sample": logs_info[:20]
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Remaining cherry info:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
