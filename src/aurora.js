import * as THREE from 'three/webgpu';

// =========================================================================
// 🌌 Dynamic Minecraft Aurora Borealis (Northern Lights) & Shooting Stars
// - Multi-curtain waving ionospheric plasma ribbons in the northern sky
// - Procedural fluted ray texture with emerald green, electric cyan & magenta hues
// - Compound harmonic vertex undulation (dancing in the solar wind)
// - Diurnal night cycle & snowy/clear biome weather modulation
// - High-speed shooting star (meteor) streaks with radiant incandescent trails
// =========================================================================

let auroraGroup = null;
let curtainMeshes = [];
let curtainMaterials = [];
let curtainBasePositions = [];
let auroraTexture = null;

// Meteor system
let meteorGroup = null;
let activeMeteors = [];
const METEOR_POOL_SIZE = 4;
let meteorMeshPool = [];
let timeUntilNextMeteor = 14.0; // Random interval between 12s and 25s

// State
let isAutoMode = true;
let isForcedVisible = false;
let userIntensity = 0.85;
let currentCalculatedOpacity = 0.0;
let targetOpacity = 0.0;

/**
 * Creates a procedural high-resolution fluted ray texture for the Aurora curtain.
 * Vertical gradient: Emerald Green (#1aff80) -> Electric Cyan (#00f0ff) -> Violet Magenta (#d040ff) -> Transparent
 * Horizontal striations: fluted vertical bands characteristic of solar magnetic flux lines.
 */
function createAuroraTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // 1. Vertical Color Gradient
    const grad = ctx.createLinearGradient(0, 256, 0, 0); // Bottom (256) to Top (0)
    grad.addColorStop(0.0, 'rgba(26, 255, 128, 0.0)');   // Soft base entry
    grad.addColorStop(0.08, 'rgba(26, 255, 128, 0.85)'); // Vibrant emerald base
    grad.addColorStop(0.28, 'rgba(0, 230, 255, 0.90)');  // Electric cyan mid-band
    grad.addColorStop(0.55, 'rgba(120, 100, 255, 0.75)');// Indigo violet
    grad.addColorStop(0.80, 'rgba(215, 60, 255, 0.65)'); // Magenta crown
    grad.addColorStop(1.0, 'rgba(200, 50, 255, 0.0)');   // Soft upper dissipation

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // 2. Procedural Fluted Vertical Ray Striations
    const imgData = ctx.getImageData(0, 0, 512, 256);
    const data = imgData.data;

    for (let x = 0; x < 512; x++) {
        // Multi-harmonic vertical ray pattern
        const rayNoise = Math.sin(x * 0.08) * 0.25 + 
                         Math.sin(x * 0.22) * 0.20 + 
                         Math.sin(x * 0.45) * 0.15 + 
                         Math.sin(x * 1.1) * 0.10 + 0.30;
        const columnFactor = Math.max(0.15, Math.min(1.0, 0.5 + rayNoise));

        for (let y = 0; y < 256; y++) {
            const idx = (y * 512 + x) * 4;
            // Modulate alpha by vertical ray density
            data[idx + 3] = Math.floor(data[idx + 3] * columnFactor);
        }
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    return texture;
}

/**
 * Creates a curved cylindrical ribbon geometry spanning the northern sky.
 */
function createCurtainGeometry(radius, height, startAngle, endAngle, segmentsX = 80, segmentsY = 12) {
    const geometry = new THREE.PlaneGeometry(1, height, segmentsX, segmentsY);
    const pos = geometry.attributes.position;
    const basePos = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
        // Normalized horizontal coordinate [0 to 1]
        const u = (pos.getX(i) + 0.5);
        const angle = startAngle + u * (endAngle - startAngle);
        const y = pos.getY(i) + height * 0.5; // Sit above baseline

        // Map onto cylindrical arc centered around player (0, 0, 0)
        const x = Math.sin(angle) * radius;
        const z = Math.cos(angle) * radius;

        pos.setXYZ(i, x, y, z);
        basePos[i * 3] = x;
        basePos[i * 3 + 1] = y;
        basePos[i * 3 + 2] = z;
    }

    geometry.computeVertexNormals();
    return { geometry, basePos };
}

/**
 * Initializes the Aurora Borealis curtains and shooting star pool in the scene.
 */
