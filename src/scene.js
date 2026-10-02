import * as THREE from 'three/webgpu';
import {
    positionLocal,
    positionWorld,
    normalWorld,
    time,
    sin,
    cos,
    vec3,
    vec4,
    float,
    Fn,
    pass,
    uniform,
    smoothstep,
    mix,
    texture
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import Stats from 'three/addons/libs/stats.module.js';
import { initSakuraPetals, updateSakuraPetals, setPetalsTargetTint, setPetalsTintImmediate, updatePetalLightingTransition } from './petals.js';
import { initCelestial, setCelestialTargetAngle, setCelestialAngleImmediate, updateCelestialTransition, updateCelestialIdle, getSunWorldPosition } from './celestial.js';
import { initClouds, updateCloudsAtmosphere, updateClouds } from './clouds.js';
import { initAcuteFog, updateFogAtmosphere, updateFogTimeOfDay, setManualFogDensity, getManualFogDensity, clearManualFogDensity, getFogParameters, setFogTier } from './fog.js';
import { initCampfire, updateCampfire } from './campfire.js';
import { initWeatherFx, setWeatherCondition, getWeatherCondition, getSnowIntensity, updateWeatherFx } from './weatherFx.js';
import { initAurora, updateAurora, triggerShootingStar, setAuroraAutoMode, toggleAuroraForceVisible, setAuroraIntensity, getAuroraState } from './aurora.js';
import { 
    initFirstPersonHands, 
    updateFirstPersonHands, 
    setHandsVisible, 
    setHandsOffset, 
    getHandsGroup, 
    getHeldClockHolder, 
    getTorchHolderRef,
    setGizmoActive,
    setEquipMode,
    toggleEquipMode
} from './hands.js';

let renderPipeline = null;
let currentShaderMode = localStorage.getItem('mc_shader_mode') || 'bloom';

// ❄️ Procedural Minecraft Snow Accumulation & Campfire Melt Shader Uniforms (TSL)
const snowAccumulationUniform = uniform(float(0.0));
const campfirePosUniform = uniform(new THREE.Vector3(2.0, 0.43, 0.43));
const campfireMeltRadius = uniform(float(4.5));
const snowPristineColor = vec3(0.96, 0.98, 1.0); // Pristine Minecraft snow tint
let currentSnowAccumulation = 0.0;

/**
 * ❄️ TSL Procedural Leaf Surface Snow Blending Node
 * ONLY the top surface of tree leaves gets covered in snow.
 * Logs, wood, trunks, ground, stone, and cutouts remain 100% unaffected.
 */
const createSnowBlendedMaterial = (mat) => {
    if (!mat) return;
    const matName = (mat.name || '').toLowerCase();
    
    // Strict leaf-only filter: only apply snow to leaf canopy
    if (!matName.includes('leaves') && !matName.includes('leaf')) {
        return;
    }

    // Upward-facing normal factor: ONLY the top surface (+Y face) gets snow!
    // Sides (normal.y = 0) and undersides (normal.y = -1) stay clean leaves
    const upwardFactor = smoothstep(float(0.70), float(0.92), normalWorld.y);

    // Campfire melting radius:
    // Heat melts snow on leaves near the campfire (within 1.8 to 4.5 blocks)
    const distToFire = positionWorld.xz.distance(campfirePosUniform.xz);
    const meltFactor = smoothstep(float(1.8), campfireMeltRadius, distToFire);

    // Final snow coverage for top face of leaves
    const snowMask = upwardFactor.mul(meltFactor).mul(snowAccumulationUniform);

    const snowLeafColor = vec3(0.97, 0.98, 1.0); // Crisp pure white Minecraft snow

    if (mat.map) {
        const texNode = texture(mat.map);
        const blendedRgb = mix(texNode.rgb, snowLeafColor, snowMask);
        mat.colorNode = vec4(blendedRgb, texNode.a);
    } else if (mat.color) {
        const col = mat.color;
        const baseColor = vec3(col.r, col.g, col.b);
        const blendedRgb = mix(baseColor, snowLeafColor, snowMask);
        mat.colorNode = vec4(blendedRgb, float(mat.opacity !== undefined ? mat.opacity : 1.0));
    }
    mat.needsUpdate = true;
};


// 🌸 BSL-style Foliage & Cherry Blossom Waving Shader Node (Three Shading Language)
const bslWavyFoliage = Fn(([posWorld, animStrength = float(1.0)]) => {
    // Spatial wave coordinates based on world coordinates + time (BSL CalcMove port)
    const t = time.mul(1.6);
    const wx = posWorld.x.mul(0.25);
    const wy = posWorld.y.mul(0.25);
    const wz = posWorld.z.mul(0.25);

    // Multi-frequency wave harmonics (BSL 2D noise approximation)
    const waveX = sin(t.mul(1.2).add(wy).add(wz.mul(0.7))).mul(0.06)
        .add(sin(t.mul(2.2).add(wx.mul(1.3)).add(wz)).mul(0.03));

    const waveY = sin(t.mul(0.9).add(wx.mul(0.8)).add(wy)).mul(0.02);

    const waveZ = cos(t.mul(1.4).add(wx.mul(0.6)).add(wy.mul(1.1))).mul(0.06)
        .add(cos(t.mul(2.3).add(wz.mul(1.2))).mul(0.03));

    return vec3(waveX, waveY, waveZ).mul(animStrength);
});

// shared clock animation state
let activeMinuteHand = null;
let activeHourHand = null;

// angles (in radians)

let currentMinuteAngle = 0;
let targetMinuteAngle = 0;
let startMinuteAngle = 0;

let currentHourAngle = 0;
let targetHourAngle = 0;
let startHourAngle = 0;

// Transition tracking
let isTransitioning = false;
let transitionProgress = 1.0; // 1.0 means arrived / not moving
const TRANSITION_DURATION = 2.5; // Takes 2.5 seconds to travel to new time

let lastSetHours = null;
let lastSetMinutes = null;
let startHourFraction = 12.0;
let targetHourFraction = 12.0;

// ⏱️ Real-time Time Progression & Debug Simulation Engine
let currentSimulatedHour = 12.0; // 0.0 to 24.0 (Starts at 12:00 PM Midday)
let timeSpeedMultiplier = 1.0;   // 1x, 10x, 60x, 300x, 1200x, 3600x, 7200x
let isTimePaused = false;
const timeListeners = new Set();

// 🌌 24-Hour Diurnal Atmosphere Timeline & State
let sceneRef = null;
let sunLightRef = null;
let campfireLightRef = null;
let campfireGlowRef = null;
let ambientLightRef = null;

const ATMOSPHERE_TIMELINE = [
    { hour: 0.0, sky: 0x060913, sunColor: 0x90b4ce, sunInt: 0.18, ambColor: 0x0f182b, ambInt: 0.10, fireInt: 7.0, petalTint: 0x382230 }, // Midnight
    { hour: 4.5, sky: 0x090e1c, sunColor: 0x90b4ce, sunInt: 0.18, ambColor: 0x141f36, ambInt: 0.12, fireInt: 6.6, petalTint: 0x3d2737 }, // Late Night
    { hour: 5.2, sky: 0x2e1a38, sunColor: 0xffaa5e, sunInt: 0.40, ambColor: 0x221a36, ambInt: 0.18, fireInt: 5.5, petalTint: 0x5a3750 }, // First Dawn
    { hour: 5.7, sky: 0xf59a38, sunColor: 0xffd17a, sunInt: 1.50, ambColor: 0xffb86c, ambInt: 0.50, fireInt: 4.6, petalTint: 0xffeed0 }, // Golden Horizon Dawn
    { hour: 6.1, sky: 0xf7be68, sunColor: 0xfff3cc, sunInt: 1.85, ambColor: 0xffdf99, ambInt: 0.62, fireInt: 3.8, petalTint: 0xfff0db }, // Peak Radiant Golden Sunrise
    { hour: 7.0, sky: 0xf6d68e, sunColor: 0xfff8e0, sunInt: 1.65, ambColor: 0xfff0d0, ambInt: 0.55, fireInt: 2.8, petalTint: 0xffffff }, // Morning Golden Hour
    { hour: 8.0, sky: 0xb4def8, sunColor: 0xfff6ea, sunInt: 1.52, ambColor: 0xf0f7ff, ambInt: 0.48, fireInt: 2.2, petalTint: 0xffffff }, // Morning Sky Transition
    { hour: 9.0, sky: 0x90caf9, sunColor: 0xfff4e8, sunInt: 1.48, ambColor: 0xffffff, ambInt: 0.45, fireInt: 1.8, petalTint: 0xffffff }, // Bright Morning Blue
    { hour: 12.0, sky: 0x87ceeb, sunColor: 0xfff4e5, sunInt: 1.45, ambColor: 0xffffff, ambInt: 0.45, fireInt: 1.5, petalTint: 0xffffff }, // Bright Midday
    { hour: 16.5, sky: 0x87ceeb, sunColor: 0xffeedd, sunInt: 1.40, ambColor: 0xffffff, ambInt: 0.42, fireInt: 2.0, petalTint: 0xffffff }, // Late Afternoon
    { hour: 17.2, sky: 0xf5cf8a, sunColor: 0xfff0cc, sunInt: 1.55, ambColor: 0xffe6be, ambInt: 0.50, fireInt: 2.6, petalTint: 0xffffff }, // Golden Hour Start
    { hour: 17.7, sky: 0xf0a04b, sunColor: 0xffd17a, sunInt: 1.50, ambColor: 0xf0b875, ambInt: 0.48, fireInt: 4.0, petalTint: 0xffeed6 }, // Golden Horizon Sunset (matches sunrise)
    { hour: 18.2, sky: 0x8a6258, sunColor: 0xd4a07a, sunInt: 0.85, ambColor: 0x6e5250, ambInt: 0.32, fireInt: 5.0, petalTint: 0xd0b4ba }, // Dusky Slate Sunset Afterglow (no neon pink!)
    { hour: 19.0, sky: 0x252438, sunColor: 0x8892b0, sunInt: 0.35, ambColor: 0x1c1e2e, ambInt: 0.18, fireInt: 6.0, petalTint: 0x584458 }, // Deep Dusk Slate (no electric purple!)
    { hour: 20.5, sky: 0x0e1424, sunColor: 0x90b4ce, sunInt: 0.20, ambColor: 0x141d30, ambInt: 0.12, fireInt: 6.6, petalTint: 0x402534 }, // Nightfall
    { hour: 24.0, sky: 0x060913, sunColor: 0x90b4ce, sunInt: 0.18, ambColor: 0x0f182b, ambInt: 0.10, fireInt: 7.0, petalTint: 0x382230 }  // Midnight Wrap
];

function getAtmosphereState(hourFraction) {
    const h = ((hourFraction % 24) + 24) % 24;
    let k0 = ATMOSPHERE_TIMELINE[0];
    let k1 = ATMOSPHERE_TIMELINE[ATMOSPHERE_TIMELINE.length - 1];

    for (let i = 0; i < ATMOSPHERE_TIMELINE.length - 1; i++) {
        if (h >= ATMOSPHERE_TIMELINE[i].hour && h <= ATMOSPHERE_TIMELINE[i + 1].hour) {
            k0 = ATMOSPHERE_TIMELINE[i];
            k1 = ATMOSPHERE_TIMELINE[i + 1];
            break;
        }
    }

    const span = k1.hour - k0.hour;
    const factor = span > 0 ? (h - k0.hour) / span : 0;
    const ease = (1 - Math.cos(factor * Math.PI)) / 2;

    return {
        skyColor: new THREE.Color(k0.sky).lerp(new THREE.Color(k1.sky), ease),
        sunColor: new THREE.Color(k0.sunColor).lerp(new THREE.Color(k1.sunColor), ease),
        sunIntensity: k0.sunInt + (k1.sunInt - k0.sunInt) * ease,
        ambientColor: new THREE.Color(k0.ambColor).lerp(new THREE.Color(k1.ambColor), ease),
        ambientIntensity: k0.ambInt + (k1.ambInt - k0.ambInt) * ease,
        campfireIntensity: k0.fireInt + (k1.fireInt - k0.fireInt) * ease,
        petalTint: new THREE.Color(k0.petalTint).lerp(new THREE.Color(k1.petalTint), ease)
    };
}

export function applyAtmosphereImmediate(hourFraction) {
    const atmosphere = getAtmosphereState(hourFraction);

    if (sceneRef) {
        sceneRef.background.copy(atmosphere.skyColor);
        if (sceneRef.fog) sceneRef.fog.color.copy(atmosphere.skyColor);
        updateFogAtmosphere(atmosphere.skyColor);
        updateFogTimeOfDay(hourFraction);
    }
    if (sunLightRef) {
        sunLightRef.color.copy(atmosphere.sunColor);
        sunLightRef.intensity = atmosphere.sunIntensity;
    }
    if (ambientLightRef) {
        ambientLightRef.color.copy(atmosphere.ambientColor);
        ambientLightRef.intensity = atmosphere.ambientIntensity;
    }
    baseCampfireIntensity = atmosphere.campfireIntensity;
    setPetalsTintImmediate(atmosphere.petalTint);
    setCelestialAngleImmediate(hourFraction);
    if (sunLightRef) {
        getSunWorldPosition(sunLightRef.position);
        updateCloudsAtmosphere(sunLightRef.position, atmosphere);
    }
}

let baseCampfireIntensity = 1.2;



export async function initScene() {
    const canvas = document.getElementById('webGPU-canvas');

    // ==========================================
    // 1. 🌌 SCENE & FOG
    // ==========================================
    const scene = new THREE.Scene();
    sceneRef = scene;

    scene.background = new THREE.Color(0x87ceeb); // Minecraft Sky Blue
    initAcuteFog(scene);

    // ==========================================
    // 2. 🎥 CAMERA (First-Person Eyes)
    // ==========================================
    const camera = new THREE.PerspectiveCamera(
        80.0,
        window.innerWidth / window.innerHeight,
        0.1,
        4000
    );
    camera.position.set(-1.35, 1.98, -3.40); // Exact calibrated position
    camera.lookAt(9.79, 1.23, -4.23);       // Look towards calibrated horizon target


    // ==========================================
    // 3. 🎨 WEBGPU RENDERER
    // ==========================================
    const renderer = new THREE.WebGPURenderer({
        canvas: canvas,
        antialias: true
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0));
    await renderer.init();
    rendererRef = renderer;

    // ✨ Choice 2: Hardware TSL Bloom RenderPipeline
    try {
        renderPipeline = new THREE.RenderPipeline(renderer);
        const scenePass = pass(scene, camera);
        const scenePassColor = scenePass.getTextureNode('output');
        // Gentle bloom with smooth radius: strength = 0.55, radius = 0.40, threshold = 0.68
        const bloomPass = bloom(scenePassColor, 0.55, 0.40, 0.68);
        renderPipeline.outputNode = scenePassColor.add(bloomPass);
        console.log('✨ TSL Hardware Bloom RenderPipeline initialized');
    } catch (e) {
        console.warn('TSL RenderPipeline setup notice (fallback active):', e);
        renderPipeline = null;
    }

    setShaderMode(currentShaderMode);

    // ⏱️ Temporary Top-Right FPS Meter
    const stats = new Stats();
    stats.dom.style.left = 'auto';
    stats.dom.style.right = '16px';
    stats.dom.style.top = '16px';
    stats.dom.style.zIndex = '9999';
    stats.dom.style.position = 'fixed';
    document.body.appendChild(stats.dom);

    // ==========================================
    // 4. ☀️ LIGHTING
    // ==========================================
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);
    ambientLightRef = ambientLight;



    const sunLight = new THREE.DirectionalLight(0xfff4e5, 1.4);
    sunLightRef = sunLight;
    sunLight.position.set(10, 20, 10);
    scene.add(sunLight);

    // (5x5 Greybox blocks replaced with real 3D Minecraft Mountain Landscape GLB)

    // 🔥 Warm Amber Firelight (Primary Core Flame)
    const campfireLight = new THREE.PointLight(0xff7722, 5.5, 26, 1.3);
    campfireLightRef = campfireLight;
    campfireLight.position.set(2.0, 0.95, 0.43); // Sits right in the flame
    scene.add(campfireLight);

    // 🌟 Campfire Ambient Bounce & Wide Campsite Illumination
    const campfireGlow = new THREE.PointLight(0xffaa44, 2.2, 28, 1.0);
    campfireGlowRef = campfireGlow;
    campfireGlow.position.set(2.0, 1.45, 0.43); // Sits slightly higher to illuminate campsite and tree canopy
    scene.add(campfireGlow);

    // 🌸 Initialize Sakura Petal Particle Emitter
    const petalsGroup = initSakuraPetals(scene);

    // ☀️ Initialize Celestial Sun & Moon Orbit
    initCelestial(scene);

    // 🌌 Initialize Aurora Borealis & Shooting Star System
    initAurora(scene);

    // ☁️ Initialize BSL Cloud System with CLOUD_REVEAL
    initClouds(scene);

    // 🌧️ Initialize Minecraft Weather FX (Rain, Thunderstorm, Snow, Splashes, Lightning)
    initWeatherFx(scene);




    // ==========================================
    // 6. 🧤 FIRST-PERSON CAMERA RIG
    // ==========================================
    scene.add(camera);

    // ==========================================
    // 7. 🎮 CONTROLS & HOTKEYS
    // ==========================================


    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(9.79, 1.23, -4.23);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI; // Full free rotation
    controls.saveState();

    function logCameraCoords() {
        const radToDeg = (rad) => (rad * (180 / Math.PI)).toFixed(1);
        console.log(
            `\n================= 📸 CAMERA & ANGLES =================\n` +
            `// 📍 1. Position & Target (Orbit / LookAt):\n` +
            `camera.position.set(${camera.position.x.toFixed(2)}, ${camera.position.y.toFixed(2)}, ${camera.position.z.toFixed(2)});\n` +
            `controls.target.set(${controls.target.x.toFixed(2)}, ${controls.target.y.toFixed(2)}, ${controls.target.z.toFixed(2)});\n` +
            `\n// 🔄 2. Exact Rotation Angles (Euler):\n` +
            `camera.rotation.set(${camera.rotation.x.toFixed(3)}, ${camera.rotation.y.toFixed(3)}, ${camera.rotation.z.toFixed(3)});\n` +
            `// (In Degrees -> Pitch: ${radToDeg(camera.rotation.x)}°, Yaw: ${radToDeg(camera.rotation.y)}°, Roll: ${radToDeg(camera.rotation.z)}°)\n` +
            `\n// 🔍 3. Field of View:\n` +
            `camera.fov = ${camera.fov.toFixed(1)};\n` +
            `======================================================\n`
        );
    }

    // Auto-log to console whenever the user finishes moving / rotating the camera
    controls.addEventListener('end', logCameraCoords);

    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        if (key === 'r') {
            camera.position.set(-0.36, 1.72, -3.39);
            controls.target.set(9.94, 1.03, -3.66);
            controls.reset();
            logCameraCoords();
        }
        if (key === 'c') {
            logCameraCoords();
        }
        if (key === 'a') controls.autoRotate = !controls.autoRotate;
    });

    // ==========================================
    // 8. 🔄 RENDER LOOP & RESIZE
    // ==========================================


    let lastTime = performance.now();


    renderer.setAnimationLoop((time) => {
        const now = time || performance.now();
        const delta = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

        // 🎬 If we are traveling to a new city time:
        if (isTransitioning) {
            // Advance progress from 0.0 to 1.0 over 2.5 seconds
            transitionProgress += delta / TRANSITION_DURATION;

            if (transitionProgress >= 1.0) {
                transitionProgress = 1.0;
                isTransitioning = false; // We arrived!
                currentSimulatedHour = ((targetHourFraction % 24) + 24) % 24;
            }

            // 🌊 Smooth Sine Wave Easing (Ease In - Ease Out)
            const ease = (1 - Math.cos(transitionProgress * Math.PI)) / 2;

            // ⏰ Smooth continuous forward simulated hour during transition
            const animHour = startHourFraction + (targetHourFraction - startHourFraction) * ease;
            const hourOfDay = ((animHour % 24) + 24) % 24;
            currentSimulatedHour = hourOfDay;

            // Smoothly interpolate clock angles from start to target
            currentMinuteAngle = startMinuteAngle + (targetMinuteAngle - startMinuteAngle) * ease;
            currentHourAngle = startHourAngle + (targetHourAngle - startHourAngle) * ease;

            if (activeMinuteHand) activeMinuteHand.rotation.z = currentMinuteAngle;
            if (activeHourHand) activeHourHand.rotation.z = currentHourAngle;

            // ☀️ Orbit Celestial Sun and Moon with smooth sine wave easing!
            updateCelestialTransition(ease);

            // 🌅 Evaluate diurnal atmosphere at the exact eased hour for continuous lighting
            const atmosphere = getAtmosphereState(hourOfDay);

            if (sceneRef) {
                sceneRef.background.copy(atmosphere.skyColor);
                if (sceneRef.fog) sceneRef.fog.color.copy(atmosphere.skyColor);
                updateFogAtmosphere(atmosphere.skyColor);
                updateFogTimeOfDay(hourOfDay);
            }

            if (sunLightRef) {
                sunLightRef.color.copy(atmosphere.sunColor);
                sunLightRef.intensity = atmosphere.sunIntensity;
                getSunWorldPosition(sunLightRef.position);
                updateCloudsAtmosphere(sunLightRef.position, atmosphere);
            }

            if (ambientLightRef) {
                ambientLightRef.color.copy(atmosphere.ambientColor);
                ambientLightRef.intensity = atmosphere.ambientIntensity;
            }

            baseCampfireIntensity = atmosphere.campfireIntensity;
            setPetalsTintImmediate(atmosphere.petalTint);

            notifyTimeListeners(hourOfDay, timeSpeedMultiplier, isTimePaused);
        } else {
            // ⏰ Continuous simulated time progression!
            if (!isTimePaused) {
                currentSimulatedHour = (currentSimulatedHour + (delta * timeSpeedMultiplier) / 3600) % 24;
            }

            // Update clock hands based on continuous simulated hour
            currentMinuteAngle = ((currentSimulatedHour % 1) * 60 / 60) * Math.PI * 2;
            currentHourAngle = ((currentSimulatedHour % 12) / 12) * Math.PI * 2;
            if (activeMinuteHand) activeMinuteHand.rotation.z = currentMinuteAngle;
            if (activeHourHand) activeHourHand.rotation.z = currentHourAngle;

            // Apply atmosphere, sky, sun, moon and petals continuously
            applyAtmosphereImmediate(currentSimulatedHour);

            notifyTimeListeners(currentSimulatedHour, timeSpeedMultiplier, isTimePaused);
        }


        const timeSec = (time || performance.now()) / 1000;

        // 🔥 Organic Multi-Harmonic Firelight Flicker
        if (campfireLightRef) {
            const flicker = Math.sin(timeSec * 13) * 0.45 + Math.sin(timeSec * 29) * 0.28 + (Math.random() - 0.5) * 0.20;
            campfireLightRef.intensity = Math.max(0.6, baseCampfireIntensity + flicker);
            if (campfireGlowRef) {
                campfireGlowRef.intensity = Math.max(0.3, (baseCampfireIntensity * 0.35) + flicker * 0.22);
            }
        }

        // 🌸 Update Falling Sakura Petals
        updateSakuraPetals(delta, timeSec);

        // 🔥 Update Campfire & Smoke
        updateCampfire(delta, camera.position);

        // ☁️ Update 3D Blocky Clouds (Wind drift & Sun parting)
        updateClouds(delta, camera.position, sunLightRef ? sunLightRef.position : null);

        // 🌧️ Update Dynamic Minecraft Weather FX (Precipitation, Splashes, Lightning, Overcast)
        updateWeatherFx(delta, camera, sceneRef ? sceneRef.background : null, sunLightRef, ambientLightRef);

        // ❄️ Procedural Snow Accumulation & Campfire Melt Loop
        const snowIntensity = getSnowIntensity();
        if (snowIntensity > 0.05) {
            // Snow is actively falling: gradually blanket mountain and trees (~18-20s to full coat)
            currentSnowAccumulation = Math.min(1.0, currentSnowAccumulation + delta * 0.055 * snowIntensity);
        } else {
            // Weather is clear/rain/etc: snow slowly melts away (~25s)
            currentSnowAccumulation = Math.max(0.0, currentSnowAccumulation - delta * 0.038);
        }
        snowAccumulationUniform.value = currentSnowAccumulation;

        // 🌌 Update Dynamic Aurora Borealis & Shooting Stars (Night & Weather modulation)
        updateAurora(delta, currentSimulatedHour, getWeatherCondition());

        // 🧤 Update Steve's First-Person Hands & Held Clock + Torch Equip System
        updateFirstPersonHands(delta, camera, currentSimulatedHour, getWeatherCondition());

        controls.update();
        if (currentShaderMode === 'bloom' && renderPipeline) {
            try {
                renderPipeline.render();
            } catch (err) {
                renderer.render(scene, camera);
            }
        } else {
            renderer.render(scene, camera);
        }
        stats.update();
    });



    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    rendererRef = renderer;

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/');
    dracoLoader.setDecoderConfig({ type: 'wasm' });
    const workerLimit = Math.max(2, Math.min(navigator.hardwareConcurrency || 4, 8));
    dracoLoader.setWorkerLimit(workerLimit);
    dracoLoader.preload();
    console.log(`⚡ DRACOLoader initialized with ${workerLimit} multi-threaded WASM workers.`);

    const ModelLoader = new GLTFLoader();
    ModelLoader.setDRACOLoader(dracoLoader);
    ModelLoaderRef = ModelLoader;

    // Load initial tier (defaults to 'low' for instant 60fps, user can switch to medium/ultra)
    const initialTier = localStorage.getItem('mc_render_tier') || 'low';
    await switchLandscapeTier(initialTier);


    try {
        const gltf = await ModelLoader.loadAsync('/3D models/MinecraftClock NEW .gltf');

        const clockModel = gltf.scene;


        console.log(`Model added successfully`, clockModel);
        clockModel.traverse((child) => {
            if (child.isMesh && child.material) {
                const mats = Array.isArray(child.material) ? child.material : [child.material];
                mats.forEach(mat => {
                    mat.fog = false;
                    if (mat.map) {
                        mat.map.magFilter = THREE.NearestFilter;
                        mat.map.minFilter = THREE.NearestFilter;
                        mat.map.generateMipmaps = false;
                        mat.map.needsUpdate = true;
                    }
                });
            }
        });

        const minuteHand = clockModel.getObjectByProperty('name', "minute_hand");
        const hourHand = clockModel.getObjectByProperty('name', "hour_hand");
        console.log(`minute hand is found`, minuteHand);
        console.log(`hour hand is found`, hourHand);

        // 🧤 Initialize Steve's authentic first-person arms holding the clock & torch system
        const handsRig = await initFirstPersonHands(camera, scene, clockModel, ModelLoaderRef);

        // 🎯 Dual Transform Gizmos: One for Clock, One for 3D Torch!
        const clockGizmo = new TransformControls(camera, renderer.domElement);
        const torchGizmo = new TransformControls(camera, renderer.domElement);

        scene.add(clockGizmo.getHelper ? clockGizmo.getHelper() : clockGizmo);
        scene.add(torchGizmo.getHelper ? torchGizmo.getHelper() : torchGizmo);

        if (handsRig.clockHolder) {
            clockGizmo.attach(handsRig.clockHolder);
            clockGizmo.setMode('translate');
        }
        if (handsRig.torchHolder) {
            torchGizmo.attach(handsRig.torchHolder);
            torchGizmo.setMode('translate');
        }
        setGizmoActive(true);

        // Prevent dragging conflicts between the two gizmos & OrbitControls
        clockGizmo.addEventListener('dragging-changed', (e) => {
            controls.enabled = !e.value;
            torchGizmo.enabled = !e.value;
        });

        torchGizmo.addEventListener('dragging-changed', (e) => {
            controls.enabled = !e.value;
            clockGizmo.enabled = !e.value;
        });

        const formatTransform = (name, obj) => {
            if (!obj) return '';
            return `🎯 TRANSFORM [${name}]:\n` +
                `pos: (${obj.position.x.toFixed(3)}, ${obj.position.y.toFixed(3)}, ${obj.position.z.toFixed(3)})\n` +
                `rot: (${obj.rotation.x.toFixed(3)}, ${obj.rotation.y.toFixed(3)}, ${obj.rotation.z.toFixed(3)})\n` +
                `scale: (${obj.scale.x.toFixed(3)}, ${obj.scale.y.toFixed(3)}, ${obj.scale.z.toFixed(3)})`;
        };

        const updateHUD = () => {
            if (handsRig.clockHolder) {
                const el = document.getElementById('gizmo-clock-vals');
                if (el) {
                    el.innerText = `pos: (${handsRig.clockHolder.position.x.toFixed(3)}, ${handsRig.clockHolder.position.y.toFixed(3)}, ${handsRig.clockHolder.position.z.toFixed(3)}) | rot: (${handsRig.clockHolder.rotation.x.toFixed(3)}, ${handsRig.clockHolder.rotation.y.toFixed(3)}, ${handsRig.clockHolder.rotation.z.toFixed(3)})`;
                }
            }
            if (handsRig.torchHolder) {
                const el = document.getElementById('gizmo-torch-vals');
                if (el) {
                    el.innerText = `pos: (${handsRig.torchHolder.position.x.toFixed(3)}, ${handsRig.torchHolder.position.y.toFixed(3)}, ${handsRig.torchHolder.position.z.toFixed(3)}) | rot: (${handsRig.torchHolder.rotation.x.toFixed(3)}, ${handsRig.torchHolder.rotation.y.toFixed(3)}, ${handsRig.torchHolder.rotation.z.toFixed(3)})`;
                }
            }
        };

        clockGizmo.addEventListener('objectChange', () => {
            console.log(formatTransform('HeldClockHolder', handsRig.clockHolder));
            updateHUD();
        });

        torchGizmo.addEventListener('objectChange', () => {
            console.log(formatTransform('TorchHolder', handsRig.torchHolder));
            updateHUD();
        });

        // 🎨 Floating Minecraft-Style Calibration Toolbar
        function createCalibrationHUD() {
            if (document.getElementById('gizmo-calibration-panel')) return;

            const panel = document.createElement('div');
            panel.id = 'gizmo-calibration-panel';
            panel.style.cssText = `
                position: fixed;
                bottom: 22px;
                left: 50%;
                transform: translateX(-50%);
                z-index: 9999;
                background: rgba(20, 18, 28, 0.94);
                border: 2px solid #5a4838;
                border-radius: 8px;
                padding: 10px 18px;
                box-shadow: 0 10px 30px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.12);
                color: #e2e2e2;
                font-family: 'Minecraft', monospace, sans-serif;
                font-size: 11px;
                display: flex;
                flex-direction: column;
                gap: 8px;
                backdrop-filter: blur(10px);
                user-select: none;
                min-width: 480px;
            `;

            panel.innerHTML = `
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid rgba(255,255,255,0.12); padding-bottom: 6px;">
                    <span style="font-weight: bold; color: #ffaa00; font-size: 12px; letter-spacing: 0.5px;">🎯 GIZMO CALIBRATION (Clock & 3D Torch)</span>
                    <div style="display: flex; gap: 6px;">
                        <button id="btn-mode-trans" style="cursor: pointer; padding: 4px 10px; background: #2f855a; color: #fff; border: 1px solid #48bb78; border-radius: 4px; font-size: 10px; font-weight: bold;">✥ Move (T)</button>
                        <button id="btn-mode-rot" style="cursor: pointer; padding: 4px 10px; background: #2d3748; color: #cbd5e0; border: 1px solid #4a5568; border-radius: 4px; font-size: 10px;">↻ Rotate (E)</button>
                        <button id="btn-mode-scale" style="cursor: pointer; padding: 4px 10px; background: #2d3748; color: #cbd5e0; border: 1px solid #4a5568; border-radius: 4px; font-size: 10px;">⤢ Scale (S)</button>
                    </div>
                </div>
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px;">
                    <div style="display: flex; flex-direction: column;">
                        <span style="color: #ffd700; font-weight: bold;">⏰ Held Clock:</span>
                        <span id="gizmo-clock-vals" style="color: #cbd5e0; font-family: monospace; font-size: 10px;">pos: (...) | rot: (...)</span>
                    </div>
                    <button id="btn-copy-clock" style="cursor: pointer; padding: 4px 12px; background: #744210; color: #feebc8; border: 1px solid #dd6b20; border-radius: 4px; font-size: 10px; font-weight: bold;">📋 Copy Clock</button>
                </div>
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px;">
                    <div style="display: flex; flex-direction: column;">
                        <span style="color: #f6ad55; font-weight: bold;">🕯️ 3D Torch:</span>
                        <span id="gizmo-torch-vals" style="color: #cbd5e0; font-family: monospace; font-size: 10px;">pos: (...) | rot: (...)</span>
                    </div>
                    <button id="btn-copy-torch" style="cursor: pointer; padding: 4px 12px; background: #7b341e; color: #feebc8; border: 1px solid #ed8936; border-radius: 4px; font-size: 10px; font-weight: bold;">📋 Copy Torch</button>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.12);">
                    <div style="display: flex; gap: 6px;">
                        <button id="btn-toggle-clock-gizmo" style="cursor: pointer; padding: 3px 8px; background: #2b6cb0; color: #fff; border: 1px solid #4299e1; border-radius: 3px; font-size: 10px;">[1] Clock</button>
                        <button id="btn-toggle-torch-gizmo" style="cursor: pointer; padding: 3px 8px; background: #c53030; color: #fff; border: 1px solid #f56565; border-radius: 3px; font-size: 10px;">[2] Torch</button>
                        <button id="btn-toggle-both-gizmo" style="cursor: pointer; padding: 3px 8px; background: #4a5568; color: #fff; border: 1px solid #718096; border-radius: 3px; font-size: 10px; font-weight: bold;">[3] Both</button>
                    </div>
                    <button id="btn-copy-both" style="cursor: pointer; padding: 4px 14px; background: #22543d; color: #9ae6b4; font-weight: bold; border: 1px solid #48bb78; border-radius: 4px; font-size: 11px;">📋 Copy Both</button>
                </div>
            `;

            document.body.appendChild(panel);

            const setMode = (mode) => {
                clockGizmo.setMode(mode);
                torchGizmo.setMode(mode);
                document.getElementById('btn-mode-trans').style.background = mode === 'translate' ? '#2f855a' : '#2d3748';
                document.getElementById('btn-mode-rot').style.background = mode === 'rotate' ? '#2f855a' : '#2d3748';
                document.getElementById('btn-mode-scale').style.background = mode === 'scale' ? '#2f855a' : '#2d3748';
            };

            document.getElementById('btn-mode-trans').onclick = () => setMode('translate');
            document.getElementById('btn-mode-rot').onclick = () => setMode('rotate');
            document.getElementById('btn-mode-scale').onclick = () => setMode('scale');

            document.getElementById('btn-copy-clock').onclick = () => {
                const text = formatTransform('HeldClockHolder', handsRig.clockHolder);
                navigator.clipboard.writeText(text);
                console.log('%c📋 Copied Clock Transform:\n' + text, 'color:#ffd700;font-weight:bold;');
            };

            document.getElementById('btn-copy-torch').onclick = () => {
                const text = formatTransform('TorchHolder', handsRig.torchHolder);
                navigator.clipboard.writeText(text);
                console.log('%c📋 Copied Torch Transform:\n' + text, 'color:#ff7733;font-weight:bold;');
            };

            document.getElementById('btn-copy-both').onclick = () => {
                const text = formatTransform('HeldClockHolder', handsRig.clockHolder) + '\n\n' + formatTransform('TorchHolder', handsRig.torchHolder);
                navigator.clipboard.writeText(text);
                console.log('%c📋 Copied Both Transforms:\n' + text, 'color:#55ff55;font-weight:bold;');
            };

            document.getElementById('btn-toggle-clock-gizmo').onclick = () => {
                clockGizmo.visible = true;
                clockGizmo.enabled = true;
                torchGizmo.visible = false;
                torchGizmo.enabled = false;
            };

            document.getElementById('btn-toggle-torch-gizmo').onclick = () => {
                clockGizmo.visible = false;
                clockGizmo.enabled = false;
                torchGizmo.visible = true;
                torchGizmo.enabled = true;
            };

            document.getElementById('btn-toggle-both-gizmo').onclick = () => {
                clockGizmo.visible = true;
                clockGizmo.enabled = true;
                torchGizmo.visible = true;
                torchGizmo.enabled = true;
            };

            updateHUD();
        }

        createCalibrationHUD();

        window.addEventListener('keydown', (e) => {
            const key = e.key.toLowerCase();
            // Transform Mode hotkeys
            if (key === 't') {
                clockGizmo.setMode('translate');
                torchGizmo.setMode('translate');
                const btnT = document.getElementById('btn-mode-trans');
                if (btnT) btnT.click();
            }
            if (key === 'e' || key === 'r') {
                clockGizmo.setMode('rotate');
                torchGizmo.setMode('rotate');
                const btnR = document.getElementById('btn-mode-rot');
                if (btnR) btnR.click();
            }
            if (key === 's') {
                clockGizmo.setMode('scale');
                torchGizmo.setMode('scale');
                const btnS = document.getElementById('btn-mode-scale');
                if (btnS) btnS.click();
            }

            // Quick Limb Selection Hotkeys for Posing:
            if (key === '1') {
                clockGizmo.visible = true;
                clockGizmo.enabled = true;
                torchGizmo.visible = false;
                torchGizmo.enabled = false;
                setGizmoActive(true);
                console.log('🎯 Clock Gizmo active. (T=Move, E=Rotate, S=Scale)');
            } else if (key === '2') {
                clockGizmo.visible = false;
                clockGizmo.enabled = false;
                torchGizmo.visible = true;
                torchGizmo.enabled = true;
                setGizmoActive(true);
                console.log('🎯 Torch Gizmo active. (T=Move, E=Rotate, S=Scale)');
            } else if (key === '3') {
                clockGizmo.visible = true;
                clockGizmo.enabled = true;
                torchGizmo.visible = true;
                torchGizmo.enabled = true;
                setGizmoActive(true);
                console.log('🎯 Both Clock & Torch Gizmos active.');
            } else if (key === '4') {
                clockGizmo.attach(handsRig.armsGroup);
                clockGizmo.visible = true;
                clockGizmo.enabled = true;
                torchGizmo.visible = false;
                torchGizmo.enabled = false;
                setGizmoActive(true);
                console.log('🎯 Gizmo attached to [ArmsGroup].');
            } else if (key === '6') {
                const newPose = toggleEquipMode();
                console.log(`🧤 Toggled Equip Pose to [${newPose.toUpperCase()}]`);
                setTimeout(updateHUD, 400);
            } else if (key === '0' || key === 'escape') {
                clockGizmo.visible = false;
                clockGizmo.enabled = false;
                torchGizmo.visible = false;
                torchGizmo.enabled = false;
                setGizmoActive(false);
                const hud = document.getElementById('gizmo-calibration-panel');
                if (hud) hud.style.display = hud.style.display === 'none' ? 'flex' : 'none';
                console.log('🎯 Gizmos toggled/detached. Idle breathing sway resumed.');
            }
        });

        activeMinuteHand = minuteHand;
        activeHourHand = hourHand;


    } catch (error) {
        console.error(`failed to add the model`, error);
    }



}

