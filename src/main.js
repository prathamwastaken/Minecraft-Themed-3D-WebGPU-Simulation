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


async function fetchWeather(city) {
    try {

        const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${cityInput.value}&appid=${API_KEY}&units=metric`);

        if (!response.ok) {
            throw new Error(`Couldnt find the city: ${cityInput}`);
        }

        const weatherData = await response.json();
        console.log(weatherData);

        cityName.textContent = weatherData.name;
        temp.textContent = `${Math.round(weatherData.main.temp)}°C`;
        condition.textContent = weatherData.weather[0].description;
        humidity.textContent = `${weatherData.main.humidity}%`;
        wind.textContent = `${weatherData.wind.speed}m/s`;

        const utcTime = Date.now() + (new Date().getTimezoneOffset() * 60000)

        const cityTime = new Date(utcTime + weatherData.timezone * 1000);

        localTime.textContent = cityTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });


    } catch (error) {
        console.error(error);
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
};

getWeather();


