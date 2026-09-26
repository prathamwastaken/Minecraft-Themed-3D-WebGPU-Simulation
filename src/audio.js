// =========================================================================
// 🔊 Minecraft Atmospheric Audio Engine (Campfire, Rain, Thunder, Wind)
// - Real Minecraft 1.21 .ogg audio buffers for campfire, rain, thunder & wind
// - 100% Seamless Gapless Looping Rain (Stitched & crossfaded 8 rain clips)
// - Native hardware looping on C++ audio thread (zero stutter, zero pauses)
// - setTargetAtTime real-time gain smoothing (eliminates linear ramp audio drops)
// - Output Audio Device Routing (setSinkId & Headphone auto-detection)
// - Lightning strike-synced rolling thunder (speed-of-sound delay)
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

let seamlessRainBuffer = null;
let seamlessWindBuffer = null;

let isMuted = localStorage.getItem('mc_audio_muted') === 'true';
let preferredDeviceId = localStorage.getItem('mc_audio_device_id') || '';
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
        '/sounds/rain4.ogg',
        '/sounds/rain5.ogg',
        '/sounds/rain6.ogg',
        '/sounds/rain7.ogg',
        '/sounds/rain8.ogg'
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
 * Stitches multiple audio buffers into one continuous seamless loop with crossfades
 */
function stitchSeamlessLoop(ctx, bufferList, crossfadeDuration = 0.25) {
    if (!bufferList || bufferList.length === 0) return null;
    if (bufferList.length === 1) return bufferList[0];

    const sampleRate = bufferList[0].sampleRate;
    const numChannels = bufferList[0].numberOfChannels;
    const crossfadeSamples = Math.floor(crossfadeDuration * sampleRate);

    // Calculate total sample length
    let totalSamples = 0;
    for (let i = 0; i < bufferList.length; i++) {
        totalSamples += bufferList[i].length - (i > 0 ? crossfadeSamples : 0);
    }
    totalSamples -= crossfadeSamples; // tail-to-head overlap

    if (totalSamples <= crossfadeSamples) return bufferList[0];

    const stitched = ctx.createBuffer(numChannels, totalSamples, sampleRate);

    for (let ch = 0; ch < numChannels; ch++) {
        const outData = stitched.getChannelData(ch);
        let writeOffset = 0;

        for (let b = 0; b < bufferList.length; b++) {
            const inBuf = bufferList[b];
            const inData = inBuf.getChannelData(Math.min(ch, inBuf.numberOfChannels - 1));
            const inLen = inData.length;

            if (b === 0) {
                for (let i = 0; i < inLen; i++) {
                    if (writeOffset + i < totalSamples) {
                        outData[writeOffset + i] = inData[i];
                    }
                }
                writeOffset += inLen - crossfadeSamples;
            } else {
                // Crossfade seam with previous clip
                for (let i = 0; i < crossfadeSamples; i++) {
                    const idx = writeOffset + i;
                    if (idx < totalSamples) {
                        const alpha = i / crossfadeSamples;
                        outData[idx] = outData[idx] * (1.0 - alpha) + inData[i] * alpha;
                    }
                }
                // Copy body of current clip
                for (let i = crossfadeSamples; i < inLen; i++) {
                    const idx = writeOffset + i;
                    if (idx < totalSamples) {
                        outData[idx] = inData[i];
                    }
                }
                writeOffset += inLen - crossfadeSamples;
            }
        }

        // Crossfade tail into head for seamless loop boundary
        for (let i = 0; i < crossfadeSamples; i++) {
            const headIdx = i;
            const tailIdx = totalSamples - crossfadeSamples + i;
            if (headIdx < totalSamples && tailIdx < totalSamples) {
                const alpha = i / crossfadeSamples;
                outData[headIdx] = outData[tailIdx] * (1.0 - alpha) + outData[headIdx] * alpha;
            }
        }
    }

    return stitched;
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
        thunderGain.gain.setValueAtTime(1.1, audioCtx.currentTime);
        thunderGain.connect(masterGain);

        windGain = audioCtx.createGain();
        windGain.gain.setValueAtTime(0.0, audioCtx.currentTime);
        windGain.connect(masterGain);

        // Preload sound buffers
        await loadAllBuffers();

        // Stitch rain clips into one seamless, continuous loop
        seamlessRainBuffer = stitchSeamlessLoop(audioCtx, buffers.rain, 0.25);
        seamlessWindBuffer = stitchSeamlessLoop(audioCtx, buffers.wind, 0.35);

        // Start continuous background loop sources (infinite hardware loop)
        startContinuousRainLoop();
        startContinuousWindLoop();

        // Start ambient campfire crackle scheduler
        scheduleCampfireCrackle();

        // Auto-detect and route to headphones if available
        await configureAudioOutputDevice();

        isInitialized = true;
        console.log('🔊 Minecraft Audio Engine initialized with seamless rain & output routing.');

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
 * Starts continuous native looping rain track (zero gaps, zero stopping)
 */
function startContinuousRainLoop() {
    if (!audioCtx || !seamlessRainBuffer) return;

    if (rainSource) {
        try { rainSource.stop(); } catch(e) {}
    }

    rainSource = audioCtx.createBufferSource();
    rainSource.buffer = seamlessRainBuffer;
    rainSource.loop = true; // Native hardware looping on audio thread!
    rainSource.connect(rainGain);
    rainSource.start(0);
}

/**
 * Starts continuous native looping wind track
 */
function startContinuousWindLoop() {
    if (!audioCtx || !seamlessWindBuffer) return;

    if (windSource) {
        try { windSource.stop(); } catch(e) {}
    }

    windSource = audioCtx.createBufferSource();
    windSource.buffer = seamlessWindBuffer;
    windSource.loop = true; // Native hardware looping on audio thread!
    windSource.connect(windGain);
    windSource.start(0);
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
        src.playbackRate.value = 0.88 + Math.random() * 0.18;

        const thunderNode = audioCtx.createGain();
        thunderNode.gain.setValueAtTime(1.15, audioCtx.currentTime);

        src.connect(thunderNode);
        thunderNode.connect(thunderGain);
        src.start();
    }, 280 + Math.random() * 200);
}

