import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

# Let's inspect the right edge peak: X in [-550, -320], Y > 400
# and taper down any blocks that form that sharp vertical wall
cut_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name in ['Dirt', 'Grass_Block', 'Stone']]

tapered_info = {}
for obj in cut_objs:
    mw = obj.matrix_world
    verts = [mw @ v.co for v in obj.data.vertices]
    high_right = [v for v in verts if v.x > -500 and v.y > 420 and v.z > 25]
    tapered_info[obj.name] = {
        'high_right_count': len(high_right),
        'max_z': round(max(v.z for v in high_right), 1) if high_right else None
    }

__result__ = tapered_info
`;

async function main() {
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
