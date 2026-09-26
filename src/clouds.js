import * as THREE from 'three/webgpu';
import {
    positionLocal,
    positionWorld,
    normalLocal,
    vec2,
    vec3,
    vec4,
    float,
    Fn,
    uniform,
    mix,
    max,
    abs,
    clamp,
    pow,
    dot,
    normalize,
    length,
    smoothstep,
    step,
    fract,
    cameraPosition,
    attribute
} from 'three/tsl';

// =========================================================================
// ☁️ BSL Shaders 10.1.5 — Authentic 3D Blocky Volumetric Minecraft Clouds
// =========================================================================

let cloudsGroup = null;
let cloudInstancedMesh = null;
let cloudInstanceCount = 0;

// Cloud deck configuration — matches BSL CLOUD_HEIGHT = 192, CLOUD_THICKNESS = 8
const CLOUD_HEIGHT = 220.0;         
const CLOUD_THICKNESS = 8.0;        
const CLOUD_BLOCK_SIZE = 12.0;      
const CLOUD_GRID_SIZE = 256;        
const CLOUD_GRID_OFFSET = (CLOUD_GRID_SIZE * CLOUD_BLOCK_SIZE) / 2;

// Dynamic Uniforms for Diurnal Atmosphere & Celestial Orbital Tracking
const uSunDirection = uniform(new THREE.Vector3(0.5, 1.0, 0.2).normalize());
const uSunColor = uniform(new THREE.Color(0xfff4e5));
const uAmbientColor = uniform(new THREE.Color(0x87ceeb));
const uSkyColor = uniform(new THREE.Color(0x87ceeb));
const uCameraWorldPos = uniform(new THREE.Vector3(0, 0, 0));
const uCameraXZ = uniform(new THREE.Vector2(0, 0));
const uWindOffset = uniform(new THREE.Vector2(0, 0));

// BSL sunSkyVisibility equivalent (1.0 = day, 0.0 = night)
const uSunVisibility = uniform(1.0);

// Wind drift accumulator (drifts forward towards the mountain horizon +X, +Z)
let windX = 0;
let windZ = 0;
const WIND_SPEED_X = 2.4;
const WIND_SPEED_Z = 0.8;

function readCloudBitmap(image) {
    const canvas = document.createElement('canvas');
    canvas.width = CLOUD_GRID_SIZE;
    canvas.height = CLOUD_GRID_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, CLOUD_GRID_SIZE, CLOUD_GRID_SIZE);
    const imageData = ctx.getImageData(0, 0, CLOUD_GRID_SIZE, CLOUD_GRID_SIZE);
    const data = imageData.data;

    const occupiedCells = [];
    for (let z = 0; z < CLOUD_GRID_SIZE; z++) {
        for (let x = 0; x < CLOUD_GRID_SIZE; x++) {
            const idx = (z * CLOUD_GRID_SIZE + x) * 4;
            if (data[idx] > 128) {
                occupiedCells.push({ x, z });
            }
        }
    }
    return occupiedCells;
}

function buildOccupancySet(cells) {
    const set = new Set();
    for (const cell of cells) {
        set.add(`${cell.x},${cell.z}`);
    }
    return set;
}

function hasNeighbor(occupancy, x, z, dx, dz) {
    const nx = ((x + dx) % CLOUD_GRID_SIZE + CLOUD_GRID_SIZE) % CLOUD_GRID_SIZE;
    const nz = ((z + dz) % CLOUD_GRID_SIZE + CLOUD_GRID_SIZE) % CLOUD_GRID_SIZE;
    return occupancy.has(`${nx},${nz}`);
}

export function initClouds(scene) {
    if (cloudsGroup) {
        scene.remove(cloudsGroup);
        if (cloudInstancedMesh) {
            cloudInstancedMesh.geometry.dispose();
            cloudInstancedMesh.material.dispose();
        }
        cloudsGroup = null;
        cloudInstancedMesh = null;
    }

    cloudsGroup = new THREE.Group();
    cloudsGroup.renderOrder = 2;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
        const cells = readCloudBitmap(img);
        const occupancy = buildOccupancySet(cells);
        buildCloudInstances(cells, occupancy);
    };

    img.onerror = () => {
        console.warn('☁️ Failed to load clouds.png, falling back to procedural generation');
        buildProceduralClouds();
    };
    img.src = '/textures/environment/clouds.png';

    scene.add(cloudsGroup);
    return cloudsGroup;
}

