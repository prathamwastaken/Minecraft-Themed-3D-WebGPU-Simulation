import * as THREE from 'three/webgpu';
import { CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';

export let bookRoot;
export let leftCoverPivot;
export let rightCoverPivot;
export let isBookOpen = false;

// Dummy HTML structure for the book pages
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
        <div class="book-tabs" style="position: absolute; top: -56px; left: 0px; display: flex; gap: 4px;">
            <div style="background: #e5ceaa; outline: 4px solid #8e6c43; width: 60px; height: 50px; display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 10;">
                <div style="font-size: 24px;">☀️</div>
                <div style="font-size: 10px; margin-top: 2px; font-weight: bold;">CURRENT</div>
            </div>
            <div style="background: #aab5e5; outline: 4px solid #8e6c43; width: 60px; height: 50px; display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 0; transform: translateY(6px);">
                <div style="font-size: 24px;">🌧️</div>
                <div style="font-size: 10px; margin-top: 2px; font-weight: bold;">HOURLY</div>
            </div>
            <div style="background: #aae5aa; outline: 4px solid #8e6c43; width: 60px; height: 50px; display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 0; transform: translateY(6px);">
                <div style="font-size: 24px;">📅</div>
                <div style="font-size: 10px; margin-top: 2px; font-weight: bold;">DAILY</div>
            </div>
        </div>

        <div style="text-align: center; margin-top: 5px;">
            <h1 style="margin: 0; font-size: 28px; text-shadow: 2px 2px 0px rgba(0,0,0,0.1);">TODAY'S WEATHER</h1>
            <div style="border-bottom: 3px solid #b39b76; margin: 10px 40px;"></div>
            
            <div style="display: flex; align-items: center; justify-content: center; margin-top: 20px;">
                <div style="font-size: 70px; margin-right: 15px; filter: drop-shadow(4px 4px 0px rgba(0,0,0,0.1));">☀️</div>
                <div style="font-size: 75px; font-weight: bold; text-shadow: 3px 3px 0px rgba(0,0,0,0.2);">18°C</div>
            </div>

            <div style="margin-top: 25px; font-size: 18px; font-weight: bold;">LOCATION: LONDON 📍</div>
            <div style="margin-top: 10px; font-size: 26px; font-weight: bold;">MOSTLY SUNNY</div>

            <div style="margin-top: 25px; text-align: left; padding-left: 40px; font-size: 20px; line-height: 1.5; font-weight: bold;">
                <div>HIGH: 22°C</div>
                <div>LOW: 12°C</div>
                <div>WIND: 14 km/h NW</div>
                <div>HUMIDITY: 60%</div>
            </div>
        </div>
    `;
    return div;
};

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
        <div class="book-tabs" style="position: absolute; top: -56px; right: 0px; display: flex; gap: 4px;">
            <div style="background: #e5aaba; outline: 4px solid #8e6c43; width: 60px; height: 50px; display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 0; transform: translateY(6px);">
                <div style="font-size: 24px;">⚙️</div>
                <div style="font-size: 10px; margin-top: 2px; font-weight: bold;">DETAILS</div>
            </div>
            <div style="background: #e5d3aa; outline: 4px solid #8e6c43; width: 60px; height: 50px; display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 0; transform: translateY(6px);">
                <div style="font-size: 24px;">🗺️</div>
                <div style="font-size: 10px; margin-top: 2px; font-weight: bold;">LOCATION</div>
            </div>
        </div>

        <div style="text-align: center; margin-top: 5px;">
            <h1 style="margin: 0; font-size: 28px; text-shadow: 2px 2px 0px rgba(0,0,0,0.1);">7-DAY FORECAST</h1>
            <div style="border-bottom: 3px solid #b39b76; margin: 10px 40px 20px 40px;"></div>

            <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; padding: 0 10px;">
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.1);">
                    <div style="font-size: 18px; font-weight: bold;">MON</div>
                    <div style="font-size: 35px; margin: 5px 0;">☀️</div>
                    <div style="font-size: 16px; font-weight: bold;">21°/12°</div>
                </div>
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.1);">
                    <div style="font-size: 18px; font-weight: bold;">TUE</div>
                    <div style="font-size: 35px; margin: 5px 0;">☁️</div>
                    <div style="font-size: 16px; font-weight: bold;">20°/12°</div>
                </div>
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.1);">
                    <div style="font-size: 18px; font-weight: bold;">WED</div>
                    <div style="font-size: 35px; margin: 5px 0;">🌧️</div>
                    <div style="font-size: 16px; font-weight: bold;">16°/10°</div>
                </div>
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.1);">
                    <div style="font-size: 18px; font-weight: bold;">THU</div>
                    <div style="font-size: 35px; margin: 5px 0;">⛅</div>
                    <div style="font-size: 16px; font-weight: bold;">18°/11°</div>
                </div>
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.1);">
                    <div style="font-size: 18px; font-weight: bold;">FRI</div>
                    <div style="font-size: 35px; margin: 5px 0;">☀️</div>
                    <div style="font-size: 16px; font-weight: bold;">22°/13°</div>
                </div>
                <div style="outline: 4px solid #b39b76; padding: 10px 5px; background: rgba(255,255,255,0.1);">
                    <div style="font-size: 18px; font-weight: bold;">SAT</div>
                    <div style="font-size: 35px; margin: 5px 0;">☀️</div>
                    <div style="font-size: 16px; font-weight: bold;">23°/14°</div>
                </div>
            </div>
        </div>
    `;
    return div;
};

