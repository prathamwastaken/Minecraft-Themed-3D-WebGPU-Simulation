import fs from 'fs';
import readline from 'readline';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';

const minX = -970.0, maxX = -930.0;
const minY = 50.0, maxY = 90.0;
const minZ = -100.0, maxZ = -60.0;

async function checkOriginalObj() {
    console.log(`Checking original render.obj in X=[${minX}, ${maxX}], Y=[${minY}, ${maxY}], Z=[${minZ}, ${maxZ}]...`);

    const fileStream1 = fs.createReadStream(srcObjPath);
    const rl1 = readline.createInterface({ input: fileStream1, crlfDelay: Infinity });

    const verts = [null];
    for await (const line of rl1) {
        if (line.startsWith('v ')) {
            const parts = line.trim().split(/\s+/);
            verts.push({
                x: parseFloat(parts[1]),
                y: parseFloat(parts[2]),
                z: parseFloat(parts[3])
            });
        }
    }
    console.log(`Loaded ${verts.length - 1} vertices.`);

    const fileStream2 = fs.createReadStream(srcObjPath);
    const rl2 = readline.createInterface({ input: fileStream2, crlfDelay: Infinity });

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
            for (const p of parts) {
                const vIdx = parseInt(p.split('/')[0]);
                const v = verts[vIdx];
                if (!v || v.x < minX || v.x > maxX || v.y < minY || v.y > maxY || v.z < minZ || v.z > maxZ) {
                    inBox = false;
                    break;
                }
            }
            if (inBox) {
                const key = `${currentGroup} | ${currentMtl}`;
                groupStats[key] = (groupStats[key] || 0) + 1;
            }
        }
    }

    console.log('Original objects/materials in this box:');
    console.log(JSON.stringify(groupStats, null, 2));
}

checkOriginalObj().catch(console.error);
