import { setClockTimeTo, setWeatherCondition } from "./scene";
import { setMoonPhaseForDate } from "./celestial";
import { updateLeftPageWeather, updateRightPageForecast } from "./book";
import { toggleBookMenu } from "./hands.js";

export function initWeatherApp() {
    getWeather();
    getUserLocation();
}

const API_KEY = 'fdc96a2084d5c9e1824631677d38132b';

const cityInput = document.getElementById('city-input');
const searchBtn = document.getElementById('search-btn');
const weatherCard = document.querySelector('.weather-card');
const cityName = document.getElementById('city-name');
const localTime = document.getElementById('local-time');
const temp = document.getElementById('temp');
const condition = document.getElementById('condition');
const humidity = document.getElementById('humidity');
const wind = document.getElementById('wind');
const suggestionsList = document.getElementById('suggestions-list');
let debounceTimer;


const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWeather(city) {
    try {


        if (city.trim().length === 0) {
            cityName.textContent = `Please Enter The City Name`;
            searchBtn.textContent = "Try Again";
            temp.textContent = "-";
            condition.textContent = "-";
            humidity.textContent = "-";
            wind.textContent = "-";
            localTime.textContent = "--:--";

            await sleep(500);

            searchBtn.textContent = "Search";
            return;
        }

        searchBtn.textContent = "Loading...";
        cityName.textContent = "Loading world...";
        temp.textContent = "Cooking...";
        condition.textContent = "Loading biome...";
        humidity.textContent = "-";
        wind.textContent = "-";
        localTime.textContent = "--:--";

        await sleep(1200);

        const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=metric`);

        if (!response.ok) {
            throw new Error(`Couldnt find the city: ${city}`);
        }

        const weatherData = await response.json();
        console.log(weatherData);
        updateLeftPageWeather(weatherData);

        try {
            const forecastResponse = await fetch(`https://api.openweathermap.org/data/2.5/forecast?q=${city}&appid=${API_KEY}&units=metric`);
            if (forecastResponse.ok) {
                const forecastData = await forecastResponse.json();
                updateRightPageForecast(forecastData);
            }
        } catch (err) {
            console.warn("Could not fetch forecast data:", err);
        }

        cityName.textContent = weatherData.name;
        temp.textContent = `${Math.round(weatherData.main.temp)}°C`;
        condition.textContent = weatherData.weather[0].description;
        humidity.textContent = `${weatherData.main.humidity}%`;
        wind.textContent = `${weatherData.wind.speed}m/s`;

        const utcTime = Date.now() + (new Date().getTimezoneOffset() * 60000)

        const cityTime = new Date(utcTime + weatherData.timezone * 1000);
        // ⏰ Tell the 3D Clock to spin to this city's exact local time!
        setClockTimeTo(cityTime.getHours(), cityTime.getMinutes());
        // 🌙 Sync Moon Phase to this city's local date!
        setMoonPhaseForDate(cityTime);
        window.dispatchEvent(new CustomEvent('mc-city-time-updated', { detail: { cityTime } }));

        // 🌧️ Trigger 3D Minecraft Weather FX (Rain, Thunderstorm, Snow, Overcast, Clear)
        const weatherMain = weatherData.weather && weatherData.weather[0] ? weatherData.weather[0].main : 'Clear';
        setWeatherCondition(weatherMain);
        window.dispatchEvent(new CustomEvent('mc-weather-update', { detail: { main: weatherMain, description: weatherData.weather[0].description } }));

        localTime.textContent = cityTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        searchBtn.textContent = "Search";




    } catch (error) {
        console.error(error);

        cityName.textContent = "Unknown World!";
        searchBtn.textContent = "Search";
        temp.textContent = "-";
        condition.textContent = "Error!";
        humidity.textContent = "-";
        wind.textContent = "-";
        localTime.textContent = "--:--";
    }
}


