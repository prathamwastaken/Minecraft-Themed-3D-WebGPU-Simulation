import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';

export let bookRoot;
export let bookModel = null;
export let leftCoverPivot = null;
export let rightCoverPivot = null;
export let isBookOpen = false;

// 6 interactive tabs
export let tabs = [];
export let defaultTabPositions = [];
export let activeTabIndex = 0; // 0 = Current, 1 = Hourly, 2 = 7-Day, 3 = Celestial, 4 = Location, 5 = Settings

// Raycaster for clicking tabs
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let activeCamera = null;

// Callbacks for when tabs change
const tabChangeCallbacks = [];
export function onTabChange(callback) {
    if (typeof callback === 'function') {
        tabChangeCallbacks.push(callback);
    }
}

export function setActiveTab(index) {
    if (index >= 0 && index < tabs.length && index !== activeTabIndex) {
        activeTabIndex = index;
        tabChangeCallbacks.forEach(cb => cb(activeTabIndex));
        console.log(`📖 Switched to Tab ${activeTabIndex + 1}`);
    }
}

export function getActiveTab() {
    return activeTabIndex;
}

// Left Page HTML Content
const createLeftPageHTML = () => {
    const div = document.createElement('div');
    div.className = 'book-page left-page';
    div.style.position = 'relative';
    div.style.width = '340px';
    div.style.height = '460px';
    div.style.backgroundColor = '#e5ceaa'; // Parchment base
    div.style.border = '10px solid #ceb38a'; // Inner lighter border
    div.style.outline = '6px solid #8e6c43'; // Outer dark wood border
    div.style.boxSizing = 'border-box';
    div.style.padding = '15px';
    div.style.color = '#1f1610';
    div.style.fontFamily = "'Minecraft', monospace";
    div.style.pointerEvents = 'auto';

    div.innerHTML = `
        <div style="text-align: center; margin-top: 15px;">
            <h1 style="margin: 0; font-size: 26px; text-shadow: 2px 2px 0px rgba(0,0,0,0.1);">TODAY'S WEATHER</h1>
            <div style="border-bottom: 3px solid #b39b76; margin: 10px 30px;"></div>
            
            <div style="display: flex; align-items: center; justify-content: center; margin-top: 25px;">
                <div style="font-size: 65px; margin-right: 15px; filter: drop-shadow(4px 4px 0px rgba(0,0,0,0.1));">☀️</div>
                <div style="font-size: 70px; font-weight: bold; text-shadow: 3px 3px 0px rgba(0,0,0,0.2);">18°C</div>
            </div>

            <div style="margin-top: 25px; font-size: 18px; font-weight: bold;">LOCATION: LONDON 📍</div>
            <div style="margin-top: 10px; font-size: 24px; font-weight: bold;">MOSTLY SUNNY</div>

            <div style="margin-top: 30px; text-align: left; padding-left: 35px; font-size: 19px; line-height: 1.6; font-weight: bold;">
                <div>HIGH: 22°C</div>
                <div>LOW: 12°C</div>
                <div>WIND: 14 km/h NW</div>
                <div>HUMIDITY: 60%</div>
            </div>
        </div>
    `;
    return div;
};

