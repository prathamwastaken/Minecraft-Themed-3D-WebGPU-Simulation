import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';



export async function initScene() {
    const canvas = document.getElementById('webGPU-canvas');

    //scene


    const scene = new THREE.Scene();

    scene.background = new THREE.Color(0x87ceeb);

    scene.fog = new THREE.FogExp2(0x87ceeb, 0.04);

    //camera
    const camera = new THREE.PerspectiveCamera(75,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
    );

    camera.position.set(0, 1.6, 2.5);
    camera.rotation.x = -0.1;

    //renderer

    const renderer = new THREE.WebGPURenderer({
        canvas: canvas,
        antialias: true
    });

    renderer.setSize(window.innerWidth, window.innerHeight);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    await renderer.init();


    // ambient lights

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xfff4e5, 1.4);

    sunLight.position.set(10, 20, 10);
    scene.add(sunLight);


    // cube shape

    const blockGeometry = new THREE.BoxGeometry(1, 1, 1);

    const grassMaterial = new THREE.MeshStandardMaterial({ color: 0x5b8c32, roughness: 0.9 }); //grass green
    const dirtMaterial = new THREE.MeshStandardMaterial({ color: 0x866043, roughness: 1.0 }); // Dirt Brown
    const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0x737373, roughness: 0.8 }); // Stone Grey

    // 3. Helper function to spawn a block anywhere in 3D space
    function createBlock(x, y, z, material) {
        const block = new THREE.Mesh(blockGeometry, material);
        block.position.set(x, y, z);
        scene.add(block);
        return block;
    }
    // 4. Build a 5x5 Cliff Platform
    for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) {
            createBlock(x, 0, z, grassMaterial);    // Top Grass layer (Y = 0)
            createBlock(x, -1, z, dirtMaterial);   // Middle Dirt layer (Y = -1)
            createBlock(x, -2, z, stoneMaterial);  // Bottom Stone layer (Y = -2)
        }
    }


    // 🧭 Visual Helpers (Blender-style coordinate grid and RGB axes)
    const axesHelper = new THREE.AxesHelper(5); // Red = X, Green = Y, Blue = Z
    scene.add(axesHelper);

    const gridHelper = new THREE.GridHelper(10, 10);
    scene.add(gridHelper);

    // 🎮 OrbitControls (Fly around with your mouse!)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; // Smooth cinematic camera momentum
    //controls.maxPolarAngle = Math.PI / 2;


    controls.autoRotate = true;
    controls.autoRotateSpeed = 2;


    window.addEventListener('keydown', (e) => {

        const key = e.key.toLowerCase();

        if (key === 'r') {
            controls.reset();
        }

        if (key === 'a') {
            controls.autoRotate = !controls.autoRotate;
        }
    });


    // 🔄 WebGPU Render Loop (draws at your monitor's refresh rate 60Hz/144Hz)
    renderer.setAnimationLoop(() => {
        controls.update(); // Smooth camera damping
        renderer.render(scene, camera);
    });

    // 📐 Resize handler so it stays sharp if window is resized
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // steve arm

    const armGeometry = new THREE.BoxGeometry(0.25, 0.75, 0.25);
    const armMaterial = new THREE.MeshStandardMaterial({
        color: 0xc68c53,
        roughness: 0.9
    });


    const armsGroup = new THREE.Group();

    const rightArm = new THREE.Mesh(armGeometry, armMaterial);
    rightArm.position.set(0.8, -0.45, -0.8);
    rightArm.rotation.x = 2.5;
    rightArm.rotation.y = 0.2;
    rightArm.rotation.z = 0.5;
    armsGroup.add(rightArm);

    const leftArm = new THREE.Mesh(armGeometry, armMaterial);
    leftArm.position.set(-0.8, -0.45, -0.9); // X: left, Y: lower screen, Z: in front of camera
    leftArm.rotation.x = 2.5;                // Tilted forward
    leftArm.rotation.y = 0.2;                // Tilted slightly inward
    leftArm.rotation.z = -0.5;
    armsGroup.add(leftArm);

    camera.add(armsGroup);
    scene.add(camera);

    // 1. Clock Group (holds the frame + the spinning dial together)
    const clockGroup = new THREE.Group();

    // 2. The Gold Frame (Width: 0.3, Height: 0.3, Depth: 0.05)
    const frameGeometry = new THREE.BoxGeometry(0.3, 0.3, 0.05);
    const frameMaterial = new THREE.MeshStandardMaterial({
        color: 0xf9ff4f, // Gold
        metalness: 0.2,  // Metallic shine
        roughness: 0.3
    });

    const clockFrame = new THREE.Mesh(frameGeometry, frameMaterial);
    clockGroup.add(clockFrame);

    // 3. The Spinning Dial / Face (A slightly smaller thin box inside)
    const dialGeometry = new THREE.BoxGeometry(0.25, 0.25, 0.06);
    const dialMaterial = new THREE.MeshStandardMaterial({
        color: 0x3366cc, // Sky blue daytime color for now
        roughness: 0.5
    });
    const clockDial = new THREE.Mesh(dialGeometry, dialMaterial);
    clockGroup.add(clockDial);

    // 4. Attach Clock to Left Hand
    clockGroup.position.set(-0.35, -0.25, -0.6); // Sits right above the left hand
    clockGroup.rotation.set(0.1, 0.3, -0.2);     // Angled toward the player's eyes
    armsGroup.add(clockGroup);


    const clockGroup1 = new THREE.Group();

    //frame 1
    const frameGeometry1 = new THREE.BoxGeometry(0.15, 0.5, 0.04);
    const frameMaterial1 = new THREE.MeshStandardMaterial({
        color: 0xf9952c, // Gold
        metalness: 0.2,  // Metallic shine
        roughness: 0.3
    });

    const clockFrame1 = new THREE.Mesh(frameGeometry1, frameMaterial1);
    clockGroup1.add(clockFrame1);

    //frame 2
    const frameGeometry2 = new THREE.BoxGeometry(0.25, 0.45, 0.05);
    const frameMaterial2 = new THREE.MeshStandardMaterial({
        color: 0xf9ff4f, // Gold
        metalness: 0.2,  // Metallic shine
        roughness: 0.3
    });

    const clockFrame2 = new THREE.Mesh(frameGeometry2, frameMaterial2);
    clockGroup1.add(clockFrame2);

    //frame 3
    const frameGeometry3 = new THREE.BoxGeometry(0.3, 0.4, 0.05);
    const frameMaterial3 = new THREE.MeshStandardMaterial({
        color: 0xf9ff4f, // Gold
        metalness: 0.2,  // Metallic shine
        roughness: 0.3
    });

    const clockFrame3 = new THREE.Mesh(frameGeometry3, frameMaterial3);
    clockGroup1.add(clockFrame3);

    //dial 1
    const initialHeight = 0.2;
    const dialGeometry1 = new THREE.BoxGeometry(0.2, initialHeight, 0.06);
    dialGeometry1.translate(0, initialHeight / 2, 0);
    const dialMaterial1 = new THREE.MeshStandardMaterial({
        color: 0x3366cc,
        roughness: 0.5
    });
    const clockDial1 = new THREE.Mesh(dialGeometry1, dialMaterial1);
    clockGroup1.add(clockDial1);

    //frame 4

    const frameGeometry4 = new THREE.BoxGeometry(0.35, 0.35, 0.05);
    const frameMaterial4 = new THREE.MeshStandardMaterial({
        color: 0xf9ff4f, // Gold
        metalness: 0.2,  // Metallic shine
        roughness: 0.3
    });

    const clockFrame4 = new THREE.Mesh(frameGeometry4, frameMaterial4);
    clockGroup1.add(clockFrame4);

    //dial 2
    const initialHeight1 = 0.23;
    const dialGeometry2 = new THREE.BoxGeometry(0.3, initialHeight1, 0.06);
    dialGeometry2.translate(0, initialHeight1 / 4, 0);
    const dialMaterial2 = new THREE.MeshStandardMaterial({
        color: 0x3366cc,
        roughness: 0.5
    });

    const clockDial2 = new THREE.Mesh(dialGeometry2, dialMaterial2);
    clockGroup1.add(clockDial2);

    //frame 5

    const frameGeometry5 = new THREE.BoxGeometry(0.4, 0.25, 0.05);
    const frameMaterial5 = new THREE.MeshStandardMaterial({
        color: 0xf9ff4f, // Gold
        metalness: 0.2,  // Metallic shine
        roughness: 0.3
    });

    //dial 3
    const initialHeight2 = 0.18;
    const dialGeometry3 = new THREE.BoxGeometry(0.35, initialHeight2, 0.06);
    dialGeometry3.translate(0, initialHeight2 / 5.6, 0);
    const dialMaterial3 = new THREE.MeshStandardMaterial({
        color: 0x3366cc,
        roughness: 0.5
    });

    const clockDial3 = new THREE.Mesh(dialGeometry3, dialMaterial3);
    clockGroup1.add(clockDial3);

    const clockFrame5 = new THREE.Mesh(frameGeometry5, frameMaterial5);
    clockGroup1.add(clockFrame5);

    //middle holder thingie

    // Add a thicker central support column for the main dial 1
    const supportHeight = 0.255;
    const supportGeometry = new THREE.BoxGeometry(0.07, supportHeight, 0.07);
    supportGeometry.translate(0, supportHeight / 2.2, 0);
    const supportMaterial = new THREE.MeshStandardMaterial({
        color: 0xf9ff4f, // Match the frame color
        metalness: 0.2,
        roughness: 0.3
    });

    const support = new THREE.Mesh(supportGeometry, supportMaterial);
    support.position.set(0, -0.075, 0); // Position it below the frame (aligning with the dial's center)
    clockGroup1.add(support);

    // Add a thicker central support column for the main dial 2
    const supportHeight1 = 0.075;
    const supportGeometry1 = new THREE.BoxGeometry(0.18, supportHeight1, 0.07);
    supportGeometry1.translate(0, supportHeight1 / 0.45, 0);
    const supportMaterial1 = new THREE.MeshStandardMaterial({
        color: 0xf9ff4f, // Match the frame color
        metalness: 0.2,
        roughness: 0.3
    });

    const support1 = new THREE.Mesh(supportGeometry1, supportMaterial1);
    support1.position.set(0, -0.075, 0); // Position it below the frame (aligning with the dial's center)
    clockGroup1.add(support1);

    // Add a thicker central support column for the main dial 3
    const supportHeight2 = 0.027;
    const supportGeometry2 = new THREE.BoxGeometry(0.28, supportHeight2, 0.06);
    supportGeometry2.translate(0, supportHeight2 / 5, 0);
    const supportMaterial2 = new THREE.MeshStandardMaterial({
        color: 0x000000, // Match the frame color
        metalness: 0.2,
        roughness: 0.3
    });

    const support2 = new THREE.Mesh(supportGeometry2, supportMaterial2);
    support2.position.set(0, -0.075, 0); // Position it below the frame (aligning with the dial's center)
    clockGroup1.add(support2);



    // 3. The Spinning Dial / Face (A slightly smaller thin box inside)
    /*const dialGeometry1 = new THREE.BoxGeometry(0.25, 0.25, 0.06);
    const dialMaterial1 = new THREE.MeshStandardMaterial({
        color: 0x3366cc, // Sky blue daytime color for now
        roughness: 0.5
    });
    const clockDial1 = new THREE.Mesh(dialGeometry1, dialMaterial1);
    clockGroup1.add(clockDial1); */

    // 4. Attach Clock to Left Hand
    clockGroup1.position.set(-0.35, -0.15, -0.6); // Left hand
    clockGroup1.rotation.set(0.1, 0.2, -0.2);
    armsGroup.add(clockGroup1);

    // ==========================================
    // 🍎 2D VOXEL MATRIX GENERATOR DEMO
    // ==========================================
    function createVoxelModel(matrix, colorPalette, pixelSize = 0.02, depth = 0.03) {
        const group = new THREE.Group();
        const pixelGeometry = new THREE.BoxGeometry(pixelSize, pixelSize, depth);

        const height = matrix.length;
        const width = matrix[0].length;
        const offsetX = (width * pixelSize) / 2;
        const offsetY = (height * pixelSize) / 2;

        for (let row = 0; row < height; row++) {
            for (let col = 0; col < width; col++) {
                const colorId = matrix[row][col];
                if (colorId !== 0 && colorPalette[colorId]) {
                    const pixel = new THREE.Mesh(pixelGeometry, colorPalette[colorId]);
                    pixel.position.set(
                        col * pixelSize - offsetX,
                        (height - 1 - row) * pixelSize - offsetY,
                        0
                    );
                    group.add(pixel);
                }
            }
        }
        return group;
    }

    // 1 = Wood Stem, 2 = Red Apple, 3 = White Highlight, 4 = Dark Shadow
    const applePalette = {
        1: new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.9 }),
        2: new THREE.MeshStandardMaterial({ color: 0xd12323, roughness: 0.5 }),
        3: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
        4: new THREE.MeshStandardMaterial({ color: 0x7a1111, roughness: 0.7 })
    };

    const appleMatrix = [
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 1, 1, 0, 0, 0, 0],
        [0, 2, 2, 2, 2, 2, 2, 0],
        [2, 3, 2, 2, 2, 2, 2, 2],
        [2, 3, 2, 2, 2, 2, 4, 2],
        [2, 2, 2, 2, 2, 4, 4, 2],
        [2, 2, 2, 2, 2, 4, 2, 2],
        [0, 2, 2, 2, 2, 2, 2, 0],
        [0, 0, 2, 2, 2, 2, 0, 0]
    ];

    const appleMesh = createVoxelModel(appleMatrix, applePalette, 0.025, 0.03);
    appleMesh.position.set(0.35, -0.15, -0.6); // Right hand
    appleMesh.rotation.set(0.1, -0.2, 0.2);
    armsGroup.add(appleMesh);

    // ==========================================
    // ⏰ BLOCKBENCH CLOCK MODEL LOADER
    // ==========================================
    const gltfLoader = new GLTFLoader();
    try {
        const gltf = await gltfLoader.loadAsync('/3D models/Clock1.glb');
        const customClock = gltf.scene;

        // 1. Auto-center the model around its own geometric center
        const box = new THREE.Box3().setFromObject(customClock);
        const center = box.getCenter(new THREE.Vector3());
        customClock.position.sub(center);

        // 2. Put inside a holder group for clean positioning & scaling
        const clockHolder = new THREE.Group();
        clockHolder.add(customClock);

        // 3. Scale down (Blockbench models are exported in 16-pixel units)
        clockHolder.scale.set(0.35, 0.35, 0.35);

        // 4. Place exactly in the center between left and right arms
        clockHolder.position.set(0.85, -0.04, -0.85);
        clockHolder.rotation.set(-3.14, 0.73, -3.01);

        armsGroup.add(clockHolder);

        // ==========================================
        // 🕹️ TRANSFORM CONTROLS (3D Drag & Drop Gizmo)
        // ==========================================
        const transformControls = new TransformControls(camera, canvas);
        transformControls.attach(clockHolder);
        scene.add(transformControls.getHelper ? transformControls.getHelper() : transformControls);

        // Disable OrbitControls while dragging gizmo
        transformControls.addEventListener('dragging-changed', (event) => {
            controls.enabled = !event.value;
        });

        // Print exact coordinates to console whenever you drag or rotate!
        transformControls.addEventListener('objectChange', () => {
            console.log(
                `📍 clockHolder.position.set(${clockHolder.position.x.toFixed(2)}, ${clockHolder.position.y.toFixed(2)}, ${clockHolder.position.z.toFixed(2)});\n` +
                `🔄 clockHolder.rotation.set(${clockHolder.rotation.x.toFixed(2)}, ${clockHolder.rotation.y.toFixed(2)}, ${clockHolder.rotation.z.toFixed(2)});`
            );
        });

        // Hotkeys: T = Move, E = Rotate, S = Scale
        window.addEventListener('keydown', (e) => {
            if (e.key === 't') transformControls.setMode('translate');
            if (e.key === 'e') transformControls.setMode('rotate');
            if (e.key === 's') transformControls.setMode('scale');
        });

        console.log("Clock1.glb loaded & centered successfully!", customClock);
    } catch (err) {
        console.error("Failed to load Clock1.glb:", err);
    }

}


