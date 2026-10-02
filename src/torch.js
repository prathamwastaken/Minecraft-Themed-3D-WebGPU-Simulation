import * as THREE from 'three/webgpu';

/**
 * 🕯️ 3D Minecraft Torch System (Authentic 3D GLTF Model)
 * 
 * Loaded directly from /3D models/torch/scene.gltf
 * - High quality voxel 3D mesh with authentic pixel texturing
 * - Nearest-neighbor texture filtering for crisp pixel art fidelity
 * - Handle base centered at pivot (0, 0, 0) for intuitive rotation
 * - Warm flickering point light & rising micro-smoke particles at flame tip
 */

let torchHolder = null;
let torchModel = null;
let torchLight = null;
let flameParticles = [];

/**
 * Loads and calibrates the authentic 3D GLTF Torch Model
 */
async function loadGLTFTorch(loader) {
    const group = new THREE.Group();
    group.name = 'GLTFTorch';

    try {
        const gltf = await loader.loadAsync('/3D models/torch/scene.gltf');
        const model = gltf.scene;

        model.traverse((child) => {
            if (child.isMesh && child.material) {
                const mats = Array.isArray(child.material) ? child.material : [child.material];
                mats.forEach(mat => {
                    mat.roughness = 0.85;
                    mat.metalness = 0.0;
                    if (mat.map) {
                        mat.map.magFilter = THREE.NearestFilter;
                        mat.map.minFilter = THREE.NearestFilter;
                        mat.map.generateMipmaps = false;
                        mat.map.needsUpdate = true;
                    }
                    if (mat.emissiveMap) {
                        mat.emissiveMap.magFilter = THREE.NearestFilter;
                        mat.emissiveMap.minFilter = THREE.NearestFilter;
                        mat.emissiveIntensity = 0.95;
                    }
                });
            }
        });

        // Compute bounds to normalize pivot and scale
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());

        // Target height ~0.26m (proportional to Steve's forearm and clock)
        const targetHeight = 0.26;
        const maxDim = Math.max(size.x, size.y, size.z);
        const scaleFactor = targetHeight / (maxDim > 0.001 ? maxDim : 1);
        model.scale.set(scaleFactor, scaleFactor, scaleFactor);

        // Center X and Z at pivot, and place base of handle at Y = 0
        const updatedBox = new THREE.Box3().setFromObject(model);
        const updatedCenter = updatedBox.getCenter(new THREE.Vector3());
        model.position.x -= updatedCenter.x;
        model.position.z -= updatedCenter.z;
        model.position.y -= updatedBox.min.y;

        group.add(model);
        torchModel = model;
        console.log('✅ 3D GLTF Minecraft Torch Model loaded and calibrated successfully.');
    } catch (err) {
        console.error('Failed to load 3D GLTF Torch Model:', err);
    }

    return group;
}

/**
 * Initializes the 3D Torch System
 */
export async function initTorchSystem(modelLoader) {
    torchHolder = new THREE.Group();
    torchHolder.name = 'TorchHolder';

    // Load 3D GLTF Model
    if (modelLoader) {
        const torch3DGroup = await loadGLTFTorch(modelLoader);
        torchHolder.add(torch3DGroup);
    }

    // 🕯️ Authentic Torch Fire Glow Light (warm point light at flame tip)
    torchLight = new THREE.PointLight(0xff9933, 1.0, 3.5, 1.8);
    torchLight.name = 'TorchFlameLight';
    torchLight.position.set(0.0, 0.38, 0.0); // Aligned with visible flame tip of 3D model
    torchHolder.add(torchLight);

    // Micro ember / smoke particles rising from flame
    const particleGeom = new THREE.BoxGeometry(0.008, 0.008, 0.008);
    const particleMat = new THREE.MeshBasicMaterial({ color: 0x2e241c, transparent: true, opacity: 0.65 });
    for (let i = 0; i < 4; i++) {
        const p = new THREE.Mesh(particleGeom, particleMat);
        p.position.set(
            (Math.random() - 0.5) * 0.02,
            0.38 + Math.random() * 0.06,
            (Math.random() - 0.5) * 0.02
        );
        p.userData = {
            baseY: 0.38,
            speedY: 0.04 + Math.random() * 0.03,
            life: Math.random()
        };
        flameParticles.push(p);
        torchHolder.add(p);
    }

    // Default orientation when held in right hand (calibrated by user)
    torchHolder.position.set(0.336, 0.062, -0.102);
    torchHolder.rotation.set(-0.023, -0.153, -0.106);
    torchHolder.scale.set(1.000, 1.000, 1.000);

    return {
        torchHolder,
        torchModel,
        torchLight
    };
}

/**
 * Updates torch flame flicker and smoke particles
 */
export function updateTorch(delta, time, intensityMultiplier = 1.0) {
    if (!torchHolder || !torchHolder.visible || intensityMultiplier <= 0.001) {
        if (torchLight) torchLight.intensity = 0;
        return;
    }

    // Organic Minecraft fire flicker
    if (torchLight) {
        const flicker = (0.95 + Math.sin(time * 15.0) * 0.08 + Math.cos(time * 26.0) * 0.06) * intensityMultiplier;
        torchLight.intensity = flicker;
    }

    // Animate drifting micro-smoke particles
    for (let i = 0; i < flameParticles.length; i++) {
        const p = flameParticles[i];
        p.userData.life += delta * 1.4;
        p.position.y += p.userData.speedY * delta;
        p.material.opacity = Math.max(0.0, 0.65 - p.userData.life * 0.65);

        if (p.userData.life >= 1.0) {
            p.userData.life = 0;
            p.position.y = p.userData.baseY;
            p.position.x = (Math.random() - 0.5) * 0.02;
            p.position.z = (Math.random() - 0.5) * 0.02;
        }
    }
}

export function getTorchHolder() {
    return torchHolder;
}

export function getTorchLight() {
    return torchLight;
}
