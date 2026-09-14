import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import mathutils
import gc

cam = bpy.data.objects.get("Camera")
if not cam:
    raise Exception("Camera not found")

cam_eye = cam.location.copy()

# 100% Protected Campsite Exclusion Zone
min_safe_x, max_safe_x = -975.0, -945.0
min_safe_y, max_safe_y = 60.0, 90.0

# Prioritize heavy foliage and tree objects first, then terrain
target_objs = [
    "Oak_Leaves", "Birch_Leaves", "Acacia_Leaves", "Spruce_Leaves", "Cherry_Leaves", "Dark_Oak_Leaves",
    "Birch_Log", "Oak_Log", "Acacia_Log", "Spruce_Log", "Cherry_Log", "Dark_Oak_Log",
    "Grass_Block", "Dirt", "Stone", "Stationary_Water", "Sand", "Gravel", "Andesite"
]

results = {}
total_deleted = 0

for name in target_objs:
    obj = bpy.data.objects.get(name)
    if not obj or obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue
        
    mesh = obj.data
    mw = obj.matrix_world
    rot_mat = mw.to_3x3()
    
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    is_tree = any(k in name.lower() for k in ['leaves', 'log', 'wood'])
    
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        # Protect campsite
        if min_safe_x <= wc.x <= max_safe_x and min_safe_y <= wc.y <= max_safe_y:
            continue
            
        wn = (rot_mat @ f.normal).normalized()
        to_cam = (cam_eye - wc).normalized()
        
        # 1. Bottom faces
        if wn.z < -0.7:
            faces_to_delete.append(f)
            continue
            
        # 2. Backfaces pointing away from camera
        dot = wn.dot(to_cam)
        threshold = 0.05 if is_tree else 0.0
        if dot < threshold:
            faces_to_delete.append(f)
            
    if faces_to_delete:
        count = len(faces_to_delete)
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES_ONLY')
        
        orphans = [v for v in bm.verts if len(v.link_faces) == 0]
        if orphans:
            bmesh.ops.delete(bm, geom=orphans, context='VERTS')
            
        bm.to_mesh(mesh)
        mesh.update()
        results[name] = { 'deleted': count, 'remaining': len(mesh.polygons) }
        total_deleted += count
    else:
        results[name] = { 'deleted': 0, 'remaining': len(mesh.polygons) }
        
    bm.free()

gc.collect()

total_scene_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
total_scene_verts = sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'results': results,
    'total_deleted': total_deleted,
    'total_scene_faces': total_scene_faces,
    'total_scene_verts': total_scene_verts
}
`;

async function main() {
    console.log("Executing camera-facing and backface culling across trees and terrain...");
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 180000);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
