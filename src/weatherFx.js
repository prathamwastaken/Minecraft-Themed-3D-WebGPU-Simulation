import * as THREE from 'three/webgpu';
import { playThunder, updateAudioWeather } from './audio.js';

// =========================================================================
// 🌧️ Dynamic Minecraft Weather FX (Rain, Thunderstorm, Snow, Overcast)
// - Authentic Minecraft 1.21 precipitation textures: rain.png, snow.png, splash_0-3.png
// - 60 FPS GPU Instanced Precipitation (Single draw call for rain & snow)
// - Campsite Ground Impact Splashes with animated multi-frame ripples
// - Thunderstorm Lightning: Jagged bolt strikes, multi-strobe flashes & sky illumination
// - Smooth atmospheric sky & lighting cross-blending across weather transitions
// =========================================================================

const textureLoader = new THREE.TextureLoader();

// Load official Minecraft precipitation & splash textures with pixel-art nearest filtering
function loadPixelTexture(url) {
    const tex = textureLoader.load(url);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
}

/**
 * Procedural 16x16 crisp pixel-art Minecraft snowflake texture
 * Creates sharp, chunky pixel diamonds and crosses with nearest filtering
 */
function createMinecraftSnowTexture() {
    const width = 16;
    const height = 16;
    const data = new Uint8Array(width * height * 4);

    function setPixel(x, y, r, g, b, a) {
        if (x < 0 || x >= width || y < 0 || y >= height) return;
        const idx = (y * width + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a;
    }

    function fillRect(x0, y0, w, h, r, g, b, a) {
        for (let y = y0; y < y0 + h; y++) {
            for (let x = x0; x < x0 + w; x++) {
                setPixel(x, y, r, g, b, a);
            }
        }
    }

    // Outer subtle cool accents (translucent ice crystals)
    fillRect(4, 4, 2, 2, 215, 230, 255, 180);
    fillRect(10, 4, 2, 2, 215, 230, 255, 180);
    fillRect(4, 10, 2, 2, 215, 230, 255, 180);
    fillRect(10, 10, 2, 2, 215, 230, 255, 180);

    // Cardinal tips
    fillRect(7, 1, 2, 2, 225, 238, 255, 220);
    fillRect(7, 13, 2, 2, 225, 238, 255, 220);
    fillRect(1, 7, 2, 2, 225, 238, 255, 220);
    fillRect(13, 7, 2, 2, 225, 238, 255, 220);

    // Cross bars
    fillRect(7, 3, 2, 10, 242, 248, 255, 250);
    fillRect(3, 7, 10, 2, 242, 248, 255, 250);

    // Pure white solid core diamond
    fillRect(6, 6, 4, 4, 255, 255, 255, 255);
    fillRect(7, 5, 2, 6, 255, 255, 255, 255);
    fillRect(5, 7, 6, 2, 255, 255, 255, 255);

    const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
}

const rainTexture = loadPixelTexture('/textures/weather/rain.png');
const snowTexture = createMinecraftSnowTexture();
const splashTextures = [
    loadPixelTexture('/textures/weather/splash_0.png'),
    loadPixelTexture('/textures/weather/splash_1.png'),
    loadPixelTexture('/textures/weather/splash_2.png'),
    loadPixelTexture('/textures/weather/splash_3.png')
];

// Configuration
const RAIN_COUNT = 1600;
const SNOW_COUNT = 3200;
const SPLASH_POOL_SIZE = 50;

const BOX_WIDTH = 32.0;
const BOX_DEPTH = 32.0;
const BOX_HEIGHT = 22.0;

let weatherGroup = null;
let rainMesh = null;
let snowMesh = null;
let splashPool = [];
let lightningMesh = null;
let lightningLight = null;

// Weather State
let activeWeather = 'clear';       // 'clear' | 'clouds' | 'rain' | 'thunderstorm' | 'snow'
let transitionTarget = 'clear';
let weatherTransitionProgress = 1.0;
let rainIntensity = 0.0;
let snowIntensity = 0.0;
let cloudsIntensity = 0.0;
let stormIntensity = 0.0;

// Precipitation Data Arrays
const rainData = [];
const snowData = [];

// Lightning State
let nextLightningTime = 6.0;
let lightningTimer = 0.0;
let isLightningStriking = false;
let lightningStrikeAge = 0.0;
let lightningFlashIntensity = 0.0;

/**
 * Creates cross-quad geometry for precipitation (visible from all 360° angles)
 */
function createCrossQuadGeometry(width, height) {
    const geom = new THREE.BufferGeometry();
    const hw = width / 2;
    const hh = height / 2;

    // Plane 1 (facing Z) + Plane 2 (facing X)
    const positions = new Float32Array([
        // Plane 1
        -hw, -hh, 0,
         hw, -hh, 0,
         hw,  hh, 0,
        -hw,  hh, 0,
        // Plane 2
        0, -hh, -hw,
        0, -hh,  hw,
        0,  hh,  hw,
        0,  hh, -hw
    ]);

    const uvs = new Float32Array([
        // Plane 1
        0, 1,  1, 1,  1, 0,  0, 0,
        // Plane 2
        0, 1,  1, 1,  1, 0,  0, 0
    ]);

    const indices = [
        0, 1, 2,  0, 2, 3,
        4, 5, 6,  4, 6, 7
    ];

    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    return geom;
}

/**
 * Generates a procedural jagged Minecraft lightning bolt geometry
 */
function createLightningBoltGeometry(startPos, endPos) {
    const points = [];
    const segments = 14;
    let curr = startPos.clone();
    points.push(curr.clone());

    const dir = endPos.clone().sub(startPos);
    const step = dir.clone().multiplyScalar(1 / segments);

    for (let i = 1; i < segments; i++) {
        curr.add(step);
        // Jagged Minecraft zigzag
        curr.x += (Math.random() - 0.5) * 5.0;
        curr.z += (Math.random() - 0.5) * 5.0;
        points.push(curr.clone());
    }
    points.push(endPos.clone());

    // Construct flat polygonal ribbon strip along the points
    const verts = [];
    const ribbonWidth = 0.75;
    for (let i = 0; i < points.length; i++) {
        const p = points[i];
        verts.push(p.x - ribbonWidth, p.y, p.z);
        verts.push(p.x + ribbonWidth, p.y, p.z);
    }

    const indices = [];
    for (let i = 0; i < points.length - 1; i++) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
}

/**
 * Initializes the Weather FX in the 3D scene
 */
export function initWeatherFx(scene) {
    if (!scene) return;

    weatherGroup = new THREE.Group();
    weatherGroup.name = 'WeatherFX';
    scene.add(weatherGroup);

    // 1. 🌧️ RAIN INSTANCED MESH
    const rainGeom = createCrossQuadGeometry(0.065, 1.15);
    const rainMat = new THREE.MeshBasicMaterial({
        map: rainTexture,
        color: 0x90b8f8,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: THREE.DoubleSide
    });

    rainMesh = new THREE.InstancedMesh(rainGeom, rainMat, RAIN_COUNT);
    rainMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    rainMesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < RAIN_COUNT; i++) {
        const x = (Math.random() - 0.5) * BOX_WIDTH;
        const y = Math.random() * BOX_HEIGHT;
        const z = (Math.random() - 0.5) * BOX_DEPTH;
        const speed = 24.0 + Math.random() * 8.0;

        rainData.push({ x, y, z, speed });
        dummy.position.set(x, y, z);
        dummy.rotation.x = 0.08; // subtle wind slant
        dummy.rotation.z = -0.04;
        dummy.updateMatrix();
        rainMesh.setMatrixAt(i, dummy.matrix);
    }
    rainMesh.instanceMatrix.needsUpdate = true;
    rainMesh.visible = false;
    weatherGroup.add(rainMesh);

    // 2. 💦 GROUND SPLASH PARTICLES POOL
    const splashGeom = new THREE.PlaneGeometry(0.32, 0.32);
    for (let i = 0; i < SPLASH_POOL_SIZE; i++) {
        const splashMat = new THREE.MeshBasicMaterial({
            map: splashTextures[0],
            color: 0xa8c8ff,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const splashMesh = new THREE.Mesh(splashGeom, splashMat);
        splashMesh.rotation.x = -Math.PI / 2; // Flat on the floor
        splashMesh.visible = false;
        weatherGroup.add(splashMesh);

        splashPool.push({
            mesh: splashMesh,
            mat: splashMat,
            active: false,
            age: 0,
            maxLife: 0.16 + Math.random() * 0.08
        });
    }

    // 3. ❄️ SNOW INSTANCED MESH
    const snowGeom = createCrossQuadGeometry(0.24, 0.24);
    const snowMat = new THREE.MeshBasicMaterial({
        map: snowTexture,
        color: 0xffffff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: THREE.DoubleSide
    });

    snowMesh = new THREE.InstancedMesh(snowGeom, snowMat, SNOW_COUNT);
    snowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    snowMesh.frustumCulled = false;

    for (let i = 0; i < SNOW_COUNT; i++) {
        const x = (Math.random() - 0.5) * BOX_WIDTH;
        const y = Math.random() * BOX_HEIGHT;
        const z = (Math.random() - 0.5) * BOX_DEPTH;
        // Serene Minecraft float speed ~1.8 to 3.3 blocks/sec
        const speed = 1.8 + Math.random() * 1.5;
        const phaseX = Math.random() * Math.PI * 2;
        const phaseZ = Math.random() * Math.PI * 2;
        
        // Multi-scale Minecraft snowflake variants (small, regular, chunky)
        const scaleRand = Math.random();
        const scale = scaleRand < 0.35 ? 0.75 : (scaleRand < 0.75 ? 1.05 : 1.40);
        const swayFreq = 1.1 + Math.random() * 0.9;
        const swayAmp = 0.35 + Math.random() * 0.35;

        snowData.push({ x, y, z, speed, phaseX, phaseZ, scale, swayFreq, swayAmp });
        dummy.position.set(x, y, z);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        snowMesh.setMatrixAt(i, dummy.matrix);
    }
    snowMesh.instanceMatrix.needsUpdate = true;
    snowMesh.visible = false;
    weatherGroup.add(snowMesh);

    // 4. ⚡ THUNDERSTORM LIGHTNING
    const boltMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide
    });
    lightningMesh = new THREE.Mesh(new THREE.BufferGeometry(), boltMat);
    lightningMesh.visible = false;
    weatherGroup.add(lightningMesh);

    lightningLight = new THREE.DirectionalLight(0xddeeff, 0.0);
    lightningLight.position.set(50, 150, 50);
    scene.add(lightningLight);

    console.log('🌧️ Minecraft Weather FX System initialized.');
}

