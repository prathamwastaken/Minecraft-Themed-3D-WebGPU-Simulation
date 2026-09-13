import { runBlenderPy } from './run_blender_helper.js';
import fs from 'fs';
import path from 'path';

const src = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\clean_landscape_backup.blend';
const dest = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\temp_ref_backup.blend';

fs.copyFileSync(src, dest);

const script = `
import bpy
import bmesh
import mathutils

blend_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\temp_ref_backup.blend"

# We want to restore the right-hand mountain flank in region:
# X in [-650, -320], Y in [250, 600], Z in [0, 80]
min_x, max_x = -650.0, -320.0
min_y, max_y = 250.0, 600.0
min_z, max_z = 0.0, 80.0

with bpy.data.libraries.load(blend_path, link=False) as (data_from, data_to):
    # Load major surface objects
    target_names = ['Dirt', 'Grass_Block', 'Acacia_Leaves', 'Acacia_Log', 'Bush', 'Oak_Leaves', 'Oak_Log', 'Stone']
    data_to.objects = [name for name in data_from.objects if name in target_names]

appended_stats = {}

for obj in data_to.objects:
    if obj and obj.type == 'MESH':
        obj.name = f"Restored_{obj.name}"
        bpy.context.scene.collection.objects.link(obj)
        
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        mw = obj.matrix_world
        
        keep_faces = []
        for f in bm.faces:
            c = mw @ f.calc_center_median()
            if (min_x <= c.x <= max_x) and (min_y <= c.y <= max_y) and (min_z <= c.z <= max_z):
                # Also remove bottom faces for instant performance
                if f.normal.z >= -0.7:
                    keep_faces.append(f)
                    
        del_faces = [f for f in bm.faces if f not in set(keep_faces)]
        if del_faces:
            bmesh.ops.delete(bm, geom=del_faces, context='FACES')
            loose = [v for v in bm.verts if not v.link_faces]
            bmesh.ops.delete(bm, geom=loose, context='VERTS')
            bm.to_mesh(obj.data)
            obj.data.update()
        bm.free()
        
        count = len(obj.data.polygons)
        if count > 0:
            appended_stats[obj.name] = count
        else:
            bpy.data.objects.remove(obj, do_unlink=True)

__result__ = {
    'restored_objects': appended_stats,
    'total_scene_faces': sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
}
`;

async function main() {
    console.log('Restoring right-hand mountain slope from backup...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 60000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
