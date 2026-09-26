// =========================================================================
// 🔊 Minecraft Atmospheric Audio Engine (Campfire, Rain, Thunder, Wind)
// - Real Minecraft 1.21 .ogg audio buffers for campfire, rain, thunder & wind
// - Web Audio API with smooth gain ramps (zero pop/click)
// - Spatial and pitch randomized crackles for living campfire
// - Lightning strike-synced rolling thunder (speed-of-sound delay)
// - User interaction autoplay unlock & master mute toggle
// =========================================================================

let audioCtx = null;
let masterGain = null;
let campfireGain = null;
let rainGain = null;
let thunderGain = null;
let windGain = null;

// Sound Buffers
const buffers = {
    campfire: [],
    rain: [],
    thunder: [],
    wind: []
};

let isMuted = localStorage.getItem('mc_audio_muted') === 'true';
let isInitialized = false;
let campfireTimer = null;
let rainSource = null;
let windSource = null;

const SOUND_FILES = {
    campfire: [
        '/sounds/campfire_crackle1.ogg',
        '/sounds/campfire_crackle2.ogg',
        '/sounds/campfire_crackle3.ogg',
        '/sounds/campfire_crackle4.ogg'
    ],
    rain: [
        '/sounds/rain1.ogg',
        '/sounds/rain2.ogg',
        '/sounds/rain3.ogg',
        '/sounds/rain4.ogg'
    ],
    thunder: [
        '/sounds/thunder1.ogg',
        '/sounds/thunder2.ogg',
        '/sounds/thunder3.ogg'
    ],
    wind: [
        '/sounds/wind1.ogg',
        '/sounds/wind2.ogg',
        '/sounds/wind3.ogg'
    ]
};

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

        thunderGain = audioCtx.createGain();
        thunderGain.gain.setValueAtTime(1.0, audioCtx.currentTime);
        thunderGain.connect(masterGain);

        windGain = audioCtx.createGain();
        windGain.gain.setValueAtTime(0.0, audioCtx.currentTime);
        windGain.connect(masterGain);

        // Preload sound buffers asynchronously
        await loadAllBuffers();

        // Start ambient campfire crackle scheduler
        scheduleCampfireCrackle();

        // Start continuous background loop sources (gain-controlled)
        startRainLoop();
        startWindLoop();

        isInitialized = true;
        console.log('🔊 Minecraft Audio Engine initialized successfully.');

        // Dispatch status update for UI buttons
        notifyAudioStatus();

    } catch (err) {
        console.error('Failed to initialize Minecraft audio engine:', err);
    }
}

/**
 * Loads and decodes an audio buffer from URL
 */
async function loadBuffer(url) {
    try {
        const res = await fetch(url);
        const arrayBuf = await res.arrayBuffer();
        return await audioCtx.decodeAudioData(arrayBuf);
    } catch (e) {
        console.warn(`Could not load audio file ${url}:`, e);
        return null;
    }
}

/**
 * Loads all sound buffers across categories
 */
async function loadAllBuffers() {
    for (const [category, urls] of Object.entries(SOUND_FILES)) {
        for (const url of urls) {
            const buf = await loadBuffer(url);
            if (buf) buffers[category].push(buf);
        }
    }
}

/**
 * Periodically schedules random campfire crackles with pitch variance
 */
function scheduleCampfireCrackle() {
    if (!audioCtx) return;

    const playRandomCrackle = () => {
        if (!isMuted && audioCtx && audioCtx.state === 'running' && buffers.campfire.length > 0) {
            const idx = Math.floor(Math.random() * buffers.campfire.length);
            const buf = buffers.campfire[idx];

            const src = audioCtx.createBufferSource();
            src.buffer = buf;
            // Slight pitch randomize (0.92x to 1.08x) for natural organic wood crackles
            src.playbackRate.value = 0.92 + Math.random() * 0.16;

            const gain = audioCtx.createGain();
            // Random volume fluctuation per crackle
            gain.gain.value = 0.5 + Math.random() * 0.4;

            src.connect(gain);
            gain.connect(campfireGain);

            src.start();
        }

        // Schedule next crackle between 1.2 and 3.2 seconds
        const nextDelay = 1200 + Math.random() * 2000;
        campfireTimer = setTimeout(playRandomCrackle, nextDelay);
    };

    playRandomCrackle();
}