/**
 * Sets the current target weather condition
 * @param {'clear' | 'clouds' | 'rain' | 'thunderstorm' | 'snow'} condition 
 */
export function setWeatherCondition(condition) {
    const normalized = (condition || 'clear').toLowerCase();
    let target = 'clear';

    if (normalized.includes('thunder') || normalized.includes('storm')) {
        target = 'thunderstorm';
    } else if (normalized.includes('rain') || normalized.includes('drizzle')) {
        target = 'rain';
    } else if (normalized.includes('snow') || normalized.includes('sleet') || normalized.includes('blizzard')) {
        target = 'snow';
    } else if (normalized.includes('cloud') || normalized.includes('overcast') || normalized.includes('mist') || normalized.includes('fog')) {
        target = 'clouds';
    } else {
        target = 'clear';
    }

    if (target === activeWeather && target === transitionTarget) return;

    transitionTarget = target;
    weatherTransitionProgress = 0.0;
    console.log(`🌧️ Weather condition transitioned to: "${target}"`);
}

export function getWeatherCondition() {
    return activeWeather;
}

/**
 * Spawns a ground splash droplet ripple around the campsite
 */
function spawnSplash(camPos) {
    const splash = splashPool.find(s => !s.active);
    if (!splash) return;

    // Campsite ground around player (radius ~2.0 to 12.0 blocks)
    const angle = Math.random() * Math.PI * 2;
    const r = 2.0 + Math.random() * 10.0;
    const sx = camPos.x + Math.cos(angle) * r;
    const sz = camPos.z + Math.sin(angle) * r;
    // Ground level around campsite is ~0.05 to 0.4
    const sy = 0.06 + Math.random() * 0.15;

    splash.active = true;
    splash.age = 0;
    splash.mesh.position.set(sx, sy, sz);
    splash.mesh.visible = true;
    splash.mat.opacity = 0.75 * Math.max(rainIntensity, stormIntensity);
    splash.mat.map = splashTextures[0];
}

