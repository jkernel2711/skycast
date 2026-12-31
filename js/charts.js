// Hand-rolled SVG charts (no chart library): smooth hourly curve + precip bars + interactive scrubber
import { fmtTemp, temp, fmtHour, parseT, fmtSpeed, speedUnit, fmtPrecip, precipUnit } from './units.js';
import { describe } from './wmo.js';
import { icon } from './icons.js';

const smooth = pts => {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += `C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
};

/** hours: [{t, temp, pop, precip, code, isDay, wind}] */
export function hourlyChart(host, hours) {
  const step = 40, padL = 24, padR = 24, top = 52, plotH = 110, barBase = 218, barH = 36, H = 270;
  const W = Math.max(host.clientWidth, hours.length * step + padL + padR);
  const temps = hours.map(h => temp(h.temp));
  const lo = Math.min(...temps), hi = Math.max(...temps), span = Math.max(hi - lo, 4);
  const X = i => padL + i * ((W - padL - padR) / (hours.length - 1));
  const Y = v => top + plotH - ((v - lo) / span) * plotH;
  const pts = temps.map((v, i) => [X(i), Y(v)]);
  const line = smooth(pts);
  const area = `${line}L${pts.at(-1)[0]},${top + plotH + 20}L${pts[0][0]},${top + plotH + 20}Z`;

  let marks = '', bars = '', labels = '', days = '';
  hours.forEach((h, i) => {
    const x = X(i), { h: hr, date } = parseT(h.t);
    if (i % 2 === 0) marks += `<text x="${x}" y="${pts[i][1] - 12}" class="ch-t">${Math.round(temps[i])}°</text>`;
    if (i % 3 === 0) labels += `<text x="${x}" y="${H - 6}" class="ch-x">${fmtHour(hr)}</text>`;
    if (i % 4 === 0) marks += `<foreignObject x="${x - 13}" y="6" width="26" height="26">${icon(describe(h.code).kind, h.isDay)}</foreignObject>`;
    const bh = (h.pop / 100) * barH;
    bars += `<rect class="ch-bar" x="${x - 8}" y="${barBase - bh}" width="16" height="${Math.max(bh, 1.5)}" rx="4" opacity="${.25 + h.pop / 140}"/>`;
    if (h.pop >= 20 && i % 2 === 0) bars += `<text x="${x}" y="${barBase - bh - 5}" class="ch-p">${h.pop}%</text>`;
    if (hr === 0 && i > 0) days += `<line class="ch-day" x1="${x}" x2="${x}" y1="${top - 10}" y2="${H - 22}"/><text x="${x + 6}" y="${top - 14}" class="ch-d">${new Date(date + 'T00:00').toLocaleDateString(undefined, { weekday: 'short' })}</text>`;
  });

  host.innerHTML = `
    <div class="chart-wrap" style="width:${W}px">
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Hourly temperature and precipitation chart">
        <defs>
          <linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb347" stop-opacity=".45"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></linearGradient>
          <linearGradient id="gl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="#ff8a5c"/></linearGradient>
        </defs>
        ${days}${bars}
        <path d="${area}" fill="url(#ga)"/>
        <path d="${line}" fill="none" stroke="url(#gl)" stroke-width="3.500" stroke-linecap="round"/>
        ${marks}${labels}
        <g class="ch-hover" style="display:none"><line y1="${top - 10}" y2="${H - 22}"/><circle r="6"/></g>
      </svg>
      <div class="ch-tip" style="display:none"></div>
    </div>`;

  const svg = host.querySelector('svg'), hov = svg.querySelector('.ch-hover'), tip = host.querySelector('.ch-tip');
  const move = e => {
    const r = svg.getBoundingClientRect();
    const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    const i = Math.max(0, Math.min(hours.length - 1, Math.round((cx - padL) / ((W - padL - padR) / (hours.length - 1)))));
    const h = hours[i], x = X(i);
    hov.style.display = ''; hov.querySelector('line').setAttribute('x1', x); hov.querySelector('line').setAttribute('x2', x);
    hov.querySelector('circle').setAttribute('cx', x); hov.querySelector('circle').setAttribute('cy', pts[i][1]);
    const { h: hr } = parseT(h.t);
    tip.style.display = 'block';
    tip.style.left = Math.min(Math.max(x, 80), W - 80) + 'px';
    tip.innerHTML = `<b>${fmtHour(hr)}</b> · ${describe(h.code).label}<br>${fmtTemp(h.temp)} · 💧 ${h.pop}% · 💨 ${fmtSpeed(h.wind)} ${speedUnit()}${h.precip > 0 ? `<br>${fmtPrecip(h.precip)} ${precipUnit()}` : ''}`;
  };
  const leave = () => { hov.style.display = 'none'; tip.style.display = 'none'; };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerleave', leave);
  svg.addEventListener('touchmove', move, { passive: true }); svg.addEventListener('touchend', leave);
}

/** Semicircle AQI dial, 0–300 scale with coloured bands and animated needle */
export function aqiDial(v) {
  const cx = 130, cy = 120, r = 100, MAX = 300;
  const pt = (val, rad = r) => { const a = Math.PI * (1 - Math.min(val, MAX) / MAX); return [cx + rad * Math.cos(a), cy - rad * Math.sin(a)]; };
  const seg = (a, b, c) => { const [x0, y0] = pt(a), [x1, y1] = pt(b); return `<path d="M${x0},${y0}A${r},${r} 0 0 1 ${x1},${y1}" stroke="${c}" stroke-width="16" fill="none" opacity=".9"/>`; };
  const segs = [[0, 50, '#4ade80'], [50, 100, '#facc15'], [100, 150, '#fb923c'], [150, 200, '#f87171'], [200, 300, '#c084fc']]
    .map(([a, b, c]) => seg(a + 1.2, b - 1.2, c)).join('');
  const ang = Math.PI * (1 - Math.min(v, MAX) / MAX) * 180 / Math.PI;           // degrees, 180 → 0
  const rot = 180 - ang;                                                         // needle drawn pointing left, rotate clockwise
  return `<svg viewBox="0 0 260 150" class="dial">${segs}
    <g class="needle" style="transform-origin:${cx}px ${cy}px;transform:rotate(${rot}deg)"><line x1="${cx - 50}" y1="${cy}" x2="${cx - r + 6}" y2="${cy}" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>
    <text x="${cx}" y="${cy - 28}" class="dial-v">${v}</text><text x="${cx}" y="${cy - 8}" class="dial-l">US AQI</text></svg>`;
}

/** 48h AQI forecast bars. rows: [{t, aqi}] */
export function aqiBars(host, rows, bandFn) {
  const W = Math.max(host.clientWidth, rows.length * 18 + 30), H = 150, base = 112, maxV = Math.max(150, ...rows.map(r => r.aqi));
  const step = (W - 30) / rows.length;
  let s = '';
  rows.forEach((r, i) => {
    const h = Math.max(4, (r.aqi / maxV) * 90), x = 15 + i * step, b = bandFn(r.aqi), hr = parseT(r.t).h;
    s += `<rect x="${x}" y="${base - h}" width="${Math.max(step - 3, 4)}" height="${h}" rx="3" fill="${b.c}" opacity=".9"><title>${fmtHour(hr)} · AQI ${r.aqi} · ${b.l}</title></rect>`;
    if (i % 3 === 0) s += `<text x="${x + step / 2}" y="${base + 18}" class="ch-x">${fmtHour(hr)}</text>`;
    if (i % 6 === 0) s += `<text x="${x + step / 2}" y="${base - h - 5}" class="ch-t" style="font-size:11px">${r.aqi}</text>`;
    if (hr === 0 && i) s += `<line class="ch-day" x1="${x}" x2="${x}" y1="10" y2="${base + 4}"/>`;
  });
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Hourly AQI forecast">${s}</svg>`;
}

