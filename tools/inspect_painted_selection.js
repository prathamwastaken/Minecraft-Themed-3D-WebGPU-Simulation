import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh

res = {
    'mode': bpy.context.mode,
    'active_object': bpy.context.active_object.name if bpy.context.active_object else None,
    'selected_objects': [o.name for o in bpy.context.selected_objects],
    'cursor_loc': list(bpy.context.scene.cursor.location),
    'selected_vertices_by_object': {}
}

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        if obj.mode == 'EDIT':
            bm = bmesh.from_edit_mesh(obj.data)
            sel_v = [list(obj.matrix_world @ v.co) for v in bm.verts if v.select]
            if sel_v:
                res['selected_vertices_by_object'][obj.name] = {
                    'count': len(sel_v),
                    'sample_coords': sel_v[:10],
                    'bounds': {
                        'min_x': min(v[0] for v in sel_v),
                        'max_x': max(v[0] for v in sel_v),
                        'min_y': min(v[1] for v in sel_v),
                        'max_y': max(v[1] for v in sel_v),
                        'min_z': min(v[2] for v in sel_v),
                        'max_z': max(v[2] for v in sel_v)
                    }
                }
        else:
            # Check if vertices are marked selected in object mode
            sel_v = [list(obj.matrix_world @ v.co) for v in obj.data.vertices if v.select]
            if sel_v:
                res['selected_vertices_by_object'][obj.name] = {
                    'count': len(sel_v),
                    'sample_coords': sel_v[:10],
                    'bounds': {
                        'min_x': min(v[0] for v in sel_v),
                        'max_x': max(v[0] for v in sel_v),
                        'min_y': min(v[1] for v in sel_v),
                        'max_y': max(v[1] for v in sel_v),
                        'min_z': min(v[2] for v in sel_v),
                        'max_z': max(v[2] for v in sel_v)
                    }
                }

__result__ = res
`;

async function main() {
    const res = await runBlenderPy(pyScript);
    console.log("Painted/Selected area status:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
