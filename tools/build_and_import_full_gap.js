import fs from 'fs';
import readline from 'readline';
import { runBlenderPy } from './run_blender_helper.js';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';
const destObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\full_gap_bridge.obj';

const minX = -985.0, maxX = -840.0;
const minY = -550.0, maxY = 550.0;
const minZ = -10.0, maxZ = 120.0;

async function buildAndImport() {
    console.log(`Extracting 64,000+ faces in X=[${minX}, ${maxX}], Y=[${minY}, ${maxY}] from render.obj...`);
    
    // Pass 1: Read all vertices
    const fileStream1 = fs.createReadStream(srcObjPath);
    const rl1 = readline.createInterface({ input: fileStream1, crlfDelay: Infinity });

    const verts = [];
    verts.push(null);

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
            currentGroup = line;
        } else if (line.startsWith('usemtl ')) {
            currentMtl = line;
        } else if (line.startsWith('f ')) {
            const parts = line.trim().split(/\s+/).slice(1);
            let inBox = true;
            for (const p of parts) {
                const vIdx = parseInt(p.split('/')[0]);
                const v = verts[vIdx];
                if (!v || v.x < minX || v.x > maxX || v.y < minY || v.y > maxY || v.z < minZ || v.z > maxZ) {
                    inBox = false;
                    break;
                }
            }
            if (inBox && parts.length >= 3) {
                for (const p of parts) {
                    const sub = p.split('/');
                    usedVerts.add(parseInt(sub[0]));
                    if (sub[1]) usedTex.add(parseInt(sub[1]));
                    if (sub[2]) usedNorms.add(parseInt(sub[2]));
                }
                keptFaces.push({ group: currentGroup, mtl: currentMtl, line });
            }
        }
    }

    console.log(`Found ${keptFaces.length} faces! Writing ${destObjPath}...`);

    const outStream = fs.createWriteStream(destObjPath);
    outStream.write('mtllib render.mtl\n');

    // Pass 3: Remap indices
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
    const sizeMb = (fs.statSync(destObjPath).size / (1024 * 1024)).toFixed(2);
    console.log(`Saved ${destObjPath} (${sizeMb} MB)!`);

    // Import into Blender
    console.log('Importing full bridge OBJ into Blender...');
    const blenderScript = `
import bpy

# Remove old partial bridge objects
for o in bpy.context.scene.objects:
    if any(k in o.name.lower() for k in ['restored_valley', 'bridge_gap', 'extracted_gap', 'extracted_full_gap']):
        bpy.data.objects.remove(o, do_unlink=True)

extracted_path = r"${destObjPath}"
bpy.ops.wm.obj_import(filepath=extracted_path)
imported = bpy.context.selected_objects

for o in imported:
    o.name = f"Bridge_{o.name}"

__result__ = {
    'status': 'Imported into Blender successfully without exporting to Three.js',
    'imported_objects_count': len(imported),
    'sample_imported': [o.name for o in imported[:10]],
    'total_scene_objects': len(bpy.context.scene.objects),
    'total_scene_faces': sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
}
`;
    const result = await runBlenderPy(blenderScript, '127.0.0.1');
    console.log('Blender Import Result:', JSON.stringify(result, null, 2));
}

buildAndImport().catch(console.error);
