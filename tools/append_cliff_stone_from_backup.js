import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

blend_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\clean_landscape_backup.blend"

# Bounding box for the target mountain cliff around marker (-380.0, -507.1, 51.65):
# X: [-520, -330], Y: [-538, -380], Z: [0, 120]
min_x = -520.0
max_x = -330.0
min_y = -538.0
max_y = -380.0
min_z = 0.0
max_z = 120.0

print("Appending Stone objects from clean_landscape_backup.blend...")

# Append Stone, Granite, Diorite, Andesite from backup blend file
with bpy.data.libraries.load(blend_path, link=False) as (data_from, data_to):
    data_to.objects = [name for name in data_from.objects if any(k in name.lower() for k in ['stone', 'granite', 'diorite', 'andesite'])]

restored_faces = 0

for obj in data_to.objects:
    if obj and obj.type == 'MESH':
        bpy.context.scene.collection.objects.link(obj)
        
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        
        mw = obj.matrix_world
        keep_faces = []
        for f in bm.faces:
            c = mw @ f.calc_center_median()
            if (min_x <= c.x <= max_x) and (min_y <= c.y <= max_y) and (min_z <= c.z <= max_z):
                keep_faces.append(f)
                
        del_faces = [f for f in bm.faces if f not in set(keep_faces)]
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
    'status': 'Cliff Stone Appended Instantly from Backup!',
    'restored_faces': restored_faces,
    'total_scene_faces': total_faces,
    'total_mesh_objects': total_objs
}
`;

async function main() {
    console.log('Restoring cliff stone instantly from backup blend file...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 60000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