function buildCloudInstances(cells, occupancy) {
    cloudInstanceCount = cells.length;

    const boxGeo = new THREE.BoxGeometry(CLOUD_BLOCK_SIZE, CLOUD_THICKNESS, CLOUD_BLOCK_SIZE);
    
    // Calculate AO data (neighbor info) for each block
    const aoData = new Float32Array(cloudInstanceCount * 4);
    const basePosData = new Float32Array(cloudInstanceCount * 2);
    const dummy = new THREE.Object3D();

    const cloudMat = createBSLCloudMaterial();
    cloudInstancedMesh = new THREE.InstancedMesh(boxGeo, cloudMat, cloudInstanceCount);
    cloudInstancedMesh.frustumCulled = false;
    cloudInstancedMesh.renderOrder = 0;
    // Explicit bounding sphere centered high in the sky so Three.js camera distance sorting treats clouds as far background
    cloudInstancedMesh.geometry.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(0, CLOUD_HEIGHT, 0),
        CLOUD_GRID_SIZE * CLOUD_BLOCK_SIZE
    );

    for (let i = 0; i < cloudInstanceCount; i++) {
        const cell = cells[i];
        const worldX = cell.x * CLOUD_BLOCK_SIZE - CLOUD_GRID_OFFSET;
        const worldZ = cell.z * CLOUD_BLOCK_SIZE - CLOUD_GRID_OFFSET;

        dummy.position.set(worldX, CLOUD_HEIGHT, worldZ);
        dummy.updateMatrix();
        cloudInstancedMesh.setMatrixAt(i, dummy.matrix);

        basePosData[i * 2 + 0] = worldX;
        basePosData[i * 2 + 1] = worldZ;

        // AO: encode neighbor presence for each side
        const px = hasNeighbor(occupancy, cell.x, cell.z, 1, 0) ? 1.0 : 0.0;
        const nx = hasNeighbor(occupancy, cell.x, cell.z, -1, 0) ? 1.0 : 0.0;
        const pz = hasNeighbor(occupancy, cell.x, cell.z, 0, 1) ? 1.0 : 0.0;
        const nz = hasNeighbor(occupancy, cell.x, cell.z, 0, -1) ? 1.0 : 0.0;
        aoData[i * 4 + 0] = px;
        aoData[i * 4 + 1] = nx;
        aoData[i * 4 + 2] = pz;
        aoData[i * 4 + 3] = nz;
    }

    cloudInstancedMesh.instanceMatrix.needsUpdate = true;
    
    // Store AO data as an instanced buffer attribute
    const aoAttr = new THREE.InstancedBufferAttribute(aoData, 4);
    cloudInstancedMesh.geometry.setAttribute('aNeighborAO', aoAttr);

    // Store base positions for seamless GPU wrapping
    const basePosAttr = new THREE.InstancedBufferAttribute(basePosData, 2);
    cloudInstancedMesh.geometry.setAttribute('aBasePos', basePosAttr);

    cloudsGroup.add(cloudInstancedMesh);
    console.log('☁️ BSL 10.1.5 Authentic 3D Blocky Volumetric Clouds initialized with seamless continuous wrapping.');
}

function buildProceduralClouds() {
    const cells = [];
    for (let z = 0; z < CLOUD_GRID_SIZE; z++) {
        for (let x = 0; x < CLOUD_GRID_SIZE; x++) {
            const nx = x / CLOUD_GRID_SIZE;
            const nz = z / CLOUD_GRID_SIZE;
            const val = Math.sin(nx * 12.5) * Math.cos(nz * 8.3) * 0.5
                      + Math.sin(nx * 25.1 + nz * 15.7) * 0.25
                      + Math.sin(nx * 5.2 + 0.3) * Math.cos(nz * 4.1 + 0.7) * 0.25;
            if (val > 0.15) {
                cells.push({ x, z });
            }
        }
    }
    const occupancy = buildOccupancySet(cells);
    buildCloudInstances(cells, occupancy);
    console.log(`☁️ Procedural fallback: ${cloudInstanceCount} cloud blocks.`);
}

