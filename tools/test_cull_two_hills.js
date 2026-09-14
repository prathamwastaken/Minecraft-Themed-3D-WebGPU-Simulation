import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils
import math

eye = mathutils.Vector((-963.04, 77.90, 78.49))
forward = mathutils.Vector((0.6803, -0.7235, -0.1170)).normalized()

# Sector containing the two distant hills: X in [-500, -250], Y in [-600, -350]
min_x, max_x = -500.0, -250.0
min_y, max_y = -600.0, -350.0

target_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and len(o.data.polygons) > 0 and o.name not in ['Camera', 'Light', 'Campfire__4', 'Campfire__4.001']
]

results = {}
total_cullable = 0

for obj in target_objs:
    mesh = obj.data
    mw = obj.matrix_world
    rot_mat = mw.to_3x3()
    
    back_count = 0
    bot_count = 0
    
    for f in mesh.polygons:
        wc = mw @ f.center
        if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
            wn = (rot_mat @ f.normal).normalized()
            to_cam = (eye - wc).normalized()
            
            # Bottom faces
            if wn.z < -0.7:
                bot_count += 1
                continue
                
            # Backfaces facing away from viewport
            dot = wn.dot(to_cam)
            if dot < 0.0:
                back_count += 1
                
    cull = bot_count + back_count
    if cull > 0:
        results[obj.name] = {
            'cullable': cull,
            'total_in_obj': len(mesh.polygons)
        }
        total_cullable += cull

__result__ = {
    'viewport_eye': list(eye),
    'sector': { 'min_x': min_x, 'max_x': max_x, 'min_y': min_y, 'max_y': max_y },
    'total_cullable': total_cullable,
    'details': results
}
`;

async function main() {
    console.log("Simulating culling on the two distant hills...");
    const res = await runBlenderPy(pyScript);
    console.log("Simulation Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
