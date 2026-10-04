import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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

let leftPageCanvas = null;
let leftPageCtx = null;
export let leftPageTex = null;

let rightPageCanvas = null;
let rightPageCtx = null;
export let rightPageTex = null;

export function updateLeftPageWeather(weatherData) {
    if (!leftPageCtx || !leftPageTex) return;
    const ctx = leftPageCtx;
    const canvas = leftPageCanvas;

    // Background parchment
    ctx.fillStyle = '#e5ceaa';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Outer dark wood border
    ctx.strokeStyle = '#8e6c43';
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    
    // Inner lighter border
    ctx.strokeStyle = '#ceb38a';
    ctx.lineWidth = 20;
    ctx.strokeRect(34, 34, canvas.width - 68, canvas.height - 68);

    // Text settings
    ctx.fillStyle = '#1f1610';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // Title
    ctx.font = '52px "Minecraft"';
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillText("TODAY'S WEATHER", 344, 94);
    ctx.fillStyle = '#1f1610';
    ctx.fillText("TODAY'S WEATHER", 340, 90);

    // Divider line
    ctx.fillStyle = '#b39b76';
    ctx.fillRect(80, 160, 520, 6);

    // Extract dynamic data or use defaults
    let tempStr = "18°C";
    let iconStr = "☀️";
    let locationStr = "LONDON";
    let descStr = "MOSTLY SUNNY";
    let windStr = "14 m/s";
    let humidityStr = "60%";
    let highLowStr = "H: 22°C  L: 12°C";

    if (weatherData && weatherData.main) {
        tempStr = Math.round(weatherData.main.temp) + "°C";
        locationStr = weatherData.name.toUpperCase();
        descStr = (weatherData.weather && weatherData.weather[0]) ? weatherData.weather[0].description.toUpperCase() : "UNKNOWN";
        windStr = weatherData.wind ? weatherData.wind.speed + " m/s" : "N/A";
        humidityStr = weatherData.main.humidity + "%";
        if (weatherData.main.temp_max !== undefined && weatherData.main.temp_min !== undefined) {
            highLowStr = `HIGH: ${Math.round(weatherData.main.temp_max)}°C   LOW: ${Math.round(weatherData.main.temp_min)}°C`;
        }
        
        // Pick an emoji based on weather condition
        const mainCond = (weatherData.weather && weatherData.weather[0]) ? weatherData.weather[0].main.toLowerCase() : "clear";
        if (mainCond.includes('clear')) iconStr = "☀️";
        else if (mainCond.includes('cloud')) iconStr = "☁️";
        else if (mainCond.includes('rain') || mainCond.includes('drizzle')) iconStr = "🌧️";
        else if (mainCond.includes('thunder')) iconStr = "⚡";
        else if (mainCond.includes('snow')) iconStr = "❄️";
        else iconStr = "🌫️";
    }

    // Icon & Temp
    ctx.font = '130px "Minecraft"';
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillText(iconStr, 238, 238); // shadow
    ctx.fillStyle = '#1f1610';
    ctx.fillText(iconStr, 230, 230);
    
    ctx.font = 'bold 140px "Minecraft"';
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillText(tempStr, 446, 226); // shadow
    ctx.fillStyle = '#1f1610';
    ctx.fillText(tempStr, 440, 220);

    // Location
    ctx.font = 'bold 36px "Minecraft"';
    ctx.fillText(`LOCATION: ${locationStr} 📍`, 340, 420);
    
    // Condition
    ctx.font = 'bold 48px "Minecraft"';
    ctx.fillText(descStr, 340, 480);

    // Details (Left-aligned)
    ctx.textAlign = 'left';
    ctx.font = 'bold 34px "Minecraft"';
    ctx.fillText(highLowStr, 140, 600);
    ctx.fillText(`WIND SPEED: ${windStr}`, 140, 660);
    ctx.fillText(`HUMIDITY: ${humidityStr}`, 140, 720);

    // Notify Three.js to re-upload the canvas to the GPU
    leftPageTex.needsUpdate = true;
}

