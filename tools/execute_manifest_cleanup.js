import { runBlenderPy } from './run_blender_helper.js';
import fs from 'fs';

function parseManifest() {
    const content = fs.readFileSync('CLEANUP_MANIFEST.md', 'utf8');
    const lines = content.split('\n');
    const toRemove = [];
    const toKeep = [];
    
    for (const line of lines) {
        if (!line.startsWith('|')) continue;
        const parts = line.split('|').map(p => p.trim());
        if (parts.length < 5) continue;
        
        const action = parts[1];
        const rawName = parts[2];
        const match = rawName.match(/`([^`]+)`/);
        if (!match) continue;
        
        const objName = match[1];
        if (action.toUpperCase().includes('REMOVE')) {
            toRemove.push(objName);
        } else if (action.toUpperCase().includes('KEEP')) {
            toKeep.push(objName);
        }
    }
    return { toRemove, toKeep };
}

async function runBatch(batch, batchIndex, totalBatches) {
    const jsonList = JSON.stringify(batch);
    const pyScript = `
import bpy
import bmesh
import gc
import mathutils

obj_names = ${jsonList}
min_x, max_x = -975.0, -945.0
min_y, max_y = 60.0, 90.0
min_z, max_z = 55.0, 95.0

results = {}
total_deleted = 0

for name in obj_names:
    obj = bpy.data.objects.get(name)
    if not obj or obj.type != 'MESH':
        continue
        
    mesh = obj.data
    poly_count = len(mesh.polygons)
    if poly_count == 0:
        continue
        
    mw = obj.matrix_world
    
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        # Check if inside immune campfire ledge zone
        in_campsite = (min_x <= wc.x <= max_x and min_y <= wc.y <= max_y and min_z <= wc.z <= max_z)
        if not in_campsite:
            faces_to_delete.append(f)
            
    if faces_to_delete:
        count = len(faces_to_delete)
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES_ONLY')
        
        # Clean orphan vertices
        orphans = [v for v in bm.verts if len(v.link_faces) == 0]
        if orphans:
            bmesh.ops.delete(bm, geom=orphans, context='VERTS')
            
        bm.to_mesh(mesh)
        mesh.update()
        results[name] = { 'deleted': count, 'remaining': len(mesh.polygons) }
        total_deleted += count
    else:
        results[name] = { 'deleted': 0, 'remaining': poly_count }
        
    bm.free()

gc.collect()

__result__ = {
    'results': results,
    'total_deleted': total_deleted
}
`;

    const res = await runBlenderPy(pyScript, '127.0.0.1', 9876, 120000);
    return res.output;
}

async function main() {
    const { toRemove, toKeep } = parseManifest();
    console.log(`Parsed Manifest: ${toRemove.length} objects to REMOVE, ${toKeep.length} objects to KEEP.`);
    
    const BATCH_SIZE = 6;
    const batches = [];
    for (let i = 0; i < toRemove.length; i += BATCH_SIZE) {
        batches.push(toRemove.slice(i, i + BATCH_SIZE));
    }
    
    console.log(`Split into ${batches.length} safe batches.`);
    
    let grandTotalDeleted = 0;
    const allResults = {};
    
    for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];
        console.log(`\nExecuting Batch ${i + 1}/${batches.length}: [${batch.join(', ')}]...`);
        const out = await runBatch(batch, i + 1, batches.length);
        if (out && out.results) {
            for (const [k, v] of Object.entries(out.results)) {
                allResults[k] = v;
                if (v.deleted > 0) {
                    console.log(`  - ${k}: removed ${v.deleted.toLocaleString()} faces (${v.remaining} kept on ledge)`);
                }
            }
            grandTotalDeleted += out.total_deleted || 0;
        }
    }
    
    // Query final scene face count
    const statScript = `
import bpy
total_faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
total_verts = sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type == 'MESH')
__result__ = {'faces': total_faces, 'verts': total_verts}
`;
    const stats = await runBlenderPy(statScript);
    
    console.log("\n==========================================");
    console.log(`CLEANUP COMPLETE!`);
    console.log(`Total Faces Deleted: ${grandTotalDeleted.toLocaleString()}`);
    console.log(`Final Scene Faces: ${stats.output.faces.toLocaleString()}`);
    console.log(`Final Scene Vertices: ${stats.output.verts.toLocaleString()}`);
    console.log("==========================================");
}

main().catch(console.error);
