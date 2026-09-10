import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls, TransformControlsGizmo } from 'three/addons/controls/TransformControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/Addons.js';

// shared clock animation state
let activeMinuteHand = null;
let activeHourHand = null;

// angles (in radians)

let currentMinuteAngle = 0;
let targetMinuteAngle = 0;
let startMinuteAngle = 0;

let currentHourAngle = 0;
let targetHourAngle = 0;
let startHourAngle = 0;

// Transition tracking
let isTransitioning = false;
let transitionProgress = 1.0; // 1.0 means arrived / not moving
const TRANSITION_DURATION = 2.5; // Takes 2.5 seconds to travel to new time

let lastSetHours = null;
let lastSetMinutes = null;


// 🌌 Day / Night Sky & Lighting State
let sceneRef = null;
let sunLightRef = null;
let ambientLightRef = null;
let campfireLightRef = null;

const DAY_SKY = new THREE.Color(0x87ceeb);       // Minecraft Sky Blue
const NIGHT_SKY = new THREE.Color(0x080e1e);     // Deep Midnight Navy

let startSkyColor = new THREE.Color(0x87ceeb);
let targetSkyColor = new THREE.Color(0x87ceeb);

let startSunIntensity = 1.4;
let targetSunIntensity = 1.4;

let startAmbientIntensity = 0.4;
let targetAmbientIntensity = 0.4;

let baseCampfireIntensity = 2.5;



