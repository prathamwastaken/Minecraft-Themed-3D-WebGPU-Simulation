import * as THREE from 'three/webgpu';

/**
 * 🧤 Authentic Minecraft Steve First-Person Arms & Held Clock Rig
 * 
 * Features:
 * - Pixel-accurate Minecraft Steve arm textures (cyan short-sleeve with cuff + tanned skin)
 * - Proportional 4x12x4 voxel arm geometry with nearest-neighbor texture filtering
 * - Dual-arm natural holding pose (supporting the clock like a Minecraft map/compass)
 * - Organic idle breathing bob and smooth camera-look inertial sway
 */

let handsRoot = null;
let armsGroup = null;
let clockHolderRef = null;
let leftArmMesh = null;
let rightArmMesh = null;

// Idle animation & sway tracking state
let idleTime = 0;
let previousCamRotation = new THREE.Euler();
let swayTargetX = 0;
let swayTargetY = 0;
let currentSwayX = 0;
let currentSwayY = 0;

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

    // Ordered from shoulder/base (Y=0) to hand/wrist (Y=11)
    const pixels = [
        // Sleeve (Rows 0 - 3) - base near player body
        ['#009ca0', '#00a8aa', '#009ea0', '#009294'],
        ['#008e90', '#009ea0', '#009698', '#00888a'],
        ['#008284', '#009294', '#008a8c', '#007e80'],
        ['#006a6c', '#007678', '#006e70', '#006062'], // Sleeve cuff hem border

        // Forearm & Hand Skin (Rows 4 - 11) - reaching toward clock
        ['#b27845', '#c68c53', '#bd824d', '#aa6e3b'], // Forearm below sleeve
        ['#c68c53', '#d2985d', '#c68c53', '#b87e49'],
        ['#bd814a', '#c68c53', '#c68c53', '#af733f'],
        ['#c68c53', '#d59a60', '#c68c53', '#b87e49'],
        ['#b27845', '#c68c53', '#bd814a', '#a86a37'],
        ['#c68c53', '#c68c53', '#d2985d', '#b87e49'],
        ['#a86a37', '#b87e49', '#b27845', '#9b5f2e'], // Knuckle crease
        ['#c68c53', '#d2985d', '#c68c53', '#aa6e3b']  // Hand edge holding clock
    ];

    // Note: In Three.js default BoxGeometry, UV Y=0 maps to the -Y end and UV Y=1 maps to the +Y end.
    // In Canvas coordinates, y=0 is top. If flipY=false, canvas y=0 maps to UV Y=0 (-Y end).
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
    tex.flipY = false; // Ensures row 0 (sleeve) is at -Y (torso) and row 11 (hand) is at +Y (clock)!
    tex.needsUpdate = true;
    return tex;
}

/**
 * Generates a 4x4 pixel canvas texture for the sleeve base (-Y end):
 * Solid teal sleeve interior
 */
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

/**
 * Generates a 4x4 pixel canvas texture for the hand end (+Y end):
 * Tanned skin tones
 */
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

/**
 * Creates Steve's textured arm mesh with authentic proportions (4x12x4 voxel scale)
 */
function createSteveArm() {
    // 4 x 12 x 4 Minecraft voxel proportions (0.16 x 0.48 x 0.16)
    const armGeom = new THREE.BoxGeometry(0.16, 0.48, 0.16);

    const sideTex = createArmSideTexture();
    const sleeveTex = createArmSleeveBaseTexture();
    const handTex = createArmHandTipTexture();

    const sideMat = new THREE.MeshStandardMaterial({
        map: sideTex,
        roughness: 0.85,
        metalness: 0.05
    });
    const handTipMat = new THREE.MeshStandardMaterial({
        map: handTex,
        roughness: 0.85,
        metalness: 0.05
    });
    const sleeveBaseMat = new THREE.MeshStandardMaterial({
        map: sleeveTex,
        roughness: 0.85,
        metalness: 0.05
    });

    // Three.js BoxGeometry material array: [+X, -X, +Y (Hand), -Y (Sleeve), +Z, -Z]
    const materials = [sideMat, sideMat, handTipMat, sleeveBaseMat, sideMat, sideMat];
    const armMesh = new THREE.Mesh(armGeom, materials);
    return armMesh;
}

/**
 * Initializes Steve's First-Person Arms & Held Clock Rig
 * @param {THREE.Camera} camera - Player's first-person camera
 * @param {THREE.Scene} scene - Active 3D scene
 * @param {THREE.Object3D} clockModel - Loaded Minecraft clock 3D model
 */
