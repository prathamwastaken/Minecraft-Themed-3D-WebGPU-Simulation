import fs from 'fs';
import readline from 'readline';
import { runBlenderPy } from './run_blender_helper.js';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';
const destObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\restored_4markers_box.obj';

// 4 Markers box:
// M1: [-777.97, -201.62, 8.06]
// M2: [-777.95, -361.47, 8.93]
// M3: [-872.47, -358.35, 7.95]
// M4: [-873.64, -214.58, 8.77]

// In render.obj coordinates:
// X is X: [-880, -770]
// Y is Height: [-10, 150]
// Z is Depth: [-370, -195]

const minX = -880.0, maxX = -770.0;
const minY = -10.0, maxY = 150.0;
const minZ = -370.0, maxZ = -195.0;

async function extractAndRestore() {
    console.log(`Extracting 4-marker box: X=[${minX}, ${maxX}], Y(height)=[${minY}, ${maxY}], Z(depth)=[${minZ}, ${maxZ}] from render.obj...`);

    // Pass 1: Read all vertices
    const fileStream1 = fs.createReadStream(srcObjPath);
    const rl1 = readline.createInterface({ input: fileStream1, crlfDelay: Infinity });

    const verts = [null];
    for await (const line of rl1) {
        if (line.startsWith('v ')) {
            const parts = line.trim().split(/\s+/);
            verts.push({
                x: parseFloat(parts[1]),
                y: parseFloat(parts[2]),
                z: parseFloat(parts[3]),
                line
            });
        }
    }
    console.log(`Loaded ${verts.length - 1} vertices. Pass 2: Finding faces...`);

    const fileStream2 = fs.createReadStream(srcObjPath);
    const rl2 = readline.createInterface({ input: fileStream2, crlfDelay: Infinity });

    const keptFaces = [];
    const usedVerts = new Set();
    const usedTex = new Set();
    const usedNorms = new Set();

    let currentGroup = 'default';
    let currentMtl = '';
    const groupStats = {};

    for await (const line of rl2) {
        if (line.startsWith('g ') || line.startsWith('o ')) {
            currentGroup = line.trim();
        } else if (line.startsWith('usemtl ')) {
            currentMtl = line.trim();
        } else if (line.startsWith('f ')) {
            const parts = line.trim().split(/\s+/).slice(1);
            let inBox = true;
            const faceVerts = [];
            for (const p of parts) {
                const vIdx = parseInt(p.split('/')[0]);
                const v = verts[vIdx];
                if (!v || v.x < minX || v.x > maxX || v.y < minY || v.y > maxY || v.z < minZ || v.z > maxZ) {
                    inBox = false;
                    break;
                }
                faceVerts.push(p);
            }
            if (inBox && faceVerts.length >= 3) {
                for (const p of faceVerts) {
                    const sub = p.split('/');
                    usedVerts.add(parseInt(sub[0]));
                    if (sub[1]) usedTex.add(parseInt(sub[1]));
                    if (sub[2]) usedNorms.add(parseInt(sub[2]));
                }
                keptFaces.push({ group: currentGroup, mtl: currentMtl, line });
                const key = currentGroup.replace(/^[go]\s+/, '').trim();
                groupStats[key] = (groupStats[key] || 0) + 1;
            }
        }
    }

    console.log(`Found ${keptFaces.length} faces across objects:`, JSON.stringify(groupStats, null, 2));

    const outStream = fs.createWriteStream(destObjPath);
    outStream.write('mtllib render.mtl\n');

    // Pass 3: Write remapped OBJ
    const fileStream3 = fs.createReadStream(srcObjPath);
    const rl3 = readline.createInterface({ input: fileStream3, crlfDelay: Infinity });

    let vIdx = 0, vtIdx = 0, vnIdx = 0;
    let newV = 0, newVt = 0, newVn = 0;
    const vertMap = new Map(), texMap = new Map(), normMap = new Map();

    for await (const line of rl3) {
        if (line.startsWith('v ')) {
            vIdx++;
            if (usedVerts.has(vIdx)) {
                newV++;
                vertMap.set(vIdx, newV);
                outStream.write(line + '\n');
            }
        } else if (line.startsWith('vt ')) {
            vtIdx++;
            if (usedTex.has(vtIdx)) {
                newVt++;
                texMap.set(vtIdx, newVt);
                outStream.write(line + '\n');
            }
        } else if (line.startsWith('vn ')) {
            vnIdx++;
            if (usedNorms.has(vnIdx)) {
                newVn++;
                normMap.set(vnIdx, newVn);
                outStream.write(line + '\n');
            }
        }
    }

    let lastGroup = '', lastMtl = '';
    for (const f of keptFaces) {
        if (f.group !== lastGroup) {
            outStream.write(f.group + '\n');
            lastGroup = f.group;
        }
        if (f.mtl !== lastMtl) {
            outStream.write(f.mtl + '\n');
            lastMtl = f.mtl;
        }
        const parts = f.line.trim().split(/\s+/).slice(1);
        const remapped = parts.map(p => {
            const sub = p.split('/');
            const v = vertMap.get(parseInt(sub[0])) || 1;
            const vt = sub[1] ? (texMap.get(parseInt(sub[1])) || '') : '';
            const vn = sub[2] ? (normMap.get(parseInt(sub[2])) || '') : '';
            if (vn) return `${v}/${vt}/${vn}`;
            if (vt) return `${v}/${vt}`;
            return `${v}`;
        });
        outStream.write(`f ${remapped.join(' ')}\n`);
    }

    outStream.end();
    await new Promise(r => outStream.on('finish', r));

    const sizeMb = (fs.statSync(destObjPath).size / (1024 * 1024)).toFixed(2);
    console.log(`Saved ${destObjPath} (${sizeMb} MB)!`);

    // Import into Blender & export Draco GLB
    console.log('Importing into Blender...');
    const blenderScript = `
import bpy

# Clean up previous restored test if any
for o in list(bpy.data.objects):
    if 'restored_4markers' in o.name.lower():
        bpy.data.objects.remove(o, do_unlink=True)

extracted_path = r"${destObjPath}"
bpy.ops.wm.obj_import(filepath=extracted_path)
imported = [o for o in bpy.context.selected_objects if o.type == 'MESH']

# Merge into corresponding existing scene meshes
for o in list(imported):
    base_name = o.name.replace("restored_4markers_box_", "").split(".")[0]
    target = bpy.data.objects.get(base_name)
    if target and target.type == 'MESH' and target != o:
        bpy.ops.object.select_all(action='DESELECT')
        target.select_set(True)
        o.select_set(True)
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.join()

# Export Draco GLB
export_path = r"w:\\javascript practice projects\\Minecraft Themed weather app\\public\\3D models\\mountain_landscape.glb"
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=export_path,
    export_format='GLB',
    use_selection=True,
    export_materials='EXPORT',
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6
)

import os
file_size_mb = os.path.getsize(export_path) / (1024 * 1024) if os.path.exists(export_path) else 0

__result__ = {
    'imported_objects': len(imported),
    'imported_faces': sum(len(o.data.polygons) for o in imported),
    'total_scene_faces': sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'),
    'exported_size_mb': f"{file_size_mb:.2f} MB"
}
`;

    const result = await runBlenderPy(blenderScript, '127.0.0.1', 9876, 300000);
    console.log('Blender Import & Export Result:', JSON.stringify(result, null, 2));
}

extractAndRestore().catch(console.error);
