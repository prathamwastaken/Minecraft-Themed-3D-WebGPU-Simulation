import * as THREE from 'three/webgpu';
import { 
    positionLocal, 
    vec2, 
    vec3, 
    vec4,
    float, 
    Fn, 
    uniform, 
    mix, 
    max, 
    clamp, 
    pow, 
    dot, 
    normalize, 
    length,
    smoothstep,
    floor,
    texture
} from 'three/tsl';

// =========================================================================
// ☁️ BSL Shaders 10.1.5 Authentic Volumetric Minecraft Clouds
// - Fluffy cumulus billows + Minecraft blocky structure
// - Sideways sun & moon clearance parting (CLOUD_REVEAL)
// - Forward Mie scattering (golden rim flare)
// - Seamless horizon fade (zero clipping)
// =========================================================================

let cloudsDomeMesh = null;
let cloudsGroup = null;

// Dynamic Uniforms for Diurnal Atmosphere & Celestial Orbital Tracking
const uSunDirection = uniform(new THREE.Vector3(0.5, 1.0, 0.2).normalize());
const uSunColor = uniform(new THREE.Color(0xfff4e5));
const uAmbientColor = uniform(new THREE.Color(0x87ceeb));
const uWindOffset = uniform(new THREE.Vector2(0, 0));

// Wind drift accumulator
let windX = 0;
let windZ = 0;
const WIND_SPEED_X = 0.0020;
const WIND_SPEED_Z = 0.0007;