/**
 * Triggers a sudden, dramatic Minecraft lightning strike across the mountain valley
 */
function triggerLightningStrike(camPos) {
    isLightningStriking = true;
    lightningStrikeAge = 0.0;

    // Strike location in the distant mountains (between 80 and 220 blocks out)
    const strikeDistance = 90.0 + Math.random() * 110.0;
    const strikeAngle = -0.4 + (Math.random() - 0.5) * 0.8; // generally towards the valley vista
    const sx = camPos.x + Math.cos(strikeAngle) * strikeDistance;
    const sz = camPos.z + Math.sin(strikeAngle) * strikeDistance;

    const startPos = new THREE.Vector3(sx, 140.0, sz);
    const endPos = new THREE.Vector3(sx + (Math.random() - 0.5) * 10, 4.0, sz + (Math.random() - 0.5) * 10);

    if (lightningMesh) {
        if (lightningMesh.geometry) lightningMesh.geometry.dispose();
        lightningMesh.geometry = createLightningBoltGeometry(startPos, endPos);
        lightningMesh.visible = true;
    }

    // ⚡ Trigger realistic rolling thunder sound with acoustic mountain delay
    playThunder();

    nextLightningTime = 6.0 + Math.random() * 10.0;
    lightningTimer = 0.0;
}

