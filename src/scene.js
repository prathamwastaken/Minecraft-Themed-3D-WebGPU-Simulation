import * as THREE from 'three/webgpu';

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


    // 🔄 WebGPU Render Loop (draws at your monitor's refresh rate 60Hz/144Hz)
    renderer.setAnimationLoop(() => {
        renderer.render(scene, camera);
    });

    // 📐 Resize handler so it stays sharp if window is resized
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

}
