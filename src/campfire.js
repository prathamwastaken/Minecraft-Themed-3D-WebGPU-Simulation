import * as THREE from 'three/webgpu';
import {
    positionLocal,
    uv,
    time,
    vec2,
    vec3,
    vec4,
    float,
    Fn,
    uniform,
    mix,
    texture,
    fract,
    floor
} from 'three/tsl';

// =========================================================================
// 🔥 Authentic Minecraft Campfire & Smoke Particles
// =========================================================================

let campfireGroup = null;
let fireMaterial = null;

// Smoke particle system state
const SMOKE_COUNT = 25;
let smokeInstancedMesh = null;
const smokeParticles = []; // { position, velocity, life, maxLife, scale }
let smokeTextures = [];

export function initCampfire(scene, position) {
    if (campfireGroup) {
        // If campfire already exists in this scene, simply update position and preserve active smoke/fire
        if (campfireGroup.parent === scene) {
            campfireGroup.position.copy(position);
            campfireGroup.position.y -= 0.2;
            return campfireGroup;
        }
        scene.remove(campfireGroup);
        campfireGroup.traverse((c) => {
            if (c.geometry) c.geometry.dispose();
            if (c.material) {
                const mats = Array.isArray(c.material) ? c.material : [c.material];
                mats.forEach(m => m.dispose());
            }
        });
        campfireGroup = null;
    }

    // Always clear particle references when performing a fresh initialization
    smokeParticles.length = 0;
    smokeTimer = 0;

    campfireGroup = new THREE.Group();
    campfireGroup.renderOrder = 10;
    campfireGroup.position.copy(position);
    // Align base of campfire to the ground (subtract half the height of the original bounding box approx)
    campfireGroup.position.y -= 0.2; 

    const textureLoader = new THREE.TextureLoader();

    // ─── 1. Campfire Logs ───
    const logTex = textureLoader.load('/textures/campfire/campfire_log_lit.png');
    logTex.magFilter = THREE.NearestFilter;
    logTex.minFilter = THREE.NearestFilter;
    logTex.colorSpace = THREE.SRGBColorSpace;

    // Minecraft log is roughly 16x16 pixels long, we use 1 unit = 1 block.
    // A log is usually 1 block long, and 0.25 blocks thick.
    const logGeo = new THREE.BoxGeometry(1.0, 0.25, 0.25);
    const logMat = new THREE.MeshStandardMaterial({
        map: logTex,
        roughness: 0.9,
    });

    // 4 logs in a hash pattern
    const offsets = [
        { x: 0, z: 0.25, rotY: 0 },
        { x: 0, z: -0.25, rotY: 0 },
        { x: 0.25, z: 0, rotY: Math.PI / 2 },
        { x: -0.25, z: 0, rotY: Math.PI / 2 },
    ];

    offsets.forEach(off => {
        const log = new THREE.Mesh(logGeo, logMat);
        log.position.set(off.x, 0.125, off.z);
        log.rotation.y = off.rotY;
        log.receiveShadow = true;
        log.castShadow = true;
        campfireGroup.add(log);
    });

    // ─── 2. Animated Fire Sprite ───
    const fireTex = textureLoader.load('/textures/campfire/campfire_fire.png');
    fireTex.magFilter = THREE.NearestFilter;
    fireTex.minFilter = THREE.NearestFilter;
    fireTex.wrapS = THREE.RepeatWrapping;
    fireTex.wrapT = THREE.RepeatWrapping;
    fireTex.colorSpace = THREE.SRGBColorSpace;

    // TSL Shader for animated flipbook texture
    // Assuming the texture is a vertical strip of frames.
    const frames = 8.0; // Campfire fire animation is 8 frames
    
    const fireShader = Fn(() => {
        const baseUv = uv();
        
        // Calculate frame based on time
        // 20 fps animation speed
        const currentFrame = floor(fract(time.mul(0.6)).mul(frames));
        
        // Offset V coordinate
        const frameHeight = float(1.0).div(frames);
        const vOffset = currentFrame.mul(frameHeight);
        
        const animatedUv = vec2(baseUv.x, baseUv.y.div(frames).add(vOffset));
        
        const color = texture(fireTex, animatedUv);
        
        // Discard based on both alpha channel and black pixels (since some Minecraft textures have black backgrounds instead of true alpha)
        const luminance = color.r.mul(0.299).add(color.g.mul(0.587)).add(color.b.mul(0.114));
        color.a.lessThan(0.5).or(luminance.lessThan(0.05)).discard();
        
        return color;
    });

    fireMaterial = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        alphaTest: 0.1
    });
    fireMaterial.colorNode = fireShader();

    // Two crossed planes for the fire
    const fireGeo = new THREE.PlaneGeometry(1.0, 1.0);
    const fireMesh1 = new THREE.Mesh(fireGeo, fireMaterial);
    fireMesh1.position.y = 0.5;
    fireMesh1.renderOrder = 10; // Render on top of clouds
    
    const fireMesh2 = new THREE.Mesh(fireGeo, fireMaterial);
    fireMesh2.position.y = 0.5;
    fireMesh2.rotation.y = Math.PI / 2;
    fireMesh2.renderOrder = 10; // Render on top of clouds

    campfireGroup.add(fireMesh1);
    campfireGroup.add(fireMesh2);

    // ─── 3. Smoke Particle System ───
    if (smokeTextures.length === 0) {
        for (let i = 0; i < 12; i++) {
            const tex = textureLoader.load(`/textures/campfire/big_smoke_${i}.png`);
            tex.magFilter = THREE.NearestFilter;
            tex.minFilter = THREE.NearestFilter;
            tex.colorSpace = THREE.SRGBColorSpace;
            smokeTextures.push(tex);
        }
    }

    // We'll use a PlaneGeometry for particles and manual lookAt for billboarding
    // Using NodeMaterial to ensure it sorts correctly with the Cloud NodeMaterial in WebGPU
    const smokeMat = new THREE.MeshBasicNodeMaterial({
        map: smokeTextures[0],
        transparent: true,
        depthWrite: false,
        depthTest: true,
        opacity: 0.8,
        alphaTest: 0.05
    });
    const smokeGeo = new THREE.PlaneGeometry(1, 1);

    for (let i = 0; i < SMOKE_COUNT; i++) {
        // Clone the material so each particle can have a different opacity/texture
        const sprite = new THREE.Mesh(smokeGeo, smokeMat.clone());
        sprite.visible = false;
        sprite.renderOrder = 10; // Ensure smoke renders on top of clouds
        campfireGroup.add(sprite);
        smokeParticles.push({
            mesh: sprite,
            active: false,
            life: 0,
            maxLife: 0,
            velocity: new THREE.Vector3()
        });
    }

    scene.add(campfireGroup);
    return campfireGroup;
}