/**
 * Updates precipitation physics, splash particle cycles, and lightning strobe every frame
 */
export function updateWeatherFx(delta, camera, baseSkyColor, sunLight, ambientLight) {
    if (!weatherGroup) return;

    const camPos = camera ? camera.position : new THREE.Vector3(0, 2, 0);

    // 1. Smooth Weather Cross-fade Transition
    if (weatherTransitionProgress < 1.0) {
        weatherTransitionProgress = Math.min(1.0, weatherTransitionProgress + delta * 0.8);
        if (weatherTransitionProgress >= 1.0) {
            activeWeather = transitionTarget;
        }
    }

    const t = weatherTransitionProgress;
    const ease = (1.0 - Math.cos(t * Math.PI)) * 0.5;

    // Target weights
    const targetRain = (transitionTarget === 'rain' || transitionTarget === 'thunderstorm') ? 1.0 : 0.0;
    const targetStorm = (transitionTarget === 'thunderstorm') ? 1.0 : 0.0;
    const targetSnow = (transitionTarget === 'snow') ? 1.0 : 0.0;
    const targetClouds = (transitionTarget === 'clouds' || transitionTarget === 'rain' || transitionTarget === 'thunderstorm' || transitionTarget === 'snow') ? 1.0 : 0.0;

    rainIntensity += (targetRain - rainIntensity) * Math.min(1.0, delta * 2.5);
    stormIntensity += (targetStorm - stormIntensity) * Math.min(1.0, delta * 2.5);
    snowIntensity += (targetSnow - snowIntensity) * Math.min(1.0, delta * 2.5);
    cloudsIntensity += (targetClouds - cloudsIntensity) * Math.min(1.0, delta * 2.5);

    // 2. 🌧️ UPDATE RAIN PARTICLES
    if (rainMesh) {
        const isRainActive = rainIntensity > 0.01;
        rainMesh.visible = isRainActive;

        if (isRainActive) {
            rainMesh.material.opacity = (0.75 + stormIntensity * 0.15) * rainIntensity;
            const dummy = new THREE.Object3D();
            const halfW = BOX_WIDTH / 2;
            const halfD = BOX_DEPTH / 2;
            const fallMultiplier = stormIntensity > 0.5 ? 1.35 : 1.0;

            for (let i = 0; i < RAIN_COUNT; i++) {
                const drop = rainData[i];
                drop.y -= drop.speed * fallMultiplier * delta;

                // Slanted fall with wind
                drop.x += 1.2 * delta;
                drop.z -= 0.6 * delta;

                // Wrap around camera box
                const relY = drop.y - camPos.y;
                if (relY < -4.0) {
                    drop.y = camPos.y + BOX_HEIGHT - Math.random() * 2.0;
                    drop.x = camPos.x + (Math.random() - 0.5) * BOX_WIDTH;
                    drop.z = camPos.z + (Math.random() - 0.5) * BOX_DEPTH;

                    // Chance to trigger ground splash near player
                    if (Math.random() < 0.05) {
                        spawnSplash(camPos);
                    }
                }

                // Wrap horizontal bounds if camera moves
                if (drop.x < camPos.x - halfW) drop.x += BOX_WIDTH;
                if (drop.x > camPos.x + halfW) drop.x -= BOX_WIDTH;
                if (drop.z < camPos.z - halfD) drop.z += BOX_DEPTH;
                if (drop.z > camPos.z + halfD) drop.z -= BOX_DEPTH;

                dummy.position.set(drop.x, drop.y, drop.z);
                dummy.rotation.x = 0.08;
                dummy.rotation.z = -0.04;
                dummy.updateMatrix();
                rainMesh.setMatrixAt(i, dummy.matrix);
            }
            rainMesh.instanceMatrix.needsUpdate = true;
        }
    }

    // 3. 💦 UPDATE GROUND SPLASHES
    for (let i = 0; i < SPLASH_POOL_SIZE; i++) {
        const splash = splashPool[i];
        if (splash.active) {
            splash.age += delta;
            if (splash.age >= splash.maxLife || (rainIntensity < 0.01 && stormIntensity < 0.01)) {
                splash.active = false;
                splash.mesh.visible = false;
            } else {
                const progress = splash.age / splash.maxLife;
                const frame = Math.min(3, Math.floor(progress * 4));
                splash.mat.map = splashTextures[frame];
                const scale = 0.8 + progress * 0.4;
                splash.mesh.scale.set(scale, scale, scale);
                splash.mat.opacity = (1.0 - progress * 0.5) * 0.7 * Math.max(rainIntensity, stormIntensity);
            }
        }
    }

    // 4. ❄️ UPDATE SNOW PARTICLES
    if (snowMesh) {
        const isSnowActive = snowIntensity > 0.01;
        snowMesh.visible = isSnowActive;

        if (isSnowActive) {
            snowMesh.material.opacity = (0.88 + Math.sin(performance.now() * 0.001 * 0.6) * 0.04) * snowIntensity;
            const dummy = new THREE.Object3D();
            const halfW = BOX_WIDTH / 2;
            const halfD = BOX_DEPTH / 2;
            const now = performance.now() * 0.001;

            for (let i = 0; i < SNOW_COUNT; i++) {
                const flake = snowData[i];
                flake.y -= flake.speed * delta;

                // Gentle Minecraft drifting oscillation + subtle mountain breeze
                const driftX = (Math.sin(now * flake.swayFreq + flake.phaseX) * flake.swayAmp + 0.22) * delta;
                const driftZ = (Math.cos(now * (flake.swayFreq * 0.85) + flake.phaseZ) * (flake.swayAmp * 0.7) - 0.10) * delta;
                flake.x += driftX;
                flake.z += driftZ;

                const relY = flake.y - camPos.y;
                if (relY < -4.0) {
                    flake.y = camPos.y + BOX_HEIGHT - Math.random() * 2.0;
                    flake.x = camPos.x + (Math.random() - 0.5) * BOX_WIDTH;
                    flake.z = camPos.z + (Math.random() - 0.5) * BOX_DEPTH;
                }

                if (flake.x < camPos.x - halfW) flake.x += BOX_WIDTH;
                if (flake.x > camPos.x + halfW) flake.x -= BOX_WIDTH;
                if (flake.z < camPos.z - halfD) flake.z += BOX_DEPTH;
                if (flake.z > camPos.z + halfD) flake.z -= BOX_DEPTH;

                dummy.position.set(flake.x, flake.y, flake.z);
                dummy.scale.set(flake.scale, flake.scale, flake.scale);
                dummy.updateMatrix();
                snowMesh.setMatrixAt(i, dummy.matrix);
            }
            snowMesh.instanceMatrix.needsUpdate = true;
        }
    }

    // 5. ⚡ THUNDERSTORM LIGHTNING STROBES
    if (stormIntensity > 0.2) {
        lightningTimer += delta;
        if (!isLightningStriking && lightningTimer >= nextLightningTime) {
            triggerLightningStrike(camPos);
        }

        if (isLightningStriking) {
            lightningStrikeAge += delta;

            // Multi-strobe flash envelope:
            // 0.00s - 0.05s: Flash 1 (sharp burst to 4.5)
            // 0.05s - 0.09s: Quick dip to 0.8
            // 0.09s - 0.14s: Flash 2 (re-strike burst to 3.2)
            // 0.14s - 0.28s: Decay to 0
            if (lightningStrikeAge < 0.05) {
                lightningFlashIntensity = 4.5;
            } else if (lightningStrikeAge < 0.09) {
                lightningFlashIntensity = 0.8;
            } else if (lightningStrikeAge < 0.14) {
                lightningFlashIntensity = 3.2;
            } else if (lightningStrikeAge < 0.28) {
                const fade = (0.28 - lightningStrikeAge) / 0.14;
                lightningFlashIntensity = fade * 2.0;
            } else {
                isLightningStriking = false;
                lightningFlashIntensity = 0.0;
                if (lightningMesh) lightningMesh.visible = false;
            }
        }
    } else {
        isLightningStriking = false;
        lightningFlashIntensity = 0.0;
        if (lightningMesh) lightningMesh.visible = false;
    }

    if (lightningLight) {
        lightningLight.intensity = lightningFlashIntensity;
    }

    // 6. 🌅 ATMOSPHERE & SKY LIGHTING MODULATION
    if (baseSkyColor) {
        // Calculate day/night brightness factor from the base sky (0.0 at midnight, 1.0 at midday)
        // Prevents cloudy/rainy weather from turning the dark midnight sky into bright daytime grey!
        const clearLuma = baseSkyColor.r * 0.299 + baseSkyColor.g * 0.587 + baseSkyColor.b * 0.114;
        const dayFactor = Math.max(0.0, Math.min(1.0, (clearLuma - 0.04) / 0.50));

        // Blend sky color towards moody weather tint, appropriately scaled by time of day
        if (stormIntensity > 0.01) {
            // Dark stormy charcoal (day: #1a202c, night: #04060a)
            const stormSky = new THREE.Color(0x04060a).lerp(new THREE.Color(0x1a202c), dayFactor);
            baseSkyColor.lerp(stormSky, stormIntensity * 0.88);
        } else if (rainIntensity > 0.01) {
            // Moody rainy slate (day: #485260, night: #060910)
            const rainSky = new THREE.Color(0x060910).lerp(new THREE.Color(0x485260), dayFactor);
            baseSkyColor.lerp(rainSky, rainIntensity * 0.78);
        } else if (snowIntensity > 0.01) {
            // Frosty winter overcast (day: #768294, night: #090d16)
            const snowSky = new THREE.Color(0x090d16).lerp(new THREE.Color(0x768294), dayFactor);
            baseSkyColor.lerp(snowSky, snowIntensity * 0.65);
        } else if (cloudsIntensity > 0.01) {
            // Soft overcast haze (day: #687484, night: #06080e)
            const cloudsSky = new THREE.Color(0x06080e).lerp(new THREE.Color(0x687484), dayFactor);
            baseSkyColor.lerp(cloudsSky, cloudsIntensity * 0.58);
        }

        // Apply lightning flash to sky background
        if (lightningFlashIntensity > 0.05) {
            const flashColor = new THREE.Color(0xddeeff);
            const flashWeight = Math.min(1.0, lightningFlashIntensity * 0.4);
            baseSkyColor.lerp(flashColor, flashWeight);
        }
    }

    // Dim sunlight and ambient light during heavy storms & rain
    if (sunLight) {
        const dimFactor = 1.0 - (stormIntensity * 0.85 + rainIntensity * 0.60 + snowIntensity * 0.40 + cloudsIntensity * 0.35);
        sunLight.intensity *= Math.max(0.10, dimFactor);
    }
    if (ambientLight) {
        const dimFactor = 1.0 - (stormIntensity * 0.65 + rainIntensity * 0.40 + snowIntensity * 0.20 + cloudsIntensity * 0.18);
        ambientLight.intensity *= Math.max(0.18, dimFactor);
    }

    // 🔊 Modulate dynamic weather soundscape volumes
    updateAudioWeather(activeWeather, rainIntensity, stormIntensity, snowIntensity, cloudsIntensity);
}

export function getSnowIntensity() {
    return snowIntensity;
}

