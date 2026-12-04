// DOM references and saved preferences
const form = document.getElementById("searchForm");
const input = document.getElementById("cityInput");
const searchButton = document.getElementById("searchButton");
const unitButton = document.getElementById("unitButton");
const messages = document.getElementById("messages");
const choices = document.getElementById("cityChoices");
const display = document.getElementById("weatherDisplay");
const recentContainer = document.getElementById("recentCities");

let unit = localStorage.getItem("weatherUnit") || "celsius";
let recentCities = JSON.parse(localStorage.getItem("recentCities") || "[]");
let selectedCity = null;

// Weather code descriptions and emoji (WMO codes)
const weatherMap = {
  0: ["صاف", "☀️"], 1: ["کمی ابری", "🌤️"], 2: ["کمی ابری", "⛅"],
  3: ["ابری", "☁️"], 45: ["مه", "🌫️"], 48: ["مه", "🌫️"],
  51: ["نم‌نم باران", "🌦️"], 53: ["نم‌نم باران", "🌦️"], 55: ["نم‌نم باران", "🌦️"],
  56: ["نم‌نم باران", "🌦️"], 57: ["نم‌نم باران", "🌦️"],
  61: ["باران", "🌧️"], 63: ["باران", "🌧️"], 65: ["باران", "🌧️"],
  66: ["باران", "🌧️"], 67: ["باران", "🌧️"],
  71: ["برف", "🌨️"], 73: ["برف", "🌨️"], 75: ["برف", "❄️"], 77: ["برف", "❄️"],
  80: ["رگبار باران", "🌦️"], 81: ["رگبار باران", "🌧️"], 82: ["رگبار باران", "⛈️"],
  85: ["رگبار برف", "🌨️"], 86: ["رگبار برف", "🌨️"],
  95: ["رعد و برق", "⛈️"], 96: ["رعد و برق", "⛈️"], 99: ["رعد و برق", "⛈️"]
};

// Display text safely and set the status message
function setMessage(text, isError = false) {
  messages.textContent = text;
  messages.className = isError ? "messages error" : "messages";
}

// Build a stable cache key from a city's coordinates
function cacheKey(city) {
  return `weather:${city.latitude.toFixed(3)}:${city.longitude.toFixed(3)}`;
}

// Read cached forecast data, if present
function readCache(city) {
  try { return JSON.parse(localStorage.getItem(cacheKey(city))); }
  catch { return null; }
}

// Store forecast data with its retrieval time
function saveCache(city, data) {
  localStorage.setItem(cacheKey(city), JSON.stringify({ data, savedAt: Date.now() }));
}

// Convert temperature values according to the selected unit
function convertTemperature(value) {
  return unit === "fahrenheit" ? (value * 9 / 5 + 32) : value;
}

// Format a temperature with the currently selected unit
function formatTemperature(value) {
  const converted = convertTemperature(value);
  return `${Math.round(converted)}°${unit === "fahrenheit" ? "F" : "C"}`;
}

// Return the description and emoji for a weather code
function weatherInfo(code) {
  return weatherMap[code] || ["نامشخص", "❔"];
}

// Convert date strings to Persian weekday names
function weekday(date, index) {
  if (index === 0) return "امروز";
  return new Date(`${date}T12:00:00`).toLocaleDateString("fa-IR", { weekday: "long" });
}

// Render the five recent cities as quick-access buttons
function renderRecentCities() {
  recentContainer.replaceChildren();

  recentCities.forEach(city => {
    const button = document.createElement("button");
    button.type = "button";

    // Use the saved label or build one if it is missing
    button.textContent = city.label ||
      [city.name, city.admin1, city.country].filter(Boolean).join("، ");

    button.addEventListener("click", () => fetchWeather(city, true));
    recentContainer.append(button);
  });
}

// Keep a city in the recent list and save it
function addRecentCity(city) {
  // Create a readable label for the city button
  const cityWithLabel = {
    ...city,
    label: [city.name, city.admin1, city.country].filter(Boolean).join("، ")
  };

  // Remove duplicate cities using their coordinates
  recentCities = [
    cityWithLabel,
    ...recentCities.filter(item =>
      item.latitude !== cityWithLabel.latitude ||
      item.longitude !== cityWithLabel.longitude
    )
  ].slice(0, 5);

  // Save the updated list and refresh the buttons
  localStorage.setItem("recentCities", JSON.stringify(recentCities));
  renderRecentCities();
}

// Render geocoding results so the user can disambiguate same-name cities
function renderCityChoices(results) {
  choices.replaceChildren();
  results.forEach(city => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = [city.name, city.admin1, city.country].filter(Boolean).join("، ");
    button.addEventListener("click", () => {
      choices.replaceChildren();
      fetchWeather(city, false);
    });
    choices.append(button);
  });
}

