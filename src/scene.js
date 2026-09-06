import * as THREE from 'three';

export function initScene() {
    const canvas = document.getElementById('webGPU-canvas');

    // 1. 🌌 SCENE (The 3D World)
    const scene = new THREE.Scene();

    // 2. 🎥 CAMERA (Your Eyes)
    // Field of view: 75 degrees, Aspect ratio: width/height, Near plane: 0.1, Far plane: 1000
    const camera = new THREE.PerspectiveCamera(
        75,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
    );
    // Move camera back along Z-axis so we aren't standing inside the block
    camera.position.z = 3;

    // 3. 🎨 RENDERER (The WebGL Painter)
    const renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true, // Smooth block edges
        alpha: true      // Transparent background
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    // 4. 📦 OUR FIRST 3D MINECRAFT BLOCK (Mesh = Geometry + Material)
    const geometry = new THREE.BoxGeometry(1, 1, 1); // 1x1x1 Cube
    const material = new THREE.MeshStandardMaterial({
        color: 0x55ff55, // Minecraft bright green
        wireframe: false
    });
    const block = new THREE.Mesh(geometry, material);
    scene.add(block);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.3);
    scene.add(ambientLight)


    const sunLight = new THREE.DirectionalLight(0xffffff, 1.5);
    sunLight.position.set(5, 10, 7);
    scene.add(sunLight);



    // 5. 🔄 THE RENDER LOOP (60 FPS Game Loop)
    function animate() {
        requestAnimationFrame(animate); // Asks browser for the next frame

        // Rotate the block slightly every frame!
        block.rotation.x += 0.01;
        block.rotation.y += 0.01;

        // Paint the scene through the camera
        renderer.render(scene, camera);
    }
    animate();

    // 6. 📐 HANDLE WINDOW RESIZE
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}
