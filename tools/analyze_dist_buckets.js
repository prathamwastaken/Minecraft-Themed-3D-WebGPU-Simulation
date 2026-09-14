import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

steve_x = -960.5
steve_y = 74.0
steve_z = -74.0

distance_buckets = {
    "0_to_100": 0,
    "100_to_200": 0,
    "200_to_300": 0,
    "300_to_400": 0,
    "400_plus": 0
}

object_stats = []

for o in bpy.context.scene.objects:
    if o.type == 'MESH' and o.data:
        polys = len(o.data.polygons)
        # sample distances
        b_0_100 = 0
        b_100_200 = 0
        b_200_300 = 0
        b_300_400 = 0
        b_400_plus = 0
        
        for poly in o.data.polygons:
            cx = poly.center.x
            cy = poly.center.y
            cz = poly.center.z
            d = ((cx - steve_x)**2 + (cy - steve_y)**2 + (cz - steve_z)**2)**0.5
            if d <= 100:
                b_0_100 += 1
                distance_buckets["0_to_100"] += 1
            elif d <= 200:
                b_100_200 += 1
                distance_buckets["100_to_200"] += 1
            elif d <= 300:
                b_200_300 += 1
                distance_buckets["200_to_300"] += 1
            elif d <= 400:
                b_300_400 += 1
                distance_buckets["300_to_400"] += 1
            else:
                b_400_plus += 1
                distance_buckets["400_plus"] += 1
                
        object_stats.append({
            "name": o.name,
            "total_polys": polys,
            ">200m": b_200_300 + b_300_400 + b_400_plus,
            ">300m": b_300_400 + b_400_plus
        })

object_stats.sort(key=lambda x: x["total_polys"], reverse=True)

__result__ = {
    "total_polys": sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'),
    "distance_breakdown": distance_buckets,
    "top_objects": object_stats[:10]
}
`;

async function main() {
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 60000);
    console.log("Distance breakdown:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
