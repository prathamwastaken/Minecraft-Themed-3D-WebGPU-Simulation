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
// 🌫️ Wide Acute Anisotropic Horizon Fog with Height Attenuation & Diurnal Sun Tracking
// - Forward View: Wide panoramic corridor (~46.4° to 61.6°) with low valley fog
// - Height Attenuation: Fog rests low in the valleys (Y <= -10); higher ridges
//   and mountain peaks (Y >= 14) rise clearly above the fog.
// - Golden Sunrise & Midday Clarity: Forward fog density is low (0.35 - 0.42)
//   and reach is long (245 blocks) so the sunlit valley and hills are crisp and visible.
// - Night Silhouettes: Density capped at 0.65 at night so mountain silhouettes contrast.
// - Real-time GPU Synchronized: Uses TSL `reference()` in `renderGroup`.
// =========================================================================

// Tunable Fog Parameters (Referenced directly by the GPU shader pipeline)
export const fogParams = {
    near: 16.0,            // Full clarity around campsite, campfire & cherry tree
    farFront: 265.0,       // Dynamic forward reach: 180 blocks (night) -> 265 blocks (day)
    farSide: 162.0,        // Dynamic side reach: 115 blocks (night) -> 162 blocks (day)
    angleStart: 1.05,      // Wide forward view corridor: ~46.4° half-angle (covers full widescreen!)
    angleEnd: 1.85,        // Outer transition boundary: ~61.6° (pushes side fog to peripheral edges)
    maxDensityFront: 0.19  // Dynamic forward density cap: 0.19 (midday) -> 0.58 (night)
};

let sceneRefFog = null;

/**
 * Constructs the TSL Acute Fog Node returning vec4(blendedColor, alpha)
 */
