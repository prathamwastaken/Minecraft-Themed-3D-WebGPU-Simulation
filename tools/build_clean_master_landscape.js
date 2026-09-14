import fs from 'fs';
import readline from 'readline';
import { runBlenderPy } from './run_blender_helper.js';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';
const destObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\clean_master_landscape.obj';

// Full Vista Bounding Box (Cliff to Far Horizon, Full River to Right Hills):
const minX = -985.0, maxX = -330.0;
const minY = -550.0, maxY = 550.0;
const minZ = -10.0, maxZ = 100.0;

async function buildCleanMasterLandscape() {
    console.log('=====================================================');
    console.log('🚀 STEP 1: Fast Stream Extraction from Master render.obj');
    console.log(`Bounding Box: X=[${minX}, ${maxX}], Y=[${minY}, ${maxY}], Z=[${minZ}, ${maxZ}]`);
    console.log('=====================================================');

    // Pass 1: Read all vertices
    const fileStream1 = fs.createReadStream(srcObjPath);
    const rl1 = readline.createInterface({ input: fileStream1, crlfDelay: Infinity });

    const verts = [];
    verts.push(null); // 0th placeholder

    let lineCount = 0;
    for await (const line of rl1) {
        lineCount++;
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
    console.log(`✅ Loaded ${verts.length - 1} vertices. Pass 2: Finding all faces in full vista box...`);

    // Pass 2: Find all faces in full vista
    const fileStream2 = fs.createReadStream(srcObjPath);
    const rl2 = readline.createInterface({ input: fileStream2, crlfDelay: Infinity });

    const keptFaces = [];
    const usedVerts = new Set();
    const usedTex = new Set();
    const usedNorms = new Set();

    let currentGroup = 'default';
    let currentMtl = '';
    const groupFaceCounts = {};

    for await (const line of rl2) {
        if (line.startsWith('g ') || line.startsWith('o ')) {
            currentGroup = line.trim().split(/\s+/)[1] || 'default';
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
                keptFaces.push({ group: `g ${currentGroup}`, mtl: currentMtl, line });
                groupFaceCounts[currentGroup] = (groupFaceCounts[currentGroup] || 0) + 1;
            }
        }
    }

    console.log(`✅ Found ${keptFaces.length} total faces in complete vista!`);
    console.log('Group Summary:', JSON.stringify(groupFaceCounts, null, 2));

    // Pass 3: Write remapped OBJ
    console.log('Writing clean extracted master OBJ file...');
    const outStream = fs.createWriteStream(destObjPath);
    outStream.write('mtllib render.mtl\n');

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
    console.log(`✅ Saved ${destObjPath} (${sizeMb} MB)!`);

    // =====================================================
    // 🎨 STEP 2: Import into Blender & Apply Safe 2-Block Crust
    // =====================================================
    console.log('\n=====================================================');
    console.log('🎨 STEP 2: Importing into Blender & Applying Safe 2-Block Solid Crust');
    console.log('=====================================================');

    const blenderScript = `
import bpy
import bmesh
import mathutils

# 1. Reset Blender to clean scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

extracted_path = r"${destObjPath}"
print("Importing OBJ into Blender...")
bpy.ops.wm.obj_import(filepath=extracted_path)

foliage_names = {
    'Cherry_Leaves', 'Oak_Leaves', 'Birch_Leaves', 'Dark_Oak_Leaves', 
    'Bush', 'Short_Grass', 'Tall_Seagrass', 'Seagrass', 'Pink_Petals', 
    'Campfire__4.001', 'Campfire__4', 'Stationary_Water', 'Stationary_Lava', 'Lily_Pad',
    'Brown_Mushroom', 'Red_Mushroom', 'Lilac', 'Peony', 'Lily_of_the_Valley',
    'Sugar_Cane', 'Vines', 'Firefly_Bush', 'Dandelion', 'Poppy', 'Azure_Bluet',
    'Oxeye_Daisy', 'Cornflower', 'Tall_Grass', 'Glow_Lichen'
}

solid_mesh_objs = [
    o for o in bpy.context.scene.objects 
    if o.type == 'MESH' and not any(fn.lower() in o.name.lower() for fn in foliage_names)
]

print(f"Building surface heightmap across {len(solid_mesh_objs)} solid terrain objects...")
# Build 1m surface heightmap grid
height_grid = {}
for obj in solid_mesh_objs:
    mw = obj.matrix_world
    for f in obj.data.polygons:
        wc = mw @ f.center
        gx = round(wc.x)
        gy = round(wc.y)
        key = (gx, gy)
        if key not in height_grid or wc.z > height_grid[key]:
            height_grid[key] = wc.z

# Apply Safe 2-Block Surface Crust Buffer & Bottom-Face Culling
print("Applying 2-block surface buffer and purging deep subterranean caves...")
total_deleted = 0
cull_stats = {}

for obj in solid_mesh_objs:
    mw = obj.matrix_world
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    
    faces_to_delete = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        gx = round(wc.x)
        gy = round(wc.y)
        
        # Bottom face pointing into void/ground
        if f.normal.z < -0.7:
            faces_to_delete.append(f)
            continue
            
        top_z = height_grid.get((gx, gy), wc.z)
        local_top_z = top_z
        for dx in [-1, 0, 1]:
            for dy in [-1, 0, 1]:
                n_top = height_grid.get((gx + dx, gy + dy))
                if n_top is not None and n_top > local_top_z:
                    local_top_z = n_top
                    
        depth = local_top_z - wc.z
        
        # Safe buffer: only delete if >= 4.0 blocks deep inside subterranean caves (wc.z < 60)
        if depth >= 4.0 and wc.z < 60.0:
            faces_to_delete.append(f)
            
    count = len(faces_to_delete)
    if count > 0:
        bmesh.ops.delete(bm, geom=faces_to_delete, context='FACES')
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bm.to_mesh(obj.data)
        obj.data.update()
        
    bm.free()
    total_deleted += count
    cull_stats[obj.name] = {
        'deleted': count,
        'remaining': len(obj.data.polygons)
    }

# Save clean blend file
save_path = r"C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\clean_master_landscape.blend"
bpy.ops.wm.save_as_mainfile(filepath=save_path)

all_mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total_faces = sum(len(o.data.polygons) for o in all_mesh_objs)

__result__ = {
    'status': 'Master clean landscape built, optimized with 2-block crust, and saved to clean_master_landscape.blend!',
    'total_deleted_cave_and_bottom_faces': total_deleted,
    'final_scene_faces': total_faces,
    'total_scene_objects': len(all_mesh_objs),
    'top_cleaned_objects': dict(sorted(cull_stats.items(), key=lambda item: item[1]['deleted'], reverse=True)[:8])
}
`;

    console.log('Sending optimization instructions to Blender...');
    const result = await runBlenderPy(blenderScript, '127.0.0.1', 9876, 300000);
    console.log('Blender Result:', JSON.stringify(result, null, 2));
}

buildCleanMasterLandscape().catch(console.error);
