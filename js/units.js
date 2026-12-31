// Unit handling — data is always fetched metric, converted at display time (no refetch on toggle)
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('skycast.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('skycast.' + k, JSON.stringify(v)); } catch {} },
};

export const units = { system: store.get('units', 'metric') };
export const setUnits = s => { units.system = s; store.set('units', s); };
const imp = () => units.system === 'imperial';

export const temp = c => (imp() ? c * 9 / 5 + 32 : c);
export const fmtTemp = c => (c == null ? '–' : Math.round(temp(c)) + '°');
export const speedUnit = () => (imp() ? 'mph' : 'km/h');
export const fmtSpeed = k => (k == null ? '–' : Math.round(imp() ? k * 0.621371 : k));
export const distUnit = () => (imp() ? 'mi' : 'km');
export const fmtDist = m => (m == null ? '–' : (imp() ? m / 1609.344 : m / 1000).toFixed(m >= 10000 ? 0 : 1));
export const precipUnit = () => (imp() ? 'in' : 'mm');
export const fmtPrecip = mm => (imp() ? (mm / 25.4).toFixed(2) : mm.toFixed(1));
export const pressureUnit = () => (imp() ? 'inHg' : 'hPa');
export const fmtPressure = h => (imp() ? (h * 0.02953).toFixed(2) : Math.round(h));

// "2026-11-20T14:00" → parts (strings are already in the location's timezone)
export const parseT = s => ({ date: s.slice(0, 10), h: +s.slice(11, 13), m: +s.slice(14, 16) || 0 });
export const mins = s => { const p = parseT(s); return p.h * 60 + p.m; };
export const fmtHour = h => `${((h + 11) % 12) + 1}${h < 12 ? ' AM' : ' PM'}`;
export const fmtClock = s => { const p = parseT(s); return `${((p.h + 11) % 12) + 1}:${String(p.m).padStart(2, '0')} ${p.h < 12 ? 'AM' : 'PM'}`; };
export const dayName = (date, i) => {
  if (i === 0) return 'Today';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short' });
};
export const dateLabel = date => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
};
export const compass = deg => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(deg / 22.5) % 16];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
