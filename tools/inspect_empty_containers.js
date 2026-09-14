import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy

empty_mesh_objs = []
active_mesh_objs = []

for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        if len(o.data.polygons) == 0:
            empty_mesh_objs.append(o.name)
        else:
            active_mesh_objs.append((o.name, len(o.data.polygons)))

__result__ = {
    'empty_mesh_count': len(empty_mesh_objs),
    'empty_mesh_objs': empty_mesh_objs,
    'active_mesh_count': len(active_mesh_objs),
    'active_mesh_objs': active_mesh_objs
}
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Empty mesh objects count:", res.output.empty_mesh_count);
    console.log("Active mesh objects count:", res.output.active_mesh_count);
    console.log("Empty objects list:", res.output.empty_mesh_objs);
}

main().catch(console.error);
