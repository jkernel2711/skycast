// Rule-based "what should I do" engine — turns raw numbers into plain-English advice
import { fmtTemp, fmtHour, parseT, fmtSpeed, speedUnit, temp } from './units.js';

export const aqiBand = v => v == null ? null
  : v <= 50 ? { l: 'Good', c: '#4ade80' } : v <= 100 ? { l: 'Moderate', c: '#facc15' }
  : v <= 150 ? { l: 'Unhealthy for sensitive', c: '#fb923c' } : v <= 200 ? { l: 'Unhealthy', c: '#f87171' }
  : v <= 300 ? { l: 'Very unhealthy', c: '#c084fc' } : { l: 'Hazardous', c: '#be123c' };

export const uvBand = v => v < 3 ? { l: 'Low', c: '#4ade80' } : v < 6 ? { l: 'Moderate', c: '#facc15' }
  : v < 8 ? { l: 'High', c: '#fb923c' } : v < 11 ? { l: 'Very high', c: '#f87171' } : { l: 'Extreme', c: '#c084fc' };

/** hours: next 24-48 hourly rows; d: {todayMax, yestMax, uvMax}; aqi: number|null */
export function buildInsights({ now, hours, todayMax, yestMax, uvMax, aqi }) {
  const out = [];
  const next24 = hours.slice(0, 24);

  // rain
  const rainIdx = next24.findIndex((h, i) => i > 0 && (h.pop >= 50 || h.precip >= .3));
  if (now.precip > 0.1) out.push({ i: '🌧️', t: 'It\'s raining right now', s: 'Grab an umbrella' });
  else if (rainIdx > 0) {
    const h = next24[rainIdx];
    out.push({ i: '☔', t: `Rain likely around ${fmtHour(parseT(h.t).h)}`, s: `${h.pop}% chance · in ${rainIdx}h` });
  } else out.push({ i: '😎', t: 'No rain in the next 24 hours', s: 'Leave the umbrella at home' });

  // clothing
  const fl = now.feels;
  out.push(fl >= 36 ? { i: '🥵', t: 'Dangerously hot', s: `Feels like ${fmtTemp(fl)} — hydrate, avoid midday sun` }
    : fl >= 29 ? { i: '👕', t: 'Light, breathable clothes', s: `Feels like ${fmtTemp(fl)}` }
    : fl >= 18 ? { i: '👖', t: 'Comfortable out', s: `Feels like ${fmtTemp(fl)}` }
    : fl >= 8 ? { i: '🧥', t: 'Bring a jacket', s: `Feels like ${fmtTemp(fl)}` }
    : fl >= -2 ? { i: '🧣', t: 'Bundle up', s: `Feels like ${fmtTemp(fl)}` }
    : { i: '🥶', t: 'Bitterly cold', s: `Feels like ${fmtTemp(fl)} — limit time outside` });

  // vs yesterday
  if (yestMax != null) {
    const dlt = temp(todayMax) - temp(yestMax);
    if (Math.abs(dlt) >= 1.5) out.push({ i: dlt > 0 ? '📈' : '📉', t: `${Math.round(Math.abs(dlt))}° ${dlt > 0 ? 'warmer' : 'cooler'} than yesterday`, s: `High of ${fmtTemp(todayMax)}` });
  }

  // best outdoor window (daylight, mild, dry, calm)
  let best = null;
  next24.forEach((h, i) => {
    if (!h.isDay) return;
    const score = -Math.abs(h.feels - 21) - h.pop * .12 - h.wind * .25 - (h.precip > 0 ? 6 : 0);
    if (!best || score > best.score) best = { score, h, i };
  });
  if (best && best.score > -14) out.push({ i: '🏃', t: `Best time outdoors: ${fmtHour(parseT(best.h.t).h)}`, s: `${fmtTemp(best.h.temp)}, ${best.h.pop}% rain` });

  if (uvMax >= 6) out.push({ i: '🧴', t: `UV up to ${Math.round(uvMax)} today`, s: 'Sunscreen + shade 11am–3pm' });
  if (now.gust >= 45) out.push({ i: '🌬️', t: 'Strong gusts', s: `Up to ${fmtSpeed(now.gust)} ${speedUnit()}` });
  if (aqi != null && aqi > 100) out.push({ i: '😷', t: 'Poor air quality', s: `AQI ${aqi} — ${aqiBand(aqi).l.toLowerCase()}` });
  if (now.vis != null && now.vis < 1000) out.push({ i: '🌫️', t: 'Low visibility', s: 'Drive carefully' });

  return out;
}

/* ---------- air pollution ---------- */
// WHO 2021 guideline levels (µg/m³): PM2.5/PM10/NO2/SO2 are 24h, O3 is 8h peak, CO 24h
export const POLLUTANTS = [
  { k: 'pm2_5', n: 'PM2.5', full: 'Fine particles', lim: 15, tip: 'Smoke, traffic, burning — penetrates deep into lungs' },
  { k: 'pm10', n: 'PM10', full: 'Coarse particles', lim: 45, tip: 'Dust, construction, road wear' },
  { k: 'ozone', n: 'O₃', full: 'Ozone', lim: 100, tip: 'Forms in sunshine from traffic fumes' },
  { k: 'nitrogen_dioxide', n: 'NO₂', full: 'Nitrogen dioxide', lim: 25, tip: 'Vehicle and power-plant exhaust' },
  { k: 'sulphur_dioxide', n: 'SO₂', full: 'Sulphur dioxide', lim: 40, tip: 'Coal burning and industry' },
  { k: 'carbon_monoxide', n: 'CO', full: 'Carbon monoxide', lim: 4000, tip: 'Incomplete combustion' },
];
export const ratioColor = r => r <= 1 ? '#4ade80' : r <= 2 ? '#facc15' : r <= 3.5 ? '#fb923c' : r <= 6 ? '#f87171' : '#c084fc';
export const euBand = v => v == null ? null : v <= 20 ? { l: 'Good', c: '#4ade80' } : v <= 40 ? { l: 'Fair', c: '#a3e635' }
  : v <= 60 ? { l: 'Moderate', c: '#facc15' } : v <= 80 ? { l: 'Poor', c: '#fb923c' } : v <= 100 ? { l: 'Very poor', c: '#f87171' } : { l: 'Extremely poor', c: '#c084fc' };