function spawnSmokeParticle() {
    const p = smokeParticles.find(p => !p.active);
    if (!p) return;

    p.active = true;
    p.life = 0;
    p.maxLife = 2.0 + Math.random() * 1.5; // 2 to 3.5 seconds
    
    // Spawn near the fire
    p.mesh.position.set(
        (Math.random() - 0.5) * 0.4,
        0.5 + Math.random() * 0.2,
        (Math.random() - 0.5) * 0.4
    );
    
    // Float upwards with slight wind drift
    p.velocity.set(
        (Math.random() - 0.5) * 0.2,
        1.5 + Math.random() * 1.0,
        (Math.random() - 0.5) * 0.2
    );
    
    p.mesh.visible = true;
    p.mesh.scale.set(0.5, 0.5, 0.5);
}

let smokeTimer = 0;

export function updateCampfire(delta, cameraPos) {
    if (!campfireGroup) return;

    // Spawn new smoke periodically
    smokeTimer += delta;
    if (smokeTimer > 0.15) { // Spawn rate
        spawnSmokeParticle();
        smokeTimer = 0;
    }

    // Update smoke particles
    smokeParticles.forEach(p => {
        if (!p.active) return;

        p.life += delta;
        if (p.life >= p.maxLife) {
            p.active = false;
            p.mesh.visible = false;
            return;
        }

        // Move
        p.mesh.position.addScaledVector(p.velocity, delta);
        
        // Billboard (face camera)
        if (cameraPos) {
            p.mesh.lookAt(cameraPos);
        }

        // Expand as it rises
        const scale = 0.5 + (p.life / p.maxLife) * 1.5;
        p.mesh.scale.set(scale, scale, scale);

        // Animate texture frames (0 to 11)
        const frameProgress = p.life / p.maxLife;
        const frameIdx = Math.floor(frameProgress * 12);
        const clampedFrame = Math.min(Math.max(frameIdx, 0), 11);
        p.mesh.material.map = smokeTextures[clampedFrame];

        // Fade out near the end
        if (frameProgress > 0.7) {
            p.mesh.material.opacity = 1.0 - ((frameProgress - 0.7) / 0.3);
        } else {
            p.mesh.material.opacity = 0.8;
        }
    });
}