export function initFirstPersonHands(camera, scene, clockModel) {
    handsRoot = new THREE.Group();
    handsRoot.name = 'FirstPersonHandsRoot';

    armsGroup = new THREE.Group();
    armsGroup.name = 'ArmsGroup';
    // Pivot/Origin calibrated by developer
    armsGroup.position.set(-0.004, -0.318, -0.548);
    armsGroup.rotation.set(0.000, 0.000, 0.000);
    armsGroup.scale.set(1.000, 1.000, 1.000);

    // 🧤 Left Arm (Off-Hand / Supporting)
    leftArmMesh = createSteveArm();
    leftArmMesh.name = 'SteveLeftArm';
    // Positioned relative to ArmsGroup pivot (camera space: -0.30, -0.34, -0.58)
    leftArmMesh.position.set(-0.30, -0.04, 0.02);
    leftArmMesh.rotation.set(-1.12, -0.32, 0.58);
    armsGroup.add(leftArmMesh);

    // 🧤 Right Arm (Main-Hand / Primary)
    rightArmMesh = createSteveArm();
    rightArmMesh.name = 'SteveRightArm';
    // Positioned relative to ArmsGroup pivot (camera space: 0.30, -0.34, -0.58)
    rightArmMesh.position.set(0.30, -0.04, 0.02);
    rightArmMesh.rotation.set(-1.12, 0.32, -0.58);
    armsGroup.add(rightArmMesh);

    // ⏰ Held 3D Clock Holder
    if (clockModel) {
        clockHolderRef = new THREE.Group();
        clockHolderRef.name = 'HeldClockHolder';

        // Center clock model at origin of holder
        const box = new THREE.Box3().setFromObject(clockModel);
        const center = box.getCenter(new THREE.Vector3());
        clockModel.position.sub(center);

        clockHolderRef.add(clockModel);

        // Positioned relative to ArmsGroup pivot (camera space: 0.000, -0.250, -0.660)
        clockHolderRef.position.set(0.000, 0.050, -0.060);
        clockHolderRef.rotation.set(2.997, -0.005, -3.124);
        clockHolderRef.scale.set(0.400, 0.400, 0.400);

        armsGroup.add(clockHolderRef);
    }

    handsRoot.add(armsGroup);

    // Attach hands directly to camera so they remain in first-person viewport
    camera.add(handsRoot);
    if (!scene.children.includes(camera)) {
        scene.add(camera);
    }

    // Default rest position of hands relative to camera
    handsRoot.position.set(0, 0, 0);
    handsRoot.visible = true;

    // Track camera rotation for inertial sway
    previousCamRotation.copy(camera.rotation);

    console.log('🧤 Steve First-Person Arms & Held Clock Rig initialized successfully.');
    return {
        handsRoot,
        armsGroup,
        clockHolder: clockHolderRef,
        leftArm: leftArmMesh,
        rightArm: rightArmMesh
    };
}

let isGizmoActive = false;

export function setGizmoActive(active) {
    isGizmoActive = Boolean(active);
    if (isGizmoActive && armsGroup) {
        // Reset arms group to calibrated rest position while gizmo is attached
        armsGroup.position.set(-0.004, -0.318, -0.548);
        armsGroup.rotation.set(0.000, 0.000, 0.000);
        armsGroup.scale.set(1.000, 1.000, 1.000);
    }
}

/**
 * Updates hands idle breathing & camera movement inertial sway
 * @param {number} delta - Frame delta in seconds
 * @param {THREE.Camera} camera - Camera
 */
export function updateFirstPersonHands(delta, camera) {
    if (!handsRoot || !handsRoot.visible || !armsGroup) return;

    // Pause breathing and inertia sway while developer is actively transforming/posing limbs with gizmo
    if (isGizmoActive) return;

    idleTime += delta;

    // 1. 🫁 Organic Breathing Bobbing
    // Gentle rhythmic rise and fall (~16 breaths/min)
    const breathY = Math.sin(idleTime * 1.6) * 0.006;
    const breathRotX = Math.sin(idleTime * 1.6) * 0.008;
    const breathRotZ = Math.cos(idleTime * 0.8) * 0.004;

    // 2. 🌀 Camera Inertial Sway
    // Hands lag slightly behind mouse/camera look turns, giving tactile physical weight
    if (camera) {
        const deltaYaw = camera.rotation.y - previousCamRotation.y;
        const deltaPitch = camera.rotation.x - previousCamRotation.x;

        // Target sway opposes camera movement
        swayTargetX = THREE.MathUtils.clamp(-deltaYaw * 0.45, -0.05, 0.05);
        swayTargetY = THREE.MathUtils.clamp(deltaPitch * 0.35, -0.04, 0.04);

        previousCamRotation.copy(camera.rotation);
    }

    // Smooth exponential decay towards rest
    currentSwayX += (swayTargetX - currentSwayX) * Math.min(1.0, delta * 12.0);
    currentSwayY += (swayTargetY - currentSwayY) * Math.min(1.0, delta * 12.0);
    swayTargetX *= 0.88;
    swayTargetY *= 0.88;

    // Apply combined breathing + inertial sway relative to base position (-0.004, -0.318, -0.548)
    armsGroup.position.x = -0.004 + currentSwayX;
    armsGroup.position.y = -0.318 + breathY + currentSwayY;
    armsGroup.position.z = -0.548;
    armsGroup.rotation.x = breathRotX - currentSwayY * 0.5;
    armsGroup.rotation.z = breathRotZ - currentSwayX * 0.6;
}

/**
 * Toggles visibility of first-person hands
 * @param {boolean} [visible]
 */
export function setHandsVisible(visible) {
    if (handsRoot) {
        handsRoot.visible = visible !== undefined ? Boolean(visible) : !handsRoot.visible;
    }
}

/**
 * Adjusts holding position of the hands & clock (useful for fine-tuning)
 */
export function setHandsOffset(x, y, z, rotX, rotY, rotZ) {
    if (!armsGroup) return;
    if (x !== undefined) armsGroup.position.x = x;
    if (y !== undefined) armsGroup.position.y = y;
    if (z !== undefined) armsGroup.position.z = z;
    if (rotX !== undefined) armsGroup.rotation.x = rotX;
    if (rotY !== undefined) armsGroup.rotation.y = rotY;
    if (rotZ !== undefined) armsGroup.rotation.z = rotZ;
}

/**
 * Returns current hands group reference
 */
export function getHandsGroup() {
    return armsGroup;
}

/**
 * Returns clock holder reference
 */
export function getHeldClockHolder() {
    return clockHolderRef;
}
