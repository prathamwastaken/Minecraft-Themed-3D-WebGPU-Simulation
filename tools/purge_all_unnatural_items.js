import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import gc

unnatural_keywords = [
    'door', 'fence', 'pressure_plate', 'sapling', 'planks',
    'slab', 'stairs', 'wall_banner', 'carpet', 'glazed_terracotta',
    'bed', 'bell', 'bookshelf', 'brewing_stand', 'cartography_table',
    'cauldron', 'chest', 'crafting_table', 'grindstone', 'lectern',
    'stone_cutter', 'piston', 'blast_furnace', 'ladder', 'iron_bars',
    'torch', 'hay_bale', 'farmland', 'wheat', 'melon', 'pumpkin',
    'cobblestone', 'bricks', 'stone_bricks', 'cracked_stone_bricks',
    'mossy_cobblestone', 'mossy_stone_bricks', 'smooth_stone', 'mud_bricks',
    'stripped_', 'netherrack', 'magma', 'obsidian', 'block_of_gold',
    'block_of_coal', 'lava'
]

# Specifically protected items
protected_exact = ['campfire__4', 'campfire__4.001', 'camera', 'light']

deleted_summary = {}
total_faces_deleted = 0

for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        n_low = obj.name.lower()
        if n_low in protected_exact:
            continue
            
        is_target = any(k in n_low for k in unnatural_keywords)
        
        # Handle Acacia_Wood / Spruce_Wood (crafted full bark wood) vs Acacia_Log
        if 'wood' in n_low and 'planks' not in n_low and 'log' not in n_low:
            is_target = True
            
        if is_target:
            mesh = obj.data
            face_count = len(mesh.polygons)
            if face_count > 0:
                bm = bmesh.new()
                bm.from_mesh(mesh)
                bmesh.ops.delete(bm, geom=bm.faces[:], context='FACES_ONLY')
                bmesh.ops.delete(bm, geom=bm.verts[:], context='VERTS')
                bm.to_mesh(mesh)
                mesh.update()
                bm.free()
                
                deleted_summary[obj.name] = face_count
                total_faces_deleted += face_count

gc.collect()

total_scene_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'deleted_summary': deleted_summary,
    'total_faces_deleted': total_faces_deleted,
    'total_scene_faces': total_scene_faces
}
`;

async function main() {
    console.log("Purging all village, crafted, and non-nature objects...");
    const res = await runBlenderPy(pyScript);
    console.log("Purge result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
