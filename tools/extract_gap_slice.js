import fs from 'fs';
import readline from 'readline';
import { runBlenderPy } from './run_blender_helper.js';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';
const destObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\extracted_gap_slice.obj';

// Gap Slice Bounding Box:
// X: [-950.0, -855.0], Y: [-450.0, 350.0], Z: [0.0, 120.0]
const minX = -950.0, maxX = -855.0;
const minY = -450.0, maxY = 350.0;
const minZ = 0.0, maxZ = 120.0;

async function extractGapSlice() {
    console.log('Streaming and extracting gap slice from render.obj in Node.js...');
    const fileStream = fs.createReadStream(srcObjPath);
    const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity
    });

    const outStream = fs.createWriteStream(destObjPath);
    outStream.write('mtllib render.mtl\n');

    console.log('Pass 1: Reading vertices...');
    const verts = [];
    verts.push(null); // 0th

    for await (const line of rl) {
        if (line.startsWith('v ')) {
            const parts = line.trim().split(/\s+/);
            const x = parseFloat(parts[1]);
            const y = parseFloat(parts[2]);
            const z = parseFloat(parts[3]);
            verts.push({ x, y, z, line });
        }
    }
    console.log(`Loaded ${verts.length - 1} vertices. Pass 2: Finding faces in gap slice...`);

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

    console.log(`Found ${keptFaces.length} faces in gap slice! Writing extracted OBJ...`);

    const fileStream3 = fs.createReadStream(srcObjPath);
    const rl3 = readline.createInterface({
        input: fileStream3,
        crlfDelay: Infinity
    });

    let vIdxCounter = 0;
    let vtIdxCounter = 0;
    let vnIdxCounter = 0;

    let newVertCount = 0;
    let newTexCount = 0;
    let newNormCount = 0;

    const vertMap = new Map();
    const texMap = new Map();
    const normMap = new Map();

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
    const sizeKb = (fs.statSync(destObjPath).size / 1024).toFixed(1);
    console.log(`Extracted gap slice saved to ${destObjPath} (${sizeKb} KB)!`);

    // Import into Blender & apply safe surface buffer
    console.log('Importing gap slice into Blender and linking...');
    const blenderScript = `
import bpy
import bmesh

extracted_path = r"${destObjPath}"

bpy.ops.wm.obj_import(filepath=extracted_path)
imported = bpy.context.selected_objects

# Filter bottom faces and deep underground cave stone for maximum performance
for obj in imported:
    if obj.type == 'MESH':
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        
        # Keep surface & cull pure bottom faces pointing straight down
        del_faces = [f for f in bm.faces if f.normal.z < -0.7]
        if del_faces:
            bmesh.ops.delete(bm, geom=del_faces, context='FACES')
            loose = [v for v in bm.verts if not v.link_faces]
            bmesh.ops.delete(bm, geom=loose, context='VERTS')
            bm.to_mesh(obj.data)
            obj.data.update()
        bm.free()

__result__ = {
    'imported_count': len(imported),
    'imported_objects': [o.name for o in imported],
    'total_scene_objects': len(bpy.context.scene.objects),
    'total_scene_faces': sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
}
`;
    const result = await runBlenderPy(blenderScript, '127.0.0.1');
    console.log('Blender Result:', JSON.stringify(result, null, 2));
}

extractGapSlice().catch(console.error);
