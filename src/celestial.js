import * as THREE from 'three/webgpu';

// ☀️ Celestial Sun & Moon Orbital System
let celestialGroup = null;
let sunMesh = null;
let moonMesh = null;

// Orbital parameters
// Pushed to 1800.0 so the celestial bodies orbit safely beyond the furthest mountains in Ultra tier (which reach ~910 units)
const CELESTIAL_DISTANCE = 1800.0;
// Proportioned so celestial faces are crisp, prominent, and authentic to Minecraft in the sky
const SUN_SIZE = 360.0;
const MOON_SIZE = 320.0;

// Current & target orbital rotation angles
let currentCelestialAngle = 0;
let startCelestialAngle = 0;
let targetCelestialAngle = 0;
let moonTextureRef = null;
let moonMaterialRef = null;

function createSunGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0.0, 'rgba(255, 252, 235, 0.95)');
    grad.addColorStop(0.20, 'rgba(255, 235, 175, 0.65)');
    grad.addColorStop(0.50, 'rgba(255, 195, 120, 0.25)');
    grad.addColorStop(1.0, 'rgba(255, 170, 90, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
}

function createMoonGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0.0, 'rgba(195, 225, 255, 0.40)');
    grad.addColorStop(0.30, 'rgba(140, 185, 250, 0.18)');
    grad.addColorStop(0.65, 'rgba(75, 120, 210, 0.05)');
    grad.addColorStop(1.0, 'rgba(25, 55, 130, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
}

export function initCelestial(scene) {
    if (celestialGroup) {
        scene.remove(celestialGroup);
        celestialGroup = null;
    }

    celestialGroup = new THREE.Group();
    celestialGroup.renderOrder = 1; // Renders behind clouds
    celestialGroup.position.set(0, 0, 0);

    // 📐 Front-to-Back orbital axis:
    // Steve looks forward along +X (Front horizon).
    // The sun rises from the FRONT horizon (+X) at 6:00 AM, arcs overhead, and sets in the back (-X) at 6:00 PM.
    // Tilting around the X-axis (rotation.x = 0.32) makes the overhead arc lean slightly to the RIGHT side (+Z) of Steve's view!
    celestialGroup.rotation.order = 'YXZ';
    celestialGroup.rotation.x = 0.32;   // Lean the overhead trajectory slightly towards the right side of the screen
    celestialGroup.rotation.y = 0.0;
    celestialGroup.rotation.z = 0.0;

    // ☀️ 1. Authentic Minecraft Pixel-Art Sun Face & Radiant Halo
    const textureLoader = new THREE.TextureLoader();
    const sunTexture = textureLoader.load('/textures/environment/sun.png');
    sunTexture.magFilter = THREE.NearestFilter;
    sunTexture.minFilter = THREE.NearestFilter;
    sunTexture.generateMipmaps = false;

    const sunGeometry = new THREE.PlaneGeometry(SUN_SIZE, SUN_SIZE);
    const sunMaterial = new THREE.MeshBasicMaterial({
        map: sunTexture,
        color: 0xffffff,
        transparent: true,
        blending: THREE.AdditiveBlending, // Authentic Minecraft celestial additive rendering (no black bounding boxes)
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false // Unaffected by distance fog so it stays sharp in the sky
    });

    sunMesh = new THREE.Mesh(sunGeometry, sunMaterial);
    // Position Sun at the top (+Y) at 12:00 PM Noon
    sunMesh.position.set(0, CELESTIAL_DISTANCE, 0);
    sunMesh.rotation.x = Math.PI / 2; // Face inward toward Steve
    sunMesh.rotation.z = 0.0; // Upright Minecraft square sun (aligned with cardinal axes)
    celestialGroup.add(sunMesh);

    // Radiant Sun Halo / Bloom Flare
    const glowTexture = createSunGlowTexture();
    const glowGeometry = new THREE.PlaneGeometry(SUN_SIZE * 3.5, SUN_SIZE * 3.5);
    const glowMaterial = new THREE.MeshBasicMaterial({
        map: glowTexture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false
    });
    const sunGlow = new THREE.Mesh(glowGeometry, glowMaterial);
    // Placed slightly behind sun along outward radial vector (+Y)
    sunGlow.position.set(0, CELESTIAL_DISTANCE + 5.0, 0);
    sunGlow.rotation.x = Math.PI / 2;
    celestialGroup.add(sunGlow);

    // 🌙 2. Authentic Minecraft Moon Phases (Full Moon: 1/4 width, 1/2 height)
    const moonTexture = textureLoader.load('/textures/environment/moon_phases.png');
    moonTexture.magFilter = THREE.NearestFilter;
    moonTexture.minFilter = THREE.NearestFilter;
    moonTexture.generateMipmaps = false;
    moonTexture.repeat.set(0.25, 0.5); // 4x2 moon phases atlas (Phase 0: Full Moon)
    moonTexture.offset.set(0.0, 0.5);
    moonTextureRef = moonTexture;

    const moonGeometry = new THREE.PlaneGeometry(MOON_SIZE, MOON_SIZE);
    const moonMaterial = new THREE.MeshBasicMaterial({
        map: moonTexture,
        color: 0xffffff,
        transparent: true,
        blending: THREE.AdditiveBlending, // Transparent lunar face with zero black border
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false
    });
    moonMaterialRef = moonMaterial;

    moonMesh = new THREE.Mesh(moonGeometry, moonMaterial);
    // Position Moon directly opposite the Sun (-Y)
    moonMesh.position.set(0, -CELESTIAL_DISTANCE, 0);
    moonMesh.rotation.x = -Math.PI / 2; // Face inward toward Steve
    moonMesh.rotation.z = 0.0;
    celestialGroup.add(moonMesh);

    // Soft Lunar Glow Halo
    const moonGlowTexture = createMoonGlowTexture();
    const moonGlowGeometry = new THREE.PlaneGeometry(MOON_SIZE * 2.8, MOON_SIZE * 2.8);
    const moonGlowMaterial = new THREE.MeshBasicMaterial({
        map: moonGlowTexture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false
    });
    const moonGlow = new THREE.Mesh(moonGlowGeometry, moonGlowMaterial);
    // Placed slightly behind moon along outward radial vector (-Y)
    moonGlow.position.set(0, -CELESTIAL_DISTANCE - 5.0, 0);
    moonGlow.rotation.x = -Math.PI / 2;
    celestialGroup.add(moonGlow);

    // Sync moon phase to today's real-world astronomical lunar phase
    const initialLunar = calculateLunarPhaseIndex();
    setMoonPhase(initialLunar.phaseIndex);
    console.log(`🌙 Initialized Moon Phase to ${initialLunar.name} (Phase ${initialLunar.phaseIndex}, illumination: ${initialLunar.illumination})`);

    scene.add(celestialGroup);
    console.log('☀️ Celestial System (Sun & Moon) initialized: Rises in Front (+X), leans Right (+Z).');
    return celestialGroup;
}