async function fetchWeatherByCoords(lat, lon) {
    try {
        searchBtn.textContent = "Loading...";
        cityName.textContent = "Locating world...";


        const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`);
        const weatherData = await response.json();
        updateLeftPageWeather(weatherData);

        try {
            const forecastResponse = await fetch(`https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`);
            if (forecastResponse.ok) {
                const forecastData = await forecastResponse.json();
                updateRightPageForecast(forecastData);
            }
        } catch (err) {
            console.warn("Could not fetch forecast data:", err);
        }


        cityName.textContent = weatherData.name;
        temp.textContent = `${Math.round(weatherData.main.temp)}°C`;
        condition.textContent = weatherData.weather[0].description;
        humidity.textContent = `${weatherData.main.humidity}%`;
        wind.textContent = `${weatherData.wind.speed}m/s`;

        const utcTime = Date.now() + (new Date().getTimezoneOffset() * 60000);
        const cityTime = new Date(utcTime + weatherData.timezone * 1000);

        // ⏰ Tell the 3D Clock to spin to this city's exact local time!
        setClockTimeTo(cityTime.getHours(), cityTime.getMinutes());
        // 🌙 Sync Moon Phase to this city's local date!
        setMoonPhaseForDate(cityTime);
        window.dispatchEvent(new CustomEvent('mc-city-time-updated', { detail: { cityTime } }));

        // 🌧️ Trigger 3D Minecraft Weather FX (Rain, Thunderstorm, Snow, Overcast, Clear)
        const weatherMain = weatherData.weather && weatherData.weather[0] ? weatherData.weather[0].main : 'Clear';
        setWeatherCondition(weatherMain);
        window.dispatchEvent(new CustomEvent('mc-weather-update', { detail: { main: weatherMain, description: weatherData.weather[0].description } }));

        localTime.textContent = cityTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        searchBtn.textContent = "Search";

    } catch (error) {
        console.error("Coords weather fetch failed:", error);
        fetchWeather("Mumbai");
    }
}


async function fetchSuggestions(query) {
    if (query.trim().length < 2) {
        suggestionsList.innerHTML = '';
        suggestionsList.style.display = 'none';
        return;
    }

    try {
        const response = await fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${query}&limit=5&appid=${API_KEY}`);

        const cities = await response.json();
        suggestionsList.innerHTML = '';

        if (cities.length === 0) {
            suggestionsList.style.display = 'none';
            return;
        }


        suggestionsList.style.display = 'block';

        cities.forEach(city => {
            const li = document.createElement('li');
            const state = city.state ? `, ${city.state}` : '';
            li.textContent = `${city.name}${state}, ${city.country}`;

            li.addEventListener('click', () => {
                cityInput.value = city.name;
                suggestionsList.innerHTML = '';
                suggestionsList.style.display = 'none';
                fetchWeather(city.name);
            });
            suggestionsList.appendChild(li);
        });
    } catch (error) {
        console.error("Failed to load suggestions:", error);
    }
}

function getUserLocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const latitude = position.coords.latitude;
                const longitude = position.coords.longitude;
                await fetchWeatherByCoords(latitude, longitude);
                // Open book automatically after loading local weather
                toggleBookMenu();
            },
            (error) => {
                cityName.textContent = `Location access denied, Loading default world`;
                fetchWeather("Mumbai");
                // User denied permission, open the book for manual search
                toggleBookMenu();
            }
        );
    } else {
        fetchWeather("Mumbai");
        toggleBookMenu();
    }
}

function getWeather() {
    searchBtn.addEventListener('click', () => {
        fetchWeather(cityInput.value);
    });

    cityInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            fetchWeather(cityInput.value);
        }
    })

    cityInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            fetchSuggestions(e.target.value);
        }, 300);
    });


    document.addEventListener('click', (e) => {
        if (!e.target.closest('.input-wrapper')) {
            suggestionsList.style.display = 'none';
        }
    });

};

// 📖 Called from the 3D Book Search Overlay (Location Tab)
export async function fetchWeatherFromBook(city) {
    // Also sync the main search bar
    if (cityInput) cityInput.value = city;
    // Reuse the existing fetchWeather logic
    await fetchWeather(city);
}