export function dominantPollutant(cur) {
  let best = null;
  for (const p of POLLUTANTS) {
    const v = cur[p.k]; if (v == null) continue;
    const r = v / p.lim; if (!best || r > best.r) best = { ...p, v, r };
  }
  return best;
}

export function airAdvice(aqi) {
  const lvl = aqi <= 50 ? 0 : aqi <= 100 ? 1 : aqi <= 150 ? 2 : aqi <= 200 ? 3 : aqi <= 300 ? 4 : 5;
  return {
    summary: [
      'Air quality is excellent. Enjoy the outdoors and open your windows.',
      'Air quality is acceptable. Unusually sensitive people should take it easy on long, hard outdoor efforts.',
      'Sensitive groups — asthma, heart or lung conditions, children, older adults — should cut back on heavy outdoor exertion.',
      'Everyone may start to feel effects. Reduce prolonged outdoor exertion and keep sensitive people indoors.',
      'Health alert: avoid outdoor exertion. Stay in with windows shut and a purifier running if you have one.',
      'Hazardous. Stay indoors, seal gaps, run a purifier, and wear an N95 if you must go out.',
    ][lvl],
    cards: [
      { i: '😷', t: 'Mask', s: ['Not needed', 'Not needed', 'Optional for long outings', 'N95 recommended outdoors', 'N95 outdoors', 'N95/FFP2 essential'][lvl], lv: lvl >= 3 ? 2 : lvl === 2 ? 1 : 0 },
      { i: '🏃', t: 'Exercise', s: ['Go for it', 'Fine for most', 'Go easy, shorten it', 'Move it indoors', 'Skip outdoor workouts', 'Stay in'][lvl], lv: lvl >= 3 ? 2 : lvl === 2 ? 1 : 0 },
      { i: '🪟', t: 'Windows', s: ['Open them', 'Open them', 'Ventilate briefly', 'Keep closed', 'Keep closed', 'Seal & purify'][lvl], lv: lvl >= 3 ? 2 : lvl === 2 ? 1 : 0 },
      { i: '🧒', t: 'Kids & elderly', s: ['Normal play', 'Normal play', 'Limit time outside', 'Keep indoors', 'Keep indoors', 'Keep indoors'][lvl], lv: lvl >= 3 ? 2 : lvl === 2 ? 1 : 0 },
    ],
  };
}

export const POLLEN = [['alder_pollen', 'Alder'], ['birch_pollen', 'Birch'], ['grass_pollen', 'Grass'], ['mugwort_pollen', 'Mugwort'], ['olive_pollen', 'Olive'], ['ragweed_pollen', 'Ragweed']];
export const pollenLevel = g => g < 10 ? ['Low', '#4ade80'] : g < 50 ? ['Moderate', '#facc15'] : g < 200 ? ['High', '#fb923c'] : ['Very high', '#f87171'];

/* ---------- severe-weather alert banners ---------- */
export function buildAlerts({ now, hours, aqi, uvMax }) {
  const out = [], next12 = hours.slice(0, 12);
  const storm = next12.findIndex(h => h.code >= 95);
  if (storm >= 0) out.push({ lv: 2, i: '⛈️', t: 'Thunderstorm risk', s: storm === 0 ? 'Active now — stay indoors, avoid open areas' : `Expected in about ${storm}h — plan to be indoors` });
  const heavy = next12.find(h => h.precip >= 7);
  if (heavy) out.push({ lv: 2, i: '🌊', t: 'Heavy rain', s: 'Over 7 mm/h possible — watch for flooding and slow traffic' });
  if (Math.max(now.gust, ...next12.map(h => h.wind * 1.5)) >= 70) out.push({ lv: 2, i: '💨', t: 'Damaging winds possible', s: 'Secure loose items, avoid trees and signage' });
  if (now.feels >= 40 || Math.max(...next12.map(h => h.feels)) >= 42) out.push({ lv: 2, i: '🔥', t: 'Extreme heat', s: 'Hydrate, avoid midday sun, check on vulnerable people' });
  if (Math.min(now.feels, ...next12.map(h => h.feels)) <= -15) out.push({ lv: 2, i: '🧊', t: 'Dangerous cold', s: 'Frostbite risk on exposed skin in minutes' });
  if (aqi >= 200) out.push({ lv: 2, i: '☠️', t: 'Very unhealthy air', s: `AQI ${aqi} — avoid outdoor activity, wear an N95 if you go out` });
  else if (aqi >= 150) out.push({ lv: 1, i: '😷', t: 'Unhealthy air', s: `AQI ${aqi} — limit time outside` });
  if (uvMax >= 11) out.push({ lv: 1, i: '🕶️', t: 'Extreme UV', s: 'Burns in under 15 minutes — cover up' });
  return out;
}

/** One-sentence headline for the hero */
export function headline({ label, hi, lo, popMax }) {
  return `${label} now. Today ${fmtTemp(lo)}–${fmtTemp(hi)}${popMax >= 40 ? `, ${popMax}% chance of rain` : ''}.`;
}
