import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

cursor = bpy.context.scene.cursor.location
cx, cy, cz = cursor.x, cursor.y, cursor.z

# Check meshes with geometry near cursor (within 50 blocks)
nearby_info = []
for o in bpy.data.objects:
    if o.type == 'MESH' and o.data and len(o.data.vertices) > 0:
        count = 0
        min_dist = 999999
        for v in o.data.vertices:
            dx = v.co.x - cx
            dy = v.co.y - cy
            dz = v.co.z - cz
            d = (dx*dx + dy*dy + dz*dz)**0.5
            if d < min_dist:
                min_dist = d
            if d < 30.0:
                count += 1
        if count > 0 or min_dist < 60.0:
            nearby_info.append({
                "name": o.name,
                "count_within_30": count,
                "min_distance": round(min_dist, 2)
            })

# Also check camera line of sight from Steve:
# Steve viewpoint in Blender: (-960.5, 74.0, 77.62) or in Three.js terms
# Wait! In Three.js:
# landscapeModel.position.set(960.5, -76.0, 74.0)
# Blender coords (bx, by, bz) -> Three.js (tx, ty, tz) = (bx + 960.5, bz - 76.0, -by + 74.0)
# Let's check where the cursor (-814.56, -144.51, 10.99) lands in Three.js!
# tx = -814.56 + 960.5 = 145.94
# ty = 10.99 - 76.0 = -65.01
# tz = -(-144.51) + 74.0 = 218.51

__result__ = {
    "cursor": [round(c, 2) for c in cursor],
    "nearby_mesh_info": nearby_info,
    "three_coords": {
        "x": round(-814.56 + 960.5, 2),
        "y": round(10.99 - 76.0, 2),
        "z": round(144.51 + 74.0, 2)
    }
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Cursor analysis:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
