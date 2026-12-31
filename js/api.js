// Open-Meteo (free, no key, CORS-enabled) + reverse geocoding. Stale-cache fallback for offline use.
import { store } from './units.js';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const REVERSE = 'https://api.bigdatacloud.net/data/reverse-geocode-client';

async function getJSON(url, { signal, ttl = 600000 } = {}) {
  const key = 'cache.' + url;
  const hit = store.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.d;
  try {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    store.set(key, { t: Date.now(), d });
    return d;
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    if (hit) return { ...hit.d, _stale: hit.t };  // offline → show last known data
    throw e;
  }
}

export async function fetchWeather({ lat, lon }, signal) {
  const q = new URLSearchParams({
    latitude: lat, longitude: lon, timezone: 'auto', forecast_days: 10, past_days: 1,
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
    hourly: 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,is_day,pressure_msl,visibility,dew_point_2m,uv_index',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',
  });
  const aq = new URLSearchParams({
    latitude: lat, longitude: lon, timezone: 'auto', forecast_days: 3,
    current: 'us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,dust,aerosol_optical_depth,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen',
    hourly: 'us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide',
  });
  const [w, a] = await Promise.all([
    getJSON(`${FORECAST}?${q}`, { signal }),
    getJSON(`${AIR}?${aq}`, { signal }).catch(() => null),  // AQI is optional
  ]);
  return { w, a };
}

export async function searchPlaces(name, signal) {
  const d = await getJSON(`${GEO}?name=${encodeURIComponent(name)}&count=7&language=en`, { signal, ttl: 86400000 });
  return (d.results || []).map(r => ({
    name: r.name, region: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude, lon: r.longitude, cc: r.country_code,
  }));
}

export async function reverseGeocode(lat, lon) {
  try {
    const d = await getJSON(`${REVERSE}?latitude=${lat}&longitude=${lon}&localityLanguage=en`, { ttl: 86400000 });
    return { name: d.city || d.locality || 'Your location', region: [d.principalSubdivision, d.countryName].filter(Boolean).join(', ') };
  } catch { return { name: 'Your location', region: '' }; }
}
