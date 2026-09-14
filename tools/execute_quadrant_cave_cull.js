import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
from mathutils.kdtree import KDTree
import gc

# 4 Quadrants dividing the region X in [-700, -145], Y in [0, 600]
quadrants = [
    { "name": "Q1 (South-West)", "min_x": -700.0, "max_x": -425.0, "min_y": 0.0, "max_y": 300.0 },
    { "name": "Q2 (South-East)", "min_x": -425.0, "max_x": -145.0, "min_y": 0.0, "max_y": 300.0 },
    { "name": "Q3 (North-West)", "min_x": -700.0, "max_x": -425.0, "min_y": 300.0, "max_y": 600.0 },
    { "name": "Q4 (North-East)", "min_x": -425.0, "max_x": -145.0, "min_y": 300.0, "max_y": 600.0 },
]

target_names = ["Stone", "Andesite", "Diorite", "Granite", "Sandstone", "Gravel", "Dirt"]

quad_results = []
grand_total_deleted = 0

for q in quadrants:
    q_name = q["name"]
    min_x, max_x = q["min_x"], q["max_x"]
    min_y, max_y = q["min_y"], q["max_y"]
    
    # Build surface KDTree for this quadrant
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
        
    q_deleted = 0
    q_detail = {}
    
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
            q_detail[name] = count
            q_deleted += count
            
        bm.free()
        
    gc.collect()
    quad_results.append({ 'quadrant': q_name, 'deleted': q_deleted, 'detail': q_detail })
    grand_total_deleted += q_deleted

total_scene_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
total_scene_verts = sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'quad_results': quad_results,
    'grand_total_deleted': grand_total_deleted,
    'total_scene_faces': total_scene_faces,
    'total_scene_verts': total_scene_verts
}
`;

async function main() {
    console.log("Executing quadrant-by-quadrant cave culling across massive region...");
    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 300000);
    console.log("Result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
