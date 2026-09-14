import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = (-905.51, 104.30, 8.83)
p2 = (-947.39, 553.73, 1.40)

min_x = min(p1[0], p2[0])
max_x = max(p1[0], p2[0])
min_y = min(p1[1], p2[1])
max_y = max(p1[1], p2[1])

print(f"Purging underground beneath 2-block crust in: X=[{min_x}, {max_x}], Y=[{min_y}, {max_y}]")

foliage_names = {
    'cherry_leaves', 'oak_leaves', 'birch_leaves', 'dark_oak_leaves', 'acacia_leaves',
    'bush', 'short_grass', 'tall_grass', 'tall_seagrass', 'seagrass', 'pink_petals',
    'campfire', 'stationary_water', 'stationary_lava', 'lily_pad', 'water',
    'brown_mushroom', 'red_mushroom', 'lilac', 'peony', 'lily_of_the_valley',
    'sugar_cane', 'vines', 'firefly_bush', 'wildflowers', 'dandelion', 'poppy',
    'azure_bluet', 'cornflower', 'tulip', 'sunflower', 'rose_bush', 'sweet_berry_bush',
    'camera'
}

solid_mesh_objs = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and not any(fn in o.name.lower() for fn in foliage_names)
]

# 1. Build a high-resolution top-surface heightmap grid across the region
height_grid = {}
for obj in solid_mesh_objs:
    mw = obj.matrix_world
    # Check if object bounding box intersects
    obj_xs = [ (mw @ mathutils.Vector(b)).x for b in obj.bound_box ]
    obj_ys = [ (mw @ mathutils.Vector(b)).y for b in obj.bound_box ]
    if max(obj_xs) < min_x - 2 or min(obj_xs) > max_x + 2:
        continue
    if max(obj_ys) < min_y - 2 or min(obj_ys) > max_y + 2:
        continue
        
    for f in obj.data.polygons:
        wc = mw @ f.center
        if min_x - 2 <= wc.x <= max_x + 2 and min_y - 2 <= wc.y <= max_y + 2:
            gx = round(wc.x)
            gy = round(wc.y)
            key = (gx, gy)
            if key not in height_grid or wc.z > height_grid[key]:
                height_grid[key] = wc.z

# 2. Delete underground geometry beneath a solid 2-block buffer
deleted_per_object = {}
total_faces_deleted = 0

for obj in solid_mesh_objs:
    mesh = obj.data
    if len(mesh.polygons) == 0:
        continue
        
    mw = obj.matrix_world
    obj_xs = [ (mw @ mathutils.Vector(b)).x for b in obj.bound_box ]
    obj_ys = [ (mw @ mathutils.Vector(b)).y for b in obj.bound_box ]
    if max(obj_xs) < min_x or min(obj_xs) > max_x:
        continue
    if max(obj_ys) < min_y or min(obj_ys) > max_y:
        continue
        
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
            gx = round(wc.x)
            gy = round(wc.y)
            
            # Check local neighborhood top_z for slope protection
            top_z = height_grid.get((gx, gy), wc.z)
            local_top_z = top_z
            for dx in [-1, 0, 1]:
                for dy in [-1, 0, 1]:
                    n_top = height_grid.get((gx + dx, gy + dy))
                    if n_top is not None and n_top > local_top_z:
                        local_top_z = n_top
                        
            depth = local_top_z - wc.z
            
            # If deeper than 2 blocks below the surface (depth > 2.2)
            if depth > 2.2:
                faces_to_delete.append(f)
                
    count = len(faces_to_delete)
    if count > 0:
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        
        bm.to_mesh(mesh)
        mesh.update()
        
        total_faces_deleted += count
        deleted_per_object[obj.name] = {
            'deleted': count,
            'remaining': len(mesh.polygons)
        }
        
    bm.free()

__result__ = {
    'status': 'Underground geometry culled with 2-block surface buffer preserved',
    'region_bounds': {
        'x': [round(min_x, 2), round(max_x, 2)],
        'y': [round(min_y, 2), round(max_y, 2)]
    },
    'total_underground_faces_deleted': total_faces_deleted,
    'affected_objects': dict(sorted(deleted_per_object.items(), key=lambda item: item[1]['deleted'], reverse=True)[:15])
}
`;

async function main() {
    console.log('Purging underground beneath 2-block buffer in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
