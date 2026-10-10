import * as THREE from 'three/webgpu';
import { initTorchSystem, updateTorch, getTorchHolder, getTorchLight } from './torch.js';
import { initBookSystem, updateBookAnimation, setBookOpen, isBookOpen, bookRoot, setBookCamera } from './book.js';

/**
 * 🧤 Authentic Minecraft Steve First-Person Arms & Held Clock / Torch Rig
 * 
 * Features:
 * - Pixel-accurate Minecraft Steve arm textures (cyan short-sleeve with cuff + tanned skin)
 * - Proportional 4x12x4 voxel arm geometry with nearest-neighbor texture filtering
 * - Dual-mode holding system:
 *     * Day Mode: Left arm holds clock (off-hand)
 *     * Night Mode: Left arm clock + Right arm lit torch (main-hand) rises up
 * - Both arms can be hidden/shown via setHandsHidden() for uninterrupted view
 * - Classic Minecraft item equip animation (smooth raise/lower with smoothstep easing)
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

// Minecraft Equip State for Right Arm (holding 3D Torch)
let rightArmLift = 0.0; // 0.0 = lowered/hidden, 1.0 = raised/visible
let targetRightArmLift = 0.0;
let currentEquipMode = 'day'; // 'day' | 'night'
let isGizmoActive = false;
let manualEquipOverride = null; // null = auto day/night, 'day' | 'night' = manual lock

// Left Arm Equip State (holding Clock)
let leftArmLift = 1.0; // 0.0 = lowered/hidden, 1.0 = raised/visible (starts raised)
let targetLeftArmLift = 1.0;

// Hide-hands state (user toggle to put away both arms)
let handsHidden = false;
let bookEquipState = 'idle'; // 'idle', 'lowering_for_book', 'raising_book', 'lowering_for_clock', 'raising_clock'
let preHideEquipMode = 'day'; // Remember equip mode before hiding

let isBookModeActive = false;

// 📐 Calibrated Poses (arm spacing baked in with 0.170 spread offset)
// Left Arm & Clock UP: Held up steadily in off-hand
const LEFT_ARM_UP = {
    armPos: new THREE.Vector3(-0.470, -0.04, 0.02),
    armRot: new THREE.Euler(-1.12, -0.32, 0.58),
    clockPos: new THREE.Vector3(-0.522, 0.281, -0.122),
    clockRot: new THREE.Euler(3.132, -0.419, -3.110)
};

// Left Arm & Clock DOWN: Lowered out of view below screen
const LEFT_ARM_DOWN = {
    armPos: new THREE.Vector3(-0.50, -0.72, 0.06),
    armRot: new THREE.Euler(0.25, -0.12, 0.40),
    clockPos: new THREE.Vector3(-0.55, -0.45, -0.122),
    clockRot: new THREE.Euler(2.8, -0.419, -3.110)
};

// Book Calibration (Left Arm driven)
const BOOK_UP = {
    pos: new THREE.Vector3(-0.532, 0.261, -0.152),
    rot: new THREE.Euler(4.632, 3.131, -3.46)
};
const BOOK_DOWN = {
    pos: new THREE.Vector3(-0.532, -0.6, -0.152),
    rot: new THREE.Euler(4.632, 3.131, -3.46)
};

// Right Arm & 3D Torch UP (Dark / Night) - Mirrored from left arm for symmetric appearance
const RIGHT_ARM_UP = {
    pos: new THREE.Vector3(0.470, -0.04, 0.02),
    rot: new THREE.Euler(-1.12, 0.32, -0.58),
    torchPos: new THREE.Vector3(0.506, 0.062, -0.102),
    torchRot: new THREE.Euler(-0.023, -0.153, -0.106)
};

// Right Arm & 3D Torch DOWN (Bright / Day) - Lowered out of view below screen
const RIGHT_ARM_DOWN = {
    pos: new THREE.Vector3(0.51, -0.72, 0.06),
    rot: new THREE.Euler(0.25, 0.12, -0.40),
    torchPos: new THREE.Vector3(0.506, -0.55, -0.102),
    torchRot: new THREE.Euler(0.20, -0.153, -0.106)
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

    // 📖 Initialize 3D Book System
    const book = initBookSystem();
    if (book) book.scale.set(1.1, 0.9, 1.05); // Start visible
    setBookCamera(camera);
    setBookOpen(true); // Ensure book knows it is open
    armsGroup.add(book);

    // Wait for the 3D book model and page textures to be fully loaded
    if (book && book.readyPromise) {
        await book.readyPromise;
    }

    // Initialize left arm and clock (starts raised in off-hand)
    leftArmLift = 1.0;
    targetLeftArmLift = 1.0;
    if (clockHolderRef) {
        clockHolderRef.position.copy(LEFT_ARM_UP.clockPos);
        clockHolderRef.rotation.copy(LEFT_ARM_UP.clockRot);
        clockHolderRef.visible = true;
        clockHolderRef.scale.setScalar(0.000001); // Hide clock initially
    }
    if (leftArmMesh) {
        leftArmMesh.position.copy(LEFT_ARM_UP.armPos);
        leftArmMesh.rotation.copy(LEFT_ARM_UP.armRot);
        leftArmMesh.visible = true;
    }

    // Initialize right arm & torch (starts lowered down for daytime)
    rightArmLift = 0.0;
    targetRightArmLift = 0.0;
    currentEquipMode = 'day';
    if (rightArmMesh) {
        rightArmMesh.position.copy(RIGHT_ARM_DOWN.pos);
        rightArmMesh.rotation.copy(RIGHT_ARM_DOWN.rot);
        rightArmMesh.visible = true; // Always visible — positioned offscreen when down
    }
    if (torchHolderRef) {
        torchHolderRef.position.copy(RIGHT_ARM_DOWN.torchPos);
        torchHolderRef.rotation.copy(RIGHT_ARM_DOWN.torchRot);
        torchHolderRef.visible = true; // Always visible — positioned offscreen when down
    }

    handsRoot.add(armsGroup);

    // Attach hands directly to camera
    camera.add(handsRoot);
    if (!scene.children.includes(camera)) {
        scene.add(camera);
    }

    handsRoot.position.set(0, 0, 0);
    handsRoot.visible = true;

    previousCamRotation.copy(camera.rotation);

    console.log('🧤 Steve First-Person Arms Rig initialized (Day: Left arm clock | Night: Right arm 3D torch).');
    return {
        handsRoot,
        armsGroup,
        clockHolder: clockHolderRef,
        leftArm: leftArmMesh,
        rightArm: rightArmMesh,
        torchHolder: torchHolderRef,
        setEquipMode,
        toggleEquipMode,
        setHandsHidden,
        toggleHandsHidden
    };
}

/**
 * Sets equip mode ('day' = only left arm clock, 'night' = right arm 3D torch raises)
 * @param {'day' | 'night'} mode
 * @param {boolean} [immediate=false]
 */
