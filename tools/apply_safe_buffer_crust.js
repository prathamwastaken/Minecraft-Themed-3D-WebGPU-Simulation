import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

blend_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\clean_landscape_backup.blend"
bpy.ops.wm.open_mainfile(filepath=blend_path)

foliage_names = {
    'Cherry_Leaves', 'Oak_Leaves', 'Birch_Leaves', 'Dark_Oak_Leaves', 
    'Bush', 'Short_Grass', 'Tall_Seagrass', 'Seagrass', 'Pink_Petals', 
    'Campfire__4.001', 'Campfire__4', 'Stationary_Water', 'Stationary_Lava', 'Lily_Pad',
    'Brown_Mushroom', 'Red_Mushroom', 'Lilac', 'Peony', 'Lily_of_the_Valley',
    'Sugar_Cane', 'Vines', 'Firefly_Bush'
}

solid_mesh_objs = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and not any(fn.lower() in o.name.lower() for fn in foliage_names)
]

# 1. Build a high-resolution top-surface heightmap grid across all solid terrain
height_grid = {}
for obj in solid_mesh_objs:
    mw = obj.matrix_world
    for f in obj.data.polygons:
        wc = mw @ f.center
        gx = round(wc.x)
        gy = round(wc.y)
        key = (gx, gy)
        if key not in height_grid or wc.z > height_grid[key]:
            height_grid[key] = wc.z

# 2. Safe Buffer Purge:
# Keep a thick 2-block crust (depth <= 2.5) everywhere!
# Only delete deep subterranean cave blocks (depth >= 4.0 and deep below z < 60)
cull_stats = {}
total_deleted = 0

for obj in solid_mesh_objs:
    mw = obj.matrix_world
    
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        gx = round(wc.x)
        gy = round(wc.y)
        
        # Check local 3x3 neighborhood top_z so hills & slopes are completely protected
        top_z = height_grid.get((gx, gy), wc.z)
        local_top_z = top_z
        for dx in [-1, 0, 1]:
            for dy in [-1, 0, 1]:
                n_top = height_grid.get((gx + dx, gy + dy))
                if n_top is not None and n_top > local_top_z:
                    local_top_z = n_top
                    
        depth = local_top_z - wc.z
        
        # SAFE BUFFER RULE:
        # Keep 1-2 blocks thick solid surface crust everywhere!
        # Only delete if deep inside underground caves (depth >= 4.0 and wc.z < 60.0)
        if depth >= 4.0 and wc.z < 60.0:
            faces_to_delete.append(f)
            
    count = len(faces_to_delete)
    if count > 0:
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bm.to_mesh(obj.data)
        obj.data.update()
        
    bm.free()
    total_deleted += count
    cull_stats[obj.name] = {
        'deleted': count,
        'remaining': len(obj.data.polygons)
    }

all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
final_scene_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'status': 'Clean landscape reloaded with solid 2-block surface buffer everywhere!',
    'total_deleted_deep_cave_faces': total_deleted,
    'final_scene_faces': final_scene_faces,
    'top_cleaned': dict(sorted(cull_stats.items(), key=lambda item: item[1]['deleted'], reverse=True)[:8])
}
`;

async function main() {
    console.log('Reopening clean backup and applying safe 2-block surface buffer in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1', 9876, 120000);
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
