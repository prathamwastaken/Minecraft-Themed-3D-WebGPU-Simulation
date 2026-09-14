import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
from mathutils.kdtree import KDTree
import mathutils
import gc

cam = bpy.data.objects.get("Camera")
cam_eye = cam.location.copy() if cam else mathutils.Vector((-963.60, 76.71, 77.71))

# Immune campsite zone
min_safe_x, max_safe_x = -975.0, -945.0
min_safe_y, max_safe_y = 60.0, 90.0

# 9-box grid across entire map
x_splits = [-1050.0, -480.0, 80.0, 650.0]
y_splits = [-650.0, -220.0, 220.0, 650.0]

boxes = []
b_idx = 1
for xi in range(len(x_splits) - 1):
    for yi in range(len(y_splits) - 1):
        boxes.append({
            "name": f"Box {b_idx} (X:[{x_splits[xi]}, {x_splits[xi+1]}], Y:[{y_splits[yi]}, {y_splits[yi+1]}])",
            "min_x": x_splits[xi],
            "max_x": x_splits[xi+1],
            "min_y": y_splits[yi],
            "max_y": y_splits[yi+1]
        })
        b_idx += 1

target_names = [
    "Stone", "Dirt", "Grass_Block", "Birch_Leaves", "Birch_Log",
    "Oak_Leaves", "Oak_Log", "Acacia_Leaves", "Acacia_Log", "Acacia_Wood",
    "Spruce_Leaves", "Spruce_Log", "Dark_Oak_Leaves", "Dark_Oak_Log",
    "Cherry_Leaves", "Cherry_Log", "Sand", "Gravel", "Andesite", "Diorite", "Granite", "Sandstone", "Clay"
]

box_results = []
grand_total_deleted = 0

for b in boxes:
    b_name = b["name"]
    min_x, max_x = b["min_x"], b["max_x"]
    min_y, max_y = b["min_y"], b["max_y"]
    
    # Build surface KDTree for this box
    surface_pts = []
    for name in ['Grass_Block', 'Dirt', 'Snow', 'Snow_Block', 'Sand', 'Stationary_Water']:
        obj = bpy.data.objects.get(name)
        if obj and len(obj.data.polygons) > 0:
            mw = obj.matrix_world
            for v in obj.data.vertices:
                wc = mw @ v.co
                if min_x - 10 <= wc.x <= max_x + 10 and min_y - 10 <= wc.y <= max_y + 10:
                    surface_pts.append(wc)
                    
    kd = None
    if surface_pts:
        kd = KDTree(len(surface_pts))
        for i, pt in enumerate(surface_pts):
            kd.insert(pt, i)
        kd.balance()
        
    b_deleted = 0
    b_detail = {}
    
    for name in target_names:
        obj = bpy.data.objects.get(name)
        if not obj or obj.type != 'MESH' or len(obj.data.polygons) == 0:
            continue
            
        mesh = obj.data
        mw = obj.matrix_world
        rot_mat = mw.to_3x3()
        is_tree = any(k in name.lower() for k in ['leaves', 'log', 'wood'])
        is_underground_mat = any(k in name.lower() for k in ['stone', 'andesite', 'diorite', 'granite', 'gravel', 'sandstone'])
        
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bm.faces.ensure_lookup_table()
        
        faces_to_delete = []
        for f in bm.faces:
            wc = mw @ f.calc_center_median()
            # Skip campsite
            if min_safe_x <= wc.x <= max_safe_x and min_safe_y <= wc.y <= max_safe_y:
                continue
                
            if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
                wn = (rot_mat @ f.normal).normalized()
                to_cam = (cam_eye - wc).normalized()
                
                # 1. Check bottom faces
                if wn.z < -0.7:
                    faces_to_delete.append(f)
                    continue
                    
                # 2. Check camera backfaces
                dot = wn.dot(to_cam)
                threshold = 0.05 if is_tree else 0.0
                if dot < threshold:
                    faces_to_delete.append(f)
                    continue
                    
                # 3. Check isolated subterranean cave faces
                if is_underground_mat and kd:
                    co, index, dist = kd.find(wc)
                    if dist > 2.2: # Subterranean cave rock
                        faces_to_delete.append(f)
                        continue
                        
        if faces_to_delete:
            count = len(faces_to_delete)
            bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES_ONLY')
            orphans = [v for v in bm.verts if len(v.link_faces) == 0]
            if orphans:
                bmesh.ops.delete(bm, geom=orphans, context='VERTS')
            bm.to_mesh(mesh)
            mesh.update()
            b_detail[name] = count
            b_deleted += count
            
        bm.free()
        
    gc.collect()
    box_results.append({ 'box': b_name, 'deleted': b_deleted, 'detail': b_detail })
    grand_total_deleted += b_deleted

total_scene_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
total_scene_verts = sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'box_results': box_results,
    'grand_total_deleted': grand_total_deleted,
    'total_scene_faces': total_scene_faces,
    'total_scene_verts': total_scene_verts
}
`;

async function main() {
    console.log("Running comprehensive 9-box global final sweep across entire map...");
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 600000);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