let currentMoonPhaseIndex = 0;

export const MOON_PHASE_NAMES = [
    'Full Moon',        // 0
    'Waning Gibbous',   // 1
    'Third Quarter',    // 2
    'Waning Crescent',  // 3
    'New Moon',         // 4
    'Waxing Crescent',  // 5
    'First Quarter',    // 6
    'Waxing Gibbous'    // 7
];

/**
 * Calculates the astronomical lunar phase index (0 to 7) for any given Date.
 * Uses the Jean Meeus Julian Date astronomical synodic model.
 * 
 * Phases:
 * 0: Full Moon, 1: Waning Gibbous, 2: Third Quarter, 3: Waning Crescent
 * 4: New Moon,  5: Waxing Crescent, 6: First Quarter,  7: Waxing Gibbous
 */
export function calculateLunarPhaseIndex(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate() + (d.getUTCHours() + d.getUTCMinutes() / 60) / 24;

    let y = year;
    let m = month;
    if (m <= 2) {
        y -= 1;
        m += 12;
    }
    const a = Math.floor(y / 100);
    const b = 2 - a + Math.floor(a / 4);
    const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;

    // Days since Jan 6, 2000 18:14 UTC (Known New Moon, JD 2451549.5)
    const daysSinceNew = jd - 2451549.5;
    const synodic = 29.53058867;
    const cycleFraction = ((daysSinceNew % synodic) + synodic) % synodic / synodic;

    // Astronomical boundaries for the 8 canonical phases
    let phaseIndex;
    if (cycleFraction < 0.03 || cycleFraction >= 0.97) phaseIndex = 4; // New Moon
    else if (cycleFraction < 0.22) phaseIndex = 5; // Waxing Crescent
    else if (cycleFraction < 0.28) phaseIndex = 6; // First Quarter
    else if (cycleFraction < 0.47) phaseIndex = 7; // Waxing Gibbous
    else if (cycleFraction < 0.53) phaseIndex = 0; // Full Moon
    else if (cycleFraction < 0.72) phaseIndex = 1; // Waning Gibbous
    else if (cycleFraction < 0.78) phaseIndex = 2; // Third Quarter
    else phaseIndex = 3; // Waning Crescent

    const illumination = ((1 - Math.cos(cycleFraction * 2 * Math.PI)) / 2 * 100);

    return {
        phaseIndex,
        cycleFraction,
        name: MOON_PHASE_NAMES[phaseIndex],
        illumination: illumination.toFixed(1) + '%'
    };
}

