import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh

res = {}
cursor = list(bpy.context.scene.cursor.location)
res["cursor"] = cursor
res["active_object"] = bpy.context.active_object.name if bpy.context.active_object else None

# Check if edit mode or selected verts/faces in any selected object
selected_elements = {}
for obj in bpy.context.selected_objects:
    if obj.type == 'MESH':
        # Check if in edit mode
        if obj.mode == 'EDIT':
            bm = bmesh.from_edit_mesh(obj.data)
            sel_v = [list(obj.matrix_world @ v.co) for v in bm.verts if v.select]
            selected_elements[obj.name] = {'mode': 'EDIT', 'sel_verts': sel_v[:10], 'total_sel': len(sel_v)}
        else:
            # Check object mode selected vertices
            sel_v = [list(obj.matrix_world @ v.co) for v in obj.data.vertices if v.select]
            if len(sel_v) > 0:
                selected_elements[obj.name] = {'mode': 'OBJECT', 'sel_verts': sel_v[:10], 'total_sel': len(sel_v)}

res["selected_elements"] = selected_elements
__result__ = res
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Blender selection state:", JSON.stringify(res, null, 2));
}
main();
