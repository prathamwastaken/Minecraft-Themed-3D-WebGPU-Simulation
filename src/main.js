import './style.css';
import { initWeatherApp } from './weather.js';
import { initScene, switchLandscapeTier } from './scene.js';

// 1. Initialize 2D Weather UI
initWeatherApp();

// 2. Initialize 3D Three.js Scene
initScene();

// 3. Setup Graphics & Render Distance HUD Controls
const currentTier = localStorage.getItem('mc_render_tier') || 'low';
const tierButtons = document.querySelectorAll('.hud-btn, .tier-btn');

function updateActiveTierUI(tier) {
    tierButtons.forEach(btn => {
        if (btn.dataset.tier === tier) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

updateActiveTierUI(currentTier);

tierButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const tier = btn.dataset.tier;
        updateActiveTierUI(tier);
        switchLandscapeTier(tier);
    });
});

// 4. Toggle Weather UI on screen
const weatherToggleBtn = document.getElementById('toggle-weather-ui');
const appContainer = document.querySelector('.app-container');

if (weatherToggleBtn && appContainer) {
    weatherToggleBtn.addEventListener('click', () => {
        const isVisible = appContainer.classList.toggle('visible');
        weatherToggleBtn.classList.toggle('active', isVisible);
    });
}

