import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import Stats from 'three/addons/libs/stats.module.js';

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

    // ==========================================
    // 2. 🎥 CAMERA (First-Person Eyes)
    // ==========================================
    const camera = new THREE.PerspectiveCamera(
        80.0,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
    );
    camera.position.set(-1.35, 1.98, -3.40); // Exact calibrated position
    camera.lookAt(9.79, 1.23, -4.23);       // Look towards calibrated horizon target


    // ==========================================
    // 3. 🎨 WEBGPU RENDERER
    // ==========================================
    const renderer = new THREE.WebGPURenderer({
        canvas: canvas,
        antialias: true
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    await renderer.init();

    // ⏱️ Temporary Top-Right FPS Meter
    const stats = new Stats();
    stats.dom.style.left = 'auto';
    stats.dom.style.right = '16px';
    stats.dom.style.top = '16px';
    stats.dom.style.zIndex = '9999';
    stats.dom.style.position = 'fixed';
    document.body.appendChild(stats.dom);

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

    // (5x5 Greybox blocks replaced with real 3D Minecraft Mountain Landscape GLB)

    // Warm Amber Firelight (Positioned dynamically at the 3D Campfire mesh)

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





    // Attach arms to camera & add camera to scene (hidden for unobstructed vista view)
    armsGroup.visible = false;
    camera.add(armsGroup);
    scene.add(camera);

    // ==========================================
    // 7. 🎮 CONTROLS & HOTKEYS
    // ==========================================


    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(9.79, 1.23, -4.23);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI; // Full free rotation
    controls.saveState();

    function logCameraCoords() {
        const radToDeg = (rad) => (rad * (180 / Math.PI)).toFixed(1);
        console.log(
            `\n================= 📸 CAMERA & ANGLES =================\n` +
            `// 📍 1. Position & Target (Orbit / LookAt):\n` +
            `camera.position.set(${camera.position.x.toFixed(2)}, ${camera.position.y.toFixed(2)}, ${camera.position.z.toFixed(2)});\n` +
            `controls.target.set(${controls.target.x.toFixed(2)}, ${controls.target.y.toFixed(2)}, ${controls.target.z.toFixed(2)});\n` +
            `\n// 🔄 2. Exact Rotation Angles (Euler):\n` +
            `camera.rotation.set(${camera.rotation.x.toFixed(3)}, ${camera.rotation.y.toFixed(3)}, ${camera.rotation.z.toFixed(3)});\n` +
            `// (In Degrees -> Pitch: ${radToDeg(camera.rotation.x)}°, Yaw: ${radToDeg(camera.rotation.y)}°, Roll: ${radToDeg(camera.rotation.z)}°)\n` +
            `\n// 🔍 3. Field of View:\n` +
            `camera.fov = ${camera.fov.toFixed(1)};\n` +
            `======================================================\n`
        );
    }

    // Auto-log to console whenever the user finishes moving / rotating the camera
    controls.addEventListener('end', logCameraCoords);

    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        if (key === 'r') {
            camera.position.set(-0.36, 1.72, -3.39);
            controls.target.set(9.94, 1.03, -3.66);
            controls.reset();
            logCameraCoords();
        }
        if (key === 'c') {
            logCameraCoords();
        }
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

            // 🌅 Smoothly blend Sky Color
            if (sceneRef) {
                sceneRef.background.copy(startSkyColor).lerp(targetSkyColor, ease);
                if (sceneRef.fog) sceneRef.fog.color.copy(sceneRef.background);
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
        stats.update();
    });



    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    rendererRef = renderer;

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/');
    dracoLoader.setDecoderConfig({ type: 'wasm' });
    const workerLimit = Math.max(2, Math.min(navigator.hardwareConcurrency || 4, 8));
    dracoLoader.setWorkerLimit(workerLimit);
    dracoLoader.preload();
    console.log(`⚡ DRACOLoader initialized with ${workerLimit} multi-threaded WASM workers.`);

    const ModelLoader = new GLTFLoader();
    ModelLoader.setDRACOLoader(dracoLoader);
    ModelLoaderRef = ModelLoader;

    // Load initial tier (defaults to 'low' for instant 60fps, user can switch to medium/ultra)
    const initialTier = localStorage.getItem('mc_render_tier') || 'low';
    await switchLandscapeTier(initialTier);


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

// 🎨 Configure crisp Minecraft materials & alpha cutout
function applyMinecraftMaterials(landscapeModel) {
    landscapeModel.traverse((child) => {
        const childName = (child.name || '').toLowerCase();

        if (childName.includes('leaf_litter')) {
            child.visible = false;
            return;
        }

        if (child.isMesh) {
            child.frustumCulled = true;
            if (child.geometry) {
                if (!child.geometry.boundingSphere) child.geometry.computeBoundingSphere();
                if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
            }

            if (child.material) {
                const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((mat) => {
                const matName = (mat.name || '').toLowerCase();
                const combined = childName + ' ' + matName;

                if (mat.map) {
                    mat.map.generateMipmaps = true;
                    mat.map.magFilter = THREE.NearestFilter;
                    mat.map.minFilter = THREE.NearestMipmapLinearFilter;
                    mat.map.needsUpdate = true;
                }

                if (combined.includes('water')) {
                    mat.transparent = true;
                    mat.opacity = 0.88;
                    mat.depthWrite = true;
                    mat.side = THREE.DoubleSide;
                    mat.roughness = 0.15;
                    mat.metalness = 0.1;
                    mat.needsUpdate = true;
                } else if (
                    combined.includes('grass') ||
                    combined.includes('flower') ||
                    combined.includes('dandelion') ||
                    combined.includes('poppy') ||
                    combined.includes('fern') ||
                    combined.includes('bush') ||
                    combined.includes('foliage') ||
                    combined.includes('wildflower') ||
                    combined.includes('cherry') ||
                    combined.includes('pink_petals') ||
                    combined.includes('fire')
                ) {
                    mat.transparent = true;
                    mat.alphaTest = 0.5;
                    mat.depthWrite = true;
                    mat.side = THREE.DoubleSide;
                    mat.needsUpdate = true;
                } else {
                    mat.transparent = false;
                    mat.depthWrite = true;
                    mat.depthTest = true;
                    mat.side = THREE.FrontSide;
                    mat.needsUpdate = true;
                }

                if (combined.includes('fire') && !combined.includes('bush')) {
                    mat.emissive = new THREE.Color(0xff5500);
                    mat.emissiveIntensity = 2.5;
                    mat.transparent = true;
                    mat.alphaTest = 0.1;
                    mat.side = THREE.DoubleSide;
                    mat.needsUpdate = true;
                }
            });
        }
    }
    });
}

// ⚙️ Graphics & Render Distance Quality Switcher
let currentLandscapeModel = null;
let rendererRef = null;
let ModelLoaderRef = null;

export async function switchLandscapeTier(tier) {
    if (!sceneRef || !ModelLoaderRef) return;
    localStorage.setItem('mc_render_tier', tier);

    let modelPath = '/3D models/mountain_landscape_low.glb';
    let pixelRatio = 1.0;

    if (tier === 'medium') {
        modelPath = '/3D models/mountain_landscape.glb';
        pixelRatio = 1.15;
    } else if (tier === 'ultra') {
        modelPath = '/3D models/mountain_landscape_ultra.glb';
        pixelRatio = 1.25;
    }

    if (rendererRef) {
        rendererRef.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatio));
    }

    console.log(`Loading graphics tier "${tier}" from ${modelPath}...`);

    try {
        const gltf = await ModelLoaderRef.loadAsync(modelPath);
        const newModel = gltf.scene;
        newModel.position.set(960.5, -76.0, 74.0);

        applyMinecraftMaterials(newModel);

        if (currentLandscapeModel) {
            sceneRef.remove(currentLandscapeModel);
            currentLandscapeModel.traverse((c) => {
                if (c.geometry) c.geometry.dispose();
            });
        }

        currentLandscapeModel = newModel;
        sceneRef.add(newModel);

        const campfireMesh = newModel.getObjectByName('Campfire__4') || newModel.getObjectByName('Campfire');
        if (campfireMesh && campfireLightRef) {
            const cfBox = new THREE.Box3().setFromObject(campfireMesh);
            const cfCenter = cfBox.getCenter(new THREE.Vector3());
            campfireLightRef.position.set(cfCenter.x, cfCenter.y + 0.6, cfCenter.z);
        }

        console.log(`Graphics tier "${tier}" applied successfully!`);
    } catch (err) {
        console.error('Failed to load graphics tier:', err);
    }
}

