import './style.css';
import { initWeatherApp, fetchWeatherFromBook } from './weather.js';
import { 
    initScene, 
    switchLandscapeTier, 
    setTimeSpeedMultiplier, 
    getTimeSpeedMultiplier, 
    toggleTimePause, 
    setManualHour, 
    onTimeUpdate,
    getSunInfo,
    logSunCalibrationPoint,
    recordCalibrationPoint,
    setManualFogDensity,
    getManualFogDensity,
    clearManualFogDensity,
    setWeatherCondition,
    getWeatherCondition,
    setShaderMode,
    getShaderMode,
    triggerShootingStar,
    setAuroraAutoMode,
    toggleAuroraForceVisible,
    setAuroraIntensity,
    getAuroraState,
    toggleHandsHidden,
    toggleBookMenu,
    setBookMode,
    toggleBookGizmo,
    getBookCoords,
    syncGizmoValues,
    applyGizmoValue
} from './scene.js';
import { 
    initAudio, 
    toggleMute, 
    getIsMuted, 
    unlockAudioOnInteraction,
    chooseAudioOutputDevice,
    playUiClick
} from './audio.js';
import { 
    setMoonPhase, 
    setMoonPhaseForDate, 
    getCurrentMoonPhase, 
    MOON_PHASE_NAMES, 
    calculateLunarPhaseIndex 
} from './celestial.js';

// ==========================================
// 🧱 MINECRAFT WORLD ENTRY & LOADING MANAGER
// ==========================================
const loadingScreenEl = document.getElementById('mc-loading-screen');
const entryContainerEl = document.getElementById('mc-entry-container');
const enterBtnEl = document.getElementById('mc-enter-btn');
const loadingContentEl = document.getElementById('mc-loading-content');
const loadingFillEl = document.getElementById('mc-loading-bar-fill');
const loadingStatusEl = document.getElementById('mc-loading-status');
const loadingPercentEl = document.getElementById('mc-loading-percent');
const loadingTipEl = document.getElementById('mc-loading-tip');

const MC_TIPS = [
    "Tip: Steve's clock syncs with local world coordinates.",
    "Tip: Press [B] to toggle your weather almanac.",
    "Tip: Use [◄] and [►] to switch weather almanac tabs.",
    "Tip: Press [H] to toggle Steve's hands for a clean view.",
    "Tip: Lightning strikes and thunder rumbles during storms.",
    "Tip: Clear skies reveal authentic lunar phases.",
    "Tip: Steve never leaves camp without his torch."
];

let tipIndex = 0;
let tipInterval = null;

function startTipCycle() {
    if (tipInterval) return;
    tipInterval = setInterval(() => {
        if (loadingTipEl) {
            tipIndex = (tipIndex + 1) % MC_TIPS.length;
            loadingTipEl.style.opacity = '0';
            setTimeout(() => {
                if (loadingTipEl) {
                    loadingTipEl.textContent = MC_TIPS[tipIndex];
                    loadingTipEl.style.opacity = '1';
                }
            }, 250);
        }
    }, 3200);
}

// Actual background loading progress tracker
let actualProgress = 5;
let actualStatusText = 'Initializing WebGPU engine & sky...';
let isWorldReady = false;
let hasUserClickedEnter = false;
let displayedProgress = 0;
let hasDismissedLoadingScreen = false;

function setDisplayProgress(percent, statusText) {
    if (loadingFillEl) loadingFillEl.style.width = `${Math.min(100, Math.max(0, percent))}%`;
    if (loadingPercentEl) loadingPercentEl.textContent = `${Math.round(percent)}%`;
    if (loadingStatusEl && statusText) loadingStatusEl.textContent = statusText;
}

// Background boot sequence starts IMMEDIATELY on page load
// to maintain maximum illusion of instant speed!
async function backgroundBoot() {
    const weatherPromise = initWeatherApp();

    await initScene((percent, status) => {
        actualProgress = Math.max(actualProgress, percent);
        actualStatusText = status;
    });

    actualProgress = Math.max(actualProgress, 92);
    actualStatusText = 'Syncing biome weather & clock...';
    await weatherPromise;

    actualProgress = 100;
    actualStatusText = 'World ready!';
    isWorldReady = true;
}

backgroundBoot();