// Right Page HTML Content
const createRightPageHTML = () => {
    const div = document.createElement('div');
    div.className = 'book-page right-page';
    div.style.position = 'relative';
    div.style.width = '340px';
    div.style.height = '460px';
    div.style.backgroundColor = '#e5ceaa'; // Parchment base
    div.style.border = '10px solid #ceb38a'; // Inner lighter border
    div.style.outline = '6px solid #8e6c43'; // Outer dark wood border
    div.style.boxSizing = 'border-box';
    div.style.padding = '15px';
    div.style.color = '#1f1610';
    div.style.fontFamily = "'Minecraft', monospace";
    div.style.pointerEvents = 'auto';

    div.innerHTML = `
        <div style="text-align: center; margin-top: 15px;">
            <h1 style="margin: 0; font-size: 26px; text-shadow: 2px 2px 0px rgba(0,0,0,0.1);">7-DAY FORECAST</h1>
            <div style="border-bottom: 3px solid #b39b76; margin: 10px 30px 20px 30px;"></div>

            <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; padding: 0 5px;">
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.15);">
                    <div style="font-size: 16px; font-weight: bold;">MON</div>
                    <div style="font-size: 32px; margin: 4px 0;">☀️</div>
                    <div style="font-size: 15px; font-weight: bold;">21°/12°</div>
                </div>
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.15);">
                    <div style="font-size: 16px; font-weight: bold;">TUE</div>
                    <div style="font-size: 32px; margin: 4px 0;">☁️</div>
                    <div style="font-size: 15px; font-weight: bold;">20°/12°</div>
                </div>
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.15);">
                    <div style="font-size: 16px; font-weight: bold;">WED</div>
                    <div style="font-size: 32px; margin: 4px 0;">🌧️</div>
                    <div style="font-size: 15px; font-weight: bold;">16°/10°</div>
                </div>
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.15);">
                    <div style="font-size: 16px; font-weight: bold;">THU</div>
                    <div style="font-size: 32px; margin: 4px 0;">⛅</div>
                    <div style="font-size: 15px; font-weight: bold;">18°/11°</div>
                </div>
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.15);">
                    <div style="font-size: 16px; font-weight: bold;">FRI</div>
                    <div style="font-size: 32px; margin: 4px 0;">☀️</div>
                    <div style="font-size: 15px; font-weight: bold;">22°/13°</div>
                </div>
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.15);">
                    <div style="font-size: 16px; font-weight: bold;">SAT</div>
                    <div style="font-size: 32px; margin: 4px 0;">☀️</div>
                    <div style="font-size: 15px; font-weight: bold;">23°/14°</div>
                </div>
            </div>
        </div>
    `;
    return div;
};

let leftCSS = null;
let rightCSS = null;

export function initBookSystem() {
    bookRoot = new THREE.Group();
    bookRoot.name = 'BookRoot';
    
    // Scale and position for holding in hands
    bookRoot.scale.set(0.9, 0.9, 0.9);
    // User-calibrated coordinates
    bookRoot.position.set(-0.532, 0.261, -0.152);
    bookRoot.rotation.set(4.632, 3.131, -3.410);
    
    // Asynchronously load the 3D GLB model
    const loader = new GLTFLoader();
    loader.load('/3D models/book/minecraft_book.glb', (gltf) => {
        bookModel = gltf.scene;
        bookModel.name = 'MinecraftBookModel';
        bookRoot.add(bookModel);
        
        // Grab the hinges
        leftCoverPivot = bookModel.getObjectByName('BookPivotLeft');
        rightCoverPivot = bookModel.getObjectByName('BookPivotRight');
        
        // Collect all 6 tabs in order
        tabs = [];
        defaultTabPositions = [];
        for (let i = 1; i <= 6; i++) {
            const tab = bookModel.getObjectByName(`BookTab${i}`);
            if (tab) {
                tabs.push(tab);
                defaultTabPositions.push(tab.position.clone());
            }
        }
        
        // Setup crisp nearest-neighbor pixel texture filtering and ensure proper lighting
        bookModel.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                if (child.material) {
                    let oldMat = child.material;
                    if (oldMat.type !== 'MeshStandardMaterial') {
                        child.material = new THREE.MeshStandardMaterial({
                            color: oldMat.color || 0xffffff,
                            map: oldMat.map || null,
                            roughness: 0.9,
                            metalness: 0.0,
                            transparent: oldMat.transparent,
                            opacity: oldMat.opacity,
                            alphaTest: oldMat.alphaTest
                        });
                    }
                    child.material.fog = false; // Prevent hands/book disappearing in thick fog
                    if (child.material.map) {
                        child.material.map.magFilter = THREE.NearestFilter;
                        child.material.map.minFilter = THREE.NearestFilter;
                        child.material.map.generateMipmaps = false;
                        child.material.needsUpdate = true;
                    }
                }
            }
        });
        
        // Attach CSS3D Pages to the hinges so they fold perfectly with the 3D book
        if (leftCoverPivot && rightCoverPivot) {
            leftCSS = new CSS3DObject(createLeftPageHTML());
            leftCSS.scale.set(0.001, 0.001, 0.001); // 340px = 0.34m
            leftCSS.position.set(-0.17, 0.022, 0); // Positioned right over top parchment layer
            leftCSS.rotation.x = -Math.PI / 2;
            leftCoverPivot.add(leftCSS);
            
            rightCSS = new CSS3DObject(createRightPageHTML());
            rightCSS.scale.set(0.001, 0.001, 0.001);
            rightCSS.position.set(0.17, 0.022, 0);
            rightCSS.rotation.x = -Math.PI / 2;
            rightCoverPivot.add(rightCSS);
        }
        
        // Set initial state
        if (isBookOpen) {
            openBookImmediate();
        } else {
            closeBookImmediate();
        }
        
        console.log(`📖 3D Minecraft Book loaded successfully with ${tabs.length} interactive tabs.`);
    }, undefined, (err) => {
        console.error('Failed to load 3D Minecraft Book model:', err);
    });

    // Setup interactive raycasting click on tabs
    window.addEventListener('pointerdown', onPointerDown);

    return bookRoot;
}