export function initClouds(scene) {
    if (cloudsGroup) {
        scene.remove(cloudsGroup);
        cloudsGroup = null;
    }

    cloudsGroup = new THREE.Group();
    cloudsGroup.renderOrder = 2; // Renders in front of celestial bodies (sun/moon), behind HUD

    // 🌐 Seamless Celestial Sky Canopy
    // Radius: 580 units (sits between mountain terrain ~200 and sun/moon orbit 590)
    // ThetaLength: Math.PI * 0.54 extends below the horizontal equator so bottom edge is buried
    const domeRadius = 580.0;
    const domeGeometry = new THREE.SphereGeometry(
        domeRadius, 
        64, 
        32, 
        0, 
        Math.PI * 2, 
        0, 
        Math.PI * 0.54
    );

    // 🖼️ Load multi-octave cloud noise texture (R: Perlin, G: Worley, B: Fractal, A: Coverage)
    const textureLoader = new THREE.TextureLoader();
    const cloudNoiseTex = textureLoader.load('/textures/environment/cloud_noise.png');
    cloudNoiseTex.wrapS = THREE.RepeatWrapping;
    cloudNoiseTex.wrapT = THREE.RepeatWrapping;
    cloudNoiseTex.minFilter = THREE.LinearMipmapLinearFilter;
    cloudNoiseTex.magFilter = THREE.LinearFilter;
    cloudNoiseTex.generateMipmaps = true;

    // 📐 TSL BSL Volumetric Cloud Shader Node returning vec4(color, opacity)
    const bslCloudShader = Fn(() => {
        const localPos = positionLocal;
        const vRay = normalize(localPos);

        // 🌫️ 1. Seamless Horizon Fog Fade: strictly 0.0 below vRay.y = 0.04, smooth to 0.18
        // Eliminates ANY clipping or harsh seams near the mountain line!
        const horizonFade = smoothstep(float(0.04), float(0.18), vRay.y);

        // 📐 2. Physical Cloud Plane Projection (BSL wpos.xz * (planeHeight / wpos.y))
        // Naturally compresses clouds towards the horizon into majestic horizontal cumulus banks
        const planeHeight = float(140.0);
        const safeY = max(vRay.y, float(0.07));
        const planeCoord = vec2(vRay.x, vRay.z).mul(planeHeight.div(safeY));
        const cloudCoord = planeCoord.mul(float(0.0022));

        // ☀️ 3. Sideways Sun & Moon Parting (CLOUD_REVEAL)
        // Project sun direction onto the physical cloud plane
        const sunSafeY = max(uSunDirection.y, float(0.07));
        const sunPlaneCoord = vec2(uSunDirection.x, uSunDirection.z).mul(planeHeight.div(sunSafeY));
        const sunCloudCoord = sunPlaneCoord.mul(float(0.0022));

        // Horizontal distance vector from this cloud point to the Sun on the cloud deck
        const toSun = cloudCoord.sub(sunCloudCoord);
        const distToSun = length(toSun);

        // Push radius around the Sun: clouds physically part SIDEWAYS in the horizontal plane!
        // Slightly reduced radius as requested so clouds frame closer to the sun disc
        const pushRadius = float(0.36);
        const pushFactor = smoothstep(pushRadius, float(0.0), distToSun);
        const pushDir = normalize(toSun.add(vec2(float(0.0001), float(0.0001))));
        const sidewaysPush = pushDir.mul(pushFactor).mul(float(0.15));

        // Displaced sample coordinates drifting with wind
        const partedCoord = cloudCoord.add(sidewaysPush).add(uWindOffset);

        // ☀️ 4. Circular Clearance Halo directly facing Sun / Moon
        const VoL = dot(vRay, uSunDirection);
        const sunClearance = pow(clamp(VoL.mul(2.0).sub(1.0), float(0.0), float(1.0)), float(2.0)).mul(float(1.2));
        const VoM = dot(vRay, uSunDirection.negate());
        const moonClearance = pow(clamp(VoM.mul(2.0).sub(1.0), float(0.0), float(1.0)), float(2.0)).mul(float(1.0));
        const totalClearance = max(sunClearance, moonClearance);

        // ☁️ 5. Fluffy Volumetric Cumulus Billows + Minecraft Blocky Structure
        // Scale 1: Base macro cumulus billows
        const tex1 = texture(cloudNoiseTex, partedCoord.mul(float(0.50)));
        const baseWorley = pow(float(1.0).sub(tex1.g), float(2.0)).mul(float(0.65)).add(float(0.25));
        const baseNoise = mix(tex1.r, baseWorley, float(0.55));

        // Scale 2: Medium puffs & billows
        const tex2 = texture(cloudNoiseTex, partedCoord.mul(float(1.20)).sub(uWindOffset.mul(float(0.4))));
        const mesoNoise = mix(tex2.r, pow(float(1.0).sub(tex2.g), float(2.0)), float(0.45));

        // Scale 3: Fine fractal detail
        const tex3 = texture(cloudNoiseTex, partedCoord.mul(float(2.80)));
        const microNoise = tex3.b;

        const organicNoise = baseNoise.mul(float(0.58))
            .add(mesoNoise.mul(float(0.30)))
            .add(microNoise.mul(float(0.12)));

        // Minecraft Blocky Quantization
        const gridCoord = partedCoord.mul(float(10.0));
        const gridFlr = floor(gridCoord);
        const gridFrc = gridCoord.sub(gridFlr);
        const smoothFrc = smoothstep(float(0.15), float(0.85), gridFrc);
        const blockyTex = texture(cloudNoiseTex, gridFlr.add(smoothFrc).div(float(10.0)).mul(float(0.50)));
        const blockyNoise = mix(blockyTex.r, pow(float(1.0).sub(blockyTex.g), float(2.0)), float(0.5));

        // Blend 72% fluffy organic cumulus with 28% Minecraft blocky structure
        const finalNoise = mix(organicNoise, blockyNoise, float(0.28));

        // ☁️ 6. Cloud Density with Crisp Open Sky Threshold
        // High cutoff (0.42 to 0.62) guarantees 65% open sky and dense, billowing cloud islands!
        const cloudDensity = smoothstep(float(0.42), float(0.62), finalNoise).sub(totalClearance);
        const finalDensity = clamp(cloudDensity, float(0.0), float(1.0));

        // ✨ 7. Forward Mie Scattering (Golden Rim Flare facing the sun)
        const halfVoL = VoL.mul(0.5).add(0.5);
        const mieScattering = pow(halfVoL, float(7.0));

        // 🎨 8. BSL Cloud Lighting: Sunlit ivory highlights vs. ambient shaded underside
        const cloudTop = uSunColor.mul(float(1.25)).add(vec3(float(0.08), float(0.08), float(0.08)));
        const cloudUnderside = uAmbientColor.mul(float(0.50)).add(vec3(float(0.10), float(0.12), float(0.16)));
        const litCloud = mix(cloudUnderside, cloudTop, pow(finalDensity, float(0.8)).mul(float(0.65)).add(float(0.35)));
        const finalColor = mix(litCloud, uSunColor.mul(float(1.8)), mieScattering.mul(float(0.75)));

        // 🌫️ 9. Final Alpha Opacity (0.0 where there are no clouds!)
        const finalOpacity = smoothstep(float(0.0), float(0.7), finalDensity).mul(horizonFade).mul(float(0.92));

        // Return a single vec4 Node with RGB color and A alpha!
        return vec4(finalColor, finalOpacity);
    });

    const cloudMaterial = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.BackSide, // Viewed from inside the celestial canopy
        fog: false // Sky canopy has its own horizon fade and is not fogged by ground fog
    });

    // Assign the compiled vec4 Node directly to colorNode!
    cloudMaterial.colorNode = bslCloudShader();

    cloudsDomeMesh = new THREE.Mesh(domeGeometry, cloudMaterial);
    cloudsDomeMesh.frustumCulled = false;

    cloudsGroup.add(cloudsDomeMesh);
    scene.add(cloudsGroup);

    console.log('☁️ BSL 10.1.5 Volumetric Clouds initialized with physical cloud plane and horizontal cumulus banks.');
    return cloudsGroup;
}

export function updateCloudsAtmosphere(sunWorldPos, atmosphere) {
    if (!sunWorldPos || !atmosphere) return;

    // 1. Update Sun Direction Vector
    const sunDir = sunWorldPos.clone().normalize();
    uSunDirection.value.copy(sunDir);

    // 2. Update Diurnal Atmosphere Lighting Uniforms
    if (atmosphere.sunColor) uSunColor.value.copy(atmosphere.sunColor);
    if (atmosphere.ambientColor) uAmbientColor.value.copy(atmosphere.ambientColor);
}

export function updateClouds(delta, cameraPos, sunWorldPos) {
    if (!cloudsGroup) return;

    // 1. Keep the sky dome centered on Steve's camera so it never shifts or clips
    if (cameraPos) {
        cloudsGroup.position.copy(cameraPos);
    }

    // 2. Continuous wind drift progression
    windX += delta * WIND_SPEED_X;
    windZ += delta * WIND_SPEED_Z;
    uWindOffset.value.set(windX, windZ);

    // 3. Update Sun Direction
    if (sunWorldPos) {
        uSunDirection.value.copy(sunWorldPos).normalize();
    }
}
