// =========================================================================
// 🔊 Minecraft Atmospheric Audio Engine (Campfire, Rain, Storm, Thunder, Wind)
// - Authentic audio from ImmersiveWeather_R11 mod:
//   * rain10.ogg (1.2MB high-fidelity ambient rain)
//   * storm-close.ogg (1.6MB immersive heavy thunderstorm)
//   * thunder1-6.ogg (dynamic acoustic lightning cracks)
//   * heavy-wind.ogg & howling-wind.ogg (authentic windscapes)
//   * campfire_crackle1-4.ogg (warm ambient campsite fires)
// - Equal-power seamless loop buffer generation (zero gaps, zero clicks)
// - Native Web Audio C++ audio-thread looping
// - Real-time smooth volume modulation via setTargetAtTime
// - System default output with optional Chrome native output selector (selectAudioOutput)
// =========================================================================

let audioCtx = null;
let masterGain = null;
let campfireGain = null;
let rainGain = null;
let stormGain = null;
let thunderGain = null;
let windGain = null;

// Sound Buffers
const buffers = {
    campfire: [],
    thunder: [],
    wind: []
};

let rawRainBuffer = null;
let rawStormBuffer = null;
let rawWindBuffer = null;

let seamlessRainBuffer = null;
let seamlessStormBuffer = null;
let seamlessWindBuffer = null;

let rainSource = null;
let stormSource = null;
let windSource = null;
let campfireTimer = null;
let clickBuffer = null;
const preloadedClickAudio = typeof Audio !== 'undefined' ? new Audio('/sounds/click.ogg') : null;

// Audio is unmuted by default unless the user explicitly muted it previously
let isMuted = localStorage.getItem('mc_audio_muted') === 'true';
let isInitialized = false;
let currentSinkId = localStorage.getItem('mc_audio_sink_id') || '';

const SOUND_FILES = {
    campfire: [
        '/sounds/campfire_crackle1.ogg',
        '/sounds/campfire_crackle2.ogg',
        '/sounds/campfire_crackle3.ogg',
        '/sounds/campfire_crackle4.ogg'
    ],
    thunder: [
        '/sounds/thunder1.ogg',
        '/sounds/thunder2.ogg',
        '/sounds/thunder3.ogg',
        '/sounds/thunder4.ogg',
        '/sounds/thunder5.ogg',
        '/sounds/thunder6.ogg'
    ],
    wind: [
        '/sounds/heavy-wind.ogg',
        '/sounds/wind-in-leaves.ogg'
    ]
};

/**
 * Creates an equal-power crossfaded seamless loop buffer from a single long audio clip.
 * Blends the tail into the head so looping is mathematically gapless and click-free.
 */
function createSeamlessLoop(ctx, rawBuffer, crossfadeSec = 2.0) {
    if (!rawBuffer) return null;
    const sampleRate = rawBuffer.sampleRate;
    const numChannels = rawBuffer.numberOfChannels;
    const crossfadeSamples = Math.min(
        Math.floor(crossfadeSec * sampleRate),
        Math.floor(rawBuffer.length * 0.25)
    );
    const loopLength = rawBuffer.length - crossfadeSamples;
    if (loopLength <= 0) return rawBuffer;

    const loopedBuffer = ctx.createBuffer(numChannels, loopLength, sampleRate);

    for (let ch = 0; ch < numChannels; ch++) {
        const inData = rawBuffer.getChannelData(ch);
        const outData = loopedBuffer.getChannelData(ch);

        // Copy main body
        for (let i = 0; i < loopLength; i++) {
            outData[i] = inData[i];
        }

        // Equal-power crossfade tail into head
        const tailOffset = loopLength;
        for (let i = 0; i < crossfadeSamples; i++) {
            const t = i / crossfadeSamples;
            const gainIn = Math.sin(t * 0.5 * Math.PI);
            const gainOut = Math.cos(t * 0.5 * Math.PI);
            outData[i] = outData[i] * gainIn + inData[tailOffset + i] * gainOut;
        }
    }
    return loopedBuffer;
}

