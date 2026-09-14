import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
from mathutils.kdtree import KDTree
import gc

boxes = [
    { "name": "Box 1 (South-West: X in [-150, 230], Y in [-535, -150])", "min_x": -150.0, "max_x": 230.0, "min_y": -535.0, "max_y": -150.0 },
    { "name": "Box 2 (South-East: X in [230, 610], Y in [-535, -150])", "min_x": 230.0, "max_x": 610.0, "min_y": -535.0, "max_y": -150.0 },
    { "name": "Box 3 (Mid-West: X in [-150, 230], Y in [-150, 225])", "min_x": -150.0, "max_x": 230.0, "min_y": -150.0, "max_y": 225.0 },
    { "name": "Box 4 (Mid-East: X in [230, 610], Y in [-150, 225])", "min_x": 230.0, "max_x": 610.0, "min_y": -150.0, "max_y": 225.0 },
    { "name": "Box 5 (North-West: X in [-150, 230], Y in [225, 600])", "min_x": -150.0, "max_x": 230.0, "min_y": 225.0, "max_y": 600.0 },
    { "name": "Box 6 (North-East: X in [230, 610], Y in [225, 600])", "min_x": 230.0, "max_x": 610.0, "min_y": 225.0, "max_y": 600.0 },
]

target_names = ["Stone", "Andesite", "Diorite", "Granite", "Sandstone", "Gravel", "Dirt"]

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
        
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bm.faces.ensure_lookup_table()
        
        faces_to_delete = []
        for f in bm.faces:
            wc = mw @ f.calc_center_median()
            if min_x <= wc.x <= max_x and min_y <= wc.y <= max_y:
                if kd:
                    co, index, dist = kd.find(wc)
                    if dist > 2.2: # Subterranean cave face
                        faces_to_delete.append(f)
                else:
                    faces_to_delete.append(f)
                    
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
    console.log("Executing 6-box cave culling across the eastern half of the map...");
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 360000);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
