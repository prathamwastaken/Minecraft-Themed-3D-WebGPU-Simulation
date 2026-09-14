import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

leaves = bpy.data.objects.get("Cherry_Leaves")
logs = bpy.data.objects.get("Cherry_Log")

res = {}

if leaves:
    mw = leaves.matrix_world
    coords = [mw @ f.center for f in leaves.data.polygons]
    if coords:
        res['leaves_bounds'] = {
            'min_x': min(c.x for c in coords),
            'max_x': max(c.x for c in coords),
            'min_y': min(c.y for c in coords),
            'max_y': max(c.y for c in coords),
            'min_z': min(c.z for c in coords),
            'max_z': max(c.z for c in coords),
            'count': len(coords)
        }

if logs:
    mw = logs.matrix_world
    coords = [mw @ f.center for f in logs.data.polygons]
    if coords:
        res['logs_bounds'] = {
            'min_x': min(c.x for c in coords),
            'max_x': max(c.x for c in coords),
            'min_y': min(c.y for c in coords),
            'max_y': max(c.y for c in coords),
            'min_z': min(c.z for c in coords),
            'max_z': max(c.z for c in coords),
            'count': len(coords)
        }

__result__ = res
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Cherry bounds in scene:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