const createLeftPageTexture = () => {
    leftPageCanvas = document.createElement('canvas');
    leftPageCanvas.width = 1360; // 680 * 2
    leftPageCanvas.height = 1840; // 920 * 2
    leftPageCtx = leftPageCanvas.getContext('2d');
    leftPageCtx.scale(2, 2);

    leftPageTex = new THREE.CanvasTexture(leftPageCanvas);
    leftPageTex.minFilter = THREE.LinearMipmapLinearFilter;
    leftPageTex.magFilter = THREE.LinearFilter;
    leftPageTex.anisotropy = 16;
    leftPageTex.colorSpace = THREE.SRGBColorSpace;

    // Initial draw
    updateLeftPageWeather(null);
    
    return leftPageTex;
};

// Right Page Canvas Texture
export function updateRightPageForecast(forecastData) {
    if (!rightPageCtx || !rightPageTex) return;
    const ctx = rightPageCtx;
    const canvas = rightPageCanvas;

    // Background parchment
    ctx.fillStyle = '#e5ceaa';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Outer dark wood border
    ctx.strokeStyle = '#8e6c43';
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    
    // Inner lighter border
    ctx.strokeStyle = '#ceb38a';
    ctx.lineWidth = 20;
    ctx.strokeRect(34, 34, canvas.width - 68, canvas.height - 68);

    ctx.fillStyle = '#1f1610';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // Title
    ctx.font = '52px "Minecraft"';
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillText("5-DAY FORECAST", 344, 94);
    ctx.fillStyle = '#1f1610';
    ctx.fillText("5-DAY FORECAST", 340, 90);

    // Divider line
    ctx.fillStyle = '#b39b76';
    ctx.fillRect(80, 160, 520, 6);

    // Grid (2 rows, 3 columns)
    const drawDay = (day, icon, temp, x, y) => {
        // Box
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.fillRect(x - 80, y, 160, 220);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 8;
        ctx.strokeRect(x - 80, y, 160, 220);

        ctx.fillStyle = '#1f1610';
        ctx.font = 'bold 32px "Minecraft"';
        ctx.fillText(day, x, y + 20);
        
        ctx.font = '64px "Minecraft"';
        ctx.fillText(icon, x, y + 70);
        
        ctx.font = 'bold 30px "Minecraft"';
        ctx.fillText(temp, x, y + 160);
    };

    if (forecastData && forecastData.list) {
        const dailyData = {};
        forecastData.list.forEach(item => {
            const date = new Date(item.dt * 1000);
            const dayStr = date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
            const dateStr = date.toISOString().split('T')[0];
            
            if (!dailyData[dateStr]) {
                dailyData[dateStr] = {
                    day: dayStr,
                    min: item.main.temp_min,
                    max: item.main.temp_max,
                    conditions: {}
                };
            } else {
                if (item.main.temp_min < dailyData[dateStr].min) dailyData[dateStr].min = item.main.temp_min;
                if (item.main.temp_max > dailyData[dateStr].max) dailyData[dateStr].max = item.main.temp_max;
            }
            
            const mainCond = item.weather[0].main.toLowerCase();
            if (!dailyData[dateStr].conditions[mainCond]) {
                dailyData[dateStr].conditions[mainCond] = 0;
            }
            dailyData[dateStr].conditions[mainCond]++;
        });

        const sortedDates = Object.keys(dailyData).sort();
        const daysToDraw = sortedDates.slice(0, 6).map(dateStr => dailyData[dateStr]);
        
        const coords = [
            {x: 170, y: 240}, {x: 340, y: 240}, {x: 510, y: 240},
            {x: 170, y: 500}, {x: 340, y: 500}, {x: 510, y: 500}
        ];
        
        daysToDraw.forEach((data, index) => {
            if (index >= 6) return;
            
            let mostFreqCond = 'clear';
            let maxCount = 0;
            for (const [cond, count] of Object.entries(data.conditions)) {
                if (count > maxCount) {
                    maxCount = count;
                    mostFreqCond = cond;
                }
            }
            
            let iconStr = "☀️";
            if (mostFreqCond.includes('clear')) iconStr = "☀️";
            else if (mostFreqCond.includes('cloud')) iconStr = "☁️";
            else if (mostFreqCond.includes('rain') || mostFreqCond.includes('drizzle')) iconStr = "🌧️";
            else if (mostFreqCond.includes('thunder')) iconStr = "⚡";
            else if (mostFreqCond.includes('snow')) iconStr = "❄️";
            else iconStr = "🌫️";
            
            const tempStr = `${Math.round(data.max)}°/${Math.round(data.min)}°`;
            drawDay(data.day, iconStr, tempStr, coords[index].x, coords[index].y);
        });
    } else {
        drawDay("MON", "☀️", "21°/12°", 170, 240);
        drawDay("TUE", "☁️", "20°/12°", 340, 240);
        drawDay("WED", "🌧️", "16°/10°", 510, 240);
        drawDay("THU", "⛅", "18°/11°", 170, 500);
        drawDay("FRI", "☀️", "22°/13°", 340, 500);
        drawDay("SAT", "☀️", "23°/14°", 510, 500);
    }
    
    rightPageTex.needsUpdate = true;
}