// Search for a city by name
async function searchCity(name) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=fa`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("در جستجوی شهر مشکلی پیش آمد.");
  const data = await response.json();
  return data.results || [];
}

// Fetch the current weather and seven-day forecast for a city
async function getForecast(city) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.latitude}&longitude=${city.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("دریافت اطلاعات هوا با خطا مواجه شد.");
  return response.json();
}

// Build and display the weather cards from API data
function renderWeather(city, data, cacheStatus = "") {
  const current = data.current;
  const daily = data.daily;
  const [description, icon] = weatherInfo(current.weather_code);
  const card = document.createElement("article");
  card.className = `current-card ${current.is_day ? "day" : "night"}`;

  const top = document.createElement("div");
  top.className = "current-top";
  const locationHeading = document.createElement("h2");
  locationHeading.textContent = [city.name, city.country].filter(Boolean).join("، ");
  const bigIcon = document.createElement("div");
  bigIcon.className = "current-icon";
  bigIcon.textContent = icon;
  top.append(locationHeading, bigIcon);

  const main = document.createElement("div");
  main.className = "current-main";
  const temp = document.createElement("div");
  temp.className = "temperature";
  temp.textContent = formatTemperature(current.temperature_2m);
  const condition = document.createElement("div");
  condition.className = "condition";
  condition.textContent = description;
  main.append(temp, condition);

  const details = document.createElement("div");
  details.className = "details";
  const values = [
    ["دمای محسوس", formatTemperature(current.apparent_temperature)],
    ["رطوبت", `${current.relative_humidity_2m}%`],
    ["سرعت باد", `${current.wind_speed_10m} km/h`]
  ];
  values.forEach(([label, value]) => {
    const item = document.createElement("div");
    item.className = "detail";
    const labelEl = document.createElement("span");
    labelEl.textContent = label;
    const valueEl = document.createElement("strong");
    valueEl.textContent = value;

    // Keep the wind speed number and its Latin unit in the correct order
    if (label === "سرعت باد") {
      valueEl.dir = "ltr";
    }

    item.append(labelEl, valueEl);
    details.append(item);
  });
  card.append(top, main, details);

  const forecastTitle = document.createElement("h3");
  forecastTitle.className = "forecast-title";
  forecastTitle.textContent = "پیش‌بینی هفت روز";
  const forecast = document.createElement("div");
  forecast.className = "forecast";
  daily.time.forEach((date, i) => {
    const [dayDescription, dayIcon] = weatherInfo(daily.weather_code[i]);
    const dayCard = document.createElement("article");
    dayCard.className = "forecast-card";
    const dayEl = document.createElement("div");
    dayEl.className = "day";
    dayEl.textContent = weekday(date, i);
    const iconEl = document.createElement("div");
    iconEl.className = "icon";
    iconEl.textContent = dayIcon;
    iconEl.title = dayDescription;
    const temps = document.createElement("div");
    temps.className = "temps";
    temps.textContent = `${formatTemperature(daily.temperature_2m_max[i])} / ${formatTemperature(daily.temperature_2m_min[i])}`;
    const rain = document.createElement("div");
    rain.className = "rain";
    rain.textContent = `بارش: ${daily.precipitation_probability_max[i]}%`;
    dayCard.append(dayEl, iconEl, temps, rain);
    forecast.append(dayCard);
  });
  display.replaceChildren(card, forecastTitle, forecast);
  if (cacheStatus) {
    const note = document.createElement("p");
    note.className = "cache-note";
    note.textContent = cacheStatus;
    display.append(note);
  }
}

// Retrieve cached data when it is less than 30 minutes old, otherwise request fresh data
async function fetchWeather(city, bypassSearch = false) {
  selectedCity = city;
  setMessage("در حال دریافت اطلاعات هوا...");
  searchButton.disabled = true;
  choices.replaceChildren();
  const cached = readCache(city);
  const fresh = cached && cached.savedAt && (Date.now() - cached.savedAt < 30 * 60 * 1000);

  if (fresh) {
    renderWeather(city, cached.data, `اطلاعات از حافظه موقت دریافت شده؛ ${Math.floor((Date.now() - cached.savedAt) / 60000)} دقیقه پیش ذخیره شده است.`);
    setMessage("");
    addRecentCity(city);
    searchButton.disabled = false;
    return;
  }

  try {
    const data = await getForecast(city);
    saveCache(city, data);
    renderWeather(city, data);
    setMessage("");
    addRecentCity(city);
  } catch (error) {
    // If a request fails, use older cached data when available
    if (cached?.data) {
      renderWeather(city, cached.data, "اتصال برقرار نشد؛ داده‌ی قدیمی از حافظه موقت نمایش داده شده است.");
      setMessage("دریافت اطلاعات جدید ممکن نشد.", true);
    } else {
      display.replaceChildren();
      setMessage(error.message || "خطای شبکه. لطفاً دوباره تلاش کنید.", true);
    }
  } finally {
    searchButton.disabled = false;
  }
}

// Handle form submission without reloading the page
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = input.value.trim();
  if (!name) {
    setMessage("لطفاً نام شهر را وارد کنید.", true);
    return;
  }
  setMessage("در حال جستجوی شهر...");
  searchButton.disabled = true;
  choices.replaceChildren();
  try {
    const results = await searchCity(name);
    if (!results.length) {
      setMessage("شهری با این نام پیدا نشد.", true);
    } else if (results.length === 1) {
      await fetchWeather(results[0]);
    } else {
      renderCityChoices(results);
      setMessage("یکی از شهرهای زیر را انتخاب کنید:");
    }
  } catch (error) {
    setMessage(error.message || "خطای شبکه در جستجوی شهر.", true);
  } finally {
    searchButton.disabled = false;
  }
});

// Toggle temperature units without requesting new data and persist the choice
unitButton.addEventListener("click", () => {
  unit = unit === "celsius" ? "fahrenheit" : "celsius";
  localStorage.setItem("weatherUnit", unit);
  unitButton.textContent = unit === "celsius" ? "°C / °F" : "°F / °C";
  if (selectedCity) {
    const cached = readCache(selectedCity);
    if (cached?.data) renderWeather(selectedCity, cached.data);
  }
});

// Restore preferences and recent city buttons on page load
unitButton.textContent = unit === "celsius" ? "°C / °F" : "°F / °C";
renderRecentCities();
