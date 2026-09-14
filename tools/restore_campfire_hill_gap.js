import fs from 'fs';
import readline from 'readline';
import { runBlenderPy } from './run_blender_helper.js';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';
const destObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\restored_cf_hill.obj';

// Bounding box for the missing campfire hillside slope
const minX = -970.0, maxX = -935.0;
const minY = 55.0, maxY = 95.0;
const minZ = -100.0, maxZ = -60.0;

// Exclude objects we already have intact so we don't create duplicates
const EXCLUDE_GROUPS = ['Campfire__4', 'Spruce_Wood', 'Glass', 'Bee_Nest'];

async function main() {
    console.log(`Extracting missing hill slope X=[${minX}, ${maxX}], Y=[${minY}, ${maxY}], Z=[${minZ}, ${maxZ}] from render.obj...`);

    // Pass 1: Read vertices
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

    for await (const line of rl2) {
        if (line.startsWith('g ') || line.startsWith('o ')) {
            currentGroup = line.trim();
        } else if (line.startsWith('usemtl ')) {
            currentMtl = line.trim();
        } else if (line.startsWith('f ')) {
            // Check if group is excluded
            const groupName = currentGroup.replace(/^[go]\s+/, '').trim();
            if (EXCLUDE_GROUPS.some(ex => groupName.includes(ex))) {
                continue;
            }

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
            }
        }
    }

    console.log(`Found ${keptFaces.length} faces in restored region! Writing OBJ...`);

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

    // Import into Blender
    console.log('Importing restored region into Blender...');
    const blenderScript = `
import bpy

# Clean up previous restored test if any
for o in list(bpy.data.objects):
    if 'Restored_CF_Hill' in o.name:
        bpy.data.objects.remove(o, do_unlink=True)

extracted_path = r"${destObjPath}"
bpy.ops.wm.obj_import(filepath=extracted_path)
imported = [o for o in bpy.context.selected_objects if o.type == 'MESH']

for o in imported:
    o.name = f"Restored_CF_{o.name}"

# Merge imported meshes into main corresponding scene meshes if matching name
# e.g., Restored_CF_Grass_Block into Grass_Block
merged_count = 0
for o in list(imported):
    base_name = o.name.replace("Restored_CF_", "").split(".")[0]
    target = bpy.data.objects.get(base_name)
    if target and target.type == 'MESH' and target != o:
        # Join into target
        bpy.ops.object.select_all(action='DESELECT')
        target.select_set(True)
        o.select_set(True)
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.join()
        merged_count += 1

# Remove Glass marker object so it doesn't render
glass = bpy.data.objects.get("Glass")
if glass:
    bpy.data.objects.remove(glass, do_unlink=True)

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
    'merged_count': merged_count,
    'total_scene_faces': sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'),
    'exported_size_mb': f"{file_size_mb:.2f} MB"
}
`;

    const result = await runBlenderPy(blenderScript, '127.0.0.1', 9876, 300000);
    console.log('Blender Import & Export Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
