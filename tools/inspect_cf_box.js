import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

# Box around campfire and glass markers
# X in [-970, -945], Y in [60, 85], Z in [-95, -60]
min_x, max_x = -970, -945
min_y, max_y = 60, 85
min_z, max_z = -95, -60

objs_in_box = {}
for o in bpy.data.objects:
    if o.type == 'MESH' and o.data:
        in_count = 0
        for v in o.data.vertices:
            if min_x <= v.co.x <= max_x and min_y <= v.co.y <= max_y and min_z <= v.co.z <= max_z:
                in_count += 1
        if in_count > 0:
            objs_in_box[o.name] = in_count

glass = bpy.data.objects.get("Glass")
glass_faces = []
if glass and glass.type == 'MESH':
    for poly in glass.data.polygons:
        verts = [list(glass.data.vertices[i].co) for i in poly.vertices]
        glass_faces.append(verts)

__result__ = {
    "objects_in_box": objs_in_box,
    "glass_faces_count": len(glass_faces),
    "glass_faces": glass_faces
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Blender objects in box:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
