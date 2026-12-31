import { store, units, setUnits, fmtTemp, temp, fmtSpeed, speedUnit, fmtDist, distUnit, fmtPrecip, precipUnit,
  fmtPressure, pressureUnit, parseT, fmtHour, mins, fmtClock, dayName, dateLabel, compass, clamp } from './units.js';
import { fetchWeather, searchPlaces, reverseGeocode } from './api.js';
import { describe } from './wmo.js';
import { icon } from './icons.js';
import { createSky } from './sky.js';
import { hourlyChart, sunArc, moonPhase, moonName, moonSvg, aqiDial, aqiBars } from './charts.js';
import { buildInsights, buildAlerts, headline, aqiBand, euBand, uvBand, POLLUTANTS, ratioColor, dominantPollutant, airAdvice, POLLEN, pollenLevel } from './insights.js';
import { showRadar, setRadarMode } from './radar.js';

const $ = s => document.querySelector(s);
const sky = createSky($('#sky'));
let loc = null, data = null, ctl = null, favs = store.get('favs', []);

/* ---------- helpers ---------- */
const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); };
const same = (a, b) => Math.abs(a.lat - b.lat) < .01 && Math.abs(a.lon - b.lon) < .01;
const isFav = l => favs.some(f => same(f, l));

/* ---------- search ---------- */
const q = $('#q'), results = $('#results');
let hits = [], sel = -1, debounce, sctl;
q.addEventListener('input', () => {
  clearTimeout(debounce);
  const v = q.value.trim();
  if (v.length < 2) return closeResults();
  debounce = setTimeout(async () => {
    sctl?.abort(); sctl = new AbortController();
    try { hits = await searchPlaces(v, sctl.signal); renderResults(); } catch (e) { if (e.name !== 'AbortError') closeResults(); }
  }, 220);
});
q.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; renderResults(); }
  else if (e.key === 'Enter') { const h = hits[Math.max(sel, 0)]; if (h) pick(h); }
  else if (e.key === 'Escape') closeResults();
});
document.addEventListener('keydown', e => { if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); q.focus(); q.select(); } });
document.addEventListener('click', e => { if (!e.target.closest('.search')) closeResults(); });
function renderResults() {
  results.hidden = !hits.length;
  results.innerHTML = hits.map((h, i) => `<li role="option" class="${i === sel ? 'on' : ''}" data-i="${i}"><span>${h.name}</span><small>${h.region}</small></li>`).join('');
  results.querySelectorAll('li').forEach(li => li.onclick = () => pick(hits[+li.dataset.i]));
}
function closeResults() { results.hidden = true; hits = []; sel = -1; }
function pick(h) { closeResults(); q.value = ''; q.blur(); load({ name: h.name, region: h.region, lat: h.lat, lon: h.lon }); }

/* ---------- geolocation ---------- */
$('#locate').onclick = () => {
  if (!navigator.geolocation) return toast('Geolocation not supported');
  toast('Finding you…');
  navigator.geolocation.getCurrentPosition(async p => {
    const { latitude: lat, longitude: lon } = p.coords;
    load({ ...(await reverseGeocode(lat, lon)), lat, lon });
  }, () => toast('Location blocked — search a city instead'), { timeout: 10000, maximumAge: 300000 });
};

/* ---------- units ---------- */
const unitBtn = $('#unit');
const syncUnitBtn = () => unitBtn.textContent = units.system === 'metric' ? '°C' : '°F';
unitBtn.onclick = () => { setUnits(units.system === 'metric' ? 'imperial' : 'metric'); syncUnitBtn(); if (data) render(); };
syncUnitBtn();

/* ---------- favourites ---------- */
function renderFavs() {
  $('#favs').innerHTML = favs.map((f, i) => `<span class="fav ${loc && same(f, loc) ? 'on' : ''}" data-i="${i}">${f.name}<b data-x="${i}" title="Remove">✕</b></span>`).join('');
  document.querySelectorAll('.fav').forEach(el => el.onclick = e => {
    const i = +(e.target.dataset.x ?? el.dataset.i);
    if (e.target.dataset.x !== undefined) { favs.splice(i, 1); store.set('favs', favs); renderFavs(); render(); } else load(favs[i]);
  });
}
function toggleFav() {
  if (isFav(loc)) favs = favs.filter(f => !same(f, loc)); else favs.push({ name: loc.name, region: loc.region, lat: loc.lat, lon: loc.lon });
  store.set('favs', favs); renderFavs(); render();
}