export async function initScene() {
    const canvas = document.getElementById('webGPU-canvas');

    // ==========================================
    // 1. 🌌 SCENE & FOG
    // ==========================================
    const scene = new THREE.Scene();
    sceneRef = scene;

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
    camera.position.set(0, 1.7, 2.5); // Eye height at 1.6 blocks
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
    ambientLightRef = ambientLight;



    const sunLight = new THREE.DirectionalLight(0xfff4e5, 1.4);
    sunLightRef = sunLight;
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
    // 🔥 CAMPFIRE ON RIGHT LEDGE
    // ==========================================
    const campfireGroup = new THREE.Group();

    // 1. Wood Logs Base (Dark Brown Oak Logs)
    const logMaterial = new THREE.MeshStandardMaterial({ color: 0x4a3319, roughness: 0.95 });
    const logGeom = new THREE.BoxGeometry(0.8, 0.15, 0.18);

    // Two horizontal logs
    const log1 = new THREE.Mesh(logGeom, logMaterial);
    log1.position.set(0, 0.08, 0.25);
    campfireGroup.add(log1);

    const log2 = new THREE.Mesh(logGeom, logMaterial);
    log2.position.set(0, 0.08, -0.25);
    campfireGroup.add(log2);

    // Two crossed vertical logs
    const log3 = new THREE.Mesh(logGeom, logMaterial);
    log3.rotation.y = Math.PI / 2;
    log3.position.set(0.25, 0.15, 0);
    campfireGroup.add(log3);

    const log4 = new THREE.Mesh(logGeom, logMaterial);
    log4.rotation.y = Math.PI / 2;
    log4.position.set(-0.25, 0.15, 0);
    campfireGroup.add(log4);

    // 2. Glowing Fire Embers (Glowing Orange)
    const emberMaterial = new THREE.MeshStandardMaterial({
        color: 0xff4400,
        emissive: 0xff6600,
        emissiveIntensity: 2.0
    });
    const ember = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 0.35), emberMaterial);
    ember.position.set(0, 0.18, 0);
    campfireGroup.add(ember);

    // 3. Place campfire on the right cliff ledge
    campfireGroup.position.set(1.5, 0.5, 0.5);
    scene.add(campfireGroup);

    // Warm Amber Firelight
    const campfireLight = new THREE.PointLight(0xff7722, 2.5, 8, 2);
    campfireLightRef = campfireLight;

    campfireLight.position.set(1.5, 1.0, 0.5); // Sits right above the flame
    scene.add(campfireLight);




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


    let lastTime = performance.now();


    renderer.setAnimationLoop((time) => {
        const now = time || performance.now();
        const delta = (now - lastTime) / 1000;
        lastTime = now;

        // 🎬 If we are traveling to a new city time:
        if (isTransitioning) {
            // Advance progress from 0.0 to 1.0 over 2.5 seconds
            transitionProgress += delta / TRANSITION_DURATION;

            if (transitionProgress >= 1.0) {
                transitionProgress = 1.0;
                isTransitioning = false; // We arrived!
            }

            // 🌊 Smooth Sine Wave Easing (Ease In - Ease Out)
            const ease = (1 - Math.cos(transitionProgress * Math.PI)) / 2;

            // Smoothly interpolate angles from start to target
            currentMinuteAngle = startMinuteAngle + (targetMinuteAngle - startMinuteAngle) * ease;
            currentHourAngle = startHourAngle + (targetHourAngle - startHourAngle) * ease;

            if (activeMinuteHand) activeMinuteHand.rotation.z = currentMinuteAngle;
            if (activeHourHand) activeHourHand.rotation.z = currentHourAngle;

            // 🌅 Smoothly blend Sky & Fog Color
            if (sceneRef) {
                sceneRef.background.copy(startSkyColor).lerp(targetSkyColor, ease);
                sceneRef.fog.color.copy(sceneRef.background);
            }

            // ☀️ Smoothly blend Sun & Ambient Intensity
            if (sunLightRef) {
                sunLightRef.intensity = startSunIntensity + (targetSunIntensity - startSunIntensity) * ease;
            }
            if (ambientLightRef) {
                ambientLightRef.intensity = startAmbientIntensity + (targetAmbientIntensity - startAmbientIntensity) * ease;
            }
        } else {
            // ⏰ Real-time idle ticking!
            currentMinuteAngle += (delta / 3600) * Math.PI * 2;
            currentHourAngle += (delta / 43200) * Math.PI * 2;
            if (activeMinuteHand) activeMinuteHand.rotation.z = currentMinuteAngle;
            if (activeHourHand) activeHourHand.rotation.z = currentHourAngle;
        }

        // 🔥 Organic Firelight Flicker
        const timeSec = (time || performance.now()) / 1000;
        const flicker = Math.sin(timeSec * 14) * 0.3 + Math.sin(timeSec * 27) * 0.2 + (Math.random() - 0.5) * 0.15;
        campfireLight.intensity = Math.max(0.4, baseCampfireIntensity + flicker);



        controls.update();
        renderer.render(scene, camera);
    });



    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    const ModelLoader = new GLTFLoader();

    try {
        const gltf = await ModelLoader.loadAsync('/3D models/MinecraftClock NEW .gltf');

        const clockModel = gltf.scene;


        console.log(`Model added successfully`, clockModel);
        clockModel.traverse((child) => {
            if (child.isMesh && child.material && child.material.map) {
                child.material.map.magFilter = THREE.NearestFilter;
                child.material.map.minFilter = THREE.NearestFilter;
                child.material.map.generateMipmaps = false;
                child.material.map.needsUpdate = true;
            }
        });

        const minuteHand = clockModel.getObjectByProperty('name', "minute_hand");
        const hourHand = clockModel.getObjectByProperty('name', "hour_hand");
        console.log(`minute hand is found`, minuteHand);
        console.log(`hour hand is found`, hourHand);

        const box = new THREE.Box3().setFromObject(clockModel);
        console.log(`Box from clock model is`, box);

        const center = box.getCenter(new THREE.Vector3());
        clockModel.position.sub(center);


        const clockHolder = new THREE.Group();

        clockHolder.add(clockModel);

        clockHolder.scale.set(0.41, 0.55, 0.42);

        clockHolder.position.set(-0.77, 0.04, -0.80);
        clockHolder.rotation.set(-3.03, -0.61, -3.06);
        // 5. Parent it to Steve's arms!
        armsGroup.add(clockHolder);


        const transformGizmo = new TransformControls(camera, renderer.domElement);

        scene.add(transformGizmo.getHelper ? transformGizmo.getHelper() : transformGizmo);

        transformGizmo.addEventListener('dragging-changed', (e) => {
            controls.enabled = !e.value
        });

        window.addEventListener('keydown', (e) => {
            const key = e.key.toLowerCase();

            if (key === 't') {
                transformGizmo.setMode('translate');
            }

            if (key === 'e') {
                transformGizmo.setMode('rotate');
            }

            if (key === 's') {
                transformGizmo.setMode('scale');
            }
        });


        transformGizmo.addEventListener('objectChange', () => {
            const target = transformGizmo.object;

            if (target) {
                console.log(
                    `position.set(${target.position.x.toFixed(2)}, ${target.position.y.toFixed(2)}, ${target.position.z.toFixed(2)}); \n` +

                    `rotation.set(${target.rotation.x.toFixed(2)}, ${target.rotation.y.toFixed(2)}, ${target.rotation.z.toFixed(2)}); \n` +

                    `scale.set(${target.scale.x.toFixed(2)}, ${target.scale.y.toFixed(2)}, ${target.scale.z.toFixed(2)});`

                );
            }
        })

        //transformGizmo.attach(clockHolder);

        activeMinuteHand = minuteHand;
        activeHourHand = hourHand;


    } catch (error) {
        console.error(`failed to add the model`, error);
    }



}

