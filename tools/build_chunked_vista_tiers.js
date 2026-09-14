import fs from 'fs';
import readline from 'readline';
import { runBlenderPy } from './run_blender_helper.js';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';
const steveX = -960.5, steveY = 74.0, steveZ = -74.0;

const FOLIAGE_NAMES = [
    'short_grass', 'tall_grass', 'pink_petals', 'dandelion',
    'poppy', 'cornflower', 'fern', 'large_fern', 'bush',
    'firefly_bush', 'rose_bush', 'wildflowers', 'azure_bluet', 'oxeye_daisy'
];
const UNWANTED_ITEMS = ['bed', 'piston', 'torch', 'door', 'pressure_plate', 'carpet', 'glazed_terracotta', 'bell', 'grindstone', 'stone_cutter'];

const CHUNK_SIZE = 64.0; // 64m x 64m chunks for optimal frustum culling granularity

async function buildChunkedTier(tierName, minX, maxX, minZ, maxZ, folRadius, glbName) {
    console.log(`\n================= 🚀 BUILDING CHUNKED ${tierName.toUpperCase()} TIER =================`);
    console.log(`X range: [${minX}, ${maxX}] (${(maxX - minX).toFixed(0)}m), Z range: [${minZ}, ${maxZ}] (${(maxZ - minZ).toFixed(0)}m)`);
    const tempObjPath = `C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\chunked_${tierName}.obj`;
    const folRadiusSq = folRadius * folRadius;

    // Pass 1: Read vertex coordinates into typed arrays
    const MAX_VERTS = 8500000;
    const vx = new Float32Array(MAX_VERTS);
    const vy = new Float32Array(MAX_VERTS);
    const vz = new Float32Array(MAX_VERTS);

    console.log('Pass 1: Reading vertices...');
    const rl1 = readline.createInterface({ input: fs.createReadStream(srcObjPath), crlfDelay: Infinity });
    let vCount = 0;
    for await (const line of rl1) {
        if (line.startsWith('v ')) {
            vCount++;
            const s1 = line.indexOf(' ', 2);
            const s2 = line.indexOf(' ', s1 + 1);
            vx[vCount] = parseFloat(line.substring(2, s1));
            vy[vCount] = parseFloat(line.substring(s1 + 1, s2));
            vz[vCount] = parseFloat(line.substring(s2 + 1));
        }
    }
    console.log(`Loaded ${vCount} vertices.`);

    // Pass 2: Filter faces and assign to spatial grid chunks
    console.log('Pass 2: Filtering and partitioning into spatial chunks...');
    const rl2 = readline.createInterface({ input: fs.createReadStream(srcObjPath), crlfDelay: Infinity });

    const chunkFaces = new Map(); // key -> [{ mtl, line }]
    const usedVerts = new Set(), usedTex = new Set(), usedNorms = new Set();
    let currentGroup = 'default', currentMtl = '';
    let totalKept = 0;

    for await (const line of rl2) {
        if (line.startsWith('g ') || line.startsWith('o ')) {
            currentGroup = line.trim();
        } else if (line.startsWith('usemtl ')) {
            currentMtl = line.trim();
        } else if (line.startsWith('f ')) {
            const nameLower = currentGroup.toLowerCase();
            const mtlLower = currentMtl.toLowerCase();

            if (UNWANTED_ITEMS.some(u => nameLower.includes(u) || mtlLower.includes(u))) continue;

            const isFoliage = FOLIAGE_NAMES.some(fn => nameLower.includes(fn) || mtlLower.includes(fn));

            const parts = line.trim().split(/\s+/).slice(1);
            let inside = true;
            let avgX = 0, avgZ = 0;

            for (const p of parts) {
                const vi = parseInt(p.split('/')[0]);
                const px = vx[vi], py = vy[vi], pz = vz[vi];

                if (px < minX || px > maxX || pz < minZ || pz > maxZ) {
                    inside = false;
                    break;
                }

                if (isFoliage) {
                    const dx = px - steveX, dy = py - steveY, dz = pz - steveZ;
                    if ((dx * dx + dy * dy + dz * dz) > folRadiusSq) {
                        inside = false;
                        break;
                    }
                }

                avgX += px;
                avgZ += pz;
            }

            if (inside && parts.length >= 3) {
                avgX /= parts.length;
                avgZ /= parts.length;

                const cX = Math.floor((avgX - minX) / CHUNK_SIZE);
                const cZ = Math.floor((avgZ - minZ) / CHUNK_SIZE);
                const chunkKey = `Chunk_${cX}_${cZ}`;

                for (const p of parts) {
                    const sub = p.split('/');
                    usedVerts.add(parseInt(sub[0]));
                    if (sub[1]) usedTex.add(parseInt(sub[1]));
                    if (sub[2]) usedNorms.add(parseInt(sub[2]));
                }

                if (!chunkFaces.has(chunkKey)) {
                    chunkFaces.set(chunkKey, []);
                }
                chunkFaces.get(chunkKey).push({ mtl: currentMtl, line });
                totalKept++;
            }
        }
    }

    console.log(`Kept ${totalKept} faces across ${chunkFaces.size} spatial chunks. Writing OBJ...`);

    // Pass 3: Remap and write chunked OBJ
    const outStream = fs.createWriteStream(tempObjPath);
    outStream.write('mtllib render.mtl\n');

    const rl3 = readline.createInterface({ input: fs.createReadStream(srcObjPath), crlfDelay: Infinity });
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

    // Write faces grouped by Chunk object names
    for (const [chunkKey, faces] of chunkFaces.entries()) {
        outStream.write(`o ${chunkKey}\n`);
        let lastMtl = '';
        for (const f of faces) {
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
    }

    outStream.end();
    await new Promise(r => outStream.on('finish', r));

    const objSizeMb = (fs.statSync(tempObjPath).size / 1048576).toFixed(2);
    console.log(`Saved ${tempObjPath} (${objSizeMb} MB). Processing in Blender...`);

    // Blender: Under-terrain purge + planar merge per chunk + Draco GLB export
    const glbDest = `w:\\javascript practice projects\\Minecraft Themed weather app\\public\\3D models\\${glbName}`;
    const blenderPy = `
import bpy
import bmesh
import math
import os

for o in list(bpy.context.scene.objects):
    if o.type == 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)

bpy.ops.wm.obj_import(filepath=r"${tempObjPath}")
imported = [o for o in bpy.context.selected_objects if o.type == 'MESH']

# 1. Subterranean downward face purge (ONLY for solid underground dirt/stone, NEVER for trees or leaves)
PROTECTED_MATS = ['cherry', 'leaves', 'leaf', 'log', 'wood', 'spruce', 'campfire', 'fire', 'grass', 'flower', 'petal', 'bush', 'fern', 'dandelion', 'poppy', 'water']

for obj in imported:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    rot_mat = obj.matrix_world.to_3x3()
    del_faces = []
    for f in bm.faces:
        mat_name = ''
        if f.material_index < len(obj.data.materials) and obj.data.materials[f.material_index]:
            mat_name = obj.data.materials[f.material_index].name.lower()
        
        # Strictly protect all trees, leaves, foliage, flowers, and campfire
        if any(k in mat_name for k in PROTECTED_MATS):
            continue
            
        wn = (rot_mat @ f.normal).normalized()
        if wn.z < -0.3:
            del_faces.append(f)
            
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
        bm.to_mesh(obj.data)
        obj.data.update()
    bm.free()

# 2. Coplanar quad merge per chunk
for obj in imported:
    mod = obj.modifiers.new(name="Planar_Merge", type='DECIMATE')
    mod.decimate_type = 'DISSOLVE'
    mod.angle_limit = math.radians(2.0)
    mod.delimit = {'MATERIAL', 'SEAM', 'UV'}
    bpy.context.view_layer.objects.active = obj
    try:
        bpy.ops.object.modifier_apply(modifier="Planar_Merge")
    except:
        pass

# 3. Export all chunks as separate meshes for Three.js frustum culling
export_path = r"${glbDest}"
bpy.ops.object.select_all(action='DESELECT')
for o in imported:
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=export_path,
    export_format='GLB',
    use_selection=True,
    export_materials='EXPORT',
    export_apply=False,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6
)

file_size_mb = os.path.getsize(export_path) / (1024 * 1024) if os.path.exists(export_path) else 0
total_faces = sum(len(o.data.polygons) for o in imported if o.type == 'MESH')

__result__ = {
    'tier': '${tierName}',
    'chunk_count': len(imported),
    'total_faces': total_faces,
    'file_size_mb': f"{file_size_mb:.2f} MB"
}
`;

    const res = await runBlenderPy(blenderPy, '127.0.0.1', 9876, 300000);
    console.log(`Blender ${tierName} Result:`, JSON.stringify(res, null, 2));

    try { fs.unlinkSync(tempObjPath); } catch (e) {}
}

async function main() {
    // 1. Fast Tier: 220m radius (100% 60fps locked)
    await buildChunkedTier('low', -965.0, -740.0, -250.0, 150.0, 60.0, 'mountain_landscape_low.glb');

    // 2. Balanced Tier: 520m vista
    await buildChunkedTier('medium', -965.0, -440.0, -450.0, 350.0, 90.0, 'mountain_landscape.glb');

    // 3. Ultra Tier: EXPANDED MAX HORIZONS (extends all the way forward along X to -50.0 -> over 900+ meters forward!)
    await buildChunkedTier('ultra', -965.0, -50.0, -600.0, 500.0, 110.0, 'mountain_landscape_ultra.glb');

    console.log('\n=== ALL CHUNKED TIERS BUILT SUCCESSFULLY! ===');
}

main().catch(console.error);
