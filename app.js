/**
 * SkyCast - Weather Dashboard Logic
 * Integrates with Open-Meteo APIs (Geocoding and Weather Forecast)
 * and OpenStreetMap Nominatim for Reverse Geocoding.
 */
// WMO Weather Codes mapping
const WMO_MAP = {
    0: { label: 'Clear Sky', icon: isDay => isDay ? 'sun' : 'moon', class: isDay => isDay ? 'weather-clear-day' : 'weather-clear-night' },
    1: { label: 'Mainly Clear', icon: isDay => isDay ? 'cloud-sun' : 'cloud-moon', class: isDay => isDay ? 'weather-clear-day' : 'weather-clear-night' },
    2: { label: 'Partly Cloudy', icon: isDay => isDay ? 'cloud-sun' : 'cloud-moon', class: 'weather-cloudy' },
    3: { label: 'Overcast', icon: () => 'cloud', class: 'weather-cloudy' },
    45: { label: 'Foggy', icon: () => 'cloud-fog', class: 'weather-cloudy' },
    48: { label: 'Depositing Rime Fog', icon: () => 'cloud-fog', class: 'weather-cloudy' },
    51: { label: 'Light Drizzle', icon: () => 'cloud-drizzle', class: 'weather-rainy' },
    53: { label: 'Moderate Drizzle', icon: () => 'cloud-drizzle', class: 'weather-rainy' },
    55: { label: 'Dense Drizzle', icon: () => 'cloud-drizzle', class: 'weather-rainy' },
    56: { label: 'Light Freezing Drizzle', icon: () => 'cloud-snow', class: 'weather-snowy' },
    57: { label: 'Dense Freezing Drizzle', icon: () => 'cloud-snow', class: 'weather-snowy' },
    61: { label: 'Slight Rain', icon: () => 'cloud-rain', class: 'weather-rainy' },
    63: { label: 'Moderate Rain', icon: () => 'cloud-rain', class: 'weather-rainy' },
    65: { label: 'Heavy Rain', icon: () => 'cloud-rain', class: 'weather-rainy' },
    66: { label: 'Light Freezing Rain', icon: () => 'cloud-snow', class: 'weather-snowy' },
    67: { label: 'Heavy Freezing Rain', icon: () => 'cloud-snow', class: 'weather-snowy' },
    71: { label: 'Slight Snowfall', icon: () => 'snowflake', class: 'weather-snowy' },
    73: { label: 'Moderate Snowfall', icon: () => 'snowflake', class: 'weather-snowy' },
    75: { label: 'Heavy Snowfall', icon: () => 'snowflake', class: 'weather-snowy' },
    77: { label: 'Snow Grains', icon: () => 'snowflake', class: 'weather-snowy' },
    80: { label: 'Slight Rain Showers', icon: () => 'cloud-drizzle', class: 'weather-rainy' },
    81: { label: 'Moderate Rain Showers', icon: () => 'cloud-rain', class: 'weather-rainy' },
    82: { label: 'Violent Rain Showers', icon: () => 'cloud-rain', class: 'weather-rainy' },
    85: { label: 'Slight Snow Showers', icon: () => 'cloud-snow', class: 'weather-snowy' },
    86: { label: 'Heavy Snow Showers', icon: () => 'cloud-snow', class: 'weather-snowy' },
    95: { label: 'Thunderstorm', icon: () => 'cloud-lightning', class: 'weather-stormy' },
    96: { label: 'Thunderstorm with Hail', icon: () => 'cloud-lightning', class: 'weather-stormy' },
    99: { label: 'Thunderstorm with Heavy Hail', icon: () => 'cloud-lightning', class: 'weather-stormy' },
};
// State Variables
let activeCoordinates = { lat: 12.9716, lon: 77.5946 }; // Default Bengaluru, Karnataka, India
let activeLocationName = "Bengaluru";
let activeCountryName = "India";
let debounceTimeout = null;
// DOM Elements
const citySearchInput = document.getElementById('city-search');
const suggestionsDropdown = document.getElementById('suggestions-dropdown');
const geoBtn = document.getElementById('geo-btn');
const toastNotification = document.getElementById('toast-notification');
const toastMessage = document.getElementById('toast-message');
const toastCloseBtn = document.getElementById('toast-close-btn');
// Start up functions
window.addEventListener('DOMContentLoaded', () => {
    // Attempt Geolocation first, else load default
    getUserLocation();
    
    // Set up Time clock update
    updateTimeClock();
    setInterval(updateTimeClock, 60000);
    
    // Wire up events
    citySearchInput.addEventListener('input', handleSearchInput);
    citySearchInput.addEventListener('focus', handleSearchFocus);
    document.addEventListener('click', handleOutsideClick);
    geoBtn.addEventListener('click', () => {
        clearPinActiveStates();
        getUserLocation();
    });
    toastCloseBtn.addEventListener('click', hideToast);
    // Wire up quick pin buttons
    const pinButtons = document.querySelectorAll('.pin-btn');
    pinButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            // Set active states on buttons
            pinButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const lat = parseFloat(btn.dataset.lat);
            const lon = parseFloat(btn.dataset.lon);
            activeCoordinates = { lat, lon };
            activeLocationName = btn.dataset.city;
            activeCountryName = btn.dataset.country;
            
            citySearchInput.value = `${activeLocationName}, ${activeCountryName}`;
            fetchWeatherData();
        });
    });
});
function clearPinActiveStates() {
    document.querySelectorAll('.pin-btn').forEach(btn => btn.classList.remove('active'));
}
function handleSearchFocus() {
    const query = citySearchInput.value.trim();
    if (query.length >= 2) {
        // Trigger autocomplete list update
        handleSearchInput({ target: citySearchInput });
    } else {
        renderGpsOptionOnly();
    }
}
function renderGpsOptionOnly() {
    suggestionsDropdown.innerHTML = '';
    
    const div = document.createElement('div');
    div.className = 'suggestion-item gps-option';
    div.innerHTML = `
        <i data-lucide="crosshair"></i>
        <span><strong>Use Current Location</strong> (Detect via GPS)</span>
    `;
    
    div.addEventListener('click', () => {
        clearPinActiveStates();
        getUserLocation();
        suggestionsDropdown.classList.add('hidden');
    });
    
    suggestionsDropdown.appendChild(div);
    lucide.createIcons();
    suggestionsDropdown.classList.remove('hidden');
}
// Real-time local date and time update
function updateTimeClock() {
    const now = new Date();
    const timeOptions = { hour: '2-digit', minute: '2-digit', hour12: true };
    const dateOptions = { weekday: 'short', month: 'short', day: 'numeric' };
    
    document.getElementById('current-time').textContent = now.toLocaleTimeString([], timeOptions);
    document.getElementById('current-date').textContent = now.toLocaleDateString([], dateOptions);
}
// ----------------------------------------------------
// Search Suggestion logic
// ----------------------------------------------------
function handleSearchInput(e) {
    const query = e.target.value.trim();
    clearTimeout(debounceTimeout);
    
    if (query.length < 2) {
        suggestionsDropdown.classList.add('hidden');
        return;
    }
    
    debounceTimeout = setTimeout(async () => {
        try {
            // Using OpenStreetMap Nominatim API to fetch very specific local place coordinates (neighborhoods, villages, etc.)
            const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5&addressdetails=1&accept-language=en`);
            if (!res.ok) throw new Error('Geocoding error');
            const results = await res.json();
            
            if (results && results.length > 0) {
                renderSuggestions(results);
            } else {
                suggestionsDropdown.classList.add('hidden');
            }
        } catch (err) {
            console.error('Error fetching suggestions:', err);
        }
    }, 400); // 400ms debounce to comply with OSM Nominatim's usage policy (max 1 req/sec is good practice)
}
function renderSuggestions(results) {
    suggestionsDropdown.innerHTML = '';
    
    // Add "Use Current Location" option on top of suggestions list
    const gpsDiv = document.createElement('div');
    gpsDiv.className = 'suggestion-item gps-option';
    gpsDiv.innerHTML = `
        <i data-lucide="crosshair"></i>
        <span><strong>Use Current Location</strong> (Detect via GPS)</span>
    `;
    gpsDiv.addEventListener('click', () => {
        clearPinActiveStates();
        getUserLocation();
        suggestionsDropdown.classList.add('hidden');
    });
    suggestionsDropdown.appendChild(gpsDiv);
    results.forEach(place => {
        const div = document.createElement('div');
        div.className = 'suggestion-item';
        
        const lat = parseFloat(place.lat);
        const lon = parseFloat(place.lon);
        
        // Parse the OSM display name to present local details nicely
        const parts = place.display_name.split(',');
        const mainName = parts[0].trim();
        // Take a couple of upper administrative levels (e.g. city, district, state) for detail
        const secondaryDetails = parts.slice(1, 4).map(p => p.trim()).join(', ');
        
        const address = place.address || {};
        const countryText = address.country || '';
        const countryCode = address.country_code || '';
        
        div.innerHTML = `
            <i data-lucide="map-pin"></i>
            <span><strong>${mainName}</strong>, ${secondaryDetails}</span>
            <span class="country-code">${countryCode ? countryCode.toUpperCase() : ''}</span>
        `;
        
        div.addEventListener('click', () => {
            clearPinActiveStates();
            activeCoordinates = { lat, lon };
            activeLocationName = mainName;
            
            // Format nice subtitle country/state text
            const state = address.state ? address.state : '';
            const district = address.state_district || address.county || '';
            const labelParts = [];
            if (district) labelParts.push(district);
            if (state) labelParts.push(state);
            if (countryText) labelParts.push(countryText);
            
            activeCountryName = labelParts.join(', ');
            
            citySearchInput.value = `${mainName}, ${countryText || secondaryDetails}`;
            suggestionsDropdown.classList.add('hidden');
            fetchWeatherData();
        });
        
        suggestionsDropdown.appendChild(div);
    });
    
    lucide.createIcons();
    suggestionsDropdown.classList.remove('hidden');
}
function handleOutsideClick(e) {
    if (!citySearchInput.contains(e.target) && !suggestionsDropdown.contains(e.target)) {
        suggestionsDropdown.classList.add('hidden');
    }
}
// ----------------------------------------------------
// Geolocation fetch logic
// ----------------------------------------------------
function getUserLocation() {
    if (!navigator.geolocation) {
        showToast("Geolocation is not supported by your browser");
        fetchWeatherData(); // Fallback to default
        return;
    }
    
    // Show temporary badge state
    document.getElementById('location-name').textContent = "Detecting location...";
    
    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;
            activeCoordinates = { lat, lon };
            
            // Try to reverse geocode using OSM Nominatim API to get location name
            try {
                const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=en`);
                if (res.ok) {
                    const data = await res.json();
                    const address = data.address;
                    activeLocationName = address.city || address.town || address.village || address.suburb || "My Location";
                    activeCountryName = address.country || "";
                } else {
                    activeLocationName = "My Location";
                    activeCountryName = "";
                }
            } catch (err) {
                console.error("OSM Geocoding Error:", err);
                activeLocationName = "My Location";
                activeCountryName = "";
            }
            
            citySearchInput.value = activeCountryName ? `${activeLocationName}, ${activeCountryName}` : activeLocationName;
            fetchWeatherData();
        },
        (error) => {
            console.warn("Geolocation access error:", error);
            showToast("Could not access location. Loading default (Bengaluru).");
            // Set to default Bengaluru values
            activeCoordinates = { lat: 12.9716, lon: 77.5946 };
            activeLocationName = "Bengaluru";
            activeCountryName = "India";
            fetchWeatherData();
        },
        { timeout: 7000 }
    );
}
// ----------------------------------------------------
// Main Weather Fetch Logic
// ----------------------------------------------------
async function fetchWeatherData() {
    showSkeletons();
    
    const { lat, lon } = activeCoordinates;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max&timezone=auto`;
    
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error("Failed to fetch weather data");
        const data = await res.json();
        
        renderWeather(data);
    } catch (err) {
        console.error("Error loading weather data:", err);
        showToast("Error retrieving weather forecast. Please check your network.");
        hideSkeletons();
    }
}
// ----------------------------------------------------
// Rendering Functions
// ----------------------------------------------------
function renderWeather(data) {
    const current = data.current;
    const daily = data.daily;
    const hourly = data.hourly;
    
    // 1. Resolve Weather Config
    const wCode = current.weather_code;
    const isDay = current.is_day === 1;
    const config = resolveWeatherConfig(wCode, isDay);
    
    // 2. Set dynamic theme class on body
    setThemeClass(config.class);
    
    // 3. Render Current Weather Card
    document.getElementById('location-name').textContent = activeLocationName;
    document.getElementById('location-country').textContent = activeCountryName || 'Coordinates: ' + activeCoordinates.lat.toFixed(2) + ', ' + activeCoordinates.lon.toFixed(2);
    document.getElementById('weather-badge').textContent = isDay ? 'Daytime' : 'Nighttime';
    document.getElementById('current-temp').textContent = Math.round(current.temperature_2m);
    document.getElementById('weather-desc').textContent = config.label;
    document.getElementById('temp-high').textContent = Math.round(daily.temperature_2m_max[0]);
    document.getElementById('temp-low').textContent = Math.round(daily.temperature_2m_min[0]);
    
    const iconContainer = document.getElementById('weather-icon-large');
    iconContainer.innerHTML = `<i data-lucide="${config.icon}" class="huge-icon"></i>`;
    
    // 4. Render Weather Details Metrics
    document.getElementById('metric-feels-like').textContent = Math.round(current.apparent_temperature);
    document.getElementById('metric-humidity').textContent = current.relative_humidity_2m;
    document.getElementById('metric-wind-speed').textContent = Math.round(current.wind_speed_10m);
    
    // Rotate wind arrow according to wind direction degrees
    const windDirText = getWindDirectionText(current.wind_direction_10m);
    const windFooter = document.getElementById('metric-wind-dir');
    windFooter.innerHTML = `<i data-lucide="navigation" class="wind-direction-arrow" style="transform: rotate(${current.wind_direction_10m}deg);"></i> ${windDirText} (${current.wind_direction_10m}°)`;
    
    // UV index logic
    const uvIndex = Math.round(daily.uv_index_max[0]);
    document.getElementById('metric-uv-index').textContent = uvIndex;
    document.getElementById('uv-desc').textContent = getUvDescription(uvIndex);
    
    // Humidity description
    document.getElementById('humidity-desc').textContent = getHumidityDescription(current.relative_humidity_2m);
    
    // Pressure
    document.getElementById('metric-pressure').textContent = Math.round(current.pressure_msl);
    
    // Sun schedules (ISO time strings formatted to local clock format)
    const formatSunTime = (isoString) => {
        if (!isoString) return '--:--';
        const dateObj = new Date(isoString);
        return dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    };
    document.getElementById('sunrise-time').textContent = formatSunTime(daily.sunrise[0]);
    document.getElementById('sunset-time').textContent = formatSunTime(daily.sunset[0]);
    
    // 5. Render Hourly Forecast (Next 24 Hours)
    renderHourlyForecast(hourly);
    
    // 6. Render 7-Day Forecast
    renderWeeklyForecast(daily);
    
    // Rebuild Lucide SVGs for new dynamic icons
    lucide.createIcons();
}
function resolveWeatherConfig(code, isDay) {
    const entry = WMO_MAP[code] || { label: 'Unspecified Code', icon: () => 'help-circle', class: 'weather-cloudy' };
    
    return {
        label: entry.label,
        icon: typeof entry.icon === 'function' ? entry.icon(isDay) : entry.icon,
        class: typeof entry.class === 'function' ? entry.class(isDay) : entry.class
    };
}
function setThemeClass(themeClass) {
    const body = document.body;
    // Clear other weather classes
    body.className = '';
    body.classList.add(themeClass);
}
// ----------------------------------------------------
// Sub-Renderers & Helpers
// ----------------------------------------------------
function renderHourlyForecast(hourly) {
    const hourlyList = document.getElementById('hourly-list');
    hourlyList.innerHTML = '';
    
    // Find current hour index to start displaying upcoming hours
    const currentHour = new Date().getHours();
    
    // We render the next 24 data points starting from the current hour index
    // Or index 0 if timezone issues cause mismatch
    let startIndex = 0;
    const nowISO = new Date().toISOString().substring(0, 13); // Format: "2026-07-09T16"
    
    for (let i = 0; i < hourly.time.length; i++) {
        if (hourly.time[i].startsWith(nowISO)) {
            startIndex = i;
            break;
        }
    }
    
    for (let i = startIndex; i < startIndex + 24; i++) {
        if (i >= hourly.time.length) break;
        
        const hourTime = new Date(hourly.time[i]);
        const hourLabel = i === startIndex ? 'Now' : hourTime.toLocaleTimeString([], { hour: 'numeric', hour12: true });
        
        const temp = Math.round(hourly.temperature_2m[i]);
        const weatherCode = hourly.weather_code[i];
        
        // Assume day or night for hourly mapping:
        // simple rule: hours 6 to 18 are day
        const hVal = hourTime.getHours();
        const isHourlyDay = hVal >= 6 && hVal < 19;
        const config = resolveWeatherConfig(weatherCode, isHourlyDay);
        
        const div = document.createElement('div');
        div.className = `hourly-col ${i === startIndex ? 'active' : ''}`;
        div.innerHTML = `
            <span class="time">${hourLabel}</span>
            <i data-lucide="${config.icon}"></i>
            <span class="temp">${temp}°</span>
        `;
        
        hourlyList.appendChild(div);
    }
}
function renderWeeklyForecast(daily) {
    const list = document.getElementById('forecast-7day-list');
    list.innerHTML = '';
    
    for (let i = 0; i < daily.time.length; i++) {
        const date = new Date(daily.time[i] + 'T00:00:00'); // append time to avoid timezone offset issue
        
        let dayName = date.toLocaleDateString([], { weekday: 'short' });
        if (i === 0) dayName = 'Today';
        
        const wCode = daily.weather_code[i];
        const config = resolveWeatherConfig(wCode, true); // default day icon for daily lists
        
        const maxTemp = Math.round(daily.temperature_2m_max[i]);
        const minTemp = Math.round(daily.temperature_2m_min[i]);
        
        const row = document.createElement('div');
        row.className = 'forecast-row';
        row.innerHTML = `
            <span class="day">${dayName}</span>
            <i data-lucide="${config.icon}"></i>
            <span class="condition-desc">${config.label}</span>
            <div class="temp-bar-container">
                <span class="max-temp">${maxTemp}°</span>
                <span class="min-temp">${minTemp}°</span>
            </div>
        `;
        
        list.appendChild(row);
    }
}
// Wind direction text mapper
function getWindDirectionText(degree) {
    const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const index = Math.round(((degree % 360) / 22.5)) % 16;
    return directions[index];
}
// UV text helper
function getUvDescription(uvIndex) {
    if (uvIndex <= 2) return 'Low danger.';
    if (uvIndex <= 5) return 'Moderate danger.';
    if (uvIndex <= 7) return 'High danger.';
    if (uvIndex <= 10) return 'Very high danger.';
    return 'Extreme danger!';
}
// Humidity text helper
function getHumidityDescription(humidity) {
    if (humidity < 30) return 'Dry air, comfortable.';
    if (humidity <= 60) return 'Optimal moisture level.';
    if (humidity <= 80) return 'Sticky, moderate humidity.';
    return 'Highly humid air.';
}
// ----------------------------------------------------
// UI Skeleton Management
// ----------------------------------------------------
function showSkeletons() {
    // 7 day skeleton placeholder
    const forecastList = document.getElementById('forecast-7day-list');
    forecastList.innerHTML = `
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
    `;
    
    // Hourly skeleton placeholder
    const hourlyList = document.getElementById('hourly-list');
    hourlyList.innerHTML = `
        <div class="skeleton-col"></div>
        <div class="skeleton-col"></div>
        <div class="skeleton-col"></div>
        <div class="skeleton-col"></div>
        <div class="skeleton-col"></div>
        <div class="skeleton-col"></div>
    `;
}
function hideSkeletons() {
    // Clear placeholders if error occurs
    document.getElementById('forecast-7day-list').innerHTML = '<div class="subtext">Could not load forecast data.</div>';
    document.getElementById('hourly-list').innerHTML = '<div class="subtext">Could not load hourly data.</div>';
}
// ----------------------------------------------------
// Toast Notification system
// ----------------------------------------------------
function showToast(msg) {
    toastMessage.textContent = msg;
    toastNotification.classList.remove('hidden');
    
    // Auto hide after 5 seconds
    setTimeout(hideToast, 5000);
}
function hideToast() {
    toastNotification.classList.add('hidden');
}

