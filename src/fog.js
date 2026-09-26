import * as THREE from 'three/webgpu';
import { 
    positionView, 
    positionWorld,
    float,
    Fn, 
    reference, 
    renderGroup, 
    mix, 
    max, 
    smoothstep, 
    length, 
    abs,
    fog
} from 'three/tsl';

// =========================================================================
// 🌫️ Wide Acute Anisotropic Horizon Fog with Tier-Aware Edge Dissolve
// - Valley Clarity: Low valley mist density is subtle (0.19 midday), keeping
//   rivers, trees, campsite, and mountains crisp and visible across the vista.
// - Horizon Edge Dissolve into Infinity: As terrain approaches the physical chunk
//   boundaries of the active render tier, it smoothly dissolves 100% into the sky
//   color, eliminating hard edge cuts for Low, Medium, and Ultra tiers!
// - Real-time GPU Synchronized: Uses TSL `reference()` in `renderGroup`.
// =========================================================================

// Per-tier fog boundaries calibrated to exact model bounds from camera (-1.35, 1.98, -3.40)
export const TIER_FOG_CONFIGS = {
    low: {
        near: 14.0,
        day: {
            farFront: 185.0,
            mapEndFront: 220.0
        },
        night: {
            farFront: 140.0,
            mapEndFront: 185.0
        }
    },
    medium: {
        near: 16.0,
        day: {
            farFront: 420.0,
            mapEndFront: 510.0
        },
        night: {
            farFront: 300.0,
            mapEndFront: 420.0
        }
    },
    ultra: {
        near: 18.0,
        day: {
            farFront: 750.0,
            mapEndFront: 900.0
        },
        night: {
            farFront: 500.0,
            mapEndFront: 720.0
        }
    }
};

// Tunable Fog Parameters (Referenced directly by the GPU shader pipeline)
export const fogParams = {
    near: 14.0,            // Full clarity around campsite, campfire & cherry tree
    farFront: 185.0,       // Dynamic forward reach: transition start (valley vista clarity)
    mapEndFront: 220.0,    // Dynamic forward reach: 100% sky color dissolve (chunk perimeter infinity)
    farSide: 185.0,        // Dynamic side reach
    mapEndSide: 220.0,     // Dynamic side reach
    angleStart: 1.05,      // Maintained for backward compatibility
    angleEnd: 1.85,
    maxDensityFront: 0.19  // Dynamic forward density cap: 0.19 (midday) -> 0.58 (night)
};

let sceneRefFog = null;
let currentTier = 'low';
let currentHourFraction = 12.0;

/**
 * Constructs the TSL Acute Fog Node returning vec4(blendedColor, alpha)
 */
export const createAcuteFogNode = (scene) => {
    // 🎨 Link fog color directly to scene.background in renderGroup!
    const fogColor = reference('background', 'color', scene).setGroup(renderGroup);

    // Dynamic distance & density references in renderGroup
    const uNear = reference('near', 'float', fogParams).setGroup(renderGroup);
    const uFarFront = reference('farFront', 'float', fogParams).setGroup(renderGroup);
    const uMapEndFront = reference('mapEndFront', 'float', fogParams).setGroup(renderGroup);
    const uMaxDensityFront = reference('maxDensityFront', 'float', fogParams).setGroup(renderGroup);

    const acuteFogFactor = Fn(() => {
        // 1. Radial distance from camera in view space
        const viewPos = positionView;
        const dist = length(viewPos);

        // 2. Height-aware vertical fog attenuation:
        // Fog rests down in the lower valleys (Y <= -10); higher ridges & cliff tops (Y >= 14)
        // rise proudly above the fog layer, keeping the mountain peaks clear!
        const heightFactor = smoothstep(float(14.0), float(-10.0), positionWorld.y);
        const verticalScale = mix(float(0.40), float(1.0), heightFactor);

        // 3. Valley mist: gently rises from uNear to uFarFront
        // Capped by uMaxDensityFront so the valley never gets blanketed/disappears!
        const valleyRaw = smoothstep(uNear, uFarFront, dist);
        const forwardDensity = uMaxDensityFront.mul(verticalScale);
        const valleyFog = valleyRaw.mul(forwardDensity);

        // 4. Horizon edge dissolve: smoothly gradients into 100% sky color at uMapEndFront
        // This ensures the chunk model edges melt into infinity without sharp geometric boundaries!
        const edgeDissolve = smoothstep(uFarFront, uMapEndFront, dist);
        const finalFactor = mix(valleyFog, float(1.0), edgeDissolve);

        return finalFactor;
    });

    // Native Three.js TSL fog node: vec4(factor.mix(output.rgb, fogColor), output.a)
    return fog(fogColor, acuteFogFactor());
};