/**
 * Loads and decodes an audio buffer from URL
 */
async function loadBuffer(url) {
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arrayBuf = await res.arrayBuffer();
        return await audioCtx.decodeAudioData(arrayBuf);
    } catch (e) {
        console.warn(`Could not load audio file ${url}:`, e);
        return null;
    }
}

/**
 * Loads all sound buffers
 */
async function loadAllBuffers() {
    // 1. Load ImmersiveWeather ambient rain (rain10.ogg is ~1.2MB, full ambient rain)
    rawRainBuffer = await loadBuffer('/sounds/rain10.ogg') || await loadBuffer('/sounds/rain9.ogg');
    if (rawRainBuffer) {
        seamlessRainBuffer = createSeamlessLoop(audioCtx, rawRainBuffer, 2.5);
        console.log(`🌧️ ImmersiveWeather rain loaded: ${(rawRainBuffer.length / rawRainBuffer.sampleRate).toFixed(1)}s (seamless loop ready)`);
    }

    // 2. Load ImmersiveWeather heavy storm (storm-close.ogg is ~1.6MB)
    rawStormBuffer = await loadBuffer('/sounds/storm-close.ogg') || await loadBuffer('/sounds/storm-away.ogg');
    if (rawStormBuffer) {
        seamlessStormBuffer = createSeamlessLoop(audioCtx, rawStormBuffer, 3.0);
        console.log(`⛈️ ImmersiveWeather storm loaded: ${(rawStormBuffer.length / rawStormBuffer.sampleRate).toFixed(1)}s`);
    }

    // 3. Load wind
    rawWindBuffer = await loadBuffer('/sounds/heavy-wind.ogg') || await loadBuffer('/sounds/wind-in-leaves.ogg');
    if (rawWindBuffer) {
        seamlessWindBuffer = createSeamlessLoop(audioCtx, rawWindBuffer, 2.5);
    }

    // 4. Load campfire crackles and thunder strikes
    for (const url of SOUND_FILES.campfire) {
        const buf = await loadBuffer(url);
        if (buf) buffers.campfire.push(buf);
    }

    for (const url of SOUND_FILES.thunder) {
        const buf = await loadBuffer(url);
        if (buf) buffers.thunder.push(buf);
    }

    // 5. Load authentic Minecraft UI button click sound
    clickBuffer = await loadBuffer('/sounds/click.ogg');
}

/**
 * Starts continuous looping rain
 */
function startContinuousRainLoop() {
    if (!audioCtx || !seamlessRainBuffer) return;
    if (rainSource) {
        try { rainSource.stop(); } catch (e) {}
    }
    rainSource = audioCtx.createBufferSource();
    rainSource.buffer = seamlessRainBuffer;
    rainSource.loop = true;
    rainSource.connect(rainGain);
    rainSource.start(0);
}

/**
 * Starts continuous looping storm ambience
 */
function startContinuousStormLoop() {
    if (!audioCtx || !seamlessStormBuffer) return;
    if (stormSource) {
        try { stormSource.stop(); } catch (e) {}
    }
    stormSource = audioCtx.createBufferSource();
    stormSource.buffer = seamlessStormBuffer;
    stormSource.loop = true;
    stormSource.connect(stormGain);
    stormSource.start(0);
}

/**
 * Starts continuous looping wind
 */
function startContinuousWindLoop() {
    if (!audioCtx || !seamlessWindBuffer) return;
    if (windSource) {
        try { windSource.stop(); } catch (e) {}
    }
    windSource = audioCtx.createBufferSource();
    windSource.buffer = seamlessWindBuffer;
    windSource.loop = true;
    windSource.connect(windGain);
    windSource.start(0);
}

/**
 * Campfire crackles scheduler
 */