export function initBookSystem() {
    bookRoot = new THREE.Group();
    bookRoot.name = 'BookRoot';
    
    // Scale and position for holding in hands
    bookRoot.scale.set(0.001, 0.001, 0.001); // 300px CSS = 0.3 units in 3D
    bookRoot.position.set(0, -0.3, -0.5); 
    bookRoot.rotation.x = -Math.PI / 4; // Tilted towards camera
    
    // Materials
    const coverMaterial = new THREE.MeshStandardMaterial({ color: '#553311', roughness: 0.9 });
    const spineMaterial = new THREE.MeshStandardMaterial({ color: '#331100', roughness: 0.9 });
    
    // Spine
    const spineGeo = new THREE.BoxGeometry(40, 480, 20);
    const spine = new THREE.Mesh(spineGeo, spineMaterial);
    bookRoot.add(spine);
    
    // Left Cover Pivot (hinge)
    leftCoverPivot = new THREE.Group();
    leftCoverPivot.position.set(-20, 0, 10);
    bookRoot.add(leftCoverPivot);
    
    // Left Cover Box
    const coverGeo = new THREE.BoxGeometry(340, 480, 10);
    const leftCover = new THREE.Mesh(coverGeo, coverMaterial);
    leftCover.position.set(-170, 0, -5); // Offset from pivot
    leftCoverPivot.add(leftCover);
    
    // Right Cover Pivot (hinge)
    rightCoverPivot = new THREE.Group();
    rightCoverPivot.position.set(20, 0, 10);
    bookRoot.add(rightCoverPivot);
    
    // Right Cover Box
    const rightCover = new THREE.Mesh(coverGeo, coverMaterial);
    rightCover.position.set(170, 0, -5); // Offset from pivot
    rightCoverPivot.add(rightCover);
    
    // CSS3D Pages
    const leftCSS = new CSS3DObject(createLeftPageHTML());
    leftCSS.position.set(-170, 0, 1); // Hover slightly above cover
    leftCoverPivot.add(leftCSS);
    
    const rightCSS = new CSS3DObject(createRightPageHTML());
    rightCSS.position.set(170, 0, 1);
    rightCoverPivot.add(rightCSS);
    
    // Start closed
    closeBookImmediate();
    
    return bookRoot;
}

export function setBookOpen(isOpen) {
    isBookOpen = Boolean(isOpen);
}

export function openBookImmediate() {
    leftCoverPivot.rotation.y = 0; // Flat open
    rightCoverPivot.rotation.y = 0;
    isBookOpen = true;
}

export function closeBookImmediate() {
    leftCoverPivot.rotation.y = Math.PI / 2.1; // Closed shut
    rightCoverPivot.rotation.y = -Math.PI / 2.1;
    isBookOpen = false;
}

export function updateBookAnimation(delta) {
    if (!bookRoot) return;
    
    const speed = 6.0;
    const targetLeftRot = isBookOpen ? 0 : Math.PI / 2.1;
    const targetRightRot = isBookOpen ? 0 : -Math.PI / 2.1;
    
    leftCoverPivot.rotation.y += (targetLeftRot - leftCoverPivot.rotation.y) * delta * speed;
    rightCoverPivot.rotation.y += (targetRightRot - rightCoverPivot.rotation.y) * delta * speed;
}