// Handle user clicking "ENTER WORLD"
function handleEnterWorld() {
    if (hasUserClickedEnter) return;
    hasUserClickedEnter = true;

    // 1. Play authentic Minecraft click & unlock AudioContext
    playUiClick();
    unlockAudioOnInteraction();

    // 2. Switch from Entry button to Loading bar
    if (entryContainerEl) entryContainerEl.style.display = 'none';
    if (loadingContentEl) loadingContentEl.style.display = 'flex';
    startTipCycle();

    // 3. Smooth animated progress loop towards actual progress
    const animInterval = setInterval(async () => {
        // If world is already ready, sweep quickly towards 100%
        const step = isWorldReady ? 5 : 2;
        if (displayedProgress < actualProgress) {
            displayedProgress = Math.min(displayedProgress + step, actualProgress);
        }

        setDisplayProgress(displayedProgress, actualStatusText);

        if (displayedProgress >= 100 && isWorldReady && !hasDismissedLoadingScreen) {
            hasDismissedLoadingScreen = true;
            clearInterval(animInterval);
            if (tipInterval) clearInterval(tipInterval);

            setDisplayProgress(100, 'Entering world...');

            // Brief pause to display 100% completion before smooth fade
            await new Promise(r => setTimeout(r, 400));
            if (loadingScreenEl) {
                loadingScreenEl.classList.add('hidden');
                setTimeout(() => {
                    if (loadingScreenEl) loadingScreenEl.remove();
                }, 700);
            }
        }
    }, 20);
}

if (enterBtnEl) {
    enterBtnEl.addEventListener('click', handleEnterWorld);
}

// Allow Enter key to also enter world from start screen
window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !hasUserClickedEnter) {
        handleEnterWorld();
    }
}, { once: true });

// 3. Setup Graphics & Render Distance HUD Controls
const currentTier = localStorage.getItem('mc_render_tier') || 'low';
const tierButtons = document.querySelectorAll('.hud-btn[data-tier], .tier-btn[data-tier], .book-settings-btn[data-tier]');

function updateActiveTierUI(tier) {
    tierButtons.forEach(btn => {
        if (btn.dataset.tier === tier) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    if (typeof renderCurrentTabPages === 'function') {
        renderCurrentTabPages();
    }
}

updateActiveTierUI(currentTier);

tierButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const tier = btn.dataset.tier;
        updateActiveTierUI(tier);
        switchLandscapeTier(tier);
    });
});

// 4. Setup Weather Preset HUD Controls
const weatherButtons = document.querySelectorAll('.weather-pill-btn');

function updateActiveWeatherUI(weather) {
    const normalized = (weather || 'clear').toLowerCase();
    let target = 'clear';
    if (normalized.includes('thunder') || normalized.includes('storm')) target = 'thunderstorm';
    else if (normalized.includes('rain') || normalized.includes('drizzle')) target = 'rain';
    else if (normalized.includes('snow') || normalized.includes('sleet') || normalized.includes('blizzard')) target = 'snow';
    else if (normalized.includes('cloud') || normalized.includes('overcast') || normalized.includes('mist') || normalized.includes('fog')) target = 'clouds';

    weatherButtons.forEach(btn => {
        if (btn.dataset.weather === target) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

weatherButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const weather = btn.dataset.weather;
        updateActiveWeatherUI(weather);
        setWeatherCondition(weather);
    });
});

window.addEventListener('mc-weather-update', (e) => {
    if (e.detail && e.detail.main) {
        updateActiveWeatherUI(e.detail.main);
    }
});

// 4b. Setup Shader Look / Bloom Choice Toggles
const shaderButtons = document.querySelectorAll('.shader-pill-btn');

function updateActiveShaderUI(mode) {
    shaderButtons.forEach(btn => {
        if (btn.dataset.shader === mode) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    if (typeof renderCurrentTabPages === 'function') {
        renderCurrentTabPages();
    }
}

const currentActiveShader = localStorage.getItem('mc_shader_mode') || 'bloom';
updateActiveShaderUI(currentActiveShader);

shaderButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const targetShader = btn.dataset.shader;
        const current = getShaderMode();
        // Toggle off if already active, otherwise switch to selected choice
        const nextMode = (current === targetShader) ? 'off' : targetShader;
        updateActiveShaderUI(nextMode);
        setShaderMode(nextMode);
    });
});

window.addEventListener('mc-shader-mode-changed', (e) => {
    if (e.detail && e.detail.mode) {
        updateActiveShaderUI(e.detail.mode);
    }
});

// 5. Setup Audio & Atmosphere Ambience Controls
const audioToggleBtn = document.getElementById('menu-toggle-audio-btn');

function updateAudioUI(muted) {
    if (!audioToggleBtn) return;
    if (muted) {
        audioToggleBtn.textContent = 'Master Sound: OFF';
        audioToggleBtn.classList.add('muted');
        audioToggleBtn.classList.remove('active');
    } else {
        audioToggleBtn.textContent = 'Master Sound: ON';
        audioToggleBtn.classList.remove('muted');
        audioToggleBtn.classList.add('active');
    }
    if (typeof renderCurrentTabPages === 'function') {
        renderCurrentTabPages();
    }
}

