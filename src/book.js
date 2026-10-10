import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { playUiClick } from './audio.js';

export let bookRoot;
export let bookModel = null;
export let leftCoverPivot = null;
export let rightCoverPivot = null;
export let isBookOpen = false;

// 6 interactive tabs
export let tabs = [];
export let defaultTabPositions = [];
export let activeTabIndex = 4; // 0 = Current, 1 = Hourly, 2 = 7-Day, 3 = Celestial, 4 = Location, 5 = Settings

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
        playUiClick();
        tabChangeCallbacks.forEach(cb => cb(activeTabIndex));
        console.log(`📖 Switched to Tab ${activeTabIndex + 1}`);
        // Reset overlay dismissed state when switching tabs
        bookSearchOverlayDismissed = false;
        updateBookSearchOverlayVisibility();
        renderCurrentTabPages();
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

// Cached API data
let cachedWeatherData = null;
let cachedForecastData = null;

// Book search overlay state
let bookSearchOverlay = null;
let bookSettingsOverlay = null;
let bookSearchTypedText = '';
let bookSearchSuggestions = [];
let bookSearchStatus = 'idle'; // 'idle' | 'loading' | 'success' | 'error'
let bookSearchStatusMessage = 'AWAITING COORDINATES...';
let bookSearchOverlayDismissed = false; // true after a successful search until user re-clicks

const PAGE_W = 680;
const PAGE_H = 920;

function drawParchmentBackground(ctx) {
    ctx.fillStyle = '#e5ceaa';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    
    // Outer dark wood border
    ctx.strokeStyle = '#8e6c43';
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, PAGE_W - 24, PAGE_H - 24);
    
    // Inner lighter border
    ctx.strokeStyle = '#ceb38a';
    ctx.lineWidth = 20;
    ctx.strokeRect(34, 34, PAGE_W - 68, PAGE_H - 68);

    // Decorative page corners
    ctx.fillStyle = '#8e6c43';
    ctx.fillRect(24, 24, 14, 14);
    ctx.fillRect(PAGE_W - 38, 24, 14, 14);
    ctx.fillRect(24, PAGE_H - 38, 14, 14);
    ctx.fillRect(PAGE_W - 38, PAGE_H - 38, 14, 14);
}

function drawPageHeader(ctx, title, subtitle) {
    ctx.fillStyle = '#1f1610';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // Title shadow
    ctx.font = '48px "Minecraft"';
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillText(title, 344, 84);
    // Title
    ctx.fillStyle = '#1f1610';
    ctx.fillText(title, 340, 80);

    if (subtitle) {
        ctx.font = '24px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText(subtitle, 340, 138);
        
        ctx.fillStyle = '#b39b76';
        ctx.fillRect(80, 172, 520, 6);
    } else {
        ctx.fillStyle = '#b39b76';
        ctx.fillRect(80, 150, 520, 6);
    }
}

function getWeatherEmoji(conditionStr) {
    if (!conditionStr) return "☀️";
    const cond = conditionStr.toLowerCase();
    if (cond.includes('clear')) return "☀️";
    if (cond.includes('cloud')) return "☁️";
    if (cond.includes('rain') || cond.includes('drizzle')) return "🌧️";
    if (cond.includes('thunder') || cond.includes('storm')) return "⚡";
    if (cond.includes('snow')) return "❄️";
    return "🌫️";
}

// ----------------------------------------------------
// TAB 0: TODAY'S WEATHER & 5-DAY FORECAST
// ----------------------------------------------------
function renderWeatherTabLeft(ctx, weatherData) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "TODAY'S WEATHER");

    let tempStr = "18°C";
    let iconStr = "☀️";
    let locationStr = "LONDON";
    let descStr = "MOSTLY SUNNY";
    let windStr = "14 m/s";
    let humidityStr = "60%";
    let highLowStr = "HIGH: 22°C   LOW: 12°C";
    let feelsLikeStr = "FEELS LIKE: 18°C";

    if (weatherData && weatherData.main) {
        tempStr = Math.round(weatherData.main.temp) + "°C";
        locationStr = weatherData.name.toUpperCase();
        descStr = (weatherData.weather && weatherData.weather[0]) ? weatherData.weather[0].description.toUpperCase() : "UNKNOWN";
        windStr = weatherData.wind ? weatherData.wind.speed + " m/s" : "N/A";
        humidityStr = weatherData.main.humidity + "%";
        feelsLikeStr = `FEELS LIKE: ${Math.round(weatherData.main.feels_like)}°C`;
        if (weatherData.main.temp_max !== undefined && weatherData.main.temp_min !== undefined) {
            highLowStr = `HIGH: ${Math.round(weatherData.main.temp_max)}°C   LOW: ${Math.round(weatherData.main.temp_min)}°C`;
        }
        const mainCond = (weatherData.weather && weatherData.weather[0]) ? weatherData.weather[0].main : "clear";
        iconStr = getWeatherEmoji(mainCond);
    }

    // Icon & Temp
    ctx.textAlign = 'center';
    ctx.font = '130px "Minecraft"';
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillText(iconStr, 238, 228);
    ctx.fillStyle = '#1f1610';
    ctx.fillText(iconStr, 230, 220);
    
    ctx.font = 'bold 130px "Minecraft"';
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillText(tempStr, 446, 226);
    ctx.fillStyle = '#1f1610';
    ctx.fillText(tempStr, 440, 220);

    // Location
    ctx.font = 'bold 36px "Minecraft"';
    ctx.fillText(`LOCATION: ${locationStr} 📍`, 340, 400);
    
    // Condition
    ctx.font = 'bold 44px "Minecraft"';
    ctx.fillText(descStr, 340, 460);

    // Details Box
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(80, 530, 520, 270);
    ctx.strokeStyle = '#b39b76';
    ctx.lineWidth = 6;
    ctx.strokeRect(80, 530, 520, 270);

    // Details (Left-aligned)
    ctx.textAlign = 'left';
    ctx.font = 'bold 32px "Minecraft"';
    ctx.fillStyle = '#1f1610';
    ctx.fillText(highLowStr, 110, 560);
    ctx.fillText(feelsLikeStr, 110, 620);
    ctx.fillText(`WIND SPEED: ${windStr}`, 110, 680);
    ctx.fillText(`HUMIDITY: ${humidityStr}`, 110, 740);
}

