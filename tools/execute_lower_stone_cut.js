import { runBlenderPy } from './run_blender_helper.js';

const script = `
import bpy
import bmesh
import mathutils

p1 = mathutils.Vector((-366.42, -500.01, 0))
p2 = mathutils.Vector((-331.33, -494.53, 0))

# Normal pointing towards inner mountain (positive Y direction)
# dx = 35.09, dy = 5.48
normal_inner = mathutils.Vector((-5.48, 35.09, 0)).normalized()

target_objects = ['Stone', 'Diorite.001', 'Andesite.001', 'Granite.001']
deleted_stats = {}

for name in target_objects:
    obj = bpy.data.objects.get(name)
    if not obj:
        continue
        
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(obj.data)
    
    mw = obj.matrix_world
    
    faces_to_delete = []
    for f in bm.faces:
        # Calculate world center of face
        w_center = mw @ f.calc_center_median()
        diff = mathutils.Vector((w_center.x - p1.x, w_center.y - p1.y, 0))
        # If dot <= 0, it's on the outer / lower hanging side
        if diff.dot(normal_inner) <= 0:
            faces_to_delete.append(f)
            
    count = len(faces_to_delete)
    bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
    
    # Remove unused loose vertices and edges
    loose_verts = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose_verts, context='VERTS')
    
    bmesh.update_edit_mesh(obj.data)
    bpy.ops.object.mode_set(mode='OBJECT')
    
    deleted_stats[name] = {
        'deleted_faces': count,
        'remaining_faces': len(obj.data.polygons)
    }

__result__ = deleted_stats
`;

async function main() {
    console.log('Cutting lower hanging stone along marker line in Blender...');
    const result = await runBlenderPy(script, '127.0.0.1');
    console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