if (audioToggleBtn) {
    updateAudioUI(getIsMuted());

    audioToggleBtn.addEventListener('click', () => {
        unlockAudioOnInteraction();
        const muted = toggleMute();
        updateAudioUI(muted);
    });
}

// 5b. Setup Controls Hint Text Toggle
const toggleHintsBtn = document.getElementById('menu-toggle-hints-btn');
const controlsHintText = document.getElementById('controls-hint-text');

if (toggleHintsBtn && controlsHintText) {
    const isHintsOn = localStorage.getItem('mc_controls_hints') !== 'false';
    if (!isHintsOn) {
        controlsHintText.classList.add('hidden');
        toggleHintsBtn.textContent = 'Controls Hint: OFF';
        toggleHintsBtn.classList.remove('active');
    }

    toggleHintsBtn.addEventListener('click', () => {
        const willHide = !controlsHintText.classList.contains('hidden');
        if (willHide) {
            controlsHintText.classList.add('hidden');
            toggleHintsBtn.textContent = 'Controls Hint: OFF';
            toggleHintsBtn.classList.remove('active');
            localStorage.setItem('mc_controls_hints', 'false');
        } else {
            controlsHintText.classList.remove('hidden');
            toggleHintsBtn.textContent = 'Controls Hint: ON';
            toggleHintsBtn.classList.add('active');
            localStorage.setItem('mc_controls_hints', 'true');
        }
    });
}

const audioDevBtn = document.getElementById('audio-dev-btn');
if (audioDevBtn) {
    audioDevBtn.addEventListener('click', async () => {
        const deviceName = await chooseAudioOutputDevice();
        if (deviceName) {
            audioDevBtn.title = `Output: ${deviceName}`;
            audioDevBtn.textContent = '🎧✓';
        }
    });
}


// Auto-unlock audio context on user interaction (browser policy)
const handleFirstInteraction = () => {
    unlockAudioOnInteraction();
    window.removeEventListener('pointerdown', handleFirstInteraction);
    window.removeEventListener('keydown', handleFirstInteraction);
};
window.addEventListener('pointerdown', handleFirstInteraction);
window.addEventListener('keydown', handleFirstInteraction);

// 6. Toggle Weather UI on screen
const weatherToggleBtn = document.getElementById('toggle-weather-ui');
const appContainer = document.querySelector('.app-container');

if (weatherToggleBtn && appContainer) {
    weatherToggleBtn.addEventListener('click', () => {
        const isVisible = appContainer.classList.toggle('visible');
        weatherToggleBtn.classList.toggle('active', isVisible);
    });
}

// 7. Setup Settings Tab Overlay (Debug Mode Toggle)
const btnToggleDebug = document.getElementById('btn-toggle-debug-mode');
const debugHudBar = document.getElementById('debug-hud-bar');

if (btnToggleDebug && debugHudBar) {
    btnToggleDebug.addEventListener('click', () => {
        const isHidden = debugHudBar.style.display === 'none';
        debugHudBar.style.display = isHidden ? 'flex' : 'none';
        
        const fpsStats = document.getElementById('fps-stats');
        if (fpsStats) {
            fpsStats.style.display = isHidden ? 'block' : 'none';
        }
        
        btnToggleDebug.textContent = `Debug Mode: ${isHidden ? 'ON' : 'OFF'}`;
        btnToggleDebug.classList.toggle('active', isHidden);
        
        if (typeof renderCurrentTabPages === 'function') {
            renderCurrentTabPages();
        }
    });
}

// 5. ⏱️ Debug Time Controller HUD (+ / - Speed, Play/Pause, Scrubber)
const SPEED_STEPS = [
    { mult: 0.5, label: '0.5x (Slow)' },
    { mult: 1, label: '1x (Real)' },
    { mult: 10, label: '10x' },
    { mult: 60, label: '60x (1m/s)' },
    { mult: 300, label: '300x (5m/s)' },
    { mult: 1200, label: '1200x (20m/s)' },
    { mult: 3600, label: '3600x (1h/s)' },
    { mult: 7200, label: '7200x (2h/s)' },
    { mult: 14400, label: '14400x (4h/s)' }
];

let currentSpeedIndex = 1; // Default: 1x (Real)

const timeHudToggleBtn = document.getElementById('toggle-time-hud');
const timeHudContainer = document.getElementById('time-controller-hud');
const timeDisplayElem = document.getElementById('time-hud-display');
const timeSpeedBadge = document.getElementById('time-speed-badge');
const speedMinusBtn = document.getElementById('time-speed-minus');
const speedPlusBtn = document.getElementById('time-speed-plus');
const playPauseBtn = document.getElementById('time-play-pause');
const timeSlider = document.getElementById('time-scrub-slider');