function renderWeatherTabRight(ctx, forecastData) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "5-DAY FORECAST");

    const drawDay = (day, icon, highStr, lowStr, x, y) => {
        // Enlarge card box (166px x 265px)
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(x - 83, y, 166, 265);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(x - 83, y, 166, 265);

        ctx.textAlign = 'center';
        // 1. Day of week (Large Bold 40px)
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.font = 'bold 40px "Minecraft"';
        ctx.fillText(day, x + 2, y + 18);
        ctx.fillStyle = '#110d0a';
        ctx.fillText(day, x, y + 16);
        
        // 2. Weather Icon (76px)
        ctx.font = '76px "Minecraft"';
        ctx.fillText(icon, x, y + 68);
        
        // 3. High Temperature (Large Bold 42px)
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.font = 'bold 42px "Minecraft"';
        ctx.fillText(highStr, x + 2, y + 162);
        ctx.fillStyle = '#110d0a';
        ctx.fillText(highStr, x, y + 160);

        // 4. Low Temperature (Bold 30px)
        ctx.fillStyle = '#6b4f2c';
        ctx.font = 'bold 30px "Minecraft"';
        ctx.fillText(lowStr, x, y + 214);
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
            
            const mainCond = item.weather[0].main;
            dailyData[dateStr].conditions[mainCond] = (dailyData[dateStr].conditions[mainCond] || 0) + 1;
        });

        const sortedDates = Object.keys(dailyData).sort();
        const daysToDraw = sortedDates.slice(0, 6).map(dateStr => dailyData[dateStr]);
        
        const coords = [
            {x: 168, y: 210}, {x: 340, y: 210}, {x: 512, y: 210},
            {x: 168, y: 505}, {x: 340, y: 505}, {x: 512, y: 505}
        ];
        
        daysToDraw.forEach((data, index) => {
            if (index >= 6) return;
            let mostFreqCond = 'Clear';
            let maxCount = 0;
            for (const [cond, count] of Object.entries(data.conditions)) {
                if (count > maxCount) {
                    maxCount = count;
                    mostFreqCond = cond;
                }
            }
            const iconStr = getWeatherEmoji(mostFreqCond);
            const highStr = `${Math.round(data.max)}°C`;
            const lowStr = `L: ${Math.round(data.min)}°C`;
            drawDay(data.day, iconStr, highStr, lowStr, coords[index].x, coords[index].y);
        });
    } else {
        drawDay("MON", "☀️", "21°C", "L: 12°C", 168, 210);
        drawDay("TUE", "☁️", "20°C", "L: 12°C", 340, 210);
        drawDay("WED", "🌧️", "16°C", "L: 10°C", 512, 210);
        drawDay("THU", "⛅", "18°C", "L: 11°C", 168, 505);
        drawDay("FRI", "☀️", "22°C", "L: 13°C", 340, 505);
        drawDay("SAT", "☀️", "23°C", "L: 14°C", 512, 505);
    }
}

