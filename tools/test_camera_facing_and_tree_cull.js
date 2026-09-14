import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import mathutils
import math

cam = bpy.data.objects.get("Camera")
if not cam:
    raise Exception("Camera not found")

cam_eye = cam.location.copy()

# Immune campsite zone
min_safe_x, max_safe_x = -975.0, -945.0
min_safe_y, max_safe_y = 60.0, 90.0

tree_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and len(o.data.polygons) > 0 and any(k in o.name.lower() for k in ['leaves', 'log', 'wood'])
]

other_objs = [
    o for o in bpy.context.scene.objects
    if o.type == 'MESH' and len(o.data.polygons) > 0 and o not in tree_objs and o.name not in ['Camera', 'Light', 'Campfire__4', 'Campfire__4.001', 'CAMERA_VIEW_GUIDE', 'VIEWPORT_LOOK_GUIDE']
]

results = {}
total_backface_tree = 0
total_bottom_tree = 0
total_backface_terrain = 0

for obj in tree_objs:
    mesh = obj.data
    mw = obj.matrix_world
    rot_mat = mw.to_3x3()
    
    back_count = 0
    bot_count = 0
    
    for f in mesh.polygons:
        wc = mw @ f.center
        # Skip campsite
        if min_safe_x <= wc.x <= max_safe_x and min_safe_y <= wc.y <= max_safe_y:
            continue
            
        wn = (rot_mat @ f.normal).normalized()
        to_cam = (cam_eye - wc).normalized()
        
        # 1. Bottom faces
        if wn.z < -0.7:
            bot_count += 1
            continue
            
        # 2. Facing away from camera (dot product < 0)
        dot = wn.dot(to_cam)
        if dot < 0.05: # pointing away from camera with 0.05 margin
            back_count += 1
            
    results[obj.name] = {
        'total_faces': len(mesh.polygons),
        'bottom_faces': bot_count,
        'backfaces_away_from_cam': back_count,
        'cullable': bot_count + back_count
    }
    total_bottom_tree += bot_count
    total_backface_tree += back_count

for obj in other_objs:
    mesh = obj.data
    mw = obj.matrix_world
    rot_mat = mw.to_3x3()
    back_count = 0
    bot_count = 0
    
    for f in mesh.polygons:
        wc = mw @ f.center
        if min_safe_x <= wc.x <= max_safe_x and min_safe_y <= wc.y <= max_safe_y:
            continue
        wn = (rot_mat @ f.normal).normalized()
        to_cam = (cam_eye - wc).normalized()
        
        if wn.z < -0.7:
            bot_count += 1
            continue
            
        dot = wn.dot(to_cam)
        if dot < 0.0:
            back_count += 1
            
    results[obj.name] = {
        'total_faces': len(mesh.polygons),
        'bottom_faces': bot_count,
        'backfaces_away_from_cam': back_count,
        'cullable': bot_count + back_count
    }
    total_backface_terrain += back_count + bot_count

__result__ = {
    'camera_eye': list(cam_eye),
    'total_cullable_tree_faces': total_bottom_tree + total_backface_tree,
    'total_cullable_terrain_faces': total_backface_terrain,
    'grand_total_cullable': total_bottom_tree + total_backface_tree + total_backface_terrain,
    'details': results
}
`;

async function main() {
    console.log("Simulating camera-facing and backface culling across all trees and terrain...");
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 120000);
    console.log("Simulation Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
