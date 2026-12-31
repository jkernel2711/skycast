// Hand-drawn animated SVG weather icons (64×64)
const CLOUD = '<path class="i-cloud" d="M20 46h26a9 9 0 0 0 1.500-17.900A13 13 0 0 0 22.600 25 10.500 10.500 0 0 0 20 46z"/>';
const CLOUD_D = CLOUD.replace('i-cloud', 'i-cloud dark');
const sun = (x, y, r, rays = true) => `<g class="i-sun-g" style="transform-origin:${x}px ${y}px">${rays ? Array.from({ length: 8 }, (_, i) => {
  const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
  return `<line class="i-ray" x1="${x + c * (r + 4)}" y1="${y + s * (r + 4)}" x2="${x + c * (r + 8)}" y2="${y + s * (r + 8)}"/>`;
}).join('') : ''}<circle class="i-sun" cx="${x}" cy="${y}" r="${r}"/></g>`;
const moon = (x = 32, y = 30, s = 1) => `<path class="i-moon" transform="translate(${x - 32 * s} ${y - 30 * s}) scale(${s})" d="M42 34a14 14 0 1 1-14-19 11 11 0 0 0 14 19z"/>`;
const drops = (n = 3, cls = 'i-drop') => Array.from({ length: n }, (_, i) =>
  `<line class="${cls}" style="animation-delay:${i * .25}s" x1="${24 + i * 8}" y1="50" x2="${22 + i * 8}" y2="57"/>`).join('');
const flakes = () => Array.from({ length: 3 }, (_, i) =>
  `<circle class="i-flake" style="animation-delay:${i * .35}s" cx="${24 + i * 8}" cy="53" r="1.800"/>`).join('');
const BOLT = '<polygon class="i-bolt" points="34,40 27,52 33,52 30,62 41,47 35,47 38,40"/>';

export function icon(kind, isDay = true) {
  let g;
  switch (kind) {
    case 'clear': g = isDay ? sun(32, 32, 10) : moon(); break;
    case 'partly': g = (isDay ? sun(24, 24, 8) : moon(24, 24, .75)) + CLOUD; break;
    case 'cloudy': g = `<g transform="translate(-6 -6) scale(.8)">${CLOUD}</g>${CLOUD_D}`; break;
    case 'fog': g = `${CLOUD.replace('<path', '<path opacity=".8"')}<g class="i-fog"><line x1="16" y1="52" x2="48" y2="52"/><line x1="22" y1="58" x2="54" y2="58"/></g>`; break;
    case 'drizzle': g = CLOUD + drops(3, 'i-drop thin'); break;
    case 'rain': g = CLOUD_D + drops(4); break;
    case 'snow': g = CLOUD + flakes(); break;
    case 'storm': g = CLOUD_D + BOLT; break;
    default: g = CLOUD;
  }
  return `<svg class="wx-icon" viewBox="0 0 64 64" aria-hidden="true">${g}</svg>`;
}