// ----------------------------------------------------
// TAB 1 (INDEX 1): DIGITAL CLOCK & ATMOSPHERE
// ----------------------------------------------------
function renderClockTabLeft(ctx, weatherData) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "WORLD CLOCK", "LOCAL SOLAR TIME");

    const utc = Date.now() + (new Date().getTimezoneOffset() * 60000);
    const cityDate = new Date(utc + (weatherData?.timezone || 0) * 1000);
    const hours = cityDate.getHours();
    const mins = cityDate.getMinutes();
    const period = hours >= 12 ? "PM" : "AM";
    const displayHours = hours % 12 || 12;
    const timeStr = `${String(displayHours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    const dateStr = cityDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase();
    const cityName = weatherData?.name?.toUpperCase() || "MUMBAI";

    let cycleName = "MIDDAY ☀️";
    if (hours >= 5 && hours < 8) cycleName = "DAWN 🌅";
    else if (hours >= 8 && hours < 17) cycleName = "DAYTIME ☀️";
    else if (hours >= 17 && hours < 20) cycleName = "DUSK 🌇";
    else cycleName = "NIGHT 🌙";

    // Big Digital Clock Frame (Dark Obsidian with double gold border)
    ctx.fillStyle = '#140f0a';
    ctx.fillRect(80, 200, 520, 235);
    ctx.strokeStyle = '#8e6c43';
    ctx.lineWidth = 8;
    ctx.strokeRect(80, 200, 520, 235);
    ctx.strokeStyle = '#ceb38a';
    ctx.lineWidth = 4;
    ctx.strokeRect(92, 212, 496, 211);

    // Glowing Digital Clock Display
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(74, 222, 128, 0.25)';
    ctx.font = 'bold 96px "Minecraft"';
    ctx.fillText(timeStr, 314, 248);

    // Main digits in glowing Minecraft Emerald Green
    ctx.fillStyle = '#4ade80';
    ctx.fillText(timeStr, 310, 244);

    // Period badge [ AM / PM ]
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(465, 252, 95, 54);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 3;
    ctx.strokeRect(465, 252, 95, 54);

    ctx.font = 'bold 36px "Minecraft"';
    ctx.fillStyle = '#4ade80';
    ctx.fillText(period, 512, 263);

    // City & Cycle indicator inside clock
    ctx.font = 'bold 28px "Minecraft"';
    ctx.fillStyle = '#a7f3d0';
    ctx.fillText(`${cityName} • ${cycleName}`, 340, 365);

    // Info Cards below Clock
    const drawCard = (label, value, icon, y) => {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(80, y, 520, 105);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, y, 520, 105);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#110d0a';
        ctx.font = 'bold 32px "Minecraft"';
        ctx.fillText(label, 110, y + 20);

        ctx.font = 'bold 28px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText(value, 110, y + 60);

        ctx.textAlign = 'right';
        ctx.font = '54px "Minecraft"';
        ctx.fillText(icon, 570, y + 22);
    };

    drawCard("DATE", dateStr, "📅", 465);
    const tzHours = weatherData?.timezone ? Math.floor(weatherData.timezone / 3600) : 5;
    const tzMins = weatherData?.timezone ? Math.abs((weatherData.timezone % 3600) / 60) : 30;
    const tzSign = tzHours >= 0 ? '+' : '-';
    drawCard("TIMEZONE OFFSET", `UTC ${tzSign}${Math.abs(tzHours)}:${String(tzMins).padStart(2, '0')}`, "🌐", 595);
    drawCard("3D DIAL SYNC", "CLOCK MODEL AUTO-SYNCED", "⏱️", 725);
}

function renderAtmosphereTabRight(ctx, weatherData) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "ATMOSPHERE", "WEATHER METRICS");

    const temp = weatherData?.main?.temp ? Math.round(weatherData.main.temp) + "°C" : "30°C";
    const feels = weatherData?.main?.feels_like ? Math.round(weatherData.main.feels_like) + "°C" : "32°C";
    const humidity = weatherData?.main?.humidity ? weatherData.main.humidity + "%" : "58%";
    const windSpeed = weatherData?.wind?.speed ? weatherData.wind.speed + " m/s" : "3.9 m/s";
    const windDeg = weatherData?.wind?.deg !== undefined ? weatherData.wind.deg + "°" : "300°";
    const pressure = weatherData?.main?.pressure ? weatherData.main.pressure + " hPa" : "1012 hPa";
    const visibilityKm = weatherData?.visibility ? (weatherData.visibility / 1000).toFixed(1) + " KM" : "10.0 KM";
    const chunks = weatherData?.visibility ? Math.round(weatherData.visibility / 16) + " BLOCKS" : "625 BLOCKS";
    const clouds = weatherData?.clouds?.all !== undefined ? weatherData.clouds.all + "%" : "3%";

    const drawMetricRow = (label, val, icon, y) => {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(80, y, 520, 92);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, y, 92, 92);
        ctx.strokeRect(80, y, 520, 92);

        ctx.textAlign = 'center';
        ctx.font = '46px "Minecraft"';
        ctx.fillText(icon, 126, y + 20);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#110d0a';
        ctx.font = 'bold 30px "Minecraft"';
        ctx.fillText(label, 190, y + 16);

        ctx.font = 'bold 28px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText(val, 190, y + 52);
    };

    drawMetricRow("TEMPERATURE", `ACTUAL: ${temp} | FEELS: ${feels}`, "🌡️", 200);
    drawMetricRow("HUMIDITY", `${humidity} RELATIVE MOISTURE`, "💧", 305);
    drawMetricRow("WIND HEADING", `${windSpeed} @ ${windDeg}`, "💨", 410);
    drawMetricRow("BAROMETER", `${pressure} SEA LEVEL`, "🧭", 515);
    drawMetricRow("VIEW DISTANCE", `${visibilityKm} (${chunks})`, "🔭", 620);
    drawMetricRow("CLOUDINESS", `${clouds} SKY COVER`, "☁️", 725);
}

// ----------------------------------------------------
// TAB 2 (INDEX 2): CALENDAR / EXTENDED (UNTOUCHED)
// ----------------------------------------------------
function renderExtendedTab(ctx, isRightPage, forecastData) {
    drawParchmentBackground(ctx);
    const title = isRightPage ? "WEEK HIGHLIGHTS" : "EXTENDED DAYS";
    const subtitle = isRightPage ? "WEATHER TRENDS" : "OUTLOOK";
    drawPageHeader(ctx, title, subtitle);

    if (!isRightPage) {
        const days = ["TOMORROW", "DAY AFTER", "IN 3 DAYS"];
        const yStarts = [210, 380, 550];
        
        days.forEach((dayLabel, i) => {
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(80, yStarts[i], 520, 140);
            ctx.strokeStyle = '#b39b76';
            ctx.lineWidth = 6;
            ctx.strokeRect(80, yStarts[i], 520, 140);

            ctx.textAlign = 'left';
            ctx.fillStyle = '#1f1610';
            ctx.font = 'bold 32px "Minecraft"';
            ctx.fillText(dayLabel, 110, yStarts[i] + 25);

            ctx.font = '26px "Minecraft"';
            ctx.fillStyle = '#6b4f2c';
            ctx.fillText(`MILD BIOME CONDITIONS`, 110, yStarts[i] + 75);

            ctx.textAlign = 'right';
            ctx.font = '64px "Minecraft"';
            ctx.fillText("⛅", 560, yStarts[i] + 30);
        });
    } else {
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(80, 210, 520, 480);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, 210, 520, 480);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#1f1610';
        ctx.font = 'bold 36px "Minecraft"';
        ctx.fillText("WEEK SUMMARY", 110, 240);

        ctx.font = '30px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText("🌡️ WARMEST: 32°C", 110, 320);
        ctx.fillText("❄️ COLDEST: 20°C", 110, 380);
        ctx.fillText("🌧️ RAIN DAYS: 1-2 DAYS", 110, 440);
        ctx.fillText("💨 PEAK WIND: 16 km/h", 110, 500);
        ctx.fillText("☀️ UV INDEX: MODERATE (5)", 110, 560);
        ctx.fillText("🛡️ BIOME STATUS: CALM", 110, 620);
    }
}

// ----------------------------------------------------
// TAB 3 (INDEX 3): MOON & CELESTIAL
// ----------------------------------------------------
function getMoonPhaseData() {
    const refNewMoon = new Date('2024-01-11T11:57:00Z').getTime();
    const cycle = 29.53058770576 * 86400000;
    const diff = (Date.now() - refNewMoon) % cycle;
    const frac = (diff < 0 ? diff + cycle : diff) / cycle;
    const index = Math.floor(frac * 8) % 8;
    const phases = [
        { name: "NEW MOON", icon: "🌑", illum: "0%" },
        { name: "WAXING CRESCENT", icon: "🌒", illum: "25%" },
        { name: "FIRST QUARTER", icon: "🌓", illum: "50%" },
        { name: "WAXING GIBBOUS", icon: "🌔", illum: "75%" },
        { name: "FULL MOON", icon: "🌕", illum: "100%" },
        { name: "WANING GIBBOUS", icon: "🌖", illum: "75%" },
        { name: "LAST QUARTER", icon: "🌗", illum: "50%" },
        { name: "WANING CRESCENT", icon: "🌘", illum: "25%" }
    ];
    return phases[index];
}

function renderMoonTabLeft(ctx) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "LUNAR CYCLE", "MOON PHASES");

    const moon = getMoonPhaseData();

    // Large Moon Phase Display Box
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(80, 200, 520, 270);
    ctx.strokeStyle = '#8e6c43';
    ctx.lineWidth = 8;
    ctx.strokeRect(80, 200, 520, 270);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(92, 212, 496, 246);

    // Glowing Moon Icon
    ctx.textAlign = 'center';
    ctx.font = '100px "Minecraft"';
    ctx.fillText(moon.icon, 340, 240);

    // Moon Phase Name
    ctx.font = 'bold 36px "Minecraft"';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(moon.name, 340, 360);

    ctx.font = 'bold 28px "Minecraft"';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`ILLUMINATION: ${moon.illum}`, 340, 410);

    // Cards below moon
    const drawMoonCard = (label, val, icon, y) => {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(80, y, 520, 100);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, y, 520, 100);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#110d0a';
        ctx.font = 'bold 30px "Minecraft"';
        ctx.fillText(label, 110, y + 20);

        ctx.font = 'bold 28px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText(val, 110, y + 58);

        ctx.textAlign = 'right';
        ctx.font = '48px "Minecraft"';
        ctx.fillText(icon, 570, y + 22);
    };

    drawMoonCard("LUNAR ILLUMINATION", `${moon.illum} OF DISK VISIBLE`, "✨", 500);
    drawMoonCard("3D SKY SYNC", "REAL-WORLD ASTRONOMY", "🌙", 630);
    drawMoonCard("NIGHT MOBS", "NORMAL SPAWN RATE", "🧟", 760);
}

function renderCelestialTabRight(ctx, weatherData) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "CELESTIAL", "SOLAR & SKY PHASES");

    let sunriseStr = "06:18 AM";
    let sunsetStr = "06:24 PM";
    if (weatherData?.sys?.sunrise && weatherData?.sys?.sunset) {
        sunriseStr = new Date(weatherData.sys.sunrise * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        sunsetStr = new Date(weatherData.sys.sunset * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    // Sunrise & Sunset Cards
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(80, 200, 520, 260);
    ctx.strokeStyle = '#b39b76';
    ctx.lineWidth = 6;
    ctx.strokeRect(80, 200, 520, 260);

    ctx.textAlign = 'center';
    ctx.font = '80px "Minecraft"';
    ctx.fillText("🌅", 220, 230);
    ctx.fillText("🌇", 460, 230);

    ctx.font = 'bold 32px "Minecraft"';
    ctx.fillStyle = '#110d0a';
    ctx.fillText("SUNRISE", 220, 335);
    ctx.fillText("SUNSET", 460, 335);

    ctx.font = 'bold 30px "Minecraft"';
    ctx.fillStyle = '#b45309';
    ctx.fillText(sunriseStr, 220, 385);
    ctx.fillText(sunsetStr, 460, 385);

    // Detail rows below
    const drawRow = (label, val, icon, y) => {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(80, y, 520, 95);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, y, 520, 95);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#110d0a';
        ctx.font = 'bold 30px "Minecraft"';
        ctx.fillText(label, 110, y + 18);

        ctx.font = 'bold 28px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText(val, 110, y + 54);

        ctx.textAlign = 'right';
        ctx.font = '48px "Minecraft"';
        ctx.fillText(icon, 570, y + 20);
    };

    drawRow("DAYLIGHT LENGTH", "12 HOURS 06 MINS", "☀️", 490);
    drawRow("SOLAR MIDDAY", "12:21 PM (ZENITH)", "🧭", 615);
    drawRow("AURORA BOREALIS", "AUTO SYNCED (NIGHT)", "🌌", 740);
}

// ----------------------------------------------------
// TAB 4 (INDEX 4): MAP & CITY SEARCH
// ----------------------------------------------------
function renderMapTabLeft(ctx, weatherData) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "WORLD RADAR", "SATELLITE & BIOME");

    const cityName = weatherData?.name?.toUpperCase() || "MUMBAI";
    const lat = weatherData?.coord?.lat !== undefined ? weatherData.coord.lat.toFixed(2) + "° N" : "19.01° N";
    const lon = weatherData?.coord?.lon !== undefined ? weatherData.coord.lon.toFixed(2) + "° E" : "72.85° E";

    // Minecraft Map Frame
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    ctx.fillRect(80, 200, 520, 440);
    ctx.strokeStyle = '#8e6c43';
    ctx.lineWidth = 8;
    ctx.strokeRect(80, 200, 520, 440);

    // Map Grid lines
    ctx.strokeStyle = 'rgba(142, 108, 67, 0.25)';
    ctx.lineWidth = 3;
    for (let x = 160; x < 600; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 200);
        ctx.lineTo(x, 640);
        ctx.stroke();
    }
    for (let y = 260; y < 640; y += 60) {
        ctx.beginPath();
        ctx.moveTo(80, y);
        ctx.lineTo(600, y);
        ctx.stroke();
    }

    // Center Crosshair / Radar
    ctx.strokeStyle = '#2b7a3e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(340, 420, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(340, 420, 50, 0, Math.PI * 2);
    ctx.stroke();

    // Player marker
    ctx.textAlign = 'center';
    ctx.font = '54px "Minecraft"';
    ctx.fillText("📍", 340, 390);

    // Location Label box
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(100, 560, 480, 60);
    ctx.strokeStyle = '#8e6c43';
    ctx.lineWidth = 4;
    ctx.strokeRect(100, 560, 480, 60);

    ctx.fillStyle = '#110d0a';
    ctx.font = 'bold 30px "Minecraft"';
    ctx.fillText(`BIOME: ${cityName}`, 340, 575);

    // Coordinates footer
    ctx.font = 'bold 28px "Minecraft"';
    ctx.fillStyle = '#6b4f2c';
    ctx.fillText(`COORDS: ${lat} , ${lon}`, 340, 680);
    ctx.font = '26px "Minecraft"';
    ctx.fillText(`RADAR STATUS: ACTIVE SWEEP`, 340, 730);
}

function renderLocationTabRight(ctx, weatherData) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "SEARCH WORLD", "TRAVEL TO NEW BIOME");

    const currentCity = weatherData?.name?.toUpperCase() || "MUMBAI";
    const typedDisplay = bookSearchTypedText.length > 0 ? bookSearchTypedText.toUpperCase() : '';

    // Active Search Input Display (reflects what user types in overlay)
    ctx.fillStyle = '#18120c';
    ctx.fillRect(80, 200, 520, 120);
    ctx.strokeStyle = bookSearchTypedText.length > 0 ? '#4ade80' : '#8e6c43';
    ctx.lineWidth = 6;
    ctx.strokeRect(80, 200, 520, 120);
    ctx.strokeStyle = '#ceb38a';
    ctx.lineWidth = 3;
    ctx.strokeRect(90, 210, 500, 100);

    ctx.textAlign = 'center';
    if (typedDisplay.length > 0) {
        // Show what user is typing in glowing green
        ctx.fillStyle = '#4ade80';
        ctx.font = 'bold 36px "Minecraft"';
        // Truncate if too long
        const maxChars = 16;
        const shown = typedDisplay.length > maxChars ? typedDisplay.slice(0, maxChars) + '...' : typedDisplay;
        ctx.fillText(`🔍 ${shown}`, 340, 238);
        // Blinking cursor effect
        const cursorVisible = Math.floor(Date.now() / 500) % 2 === 0;
        if (cursorVisible) {
            ctx.fillText('_', 340 + ctx.measureText(`🔍 ${shown}`).width / 2 + 10, 238);
        }
    } else {
        ctx.fillStyle = '#5a4f3e';
        ctx.font = 'bold 32px "Minecraft"';
        ctx.fillText("🔍 [ TYPE CITY NAME ]", 340, 238);
    }
    ctx.font = '24px "Minecraft"';
    ctx.fillStyle = '#a7f3d0';
    ctx.fillText("USE THE SEARCH PANEL", 340, 280);

    // Status indicator
    let statusColor = '#8a7a62';
    let statusText = bookSearchStatusMessage;
    if (bookSearchStatus === 'loading') statusColor = '#f7d354';
    else if (bookSearchStatus === 'success') statusColor = '#4ade80';
    else if (bookSearchStatus === 'error') statusColor = '#ef4444';

    ctx.fillStyle = statusColor;
    ctx.font = 'bold 22px "Minecraft"';
    ctx.fillText(`● ${statusText}`, 340, 338);

    // Current World Status Card
    ctx.fillStyle = 'rgba(43, 122, 62, 0.15)';
    ctx.fillRect(80, 370, 520, 110);
    ctx.strokeStyle = '#2b7a3e';
    ctx.lineWidth = 6;
    ctx.strokeRect(80, 370, 520, 110);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#2b7a3e';
    ctx.font = 'bold 28px "Minecraft"';
    ctx.fillText("CURRENT WORLD LOADED:", 110, 390);
    ctx.fillStyle = '#110d0a';
    ctx.font = 'bold 38px "Minecraft"';
    ctx.fillText(`${currentCity} 📍`, 110, 435);

    // Suggestions preview (if any)
    if (bookSearchSuggestions.length > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(80, 510, 520, Math.min(bookSearchSuggestions.length, 4) * 65 + 55);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, 510, 520, Math.min(bookSearchSuggestions.length, 4) * 65 + 55);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#110d0a';
        ctx.font = 'bold 26px "Minecraft"';
        ctx.fillText("DISCOVERED BIOMES:", 110, 540);

        const maxSuggestions = Math.min(bookSearchSuggestions.length, 4);
        for (let i = 0; i < maxSuggestions; i++) {
            const y = 580 + i * 65;
            ctx.fillStyle = 'rgba(0,0,0,0.15)';
            ctx.fillRect(100, y, 480, 50);
            ctx.strokeStyle = '#6b4f2c';
            ctx.lineWidth = 2;
            ctx.strokeRect(100, y, 480, 50);

            ctx.fillStyle = '#ceb38a';
            ctx.font = 'bold 24px "Minecraft"';
            ctx.fillText(`▸ ${bookSearchSuggestions[i].toUpperCase()}`, 120, y + 22);
        }
    } else {
        // Instruction Box (when no suggestions)
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(80, 510, 520, 280);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, 510, 520, 280);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#110d0a';
        ctx.font = 'bold 30px "Minecraft"';
        ctx.fillText("TRAVEL INSTRUCTIONS:", 110, 545);

        ctx.font = 'bold 26px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText("1. USE THE SEARCH PANEL", 110, 600);
        ctx.fillText("2. AUTOCOMPLETE SUGGESTS", 110, 650);
        ctx.fillText("3. PRESS ENTER TO FETCH", 110, 700);
        ctx.fillText("4. BOOK & WORLD AUTO-SYNC", 110, 750);
    }
}

// ----------------------------------------------------
// TAB 5 (INDEX 5): SETTINGS (UNTOUCHED)
// ----------------------------------------------------
function renderSettingsTabLeft(ctx) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "SETTINGS", "GAME PREFERENCES");

    const drawSetting = (label, val, y) => {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(80, y, 520, 100);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, y, 520, 100);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#110d0a';
        ctx.font = 'bold 32px "Minecraft"';
        ctx.fillText(label, 110, y + 20);

        ctx.font = 'bold 28px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText(val, 110, y + 58);
    };

    const renderTier = localStorage.getItem('mc_render_tier') || 'low';
    let renderText = '8 CHUNKS (FAST)';
    if (renderTier === 'medium') renderText = '16 CHUNKS (BALANCED)';
    if (renderTier === 'ultra') renderText = '32 CHUNKS (MAX)';

    const shaderMode = localStorage.getItem('mc_shader_mode') || 'bloom';
    let shaderText = 'SOFT BLOOM ACTIVE';
    if (shaderMode === 'filmic') shaderText = 'FILMIC ACES ACTIVE';
    if (shaderMode === 'off') shaderText = 'VANILLA (OFF)';

    const isAudioMuted = localStorage.getItem('mc_audio_muted') === 'true';
    const audioText = isAudioMuted ? 'MUTED' : 'CAMPFIRE & RAIN ON';

    drawSetting("RENDER DISTANCE", renderText, 220);
    drawSetting("GRAPHICS TIER", renderTier === 'low' ? 'BASIC PARTICLES' : 'FANCY PARTICLES', 355);
    drawSetting("SHADER MODE", shaderText, 490);
    drawSetting("AUDIO AMBIENCE", audioText, 625);
}

function renderSettingsTabRight(ctx) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "VIDEO SETTINGS", "CALIBRATION");

    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(80, 220, 520, 480);
    ctx.strokeStyle = '#b39b76';
    ctx.lineWidth = 6;
    ctx.strokeRect(80, 220, 520, 480);

    ctx.textAlign = 'center';
    ctx.font = '72px "Minecraft"';
    ctx.fillText("⚙️", 340, 270);

    ctx.font = 'bold 36px "Minecraft"';
    ctx.fillStyle = '#110d0a';
    ctx.fillText("OPTIONS MENU", 340, 380);

    ctx.font = 'bold 28px "Minecraft"';
    ctx.fillStyle = '#6b4f2c';
    ctx.fillText("HOTKEYS:", 340, 440);
    ctx.fillText("TAB / B : OPEN & CLOSE BOOK", 340, 490);

    const isDebugOn = document.getElementById('debug-hud-bar')?.style.display === 'flex';
    if (isDebugOn) {
        ctx.fillText("DEV HOTKEYS:", 340, 560);
        ctx.fillText("C : LOG CAMERA ANGLE", 340, 605);
        ctx.fillText("R : RESET PERSPECTIVE", 340, 650);
    }
}

// Central Book Rendering Dispatcher
export function renderCurrentTabPages() {
    if (!leftPageCtx || !rightPageCtx || !leftPageTex || !rightPageTex) return;

    switch (activeTabIndex) {
        case 0: // 1st Tab: Weather (Current & 5-Day Forecast)
            renderWeatherTabLeft(leftPageCtx, cachedWeatherData);
            renderWeatherTabRight(rightPageCtx, cachedForecastData);
            break;
        case 1: // 2nd Tab: Clock (Digital Clock & Atmosphere Metrics)
            renderClockTabLeft(leftPageCtx, cachedWeatherData);
            renderAtmosphereTabRight(rightPageCtx, cachedWeatherData);
            break;
        case 2: // 3rd Tab: Calendar (Untouched Extended Forecast)
            renderExtendedTab(leftPageCtx, false, cachedForecastData);
            renderExtendedTab(rightPageCtx, true, cachedForecastData);
            break;
        case 3: // 4th Tab: Moon (Moon Phases & Celestial Sunrise/Sunset)
            renderMoonTabLeft(leftPageCtx);
            renderCelestialTabRight(rightPageCtx, cachedWeatherData);
            break;
        case 4: // 5th Tab: Map (World Map & City Search)
            renderMapTabLeft(leftPageCtx, cachedWeatherData);
            renderLocationTabRight(rightPageCtx, cachedWeatherData);
            break;
        case 5: // 6th Tab: Settings (Untouched)
            renderSettingsTabLeft(leftPageCtx);
            renderSettingsTabRight(rightPageCtx);
            break;
        default:
            renderWeatherTabLeft(leftPageCtx, cachedWeatherData);
            renderWeatherTabRight(rightPageCtx, cachedForecastData);
            break;
    }

    leftPageTex.needsUpdate = true;
    rightPageTex.needsUpdate = true;
}

export function updateLeftPageWeather(weatherData) {
    cachedWeatherData = weatherData;
    renderCurrentTabPages();
}

export function updateRightPageForecast(forecastData) {
    cachedForecastData = forecastData;
    renderCurrentTabPages();
}

const createLeftPageTexture = () => {
    leftPageCanvas = document.createElement('canvas');
    leftPageCanvas.width = 1360; // 680 * 2
    leftPageCanvas.height = 1840; // 920 * 2
    leftPageCtx = leftPageCanvas.getContext('2d');
    leftPageCtx.imageSmoothingEnabled = true;
    leftPageCtx.imageSmoothingQuality = 'high';
    leftPageCtx.scale(2, 2);

    leftPageTex = new THREE.CanvasTexture(leftPageCanvas);
    leftPageTex.generateMipmaps = true;
    leftPageTex.minFilter = THREE.LinearMipmapLinearFilter;
    leftPageTex.magFilter = THREE.LinearFilter;
    leftPageTex.anisotropy = 16;
    leftPageTex.colorSpace = THREE.SRGBColorSpace;

    renderCurrentTabPages();
    return leftPageTex;
};

const createRightPageTexture = () => {
    rightPageCanvas = document.createElement('canvas');
    rightPageCanvas.width = 1360; // 680 * 2
    rightPageCanvas.height = 1840; // 920 * 2
    rightPageCtx = rightPageCanvas.getContext('2d');
    rightPageCtx.imageSmoothingEnabled = true;
    rightPageCtx.imageSmoothingQuality = 'high';
    rightPageCtx.scale(2, 2);

    rightPageTex = new THREE.CanvasTexture(rightPageCanvas);
    rightPageTex.generateMipmaps = true;
    rightPageTex.minFilter = THREE.LinearMipmapLinearFilter;
    rightPageTex.magFilter = THREE.LinearFilter;
    rightPageTex.anisotropy = 16;
    rightPageTex.colorSpace = THREE.SRGBColorSpace;
    
    renderCurrentTabPages();
    return rightPageTex;
};

let leftPageMesh = null;
let rightPageMesh = null;

export function initBookSystem() {
    bookRoot = new THREE.Group();
    bookRoot.name = 'BookRoot';
    
    // Scale and position for holding in hands
    bookRoot.scale.set(1.1, 0.9, 1.05);
    // User-calibrated coordinates
    bookRoot.position.set(-0.532, 0.261, -0.152);
    bookRoot.rotation.set(4.632, 3.131, -3.46);
    
    // Asynchronously load the 3D GLB model
    const loader = new GLTFLoader();
    const readyPromise = new Promise((resolve) => {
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
            resolve(bookRoot);
        }, undefined, (err) => {
            console.error('Failed to load 3D Minecraft Book model:', err);
            resolve(bookRoot); // Resolve gracefully on error
        });
    });

    bookRoot.readyPromise = readyPromise;

    // Setup interactive raycasting click on tabs
    window.addEventListener('pointerdown', onPointerDown);

    return bookRoot;
}

export function setBookCamera(camera) {
    activeCamera = camera;
}

function onPointerDown(event) {
    if (!isBookOpen || !activeCamera) return;
    // Ignore clicks on the overlay itself
    if (event.target.closest && event.target.closest('.book-search-overlay')) return;

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, activeCamera);

    // Check tab clicks
    if (tabs.length > 0) {
        const tabIntersects = raycaster.intersectObjects(tabs, true);
        if (tabIntersects.length > 0) {
            let hitObj = tabIntersects[0].object;
            while (hitObj && !tabs.includes(hitObj)) {
                hitObj = hitObj.parent;
            }
            if (hitObj) {
                const index = tabs.indexOf(hitObj);
                if (index !== -1) {
                    setActiveTab(index);
                    return;
                }
            }
        }
    }

    // Check right page click to re-open search overlay on Location tab
    if (activeTabIndex === 4 && bookSearchOverlayDismissed && rightPageMesh) {
        const pageIntersects = raycaster.intersectObject(rightPageMesh, false);
        if (pageIntersects.length > 0) {
            showBookSearchOverlay();
        }
    }
}

export function setBookOpen(isOpen) {
    isBookOpen = Boolean(isOpen);
    if (!isBookOpen && leftPageMesh && rightPageMesh) {
        leftPageMesh.visible = false;
        rightPageMesh.visible = false;
        onBookClosed();
    } else if (isBookOpen && leftPageMesh && rightPageMesh) {
        leftPageMesh.visible = true;
        rightPageMesh.visible = true;
        updateBookSearchOverlayVisibility();
    }
}


export function openBookImmediate() {
    isBookOpen = true;
    const foldRad = THREE.MathUtils.degToRad(8); // 8° gentle fold
    if (leftCoverPivot) leftCoverPivot.rotation.z = -foldRad;
    if (rightCoverPivot) rightCoverPivot.rotation.z = foldRad;
    if (leftPageMesh) leftPageMesh.visible = true;
    if (rightPageMesh) rightPageMesh.visible = true;
    updateBookSearchOverlayVisibility();
}

export function closeBookImmediate() {
    isBookOpen = false;
    const closeRad = Math.PI / 2.05; // Closed shut
    if (leftCoverPivot) leftCoverPivot.rotation.z = -closeRad;
    if (rightCoverPivot) rightCoverPivot.rotation.z = closeRad;
    if (leftPageMesh) leftPageMesh.visible = false;
    if (rightPageMesh) rightPageMesh.visible = false;
    onBookClosed();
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

// ----------------------------------------------------
// FLOATING BOOK SEARCH OVERLAY CONTROLLER
// ----------------------------------------------------

function updateBookSearchOverlayVisibility() {
    if (!bookSearchOverlay) {
        bookSearchOverlay = document.getElementById('book-search-overlay');
    }
    if (!bookSettingsOverlay) {
        bookSettingsOverlay = document.getElementById('book-settings-overlay');
    }

    if (bookSearchOverlay) {
        if (activeTabIndex === 4 && isBookOpen && !bookSearchOverlayDismissed) {
            bookSearchOverlay.classList.add('visible');
            // Auto-focus the input after a short delay for the transition
            setTimeout(() => {
                const input = document.getElementById('book-city-input');
                if (input) input.focus();
            }, 400);
        } else {
            bookSearchOverlay.classList.remove('visible');
        }
    }

    if (bookSettingsOverlay) {
        if (activeTabIndex === 5 && isBookOpen) {
            bookSettingsOverlay.classList.add('visible');
        } else {
            bookSettingsOverlay.classList.remove('visible');
        }
    }
}

export function showBookSearchOverlay() {
    bookSearchOverlayDismissed = false;
    if (!bookSearchOverlay) {
        bookSearchOverlay = document.getElementById('book-search-overlay');
    }
    if (bookSearchOverlay && activeTabIndex === 4 && isBookOpen) {
        bookSearchOverlay.classList.add('visible');
        setTimeout(() => {
            const input = document.getElementById('book-city-input');
            if (input) {
                input.value = '';
                input.focus();
            }
        }, 400);
        // Reset the canvas typed text
        bookSearchTypedText = '';
        bookSearchSuggestions = [];
        bookSearchStatus = 'idle';
        bookSearchStatusMessage = 'AWAITING COORDINATES...';
        renderCurrentTabPages();
    }
}

export function hideBookSearchOverlay() {
    bookSearchOverlayDismissed = true;
    if (!bookSearchOverlay) {
        bookSearchOverlay = document.getElementById('book-search-overlay');
    }
    if (bookSearchOverlay) {
        bookSearchOverlay.classList.remove('visible');
    }
}

export function updateBookSearchTypedText(text) {
    bookSearchTypedText = text;
    if (activeTabIndex === 4) {
        renderCurrentTabPages();
    }
}

export function updateBookSearchSuggestions(suggestions) {
    bookSearchSuggestions = suggestions;
    if (activeTabIndex === 4) {
        renderCurrentTabPages();
    }
}

export function updateBookSearchStatus(status, message) {
    bookSearchStatus = status; // 'idle' | 'loading' | 'success' | 'error'
    bookSearchStatusMessage = message;

    // Also update the HTML overlay status
    const statusEl = document.getElementById('book-search-status');
    const statusText = document.getElementById('book-search-status-text');
    if (statusEl) {
        statusEl.className = 'book-search-status ' + status;
    }
    if (statusText) {
        statusText.textContent = message;
    }

    if (activeTabIndex === 4) {
        renderCurrentTabPages();
    }
}

// Hide overlay when book is closed
export function onBookClosed() {
    bookSearchOverlayDismissed = false; // Reset dismissed state on book close
    if (bookSearchOverlay) {
        bookSearchOverlay.classList.remove('visible');
    }
    if (bookSettingsOverlay) {
        bookSettingsOverlay.classList.remove('visible');
    }
}
