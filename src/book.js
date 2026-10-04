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
// TAB 1: HOURLY TIMELINE
// ----------------------------------------------------
function renderHourlyTab(ctx, isRightPage, forecastData) {
    drawParchmentBackground(ctx);
    const subtitle = isRightPage ? "HOURS 12 - 24" : "NEXT 12 HOURS";
    drawPageHeader(ctx, "HOURLY TIMELINE", subtitle);

    const list = forecastData?.list || [];
    const startIndex = isRightPage ? 4 : 0;
    const slots = list.slice(startIndex, startIndex + 4);

    const drawHourCard = (item, y) => {
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(80, y, 520, 115);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, y, 520, 115);

        let timeStr = "--:--";
        let tempStr = "--°";
        let iconStr = "☀️";
        let condStr = "Clear";
        let popStr = "0%";

        if (item) {
            const d = new Date(item.dt * 1000);
            timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            tempStr = Math.round(item.main.temp) + "°C";
            iconStr = getWeatherEmoji(item.weather?.[0]?.main);
            condStr = item.weather?.[0]?.description?.toUpperCase() || "CLEAR";
            popStr = Math.round((item.pop || 0) * 100) + "%";
        }

        ctx.textAlign = 'left';
        ctx.fillStyle = '#1f1610';
        ctx.font = 'bold 36px "Minecraft"';
        ctx.fillText(timeStr, 110, y + 22);

        ctx.font = '24px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText(condStr.length > 18 ? condStr.substring(0, 16) + '..' : condStr, 110, y + 68);

        ctx.textAlign = 'center';
        ctx.font = '54px "Minecraft"';
        ctx.fillText(iconStr, 370, y + 28);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#1f1610';
        ctx.font = 'bold 38px "Minecraft"';
        ctx.fillText(tempStr, 570, y + 22);

        ctx.font = '24px "Minecraft"';
        ctx.fillStyle = '#3a6ea5';
        ctx.fillText(`💧 ${popStr}`, 570, y + 68);
    };

    const yOffsets = [210, 355, 500, 645];
    for (let i = 0; i < 4; i++) {
        drawHourCard(slots[i], yOffsets[i]);
    }
}

// ----------------------------------------------------
// TAB 2: RADAR & BIOME MAP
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
    ctx.font = '48px "Minecraft"';
    ctx.fillText("📍", 340, 395);

    // Location Label box
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(100, 560, 480, 60);
    ctx.strokeStyle = '#8e6c43';
    ctx.lineWidth = 4;
    ctx.strokeRect(100, 560, 480, 60);

    ctx.fillStyle = '#1f1610';
    ctx.font = 'bold 30px "Minecraft"';
    ctx.fillText(`BIOME: ${cityName}`, 340, 575);

    // Coordinates footer
    ctx.font = '28px "Minecraft"';
    ctx.fillStyle = '#6b4f2c';
    ctx.fillText(`COORDS: ${lat} , ${lon}`, 340, 680);
    ctx.font = '26px "Minecraft"';
    ctx.fillText(`RADAR STATUS: ACTIVE SWEEP`, 340, 730);
}

function renderMapTabRight(ctx, weatherData) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "ENVIRONMENT", "ATMOSPHERIC RADAR");

    const clouds = weatherData?.clouds?.all ?? 40;
    const visibility = weatherData?.visibility ? (weatherData.visibility / 1000).toFixed(1) + " KM" : "10.0 KM";
    const chunks = weatherData?.visibility ? Math.round(weatherData.visibility / 16) + " BLOCKS" : "16 CHUNKS";
    const pressure = weatherData?.main?.pressure ? weatherData.main.pressure + " hPa" : "1012 hPa";
    const windSpeed = weatherData?.wind?.speed ? weatherData.wind.speed + " m/s" : "3.9 m/s";
    const windDeg = weatherData?.wind?.deg !== undefined ? weatherData.wind.deg + "°" : "300°";

    const drawMetric = (label, value, icon, y) => {
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(80, y, 520, 100);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, y, 520, 100);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#1f1610';
        ctx.font = 'bold 30px "Minecraft"';
        ctx.fillText(label, 110, y + 20);

        ctx.font = '24px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText(value, 110, y + 58);

        ctx.textAlign = 'right';
        ctx.font = '48px "Minecraft"';
        ctx.fillText(icon, 570, y + 22);
    };

    drawMetric("CLOUD DENSITY", `${clouds}% OVERCAST`, "☁️", 210);
    drawMetric("VIEW DISTANCE", `${visibility} (${chunks})`, "🔭", 345);
    drawMetric("BAROMETER", `${pressure} SEA LEVEL`, "🧭", 480);
    drawMetric("WIND HEADING", `${windSpeed} @ ${windDeg}`, "💨", 615);
}