// 🌫️ Fog & Sun Calibration HUD Elements
const sunCoordsDisplay = document.getElementById('sun-coords-display');
const fogDensitySlider = document.getElementById('fog-density-slider');
const fogDensityDisplay = document.getElementById('fog-density-display');
const fogResetBtn = document.getElementById('fog-reset-btn');
const btnRecordCalibration = document.getElementById('btn-record-calibration');
const btnCopyCalibration = document.getElementById('btn-copy-calibration');
const hudCalibrationStatus = document.getElementById('hud-calibration-status');

if (timeHudToggleBtn && timeHudContainer) {
    timeHudToggleBtn.classList.add('active'); // active on load
    timeHudToggleBtn.addEventListener('click', () => {
        const isHidden = timeHudContainer.classList.toggle('hidden');
        timeHudToggleBtn.classList.toggle('active', !isHidden);
    });
}

function updateSpeedUI() {
    const step = SPEED_STEPS[currentSpeedIndex];
    setTimeSpeedMultiplier(step.mult);
    if (timeSpeedBadge) {
        timeSpeedBadge.textContent = step.label;
    }
}

if (speedMinusBtn) {
    speedMinusBtn.addEventListener('click', () => {
        if (currentSpeedIndex > 0) {
            currentSpeedIndex--;
            updateSpeedUI();
        }
    });
}

if (speedPlusBtn) {
    speedPlusBtn.addEventListener('click', () => {
        if (currentSpeedIndex < SPEED_STEPS.length - 1) {
            currentSpeedIndex++;
            updateSpeedUI();
        }
    });
}

if (playPauseBtn) {
    playPauseBtn.addEventListener('click', () => {
        const isPaused = toggleTimePause();
        playPauseBtn.textContent = isPaused ? '▶️' : '⏸️';
        playPauseBtn.title = isPaused ? 'Resume time' : 'Pause time';
    });
}

function updateSunCoordsReadout() {
    if (!sunCoordsDisplay) return;
    const info = getSunInfo();
    const sign = info.elevationDeg > 0 ? '+' : '';
    sunCoordsDisplay.textContent = `X: ${info.sunPosition.x} | Y: ${info.sunPosition.y} | Z: ${info.sunPosition.z} (${sign}${info.elevationDeg}°)`;
}

// ☀️ Time scrubber with live Sun position console logging
let isUserDraggingSlider = false;
let timeLogDebounceTimer = null;

if (timeSlider) {
    timeSlider.addEventListener('pointerdown', () => { isUserDraggingSlider = true; });
    window.addEventListener('pointerup', () => { isUserDraggingSlider = false; });
    timeSlider.addEventListener('input', (e) => {
        const hour = parseFloat(e.target.value);
        setManualHour(hour);
        updateSunCoordsReadout();

        // If fog is in auto mode, update slider & label to match diurnal curve
        if (getManualFogDensity() === null && fogDensitySlider && fogDensityDisplay) {
            const info = getSunInfo();
            fogDensitySlider.value = info.fogDensity.toFixed(2);
            fogDensityDisplay.textContent = `${info.fogDensity.toFixed(2)} (Auto)`;
        }

        clearTimeout(timeLogDebounceTimer);
        timeLogDebounceTimer = setTimeout(() => {
            logSunCalibrationPoint('Time Slider Scrub');
        }, 75);
    });

    timeSlider.addEventListener('change', () => {
        clearTimeout(timeLogDebounceTimer);
        logSunCalibrationPoint('Time Slider Released');
    });
}

// 🌫️ Fog Density / Intensity slider with live updates and console logging
let isUserDraggingFogSlider = false;
let fogLogDebounceTimer = null;

if (fogDensitySlider) {
    fogDensitySlider.addEventListener('pointerdown', () => { isUserDraggingFogSlider = true; });
    window.addEventListener('pointerup', () => { isUserDraggingFogSlider = false; });

    fogDensitySlider.addEventListener('input', (e) => {
        const density = parseFloat(e.target.value);
        setManualFogDensity(density);
        if (fogDensityDisplay) {
            fogDensityDisplay.textContent = density.toFixed(2);
        }
        if (fogResetBtn) {
            fogResetBtn.classList.remove('active');
        }

        clearTimeout(fogLogDebounceTimer);
        fogLogDebounceTimer = setTimeout(() => {
            logSunCalibrationPoint('Fog Slider Adjusted');
        }, 75);
    });

    fogDensitySlider.addEventListener('change', () => {
        clearTimeout(fogLogDebounceTimer);
        logSunCalibrationPoint('Fog Slider Released');
    });
}

