import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

marker = mathutils.Vector((-841.8207, -17.9914, 18.6149))

print("--- PURGING UNDERGROUND CAVE STONE & DRIPSTONE ---")

# 1. Completely delete all remaining Dripstone and Lichen objects across the scene
cave_clutter_types = ['Dripstone_Block', 'Pointed_Dripstone', 'Glow_Lichen']
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH' and any(c.lower() in obj.name.lower() for c in cave_clutter_types):
        bpy.data.objects.remove(obj, do_unlink=True)

# 2. Delete underground stone and cave dirt in the marker pocket:
# X: [-862, -810], Y: [-45, 10], Z: [0, 26.0]
purged_stone_faces = 0
for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue
    # Never delete surface Grass_Block
    if 'Grass_Block' in obj.name:
        continue

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    mw = obj.matrix_world
    del_faces = []
    
    for f in bm.faces:
        c = mw @ f.calc_center_median()
        # In the marker cave pocket below Z <= 26.0
        if (-862.0 <= c.x <= -810.0) and (-50.0 <= c.y <= 15.0) and (c.z <= 26.0):
            del_faces.append(f)
            purged_stone_faces += 1
            
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        bm.to_mesh(obj.data)
        obj.data.update()
    bm.free()
    
    if len(obj.data.polygons) == 0:
        bpy.data.objects.remove(obj, do_unlink=True)

remaining_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
remaining_objs = sum(1 for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Underground cave stone and dripstone purged successfully!',
    'marker': list(marker),
    'purged_underground_stone_faces': purged_stone_faces,
    'remaining_faces': remaining_faces,
    'remaining_mesh_objects': remaining_objs
}
`;

async function main() {
    console.log('Purging underground stone and dripstones in PC Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Purge Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