const createRightPageTexture = () => {
    rightPageCanvas = document.createElement('canvas');
    rightPageCanvas.width = 1360;
    rightPageCanvas.height = 1840;
    rightPageCtx = rightPageCanvas.getContext('2d');
    rightPageCtx.scale(2, 2);

    rightPageTex = new THREE.CanvasTexture(rightPageCanvas);
    rightPageTex.minFilter = THREE.LinearMipmapLinearFilter;
    rightPageTex.magFilter = THREE.LinearFilter;
    rightPageTex.anisotropy = 16;
    rightPageTex.colorSpace = THREE.SRGBColorSpace;
    
    updateRightPageForecast(null);
    return rightPageTex;
};

let leftPageMesh = null;
let rightPageMesh = null;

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
        
        // Attach 3D Paper Meshes with CanvasTextures to the hinges
        if (leftCoverPivot && rightCoverPivot) {
            const pageGeo = new THREE.PlaneGeometry(0.34, 0.46);
            
            const leftMat = new THREE.MeshStandardMaterial({ 
                map: createLeftPageTexture(),
                roughness: 0.9,
                metalness: 0.1,
                side: THREE.DoubleSide
            });
            leftPageMesh = new THREE.Mesh(pageGeo, leftMat);
            leftPageMesh.position.set(-0.17, 0.04, 0); 
            leftPageMesh.rotation.x = -Math.PI / 2;
            leftCoverPivot.add(leftPageMesh);
            
            const rightMat = new THREE.MeshStandardMaterial({ 
                map: createRightPageTexture(),
                roughness: 0.9,
                metalness: 0.1,
                side: THREE.DoubleSide
            });
            rightPageMesh = new THREE.Mesh(pageGeo, rightMat);
            rightPageMesh.position.set(0.17, 0.04, 0);
            rightPageMesh.rotation.x = -Math.PI / 2;
            rightCoverPivot.add(rightPageMesh);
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
    if (!isBookOpen && leftPageMesh && rightPageMesh) {
        leftPageMesh.visible = false;
        rightPageMesh.visible = false;
    } else if (isBookOpen && leftPageMesh && rightPageMesh) {
        leftPageMesh.visible = true;
        rightPageMesh.visible = true;
    }
}


export function openBookImmediate() {
    isBookOpen = true;
    const foldRad = THREE.MathUtils.degToRad(8); // 8° gentle fold
    if (leftCoverPivot) leftCoverPivot.rotation.z = -foldRad;
    if (rightCoverPivot) rightCoverPivot.rotation.z = foldRad;
    if (leftPageMesh) leftPageMesh.visible = true;
    if (rightPageMesh) rightPageMesh.visible = true;
}

export function closeBookImmediate() {
    isBookOpen = false;
    const closeRad = Math.PI / 2.05; // Closed shut
    if (leftCoverPivot) leftCoverPivot.rotation.z = -closeRad;
    if (rightCoverPivot) rightCoverPivot.rotation.z = closeRad;
    if (leftPageMesh) leftPageMesh.visible = false;
    if (rightPageMesh) rightPageMesh.visible = false;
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
