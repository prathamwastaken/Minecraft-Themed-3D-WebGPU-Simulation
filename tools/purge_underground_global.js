import { runBlenderPy } from './run_blender_helper.js';

const pyScript = `
import bpy
import bmesh
import gc

# Objects to purge everywhere
target_keywords = [
    'lichen', 
    'calcite', 
    'ore', 
    'glass', 
    'dripstone', 
    'sulfur', 
    'cinnabar', 
    'spawner', 
    'infested'
]

targets = []
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        n_low = o.name.lower()
        if any(k in n_low for k in target_keywords):
            targets.append(o)

deleted_summary = {}
total_faces_deleted = 0

for obj in targets:
    mesh = obj.data
    face_count = len(mesh.polygons)
    if face_count > 0:
        bm = bmesh.new()
        bm.from_mesh(mesh)
        # Delete all faces and vertices
        bmesh.ops.delete(bm, geom=bm.faces[:], context='FACES_ONLY')
        bmesh.ops.delete(bm, geom=bm.verts[:], context='VERTS')
        bm.to_mesh(mesh)
        mesh.update()
        bm.free()
        
        deleted_summary[obj.name] = face_count
        total_faces_deleted += face_count

gc.collect()

total_scene_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')

__result__ = {
    'deleted_summary': deleted_summary,
    'total_faces_deleted': total_faces_deleted,
    'total_scene_faces': total_scene_faces
}
`;

async function main() {
    console.log("Purging all underground lichen, calcite, ores, glass, dripstone, etc. globally...");
    const res = await runBlenderPy(pyScript);
    console.log("Purge result:", JSON.stringify(res, null, 2));
}

main().catch(console.error);
