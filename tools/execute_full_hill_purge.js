import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

x_min, x_max = -450, -330
y_min, y_max = 150, 400

target_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name in ['Dirt', 'Grass_Block', 'Diorite', 'Granite', 'Sand', 'Gravel']]

# 1. Build heightmap of the top surface
height_grid = {}
for obj in target_objs:
    mw = obj.matrix_world
    for f in obj.data.polygons:
        wc = mw @ f.center
        if x_min <= wc.x <= x_max and y_min <= wc.y <= y_max:
            gx = round(wc.x)
            gy = round(wc.y)
            key = (gx, gy)
            if key not in height_grid or wc.z > height_grid[key]:
                height_grid[key] = wc.z

deleted_stats = {}

# 2. Delete underground faces in Edit Mode with bmesh
for obj in target_objs:
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(obj.data)
    mw = obj.matrix_world
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        if x_min <= wc.x <= x_max and y_min <= wc.y <= y_max:
            gx = round(wc.x)
            gy = round(wc.y)
            top_z = height_grid.get((gx, gy), wc.z)
            
            # Check 3x3 neighborhood top_z
            local_top_z = top_z
            for dx in [-1, 0, 1]:
                for dy in [-1, 0, 1]:
                    n_top = height_grid.get((gx + dx, gy + dy))
                    if n_top is not None and n_top > local_top_z:
                        local_top_z = n_top
                        
            # If the face is >= 3m (3 blocks) below the local top surface
            if (local_top_z - wc.z) >= 3.0:
                faces_to_delete.append(f)
                
    count = len(faces_to_delete)
    bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
    
    # Remove loose vertices
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    
    bmesh.update_edit_mesh(obj.data)
    bpy.ops.object.mode_set(mode='OBJECT')
    
    deleted_stats[obj.name] = {
        'deleted_faces': count,
        'remaining_faces': len(obj.data.polygons)
    }

__result__ = deleted_stats
`;

async function main() {
    console.log('Purging all 8,000+ underground dirt/grass/diorite faces in hill...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
