import * as THREE from 'three/webgpu';
import { initTorchSystem, updateTorch, getTorchHolder, getTorchLight } from './torch.js';

/**
 * 🧤 Authentic Minecraft Steve First-Person Arms & Held Clock / Torch Rig
 * 
 * Features:
 * - Pixel-accurate Minecraft Steve arm textures (cyan short-sleeve with cuff + tanned skin)
 * - Proportional 4x12x4 voxel arm geometry with nearest-neighbor texture filtering
 * - Dual-mode holding system:
 *     * Day Mode: Two-handed central clock hold (calibrated by developer)
 *     * Night Mode: Clock in Left Hand (Off-hand) + Lit Torch in Right Hand (Main-hand)
 * - Classic Minecraft item equip animation (arms dip down out of view, swap items, and rise back up)
 * - 3 Selectable Torch options:
 *     1. Code procedural voxel torch with custom pixel textures
 *     2. Code torch with authentic Minecraft texture extracted from game files (torch_on.png)
 *     3. 3D GLTF Model loaded from /3D models/torch/scene.gltf
 * - Organic idle breathing bob and smooth camera-look inertial sway
 */

let handsRoot = null;
let armsGroup = null;
let clockHolderRef = null;
let leftArmMesh = null;
let rightArmMesh = null;
let torchHolderRef = null;
let torchSystemRef = null;

// Idle animation & sway tracking state
let idleTime = 0;
let previousCamRotation = new THREE.Euler();
let swayTargetX = 0;
let swayTargetY = 0;
let currentSwayX = 0;
let currentSwayY = 0;

// Minecraft Equip Swap State
let currentEquipMode = 'day'; // 'day' | 'night'
let targetEquipMode = 'day';
let isEquipping = false;
let equipProgress = 1.0;
let equipDip = 0.0;
let isGizmoActive = false;
let manualEquipOverride = null; // null = auto day/night, 'day' | 'night' = manual lock

// 📐 Calibrated Poses
const POSE_DAY = {
    clockPos: new THREE.Vector3(0.000, 0.050, -0.060),
    clockRot: new THREE.Euler(2.997, -0.005, -3.124),
    leftArmPos: new THREE.Vector3(-0.30, -0.04, 0.02),
    leftArmRot: new THREE.Euler(-1.12, -0.32, 0.58),
    rightArmPos: new THREE.Vector3(0.30, -0.04, 0.02),
    rightArmRot: new THREE.Euler(-1.12, 0.32, -0.58),
    torchVisible: false
};

const POSE_NIGHT = {
    // Clock moved to left hand (off-hand) - calibrated by user
    clockPos: new THREE.Vector3(-0.352, 0.281, -0.122),
    clockRot: new THREE.Euler(3.132, -0.419, -3.110),
    leftArmPos: new THREE.Vector3(-0.30, -0.04, 0.02),
    leftArmRot: new THREE.Euler(-1.12, -0.32, 0.58),
    // Right arm holding lit 3D torch - calibrated by user
    rightArmPos: new THREE.Vector3(0.28, -0.08, 0.04),
    rightArmRot: new THREE.Euler(-1.18, 0.18, -0.22),
    torchPos: new THREE.Vector3(0.336, 0.062, -0.102),
    torchRot: new THREE.Euler(-0.023, -0.153, -0.106),
    torchVisible: true
};

/**
 * Generates a crisp 4x12 pixel canvas texture for Steve's arm sides:
 * - Rows 0 - 3 (at -Y / base near player): Steve's classic teal sleeve with cuff hem
 * - Rows 4 - 11 (at +Y / reaching toward clock): Steve's shaded tanned skin forearm and hand
 */
function createArmSideTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 12;
    const ctx = canvas.getContext('2d');

    const pixels = [
        // Sleeve (Rows 0 - 3) - base near player body
        ['#009ca0', '#00a8aa', '#009ea0', '#009294'],
        ['#008e90', '#009ea0', '#009698', '#00888a'],
        ['#008284', '#009294', '#008a8c', '#007e80'],
        ['#006a6c', '#007678', '#006e70', '#006062'], // Sleeve cuff hem border

        // Forearm & Hand Skin (Rows 4 - 11) - reaching toward hand
        ['#b27845', '#c68c53', '#bd824d', '#aa6e3b'],
        ['#c68c53', '#d2985d', '#c68c53', '#b87e49'],
        ['#bd814a', '#c68c53', '#c68c53', '#af733f'],
        ['#c68c53', '#d59a60', '#c68c53', '#b87e49'],
        ['#b27845', '#c68c53', '#bd814a', '#a86a37'],
        ['#c68c53', '#c68c53', '#d2985d', '#b87e49'],
        ['#a86a37', '#b87e49', '#b27845', '#9b5f2e'], // Knuckle crease
        ['#c68c53', '#d2985d', '#c68c53', '#aa6e3b']  // Hand edge
    ];

    for (let y = 0; y < 12; y++) {
        for (let x = 0; x < 4; x++) {
            ctx.fillStyle = pixels[y][x];
            ctx.fillRect(x, y, 1, 1);
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
}

function createArmSleeveBaseTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext('2d');

    const basePixels = [
        ['#009ca0', '#00a2a4', '#009698', '#009ea0'],
        ['#008e90', '#00989a', '#008c8e', '#009294'],
        ['#009496', '#009ea0', '#009092', '#00888a'],
        ['#008a8c', '#009294', '#008688', '#007e80']
    ];

    for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
            ctx.fillStyle = basePixels[y][x];
            ctx.fillRect(x, y, 1, 1);
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
}

function createArmHandTipTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext('2d');

    const tipPixels = [
        ['#b87e49', '#c68c53', '#c68c53', '#aa6e3b'],
        ['#c68c53', '#d0965b', '#bd814a', '#a06635'],
        ['#b27845', '#bd814a', '#b27845', '#9b5f2e'],
        ['#a86a37', '#b87e49', '#aa6e3b', '#925727']
    ];

    for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
            ctx.fillStyle = tipPixels[y][x];
            ctx.fillRect(x, y, 1, 1);
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
}

function createSteveArm() {
    const armGeom = new THREE.BoxGeometry(0.16, 0.48, 0.16);

    const sideTex = createArmSideTexture();
    const sleeveTex = createArmSleeveBaseTexture();
    const handTex = createArmHandTipTexture();

    const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.85, metalness: 0.05 });
    const handTipMat = new THREE.MeshStandardMaterial({ map: handTex, roughness: 0.85, metalness: 0.05 });
    const sleeveBaseMat = new THREE.MeshStandardMaterial({ map: sleeveTex, roughness: 0.85, metalness: 0.05 });

    const materials = [sideMat, sideMat, handTipMat, sleeveBaseMat, sideMat, sideMat];
    return new THREE.Mesh(armGeom, materials);
}

/**
 * Applies a pose immediately
 */
function applyPose(pose) {
    if (clockHolderRef && pose.clockPos && pose.clockRot) {
        clockHolderRef.position.copy(pose.clockPos);
        clockHolderRef.rotation.copy(pose.clockRot);
    }
    if (leftArmMesh && pose.leftArmPos && pose.leftArmRot) {
        leftArmMesh.position.copy(pose.leftArmPos);
        leftArmMesh.rotation.copy(pose.leftArmRot);
    }
    if (rightArmMesh && pose.rightArmPos && pose.rightArmRot) {
        rightArmMesh.position.copy(pose.rightArmPos);
        rightArmMesh.rotation.copy(pose.rightArmRot);
    }
    if (torchHolderRef) {
        torchHolderRef.visible = Boolean(pose.torchVisible);
        if (pose.torchPos) torchHolderRef.position.copy(pose.torchPos);
        if (pose.torchRot) torchHolderRef.rotation.copy(pose.torchRot);
    }
}

/**
 * Initializes Steve's First-Person Arms, Held Clock, and Torch System
 */
