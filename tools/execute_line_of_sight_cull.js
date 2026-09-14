import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import mathutils
import math
import gc

cam = bpy.data.objects.get("Camera")
cam_eye = cam.location.copy()

# Marker 3 ridge crest
m3 = mathutils.Vector((-914.90, -136.24, 67.00))
v_eye_m3 = m3 - cam_eye
dist_m3 = math.sqrt(v_eye_m3.x**2 + v_eye_m3.y**2)
slope_m3 = (m3.z - cam_eye.z) / dist_m3

print(f"Executing Line-of-Sight Cull from Eye {cam_eye} over Ridge {m3} (slope={slope_m3:.4f})")

# Target objects in sector
target_names = [
    "Oak_Leaves", "Oak_Log", "Birch_Leaves", "Birch_Log",
    "Grass_Block", "Dirt", "Stone", "Stationary_Water",
    "Sand", "Gravel", "Andesite", "Diorite", "Granite"
]

results = {}
total_deleted = 0

for name in target_names:
    obj = bpy.data.objects.get(name)
    if not obj or obj.type != 'MESH' or len(obj.data.polygons) == 0:
        continue
        
    mesh = obj.data
    mw = obj.matrix_world
    
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        # Check if in target sector behind ridge
        if wc.y < -140 and -970 <= wc.x <= -780:
            h_dist = math.sqrt((wc.x - cam_eye.x)**2 + (wc.y - cam_eye.y)**2)
            # Sight line height at this distance with 0.5 block safety buffer
            sight_z = cam_eye.z + (slope_m3 * h_dist) - 0.5
            
            # If below the sight line, it is occluded by the ridge
            if wc.z < sight_z:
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
    console.log("Running Line-of-Sight culling behind Marker 3 ridge...");
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 120000);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