export function setClockTimeTo(hours, minutes) {

    // 🛑 If time is already the exact same, do nothing!
    if (lastSetHours === hours && lastSetMinutes === minutes) {
        return;
    }
    lastSetHours = hours;
    lastSetMinutes = minutes;

    // 1. Where should the hands point on a clock? (Between 0 and 2 * PI)
    // Minute: (minutes / 60) * 360°
    const desiredMinuteAngle = (minutes / 60) * Math.PI * 2;

    // Hour: ((hours % 12 + minutes / 60) / 12) * 360°
    const desiredHourAngle = (((hours % 12) + (minutes / 60)) / 12) * Math.PI * 2;

    // 2. FORWARD-ONLY MATH (Never go backwards!)
    // How far ahead is the target minute?
    let minuteDiff = (desiredMinuteAngle - (currentMinuteAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // Add 2 extra full spins (2 * Math.PI * 2) for a dramatic timelapse!
    targetMinuteAngle = currentMinuteAngle + minuteDiff + (Math.PI * 4);

    // How far ahead is the target hour?
    let hourDiff = (desiredHourAngle - (currentHourAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // The hour hand spins along with the minutes
    targetHourAngle = currentHourAngle + hourDiff + (Math.PI * 2);

    // 3. Save starting points and start the transition!
    startMinuteAngle = currentMinuteAngle;
    startHourAngle = currentHourAngle;
    transitionProgress = 0.0; // Reset progress to 0%
    isTransitioning = true;

    // ☀️ Detect if the destination city is in Day or Night (6 AM to 6 PM = Day)
    const isNight = hours < 6 || hours >= 18;

    // Set target colors and lighting
    if (isNight) {
        targetSkyColor.copy(NIGHT_SKY);
        targetSunIntensity = 0.15;        // Dim moonlight
        targetAmbientIntensity = 0.1;    // Dark night ambient
        baseCampfireIntensity = 3.2;     // 🔥 Campfire roars brightly in the dark!
    } else {
        targetSkyColor.copy(DAY_SKY);
        targetSunIntensity = 1.4;         // Bright golden sun
        targetAmbientIntensity = 0.4;    // Soft daylight ambient
        baseCampfireIntensity = 1.2;     // Subtle daylight embers
    }

    // Remember where we started from
    if (sceneRef) startSkyColor.copy(sceneRef.background);
    if (sunLightRef) startSunIntensity = sunLightRef.intensity;
    if (ambientLightRef) startAmbientIntensity = ambientLightRef.intensity;

}