export function initAurora(scene) {
    if (auroraGroup) {
        scene.remove(auroraGroup);
        auroraGroup = null;
    }

    auroraGroup = new THREE.Group();
    auroraGroup.name = 'AuroraBorealisGroup';
    auroraGroup.renderOrder = 2; // Renders just behind celestial bodies/clouds
    curtainMeshes = [];
    curtainMaterials = [];
    curtainBasePositions = [];

    auroraTexture = createAuroraTexture();

    // 🌌 3 Curtains of Northern Lights positioned across the Open Right & Center Sky:
    // Steve looks forward along +X (angle ~1.57 rad) and right along +Z (angle ~0 rad).
    // The cherry tree is on the left (-Z, angle ~3.14 rad).
    // Placing the arc between 0.08 rad and 2.05 rad spreads it across the wide open sky on the right side!
    // Lowered baseElevation to 350-400 and height to 320-360 so it sits below HUD buttons and above mountains.
    const curtainConfigs = [
        { radius: 1350, height: 340, baseElevation: 360, startAngle: 0.15, endAngle: 1.95, tint: 0x55ffaa, opacity: 0.90, repeatX: 2.2 },
        { radius: 1480, height: 320, baseElevation: 380, startAngle: 0.05, endAngle: 2.10, tint: 0x33e5ff, opacity: 0.70, repeatX: 2.8 },
        { radius: 1620, height: 360, baseElevation: 410, startAngle: 0.25, endAngle: 1.85, tint: 0xc855ff, opacity: 0.50, repeatX: 2.4 }
    ];

    curtainConfigs.forEach((cfg, idx) => {
        const { geometry, basePos } = createCurtainGeometry(cfg.radius, cfg.height, cfg.startAngle, cfg.endAngle, 80, 10);
        
        const mat = new THREE.MeshBasicMaterial({
            map: auroraTexture,
            color: cfg.tint,
            transparent: true,
            opacity: 0.0, // Managed dynamically
            blending: THREE.AdditiveBlending, // Authentic luminescent sky glow
            side: THREE.DoubleSide,
            depthWrite: false,
            fog: false // Unobscured by distance ground fog
        });

        const mesh = new THREE.Mesh(geometry, mat);
        mesh.position.y = cfg.baseElevation;
        auroraGroup.add(mesh);

        curtainMeshes.push(mesh);
        curtainMaterials.push(mat);
        curtainBasePositions.push(basePos);
    });

    // 💫 Setup Shooting Star (Meteor) Pool
    initMeteorSystem();
    auroraGroup.add(meteorGroup);

    scene.add(auroraGroup);
    console.log('🌌 Aurora Borealis & Shooting Star system initialized in Northern Sky.');
    return auroraGroup;
}

/**
 * Initializes the reusable meteor streak mesh pool.
 */
function initMeteorSystem() {
    meteorGroup = new THREE.Group();
    meteorGroup.name = 'MeteorGroup';
    meteorMeshPool = [];
    activeMeteors = [];

    // Tapered luminous meteor streak geometry (needle quad)
    const meteorGeo = new THREE.BufferGeometry();
    const vertices = new Float32Array([
        // Head (broad & bright) to Tail (tapered needle)
        0.0, 0.0, 0.0,
        -1.5, 0.0, -90.0,
        1.5, 0.0, -90.0,
        0.0, 0.0, -180.0
    ]);
    const indices = [0, 1, 2, 1, 3, 2];
    meteorGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    meteorGeo.setIndex(indices);
    meteorGeo.computeVertexNormals();

    for (let i = 0; i < METEOR_POOL_SIZE; i++) {
        const mat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.0,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
            fog: false
        });
        const mesh = new THREE.Mesh(meteorGeo, mat);
        mesh.visible = false;
        meteorGroup.add(mesh);
        meteorMeshPool.push(mesh);
    }
}

/**
 * Spawns a shooting star streak across the upper celestial sphere.
 */
