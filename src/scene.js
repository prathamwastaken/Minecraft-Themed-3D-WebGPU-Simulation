import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function initScene() {
    const canvas = document.getElementById('webGPU-canvas');

    // ==========================================
    // 1. 🌌 SCENE & FOG
    // ==========================================
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb); // Minecraft Sky Blue
    scene.fog = new THREE.FogExp2(0x87ceeb, 0.04); // Atmospheric horizon fog

    // ==========================================
    // 2. 🎥 CAMERA (First-Person Eyes)
    // ==========================================
    const camera = new THREE.PerspectiveCamera(
        75,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
    );
    camera.position.set(0, 1.6, 2.5); // Eye height at 1.6 blocks
    camera.rotation.x = -0.1;

    // ==========================================
    // 3. 🎨 WEBGPU RENDERER
    // ==========================================
    const renderer = new THREE.WebGPURenderer({
        canvas: canvas,
        antialias: true
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    await renderer.init();

    // ==========================================
    // 4. ☀️ LIGHTING
    // ==========================================
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xfff4e5, 1.4);
    sunLight.position.set(10, 20, 10);
    scene.add(sunLight);

    // ==========================================
    // 5. 🏔️ MOUNTAIN CLIFF LEDGE
    // ==========================================
    const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
    const grassMaterial = new THREE.MeshStandardMaterial({ color: 0x5b8c32, roughness: 0.9 });
    const dirtMaterial = new THREE.MeshStandardMaterial({ color: 0x866043, roughness: 1.0 });
    const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0x737373, roughness: 0.8 });

    function createBlock(x, y, z, material) {
        const block = new THREE.Mesh(blockGeometry, material);
        block.position.set(x, y, z);
        scene.add(block);
        return block;
    }

    // Build 5x5 Cliff Platform
    for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) {
            createBlock(x, 0, z, grassMaterial);    // Top Grass (Y = 0)
            createBlock(x, -1, z, dirtMaterial);   // Middle Dirt (Y = -1)
            createBlock(x, -2, z, stoneMaterial);  // Bottom Stone (Y = -2)
        }
    }

    // ==========================================
    // 6. 🧤 STEVE'S FIRST-PERSON ARMS RIG
    // ==========================================
    const armGeometry = new THREE.BoxGeometry(0.25, 0.75, 0.25);
    const armMaterial = new THREE.MeshStandardMaterial({
        color: 0xc68c53,
        roughness: 0.9
    });

    const armsGroup = new THREE.Group();

    // 👉 Right Arm (Main-Hand)
    const rightArm = new THREE.Mesh(armGeometry, armMaterial);
    rightArm.position.set(0.77, -0.48, -0.75);
    rightArm.rotation.set(2.46, -0.17, 0.48);
    armsGroup.add(rightArm);

    // 👉 Left Arm (Off-Hand) - Clean Mirror!
    const leftArm = new THREE.Mesh(armGeometry, armMaterial);
    leftArm.position.set(-0.77, -0.48, -0.75);
    leftArm.rotation.set(2.46, 0.17, -0.48);
    armsGroup.add(leftArm);





    // Attach arms to camera & add camera to scene
    camera.add(armsGroup);
    scene.add(camera);

    // ==========================================
    // 7. 🎮 CONTROLS & HOTKEYS
    // ==========================================
    const axesHelper = new THREE.AxesHelper(5);
    scene.add(axesHelper);

    const gridHelper = new THREE.GridHelper(10, 10);
    scene.add(gridHelper);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.8;

    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        if (key === 'r') controls.reset();
        if (key === 'a') controls.autoRotate = !controls.autoRotate;
    });

    // ==========================================
    // 8. 🔄 RENDER LOOP & RESIZE
    // ==========================================
    let activeMinuteHand = null;
    let activeHourHand = null;
    let simulatedSeconds = 0;
    let lastTime = performance.now();

    renderer.setAnimationLoop((time) => {
        const now = time || performance.now();
        const delta = (now - lastTime) / 1000;
        lastTime = now;

        // ⏩ 1 second real-time = 10 seconds clock-time
        simulatedSeconds += delta * 10;

        if (activeMinuteHand) {
            // Minute hand completes 360° clockwise every 3,600 clock-seconds (60 minutes)
            activeMinuteHand.rotation.z = (simulatedSeconds / 36) * Math.PI * 2;
        }
        if (activeHourHand) {
            // Hour hand completes 360° clockwise every 43,200 clock-seconds (12 hours)
            activeHourHand.rotation.z = (simulatedSeconds / 432) * Math.PI * 2;
        }

        controls.update();
        renderer.render(scene, camera);
    });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // ==========================================
    // 9. 🔄 Gizmo controls
    // ==========================================

    const transformGizmo = new TransformControls(camera, renderer.domElement);

    let myTargetMesh = leftArm;
    let myTargetMesh1 = rightArm;
    //transformGizmo.attach(myTargetMesh);
    //transformGizmo.attach(myTargetMesh1);

    scene.add(transformGizmo.getHelper ? transformGizmo.getHelper() : transformGizmo);


    transformGizmo.addEventListener('dragging-changed', (e) => {
        controls.enabled = !e.value;
    });


    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        if (key === 't') transformGizmo.setMode('translate');
        if (key === 'e') transformGizmo.setMode('rotate');
        if (key === 's') transformGizmo.setMode('scale');
    });

    transformGizmo.addEventListener('objectChange', () => {
        const target = transformGizmo.object;
        if (target) {
            console.log(
                `position.set(${target.position.x.toFixed(2)}, ${target.position.y.toFixed(2)}, ${target.position.z.toFixed(2)});\n` +
                `rotation.set(${target.rotation.x.toFixed(2)}, ${target.rotation.y.toFixed(2)}, ${target.rotation.z.toFixed(2)});\n` +
                `scale.set(${target.scale.x.toFixed(2)}, ${target.scale.y.toFixed(2)}, ${target.scale.z.toFixed(2)});`
            );
        }
    });

    // 1. Create the GLTF Loader
    const gltfLoader = new GLTFLoader();

    try {
        // 2. Load your new model from the public folder
        const gltf = await gltfLoader.loadAsync('/3D models/MinecraftClock NEW .gltf');
        const clock = gltf.scene;

        // 🧱 Force crisp Minecraft pixel filtering and completely disable mipmaps on all model textures
        clock.traverse((child) => {
            if (child.isMesh && child.material) {
                const materials = Array.isArray(child.material) ? child.material : [child.material];
                materials.forEach((mat) => {
                    ['map', 'alphaMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach((slot) => {
                        if (mat[slot]) {
                            mat[slot].generateMipmaps = false;
                            mat[slot].minFilter = THREE.NearestFilter;
                            mat[slot].magFilter = THREE.NearestFilter;
                            mat[slot].needsUpdate = true;
                        }
                    });
                });
            }
        });

        // 🕒 Access the 3D Hour & Minute hands
        const minuteHand = clock.getObjectByName('minute_hand');
        const hourHand = clock.getObjectByName('hour_hand');

        activeMinuteHand = minuteHand;
        activeHourHand = hourHand;

        console.log("MinecraftClock NEW loaded!", { minuteHand, hourHand });

        // 3. Auto-center the model's pivot
        const box = new THREE.Box3().setFromObject(clock);
        const center = box.getCenter(new THREE.Vector3());
        clock.position.sub(center);

        // 4. Put inside a holder group for scaling & clean positioning
        const clockHolder = new THREE.Group();
        clockHolder.add(clock);
        clockHolder.scale.set(0.41, 0.55, 0.42);

        // 5. Initial position in the Left Hand
        clockHolder.position.set(-0.73, -0.04, -0.75);
        clockHolder.rotation.set(-3.03, -0.61, -3.06);

        armsGroup.add(clockHolder);

        // 6. 🕹️ Gizmo detached for clean view
        //transformGizmo.attach(clockHolder);

        console.log("MinecraftClock NEW loaded successfully!");

    } catch (error) {
        console.error("Error loading clock model:", error);
    }





}


