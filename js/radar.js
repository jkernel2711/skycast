// Animated precipitation radar: Leaflet + CARTO dark tiles + RainViewer frames (free)
let map, marker, frames = [], layers = [], idx = 0, timer = null, host = null, ui = {}, meta = null, mode = 'radar';

export async function setRadarMode(m) {
  if (!map || !meta || m === mode) return;
  mode = m; stop(); layers.forEach(l => l.remove()); await buildFrames();
}

const loadLeaflet = () => new Promise((res, rej) => {
  if (window.L) return res();
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
  document.head.appendChild(css);
  const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
  s.onload = res; s.onerror = () => rej(new Error('Leaflet failed to load')); document.head.appendChild(s);
});

export async function showRadar(el, lat, lon) {
  host = el;
  try {
    await loadLeaflet();
    if (!map) {
      el.innerHTML = `<div id="radar-map"></div>
        <div class="radar-bar"><button id="r-play" class="btn" aria-label="Play/pause">⏸</button>
        <input id="r-slider" type="range" min="0" max="0" value="0"><span id="r-time"></span></div>`;
      map = L.map('radar-map', { zoomControl: true, attributionControl: true, minZoom: 3, maxZoom: 9 }).setView([lat, lon], 6);
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles © Esri · Radar © RainViewer', maxNativeZoom: 16,
      }).addTo(map);
      ui = { play: el.querySelector('#r-play'), slider: el.querySelector('#r-slider'), time: el.querySelector('#r-time') };
      ui.play.onclick = () => (timer ? stop() : play());
      ui.slider.oninput = () => { stop(); show(+ui.slider.value); };
      await loadFrames();
    } else map.setView([lat, lon], map.getZoom());
    marker?.remove();
    marker = L.circleMarker([lat, lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#3b8cff', fillOpacity: 1 }).addTo(map);
    setTimeout(() => map.invalidateSize(), 100);
  } catch (e) {
    el.innerHTML = `<p class="muted pad">Radar unavailable (${e.message}). Check your connection.</p>`;
    map = null;
  }
}

async function loadFrames() {
  const r = await fetch('https://api.rainviewer.com/public/weather-maps.json');
  if (!r.ok) throw new Error('RainViewer ' + r.status);
  meta = await r.json();
  await buildFrames();
}

async function buildFrames() {
  const d = meta, sat = mode === 'sat';
  const past = sat ? d.satellite?.infrared || [] : d.radar?.past || [];
  const all = sat ? past : [...past, ...(d.radar?.nowcast || [])];
  if (!all.length) { ui.time.textContent = 'No frames available'; return; }
  frames = all.map(f => ({ ...f, host: d.host }));
  layers = frames.map(f => L.tileLayer(sat ? `${f.host}${f.path}/256/{z}/{x}/{y}/0/0_0.png` : `${f.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`,
    { opacity: 0, maxNativeZoom: 7, maxZoom: 9, zIndex: 5 }).addTo(map));
  ui.slider.max = frames.length - 1;
  idx = sat ? frames.length - 1 : Math.max(0, past.length - 1);
  show(idx); play();
}

function show(i) {
  idx = i; layers.forEach((l, n) => l.setOpacity(n === i ? .75 : 0));
  ui.slider.value = i;
  const f = frames[i], t = new Date(f.time * 1000);
  const future = f.time * 1000 > Date.now();
  ui.time.textContent = t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + (future ? ' · forecast' : '');
}
function play() { ui.play.textContent = '⏸'; timer = setInterval(() => show((idx + 1) % frames.length), 700); }
function stop() { clearInterval(timer); timer = null; ui.play.textContent = '▶'; }
export const radarActive = () => !!map;
