import * as THREE from 'three/webgpu';

// 🌸 Authentic Minecraft Cherry Blossom Petal Particle System
let petalsMesh = null;
let petalsGroup = null;
let petalData = [];
const PETAL_COUNT = 240;

// Local Particle Spawn Box (Relative to petalsGroup origin)
const SPAWN_MIN_X = -4.0;
const SPAWN_MAX_X = 4.0;
const SPAWN_MIN_Y = 1.0;
const SPAWN_MAX_Y = 4.5;
const SPAWN_MIN_Z = -4.0;
const SPAWN_MAX_Z = 4.0;

// Local floor and drift limits
const FLOOR_Y = -4.0;
const MAX_X = 8.0;
const MAX_Z = 8.0;

function createSakuraPetalTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, 16, 16);

    // Dark cherry pink pixel outline
    ctx.fillStyle = '#db6e8e';
    ctx.fillRect(4, 3, 7, 9);
    ctx.fillRect(3, 4, 9, 7);

    // Core pastel sakura pink body
    ctx.fillStyle = '#fca3b7';
    ctx.fillRect(4, 4, 7, 7);

    // Subtle light petal highlight
    ctx.fillStyle = '#ffccd7';
    ctx.fillRect(5, 5, 3, 3);

    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    return texture;
}

export function initSakuraPetals(scene) {
    if (petalsGroup) {
        scene.remove(petalsGroup);
        if (petalsMesh) {
            if (petalsMesh.geometry) petalsMesh.geometry.dispose();
            if (petalsMesh.material) petalsMesh.material.dispose();
        }
    }

    petalsGroup = new THREE.Group();
    // 🌸 Calibrated position aligned with Cherry Tree canopy
    petalsGroup.position.set(7.39, -0.44, -11.81);

    const geometry = new THREE.PlaneGeometry(0.13, 0.13);
    const texture = createSakuraPetalTexture();

    petalMaterial = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        alphaTest: 0.1,
        depthWrite: true,
        side: THREE.DoubleSide,
        fog: false
    });

    petalsMesh = new THREE.InstancedMesh(geometry, petalMaterial, PETAL_COUNT);
    petalsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    petalsMesh.frustumCulled = false; // Always render petals around the viewport

    petalData = [];

    const dummy = new THREE.Object3D();

    for (let i = 0; i < PETAL_COUNT; i++) {
        const x = SPAWN_MIN_X + Math.random() * (SPAWN_MAX_X - SPAWN_MIN_X);
        const y = SPAWN_MIN_Y + Math.random() * (SPAWN_MAX_Y - SPAWN_MIN_Y);
        const z = SPAWN_MIN_Z + Math.random() * (SPAWN_MAX_Z - SPAWN_MIN_Z);

        const data = {
            x,
            y,
            z,
            // Downward fall speed (gentle air resistance glide)
            fallSpeed: 0.35 + Math.random() * 0.45,
            // Base wind drift towards the horizon / valley (+X, +Z)
            windSpeedX: 0.25 + Math.random() * 0.35,
            windSpeedZ: 0.15 + Math.random() * 0.25,
            // Flutter & oscillation frequencies
            swayFreq: 1.5 + Math.random() * 2.0,
            swayAmp: 0.15 + Math.random() * 0.25,
            phase: Math.random() * Math.PI * 2,
            // 3D tumble rotations
            rotX: Math.random() * Math.PI * 2,
            rotY: Math.random() * Math.PI * 2,
            rotZ: Math.random() * Math.PI * 2,
            rotSpeedX: (Math.random() - 0.5) * 1.5,
            rotSpeedY: (Math.random() - 0.5) * 2.0,
            rotSpeedZ: (Math.random() - 0.5) * 1.8,
            scale: 0.8 + Math.random() * 0.4
        };

        dummy.position.set(data.x, data.y, data.z);
        dummy.rotation.set(data.rotX, data.rotY, data.rotZ);
        dummy.scale.setScalar(data.scale);
        dummy.updateMatrix();

        petalsMesh.setMatrixAt(i, dummy.matrix);
        petalData.push(data);
    }

    petalsMesh.instanceMatrix.needsUpdate = true;
    petalsGroup.add(petalsMesh);
    scene.add(petalsGroup);

    console.log(`🌸 Sakura Petal System initialized with ${PETAL_COUNT} particles in petalsGroup.`);
    return petalsGroup;
}

const dummy = new THREE.Object3D();

export function updateSakuraPetals(delta, totalTime) {
    if (!petalsMesh || petalData.length === 0) return;

    const t = totalTime || performance.now() / 1000;

    for (let i = 0; i < PETAL_COUNT; i++) {
        const p = petalData[i];

        // 1. Gravity fall
        p.y -= p.fallSpeed * delta;

        // 2. Wind drift + harmonic wave sway
        const sway = Math.sin(t * p.swayFreq + p.phase) * p.swayAmp;
        const swayZ = Math.cos(t * (p.swayFreq * 0.8) + p.phase) * (p.swayAmp * 0.8);

        p.x += (p.windSpeedX + sway) * delta;
        p.z += (p.windSpeedZ + swayZ) * delta;

        // 3. Organic 3D fluttering rotation
        p.rotX += p.rotSpeedX * delta + sway * 0.05;
        p.rotY += p.rotSpeedY * delta;
        p.rotZ += p.rotSpeedZ * delta + swayZ * 0.05;

        // 4. Boundary check & seamless respawn
        if (p.y < FLOOR_Y || p.x > MAX_X || p.z > MAX_Z) {
            p.x = SPAWN_MIN_X + Math.random() * (SPAWN_MAX_X - SPAWN_MIN_X);
            p.y = SPAWN_MAX_Y - Math.random() * 1.0; // Respawn at the top of the local volume
            p.z = SPAWN_MIN_Z + Math.random() * (SPAWN_MAX_Z - SPAWN_MIN_Z);
            p.rotX = Math.random() * Math.PI * 2;
            p.rotY = Math.random() * Math.PI * 2;
            p.rotZ = Math.random() * Math.PI * 2;
        }

        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();

        petalsMesh.setMatrixAt(i, dummy.matrix);
    }

    petalsMesh.instanceMatrix.needsUpdate = true;
}

// 🌙 Day / Sunset / Night Color Transitions
let petalMaterial = null;
const startPetalColor = new THREE.Color(0xffffff);
const targetPetalColor = new THREE.Color(0xffffff);

export function setPetalsTintImmediate(tintColor) {
    if (petalMaterial && tintColor) {
        if (typeof tintColor === 'number') {
            petalMaterial.color.setHex(tintColor);
        } else {
            petalMaterial.color.copy(tintColor);
        }
        targetPetalColor.copy(petalMaterial.color);
        startPetalColor.copy(petalMaterial.color);
    }
}

export function setPetalsTargetTint(tintColor) {
    if (tintColor) {
        if (typeof tintColor === 'number') {
            targetPetalColor.setHex(tintColor);
        } else {
            targetPetalColor.copy(tintColor);
        }
    }
    if (petalMaterial) {
        startPetalColor.copy(petalMaterial.color);
    }
}

export function updatePetalLightingTransition(ease) {
    if (petalMaterial) {
        petalMaterial.color.copy(startPetalColor).lerp(targetPetalColor, ease);
    }
}