export function setEquipMode(mode, immediate = false) {
    if (mode !== 'day' && mode !== 'night') return;
    currentEquipMode = mode;
    targetRightArmLift = (mode === 'night') ? 1.0 : 0.0;
    if (immediate) {
        rightArmLift = targetRightArmLift;
    }
    console.log(`🧤 Right Arm Mode: [${mode.toUpperCase()}]`);
}

/**
 * Toggles between Day (Left arm clock only) and Night (Clock + Right arm 3D torch)
 */
export function toggleEquipMode() {
    const nextMode = targetRightArmLift > 0.5 ? 'day' : 'night';
    manualEquipOverride = nextMode;
    setEquipMode(nextMode);
    return nextMode;
}

/**
 * Hides or shows both arms with smooth animation
 * @param {boolean} hidden - true to lower both arms out of view, false to restore
 */
export function setHandsHidden(hidden) {
    handsHidden = Boolean(hidden);
    if (handsHidden) {
        // Remember current state and lower both arms
        preHideEquipMode = currentEquipMode;
        targetLeftArmLift = 0.0;
        targetRightArmLift = 0.0;
        console.log('🧤 Hands hidden (uninterrupted view)');
    } else {
        // Restore both arms
        targetLeftArmLift = 1.0;
        targetRightArmLift = (preHideEquipMode === 'night') ? 1.0 : 0.0;
        currentEquipMode = preHideEquipMode;
        manualEquipOverride = null; // Re-enable auto day/night
        console.log('🧤 Hands shown');
    }
}

/**
 * Toggles hands hidden/shown state
 * @returns {boolean} New hidden state
 */
export function toggleHandsHidden() {
    setHandsHidden(!handsHidden);
    return handsHidden;
}

/**
 * @returns {boolean} Whether hands are currently hidden
 */