// 🔄 Reset fog back to automatic diurnal curve
if (fogResetBtn) {
    fogResetBtn.classList.add('active'); // starts in auto mode
    fogResetBtn.addEventListener('click', () => {
        clearManualFogDensity();
        fogResetBtn.classList.add('active');
        const info = getSunInfo();
        if (fogDensitySlider) fogDensitySlider.value = info.fogDensity.toFixed(2);
        if (fogDensityDisplay) fogDensityDisplay.textContent = `${info.fogDensity.toFixed(2)} (Auto)`;
        logSunCalibrationPoint('Reset to Auto Fog Curve');
    });
}

// 🌙 Interactive Moon Phase HUD Controls
const moonPhaseDisplay = document.getElementById('moon-phase-display');
const moonAutoBtn = document.getElementById('moon-auto-btn');
const moonPrevBtn = document.getElementById('moon-prev-btn');
const moonNextBtn = document.getElementById('moon-next-btn');
const moonPhaseSlider = document.getElementById('moon-phase-slider');

let isMoonAutoMode = true;
let activeCityDate = new Date();

function updateMoonPhaseUI(phaseIdx) {
    const p = ((Math.floor(phaseIdx) % 8) + 8) % 8;
    if (moonPhaseSlider) moonPhaseSlider.value = p;
    if (moonPhaseDisplay) {
        moonPhaseDisplay.textContent = `${MOON_PHASE_NAMES[p]} (${p}/7)`;
    }
}

// 📡 Listen for external/astronomical moon phase changes to keep HUD in 100% sync
window.addEventListener('mc-moon-phase-changed', (e) => {
    if (e.detail && typeof e.detail.phaseIndex === 'number') {
        updateMoonPhaseUI(e.detail.phaseIndex);
    }
});

// 🌍 Listen for city time updates from weather queries
window.addEventListener('mc-city-time-updated', (e) => {
    if (e.detail && e.detail.cityTime) {
        activeCityDate = new Date(e.detail.cityTime);
        if (isMoonAutoMode) {
            const info = setMoonPhaseForDate(activeCityDate);
            updateMoonPhaseUI(info.phaseIndex);
        }
    }
});

// Initialize on page load with today's real astronomical moon phase
const currentLunar = setMoonPhaseForDate(activeCityDate);
updateMoonPhaseUI(currentLunar.phaseIndex);
if (moonAutoBtn) moonAutoBtn.classList.add('active');

if (moonPhaseSlider) {
    moonPhaseSlider.addEventListener('input', (e) => {
        isMoonAutoMode = false;
        if (moonAutoBtn) moonAutoBtn.classList.remove('active');
        const p = parseInt(e.target.value, 10);
        setMoonPhase(p);
        updateMoonPhaseUI(p);
    });
}

if (moonPrevBtn) {
    moonPrevBtn.addEventListener('click', () => {
        isMoonAutoMode = false;
        if (moonAutoBtn) moonAutoBtn.classList.remove('active');
        const current = getCurrentMoonPhase();
        const prev = (current - 1 + 8) % 8;
        setMoonPhase(prev);
        updateMoonPhaseUI(prev);
    });
}

if (moonNextBtn) {
    moonNextBtn.addEventListener('click', () => {
        isMoonAutoMode = false;
        if (moonAutoBtn) moonAutoBtn.classList.remove('active');
        const current = getCurrentMoonPhase();
        const next = (current + 1) % 8;
        setMoonPhase(next);
        updateMoonPhaseUI(next);
    });
}

if (moonAutoBtn) {
    moonAutoBtn.addEventListener('click', () => {
        isMoonAutoMode = true;
        moonAutoBtn.classList.add('active');
        const info = setMoonPhaseForDate(activeCityDate);
        updateMoonPhaseUI(info.phaseIndex);
    });
}

// 🌌 Interactive Aurora Borealis & Shooting Star Controls
const auroraStatusDisplay = document.getElementById('aurora-status-display');
const auroraAutoBtn = document.getElementById('aurora-auto-btn');
const auroraToggleBtn = document.getElementById('aurora-toggle-btn');
const auroraIntensitySlider = document.getElementById('aurora-intensity-slider');
const meteorTriggerBtn = document.getElementById('meteor-trigger-btn');

function updateAuroraHUDStatus(detail) {
    if (!auroraStatusDisplay) return;
    if (detail && detail.isForcedVisible) {
        auroraStatusDisplay.textContent = 'Forced (Active)';
        auroraStatusDisplay.style.color = '#55ffaa';
    } else if (detail && detail.isAutoMode) {
        if (detail.opacity > 0.05) {
            auroraStatusDisplay.textContent = 'Active (Dancing)';
            auroraStatusDisplay.style.color = '#55ffaa';
        } else {
            auroraStatusDisplay.textContent = 'Auto (Night)';
            auroraStatusDisplay.style.color = '#88ccaa';
        }
    } else {
        auroraStatusDisplay.textContent = 'Hidden (Off)';
        auroraStatusDisplay.style.color = '#888888';
    }
}

