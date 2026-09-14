import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import gc

deleted_stats = {}
total_faces_deleted = 0

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        if obj.mode == 'EDIT':
            bm = bmesh.from_edit_mesh(obj.data)
            # Find selected faces or faces linked to selected verts
            sel_faces = [f for f in bm.faces if f.select or any(v.select for v in f.verts)]
            sel_verts = [v for v in bm.verts if v.select]
            
            if sel_faces or sel_verts:
                count_f = len(sel_faces)
                count_v = len(sel_verts)
                bmesh.ops.delete(bm, geom=sel_faces, context='FACES_ONLY')
                
                # Delete selected isolated verts
                bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.select or len(v.link_faces) == 0], context='VERTS')
                
                bmesh.update_edit_mesh(obj.data)
                deleted_stats[obj.name] = { 'faces_deleted': count_f, 'verts_deleted': count_v }
                total_faces_deleted += count_f
                
        else:
            # Check object mode selection
            if len(obj.data.polygons) > 0:
                sel_v_indices = set(v.index for v in obj.data.vertices if v.select)
                if sel_v_indices:
                    bm = bmesh.new()
                    bm.from_mesh(obj.data)
                    bm.faces.ensure_lookup_table()
                    faces_to_delete = [f for f in bm.faces if any(v.index in sel_v_indices for v in f.verts)]
                    if faces_to_delete:
                        count_f = len(faces_to_delete)
                        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES_ONLY')
                        orphans = [v for v in bm.verts if len(v.link_faces) == 0]
                        if orphans:
                            bmesh.ops.delete(bm, geom=orphans, context='VERTS')
                        bm.to_mesh(obj.data)
                        obj.data.update()
                        deleted_stats[obj.name] = { 'faces_deleted': count_f }
                        total_faces_deleted += count_f
                    bm.free()

# Switch back to Object Mode cleanly
if bpy.context.object and bpy.context.object.mode == 'EDIT':
    bpy.ops.object.mode_set(mode='OBJECT')

gc.collect()

total_scene_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
total_scene_verts = sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'deleted_stats': deleted_stats,
    'total_faces_deleted': total_faces_deleted,
    'total_scene_faces': total_scene_faces,
    'total_scene_verts': total_scene_verts
}
`;

async function main() {
    console.log("Deleting painted/selected vertices in Blender...");
    const res = await runBlenderPy(pyScript);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
