import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

# Target Mountain Box around marker (-380.0, -507.1, 51.65):
# X: [-520, -330], Y: [-538, -380], Z: [0, 120]
min_x = -520.0
max_x = -330.0
min_y = -538.0
max_y = -380.0
min_z = 0.0
max_z = 120.0

appended_objs = ['Andesite.001', 'Diorite.001', 'Granite.001', 'Stone']
restored_faces = 0

for obj_name in appended_objs:
    obj = bpy.data.objects.get(obj_name)
    if not obj or obj.type != 'MESH':
        continue
        
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = obj.matrix_world
    del_faces = []
    
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        # Delete faces outside the target mountain cliff zone
        if not ((min_x <= c.x <= max_x) and (min_y <= c.y <= max_y) and (min_z <= c.z <= max_z)):
            del_faces.append(f)
            
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        bm.to_mesh(obj.data)
        obj.data.update()
    bm.free()
    
    if len(obj.data.polygons) > 0:
        restored_faces += len(obj.data.polygons)
    else:
        bpy.data.objects.remove(obj, do_unlink=True)

total_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
total_objs = sum(1 for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Cliff stone cropped exactly to target mountain cliff box!',
    'cliff_stone_faces': restored_faces,
    'total_scene_faces': total_faces,
    'total_mesh_objects': total_objs
}
`;

async function main() {
    console.log('Cropping appended stone to target mountain cliff box...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 60000);
    console.log('Crop Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
