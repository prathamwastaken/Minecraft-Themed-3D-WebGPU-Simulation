const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

function createPNG(width, height, rgbaBuffer) {
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    function crc32(buf) {
        let c = 0xffffffff;
        for (let i = 0; i < buf.length; i++) {
            c ^= buf[i];
            for (let j = 0; j < 8; j++) {
                c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0);
            }
        }
        return (c ^ 0xffffffff) >>> 0;
    }
    function chunk(type, data) {
        const len = Buffer.alloc(4);
        len.writeUInt32BE(data.length, 0);
        const t = Buffer.from(type, 'ascii');
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
        return Buffer.concat([len, t, data, crc]);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const scanlines = [];
    for (let y = 0; y < height; y++) {
        const line = Buffer.alloc(1 + width * 4);
        line[0] = 0;
        rgbaBuffer.copy(line, 1, y * width * 4, (y + 1) * width * 4);
        scanlines.push(line);
    }
    const idatData = zlib.deflateSync(Buffer.concat(scanlines));
    return Buffer.concat([
        signature,
        chunk('IHDR', ihdr),
        chunk('IDAT', idatData),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

// Generate Seamless 512x512 Worley & Perlin Cloud Atlas
function generateCloudNoiseTexture(size = 512) {
    const buf = Buffer.alloc(size * size * 4);

    // 1. Periodic Worley Cellular Noise Grid (Puffy Cumulus Centers)
    const gridN = 8;
    const points = [];
    for (let gy = 0; gy < gridN; gy++) {
        points[gy] = [];
        for (let gx = 0; gx < gridN; gx++) {
            points[gy][gx] = [
                (gx + 0.15 + Math.random() * 0.70),
                (gy + 0.15 + Math.random() * 0.70)
            ];
        }
    }

    function sampleWorley(u, v) {
        const gu = u * gridN;
        const gv = v * gridN;
        const cx = Math.floor(gu);
        const cy = Math.floor(gv);
        let minD = 999.0;

        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = (cx + dx + gridN * 10) % gridN;
                const ny = (cy + dy + gridN * 10) % gridN;
                const p = points[ny][nx];
                const px = p[0] + dx - (nx - cx);
                const py = p[1] + dy - (ny - cy);
                const dist = Math.hypot(gu - px, gv - py);
                if (dist < minD) minD = dist;
            }
        }
        return Math.max(0.0, 1.0 - minD * 1.15);
    }

    // 2. Periodic Perlin Permutation Table
    const perm = new Uint8Array(512);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = p[i];
        p[i] = p[j];
        p[j] = temp;
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function lerp(a, b, t) { return a + t * (b - a); }
    function grad(hash, x, y) {
        const h = hash & 3;
        const u = h < 2 ? x : y;
        const v = h < 2 ? y : x;
        return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
    }

    function samplePerlin(x, y, freq) {
        const u = (x * freq) % freq;
        const v = (y * freq) % freq;
        const xi = Math.floor(u);
        const yi = Math.floor(v);
        const xf = u - xi;
        const yf = v - yi;

        const fX = fade(xf);
        const fY = fade(yf);

        const aa = perm[perm[xi] + yi];
        const ab = perm[perm[xi] + ((yi + 1) % freq)];
        const ba = perm[perm[(xi + 1) % freq] + yi];
        const bb = perm[perm[(xi + 1) % freq] + ((yi + 1) % freq)];

        const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), fX);
        const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), fX);
        return lerp(x1, x2, fY);
    }

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const u = x / size;
            const v = y / size;

            // Channel R: Inverted Worley Cells (Rounded puffy cloud bodies)
            const w1 = sampleWorley(u, v);
            const rVal = Math.floor(Math.min(Math.max(w1 * 255, 0), 255));

            // Channel G: Multi-octave Perlin (Erosion & Billow shaping)
            let pVal = samplePerlin(u, v, 4) * 0.60 + samplePerlin(u, v, 8) * 0.40;
            pVal = Math.floor(Math.min(Math.max((pVal + 0.5) * 255, 0), 255));

            // Channel B: High-frequency wispy edge details (Freq 16 + 32)
            let bVal = samplePerlin(u, v, 16) * 0.65 + samplePerlin(u, v, 32) * 0.35;
            bVal = Math.floor(Math.min(Math.max((bVal + 0.5) * 255, 0), 255));

            const idx = (y * size + x) * 4;
            buf[idx] = rVal;
            buf[idx + 1] = pVal;
            buf[idx + 2] = bVal;
            buf[idx + 3] = 255;
        }
    }

    return createPNG(size, size, buf);
}

const outDir = path.join(__dirname, '../public/textures/environment');
if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
}

const outPath = path.join(outDir, 'cloud_noise.png');
const pngData = generateCloudNoiseTexture(512);
fs.writeFileSync(outPath, pngData);
console.log(`✅ Generated cloud_noise.png (${pngData.length} bytes) at:`, outPath);