window.addEventListener('mc-aurora-state-changed', (e) => {
    updateAuroraHUDStatus(e.detail);
});

if (auroraAutoBtn) {
    auroraAutoBtn.addEventListener('click', () => {
        setAuroraAutoMode(true);
        auroraAutoBtn.classList.add('active');
        if (auroraToggleBtn) auroraToggleBtn.classList.remove('active');
    });
}

if (auroraToggleBtn) {
    auroraToggleBtn.addEventListener('click', () => {
        const isForced = toggleAuroraForceVisible();
        if (isForced) {
            auroraToggleBtn.classList.add('active');
            if (auroraAutoBtn) auroraAutoBtn.classList.remove('active');
        } else {
            auroraToggleBtn.classList.remove('active');
        }
    });
}

if (auroraIntensitySlider) {
    auroraIntensitySlider.addEventListener('input', (e) => {
        setAuroraIntensity(e.target.value);
    });
}

if (meteorTriggerBtn) {
    meteorTriggerBtn.addEventListener('click', () => {
        triggerShootingStar();
        meteorTriggerBtn.textContent = '💫 Fired!';
        meteorTriggerBtn.style.color = '#55ffff';
        setTimeout(() => {
            meteorTriggerBtn.textContent = '💫 Meteor';
            meteorTriggerBtn.style.color = '';
        }, 900);
    });
}

// 📋 Record Calibration Point (Appends to array, copies full JSON to clipboard)
if (btnRecordCalibration) {
    btnRecordCalibration.addEventListener('click', () => {
        const res = recordCalibrationPoint();
        if (hudCalibrationStatus) {
            hudCalibrationStatus.textContent = `✅ ${res.records.length} point(s) recorded (copied to clipboard!)`;
            hudCalibrationStatus.style.color = '#55ff55';
        }
        btnRecordCalibration.textContent = '✅ Recorded!';
        setTimeout(() => {
            btnRecordCalibration.textContent = '📋 Record Point';
        }, 1200);
    });
}

// 📄 Copy Single Point (Copies current timestamp, Sun coords, & fog density)
if (btnCopyCalibration) {
    btnCopyCalibration.addEventListener('click', () => {
        const info = logSunCalibrationPoint('Copy Single Point Button');
        const snippet = `{ hour: ${info.hour.toFixed(2)}, time: "${info.timeFormatted}", sunY: ${info.sunPosition.y}, sunElev: ${info.elevationDeg}, fogDensity: ${info.fogDensity} }`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(snippet).catch(() => {});
        }
        if (hudCalibrationStatus) {
            hudCalibrationStatus.textContent = `📄 Copied: ${info.timeFormatted} (${info.fogDensity})`;
            hudCalibrationStatus.style.color = '#ffff55';
        }
        btnCopyCalibration.textContent = '✅ Copied!';
        setTimeout(() => {
            btnCopyCalibration.textContent = '📄 Copy Point';
        }, 1200);
    });
}

// 🖐️ Toggle Hands Visibility (Uninterrupted View)
const btnToggleHands = document.getElementById('btn-toggle-hands');
if (btnToggleHands) {
    btnToggleHands.addEventListener('click', () => {
        if (typeof toggleHandsHidden === 'function') {
            const isHidden = toggleHandsHidden();
            btnToggleHands.textContent = isHidden ? '🖐️ Show Hands' : '🖐️ Hide Hands';
        }
    });
}


function formatTimeDisplay(hourFraction) {
    const totalMinutes = Math.floor(((hourFraction % 24) + 24) % 24 * 60);
    const hours24 = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    const period = hours24 >= 12 ? 'PM' : 'AM';
    const hours12 = (hours24 % 12) === 0 ? 12 : hours24 % 12;
    const padMins = mins < 10 ? '0' + mins : mins;

    let phase = 'Midday';
    const h = hours24 + mins / 60;
    if (h < 4.5 || h >= 22.0) phase = 'Midnight';
    else if (h < 6.5) phase = 'Sunrise';
    else if (h < 11.5) phase = 'Morning';
    else if (h < 16.5) phase = 'Midday';
    else if (h < 18.5) phase = 'Sunset';
    else if (h < 20.5) phase = 'Twilight';
    else phase = 'Night';

    return `${hours12}:${padMins} ${period} (${phase})`;
}