// ----------------------------------------------------
// TAB 3: EXTENDED FORECAST
// ----------------------------------------------------
function renderExtendedTab(ctx, isRightPage, forecastData) {
    drawParchmentBackground(ctx);
    const title = isRightPage ? "WEEK HIGHLIGHTS" : "EXTENDED DAYS";
    const subtitle = isRightPage ? "WEATHER TRENDS" : "OUTLOOK";
    drawPageHeader(ctx, title, subtitle);

    if (!isRightPage) {
        // Left page: Next 3 days detailed list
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
        // Right page: Weekly Highlights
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
// TAB 4: ATMOSPHERE & CELESTIAL
// ----------------------------------------------------
function renderDetailsTab(ctx, isRightPage, weatherData) {
    drawParchmentBackground(ctx);
    if (!isRightPage) {
        drawPageHeader(ctx, "ATMOSPHERE", "DEEP METRICS");

        const temp = weatherData?.main?.temp ? Math.round(weatherData.main.temp) + "°C" : "30°C";
        const feels = weatherData?.main?.feels_like ? Math.round(weatherData.main.feels_like) + "°C" : "32°C";
        const humidity = weatherData?.main?.humidity ? weatherData.main.humidity + "%" : "58%";
        const wind = weatherData?.wind?.speed ? weatherData.wind.speed + " m/s" : "3.9 m/s";
        const pressure = weatherData?.main?.pressure ? weatherData.main.pressure + " hPa" : "1012 hPa";

        const drawRow = (label, val, y) => {
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(80, y, 520, 85);
            ctx.strokeStyle = '#b39b76';
            ctx.lineWidth = 6;
            ctx.strokeRect(80, y, 520, 85);

            ctx.textAlign = 'left';
            ctx.fillStyle = '#1f1610';
            ctx.font = 'bold 28px "Minecraft"';
            ctx.fillText(label, 110, y + 26);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#6b4f2c';
            ctx.fillText(val, 570, y + 26);
        };

        drawRow("TEMPERATURE", temp, 210);
        drawRow("FEELS LIKE", feels, 315);
        drawRow("HUMIDITY", humidity, 420);
        drawRow("WIND SPEED", wind, 525);
        drawRow("AIR PRESSURE", pressure, 630);
    } else {
        drawPageHeader(ctx, "CELESTIAL", "SUN & MOON PHASES");

        let sunriseStr = "06:18 AM";
        let sunsetStr = "06:24 PM";
        if (weatherData?.sys?.sunrise && weatherData?.sys?.sunset) {
            sunriseStr = new Date(weatherData.sys.sunrise * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            sunsetStr = new Date(weatherData.sys.sunset * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }

        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(80, 210, 520, 480);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 6;
        ctx.strokeRect(80, 210, 520, 480);

        ctx.textAlign = 'center';
        ctx.font = '72px "Minecraft"';
        ctx.fillText("☀️", 220, 260);
        ctx.fillText("🌙", 460, 260);

        ctx.font = 'bold 30px "Minecraft"';
        ctx.fillStyle = '#1f1610';
        ctx.fillText("SUNRISE", 220, 360);
        ctx.fillText("SUNSET", 460, 360);

        ctx.font = '28px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText(sunriseStr, 220, 405);
        ctx.fillText(sunsetStr, 460, 405);

        ctx.fillStyle = '#b39b76';
        ctx.fillRect(110, 465, 460, 4);

        ctx.textAlign = 'left';
        ctx.font = 'bold 30px "Minecraft"';
        ctx.fillStyle = '#1f1610';
        ctx.fillText("ASTRONOMICAL STATUS", 110, 500);

        ctx.font = '26px "Minecraft"';
        ctx.fillStyle = '#6b4f2c';
        ctx.fillText("🌙 MOON: SYNCED TO REAL SKY", 110, 555);
        ctx.fillText("⏱️ CLOCK: REAL WORLD TIME", 110, 605);
    }
}

// ----------------------------------------------------
// TAB 5: LOCATION / WORLD SELECTOR
// ----------------------------------------------------
function renderLocationTabLeft(ctx, weatherData) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "WORLD SELECTOR", "SAVED REALMS");

    const currentCity = weatherData?.name?.toUpperCase() || "MUMBAI";

    ctx.fillStyle = 'rgba(43, 122, 62, 0.15)';
    ctx.fillRect(80, 200, 520, 110);
    ctx.strokeStyle = '#2b7a3e';
    ctx.lineWidth = 6;
    ctx.strokeRect(80, 200, 520, 110);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#2b7a3e';
    ctx.font = 'bold 28px "Minecraft"';
    ctx.fillText("CURRENT LOADED WORLD:", 110, 220);
    ctx.fillStyle = '#1f1610';
    ctx.font = 'bold 38px "Minecraft"';
    ctx.fillText(`${currentCity} 📍`, 110, 260);

    // Preset world slots
    const presets = [
        { name: "LONDON", country: "GB", icon: "🇬🇧" },
        { name: "NEW YORK", country: "US", icon: "🇺🇸" },
        { name: "TOKYO", country: "JP", icon: "🇯🇵" },
        { name: "MUMBAI", country: "IN", icon: "🇮🇳" }
    ];

    const yOffsets = [340, 440, 540, 640];
    presets.forEach((p, i) => {
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(80, yOffsets[i], 520, 80);
        ctx.strokeStyle = '#b39b76';
        ctx.lineWidth = 4;
        ctx.strokeRect(80, yOffsets[i], 520, 80);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#1f1610';
        ctx.font = 'bold 32px "Minecraft"';
        ctx.fillText(`${p.icon}  ${p.name}`, 110, yOffsets[i] + 24);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#6b4f2c';
        ctx.font = '26px "Minecraft"';
        ctx.fillText(p.country, 570, yOffsets[i] + 26);
    });
}

function renderLocationTabRight(ctx) {
    drawParchmentBackground(ctx);
    drawPageHeader(ctx, "SEARCH WORLD", "TRAVEL TO NEW BIOME");

    // Search bar visual
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    ctx.fillRect(80, 210, 520, 110);
    ctx.strokeStyle = '#8e6c43';
    ctx.lineWidth = 6;
    ctx.strokeRect(80, 210, 520, 110);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#6b4f2c';
    ctx.font = 'bold 32px "Minecraft"';
    ctx.fillText("🔍 [ SEARCH WORLD ]", 340, 235);
    ctx.font = '24px "Minecraft"';
    ctx.fillText("TYPE IN CITY SEARCH BAR", 340, 280);

    // Instruction Box
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(80, 360, 520, 360);
    ctx.strokeStyle = '#b39b76';
    ctx.lineWidth = 6;
    ctx.strokeRect(80, 360, 520, 360);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1f1610';
    ctx.font = 'bold 30px "Minecraft"';
    ctx.fillText("HOW TO TELEPORT:", 110, 395);

    ctx.font = '26px "Minecraft"';
    ctx.fillStyle = '#6b4f2c';
    ctx.fillText("1. USE HUD SEARCH BOX AT TOP", 110, 460);
    ctx.fillText("2. AUTOCOMPLETE SUGGESTS CITIES", 110, 520);
    ctx.fillText("3. PRESS ENTER TO FETCH WEATHER", 110, 580);
    ctx.fillText("4. 3D BOOK & WORLD AUTO-SYNC", 110, 640);
}

// Central Book Rendering Dispatcher
export function renderCurrentTabPages() {
    if (!leftPageCtx || !rightPageCtx || !leftPageTex || !rightPageTex) return;

    switch (activeTabIndex) {
        case 0: // Current Weather & 5-Day Forecast
            renderWeatherTabLeft(leftPageCtx, cachedWeatherData);
            renderWeatherTabRight(rightPageCtx, cachedForecastData);
            break;
        case 1: // Hourly Timeline
            renderHourlyTab(leftPageCtx, false, cachedForecastData);
            renderHourlyTab(rightPageCtx, true, cachedForecastData);
            break;
        case 2: // Radar / Map
            renderMapTabLeft(leftPageCtx, cachedWeatherData);
            renderMapTabRight(rightPageCtx, cachedWeatherData);
            break;
        case 3: // Extended Forecast
            renderExtendedTab(leftPageCtx, false, cachedForecastData);
            renderExtendedTab(rightPageCtx, true, cachedForecastData);
            break;
        case 4: // Details & Atmosphere
            renderDetailsTab(leftPageCtx, false, cachedWeatherData);
            renderDetailsTab(rightPageCtx, true, cachedWeatherData);
            break;
        case 5: // Location Selector & Search
            renderLocationTabLeft(leftPageCtx, cachedWeatherData);
            renderLocationTabRight(rightPageCtx);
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
    const intersects = raycaster.intersectObjects(tabs, true);

    if (intersects.length > 0) {
        let hitObj = intersects[0].object;
        while (hitObj && !tabs.includes(hitObj)) {
            hitObj = hitObj.parent;
        }
        if (hitObj) {
            const index = tabs.indexOf(hitObj);
            if (index !== -1) {
                setActiveTab(index);
            }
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
