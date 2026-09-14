import fs from 'fs';
import readline from 'readline';

const srcObjPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';

async function checkGrassFoliage() {
    console.log('Checking grass and flowers in render.obj...');
    const fileStream = fs.createReadStream(srcObjPath);
    const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

    let currentGroup = '';
    const stats = {};

    for await (const line of rl) {
        if (line.startsWith('g ') || line.startsWith('o ')) {
            currentGroup = line.replace(/^[go]\s+/, '').trim();
        } else if (line.startsWith('f ')) {
            const nameLower = currentGroup.toLowerCase();
            if (
                nameLower.includes('grass') ||
                nameLower.includes('flower') ||
                nameLower.includes('dandelion') ||
                nameLower.includes('poppy') ||
                nameLower.includes('fern') ||
                nameLower.includes('bush') ||
                nameLower.includes('petals')
            ) {
                stats[currentGroup] = (stats[currentGroup] || 0) + 1;
            }
        }
    }

    console.log('Grass & Foliage counts in render.obj:', JSON.stringify(stats, null, 2));
}

checkGrassFoliage().catch(console.error);