// 🔄 Live HUD Update from Three.js simulation loop
onTimeUpdate((hourFraction, speed, isPaused) => {
    if (timeDisplayElem) {
        timeDisplayElem.textContent = formatTimeDisplay(hourFraction);
    }
    if (timeSlider && !isUserDraggingSlider) {
        timeSlider.value = (((hourFraction % 24) + 24) % 24).toFixed(2);
    }
    updateSunCoordsReadout();

    // Sync fog UI to automatic curve if not overridden
    if (getManualFogDensity() === null && !isUserDraggingFogSlider) {
        const info = getSunInfo();
        if (fogDensitySlider) fogDensitySlider.value = info.fogDensity.toFixed(2);
        if (fogDensityDisplay) fogDensityDisplay.textContent = `${info.fogDensity.toFixed(2)} (Auto)`;
    }

    // Live update Aurora status display
    const auroraState = getAuroraState();
    updateAuroraHUDStatus(auroraState);
});

// Initial boot log
setTimeout(() => {
    updateSunCoordsReadout();
    logSunCalibrationPoint('Application Initialized');
}, 500);

// 📖 Book Menu Hotkey (Tab or B), Hands Toggle (H), and Tab Switching (Arrows)
window.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    
    if (e.key === 'Tab' || e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleBookMenu();
    }
    
    if (e.key.toLowerCase() === 'h') {
        if (typeof toggleHandsHidden === 'function') {
            const isHidden = toggleHandsHidden();
            const handsBtn = document.getElementById('menu-hands-btn');
            if (handsBtn) {
                handsBtn.textContent = `Hands: ${isHidden ? 'OFF' : 'ON'}`;
                handsBtn.classList.toggle('active', !isHidden);
            }
        }
    }

    if (isBookOpen) {
        if (e.key === 'ArrowLeft') {
            const currentTab = getActiveTab();
            if (currentTab > 0) setActiveTab(currentTab - 1);
        } else if (e.key === 'ArrowRight') {
            const currentTab = getActiveTab();
            // 6 tabs total (0 to 5)
            if (currentTab < 5) setActiveTab(currentTab + 1);
        }
    }
});

// 🛠️ 3D Book Gizmo HUD Controls (Numeric)
const setupBookGizmoHUD = () => {
    const toggleGizmoBtn = document.getElementById('btn-toggle-gizmo');
    if (toggleGizmoBtn) {
        toggleGizmoBtn.addEventListener('click', () => {
            toggleBookGizmo();
        });
    }

    // Number Inputs
    const inputs = document.querySelectorAll('.gizmo-row input[type="number"]');
    inputs.forEach(input => {
        input.addEventListener('change', (e) => {
            const field = input.id.replace('gizmo-', '');
            applyGizmoValue(field, e.target.value);
        });
        // Also apply on input for live dragging/typing
        input.addEventListener('input', (e) => {
            const field = input.id.replace('gizmo-', '');
            applyGizmoValue(field, e.target.value);
        });
    });

    // +/- Stepper Buttons
    const steppers = document.querySelectorAll('.stepper');
    steppers.forEach(btn => {
        btn.addEventListener('click', () => {
            const field = btn.dataset.field;
            const step = parseFloat(btn.dataset.step);
            const input = document.getElementById('gizmo-' + field);
            if (input) {
                const newVal = parseFloat(input.value) + step;
                input.value = newVal.toFixed(3);
                applyGizmoValue(field, input.value);
            }
        });
    });

    const resetBtn = document.getElementById('gizmo-reset-btn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            // Restore default calibrated coordinates
            applyGizmoValue('px', -0.532);
            applyGizmoValue('py', 0.261);
            applyGizmoValue('pz', -0.152);
            applyGizmoValue('rx', 4.632);
            applyGizmoValue('ry', 3.131);
            applyGizmoValue('rz', -3.46);
            applyGizmoValue('sx', 1.1);
            applyGizmoValue('sy', 0.9);
            applyGizmoValue('sz', 1.05);
            syncGizmoValues(); // update inputs
        });
    }

    const copyBtn = document.getElementById('gizmo-copy-btn');
    if (copyBtn) {
        copyBtn.addEventListener('click', () => {
            const coords = getBookCoords();
            if (coords) {
                console.log('\n// 📖 Current Book Transform:\n' + coords.code + '\n');
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(coords.code).then(() => {
                        const origText = copyBtn.textContent;
                        copyBtn.textContent = '✔ Copied!';
                        setTimeout(() => { copyBtn.textContent = origText; }, 1800);
                    }).catch(() => {
                        alert('Coords logged to Console (F12)!');
                    });
                } else {
                    alert('Coords logged to Console (F12)!');
                }
            }
        });
    }

    const closeBtn = document.getElementById('gizmo-close-btn');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            toggleBookGizmo(false);
        });
    }
};
setupBookGizmoHUD();

