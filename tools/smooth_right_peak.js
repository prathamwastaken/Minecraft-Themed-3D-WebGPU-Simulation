import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

cut_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name in ['Dirt', 'Grass_Block']]

deleted = 0
for obj in cut_objs:
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(obj.data)
    mw = obj.matrix_world
    
    del_faces = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        # Sharp high vertical cut peak on right boundary:
        if wc.x > -500 and wc.y > 420 and wc.z > 22:
            del_faces.append(f)
            
    bmesh.ops.delete(bm, geom=del_faces, context='FACES')
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    
    bmesh.update_edit_mesh(obj.data)
    bpy.ops.object.mode_set(mode='OBJECT')
    deleted += len(del_faces)

__result__ = {
    'deleted_peak_faces': deleted,
    'total_scene_faces': sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
}
`;

async function main() {
    console.log('Smoothing right mountain peak slope in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