/**
 * Smooth real-time audio volume modulation (called in 60fps render loop)
 * Uses setTargetAtTime for clickless, stutter-free exponential volume transitions
 */
export function updateAudioWeather(weather, rainIntensity = 0.0, stormIntensity = 0.0, snowIntensity = 0.0, cloudsIntensity = 0.0) {
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const timeConstant = 0.25; // 250ms smooth exponential ease

    // Rain Volume: Scales with rain and heavy storm
    const targetRainVol = Math.max(0.0, Math.min(1.0, rainIntensity * 0.80 + stormIntensity * 0.20));
    if (rainGain) {
        rainGain.gain.setTargetAtTime(targetRainVol, now, timeConstant);
    }

    // Wind Volume: Present during snow, overcast clouds, and storms
    const targetWindVol = Math.max(0.0, Math.min(0.85, snowIntensity * 0.65 + cloudsIntensity * 0.35 + stormIntensity * 0.5));
    if (windGain) {
        windGain.gain.setTargetAtTime(targetWindVol, now, timeConstant);
    }

    // Campfire Volume: Sizzles subtly in rain
    if (campfireGain) {
        const campfireVol = rainIntensity > 0.1 ? 0.6 : 0.75;
        campfireGain.gain.setTargetAtTime(campfireVol, now, timeConstant);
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
    console.log(`🔊 Audio ${isMuted ? 'Muted' : 'Unmuted'}`);
}

export function getIsMuted() {
    return isMuted;
}

/**
 * Audio Output Device Routing (Headphones vs Speakers)
 */
export async function getAudioOutputDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        return [];
    }
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        return devices.filter(d => d.kind === 'audiooutput');
    } catch(e) {
        console.warn('Could not enumerate audio output devices:', e);
        return [];
    }
}

export async function setAudioOutputDevice(deviceId) {
    if (!audioCtx || typeof audioCtx.setSinkId !== 'function') {
        console.warn('setSinkId is not supported in this browser.');
        return false;
    }
    try {
        await audioCtx.setSinkId(deviceId);
        preferredDeviceId = deviceId;
        localStorage.setItem('mc_audio_device_id', deviceId);
        console.log(`🎧 Audio output device set to: "${deviceId}"`);
        notifyAudioStatus();
        return true;
    } catch (e) {
        console.error('Failed to set audio output device:', e);
        return false;
    }
}

export function getCurrentAudioDeviceId() {
    return preferredDeviceId;
}

/**
 * Configures output device: restores preferred device or auto-selects headphones
 */
async function configureAudioOutputDevice() {
    if (!audioCtx || typeof audioCtx.setSinkId !== 'function') return;

    try {
        const outputs = await getAudioOutputDevices();
        if (outputs.length === 0) return;

        // 1. If user previously chose a specific device, use that!
        if (preferredDeviceId) {
            const exists = outputs.some(d => d.deviceId === preferredDeviceId);
            if (exists) {
                await audioCtx.setSinkId(preferredDeviceId);
                return;
            }
        }

        // 2. Auto-detect headphones / headset / earphones
        const headphone = outputs.find(d => {
            const l = (d.label || '').toLowerCase();
            return l.includes('headphone') || l.includes('headset') || l.includes('earphone') || l.includes('buds') || l.includes('airpods');
        });

        if (headphone && headphone.deviceId) {
            await audioCtx.setSinkId(headphone.deviceId);
            preferredDeviceId = headphone.deviceId;
            localStorage.setItem('mc_audio_device_id', preferredDeviceId);
            console.log(`🎧 Auto-routed audio to: ${headphone.label}`);
        }
    } catch (e) {
        console.warn('Could not auto-configure audio output device:', e);
    }
}

// Listen for audio output device changes (plugging in or unplugging headphones)
if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
    navigator.mediaDevices.addEventListener('devicechange', async () => {
        console.log('🔄 Audio devices changed, re-evaluating output...');
        await configureAudioOutputDevice();
        notifyAudioStatus();
    });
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
        window.dispatchEvent(new CustomEvent('mc-audio-status', { 
            detail: { 
                isMuted, 
                deviceId: preferredDeviceId,
                canSelectOutput: audioCtx ? typeof audioCtx.setSinkId === 'function' : false
            } 
        }));
    }
}