// 📖 Book Search Overlay – Location Tab Interactive Search
// Import book search functions lazily to avoid circular dependency issues
import {
    updateBookSearchTypedText,
    updateBookSearchSuggestions,
    updateBookSearchStatus,
    hideBookSearchOverlay,
    setActiveTab,
    getActiveTab,
    isBookOpen,
    renderCurrentTabPages
} from './book.js';

const setupBookSearchOverlay = () => {
    const bookCityInput = document.getElementById('book-city-input');
    const bookSuggestionsList = document.getElementById('book-suggestions-list');
    let bookDebounceTimer;

    if (!bookCityInput) return;

    // Live typing → update book canvas
    bookCityInput.addEventListener('input', (e) => {
        const val = e.target.value;
        updateBookSearchTypedText(val);

        clearTimeout(bookDebounceTimer);
        if (val.trim().length < 2) {
            bookSuggestionsList.innerHTML = '';
            bookSuggestionsList.classList.remove('visible');
            updateBookSearchSuggestions([]);
            updateBookSearchStatus('idle', 'AWAITING COORDINATES...');
            return;
        }

        updateBookSearchStatus('loading', 'SCANNING WORLDS...');

        bookDebounceTimer = setTimeout(async () => {
            try {
                const response = await fetch(
                    `https://api.openweathermap.org/geo/1.0/direct?q=${val}&limit=5&appid=fdc96a2084d5c9e1824631677d38132b`
                );
                const cities = await response.json();
                bookSuggestionsList.innerHTML = '';

                if (!cities || cities.length === 0) {
                    bookSuggestionsList.classList.remove('visible');
                    updateBookSearchSuggestions([]);
                    updateBookSearchStatus('idle', 'NO BIOMES FOUND');
                    return;
                }

                const suggestionNames = [];
                bookSuggestionsList.classList.add('visible');

                cities.forEach(city => {
                    const li = document.createElement('li');
                    const state = city.state ? `, ${city.state}` : '';
                    const displayName = `${city.name}${state}, ${city.country}`;
                    li.textContent = displayName;
                    suggestionNames.push(displayName);

                    li.addEventListener('click', () => {
                        bookCityInput.value = city.name;
                        bookSuggestionsList.innerHTML = '';
                        bookSuggestionsList.classList.remove('visible');
                        updateBookSearchTypedText(city.name);
                        updateBookSearchSuggestions([]);
                        triggerBookWeatherFetch(city.name);
                    });

                    bookSuggestionsList.appendChild(li);
                });

                updateBookSearchSuggestions(suggestionNames);
                updateBookSearchStatus('idle', `${cities.length} BIOME(S) DISCOVERED`);
            } catch (err) {
                console.warn('Book search suggestions failed:', err);
                updateBookSearchStatus('error', 'SEARCH FAILED');
            }
        }, 350);
    });

    // Enter key → fetch weather
    bookCityInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const city = bookCityInput.value.trim();
            if (city.length > 0) {
                bookSuggestionsList.innerHTML = '';
                bookSuggestionsList.classList.remove('visible');
                updateBookSearchSuggestions([]);
                triggerBookWeatherFetch(city);
            }
        }
    });

    // Close suggestions when clicking outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.book-search-overlay')) {
            bookSuggestionsList.classList.remove('visible');
        }
    });

    // Prevent Tab/B key from closing book while typing
    bookCityInput.addEventListener('keydown', (e) => {
        e.stopPropagation();
    });
};

async function triggerBookWeatherFetch(city) {
    updateBookSearchStatus('loading', `TELEPORTING TO ${city.toUpperCase()}...`);

    try {
        // 1. Hide the overlay right away
        hideBookSearchOverlay();
        
        // 2. Switch to the clock (puts book away, pulls clock out)
        setBookMode(false);
        
        // Give the clock animation a moment to start pulling out before we change the time
        await new Promise(r => setTimeout(r, 600));

        // 3. Trigger the weather and time fetch (this will instantly start the clock and world transition)
        await fetchWeatherFromBook(city);
        
        updateBookSearchStatus('success', `WORLD LOADED: ${city.toUpperCase()}`);
        
        // 4. Wait for the clock and world transition to finish (around 3 seconds)
        await new Promise(r => setTimeout(r, 3200));

        // 5. Switch back to the book and automatically open the Weather tab
        setActiveTab(0);
        setBookMode(true);
        
    } catch (err) {
        console.error('Book weather fetch failed:', err);
        updateBookSearchStatus('error', 'TELEPORT FAILED');
    }
}

setupBookSearchOverlay();
