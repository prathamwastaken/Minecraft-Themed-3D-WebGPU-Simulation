import fs from 'fs';
import readline from 'readline';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';

async function checkWaterInObj() {
    console.log('Checking Water in render.obj...');
    const fileStream = fs.createReadStream(srcObjPath);
    const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

    let currentGroup = '';
    let currentMtl = '';
    let waterFaces = 0;
    let waterGroups = {};

    for await (const line of rl) {
        if (line.startsWith('g ') || line.startsWith('o ')) {
            currentGroup = line.trim();
        } else if (line.startsWith('usemtl ')) {
            currentMtl = line.trim();
        } else if (line.startsWith('f ')) {
            if (currentGroup.toLowerCase().includes('water') || currentMtl.toLowerCase().includes('water')) {
                waterFaces++;
                const key = `${currentGroup} | ${currentMtl}`;
                waterGroups[key] = (waterGroups[key] || 0) + 1;
            }
        }
    }

    console.log(`Total water faces in render.obj: ${waterFaces}`);
    console.log('Water groups:', JSON.stringify(waterGroups, null, 2));
}

checkWaterInObj().catch(console.error);