export function setMoonPhase(phaseIndex = 0, silent = false) {
    const p = ((Math.floor(phaseIndex) % 8) + 8) % 8;
    currentMoonPhaseIndex = p;
    const col = p % 4;
    const row = Math.floor(p / 4); // 0 = top row (0..3), 1 = bottom row (4..7)
    if (moonTextureRef) {
        moonTextureRef.offset.set(col * 0.25, row === 0 ? 0.5 : 0.0);
        moonTextureRef.needsUpdate = true;
    }
    if (moonMaterialRef) {
        moonMaterialRef.needsUpdate = true;
    }
    if (!silent && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mc-moon-phase-changed', {
            detail: {
                phaseIndex: p,
                name: MOON_PHASE_NAMES[p]
            }
        }));
    }
}

export function setMoonPhaseForDate(date = new Date()) {
    const info = calculateLunarPhaseIndex(date);
    setMoonPhase(info.phaseIndex);
    return info;
}

export function getCurrentMoonPhase() {
    return currentMoonPhaseIndex;
}

// 📐 Convert 24-hour time to celestial rotation angle (in radians)
// 6:00 AM (Sunrise)   -> -PI / 2 rad (Sun rises on the FRONT horizon +X)
// 12:00 PM (Noon)     -> 0 rad (Sun is overhead, leaning slightly to the right)
// 6:00 PM (Sunset)    -> +PI / 2 rad (Sun sets on the back horizon -X)
// 12:00 AM (Midnight) -> PI rad (Moon is overhead, Sun is under)
export function calculateCelestialAngle(hourFraction) {
    const normalizedHour = ((hourFraction % 24) + 24) % 24;
    return ((normalizedHour - 12.0) / 24.0) * (Math.PI * 2);
}

export function setCelestialTargetAngle(startHour, targetHour) {
    let hourDiff;
    if (typeof targetHour === 'number') {
        hourDiff = targetHour - startHour;
    } else {
        const targetH = startHour;
        const desiredAngle = calculateCelestialAngle(targetH);
        const diff = (desiredAngle - (currentCelestialAngle % (Math.PI * 2)) + (Math.PI * 2)) % (Math.PI * 2);
        hourDiff = (diff / (Math.PI * 2)) * 24.0;
    }
    startCelestialAngle = currentCelestialAngle;
    const angleDiff = (hourDiff / 24.0) * (Math.PI * 2);
    targetCelestialAngle = startCelestialAngle + angleDiff;
}

export function setCelestialAngleImmediate(hourFraction) {
    const angle = calculateCelestialAngle(hourFraction);
    // Align with current revolution to preserve smooth continuity
    const diff = currentCelestialAngle - angle;
    const revs = Math.round(diff / (Math.PI * 2));
    const continuousAngle = angle + revs * (Math.PI * 2);

    currentCelestialAngle = continuousAngle;
    startCelestialAngle = continuousAngle;
    targetCelestialAngle = continuousAngle;
    if (celestialGroup) {
        celestialGroup.rotation.z = continuousAngle;
    }
}

export function updateCelestialTransition(ease) {
    if (!celestialGroup) return;
    currentCelestialAngle = startCelestialAngle + (targetCelestialAngle - startCelestialAngle) * ease;
    // Rotate around Z axis so it travels Front -> Top -> Back with sine wave easing
    celestialGroup.rotation.z = currentCelestialAngle;
}

export function updateCelestialIdle(delta) {
    if (!celestialGroup) return;
    // Continuous idle orbital progression
    currentCelestialAngle += (delta / 86400) * (Math.PI * 2);
    celestialGroup.rotation.z = currentCelestialAngle;
}

export function getSunWorldPosition(targetVec = new THREE.Vector3()) {
    if (sunMesh) {
        sunMesh.updateWorldMatrix(true, false);
        sunMesh.getWorldPosition(targetVec);
    }
    return targetVec;
}

if (typeof window !== 'undefined') {
    window.setMoonPhase = setMoonPhase;
    window.setMoonPhaseForDate = setMoonPhaseForDate;
    window.getCurrentMoonPhase = getCurrentMoonPhase;
    window.calculateLunarPhaseIndex = calculateLunarPhaseIndex;
}