export async function initFirstPersonHands(camera, scene, clockModel, modelLoader) {
    handsRoot = new THREE.Group();
    handsRoot.name = 'FirstPersonHandsRoot';

    armsGroup = new THREE.Group();
    armsGroup.name = 'ArmsGroup';
    // Pivot calibrated by developer
    armsGroup.position.set(-0.004, -0.318, -0.548);
    armsGroup.rotation.set(0.000, 0.000, 0.000);
    armsGroup.scale.set(1.000, 1.000, 1.000);

    // 🧤 Left Arm (Off-Hand)
    leftArmMesh = createSteveArm();
    leftArmMesh.name = 'SteveLeftArm';
    armsGroup.add(leftArmMesh);

    // 🧤 Right Arm (Main-Hand)
    rightArmMesh = createSteveArm();
    rightArmMesh.name = 'SteveRightArm';
    armsGroup.add(rightArmMesh);

    // ⏰ Held 3D Clock Holder
    if (clockModel) {
        clockHolderRef = new THREE.Group();
        clockHolderRef.name = 'HeldClockHolder';

        const box = new THREE.Box3().setFromObject(clockModel);
        const center = box.getCenter(new THREE.Vector3());
        clockModel.position.sub(center);

        clockHolderRef.add(clockModel);
        clockHolderRef.scale.set(0.400, 0.400, 0.400);

        armsGroup.add(clockHolderRef);
    }

    // 🕯️ Initialize Unified Torch System (3 Modes)
    torchSystemRef = await initTorchSystem(modelLoader);
    torchHolderRef = torchSystemRef.torchHolder;
    armsGroup.add(torchHolderRef);

    // Set initial pose (Night mode: Clock in left hand + 3D Torch in right hand)
    applyPose(POSE_NIGHT);
    currentEquipMode = 'night';

    handsRoot.add(armsGroup);

    // Attach hands directly to camera
    camera.add(handsRoot);
    if (!scene.children.includes(camera)) {
        scene.add(camera);
    }

    handsRoot.position.set(0, 0, 0);
    handsRoot.visible = true;

    previousCamRotation.copy(camera.rotation);

    console.log('🧤 Steve First-Person Arms, Held Clock & 3D Torch Rig initialized successfully.');
    return {
        handsRoot,
        armsGroup,
        clockHolder: clockHolderRef,
        leftArm: leftArmMesh,
        rightArm: rightArmMesh,
        torchHolder: torchHolderRef,
        setEquipMode,
        toggleEquipMode
    };
}

/**
 * Triggers the authentic Minecraft item equip dip/swap animation
 * @param {'day' | 'night'} mode
 * @param {boolean} [immediate=false]
 */
export function setEquipMode(mode, immediate = false) {
    if (mode !== 'day' && mode !== 'night') return;
    if (immediate) {
        currentEquipMode = mode;
        targetEquipMode = mode;
        isEquipping = false;
        equipProgress = 1.0;
        equipDip = 0.0;
        applyPose(mode === 'night' ? POSE_NIGHT : POSE_DAY);
        return;
    }

    if (mode === currentEquipMode && !isEquipping) return;

    targetEquipMode = mode;
    isEquipping = true;
    equipProgress = 0.0;
    console.log(`🧤 Minecraft Item Equip: Swapping to [${mode.toUpperCase()}] mode...`);
}

/**
 * Toggles between Day (2-handed clock) and Night (Clock + Torch)
 */
export function toggleEquipMode() {
    const nextMode = currentEquipMode === 'day' ? 'night' : 'day';
    manualEquipOverride = nextMode;
    setEquipMode(nextMode);
    return nextMode;
}

export function setGizmoActive(active) {
    isGizmoActive = Boolean(active);
    if (isGizmoActive && armsGroup) {
        armsGroup.position.set(-0.004, -0.318, -0.548);
        armsGroup.rotation.set(0.000, 0.000, 0.000);
        armsGroup.scale.set(1.000, 1.000, 1.000);
    }
}

/**
 * Updates hands idle breathing, camera inertia sway, Minecraft equip swap dip, and torch animation
 */