export function getHandsHidden() {
    return handsHidden;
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
 * Smoothstep easing helper: smooth acceleration and deceleration
 */
function smoothstep(x) {
    return x * x * (3.0 - 2.0 * x);
}

/**
 * Smooth exponential lerp toward target with snap threshold
 */
function smoothLerp(current, target, delta, speed) {
    const diff = target - current;
    if (Math.abs(diff) < 0.0001) return target;
    let result = current + diff * Math.min(1.0, delta * speed * 3.0);
    // Snap when very close to avoid eternal asymptotic approach
    if (Math.abs(target - result) < 0.002) result = target;
    return result;
}

export function toggleBookMenu() {
    return setBookMode(!isBookModeActive);
}

export function setBookMode(active) {
    isBookModeActive = Boolean(active);
    setBookOpen(isBookModeActive);
    
    if (isBookModeActive) {
        bookEquipState = 'lowering_for_book';
    } else {
        bookEquipState = 'lowering_for_clock';
        // Restore day/night auto mode
        manualEquipOverride = null;
    }
    return isBookModeActive;
}

/**
 * Updates hands idle breathing, camera inertia sway, and arm lift animations
 */
export function updateFirstPersonHands(delta, camera, simulatedHour = 12.0, weather = 'clear') {
    if (!handsRoot || !handsRoot.visible || !armsGroup) return;

    idleTime += delta;

    // 1. 🌅 Automatic Day/Night Right Arm Trigger (when dark: right arm goes up!)
    if (!handsHidden && manualEquipOverride === null && !isGizmoActive) {
        const isDark = (simulatedHour >= 18.2 || simulatedHour < 5.8 || weather === 'thunderstorm');
        const desiredMode = isDark ? 'night' : 'day';
        if (desiredMode !== currentEquipMode) {
            currentEquipMode = desiredMode;
            targetRightArmLift = isDark ? 1.0 : 0.0;
            console.log(`🌅 Auto equip: hour=${simulatedHour.toFixed(1)}, weather=${weather}, mode=${desiredMode}`);
        }
    }

    // 📖 Book Equip Animation State Machine (Left Arm Only)
    if (bookEquipState === 'lowering_for_book') {
        targetLeftArmLift = 0.0;
        if (leftArmLift < 0.05) {
            // Swap items while arm is off-screen
            if (clockHolderRef) clockHolderRef.scale.setScalar(0.000001);
            if (bookRoot) bookRoot.scale.set(1.1, 0.9, 1.05);
            bookEquipState = 'raising_book';
            targetLeftArmLift = 1.0;
        }
    } else if (bookEquipState === 'raising_book') {
        targetLeftArmLift = 1.0;
        if (leftArmLift > 0.95) {
            bookEquipState = 'idle';
        }
    } else if (bookEquipState === 'lowering_for_clock') {
        targetLeftArmLift = 0.0;
        if (leftArmLift < 0.05) {
            // Swap items while arm is off-screen
            if (clockHolderRef) clockHolderRef.scale.setScalar(0.400);
            if (bookRoot) bookRoot.scale.setScalar(0.000001);
            bookEquipState = 'raising_clock';
            targetLeftArmLift = 1.0;
        }
    } else if (bookEquipState === 'raising_clock') {
        targetLeftArmLift = 1.0;
        if (leftArmLift > 0.95) {
            bookEquipState = 'idle';
        }
    } else {
        // Idle state: Left arm always up by default, unless hands are hidden
        if (handsHidden) {
            targetLeftArmLift = 0.0;
        } else {
            targetLeftArmLift = 1.0;
        }
    }

    // 2. 🎬 Smooth Arm Equip Animations
    const speed = 2.4;

    // Left arm lift animation
    leftArmLift = smoothLerp(leftArmLift, targetLeftArmLift, delta, speed);
    const tLeft = smoothstep(leftArmLift);

    // Right arm lift animation
    rightArmLift = smoothLerp(rightArmLift, targetRightArmLift, delta, speed);
    const tRight = smoothstep(rightArmLift);

    // 3. 📐 Apply left arm + clock positions (lerp between DOWN and UP)
    if (leftArmMesh) {
        leftArmMesh.position.lerpVectors(LEFT_ARM_DOWN.armPos, LEFT_ARM_UP.armPos, tLeft);
        leftArmMesh.rotation.x = THREE.MathUtils.lerp(LEFT_ARM_DOWN.armRot.x, LEFT_ARM_UP.armRot.x, tLeft);
        leftArmMesh.rotation.y = THREE.MathUtils.lerp(LEFT_ARM_DOWN.armRot.y, LEFT_ARM_UP.armRot.y, tLeft);
        leftArmMesh.rotation.z = THREE.MathUtils.lerp(LEFT_ARM_DOWN.armRot.z, LEFT_ARM_UP.armRot.z, tLeft);
    }
    if (clockHolderRef) {
        clockHolderRef.position.lerpVectors(LEFT_ARM_DOWN.clockPos, LEFT_ARM_UP.clockPos, tLeft);
        clockHolderRef.rotation.x = THREE.MathUtils.lerp(LEFT_ARM_DOWN.clockRot.x, LEFT_ARM_UP.clockRot.x, tLeft);
        clockHolderRef.rotation.y = THREE.MathUtils.lerp(LEFT_ARM_DOWN.clockRot.y, LEFT_ARM_UP.clockRot.y, tLeft);
        clockHolderRef.rotation.z = THREE.MathUtils.lerp(LEFT_ARM_DOWN.clockRot.z, LEFT_ARM_UP.clockRot.z, tLeft);
    }
    
    // 📖 Apply book positions (lerp between DOWN and UP along with the left arm)
    if (bookRoot && !isGizmoActive) {
        bookRoot.position.lerpVectors(BOOK_DOWN.pos, BOOK_UP.pos, tLeft);
        bookRoot.rotation.x = THREE.MathUtils.lerp(BOOK_DOWN.rot.x, BOOK_UP.rot.x, tLeft);
        bookRoot.rotation.y = THREE.MathUtils.lerp(BOOK_DOWN.rot.y, BOOK_UP.rot.y, tLeft);
        bookRoot.rotation.z = THREE.MathUtils.lerp(BOOK_DOWN.rot.z, BOOK_UP.rot.z, tLeft);
    }

    // 4. 📐 Apply right arm + torch positions (lerp between DOWN and UP)
    if (rightArmMesh) {
        rightArmMesh.position.lerpVectors(RIGHT_ARM_DOWN.pos, RIGHT_ARM_UP.pos, tRight);
        rightArmMesh.rotation.x = THREE.MathUtils.lerp(RIGHT_ARM_DOWN.rot.x, RIGHT_ARM_UP.rot.x, tRight);
        rightArmMesh.rotation.y = THREE.MathUtils.lerp(RIGHT_ARM_DOWN.rot.y, RIGHT_ARM_UP.rot.y, tRight);
        rightArmMesh.rotation.z = THREE.MathUtils.lerp(RIGHT_ARM_DOWN.rot.z, RIGHT_ARM_UP.rot.z, tRight);
    }

    if (torchHolderRef) {
        torchHolderRef.position.lerpVectors(RIGHT_ARM_DOWN.torchPos, RIGHT_ARM_UP.torchPos, tRight);
        torchHolderRef.rotation.x = THREE.MathUtils.lerp(RIGHT_ARM_DOWN.torchRot.x, RIGHT_ARM_UP.torchRot.x, tRight);
        torchHolderRef.rotation.y = THREE.MathUtils.lerp(RIGHT_ARM_DOWN.torchRot.y, RIGHT_ARM_UP.torchRot.y, tRight);
        torchHolderRef.rotation.z = THREE.MathUtils.lerp(RIGHT_ARM_DOWN.torchRot.z, RIGHT_ARM_UP.torchRot.z, tRight);
    }

    // 5. 🕯️ Update Torch Flame & Flicker (scaled with lift amount)
    updateTorch(delta, idleTime, tRight);
    
    // 📖 Update Book Animation
    updateBookAnimation(delta);
    


    // Pause breathing and inertia sway while developer is actively transforming/posing limbs with gizmo
    if (isGizmoActive) return;

    // 6. 🫁 Organic Breathing Bobbing
    const breathY = Math.sin(idleTime * 1.6) * 0.006;
    const breathRotX = Math.sin(idleTime * 1.6) * 0.008;
    const breathRotZ = Math.cos(idleTime * 0.8) * 0.004;

    // 7. 🌀 Camera Inertial Sway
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

    // Apply combined breathing + inertial sway relative to base position (-0.004, -0.318, -0.548)
    armsGroup.position.x = -0.004 + currentSwayX;
    armsGroup.position.y = -0.318 + breathY + currentSwayY;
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