function scheduleCampfireCrackle() {
    if (!audioCtx) return;

    const playRandomCrackle = () => {
        if (!isMuted && audioCtx && audioCtx.state === 'running' && buffers.campfire.length > 0) {
            const idx = Math.floor(Math.random() * buffers.campfire.length);
            const buf = buffers.campfire[idx];

            const src = audioCtx.createBufferSource();
            src.buffer = buf;
            src.playbackRate.value = 0.92 + Math.random() * 0.16;

            const gain = audioCtx.createGain();
            gain.gain.value = 0.5 + Math.random() * 0.4;

            src.connect(gain);
            gain.connect(campfireGain);

            src.start();
        }

        const nextDelay = 1200 + Math.random() * 2000;
        campfireTimer = setTimeout(playRandomCrackle, nextDelay);
    };

    playRandomCrackle();
}

/**
 * Triggers a rolling Minecraft thunder rumble after a lightning flash
 */
export function playThunder() {
    if (!audioCtx || isMuted || buffers.thunder.length === 0) return;

    setTimeout(() => {
        if (!audioCtx || isMuted) return;

        const idx = Math.floor(Math.random() * buffers.thunder.length);
        const buf = buffers.thunder[idx];

        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 0.90 + Math.random() * 0.16;

        const thunderNode = audioCtx.createGain();
        thunderNode.gain.setValueAtTime(1.10, audioCtx.currentTime);

        src.connect(thunderNode);
        thunderNode.connect(thunderGain);
        src.start();
    }, 250 + Math.random() * 200);
}

/**
 * Smooth real-time audio volume modulation (called in 60fps render loop)
 */
export function updateAudioWeather(weather, rainIntensity = 0.0, stormIntensity = 0.0, snowIntensity = 0.0, cloudsIntensity = 0.0) {
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const timeConstant = 0.25;

    // Rain Volume: Ambient gentle/moderate rain
    const targetRainVol = Math.max(0.0, Math.min(0.95, rainIntensity * 0.85 + stormIntensity * 0.25));
    if (rainGain) {
        rainGain.gain.setTargetAtTime(targetRainVol, now, timeConstant);
    }

    // Storm Volume: Heavy rolling storm roar & downpour
    const targetStormVol = Math.max(0.0, Math.min(1.0, stormIntensity * 0.90));
    if (stormGain) {
        stormGain.gain.setTargetAtTime(targetStormVol, now, timeConstant);
    }

    // Wind Volume: Snow, heavy overcast clouds, and storm gusts
    const targetWindVol = Math.max(0.0, Math.min(0.85, snowIntensity * 0.70 + cloudsIntensity * 0.35 + stormIntensity * 0.50));
    if (windGain) {
        windGain.gain.setTargetAtTime(targetWindVol, now, timeConstant);
    }

    // Campfire Volume: Sizzles gently in rain
    if (campfireGain) {
        const campfireVol = (rainIntensity > 0.1 || stormIntensity > 0.1) ? 0.50 : 0.75;
        campfireGain.gain.setTargetAtTime(campfireVol, now, timeConstant);
    }
}

/**
 * Initializes the Web Audio API context and loads all Minecraft sound buffers
 */
export async function initAudio() {
    if (isInitialized) return;

    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) {
            console.warn('Web Audio API not supported on this browser.');
            return;
        }

        audioCtx = new AudioContextClass();

        // If previously selected a specific sink, try to restore it
        if (currentSinkId && typeof audioCtx.setSinkId === 'function') {
            audioCtx.setSinkId(currentSinkId).catch(() => {});
        }

        // Master Gain
        masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(isMuted ? 0.0 : 0.85, audioCtx.currentTime);
        masterGain.connect(audioCtx.destination);

        // Sub Gains
        campfireGain = audioCtx.createGain();
        campfireGain.gain.setValueAtTime(0.75, audioCtx.currentTime);
        campfireGain.connect(masterGain);

        rainGain = audioCtx.createGain();
        rainGain.gain.setValueAtTime(0.0, audioCtx.currentTime);
        rainGain.connect(masterGain);

        stormGain = audioCtx.createGain();
        stormGain.gain.setValueAtTime(0.0, audioCtx.currentTime);
        stormGain.connect(masterGain);

        thunderGain = audioCtx.createGain();
        thunderGain.gain.setValueAtTime(1.1, audioCtx.currentTime);
        thunderGain.connect(masterGain);

        windGain = audioCtx.createGain();
        windGain.gain.setValueAtTime(0.0, audioCtx.currentTime);
        windGain.connect(masterGain);

        // Preload sound buffers from ImmersiveWeather
        await loadAllBuffers();

        // Start continuous background loop sources
        startContinuousRainLoop();
        startContinuousStormLoop();
        startContinuousWindLoop();

        // Start ambient campfire crackle scheduler
        scheduleCampfireCrackle();

        isInitialized = true;
        console.log('🔊 ImmersiveWeather Audio Engine online.');
        notifyAudioStatus();

    } catch (err) {
        console.error('Failed to initialize Minecraft audio engine:', err);
    }
}