export const createAcuteFogNode = (scene) => {
    // 🎨 Link fog color directly to scene.background in renderGroup!
    const fogColor = reference('background', 'color', scene).setGroup(renderGroup);

    // Dynamic distance, angle & density references in renderGroup
    const uNear = reference('near', 'float', fogParams).setGroup(renderGroup);
    const uFarFront = reference('farFront', 'float', fogParams).setGroup(renderGroup);
    const uFarSide = reference('farSide', 'float', fogParams).setGroup(renderGroup);
    const uAngleStart = reference('angleStart', 'float', fogParams).setGroup(renderGroup);
    const uAngleEnd = reference('angleEnd', 'float', fogParams).setGroup(renderGroup);
    const uMaxDensityFront = reference('maxDensityFront', 'float', fogParams).setGroup(renderGroup);

    const acuteFogFactor = Fn(() => {
        // 1. Fragment position in camera view space & world space
        const viewPos = positionView;
        const zForward = viewPos.z.negate();
        const xSide = abs(viewPos.x);
        const dist = length(viewPos);

        // 2. Lateral angle ratio: tan(theta) = lateral distance / forward depth
        const safeZ = max(zForward, float(0.1));
        const lateralRatio = xSide.div(safeZ);

        // 3. Wide forward corridor weighting: 0.0 inside wide view, 1.0 at outer flanks
        const forwardCorridor = smoothstep(uAngleStart, uAngleEnd, lateralRatio);

        // Points behind the camera plane
        const behindCamera = smoothstep(float(0.5), float(0.0), zForward);
        const finalSideWeight = max(forwardCorridor, behindCamera);

        // 4. Height-aware vertical fog attenuation:
        // Fog rests down in the lower valleys (Y <= -10); higher ridges & cliff tops (Y >= 14)
        // rise proudly above the fog layer, keeping the mountain peaks clear!
        const heightFactor = smoothstep(float(14.0), float(-10.0), positionWorld.y);
        const verticalScale = mix(float(0.40), float(1.0), heightFactor);

        // 5. Effective Fog Distance:
        // Wide front vista reach (180-245 blocks), generous side reach (110-160 blocks)
        const effectiveFar = mix(uFarFront, uFarSide, finalSideWeight);

        // 6. Raw distance fog factor [0.0 = clear, 1.0 = maximum distance fog]
        const rawFactor = smoothstep(uNear, effectiveFar, dist);

        // 7. Max Fog Density Ceiling (Preserving Low Valley Fog & Mountain Silhouettes):
        // In the forward view, cap fog density at uMaxDensityFront attenuated by height
        // so the sunlit valley hills are crisp and visible without being washed out!
        // On outer flanks, let density reach 1.0 so square chunk borders dissolve into the sky.
        const forwardDensity = uMaxDensityFront.mul(verticalScale);
        const maxDensity = mix(forwardDensity, float(1.0), finalSideWeight);
        const finalFactor = rawFactor.mul(maxDensity);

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
    scene.fog = new THREE.Fog(scene.background ? scene.background.getHex() : 0x87ceeb, fogParams.near, fogParams.farFront);

    // 3. Expose debug & tuning API on window for instant real-time tweaking
    if (typeof window !== 'undefined') {
        window.mcFog = {
            params: fogParams,
            setParams: setFogParameters,
            getParams: getFogParameters,
            updateTime: updateFogTimeOfDay
        };
        console.log('🌫️ Wide Acute Anisotropic Fog with Height Attenuation initialized.');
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
    { hour: 0.0,   density: 0.58, farFront: 180.0, farSide: 115.0 }, // Midnight
    { hour: 4.5,   density: 0.58, farFront: 180.0, farSide: 115.0 }, // Late Night
    { hour: 5.3,   density: 0.50, farFront: 195.0, farSide: 120.0 }, // Pre-dawn
    { hour: 6.0,   density: 0.38, farFront: 215.0, farSide: 130.0 }, // Golden Horizon Sunrise
    { hour: 6.8,   density: 0.32, farFront: 230.0, farSide: 140.0 }, // Morning Golden Hour
    { hour: 7.62,  density: 0.28, farFront: 242.0, farSide: 148.0 }, // 📍 Calibrated Point: 7:37 AM = 0.28
    { hour: 9.0,   density: 0.23, farFront: 252.0, farSide: 154.0 }, // Mid-Morning
    { hour: 10.70, density: 0.20, farFront: 260.0, farSide: 160.0 }, // 📍 Calibrated Point: 10:42 AM = 0.20
    { hour: 12.0,  density: 0.19, farFront: 265.0, farSide: 162.0 }, // Midday Overhead Sun Peak
    { hour: 14.5,  density: 0.20, farFront: 260.0, farSide: 160.0 }, // Early Afternoon
    { hour: 16.5,  density: 0.24, farFront: 250.0, farSide: 152.0 }, // Late Afternoon
    { hour: 17.5,  density: 0.29, farFront: 238.0, farSide: 144.0 }, // Golden Sunset
    { hour: 18.5,  density: 0.38, farFront: 218.0, farSide: 132.0 }, // Dusk
    { hour: 19.8,  density: 0.48, farFront: 200.0, farSide: 122.0 }, // Twilight
    { hour: 21.0,  density: 0.56, farFront: 185.0, farSide: 116.0 }, // Nightfall
    { hour: 24.0,  density: 0.58, farFront: 180.0, farSide: 115.0 }  // Midnight Wrap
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
        farFront: k0.farFront + (k1.farFront - k0.farFront) * ease,
        farSide: k0.farSide + (k1.farSide - k0.farSide) * ease
    };
}

/**
 * Dynamically adjusts forward fog density and distance based on time of day (sun elevation):
 * Follows the user-calibrated diurnal timeline curve with zero hitching across 24h.
 */
export function updateFogTimeOfDay(hourFraction) {
    const state = getDiurnalFogState(hourFraction);

    fogParams.farFront = state.farFront;
    fogParams.farSide = state.farSide;

    // Dynamic forward density cap:
    // If user has adjusted the fog slider, preserve their manual setting!
    if (manualFogDensityOverride !== null) {
        fogParams.maxDensityFront = manualFogDensityOverride;
    } else {
        fogParams.maxDensityFront = state.density;
    }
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
    if (newParams.farSide !== undefined) fogParams.farSide = newParams.farSide;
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