export function triggerShootingStar() {
    const availableMesh = meteorMeshPool.find(m => !m.visible);
    if (!availableMesh) return null;

    // Random position in the open front/right sky
    const angle = 0.15 + Math.random() * 1.8; // Front to Right arc
    const dist = 1350.0 + Math.random() * 250.0;
    const startX = Math.sin(angle) * dist;
    const startY = 650.0 + Math.random() * 300.0;
    const startZ = Math.cos(angle) * dist;

    // Downward & forward diagonal velocity vector across valley
    const speed = 1500.0 + Math.random() * 500.0;
    const dirX = (Math.random() - 0.5) * 0.7 + 0.5; // Travel towards horizon
    const dirY = -(0.45 + Math.random() * 0.30);    // Downward diagonal streak
    const dirZ = (Math.random() - 0.5) * 0.7;
    const dir = new THREE.Vector3(dirX, dirY, dirZ).normalize();

    availableMesh.position.set(startX, startY, startZ);
    // Align mesh orientation with flight direction
    availableMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
    availableMesh.visible = true;

    // Tint variation: White-cyan diamond to warm golden streak
    const tints = [0xffffff, 0xc8ffff, 0xffeab5, 0x88f5ff];
    availableMesh.material.color.setHex(tints[Math.floor(Math.random() * tints.length)]);
    availableMesh.material.opacity = 1.0;

    const meteor = {
        mesh: availableMesh,
        direction: dir,
        speed: speed,
        lifeTime: 0.75 + Math.random() * 0.5,
        elapsed: 0.0
    };

    activeMeteors.push(meteor);
    console.log(`💫 Shooting star streaked across the night sky at Y: ${startY.toFixed(0)}!`);
    return meteor;
}

/**
 * Calculates natural diurnal and weather conditions for the Aurora.
 * Ramps up during night (20:30 to 4:30), maximized on Clear nights and Snow weather.
 */
export function calculateAuroraIntensity(hourFraction, weather = 'clear') {
    if (isForcedVisible) {
        return userIntensity;
    }
    if (!isAutoMode) {
        return 0.0;
    }

    const h = ((hourFraction % 24) + 24) % 24;

    // Diurnal Night Curve:
    // 0:00 to 4:00   -> 1.0 (Full night glory)
    // 4:00 to 5.5    -> Smooth fade out at dawn
    // 5.5 to 19.5    -> 0.0 (Daytime invisible)
    // 19.5 to 21.0   -> Smooth ramp up after sunset
    // 21.0 to 24.0   -> 1.0 (Full night glory)
    let timeFactor = 0.0;
    if (h >= 21.0 || h < 4.0) {
        timeFactor = 1.0;
    } else if (h >= 19.5 && h < 21.0) {
        timeFactor = (h - 19.5) / 1.5;
    } else if (h >= 4.0 && h < 5.5) {
        timeFactor = 1.0 - (h - 4.0) / 1.5;
    }

    // Weather condition multiplier:
    // Clear: 1.0 (Pristine starry sky)
    // Snow: 1.25 (Magical arctic winter wonder)
    // Clouds: 0.30 (Diffused through cloud cover)
    // Rain / Thunderstorm: 0.10 (Obscured)
    let weatherFactor = 1.0;
    const w = (weather || '').toLowerCase();
    if (w.includes('snow')) weatherFactor = 1.25;
    else if (w.includes('clear')) weatherFactor = 1.0;
    else if (w.includes('cloud')) weatherFactor = 0.30;
    else weatherFactor = 0.10;

    return Math.min(1.0, timeFactor * weatherFactor * userIntensity);
}

/**
 * Main animation loop update for the Aurora Borealis and shooting stars.
 */