function createBSLCloudMaterial() {
    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false, // Prevents sorting bugs, we discard internal faces instead
        depthTest: true,
        side: THREE.FrontSide,
        fog: false
    });

    const cloudPositionShader = Fn(() => {
        const basePos = attribute('aBasePos', 'vec2');

        // Total displacement relative to camera
        const totalPos = basePos.add(uWindOffset).sub(uCameraXZ);

        const halfWidth = float(CLOUD_GRID_OFFSET);
        const fullWidth = float(CLOUD_GRID_SIZE * CLOUD_BLOCK_SIZE);

        // Modulo wrap relative position into [-halfWidth, +halfWidth]
        const norm = totalPos.add(halfWidth).div(fullWidth);
        const wrappedRel = fract(norm).mul(fullWidth).sub(halfWidth);

        // Target world XZ position
        const targetWorldXZ = uCameraXZ.add(wrappedRel);
        const shiftXZ = targetWorldXZ.sub(basePos);

        return positionLocal.add(vec3(shiftXZ.x, float(0.0), shiftXZ.y));
    });

    const cloudShader = Fn(() => {
        const worldPos = positionWorld;
        const normal = normalLocal;

        // ─── 0. Discard internal faces to prevent transparent grid artifacts ───
        const neighborAO = attribute('aNeighborAO', 'vec4');
        const isPx = step(float(0.5), normal.x);
        const isNx = step(float(0.5), normal.x.negate());
        const isPz = step(float(0.5), normal.z);
        const isNz = step(float(0.5), normal.z.negate());

        const hasPxNeighbor = step(float(0.5), neighborAO.x);
        const hasNxNeighbor = step(float(0.5), neighborAO.y);
        const hasPzNeighbor = step(float(0.5), neighborAO.z);
        const hasNzNeighbor = step(float(0.5), neighborAO.w);

        const isInternalFace = isPx.mul(hasPxNeighbor)
            .add(isNx.mul(hasNxNeighbor))
            .add(isPz.mul(hasPzNeighbor))
            .add(isNz.mul(hasNzNeighbor));

        isInternalFace.greaterThan(0.5).discard();


        // ─── 1. BSL cloudGradient: vertical position within cloud slab ───
        const isTop = smoothstep(float(0.3), float(0.7), normal.y);
        const isBottom = smoothstep(float(0.3), float(0.7), normal.y.negate());
        const cloudGradient = mix(float(0.5), float(1.0), isTop).sub(isBottom.mul(float(0.5)));

        // ─── 2. BSL View-Light Dot Products ───
        const toCamera = normalize(uCameraWorldPos.sub(worldPos));
        const VoL = dot(toCamera, uSunDirection);
        const halfVoL = VoL.mul(0.5).add(0.5);
        const halfVoLSqr = halfVoL.mul(halfVoL);

        // ─── 3. BSL sampleLighting ───
        const lightingExponent = halfVoLSqr.mul(1.125).add(0.875);
        const sampleLighting = pow(max(cloudGradient, float(0.01)), lightingExponent).mul(0.8).add(0.2);

        // ─── 4. BSL Forward Mie Scattering ───
        const scattering = pow(halfVoL, float(6.0));

        // ─── 5. BSL Cloud Color Mixing ───
        // Base cloud albedo keeps the cloud volume body natural and diffuse
        const cloudAlbedo = vec3(0.88, 0.89, 0.92);
        const cloudAmbientCol = cloudAlbedo.mul(uAmbientColor).mul(
            uSunVisibility.mul(0.3).add(0.5)
        );
        const cloudLightCol = cloudAlbedo.mul(uSunColor).mul(
            scattering.mul(0.85).add(0.85)
        );
        const cloudColor = mix(cloudAmbientCol, cloudLightCol, sampleLighting);

        // ─── 6. Mie rim highlight on edges ───
        const nDotV = abs(dot(normal, toCamera));
        const edgeFactor = float(1.0).sub(nDotV);
        const mieRim = edgeFactor.mul(scattering).mul(float(0.35));
        const finalColor = mix(cloudColor, uSunColor, mieRim);

        // ─── 7. BSL CLOUD_REVEAL — Sun & Moon Parting ───
        // Fix: Use whichever celestial body is currently above the horizon (sun or moon)
        // so we don't get holes blasted on the opposite side of the world at night
        const celestialDir = mix(uSunDirection.negate(), uSunDirection, step(float(0.0), uSunDirection.y));
        const VoCelestial = dot(toCamera, celestialDir);
        const celestialCoverage = pow(clamp(VoCelestial.mul(2.0).sub(1.0), float(0.0), float(1.0)), float(12.0));

        // Spatial deck parting uses the active celestial body
        const celestialSafeY = max(abs(celestialDir.y), float(0.07));
        const celestialPlaneX = celestialDir.x.mul(CLOUD_HEIGHT).div(celestialSafeY);
        const celestialPlaneZ = celestialDir.z.mul(CLOUD_HEIGHT).div(celestialSafeY);
        const cloudRelX = worldPos.x.sub(uCameraWorldPos.x).sub(celestialPlaneX);
        const cloudRelZ = worldPos.z.sub(uCameraWorldPos.z).sub(celestialPlaneZ);
        const distToCelestialOnDeck = length(vec2(cloudRelX, cloudRelZ));

        const partRadius = float(160.0);
        const partFalloff = float(300.0);
        const deckPartFactor = smoothstep(partRadius, partFalloff, distToCelestialOnDeck);

        const celestialPartAlpha = float(1.0).sub(celestialCoverage.mul(float(0.85)));
        const combinedPart = celestialPartAlpha.mul(deckPartFactor);

        // ─── 8. BSL Horizon Fade ───
        const VoU = toCamera.y.negate(); 
        const horizonFade = clamp(
            float(1.0).sub(
                smoothstep(float(0.02), float(0.15), abs(VoU))
            ).oneMinus(),
            float(0.0), float(1.0)
        );

        // ─── 9. Distance Fade ───
        const camRelX = worldPos.x.sub(uCameraWorldPos.x);
        const camRelZ = worldPos.z.sub(uCameraWorldPos.z);
        const horizDist = length(vec2(camRelX, camRelZ));
        const distanceFade = float(1.0).sub(smoothstep(float(900.0), float(1450.0), horizDist));

        const skyBlend = smoothstep(float(700.0), float(1300.0), horizDist);
        const blendedColor = mix(finalColor, uSkyColor, skyBlend.mul(float(0.55)));

        // ─── 10. BSL Final Alpha ───
        const baseAlpha = float(0.89); // BSL CLOUD_OPACITY
        const finalAlpha = baseAlpha
            .mul(distanceFade)
            .mul(combinedPart)
            .mul(horizonFade);

        return vec4(blendedColor, finalAlpha);
    });

    material.positionNode = cloudPositionShader();
    material.colorNode = cloudShader();
    return material;
}

