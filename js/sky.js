// Live weather canvas: rain, snow, stars, drifting clouds, fog, lightning, sun glow
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createSky(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, kind = 'clear', day = true, wind = 0, parts = [], clouds = [], stars = [], flash = 0, nextBolt = 0, last = 0;

  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
  };
  const rnd = (a, b) => a + Math.random() * (b - a);

  function build() {
    const heavy = kind === 'storm' || kind === 'rain';
    const n = reduce ? 0 : kind === 'rain' ? 260 : kind === 'storm' ? 420 : kind === 'drizzle' ? 120 : kind === 'snow' ? 150 : 0;
    parts = Array.from({ length: n }, () => ({
      x: rnd(-100, W + 100), y: rnd(0, H), l: rnd(heavy ? 14 : 8, heavy ? 28 : 16), v: rnd(heavy ? 14 : 8, heavy ? 24 : 12),
      r: rnd(1, 3.2), ph: rnd(0, 6.28), s: rnd(.4, 1),
    }));
    const cn = { clear: 0, partly: 5, cloudy: 11, fog: 8, drizzle: 9, rain: 12, storm: 14, snow: 9 }[kind] ?? 6;
    clouds = Array.from({ length: cn }, () => ({
      x: rnd(-200, W), y: rnd(-20, H * .55), w: rnd(220, 520), v: rnd(.15, .5), a: rnd(.05, .14),
    }));
    stars = day || (kind !== 'clear' && kind !== 'partly') ? [] : Array.from({ length: reduce ? 60 : 160 }, () => ({
      x: rnd(0, W), y: rnd(0, H * .75), r: rnd(.3, 1.4), ph: rnd(0, 6.28),
    }));
  }

  function setMode(k, isDay, windKmh = 0) {
    kind = k; day = isDay; wind = Math.min(windKmh, 60) / 60;
    build();
  }

  function blob(c, dark, fog) {
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.w / 2);
    const rgb = fog ? '220,228,236' : dark ? '70,80,100' : day ? '255,255,255' : '150,165,200';
    const a = fog ? c.a * 1.6 : dark ? c.a * 2.2 : c.a;
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(c.x, c.y, c.w / 2, c.w / 4.5, 0, 0, 6.283); ctx.fill();
  }

  function frame(t) {
    const dt = Math.min((t - last) / 16.67, 3) || 1; last = t;
    ctx.clearRect(0, 0, W, H);

    // sun glow / moon glow
    if (kind === 'clear' || kind === 'partly') {
      const x = W * .82, y = H * .14, r = Math.max(W, H) * .5;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      if (day) { g.addColorStop(0, 'rgba(255,236,170,.55)'); g.addColorStop(.25, 'rgba(255,214,120,.18)'); g.addColorStop(1, 'rgba(255,200,100,0)'); }
      else { g.addColorStop(0, 'rgba(190,210,255,.35)'); g.addColorStop(.2, 'rgba(160,180,255,.10)'); g.addColorStop(1, 'rgba(160,180,255,0)'); }
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    // stars
    for (const s of stars) {
      const a = .35 + .65 * Math.abs(Math.sin(t / 900 + s.ph));
      ctx.fillStyle = `rgba(255,255,255,${a * .9})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
    }

    // clouds
    const dark = kind === 'storm' || kind === 'rain' || kind === 'cloudy';
    for (const c of clouds) {
      if (!reduce) { c.x += c.v * dt * (1 + wind * 3); if (c.x - c.w / 2 > W) c.x = -c.w / 2; }
      blob(c, dark, kind === 'fog');
    }

    // rain / drizzle
    if (kind === 'rain' || kind === 'storm' || kind === 'drizzle') {
      const slant = .15 + wind * .7;
      ctx.strokeStyle = day ? 'rgba(210,228,255,.45)' : 'rgba(180,205,255,.4)';
      ctx.lineWidth = kind === 'drizzle' ? .8 : 1.2; ctx.lineCap = 'round';
      ctx.beginPath();
      for (const p of parts) {
        p.y += p.v * dt; p.x += p.v * slant * dt;
        if (p.y > H) { p.y = -p.l; p.x = rnd(-100, W + 100); }
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.l * slant, p.y - p.l);
      }
      ctx.stroke();
    }

    // snow
    if (kind === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const p of parts) {
        p.y += p.s * 1.6 * dt; p.x += Math.sin(t / 1200 + p.ph) * .6 + wind * 2 * dt;
        if (p.y > H + 5) { p.y = -5; p.x = rnd(0, W); }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      }
    }

    // lightning
    if (kind === 'storm' && !reduce) {
      if (t > nextBolt) { flash = 1; nextBolt = t + rnd(2500, 8000); }
      if (flash > .01) { ctx.fillStyle = `rgba(220,230,255,${flash * .45})`; ctx.fillRect(0, 0, W, H); flash *= .86; }
    }

    if (!reduce) requestAnimationFrame(frame);
  }

  addEventListener('resize', () => { clearTimeout(resize.t); resize.t = setTimeout(resize, 150); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !reduce) { last = performance.now(); requestAnimationFrame(frame); } });
  resize();
  requestAnimationFrame(frame);
  return { setMode, redraw: () => reduce && frame(performance.now()) };
}