/**
 * Initializes the Acute Fog on the given scene
 */
export function initAcuteFog(scene) {
    if (!scene) return;
    sceneRefFog = scene;

    // 1. Assign TSL custom fog node (applied to all materials with material.fog !== false)
    scene.fogNode = createAcuteFogNode(scene);

    // 2. Set standard Three.js Fog object for any system checks or fallbacks
    scene.fog = new THREE.Fog(scene.background ? scene.background.getHex() : 0x87ceeb, fogParams.near, fogParams.mapEndFront);

    // 3. Expose debug & tuning API on window for instant real-time tweaking
    if (typeof window !== 'undefined') {
        window.mcFog = {
            params: fogParams,
            tiers: TIER_FOG_CONFIGS,
            setTier: setFogTier,
            getTier: getFogTier,
            setParams: setFogParameters,
            getParams: getFogParameters,
            updateTime: updateFogTimeOfDay
        };
        console.log('🌫️ Wide Acute Anisotropic Horizon Fog with Tier-Aware Edge Dissolve initialized.');
    }
}

let manualFogDensityOverride = null;

/**
 * Sets manual fog density override (e.g. from the UI slider)
 */
export function setManualFogDensity(density) {
    manualFogDensityOverride = typeof density === 'number' ? Math.max(0, Math.min(1, density)) : null;
    if (manualFogDensityOverride !== null) {
        fogParams.maxDensityFront = manualFogDensityOverride;
    }
    return fogParams.maxDensityFront;
}

export function getManualFogDensity() {
    return manualFogDensityOverride;
}

export function clearManualFogDensity() {
    manualFogDensityOverride = null;
}

/**
 * Diurnal Fog Timeline calibrated from user real-time testing:
 * - 7:37 AM  (7.62h)  -> 0.28 (crisp morning sun mist)
 * - 10:42 AM (10.70h) -> 0.20 (bright high sun valley clarity)
 * Smoothed with Cosine S-curves across 24 hours into a seamless continuous diurnal timeloop.
 */
export const FOG_DIURNAL_TIMELINE = [
    { hour: 0.0,   density: 0.58 }, // Midnight
    { hour: 4.5,   density: 0.58 }, // Late Night
    { hour: 5.3,   density: 0.50 }, // Pre-dawn
    { hour: 6.0,   density: 0.38 }, // Golden Horizon Sunrise
    { hour: 6.8,   density: 0.32 }, // Morning Golden Hour
    { hour: 7.62,  density: 0.28 }, // 📍 Calibrated Point: 7:37 AM = 0.28
    { hour: 9.0,   density: 0.23 }, // Mid-Morning
    { hour: 10.70, density: 0.20 }, // 📍 Calibrated Point: 10:42 AM = 0.20
    { hour: 12.0,  density: 0.19 }, // Midday Overhead Sun Peak
    { hour: 14.5,  density: 0.20 }, // Early Afternoon
    { hour: 16.5,  density: 0.24 }, // Late Afternoon
    { hour: 17.5,  density: 0.29 }, // Golden Sunset
    { hour: 18.5,  density: 0.38 }, // Dusk
    { hour: 19.8,  density: 0.48 }, // Twilight
    { hour: 21.0,  density: 0.56 }, // Nightfall
    { hour: 24.0,  density: 0.58 }  // Midnight Wrap
];

