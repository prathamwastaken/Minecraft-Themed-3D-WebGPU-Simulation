import fs from 'fs';
import readline from 'readline';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';

async function findMissingTerrain() {
    console.log('Finding terrain bounds in render.obj near campfire...');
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

    const fileStream2 = fs.createReadStream(srcObjPath);
    const rl2 = readline.createInterface({ input: fileStream2, crlfDelay: Infinity });

    let currentGroup = '';
    const snowCoords = [];
    const grassCoords = [];

    for await (const line of rl2) {
        if (line.startsWith('g ') || line.startsWith('o ')) {
            currentGroup = line.trim();
        } else if (line.startsWith('f ')) {
            if (currentGroup.includes('Snow') || currentGroup.includes('Grass_Block') || currentGroup.includes('Dirt')) {
                const parts = line.trim().split(/\s+/).slice(1);
                for (const p of parts) {
                    const v = verts[parseInt(p.split('/')[0])];
                    if (v && v.x >= -965 && v.x <= -940 && v.y >= 65 && v.y <= 90 && v.z >= -95 && v.z <= -65) {
                        if (currentGroup.includes('Snow')) snowCoords.push([v.x, v.y, v.z]);
                        else grassCoords.push([v.x, v.y, v.z]);
                    }
                }
            }
        }
    }

    console.log(`Found ${snowCoords.length} snow vertex samples, ${grassCoords.length} grass/dirt samples.`);
    if (snowCoords.length > 0) {
        console.log('Sample Snow coords:', snowCoords.slice(0, 10));
    }
    if (grassCoords.length > 0) {
        console.log('Sample Grass coords:', grassCoords.slice(0, 10));
    }
}

findMissingTerrain().catch(console.error);
