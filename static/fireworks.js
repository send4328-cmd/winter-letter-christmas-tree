<script>
// 粒子烟花：整页铺一层 canvas，用 screen 混合叠在场景上，只在上半天空绽放。
// 参考 tsparticles / fireworks-js 的「升空—炸开—重力下坠」结构，按本页的金绿配色重写。
function initFireworks(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { start() { }, stop() { }, reset() { }, isOn: () => false };
  const PALETTE = [
    [255, 214, 150], [255, 178, 108], [196, 236, 214],
    [150, 214, 255], [255, 236, 210], [188, 255, 214], [255, 160, 168]
  ];
  let dpr = 1, W = 1, H = 1;
  let sparks = [];
  let rockets = [];
  let flashes = [];
  let running = false;
  let on = false;
  let nextAt = 0;
  let last = 0;
  let raf = 0;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const rand = (a, b) => a + (b - a) * Math.random();

  function launch() {
    const x = rand(W * .12, W * .88);
    const topY = rand(H * .10, H * .40);
    rockets.push({
      x, y: H * 1.02, px: x, py: H * 1.02,
      vx: rand(-26, 26), vy: -(H * (.52 + rand(.04, .2))),
      target: topY, life: 0, hue: PALETTE[(Math.random() * PALETTE.length) | 0]
    });
  }

  function burst(x, y, base) {
    const n = 104 + ((Math.random() * 78) | 0);
    const spread = Math.min(W, H) * rand(.19, .33);
    const ring = Math.random() < .34;
    const tint = Math.random() < .45 ? PALETTE[(Math.random() * PALETTE.length) | 0] : base;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-.05, .05);
      const sp = ring ? spread * rand(.9, 1.04) : spread * Math.pow(Math.random(), .52);
      const jx = x + rand(-2.4, 2.4), jy = y + rand(-2.4, 2.4);
      sparks.push({
        x: jx, y: jy,
        px: jx, py: jy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * .92,
        life: 0,
        span: rand(.95, 1.75),
        tint: Math.random() < .22 ? PALETTE[(Math.random() * PALETTE.length) | 0] : tint,
        size: rand(1.0, 2.15),
        glint: Math.random() < .18
      });
    }
    if (sparks.length > 1900) sparks.splice(0, sparks.length - 1900);
    flashes.push({ x, y, life: 0, tint });
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || .016);
    last = now;

    // 拖尾：用 destination-out 轻擦一层，比逐帧清屏更有余晖
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,' + (on ? .26 : .5) + ')';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    if (on && now >= nextAt) {
      launch();
      if (Math.random() < .35) setTimeout(() => { if (on) launch(); }, rand(140, 420));
      nextAt = now + rand(800, 1900);
    }

    // 炸开瞬间的一下亮光，让单发烟花更有分量
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.life += dt;
      const k = 1 - f.life / .34;
      if (k <= 0) { flashes.splice(i, 1); continue; }
      const [fr, fg, fb] = f.tint;
      const radius = Math.min(W, H) * .13 * (.4 + .6 * (1 - k));
      const glow = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, radius);
      glow.addColorStop(0, `rgba(255,246,228,${(.24 * k).toFixed(3)})`);
      glow.addColorStop(.45, `rgba(${fr},${fg},${fb},${(.16 * k).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(f.x, f.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.life += dt;
      r.px = r.x; r.py = r.y;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.vy += 130 * dt;
      const [rr, gg, bb] = r.hue;
      ctx.strokeStyle = `rgba(${rr},${gg},${bb},.58)`;
      ctx.lineWidth = 1.6;
      // 只留最近一小截尾焰，低帧率时也不会拖成一条长直线
      const dx = r.x - r.px, dy = r.y - r.py;
      const reach = Math.min(1, 24 / (Math.hypot(dx, dy) || 1));
      ctx.beginPath();
      ctx.moveTo(r.x - dx * reach, r.y - dy * reach);
      ctx.lineTo(r.x, r.y);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,240,214,.75)`;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
      if (r.y <= r.target || r.vy > -30 || r.life > 2.4) {
        burst(r.x, r.y, r.hue);
        rockets.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life += dt;
      const k = p.life / p.span;
      if (k >= 1) { sparks.splice(i, 1); continue; }
      p.px = p.x; p.py = p.y;
      p.vx *= (1 - .95 * dt);
      p.vy = p.vy * (1 - .95 * dt) + 118 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const fade = (1 - k) * (1 - k);
      const flicker = p.glint ? (.55 + .45 * Math.sin(p.life * 26 + p.size * 9)) : 1;
      const [rr, gg, bb] = p.tint;
      const alpha = Math.min(1, fade * flicker * 1.3);
      ctx.strokeStyle = `rgba(${rr},${gg},${bb},${alpha.toFixed(3)})`;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      if (p.glint && k < .5) {
        ctx.fillStyle = `rgba(255,250,235,${(alpha * .7).toFixed(3)})`;
        ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
      }
    }
  }

  function start() {
    on = true;
    if (!running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    nextAt = performance.now() + 240;
  }
  function stop() {
    on = false;
  }
  function halt() {
    running = false;
    on = false;
    cancelAnimationFrame(raf);
    raf = 0;
    sparks.length = 0;
    rockets.length = 0;
    flashes.length = 0;
    ctx.clearRect(0, 0, W, H);
  }
  function reset() {
    sparks.length = 0;
    rockets.length = 0;
    flashes.length = 0;
    ctx.clearRect(0, 0, W, H);
  }

  return {
    start, stop, reset, halt,
    isOn: () => on,
    resume() { if (running) { on = true; nextAt = performance.now() + 300; } }
  };
}
</script>