export function updateFirstPersonHands(delta, camera, simulatedHour = 12.0, weather = 'clear') {
    if (!handsRoot || !handsRoot.visible || !armsGroup) return;

    idleTime += delta;

    // 1. 🌅 Automatic Day/Night Equip Swap Trigger (if not manually overridden)
    if (manualEquipOverride === null && !isGizmoActive) {
        const isNightTime = (simulatedHour >= 18.2 || simulatedHour < 5.5);
        const desiredMode = isNightTime ? 'night' : 'day';
        if (desiredMode !== currentEquipMode && !isEquipping) {
            setEquipMode(desiredMode);
        }
    }

    // 2. 🎬 Minecraft Equip Animation (Arms dip down out of view, swap items, and rise back up)
    if (isEquipping) {
        equipProgress += delta * 2.6; // Total duration ~0.38 seconds
        if (equipProgress < 0.5) {
            // Phase 1: Dip down below screen (ease-in)
            const p = equipProgress / 0.5;
            equipDip = Math.sin(p * (Math.PI / 2)) * 0.40;
        } else {
            // Midpoint: Swap item configuration while hands are off-screen!
            if (currentEquipMode !== targetEquipMode) {
                currentEquipMode = targetEquipMode;
                applyPose(currentEquipMode === 'night' ? POSE_NIGHT : POSE_DAY);
            }
            // Phase 2: Rise back up into view (ease-out)
            const p = (equipProgress - 0.5) / 0.5;
            equipDip = Math.cos(p * (Math.PI / 2)) * 0.40;
        }

        if (equipProgress >= 1.0) {
            isEquipping = false;
            equipProgress = 1.0;
            equipDip = 0.0;
        }
    }

    // 3. 🕯️ Update Torch Flame & Flicker
    updateTorch(delta, idleTime);

    // Pause breathing and inertia sway while developer is actively transforming/posing limbs with gizmo
    if (isGizmoActive) return;

    // 4. 🫁 Organic Breathing Bobbing
    const breathY = Math.sin(idleTime * 1.6) * 0.006;
    const breathRotX = Math.sin(idleTime * 1.6) * 0.008;
    const breathRotZ = Math.cos(idleTime * 0.8) * 0.004;

    // 5. 🌀 Camera Inertial Sway
    if (camera) {
        const deltaYaw = camera.rotation.y - previousCamRotation.y;
        const deltaPitch = camera.rotation.x - previousCamRotation.x;
        swayTargetX = THREE.MathUtils.clamp(-deltaYaw * 0.45, -0.05, 0.05);
        swayTargetY = THREE.MathUtils.clamp(deltaPitch * 0.35, -0.04, 0.04);
        previousCamRotation.copy(camera.rotation);
    }

    currentSwayX += (swayTargetX - currentSwayX) * Math.min(1.0, delta * 12.0);
    currentSwayY += (swayTargetY - currentSwayY) * Math.min(1.0, delta * 12.0);
    swayTargetX *= 0.88;
    swayTargetY *= 0.88;

    // Apply combined equip dip + breathing + inertial sway relative to base position (-0.004, -0.318, -0.548)
    armsGroup.position.x = -0.004 + currentSwayX;
    armsGroup.position.y = -0.318 - equipDip + breathY + currentSwayY;
    armsGroup.position.z = -0.548;
    armsGroup.rotation.x = breathRotX - currentSwayY * 0.5;
    armsGroup.rotation.z = breathRotZ - currentSwayX * 0.6;
}

export function setHandsVisible(visible) {
    if (handsRoot) {
        handsRoot.visible = visible !== undefined ? Boolean(visible) : !handsRoot.visible;
    }
}

export function setHandsOffset(x, y, z, rotX, rotY, rotZ) {
    if (!armsGroup) return;
    if (x !== undefined) armsGroup.position.x = x;
    if (y !== undefined) armsGroup.position.y = y;
    if (z !== undefined) armsGroup.position.z = z;
    if (rotX !== undefined) armsGroup.rotation.x = rotX;
    if (rotY !== undefined) armsGroup.rotation.y = rotY;
    if (rotZ !== undefined) armsGroup.rotation.z = rotZ;
}

export function getHandsGroup() {
    return armsGroup;
}

export function getHeldClockHolder() {
    return clockHolderRef;
}

export function getTorchHolderRef() {
    return torchHolderRef;
}

export { getTorchHolder, getTorchLight };
