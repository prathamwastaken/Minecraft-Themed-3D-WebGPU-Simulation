import fs from 'fs';
import readline from 'readline';
import { runBlenderPy } from './run_blender_helper.js';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';
const destObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\clean_vista_landscape.obj';

// Steve position in render.obj coordinates:
// X: -960.5, Y(height): 74.0, Z(depth): -74.0
// Camera looks towards +X and +Z (towards distant lake and mountains)
// Max radius: 550 blocks
const steveX = -960.5, steveY = 74.0, steveZ = -74.0;
const MAX_RADIUS = 550.0;
const MAX_RADIUS_SQ = MAX_RADIUS * MAX_RADIUS;
const FOLIAGE_RADIUS = 100.0;
const FOLIAGE_RADIUS_SQ = FOLIAGE_RADIUS * FOLIAGE_RADIUS;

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

// Unwanted village manmade debris (doors, beds, pistons, bells)
const UNWANTED_ITEMS = ['bed', 'piston', 'torch', 'door', 'pressure_plate', 'carpet', 'glazed_terracotta', 'bell', 'grindstone', 'stone_cutter'];

async function main() {
    console.log('Building clean vista landscape from render.obj (radius 550m, foliage 100m)...');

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
    const stats = {};

    for await (const line of rl2) {
        if (line.startsWith('g ') || line.startsWith('o ')) {
            currentGroup = line.trim();
        } else if (line.startsWith('usemtl ')) {
            currentMtl = line.trim();
        } else if (line.startsWith('f ')) {
            const nameLower = currentGroup.toLowerCase();
            const mtlLower = currentMtl.toLowerCase();

            // Skip unwanted debris
            if (UNWANTED_ITEMS.some(u => nameLower.includes(u) || mtlLower.includes(u))) {
                continue;
            }

            const isFoliage = FOLIAGE_NAMES.some(fn => nameLower.includes(fn) || mtlLower.includes(fn));
            const limitSq = isFoliage ? FOLIAGE_RADIUS_SQ : MAX_RADIUS_SQ;

            const parts = line.trim().split(/\s+/).slice(1);
            let inside = true;
            for (const p of parts) {
                const v = verts[parseInt(p.split('/')[0])];
                if (!v) { inside = false; break; }
                const dx = v.x - steveX;
                const dy = v.y - steveY;
                const dz = v.z - steveZ;
                if ((dx * dx + dy * dy + dz * dz) > limitSq) {
                    inside = false;
                    break;
                }
            }

            if (inside && parts.length >= 3) {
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

    console.log(`Found ${keptFaces.length} clean faces across vista. Writing OBJ...`);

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
    console.log(`Saved clean vista OBJ: ${destObjPath} (${sizeMb} MB)!`);

    // Import into Blender, apply clean Planar Dissolve, and export Draco GLB
    console.log('Importing into Blender and exporting Draco GLB...');
    const blenderScript = `
import bpy
import math

# Clear previous scene meshes
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)

# Import clean vista OBJ
extracted_path = r"${destObjPath}"
bpy.ops.wm.obj_import(filepath=extracted_path)
imported = [o for o in bpy.context.selected_objects if o.type == 'MESH']

# Apply clean planar dissolve to flat terrain (merges coplanar flat faces safely without any distortion)
PROTECTED = ['campfire', 'spruce_wood', 'cherry_leaves', 'cherry_log', 'foliage', 'short_grass', 'tall_grass', 'wildflower', 'pink_petals', 'dandelion', 'poppy']
for o in imported:
    if not any(k in o.name.lower() for k in PROTECTED):
        mod = o.modifiers.new(name="Planar_Clean", type='DECIMATE')
        mod.decimate_type = 'DISSOLVE'
        mod.angle_limit = math.radians(4.0)
        mod.delimit = {'MATERIAL', 'SEAM'}
        bpy.context.view_layer.objects.active = o
        try:
            bpy.ops.object.modifier_apply(modifier="Planar_Clean")
        except:
            pass

# Remove empty meshes if any
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH' and len(o.data.polygons) == 0:
        bpy.data.objects.remove(o, do_unlink=True)

remaining_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_faces = sum(len(o.data.polygons) for o in remaining_objs)

# Export Draco GLB
export_path = r"w:\\javascript practice projects\\Minecraft Themed weather app\\public\\3D models\\mountain_landscape.glb"
bpy.ops.object.select_all(action='DESELECT')
for o in remaining_objs:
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

import os
file_size_mb = os.path.getsize(export_path) / (1024 * 1024) if os.path.exists(export_path) else 0

__result__ = {
    'status': 'Clean vista scene restored successfully!',
    'total_objects': len(remaining_objs),
    'total_scene_faces': total_faces,
    'exported_size_mb': f"{file_size_mb:.2f} MB"
}
`;

    const result = await runBlenderPy(blenderScript, '127.0.0.1', 9876, 300000);
    console.log('Blender Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);