export function updateAurora(delta, currentHour, currentWeather = 'clear') {
    if (!auroraGroup || curtainMeshes.length === 0) return;

    // Calculate target opacity
    targetOpacity = calculateAuroraIntensity(currentHour, currentWeather);
    // Smooth transition
    currentCalculatedOpacity += (targetOpacity - currentCalculatedOpacity) * Math.min(1.0, delta * 3.0);

    // Toggle group visibility to save GPU draw calls during broad daylight
    if (currentCalculatedOpacity < 0.005 && activeMeteors.length === 0) {
        auroraGroup.visible = false;
        return;
    }
    auroraGroup.visible = true;

    const time = performance.now() * 0.001;

    // 1. Drift texture rays horizontally
    if (auroraTexture) {
        auroraTexture.offset.x = (time * 0.018) % 1.0;
    }

    // 2. Animate wavy curtain vertices (solar wind undulation)
    curtainMeshes.forEach((mesh, idx) => {
        const mat = curtainMaterials[idx];
        const basePos = curtainBasePositions[idx];
        const pos = mesh.geometry.attributes.position;
        const count = pos.count;

        // Apply dynamic opacity with multi-harmonic pulse
        const pulse = 1.0 + Math.sin(time * 0.5 + idx * 1.5) * 0.12;
        mat.opacity = Math.max(0.0, Math.min(1.0, currentCalculatedOpacity * pulse));

        // Curtains wave rhythmically
        const waveSpeed = 0.65 + idx * 0.25;
        const waveAmp = 35.0 + idx * 15.0;

        for (let i = 0; i < count; i++) {
            const bx = basePos[i * 3];
            const by = basePos[i * 3 + 1];
            const bz = basePos[i * 3 + 2];

            // Normalize height factor [0 at bottom, 1 at top] so bottom stays pinned while top flutters
            const heightFactor = Math.min(1.0, (by / 450.0));

            // Compound waves
            const offset = (Math.sin(time * waveSpeed + bx * 0.004 + bz * 0.003) * 0.7 +
                            Math.sin(time * waveSpeed * 1.8 + bx * 0.008) * 0.3) * waveAmp * heightFactor;

            // Radial normal displacement outwards
            const len = Math.sqrt(bx * bx + bz * bz) || 1.0;
            const nx = bx / len;
            const nz = bz / len;

            pos.setXYZ(i, bx + nx * offset, by, bz + nz * offset);
        }

        pos.needsUpdate = true;
    });

    // 3. Update Active Meteors
    for (let i = activeMeteors.length - 1; i >= 0; i--) {
        const m = activeMeteors[i];
        m.elapsed += delta;

        // Move along flight vector
        m.mesh.position.addScaledVector(m.direction, m.speed * delta);

        // Flash and burn curve: ramp up quickly, stay bright, then fade
        const progress = m.elapsed / m.lifeTime;
        if (progress < 0.2) {
            m.mesh.material.opacity = progress / 0.2;
        } else if (progress < 0.6) {
            m.mesh.material.opacity = 1.0;
        } else {
            m.mesh.material.opacity = Math.max(0.0, 1.0 - (progress - 0.6) / 0.4);
        }

        if (m.elapsed >= m.lifeTime) {
            m.mesh.visible = false;
            m.mesh.material.opacity = 0.0;
            activeMeteors.splice(i, 1);
        }
    }

    // 4. Random Periodic Meteor Spawner (Active when sky is dark enough)
    if (currentCalculatedOpacity > 0.15) {
        timeUntilNextMeteor -= delta;
        if (timeUntilNextMeteor <= 0.0) {
            triggerShootingStar();
            timeUntilNextMeteor = 12.0 + Math.random() * 16.0;
        }
    }
}

// =========================================================================
// 🎛️ Public Controls & Getters
// =========================================================================

export function setAuroraAutoMode(enable) {
    isAutoMode = enable;
    if (enable) isForcedVisible = false;
    window.dispatchEvent(new CustomEvent('mc-aurora-state-changed', {
        detail: { isAutoMode, isForcedVisible, userIntensity, opacity: currentCalculatedOpacity }
    }));
}

export function toggleAuroraForceVisible() {
    isForcedVisible = !isForcedVisible;
    if (isForcedVisible) isAutoMode = false;
    window.dispatchEvent(new CustomEvent('mc-aurora-state-changed', {
        detail: { isAutoMode, isForcedVisible, userIntensity, opacity: currentCalculatedOpacity }
    }));
    return isForcedVisible;
}

export function setAuroraIntensity(val) {
    userIntensity = Math.max(0.0, Math.min(1.0, Number(val)));
    window.dispatchEvent(new CustomEvent('mc-aurora-state-changed', {
        detail: { isAutoMode, isForcedVisible, userIntensity, opacity: currentCalculatedOpacity }
    }));
}

export function getAuroraState() {
    return {
        isAutoMode,
        isForcedVisible,
        userIntensity,
        opacity: currentCalculatedOpacity
    };
}

if (typeof window !== 'undefined') {
    window.triggerShootingStar = triggerShootingStar;
    window.setAuroraAuto = setAuroraAutoMode;
    window.toggleAurora = toggleAuroraForceVisible;
    window.setAuroraIntensity = setAuroraIntensity;
    window.getAuroraState = getAuroraState;
}
