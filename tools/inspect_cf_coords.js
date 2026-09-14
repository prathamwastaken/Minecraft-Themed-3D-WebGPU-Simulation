import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

cf = bpy.data.objects.get("Campfire__4")
cf_loc = list(cf.location) if cf else None
cf_bound = None
if cf and cf.type == 'MESH':
    xs = [v.co.x for v in cf.data.vertices]
    ys = [v.co.y for v in cf.data.vertices]
    zs = [v.co.z for v in cf.data.vertices]
    cf_bound = {
        "x": [min(xs), max(xs)],
        "y": [min(ys), max(ys)],
        "z": [min(zs), max(zs)]
    }

glass = bpy.data.objects.get("Glass")
glass_verts = []
if glass:
    glass_verts = [[round(c, 2) for c in v.co] for v in glass.data.vertices]

# Check Grass_Block around X in [-970, -940], Y in [50, 100], Z in [60, 90]
grass = bpy.data.objects.get("Grass_Block")
grass_near_cf = []
if grass:
    # sample some vertices near campfire
    for v in grass.data.vertices:
        if -965 <= v.co.x <= -950 and 60 <= v.co.y <= 90 and 65 <= v.co.z <= 85:
            grass_near_cf.append([round(v.co.x, 1), round(v.co.y, 1), round(v.co.z, 1)])

__result__ = {
    "campfire_bound": cf_bound,
    "glass_verts": glass_verts,
    "cursor": [round(c, 2) for c in bpy.context.scene.cursor.location],
    "grass_sample_near_cf": grass_near_cf[:30]
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log(JSON.stringify(res, null, 2));
}

main().catch(console.error);