export function getDiurnalFogState(hourFraction) {
    const h = ((hourFraction % 24) + 24) % 24;
    let k0 = FOG_DIURNAL_TIMELINE[0];
    let k1 = FOG_DIURNAL_TIMELINE[FOG_DIURNAL_TIMELINE.length - 1];

    for (let i = 0; i < FOG_DIURNAL_TIMELINE.length - 1; i++) {
        if (h >= FOG_DIURNAL_TIMELINE[i].hour && h <= FOG_DIURNAL_TIMELINE[i + 1].hour) {
            k0 = FOG_DIURNAL_TIMELINE[i];
            k1 = FOG_DIURNAL_TIMELINE[i + 1];
            break;
        }
    }

    const span = k1.hour - k0.hour;
    const factor = span > 0 ? (h - k0.hour) / span : 0;
    // Smooth cosine S-curve easing for C1 continuous blending
    const ease = (1.0 - Math.cos(factor * Math.PI)) * 0.5;

    return {
        density: k0.density + (k1.density - k0.density) * ease,
        farFront: fogParams.farFront,
        farSide: fogParams.farSide,
        mapEndFront: fogParams.mapEndFront,
        mapEndSide: fogParams.mapEndSide
    };
}

/**
 * Recalculates fog parameters based on the active render distance tier and time of day
 */
function updateFogForCurrentState() {
    const config = TIER_FOG_CONFIGS[currentTier] || TIER_FOG_CONFIGS.low;
    const state = getDiurnalFogState(currentHourFraction);

    // Compute day weight [0.0 = night (density ~0.58), 1.0 = midday (density ~0.19)]
    const dayWeight = Math.max(0, Math.min(1, (0.58 - state.density) / (0.58 - 0.19)));

    fogParams.near = config.near;
    fogParams.farFront = config.night.farFront + (config.day.farFront - config.night.farFront) * dayWeight;
    fogParams.mapEndFront = config.night.mapEndFront + (config.day.mapEndFront - config.night.mapEndFront) * dayWeight;
    fogParams.farSide = fogParams.farFront;
    fogParams.mapEndSide = fogParams.mapEndFront;

    // Dynamic forward density cap:
    if (manualFogDensityOverride !== null) {
        fogParams.maxDensityFront = manualFogDensityOverride;
    } else {
        fogParams.maxDensityFront = state.density;
    }

    if (sceneRefFog && sceneRefFog.fog) {
        sceneRefFog.fog.near = fogParams.near;
        sceneRefFog.fog.far = fogParams.mapEndFront;
    }
}

/**
 * Sets the active render distance quality tier ('low' | 'medium' | 'ultra')
 */
export function setFogTier(tier) {
    if (TIER_FOG_CONFIGS[tier]) {
        currentTier = tier;
        updateFogForCurrentState();
        console.log(`🌫️ Fog tier set to "${tier}":`, getFogParameters());
    }
}

export function getFogTier() {
    return currentTier;
}

/**
 * Dynamically adjusts forward fog density and distance based on time of day (sun elevation):
 * Follows the user-calibrated diurnal timeline curve with zero hitching across 24h.
 */
export function updateFogTimeOfDay(hourFraction) {
    currentHourFraction = hourFraction;
    updateFogForCurrentState();
}

/**
 * Updates the fog color to match the diurnal sky background seamlessly
 */
export function updateFogAtmosphere(skyColor) {
    if (!skyColor || !sceneRefFog) return;
    if (sceneRefFog.fog) {
        sceneRefFog.fog.color.copy(skyColor);
    }
}

/**
 * Dynamically tune fog parameters on the fly
 */
export function setFogParameters(newParams = {}) {
    if (newParams.near !== undefined) fogParams.near = newParams.near;
    if (newParams.farFront !== undefined) fogParams.farFront = newParams.farFront;
    if (newParams.mapEndFront !== undefined) fogParams.mapEndFront = newParams.mapEndFront;
    if (newParams.farSide !== undefined) fogParams.farSide = newParams.farSide;
    if (newParams.mapEndSide !== undefined) fogParams.mapEndSide = newParams.mapEndSide;
    if (newParams.angleStart !== undefined) fogParams.angleStart = newParams.angleStart;
    if (newParams.angleEnd !== undefined) fogParams.angleEnd = newParams.angleEnd;
    if (newParams.maxDensityFront !== undefined) fogParams.maxDensityFront = newParams.maxDensityFront;

    console.log('🌫️ Fog parameters updated:', getFogParameters());
}

/**
 * Read current fog parameters
 */
export function getFogParameters() {
    return { ...fogParams };
}