export function setBookCamera(camera) {
    activeCamera = camera;
}

function onPointerDown(event) {
    if (!isBookOpen || tabs.length === 0 || !activeCamera) return;

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, activeCamera);
    const intersects = raycaster.intersectObjects(tabs, false);

    if (intersects.length > 0) {
        const clickedMesh = intersects[0].object;
        const index = tabs.indexOf(clickedMesh);
        if (index !== -1) {
            setActiveTab(index);
        }
    }
}

export function setBookOpen(isOpen) {
    isBookOpen = Boolean(isOpen);
    if (!isBookOpen && leftCSS && rightCSS) {
        leftCSS.visible = false;
        rightCSS.visible = false;
    } else if (isBookOpen && leftCSS && rightCSS) {
        leftCSS.visible = true;
        rightCSS.visible = true;
    }
}

/**
 * Dynamically adjusts the CSS filters on the book pages so they react to
 * time of day, campfire, and torchlight.
 */
export function updateBookLighting(isDark, torchIntensity) {
    if (!leftCSS || !rightCSS || !leftCSS.element || !rightCSS.element) return;
    
    // Default daytime brightness
    let brightness = 1.0;
    let sepia = 0.0;
    
    if (isDark) {
        // Base night darkness
        brightness = 0.25;
        
        // Add torch light (torchIntensity ranges from 0 to ~1.0)
        brightness += torchIntensity * 0.5;
        sepia += torchIntensity * 0.4; // Torch warmth
        
        // Campfire light (assumed constant when in scene)
        brightness += 0.35;
        sepia += 0.25;
    }
    
    // Clamp values
    brightness = Math.min(1.1, Math.max(0.1, brightness));
    sepia = Math.min(0.8, Math.max(0.0, sepia));
    
    const filterString = `brightness(${brightness}) sepia(${sepia}) hue-rotate(-5deg)`;
    leftCSS.element.style.filter = filterString;
    rightCSS.element.style.filter = filterString;
}

export function openBookImmediate() {
    isBookOpen = true;
    const foldRad = THREE.MathUtils.degToRad(8); // 8° gentle fold
    if (leftCoverPivot) leftCoverPivot.rotation.z = -foldRad;
    if (rightCoverPivot) rightCoverPivot.rotation.z = foldRad;
    if (leftCSS) leftCSS.visible = true;
    if (rightCSS) rightCSS.visible = true;
}

export function closeBookImmediate() {
    isBookOpen = false;
    const closeRad = Math.PI / 2.05; // Closed shut
    if (leftCoverPivot) leftCoverPivot.rotation.z = -closeRad;
    if (rightCoverPivot) rightCoverPivot.rotation.z = closeRad;
    if (leftCSS) leftCSS.visible = false;
    if (rightCSS) rightCSS.visible = false;
}

export function updateBookAnimation(delta) {
    if (!bookModel || !leftCoverPivot || !rightCoverPivot) return;
    
    const speed = 7.0;
    // 8° gentle fold when open, 88° when closed
    const targetFoldRad = isBookOpen ? THREE.MathUtils.degToRad(8) : Math.PI / 2.05;
    
    // Smoothly fold / unfold
    leftCoverPivot.rotation.z += (-targetFoldRad - leftCoverPivot.rotation.z) * delta * speed;
    rightCoverPivot.rotation.z += (targetFoldRad - rightCoverPivot.rotation.z) * delta * speed;
    
    // Smooth tab lift animation: active tab raises up to reveal full icon
    const tabLiftSpeed = 12.0;
    tabs.forEach((tab, i) => {
        if (!defaultTabPositions[i]) return;
        const isActive = (i === activeTabIndex);
        const base = defaultTabPositions[i];
        
        // Active tab slides outward along -Z by 0.012m (~12mm) and lifts slightly in Y by 0.002m
        const targetZ = base.z + (isActive ? -0.012 : 0);
        const targetY = base.y + (isActive ? 0.002 : 0);
        
        tab.position.z += (targetZ - tab.position.z) * delta * tabLiftSpeed;
        tab.position.y += (targetY - tab.position.y) * delta * tabLiftSpeed;
    });
}