export function updateCloudsAtmosphere(sunWorldPos, atmosphere) {
    if (!sunWorldPos || !atmosphere) return;

    const sunDir = sunWorldPos.clone().normalize();
    uSunDirection.value.copy(sunDir);

    if (atmosphere.sunColor) uSunColor.value.copy(atmosphere.sunColor);
    if (atmosphere.ambientColor) uAmbientColor.value.copy(atmosphere.ambientColor);
    if (atmosphere.skyColor) uSkyColor.value.copy(atmosphere.skyColor);

    uSunVisibility.value = Math.max(0.0, Math.min(1.0, sunDir.y * 3.0 + 0.3));
}

export function updateClouds(delta, cameraPos, sunWorldPos) {
    if (!cloudsGroup || !cloudInstancedMesh) return;

    if (cameraPos) {
        uCameraWorldPos.value.copy(cameraPos);
        uCameraXZ.value.set(cameraPos.x, cameraPos.z);
    }

    // Continuous wind drift towards the mountain horizon (+X forward, +Z cross-breeze)
    windX += delta * WIND_SPEED_X;
    windZ += delta * WIND_SPEED_Z;

    const tileWidth = CLOUD_GRID_SIZE * CLOUD_BLOCK_SIZE;
    if (windX >= tileWidth) windX -= tileWidth;
    if (windX < 0) windX += tileWidth;
    if (windZ >= tileWidth) windZ -= tileWidth;
    if (windZ < 0) windZ += tileWidth;

    uWindOffset.value.set(windX, windZ);

    if (sunWorldPos) {
        uSunDirection.value.copy(sunWorldPos).normalize();
    }
}