/**
 * Toggles master mute state
 */
export function toggleMute() {
    setMuted(!isMuted);
    return isMuted;
}

/**
 * Sets master mute state with smooth gain transition
 */
export function setMuted(muted) {
    isMuted = muted;
    localStorage.setItem('mc_audio_muted', isMuted);

    if (audioCtx && audioCtx.state === 'suspended' && !isMuted) {
        audioCtx.resume();
    }

    if (masterGain && audioCtx) {
        const target = isMuted ? 0.0 : 0.85;
        masterGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.08);
    }

    notifyAudioStatus();
}

export function getIsMuted() {
    return isMuted;
}

/**
 * Unlocks AudioContext upon first user interaction (browser policy)
 */
export function unlockAudioOnInteraction() {
    if (!audioCtx) {
        initAudio();
    } else if (audioCtx.state === 'suspended' && !isMuted) {
        audioCtx.resume();
    }
}

/**
 * Authentic Minecraft UI button click sound extracted directly from game files (/sounds/click.ogg)
 */
export function playUiClick() {
    unlockAudioOnInteraction();
    if (audioCtx && clickBuffer) {
        try {
            const src = audioCtx.createBufferSource();
            src.buffer = clickBuffer;
            const gain = audioCtx.createGain();
            gain.gain.value = 0.9;
            src.connect(gain);
            gain.connect(audioCtx.destination);
            src.start(0);
            return;
        } catch (e) {}
    }
    if (preloadedClickAudio) {
        try {
            preloadedClickAudio.currentTime = 0;
            preloadedClickAudio.volume = 0.9;
            preloadedClickAudio.play().catch(() => {});
        } catch (e) {}
    }
}

/**
 * Explicit audio device output selection for Chrome / Chromium browsers
 * Uses the browser's native selectAudioOutput() picker (no microphone permission needed!)
 */
export async function chooseAudioOutputDevice() {
    unlockAudioOnInteraction();

    if (typeof navigator !== 'undefined' && navigator.mediaDevices && typeof navigator.mediaDevices.selectAudioOutput === 'function') {
        try {
            const device = await navigator.mediaDevices.selectAudioOutput();
            if (device && device.deviceId && audioCtx && typeof audioCtx.setSinkId === 'function') {
                await audioCtx.setSinkId(device.deviceId);
                currentSinkId = device.deviceId;
                localStorage.setItem('mc_audio_sink_id', currentSinkId);
                console.log(`🎧 Output switched to: "${device.label || device.deviceId}"`);
                return device.label || 'Headphones';
            }
        } catch (e) {
            if (e.name !== 'AbortError') {
                console.warn('selectAudioOutput error:', e);
            }
        }
    } else {
        alert('Your browser does not support in-page audio output selection.\nPlease check Windows Sound Settings -> Volume Mixer to ensure Chrome is routed to your Headphones.');
    }
    return null;
}

// Sync default device when Windows output device changes
if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
    navigator.mediaDevices.addEventListener('devicechange', async () => {
        if (audioCtx && typeof audioCtx.setSinkId === 'function' && !currentSinkId) {
            try {
                await audioCtx.setSinkId('');
            } catch (e) {}
        }
    });
}

function notifyAudioStatus() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mc-audio-status', { 
            detail: { isMuted } 
        }));
    }
}