/**
 * Starts continuous looping rain sound track
 */
function startRainLoop() {
    if (!audioCtx || buffers.rain.length === 0) return;

    let currentIdx = 0;
    const playNext = () => {
        if (!audioCtx) return;
        const buf = buffers.rain[currentIdx % buffers.rain.length];
        currentIdx++;

        rainSource = audioCtx.createBufferSource();
        rainSource.buffer = buf;
        rainSource.connect(rainGain);
        rainSource.onended = playNext;
        rainSource.start();
    };

    playNext();
}

/**
 * Starts continuous looping wind track
 */
function startWindLoop() {
    if (!audioCtx || buffers.wind.length === 0) return;

    let currentIdx = 0;
    const playNext = () => {
        if (!audioCtx) return;
        const buf = buffers.wind[currentIdx % buffers.wind.length];
        currentIdx++;

        windSource = audioCtx.createBufferSource();
        windSource.buffer = buf;
        windSource.connect(windGain);
        windSource.onended = playNext;
        windSource.start();
    };

    playNext();
}

/**
 * Triggers a rolling Minecraft thunder rumble after a lightning flash
 */
export function playThunder() {
    if (!audioCtx || isMuted || buffers.thunder.length === 0) return;

    // 0.25s - 0.45s delay simulating the speed of sound through the mountain air
    setTimeout(() => {
        if (!audioCtx || isMuted) return;

        const idx = Math.floor(Math.random() * buffers.thunder.length);
        const buf = buffers.thunder[idx];

        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 0.88 + Math.random() * 0.18; // deep rumble pitch

        const thunderNode = audioCtx.createGain();
        thunderNode.gain.setValueAtTime(1.15, audioCtx.currentTime);

        src.connect(thunderNode);
        thunderNode.connect(thunderGain);
        src.start();
    }, 280 + Math.random() * 200);
}

/**
 * Updates weather soundscape volume levels according to precipitation intensities
 * @param {string} weather - 'clear' | 'clouds' | 'rain' | 'thunderstorm' | 'snow'
 * @param {number} rainIntensity - 0.0 to 1.0
 * @param {number} stormIntensity - 0.0 to 1.0
 * @param {number} snowIntensity - 0.0 to 1.0
 * @param {number} cloudsIntensity - 0.0 to 1.0
 */
export function updateAudioWeather(weather, rainIntensity = 0.0, stormIntensity = 0.0, snowIntensity = 0.0, cloudsIntensity = 0.0) {
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const rampTime = 0.8;

    // Rain Volume: Scales with rain and heavy storm
    const targetRainVol = Math.max(0.0, Math.min(1.0, rainIntensity * 0.75 + stormIntensity * 0.25));
    if (rainGain) {
        rainGain.gain.linearRampToValueAtTime(targetRainVol, now + rampTime);
    }

    // Wind Volume: Present during snow, overcast clouds, and storms
    const targetWindVol = Math.max(0.0, Math.min(0.85, snowIntensity * 0.65 + cloudsIntensity * 0.35 + stormIntensity * 0.5));
    if (windGain) {
        windGain.gain.linearRampToValueAtTime(targetWindVol, now + rampTime);
    }

    // Campfire Volume: Sizzles subtly in rain
    if (campfireGain) {
        const campfireVol = rainIntensity > 0.1 ? 0.6 : 0.75;
        campfireGain.gain.linearRampToValueAtTime(campfireVol, now + rampTime);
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
        masterGain.gain.linearRampToValueAtTime(target, audioCtx.currentTime + 0.15);
    }

    notifyAudioStatus();
    console.log(`🔊 Audio ${isMuted ? 'Muted' : 'Unmuted'}`);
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

function notifyAudioStatus() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mc-audio-status', { detail: { isMuted } }));
    }
}
