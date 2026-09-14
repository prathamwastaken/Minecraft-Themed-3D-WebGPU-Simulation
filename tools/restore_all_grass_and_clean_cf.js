import fs from 'fs';
import readline from 'readline';
import { runBlenderPy } from './run_blender_helper.js';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';
const destObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\restored_all_foliage.obj';

const FOLIAGE_NAMES = [
    'short_grass',
    'tall_grass',
    'pink_petals',
    'dandelion',
    'poppy',
    'cornflower',
    'fern',
    'large_fern',
    'bush',
    'firefly_bush',
    'rose_bush',
    'wildflowers',
    'azure_bluet',
    'oxeye_daisy'
];

async function main() {
    console.log('Extracting all grass, flowers, and foliage from render.obj...');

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
    console.log(`Loaded ${verts.length - 1} vertices. Pass 2: Finding foliage faces...`);

    const fileStream2 = fs.createReadStream(srcObjPath);
    const rl2 = readline.createInterface({ input: fileStream2, crlfDelay: Infinity });

    const keptFaces = [];
    const usedVerts = new Set();
    const usedTex = new Set();
    const usedNorms = new Set();

    let currentGroup = 'default';
    let currentMtl = '';
    const stats = {};

    for await (const line of rl2) {
        if (line.startsWith('g ') || line.startsWith('o ')) {
            currentGroup = line.trim();
        } else if (line.startsWith('usemtl ')) {
            currentMtl = line.trim();
        } else if (line.startsWith('f ')) {
            const nameLower = currentGroup.toLowerCase();
            const mtlLower = currentMtl.toLowerCase();
            const isFoliage = FOLIAGE_NAMES.some(fn => nameLower.includes(fn) || mtlLower.includes(fn));

            if (isFoliage) {
                const parts = line.trim().split(/\s+/).slice(1);
                for (const p of parts) {
                    const sub = p.split('/');
                    usedVerts.add(parseInt(sub[0]));
                    if (sub[1]) usedTex.add(parseInt(sub[1]));
                    if (sub[2]) usedNorms.add(parseInt(sub[2]));
                }
                keptFaces.push({ group: currentGroup, mtl: currentMtl, line });
                const key = currentGroup.replace(/^[go]\s+/, '').trim();
                stats[key] = (stats[key] || 0) + 1;
            }
        }
    }

    console.log(`Found ${keptFaces.length} foliage faces:`, JSON.stringify(stats, null, 2));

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

    // Import into Blender & clean weird Restored_CF_restored_cf_hill
    console.log('Cleaning Restored_CF_restored_cf_hill and importing grass foliage into Blender...');
    const blenderScript = `
import bpy

# 1. Remove weird Restored_CF_restored_cf_hill and any other test artifacts
for o in list(bpy.data.objects):
    name_lower = o.name.lower()
    if 'restored_cf' in name_lower:
        bpy.data.objects.remove(o, do_unlink=True)

# 2. Remove old foliage meshes if any
for o in list(bpy.data.objects):
    name_lower = o.name.lower()
    if any(fn in name_lower for fn in ['short_grass', 'tall_grass', 'dandelion', 'poppy', 'wildflower', 'fern', 'rose_bush']):
        bpy.data.objects.remove(o, do_unlink=True)

# 3. Import clean foliage OBJ
extracted_path = r"${destObjPath}"
bpy.ops.wm.obj_import(filepath=extracted_path)
imported = [o for o in bpy.context.selected_objects if o.type == 'MESH']

# 4. Export Draco GLB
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
    'removed_weird_hill': True,
    'imported_foliage_objects': len(imported),
    'imported_foliage_faces': sum(len(o.data.polygons) for o in imported),
    'total_scene_faces': sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'),
    'exported_size_mb': f"{file_size_mb:.2f} MB"
}
`;

    const result = await runBlenderPy(blenderScript, '127.0.0.1', 9876, 300000);
    console.log('Blender Foliage Import & Export Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
