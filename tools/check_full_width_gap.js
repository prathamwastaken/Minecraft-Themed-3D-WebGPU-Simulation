import fs from 'fs';
import readline from 'readline';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';

// Full width bridge slice from Steve's ledge to valley:
const minX = -985.0, maxX = -840.0;
const minY = -550.0, maxY = 550.0;
const minZ = -10.0, maxZ = 120.0;

async function checkFaces() {
    console.log(`Checking faces in X=[${minX}, ${maxX}], Y=[${minY}, ${maxY}], Z=[${minZ}, ${maxZ}]...`);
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
            });
        }
    }
    console.log(`Loaded ${verts.length - 1} vertices.`);

    const fileStream2 = fs.createReadStream(srcObjPath);
    const rl2 = readline.createInterface({ input: fileStream2, crlfDelay: Infinity });

    let matchingFaces = 0;
    const groupCounts = {};
    let currentGroup = 'default';

    for await (const line of rl2) {
        if (line.startsWith('g ') || line.startsWith('o ')) {
            currentGroup = line.trim().split(/\s+/)[1] || 'default';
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
                matchingFaces++;
                groupCounts[currentGroup] = (groupCounts[currentGroup] || 0) + 1;
            }
        }
    }

    console.log(`Total matching faces across full width: ${matchingFaces}`);
    console.log('Group breakdown:', JSON.stringify(groupCounts, null, 2));
}

checkFaces().catch(console.error);