/** Half-circle sun path. sunrise/sunset/now in minutes since midnight */
export function sunArc(rise, set, now) {
  const R = 90, cx = 110, cy = 105;
  const t = Math.min(1, Math.max(0, (now - rise) / (set - rise)));
  const up = now >= rise && now <= set;
  const x = cx - R * Math.cos(Math.PI * t), y = cy - R * Math.sin(Math.PI * t);
  return `<svg viewBox="0 0 220 125" class="sunarc">
    <defs><linearGradient id="sg" x1="0" x2="1"><stop offset="0" stop-color="#ff9a5c"/><stop offset=".5" stop-color="#ffe27a"/><stop offset="1" stop-color="#ff7a5c"/></linearGradient></defs>
    <path d="M${cx - R},${cy}A${R},${R} 0 0 1 ${cx + R},${cy}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="3" stroke-dasharray="3 6"/>
    <path d="M${cx - R},${cy}A${R},${R} 0 0 1 ${x},${y}" fill="none" stroke="url(#sg)" stroke-width="4" stroke-linecap="round" style="display:${up ? '' : 'none'}"/>
    <line x1="10" y1="${cy}" x2="210" y2="${cy}" stroke="rgba(255,255,255,.25)"/>
    ${up ? `<circle cx="${x}" cy="${y}" r="9" fill="#ffd45e" class="sun-dot"/>` : ''}
  </svg>`;
}

/** Moon phase 0..1 (0 new, .5 full) */
export function moonPhase(date = new Date()) {
  const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14);
  return (((date.getTime() - ref) / 86400000 / syn) % 1 + 1) % 1;
}
export const moonName = p => ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'][Math.round(p * 8) % 8];
export function moonSvg(p) {
  const r = 34, c = 40, k = Math.cos(2 * Math.PI * p), rx = Math.abs(k) * r, waxing = p < .5;
  const outer = waxing ? 1 : 0;
  const inner = waxing ? (k > 0 ? 0 : 1) : (k > 0 ? 1 : 0);
  const lit = `M${c},${c - r}A${r},${r} 0 0 ${outer} ${c},${c + r}A${rx},${r} 0 0 ${inner} ${c},${c - r}Z`;
  return `<svg viewBox="0 0 80 80" class="moon"><circle cx="${c}" cy="${c}" r="${r}" fill="#1b2640" stroke="rgba(255,255,255,.2)"/><path d="${lit}" fill="#f4efd8"/></svg>`;
}
