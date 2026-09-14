import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

water = bpy.data.objects.get("Water")
water_stats = None
if water and water.type == 'MESH':
    xs = [v.co.x for v in water.data.vertices] if len(water.data.vertices) > 0 else []
    ys = [v.co.y for v in water.data.vertices] if len(water.data.vertices) > 0 else []
    zs = [v.co.z for v in water.data.vertices] if len(water.data.vertices) > 0 else []
    water_stats = {
        "exists": True,
        "polys": len(water.data.polygons),
        "verts": len(water.data.vertices),
        "x_range": [min(xs), max(xs)] if xs else [],
        "y_range": [min(ys), max(ys)] if ys else [],
        "z_range": [min(zs), max(zs)] if zs else []
    }
else:
    water_stats = {
        "exists": water is not None,
        "type": water.type if water else None
    }

__result__ = {
    "water_stats": water_stats
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Water stats in Blender:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