export function setClockTimeTo(hours, minutes) {

    // 🛑 If time is already the exact same, do nothing!
    if (lastSetHours === hours && lastSetMinutes === minutes) {
        return;
    }
    lastSetHours = hours;
    lastSetMinutes = minutes;

    // 1. Where should the hands point on a clock? (Between 0 and 2 * PI)
    // Minute: (minutes / 60) * 360°
    const desiredMinuteAngle = (minutes / 60) * Math.PI * 2;

    // Hour: ((hours % 12 + minutes / 60) / 12) * 360°
    const desiredHourAngle = (((hours % 12) + (minutes / 60)) / 12) * Math.PI * 2;

    // 2. FORWARD-ONLY MATH (Never go backwards!)
    // How far ahead is the target minute?
    let minuteDiff = (desiredMinuteAngle - (currentMinuteAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // Add 2 extra full spins (2 * Math.PI * 2) for a dramatic timelapse!
    targetMinuteAngle = currentMinuteAngle + minuteDiff + (Math.PI * 4);

    // How far ahead is the target hour?
    let hourDiff = (desiredHourAngle - (currentHourAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // The hour hand spins along with the minutes
    targetHourAngle = currentHourAngle + hourDiff + (Math.PI * 2);

    // 3. Save starting points and calculate forward-only target hour for seamless sinewave transition
    startMinuteAngle = currentMinuteAngle;
    startHourAngle = currentHourAngle;
    startHourFraction = currentSimulatedHour;

    const targetHourOfDay = ((hours + (minutes / 60)) % 24 + 24) % 24;
    const currentHourOfDay = ((currentSimulatedHour % 24) + 24) % 24;
    let hourForwardDiff = (targetHourOfDay - currentHourOfDay + 24) % 24;
    if (hourForwardDiff < 0.001) hourForwardDiff = 0.0;

    targetHourFraction = startHourFraction + hourForwardDiff;
    transitionProgress = 0.0; // Reset progress to 0%
    isTransitioning = true;

    // ☀️ Update Celestial Sun & Moon Target Orbit Angle using forward-only difference
    setCelestialTargetAngle(startHourFraction, targetHourFraction);
}

// 🎨 Configure crisp Minecraft materials & alpha cutout
function applyMinecraftMaterials(landscapeModel) {
    landscapeModel.traverse((child) => {
        const childName = (child.name || '').toLowerCase();

        if (childName.includes('leaf_litter')) {
            child.visible = false;
            return;
        }

        if (child.isMesh) {
            child.frustumCulled = true;
            child.matrixAutoUpdate = false;
            child.updateMatrix();

            if (child.geometry) {
                if (!child.geometry.boundingSphere) child.geometry.computeBoundingSphere();
                if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
            }

            if (child.material) {
                const mats = Array.isArray(child.material) ? child.material : [child.material];
                mats.forEach((mat) => {
                    const matName = (mat.name || '').toLowerCase();
                    const combined = childName + ' ' + matName;

                    if (mat.map) {
                        mat.map.generateMipmaps = true;
                        mat.map.magFilter = THREE.NearestFilter;
                        mat.map.minFilter = THREE.NearestMipmapLinearFilter;
                        mat.map.needsUpdate = true;
                    }

                    const isCherryLeaves = (combined.includes('cherry_leaves') || combined.includes('pink_petals'))
                        && !combined.includes('log') && !combined.includes('wood') && !combined.includes('plank') && !combined.includes('stem');

                    const isOtherLeaves = !isCherryLeaves && combined.includes('leaves')
                        && !combined.includes('log') && !combined.includes('wood') && !combined.includes('plank');

                    const isCutoutPlant = (
                        combined.includes('short_grass') ||
                        combined.includes('tall_grass') ||
                        combined.includes('flower') ||
                        combined.includes('dandelion') ||
                        combined.includes('poppy') ||
                        combined.includes('fern') ||
                        combined.includes('bush') ||
                        combined.includes('foliage') ||
                        combined.includes('wildflower')
                    ) && !combined.includes('block') && !combined.includes('dirt');

                    if (combined.includes('water')) {
                        mat.transparent = true;
                        mat.opacity = 0.88;
                        mat.depthWrite = true;
                        mat.side = THREE.DoubleSide;
                        mat.roughness = 0.15;
                        mat.metalness = 0.1;
                        mat.needsUpdate = true;
                    } else if (isCherryLeaves) {
                        // 🍃 Campsite Cherry Blossom Leaves wave in the wind
                        mat.transparent = false;
                        mat.alphaTest = 0.5;
                        mat.depthWrite = true;
                        mat.depthTest = true;
                        mat.side = THREE.DoubleSide;
                        mat.positionNode = positionLocal.add(bslWavyFoliage(positionWorld, float(1.0)));
                        createSnowBlendedMaterial(mat);
                        mat.needsUpdate = true;
                    } else if (isOtherLeaves) {
                        // 🌲 Distant landscape tree leaves (static alpha-tested cutout, 0 CPU sort overhead)
                        mat.transparent = false;
                        mat.alphaTest = 0.5;
                        mat.depthWrite = true;
                        mat.depthTest = true;
                        mat.side = THREE.FrontSide;
                        mat.positionNode = null;
                        createSnowBlendedMaterial(mat);
                        mat.needsUpdate = true;
                    } else if (isCutoutPlant) {
                        // 🌾 Static cutout foliage (cross-quad flowers, ferns, shrubs) - unaffected by snow
                        mat.transparent = false;
                        mat.alphaTest = 0.5;
                        mat.depthWrite = true;
                        mat.depthTest = true;
                        mat.side = THREE.DoubleSide;
                        mat.positionNode = null;
                        mat.colorNode = null;
                        mat.needsUpdate = true;
                    } else {
                        // 🧱 Solid blocks (Logs, Wood, Trunks, Stone, Dirt, Planks) - authentic Minecraft textures, completely untouched by snow
                        mat.transparent = false;
                        mat.depthWrite = true;
                        mat.depthTest = true;
                        mat.side = THREE.FrontSide;
                        mat.positionNode = null;
                        mat.colorNode = null;
                        mat.needsUpdate = true;
                    }

                    if (combined.includes('fire') && !combined.includes('bush')) {
                        mat.visible = false;
                        mat.needsUpdate = true;
                    }
                });
            }
        }
    });
}

// ⚙️ Graphics & Render Distance Quality Switcher
let currentLandscapeModel = null;
let rendererRef = null;
let ModelLoaderRef = null;

export async function switchLandscapeTier(tier) {
    if (!sceneRef || !ModelLoaderRef) return;
    localStorage.setItem('mc_render_tier', tier);

    let modelPath = '/3D models/mountain_landscape_low.glb';
    if (tier === 'medium') {
        modelPath = '/3D models/mountain_landscape.glb';
    } else if (tier === 'ultra') {
        modelPath = '/3D models/mountain_landscape_ultra.glb';
    }

    if (rendererRef) {
        rendererRef.setPixelRatio(Math.min(window.devicePixelRatio, 1.0));
    }

    console.log(`Loading graphics tier "${tier}" from ${modelPath}...`);

    try {
        const gltf = await ModelLoaderRef.loadAsync(modelPath);
        const newModel = gltf.scene;
        newModel.position.set(960.5, -76.0, 74.0);

        applyMinecraftMaterials(newModel);

        if (currentLandscapeModel) {
            sceneRef.remove(currentLandscapeModel);
            currentLandscapeModel.traverse((c) => {
                if (c.geometry) c.geometry.dispose();
                if (c.material) {
                    const mats = Array.isArray(c.material) ? c.material : [c.material];
                    mats.forEach((m) => {
                        if (m.map) m.map.dispose();
                        m.dispose();
                    });
                }
            });
        }

        currentLandscapeModel = newModel;
        sceneRef.add(newModel);

        // Update fog tier ONLY after the new model is loaded and visible!
        setFogTier(tier);

        // Spawn our custom dynamic campfire
        const cfCenter = new THREE.Vector3(2.0, 0.05, 0.43);

        const group = initCampfire(sceneRef, cfCenter);
        // Scale it up slightly so our 3D logs envelope and hide any remaining baked-in 2D logs
        group.scale.set(1.1, 1.1, 1.1);
        group.renderOrder = 10;

        if (campfireLightRef) {
            // Core flame light
            campfireLightRef.position.set(cfCenter.x, cfCenter.y + 0.95, cfCenter.z);
        }
        if (campfireGlowRef) {
            // Elevated campsite ambient glow
            campfireGlowRef.position.set(cfCenter.x, cfCenter.y + 1.45, cfCenter.z);
        }

        console.log(`Graphics tier "${tier}" applied successfully!`);
    } catch (err) {
        console.error('Failed to load graphics tier:', err);
    }
}

// ==========================================
// ⏱️ PUBLIC TIME CONTROL & SIMULATION API
// ==========================================
export function setTimeSpeedMultiplier(multiplier) {
    timeSpeedMultiplier = Math.max(0.1, multiplier);
    return timeSpeedMultiplier;
}

export function getTimeSpeedMultiplier() {
    return timeSpeedMultiplier;
}

export function toggleTimePause() {
    isTimePaused = !isTimePaused;
    return isTimePaused;
}

export function setTimePaused(paused) {
    isTimePaused = !!paused;
    return isTimePaused;
}

export function isTimePausedState() {
    return isTimePaused;
}

export function setManualHour(hourFraction) {
    isTransitioning = false;
    currentSimulatedHour = ((hourFraction % 24) + 24) % 24;
    applyAtmosphereImmediate(currentSimulatedHour);
}

export function getSimulatedHour() {
    return currentSimulatedHour;
}

export function onTimeUpdate(callback) {
    timeListeners.add(callback);
    return () => timeListeners.delete(callback);
}

function notifyTimeListeners(hour, speed, paused) {
    timeListeners.forEach((cb) => {
        try {
            cb(hour, speed, paused);
        } catch (e) {
            console.error('Time listener error:', e);
        }
    });
}

function formatTimeHourString(hourFraction) {
    const totalMinutes = Math.floor(((hourFraction % 24) + 24) % 24 * 60);
    const hours24 = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    const period = hours24 >= 12 ? 'PM' : 'AM';
    const hours12 = (hours24 % 12) === 0 ? 12 : hours24 % 12;
    const padMins = mins < 10 ? '0' + mins : mins;
    return `${hours12}:${padMins} ${period}`;
}

const _tempSunVec = new THREE.Vector3();
const calibrationRecords = [];

/**
 * Retrieves comprehensive Sun coordinates, elevation angle, and fog parameters
 */
export function getSunInfo() {
    getSunWorldPosition(_tempSunVec);
    const distance = _tempSunVec.length();
    const elevationDeg = distance > 0 ? (Math.asin(Math.max(-1, Math.min(1, _tempSunVec.y / distance))) * (180 / Math.PI)) : 0;
    const azimuthDeg = (Math.atan2(_tempSunVec.z, _tempSunVec.x) * (180 / Math.PI) + 360) % 360;
    const fogParams = getFogParameters();
    const currentDensity = fogParams.maxDensityFront;
    const manualDensity = getManualFogDensity();

    return {
        hour: Number(currentSimulatedHour.toFixed(2)),
        timeFormatted: formatTimeHourString(currentSimulatedHour),
        sunPosition: {
            x: Number(_tempSunVec.x.toFixed(1)),
            y: Number(_tempSunVec.y.toFixed(1)),
            z: Number(_tempSunVec.z.toFixed(1))
        },
        elevationDeg: Number(elevationDeg.toFixed(1)),
        azimuthDeg: Number(azimuthDeg.toFixed(1)),
        fogDensity: Number(currentDensity.toFixed(3)),
        isManualFog: manualDensity !== null
    };
}

/**
 * Detailed formatted console output for Sun position and Fog Density calibration
 */
export function logSunCalibrationPoint(reason = 'Manual adjustment') {
    const info = getSunInfo();
    console.log(
        `%c☀️ [SUN & FOG CALIBRATION] ${info.timeFormatted} (${info.hour.toFixed(2)}h) - ${reason}%c\n` +
        `  • Sun Coordinates: X: ${info.sunPosition.x}, Y: ${info.sunPosition.y}, Z: ${info.sunPosition.z}\n` +
        `  • Sun Elevation:   ${info.elevationDeg}° (Azimuth: ${info.azimuthDeg}°)\n` +
        `  • Fog Density:     ${info.fogDensity} ${info.isManualFog ? '(Manual Slider Override)' : '(Auto Diurnal Curve)'}\n` +
        `  • Quick Snippet:   { hour: ${info.hour.toFixed(2)}, sunY: ${info.sunPosition.y}, fogDensity: ${info.fogDensity} }`,
        'color: #ffaa00; font-weight: bold; font-size: 13px;',
        'color: #a0d8ef; font-family: monospace; font-size: 12px;'
    );
    return info;
}

/**
 * Records a calibration data point into an array and copies full array to clipboard
 */
export function recordCalibrationPoint() {
    const info = getSunInfo();
    const record = {
        hour: info.hour,
        time: info.timeFormatted,
        sun: { ...info.sunPosition },
        elevation: info.elevationDeg,
        fogDensity: info.fogDensity
    };

    const idx = calibrationRecords.findIndex(r => Math.abs(r.hour - record.hour) < 0.05);
    if (idx >= 0) {
        calibrationRecords[idx] = record;
    } else {
        calibrationRecords.push(record);
    }
    calibrationRecords.sort((a, b) => a.hour - b.hour);

    const jsonStr = JSON.stringify(calibrationRecords, null, 2);
    console.log(
        `%c📋 [RECORDED CALIBRATION POINTS: ${calibrationRecords.length}]%c\n${jsonStr}`,
        'color: #55ff55; font-weight: bold; font-size: 13px;',
        'color: #ffffff; font-family: monospace; font-size: 11px;'
    );

    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(jsonStr).catch(() => {});
    }

    return { records: calibrationRecords, latest: record, jsonStr };
}

export function getCalibrationPoints() {
    return calibrationRecords;
}

export function clearCalibrationPoints() {
    calibrationRecords.length = 0;
    console.log('🧹 Cleared all recorded calibration points.');
    return calibrationRecords;
}

export function setShaderMode(mode) {
    currentShaderMode = mode; // 'off' | 'filmic' | 'bloom'
    if (rendererRef) {
        if (mode === 'filmic') {
            rendererRef.toneMapping = THREE.ACESFilmicToneMapping;
            rendererRef.toneMappingExposure = 1.05;
        } else if (mode === 'bloom') {
            rendererRef.toneMapping = THREE.NeutralToneMapping;
            rendererRef.toneMappingExposure = 1.02;
        } else {
            rendererRef.toneMapping = THREE.NoToneMapping;
            rendererRef.toneMappingExposure = 1.0;
        }
    }
    const canvas = document.getElementById('webGPU-canvas');
    if (canvas) {
        canvas.classList.toggle('shader-bloom-active', mode === 'bloom');
        canvas.classList.toggle('shader-filmic-active', mode === 'filmic');
    }
    const overlay = document.getElementById('bloom-vignette-overlay');
    if (overlay) {
        overlay.classList.toggle('active', mode === 'bloom');
    }
    localStorage.setItem('mc_shader_mode', mode);
    window.dispatchEvent(new CustomEvent('mc-shader-mode-changed', { detail: { mode } }));
    console.log(`✨ Shader style set to: ${mode}`);
    return currentShaderMode;
}

export function getShaderMode() {
    return currentShaderMode;
}

function setSnowAccumulation(val) {
    currentSnowAccumulation = Math.max(0.0, Math.min(1.0, Number(val)));
    snowAccumulationUniform.value = currentSnowAccumulation;
    return currentSnowAccumulation;
}

function getSnowAccumulation() {
    return currentSnowAccumulation;
}

// 🌐 Expose global developer helpers on window
if (typeof window !== 'undefined') {
    window.getSun = getSunInfo;
    window.logSun = logSunCalibrationPoint;
    window.setFog = setManualFogDensity;
    window.getFog = getManualFogDensity;
    window.clearFog = clearManualFogDensity;
    window.recordPoint = recordCalibrationPoint;
    window.getCalibrationPoints = getCalibrationPoints;
    window.clearCalibrationPoints = clearCalibrationPoints;
    window.calibrationRecords = calibrationRecords;
    window.setWeather = setWeatherCondition;
    window.getWeather = getWeatherCondition;
    window.setShaderMode = setShaderMode;
    window.getShaderMode = getShaderMode;
    window.setSnowAccumulation = setSnowAccumulation;
    window.getSnowAccumulation = getSnowAccumulation;
    window.setHandsVisible = setHandsVisible;
    window.setHandsOffset = setHandsOffset;
    window.getHandsGroup = getHandsGroup;
    window.getHeldClockHolder = getHeldClockHolder;
    window.getTorchHolderRef = getTorchHolderRef;
    window.setEquipMode = setEquipMode;
    window.toggleEquipMode = toggleEquipMode;
}

export { 
    setManualFogDensity, 
    getManualFogDensity, 
    clearManualFogDensity, 
    getFogParameters, 
    setWeatherCondition, 
    getWeatherCondition,
    triggerShootingStar,
    setAuroraAutoMode,
    toggleAuroraForceVisible,
    setAuroraIntensity,
    getAuroraState,
    setSnowAccumulation,
    getSnowAccumulation,
    setHandsVisible,
    setHandsOffset,
    getHandsGroup,
    getHeldClockHolder,
    getTorchHolderRef,
    setEquipMode,
    toggleEquipMode
};



