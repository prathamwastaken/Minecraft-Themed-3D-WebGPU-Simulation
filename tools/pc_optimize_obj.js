import fs from 'fs';
import readline from 'readline';
import path from 'path';

const inputPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\render.obj';
const outputPath = 'C:\\Users\\tembu\\OneDrive\\Desktop\\perfect place render\\optimized_landscape.obj';

const camPos = { x: -960.5, y: 76.5, z: 77.62 };
const WATER_LEVEL = 7.0;

const undergroundKeywords = [
    'infested_stone', 'packed_mud', 'dark_oak_fence', 'dark_oak_planks',
    'oak_fence', 'spruce_fence', 'birch_fence', 'ladder', 'torch', 'rail',
    'deepslate', 'bedrock', 'iron_ore', 'coal_ore', 'copper_ore',
    'lapis_ore', 'redstone_ore', 'gold_ore', 'diamond_ore', 'emerald_ore'
];

const foliageKeywords = [
    'leaf_litter', 'short_grass', 'wildflowers', 'pink_petals', 
    'tall_grass', 'dandelion', 'poppy', 'cornflower', 'oxeye_daisy', 'azure_bluet',
    'lily_of_the_valley', 'allium', 'blue_orchid', 'tulip'
];

async function optimizeObj() {
    console.log(`Starting PC Streaming Optimization on: ${inputPath}`);
    const startTime = Date.now();

    const fileStream = fs.createReadStream(inputPath, { highWaterMark: 1024 * 1024 * 16 });
    const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity
    });

    const outStream = fs.createWriteStream(outputPath, { highWaterMark: 1024 * 1024 * 16 });

    // Store vertices in TypedArrays for ultra-fast index lookup and zero GC overhead
    // Max 10 million vertices
    const maxVerts = 10000000;
    const vx = new Float32Array(maxVerts);
    const vy = new Float32Array(maxVerts);
    const vz = new Float32Array(maxVerts);
    let vCount = 0;

    let currentObj = '';
    let currentMtl = '';
    let isUndergroundObj = false;
    let isFoliage = false;
    let isWater = false;

    let totalFaces = 0;
    let keptFaces = 0;
    let droppedSubwater = 0;
    let droppedFoliage = 0;
    let droppedUnderground = 0;
    let droppedDistance = 0;

    for await (const line of rl) {
        if (line.startsWith('v ')) {
            const parts = line.trim().split(/\s+/);
            vCount++;
            // 1-indexed in OBJ
            vx[vCount] = parseFloat(parts[1]);
            vy[vCount] = parseFloat(parts[2]);
            vz[vCount] = parseFloat(parts[3]);
            outStream.write(line + '\n');
        } else if (line.startsWith('vt ') || line.startsWith('vn ') || line.startsWith('mtllib ')) {
            outStream.write(line + '\n');
        } else if (line.startsWith('o ') || line.startsWith('g ')) {
            currentObj = line.substring(2).trim();
            const lower = currentObj.toLowerCase();
            isUndergroundObj = undergroundKeywords.some(k => lower.includes(k));
            isFoliage = foliageKeywords.some(k => lower.includes(k));
            isWater = lower.includes('water');
            outStream.write(line + '\n');
        } else if (line.startsWith('usemtl ')) {
            currentMtl = line.substring(7).trim();
            const lower = currentMtl.toLowerCase();
            isUndergroundObj = undergroundKeywords.some(k => lower.includes(k));
            isFoliage = foliageKeywords.some(k => lower.includes(k));
            isWater = lower.includes('water');
            outStream.write(line + '\n');
        } else if (line.startsWith('f ')) {
            totalFaces++;
            if (isUndergroundObj) {
                droppedUnderground++;
                continue;
            }

            // Parse face vertex indices
            const tokens = line.trim().split(/\s+/).slice(1);
            let avgX = 0, avgY = 0, avgZ = 0;
            let count = tokens.length;
            let allBelowWater = true;

            for (let i = 0; i < count; i++) {
                const idx = parseInt(tokens[i].split('/')[0], 10);
                const x = vx[idx];
                const y = vy[idx];
                const z = vz[idx];
                avgX += x;
                avgY += y;
                avgZ += z;
                if (z >= (WATER_LEVEL - 0.05)) {
                    allBelowWater = false;
                }
            }
            avgX /= count;
            avgY /= count;
            avgZ /= count;

            // Sub-water check (unless it is water surface)
            if (!isWater && allBelowWater) {
                droppedSubwater++;
                continue;
            }

            // Distance from camera (-960.5, 76.5, 77.62)
            // Note in Minecraft OBJ coords: X, Y (North/South), Z (Up/Down)
            const dx = avgX - camPos.x;
            const dy = avgY - camPos.y;
            const dz = avgZ - camPos.z;
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

            // Distant sub-pixel foliage cull
            if (isFoliage && dist > 75.0) {
                droppedFoliage++;
                continue;
            }

            // Progressive distance block thinning on far horizon:
            // 0 - 60m: Keep 100%
            // 60 - 150m: Keep 100%
            // 150 - 400m: Keep 75%
            // 400 - 800m: Keep 40%
            // 800m+: Keep 20%
            if (!isWater) {
                if (dist > 800.0) {
                    if ((totalFaces % 5) !== 0) {
                        droppedDistance++;
                        continue;
                    }
                } else if (dist > 400.0) {
                    if ((totalFaces % 3) !== 0) {
                        droppedDistance++;
                        continue;
                    }
                } else if (dist > 150.0) {
                    if ((totalFaces % 4) === 0) {
                        droppedDistance++;
                        continue;
                    }
                }
            }

            keptFaces++;
            outStream.write(line + '\n');
        } else {
            outStream.write(line + '\n');
        }
    }

    await new Promise(resolve => outStream.end(resolve));

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    const stats = {
        durationSeconds: duration,
        inputVertices: vCount,
        totalOriginalFaces: totalFaces,
        keptFaces: keptFaces,
        reductionPercent: ((1 - keptFaces / totalFaces) * 100).toFixed(1) + '%',
        droppedSubwater: droppedSubwater,
        droppedFoliage: droppedFoliage,
        droppedUnderground: droppedUnderground,
        droppedDistance: droppedDistance,
        outputFile: outputPath
    };

    console.log('PC Optimization Complete:', JSON.stringify(stats, null, 2));
}

optimizeObj().catch(console.error);
