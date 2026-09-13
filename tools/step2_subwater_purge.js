import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh

print("--- STEP 2: SUB-WATER & UNDERGROUND PURGE ---")

water_level = 7.0

underground_names = [
    'Infested_Stone', 'Packed_Mud', 'Dark_Oak_Fence', 'Dark_Oak_Planks',
    'Oak_Fence', 'Spruce_Fence', 'Birch_Fence', 'Ladder', 'Torch', 'Rail',
    'Deepslate', 'Cobblestone', 'Bedrock', 'Iron_Ore', 'Coal_Ore', 'Copper_Ore',
    'Lapis_Ore', 'Redstone_Ore', 'Gold_Ore', 'Diamond_Ore', 'Emerald_Ore'
]

removed_objects = []
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH':
        if any(u.lower() in obj.name.lower() for u in underground_names):
            removed_objects.append(obj.name)
            bpy.data.objects.remove(obj, do_unlink=True)

purged_subwater_faces = 0
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH' and 'Water' not in obj.name and len(obj.data.polygons) > 0:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        
        mw = obj.matrix_world
        del_faces = [f for f in bm.faces if (mw @ f.calc_center_median()).z < (water_level - 0.05)]
        if del_faces:
            purged_subwater_faces += len(del_faces)
            bmesh.ops.delete(bm, geom=del_faces, context='FACES')
            bm.to_mesh(obj.data)
            obj.data.update()
        bm.free()

remaining_polys = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'status': 'Sub-water and underground objects purged successfully!',
    'underground_objects_removed': len(removed_objects),
    'subwater_faces_purged': purged_subwater_faces,
    'remaining_total_polygons': remaining_polys
}
`;

async function main() {
    console.log('Running Step 2: Sub-Water and Underground Purge...');
    const result = await runBlenderPy(script);
    console.log('Step 2 Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
