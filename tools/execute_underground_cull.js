import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

cursor = mathutils.Vector((-332.0, 274.36, 11.3))

dirt = bpy.data.objects.get('Dirt')
grass = bpy.data.objects.get('Grass_Block')
diorite = bpy.data.objects.get('Diorite')

target_objs = [o for o in [dirt, grass, diorite] if o]

# Build heightmap for the area
height_grid = {}
for obj in target_objs:
    mw = obj.matrix_world
    for f in obj.data.polygons:
        wc = mw @ f.center
        if (wc - cursor).length <= 60:
            gx = round(wc.x)
            gy = round(wc.y)
            key = (gx, gy)
            if key not in height_grid or wc.z > height_grid[key]:
                height_grid[key] = wc.z

deleted_stats = {}

for obj in target_objs:
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(obj.data)
    mw = obj.matrix_world
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        if (wc - cursor).length <= 60:
            gx = round(wc.x)
            gy = round(wc.y)
            top_z = height_grid.get((gx, gy), wc.z)
            
            # If there is at least 3m of solid terrain above and face is at or below Z=16
            if (top_z - wc.z) >= 3.0 and wc.z < 16.0:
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
    console.log('Executing safe underground cave purge in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
