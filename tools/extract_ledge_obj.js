import fs from 'fs';
import readline from 'readline';
import { runBlenderPy } from './run_blender_helper.js';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';
const destObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\extracted_ledge.obj';

// Ledge Bounding Box:
// X: [-995, -935], Y: [20, 130], Z: [50, 100]
const minX = -995.0, maxX = -935.0;
const minY = 20.0, maxY = 130.0;
const minZ = 50.0, maxZ = 100.0;

async function extractLedge() {
    console.log('Streaming and extracting ledge region from render.obj in Node.js...');
    const fileStream = fs.createReadStream(srcObjPath);
    const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity
    });

    const outStream = fs.createWriteStream(destObjPath);
    outStream.write('mtllib render.mtl\n');

    let vertIndex = 1;
    let texIndex = 1;
    let normIndex = 1;

    // Map old 1-based index to new 1-based index
    const vertMap = new Map();
    const texMap = new Map();
    const normMap = new Map();

    let newVertCount = 0;
    let newTexCount = 0;
    let newNormCount = 0;

    // We first read vertices and store only those in box
    // Because OBJ can be multi-GB, let's do two-pass or in-memory vertex buffer
    console.log('Reading vertices...');
    const verts = []; // index 1-based
    verts.push(null); // 0th placeholder

    let lineCount = 0;
    for await (const line of rl) {
        lineCount++;
        if (line.startsWith('v ')) {
            const parts = line.trim().split(/\s+/);
            const x = parseFloat(parts[1]);
            const y = parseFloat(parts[2]);
            const z = parseFloat(parts[3]);
            verts.push({ x, y, z, line });
        }
    }
    console.log(`Loaded ${verts.length - 1} vertices. Now filtering faces...`);

    // Pass 2: find faces in bounding box
    const fileStream2 = fs.createReadStream(srcObjPath);
    const rl2 = readline.createInterface({
        input: fileStream2,
        crlfDelay: Infinity
    });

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

    console.log(`Found ${keptFaces.length} faces in cliff ledge region! Writing extracted OBJ...`);

    // Pass 3: Write out only used vertices, tex coords, normals, and faces
    const fileStream3 = fs.createReadStream(srcObjPath);
    const rl3 = readline.createInterface({
        input: fileStream3,
        crlfDelay: Infinity
    });

    let vIdxCounter = 0;
    let vtIdxCounter = 0;
    let vnIdxCounter = 0;

    for await (const line of rl3) {
        if (line.startsWith('v ')) {
            vIdxCounter++;
            if (usedVerts.has(vIdxCounter)) {
                newVertCount++;
                vertMap.set(vIdxCounter, newVertCount);
                outStream.write(line + '\n');
            }
        } else if (line.startsWith('vt ')) {
            vtIdxCounter++;
            if (usedTex.has(vtIdxCounter)) {
                newTexCount++;
                texMap.set(vtIdxCounter, newTexCount);
                outStream.write(line + '\n');
            }
        } else if (line.startsWith('vn ')) {
            vnIdxCounter++;
            if (usedNorms.has(vnIdxCounter)) {
                newNormCount++;
                normMap.set(vnIdxCounter, newNormCount);
                outStream.write(line + '\n');
            }
        }
    }

    let lastGroup = '';
    let lastMtl = '';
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
        const remappedParts = parts.map(p => {
            const sub = p.split('/');
            const oldV = parseInt(sub[0]);
            const newV = vertMap.get(oldV) || 1;
            const newVt = sub[1] ? (texMap.get(parseInt(sub[1])) || '') : '';
            const newVn = sub[2] ? (normMap.get(parseInt(sub[2])) || '') : '';
            if (newVn) return `${newV}/${newVt}/${newVn}`;
            if (newVt) return `${newV}/${newVt}`;
            return `${newV}`;
        });
        outStream.write(`f ${remappedParts.join(' ')}\n`);
    }

    outStream.end();
    console.log(`Extracted ledge saved to ${destObjPath}! Size: ${(fs.statSync(destObjPath).size / 1024).toFixed(1)} KB`);

    // Now import this lightweight OBJ into Blender instantly!
    console.log('Importing extracted ledge into Blender...');
    const blenderScript = `
import bpy

extracted_path = r"${destObjPath}"

bpy.ops.wm.obj_import(filepath=extracted_path)
imported = bpy.context.selected_objects

__result__ = {
    'imported_objects_count': len(imported),
    'imported_names': [o.name for o in imported],
    'total_scene_objects': len(bpy.context.scene.objects)
}
`;
    const result = await runBlenderPy(blenderScript, '127.0.0.1');
    console.log('Blender Import Result:', JSON.stringify(result, null, 2));
}

extractLedge().catch(console.error);