/* ---------- load ---------- */
async function load(l) {
  loc = l; store.set('loc', l);
  history.replaceState(null, '', `#${l.lat.toFixed(3)},${l.lon.toFixed(3)},${encodeURIComponent(l.name)}`);
  document.title = `${l.name} · Skycast`;
  ctl?.abort(); ctl = new AbortController();
  renderFavs();
  $('#hero').classList.add('skeleton');
  try {
    const { w, a } = await fetchWeather(l, ctl.signal);
    data = { w, a };
    render();
    if (w._stale) toast('Offline — showing last saved forecast');
    if ($('#radar').querySelector('#radar-map')) showRadar($('#radar'), l.lat, l.lon);
  } catch (e) {
    if (e.name === 'AbortError') return;
    $('#hero').classList.remove('skeleton');
    $('#hero').innerHTML = `<div><h1 class="place">Can't reach the weather service</h1><p class="meta muted">${e.message}. Check your connection and try again.</p><br><button class="btn" onclick="location.reload()">Retry</button></div>`;
  }
}

/* ---------- render ---------- */
function render() {
  const { w, a } = data, c = w.current, H = w.hourly, D = w.daily;
  const nowKey = c.time.slice(0, 13);
  const hi = Math.max(0, H.time.findIndex(t => t.startsWith(nowKey)));
  const ti = Math.max(0, D.time.indexOf(c.time.slice(0, 10)));
  const cond = describe(c.weather_code), isDay = !!c.is_day;

  const hours = H.time.slice(hi, hi + 48).map((t, k) => { const j = hi + k; return {
    t, temp: H.temperature_2m[j], feels: H.apparent_temperature[j], pop: H.precipitation_probability[j] ?? 0, precip: H.precipitation[j] ?? 0,
    code: H.weather_code[j], isDay: !!H.is_day[j], wind: H.wind_speed_10m[j] }; });

  // sky + background
  const nowM = mins(c.time), rise = mins(D.sunrise[ti]), set = mins(D.sunset[ti]);
  const golden = (cond.kind === 'clear' || cond.kind === 'partly') && (Math.abs(nowM - rise) < 50 || Math.abs(nowM - set) < 50);
  document.body.dataset.sky = golden ? 'golden' : `${cond.kind === 'drizzle' ? 'rain' : cond.kind}-${isDay ? 'day' : 'night'}`;
  sky.setMode(cond.kind, isDay, c.wind_speed_10m); sky.redraw();

  // hero
  const hero = $('#hero');
  hero.classList.remove('skeleton');
  const popMax = D.precipitation_probability_max[ti] ?? 0;
  const hb = aqiBand(a?.current?.us_aqi ?? null);
  hero.innerHTML = `
    <div>
      <div class="place">${loc.name}<button class="star" id="star" aria-label="Save place" title="${isFav(loc) ? 'Remove from saved' : 'Save place'}">${isFav(loc) ? '★' : '☆'}</button></div>
      <div class="region">${loc.region || ''}</div><div class="when">${dateLabel(c.time.slice(0, 10))} · ${fmtClock(c.time)}</div>
      <div class="temp"><span id="tv">${Math.round(temp(c.temperature_2m))}</span><sup>°</sup></div>
      <div class="cond">${cond.label}</div>
      <div class="meta">${headline({ label: cond.label, hi: D.temperature_2m_max[ti], lo: D.temperature_2m_min[ti], popMax })}<br>Feels like ${fmtTemp(c.apparent_temperature)}</div>
      ${hb ? `<a class="aqi-pill" href="#air-card" style="--c:${hb.c}"><i></i>AQI ${a.current.us_aqi} · ${hb.l}</a>` : ''}
      ${w._stale ? '<span class="stale">⚠ offline copy</span>' : ''}
    </div>
    <div class="big-icon">${icon(cond.kind, isDay)}</div>`;
  $('#star').onclick = toggleFav;
  countUp($('#tv'), Math.round(temp(c.temperature_2m)));

  // insights
  const aqi = a?.current?.us_aqi ?? null;
  const ins = buildInsights({
    now: { precip: c.precipitation, feels: c.apparent_temperature, gust: c.wind_gusts_10m, vis: H.visibility[hi] },
    hours, todayMax: D.temperature_2m_max[ti], yestMax: ti > 0 ? D.temperature_2m_max[ti - 1] : null, uvMax: D.uv_index_max[ti], aqi,
  });
  $('#insights').innerHTML = ins.map((x, i) => `<div class="chip" style="animation-delay:${i * 60}ms"><span class="e">${x.i}</span><div><b>${x.t}</b><span>${x.s}</span></div></div>`).join('');

  const alerts = buildAlerts({ now: { feels: c.apparent_temperature, gust: c.wind_gusts_10m }, hours, aqi: aqi ?? 0, uvMax: D.uv_index_max[ti] });
  $('#alerts').innerHTML = alerts.map(x => `<div class="alert lv${x.lv}" role="alert"><span class="e">${x.i}</span><div><b>${x.t}</b><span>${x.s}</span></div></div>`).join('');

  // hourly
  hourlyChart($('#hourly'), hours);
  renderAir(a, nowKey);

  // daily
  const ds = D.time.slice(ti, ti + 10).map((t, k) => { const j = ti + k; return {
    t, code: D.weather_code[j], hi: D.temperature_2m_max[j], lo: D.temperature_2m_min[j], pop: D.precipitation_probability_max[j] ?? 0 }; });
  const gmin = Math.min(...ds.map(d => d.lo)), gmax = Math.max(...ds.map(d => d.hi)), gs = Math.max(gmax - gmin, 1);
  $('#daily').innerHTML = ds.map((d, i) => {
    const left = (d.lo - gmin) / gs, wd = Math.max((d.hi - d.lo) / gs, .06);
    const bs = 100 / wd, bp = wd >= 1 ? 0 : (left / (1 - wd)) * 100;
    return `<div class="day"><b>${dayName(d.t, i)}</b><span title="${describe(d.code).label}">${icon(describe(d.code).kind, true)}</span>
      <span class="pop">${d.pop >= 10 ? '💧' + d.pop + '%' : ''}</span><span class="lo">${fmtTemp(d.lo)}</span>
      <div class="rng"><i style="left:${left * 100}%;width:${wd * 100}%;--bs:${bs}%;--bp:${bp}%;background-size:${bs}% 100%;background-position:${bp}% 0"></i></div>
      <span class="hi"><b>${fmtTemp(d.hi)}</b></span></div>`;
  }).join('');

  // sun + moon
  const dl = set - rise;
  $('#sun-card').innerHTML = `<h2>Sun</h2>${sunArc(rise, set, nowM)}
    <div class="sunrow"><div>Sunrise<b>${fmtClock(D.sunrise[ti])}</b></div><div style="text-align:center">Daylight<b>${Math.floor(dl / 60)}h ${dl % 60}m</b></div><div style="text-align:right">Sunset<b>${fmtClock(D.sunset[ti])}</b></div></div>`;
  const mp = moonPhase(), illum = Math.round((1 - Math.cos(2 * Math.PI * mp)) / 2 * 100);
  $('#moon-card').innerHTML = `<h2>Moon</h2>${moonSvg(mp)}<div class="v" style="font-size:20px;font-weight:600">${moonName(mp)}</div><div class="muted">${illum}% illuminated</div><div style="clear:both"></div>`;

  // tiles
  const uv = H.uv_index[hi] ?? 0, ub = uvBand(uv), uvm = D.uv_index_max[ti];
  const p3 = H.pressure_msl[Math.min(hi + 3, H.pressure_msl.length - 1)] - c.pressure_msl;
  const trend = Math.abs(p3) < .8 ? 'Steady' : p3 > 0 ? 'Rising ↗' : 'Falling ↘';
  const rain24 = hours.slice(0, 24).reduce((s, h) => s + h.precip, 0);
  const humC = c.relative_humidity_2m, dew = H.dew_point_2m[hi];
  const ab = aqiBand(aqi), ac = a?.current;
  $('#tiles').innerHTML = `
    <div class="tile"><h2>💨 Wind</h2>
      <svg class="compass" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="2"/>
        ${[['N', 50, 14], ['E', 90, 54], ['S', 50, 94], ['W', 10, 54]].map(([l, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" fill="rgba(255,255,255,.7)" font-size="10">${l}</text>`).join('')}
        <g class="arrow" style="transform:rotate(${(c.wind_direction_10m + 180) % 360}deg)"><polygon points="50,18 56,52 50,46 44,52" fill="#fff"/><line x1="50" y1="46" x2="50" y2="76" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g></svg>
      <div class="v">${fmtSpeed(c.wind_speed_10m)}<small>${speedUnit()}</small></div><div class="s">From ${compass(c.wind_direction_10m)} · gusts ${fmtSpeed(c.wind_gusts_10m)}</div></div>
    <div class="tile"><h2>☀️ UV index</h2><div class="v">${Math.round(uv)}<small>${ub.l}</small></div>
      <div class="bar"><i style="left:${clamp(uv / 11, 0, 1) * 100}%"></i></div><div class="s">Peak today ${Math.round(uvm)} (${uvBand(uvm).l})</div></div>
    <div class="tile"><h2>💧 Humidity</h2><div class="v">${humC}<small>%</small></div><div class="s">Dew point ${fmtTemp(dew)} · ${dew >= 21 ? 'muggy' : dew >= 16 ? 'a bit humid' : dew >= 10 ? 'comfortable' : 'dry'}</div></div>
    <div class="tile"><h2>🌧️ Precipitation</h2><div class="v">${fmtPrecip(rain24)}<small>${precipUnit()} / 24h</small></div><div class="s">${D.precipitation_sum[ti] > 0 ? 'Today total ' + fmtPrecip(D.precipitation_sum[ti]) + ' ' + precipUnit() : 'Dry today'}</div></div>
    <div class="tile"><h2>🧭 Pressure</h2><div class="v">${fmtPressure(c.pressure_msl)}<small>${pressureUnit()}</small></div><div class="s">${trend}</div></div>
    <div class="tile"><h2>👁️ Visibility</h2><div class="v">${fmtDist(H.visibility[hi])}<small>${distUnit()}</small></div><div class="s">${H.visibility[hi] >= 10000 ? 'Crystal clear' : H.visibility[hi] >= 4000 ? 'Good' : 'Reduced'} · cloud cover ${c.cloud_cover}%</div></div>
  `;
}

/* ---------- air pollution dashboard ---------- */
function renderAir(a, nowKey) {
  const card = $('#air-card');
  const c = a?.current;
  if (!c || c.us_aqi == null) { card.hidden = true; return; }
  card.hidden = false;
  const aqi = Math.round(c.us_aqi), band = aqiBand(aqi), eu = euBand(c.european_aqi), adv = airAdvice(aqi), dom = dominantPollutant(c);
  const H = a.hourly, i0 = Math.max(0, H.time.findIndex(t => t.startsWith(nowKey)));
  const rows = H.time.slice(i0, i0 + 48).map((t, k) => ({ t, aqi: Math.round(H.us_aqi[i0 + k] ?? 0) })).filter(r => r.aqi != null);
  const next24 = rows.slice(0, 24);
  const clean = next24.reduce((m, r) => (r.aqi < m.aqi ? r : m), next24[0]);
  const dirty = next24.reduce((m, r) => (r.aqi > m.aqi ? r : m), next24[0]);
  const trend = rows.length > 6 ? rows[6].aqi - aqi : 0;

  const pol = POLLUTANTS.filter(p => c[p.k] != null).map(p => {
    const v = c[p.k], r = v / p.lim, col = ratioColor(r);
    return `<div class="pol" title="${p.full}: ${p.tip}"><div class="pol-h"><b>${p.n}</b><span>${p.full}</span><em>${v >= 100 ? Math.round(v) : v.toFixed(1)} µg/m³</em></div>
      <div class="pol-b"><i style="width:${clamp(r / 4, .02, 1) * 100}%;background:${col}"></i><u style="left:25%"></u></div>
      <div class="pol-f" style="color:${col}">${r < 1 ? Math.round(r * 100) + '% of WHO limit' : '×' + r.toFixed(1) + ' WHO limit'}</div></div>`;
  }).join('');

  const pollen = POLLEN.filter(([k]) => c[k] != null).map(([k, n]) => { const [l, col] = pollenLevel(c[k]); return `<span class="pollen" style="--c:${col}"><i></i>${n} · ${l} <small>${Math.round(c[k])}/m³</small></span>`; });

  card.innerHTML = `
    <h2>🫁 Air quality &amp; pollution <small>live model · updates hourly</small></h2>
    <div class="air-top">
      <div class="air-dial">${aqiDial(aqi)}<div class="air-band" style="color:${band.c}">${band.l}</div>
        <div class="muted s">${eu ? `EU index ${Math.round(c.european_aqi)} · ${eu.l}` : ''}</div></div>
      <div class="air-info">
        <p class="air-sum">${adv.summary}</p>
        <div class="air-facts">
          ${dom ? `<div><span>Main pollutant</span><b>${dom.n}</b><small>${dom.full}</small></div>` : ''}
          <div><span>Next 6 hours</span><b>${Math.abs(trend) < 8 ? 'Steady' : trend > 0 ? 'Worsening ↗' : 'Improving ↘'}</b><small>${trend > 0 ? '+' : ''}${trend} AQI</small></div>
          <div><span>Cleanest air</span><b>${fmtHour(parseT(clean.t).h)}</b><small>AQI ${clean.aqi}</small></div>
          <div><span>Worst air</span><b>${fmtHour(parseT(dirty.t).h)}</b><small>AQI ${dirty.aqi}</small></div>
          ${c.dust != null ? `<div><span>Dust</span><b>${Math.round(c.dust)} µg/m³</b><small>${c.dust > 100 ? 'Dusty' : 'Low'}</small></div>` : ''}
        </div>
      </div>
    </div>
    <div class="air-cards">${adv.cards.map(x => `<div class="ac lv${x.lv}"><span class="e">${x.i}</span><b>${x.t}</b><small>${x.s}</small></div>`).join('')}</div>
    <h2 style="margin-top:22px">AQI forecast · next 48 hours</h2><div id="aqi-bars" class="scroll-x"></div>
    <h2 style="margin-top:22px">Pollutants vs WHO guidelines <small>marker = guideline limit</small></h2><div class="pols">${pol}</div>
    ${pollen.length ? `<h2 style="margin-top:22px">Pollen</h2><div class="pollens">${pollen.join('')}</div>` : ''}
    <div class="legend">${[['0–50', 'Good', '#4ade80'], ['51–100', 'Moderate', '#facc15'], ['101–150', 'Sensitive', '#fb923c'], ['151–200', 'Unhealthy', '#f87171'], ['201–300', 'Very unhealthy', '#c084fc'], ['301+', 'Hazardous', '#be123c']].map(([r, l, col]) => `<span><i style="background:${col}"></i>${r} ${l}</span>`).join('')}</div>`;
  aqiBars($('#aqi-bars'), rows, aqiBand);
}

function countUp(el, to) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const from = to - 12, t0 = performance.now();
  (function step(t) { const k = Math.min((t - t0) / 700, 1); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); })(t0);
}

/* ---------- radar (lazy) ---------- */
$('#radar-load').onclick = () => { $('#radar').innerHTML = '<p class="muted pad">Loading radar…</p>'; showRadar($('#radar'), loc.lat, loc.lon); };
new IntersectionObserver((e, o) => { if (e[0].isIntersecting && loc && $('#radar-load')) { $('#radar-load').click(); o.disconnect(); } }, { rootMargin: '200px' }).observe($('#radar-card'));

document.querySelectorAll('#radar-mode button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#radar-mode button').forEach(x => x.classList.toggle('on', x === b));
  setRadarMode(b.dataset.m);
});

/* ---------- boot ---------- */
(function boot() {
  const m = decodeURIComponent(location.hash.slice(1)).match(/^(-?\d+\.?\d*),(-?\d+\.?\d*),?(.*)$/);
  const start = m ? { lat: +m[1], lon: +m[2], name: m[3] || 'Shared place', region: '' }
    : store.get('loc') || { name: 'Hyderabad', region: 'Telangana, India', lat: 17.385, lon: 78.4867 };
  load(start);
  setInterval(() => loc && !document.hidden && load(loc), 15 * 60 * 1000);   // auto-refresh every 15 min
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
