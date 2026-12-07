<script>
// 内联的 data: 音频在小米、夸克这类内置浏览器里经常加载不出来（大体积 data URI 支持不稳），
// 先转成 blob: 地址再播，循环、跳转、时长读取都会可靠很多。
async function prepareAudio(audio, force) {
  if (!audio) return;
  audio.preload = 'auto';
  audio.setAttribute('playsinline', '');
  audio.setAttribute('webkit-playsinline', '');
  try {
    const src = audio.getAttribute('src') || '';
    if (!src.startsWith('data:')) return;
    const response = await fetch(src);
    const blob = await response.blob();
    if (!blob || !blob.size) return;
    // 已经在放了就别打断；被强制重试时（一直卡在加载中）无论如何都换掉。
    if (!force && !audio.paused && !audio.error) return;
    audio.src = URL.createObjectURL(blob);
    audio.load();
  } catch (error) { /* 转不了就继续用原来的 data URI */ }
}

// 背景音乐：进页面就播。先直接要声音；浏览器拦“带声音的自动播放”时，先静音播起来，
// 之后任何一次点按 / 触摸都会重新尝试放开声音，直到真的出声为止。
function initSoundtrack(audio, button) {
  audio.volume = .72;
  // 场景层靠它读播放进度，做音乐律动。
  window.__noelAudio = audio;
  let pending = false;
  let attempt = 0;
  let wanted = true;
  let watchdog = 0;
  let recovered = 0;
  let pendingAt = 0;

  // 被浏览器拦下时给一条轻提示，点哪儿都能开声，不用非点右上角。
  const hint = document.createElement('button');
  hint.type = 'button';
  hint.className = 'music-toast';
  hint.textContent = '轻触画面 · 音乐就来';
  hint.hidden = true;
  (document.querySelector('.experience') || document.body).appendChild(hint);

  function silent() { return wanted && !pending && (audio.paused || audio.muted); }
  const loading = () => pending && performance.now() - pendingAt < 2200;

  function showState() {
    const muted = silent();
    if (loading()) { button.textContent = '加载中…'; }
    else if (!wanted) { button.textContent = '开启音乐'; }
    else if (audio.paused) { button.textContent = '开启音乐'; }
    else if (audio.muted) { button.textContent = '开启声音'; }
    else { button.textContent = '关闭音乐'; }
    button.classList.toggle('is-calling', muted);
    hint.hidden = !muted;
  }

  // 只要还没真出声，每次点按都再试一次；出声之后才把监听摘掉。
  const GESTURES = ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'keydown'];
  function stopGestures() {
    for (const type of GESTURES) window.removeEventListener(type, nudge, true);
  }
  function nudge() {
    if (!wanted) { showState(); return; }
    if (audio.muted) audio.muted = false;
    if (audio.paused) {
      const request = audio.play();
      if (request && request.catch) {
        request.catch(() => { if (audio.paused) audio.muted = true; showState(); });
      }
    } else if (!audio.muted) {
      stopGestures();
    }
    showState();
  }
  for (const type of GESTURES) window.addEventListener(type, nudge, true);

  function play(withSound) {
    const current = ++attempt;
    pending = true;
    pendingAt = performance.now();
    if (audio.error) { try { audio.load(); } catch (error) { /* 忽略 */ } }
    audio.muted = !withSound;
    showState();
    // 小米、夸克、UC 偶尔会卡在“加载中”不动：play() 既不 resolve 也不 reject。
    // 这里加一个看门狗，卡住就清掉状态、换成 blob 地址重来，按钮不会永远显示“加载中”。
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      if (current !== attempt) return;
      if (audio.readyState >= 2 && !audio.paused) return;
      pending = false;
      showState();
      if (recovered > 0) return;
      recovered++;
      prepareAudio(audio, true).then(() => {
        if (wanted && current === attempt) play(true);
      });
    }, 2600);
    const start = audio.play();
    if (!start || !start.then) { clearTimeout(watchdog); pending = false; showState(); return; }
    start.then(() => {
      if (current !== attempt) return;
      clearTimeout(watchdog);
      pending = false;
      showState();
      if (!audio.muted && !audio.paused) stopGestures();
    }, error => {
      if (current !== attempt) return;
      clearTimeout(watchdog);
      pending = false;
      if (error && error.name === 'NotSupportedError') button.title = '音乐加载失败，点按重试';
      // 带声音被拒：先静音播着，之后任意点按会再放开声音。
      if (withSound && !audio.muted) {
        audio.muted = true;
        const fallback = audio.play();
        if (fallback && fallback.catch) fallback.catch(() => {});
      }
      showState();
    });
  }

  function pause() {
    attempt++;
    wanted = false;
    pending = false;
    audio.pause();
    stopGestures();
    showState();
  }

  audio.addEventListener('playing', () => {
    button.title = audio.getAttribute('aria-label') || '';
    showState();
    if (!audio.muted) stopGestures();
  });
  audio.addEventListener('pause', showState);
  audio.addEventListener('volumechange', showState);
  audio.addEventListener('canplay', () => { if (wanted && audio.paused && !pending) play(true); });
  audio.addEventListener('loadeddata', () => { if (wanted && audio.paused && !pending) play(true); });
  // 解码/加载直接报错时，换成 blob 地址再试一次。
  audio.addEventListener('error', () => {
    if (!wanted || recovered > 1) return;
    recovered++;
    prepareAudio(audio, true).then(() => { if (wanted) play(true); });
  });
  button.addEventListener('click', event => {
    event.stopPropagation();
    if (loading()) return;
    if (wanted && !audio.paused) pause();
    else { wanted = true; play(true); }
  });
  // 兜底刷新：无论 play() 卡在什么状态，按钮上的“加载中”最多亮两秒多就会回到可点状态。
  setInterval(showState, 600);
  window.__audioState = () => ({
    pending, pendingAt: Math.round(pendingAt), recovered, attempt,
    paused: audio.paused, muted: audio.muted, ready: audio.readyState, label: button.textContent
  });
  // 有些内置浏览器（比如豆包、小米、夸克的内置容器）会在页面稳定后才放行自动播放，多试几次。
  const retry = () => { if (wanted && silent()) play(true); };
  for (const delay of [300, 1200, 3000, 6000]) setTimeout(retry, delay);
  window.addEventListener('pageshow', retry);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) retry(); });
  play(true);
}

// 祝福播报：等星尘开始汇聚 Merry Christmas 时才响，只放一遍；
// 播报期间把背景音乐压轻，右上角「关闭祝福」可以立刻停掉。
function initGreeting(audio, button, background) {
  audio.volume = .92;
  let played = false;
  let closed = false;
  let ducked = false;
  let ramp = 0;
  let wantPlay = false;
  let blocked = false;
  let gWatch = 0;
  let gRecovered = 0;

  const hint = document.createElement('button');
  hint.type = 'button';
  hint.className = 'music-toast';
  hint.textContent = '轻触画面 · 祝福就来';
  hint.hidden = true;
  (document.querySelector('.experience') || document.body).appendChild(hint);

  // 压轻/恢复都走一小段淡出淡入，不会突然跳音量。
  const fadeTo = (target, duration = 900) => {
    if (!background) return;
    cancelAnimationFrame(ramp);
    const from = background.volume;
    const started = performance.now();
    const step = now => {
      const k = Math.min(1, (now - started) / duration);
      const eased = k * k * (3 - 2 * k);
      background.volume = Math.max(0, Math.min(1, from + (target - from) * eased));
      if (k < 1) ramp = requestAnimationFrame(step);
    };
    ramp = requestAnimationFrame(step);
  };

  const duck = on => {
    if (!background) return;
    if (on && !ducked) {
      ducked = true;
      background.dataset.baseVolume = background.volume;
      fadeTo(.24, 1100);
    } else if (!on && ducked) {
      ducked = false;
      fadeTo(Number(background.dataset.baseVolume || .72), 1200);
    }
  };

  const reveal = () => {
    blocked = false;
    hint.hidden = true;
    if (!closed) button.hidden = false;
  };

  // 播报被浏览器拦下或卡在加载时，任意一次点按都再试一次，直到真的响起来。
  function attempt() {
    if (!wantPlay || closed) return;
    if (!audio.paused) { reveal(); return; }
    if (audio.muted) audio.muted = false;
    clearTimeout(gWatch);
    gWatch = setTimeout(() => {
      if (closed || !wantPlay || !audio.paused) return;
      blocked = true;
      hint.hidden = false;
      if (gRecovered > 1) return;
      gRecovered++;
      prepareAudio(audio, true).then(() => { if (wantPlay && !closed) attempt(); });
    }, 2600);
    const request = audio.play();
    if (request && request.then) {
      request.then(() => { clearTimeout(gWatch); reveal(); }, () => {
        clearTimeout(gWatch);
        blocked = true;
        hint.hidden = false;
      });
    } else { clearTimeout(gWatch); reveal(); }
  }
  for (const type of ['pointerdown', 'touchstart', 'click', 'keydown']) {
    window.addEventListener(type, () => { if (blocked) attempt(); }, true);
  }

  button.addEventListener('click', event => {
    event.stopPropagation();
    closed = true;
    wantPlay = false;
    blocked = false;
    hint.hidden = true;
    try { audio.pause(); audio.currentTime = 0; } catch (error) { /* 忽略 */ }
    button.hidden = true;
    duck(false);
  });
  audio.addEventListener('playing', reveal);
  audio.addEventListener('canplay', () => { if (wantPlay && audio.paused && !closed) attempt(); });
  audio.addEventListener('ended', () => { duck(false); button.hidden = true; });
  audio.addEventListener('pause', () => { if (!blocked) duck(false); });

  window.__noelGreeting = {
    // 开场那一下点击就是解锁时机：静音试播再停，十几秒后的定时起播才不会被拦。
    prime() {
      if (played || closed || wantPlay) return;
      const restore = () => {
        try { audio.pause(); audio.currentTime = 0; } catch (error) { /* 忽略 */ }
        audio.muted = false;
      };
      audio.muted = true;
      const request = audio.play();
      if (request && request.then) request.then(restore, restore);
      else restore();
    },
    play() {
      if (played || closed) return;
      played = true;
      wantPlay = true;
      audio.muted = false;
      try { audio.currentTime = 0; } catch (error) { /* 忽略 */ }
      duck(true);
      attempt();
    },
    reset() {
      played = false;
      closed = false;
      wantPlay = false;
      blocked = false;
      hint.hidden = true;
      try { audio.pause(); audio.currentTime = 0; } catch (error) { /* 忽略 */ }
      button.hidden = true;
      duck(false);
    },
    isPlaying: () => !audio.paused,
  };
}
</script>
<script>
function startCompatibleTree(canvas, replayButton) {
  'use strict';
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('此浏览器无法启动 Canvas 2D。');

  function makeTree() {
    const points = [];
    const foliage = ["#47686b", "#668698", "#97b2b9", "#aebbd0", "#d5e2dc"];
    const lamps = ["#f3d4a2", "#95d6ed", "#df8b97"];
    function add(radius, angle, y, color, size, lane, glow = false) {
      const seed = random();
      points.push({
        x: radius * Math.cos(angle), y, z: radius * Math.sin(angle) * .86,
        color, size, glow, seed, sweep: lane * TAU / 5 + .3 * seed,
        start: 4.7 + .58 * (1 - y) + .58 * seed,
        duration: 1.12 + 1.65 * (1 - y) + .22 * seed
      });
    }

    // 相邻粒子共享分枝的弯曲方向，空隙便会沿着枝层自然出现。
    for (let tier = 0; tier < 13; tier++) {
      const level = tier / 13;
      const branches = Math.round(14 - 7 * level);
      for (let branch = 0; branch < branches; branch++) {
        const bearing = tier * 2.4 + TAU * (branch + .33 * random()) / branches;
        const reach = .36 * (1 - level) ** .83 * (.83 + .17 * random());
        const count = Math.ceil(26 + 43 * (1 - level));
        for (let i = 0; i < count; i++) {
          const along = Math.sqrt(random());
          const offset = (random() + random() - 1) * (1 - .45 * along);
          const angle = bearing + .62 * (1 - along) + .55 * offset;
          const height = .158 + .842 * level;
          const y = height + (1 - level) * (.064 * (1 - along) - .055 * along ** 2 + .055 * offset);
          const tone = Math.floor(random() ** 1.65 * foliage.length);
          add(reach * along, angle, y, foliage[tone], .0013 + random() * .0021, 0);
        }
      }
    }
    // 内层尘雾衔接枝层，外缘仍能分辨出独立的银色光点。
    for (let i = 0; i < 2600; i++) {
      const h = random() ** 1.2;
      const radius = .24 * (1 - h) * Math.sqrt(random());
      const angle = TAU * random();
      add(radius, angle, .12 + .88 * h, foliage[i % 3], .0020, 0);
    }
    for (let i = 0; i < 520; i++) {
      const h = (i + random()) / 520;
      const radius = .35 * (1 - h) ** .83;
      const color = i % 12 === 0 ? 1 + i / 12 % 2 : 0;
      const glow = color !== 0 || i % 29 === 0;
      add(radius, h * TAU * 4.2 + .3, .127 + .866 * h, lamps[color],
          glow ? .0038 : .0017, color + 1, glow);
    }
    for (let i = 0; i < 320; i++) {
      const h = random();
      const color = i % 5 ? "#94664f" : "#d59468";
      add(.018 + .009 * (1 - h), random() * TAU, .14 * h, color, .0016, 4);
    }
    return points.sort((a, b) => a.z - b.z);
  }

  function drawTree(ctx, tree, t, project, scale) {
    if (t < 4.7) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of tree) {
      if (t <= p.start) continue;
      const u = smooth(p.start, p.start + p.duration, t);
      let {x, y, z} = p;
      if (u < 1) {
        const arc = Math.sin(Math.PI * u);
        const curl = p.sweep + 4.2 * u + 1.4 * y;
        const spread = (.15 + .32 * (1 - y)) * arc;
        x = u * x + Math.cos(curl) * spread;
        z = u * z + Math.sin(curl) * spread;
        y = 1.02 + u * (y - 1.02) + .11 * arc;
      }
      const at = project(x, y, z);
      const width = Math.max(.65, scale * p.size);
      const pulse = .79 + .21 * Math.sin(t * 1.8 + p.seed * 32);
      const alpha = Math.min(1, u * 6) * pulse * (.72 + .65 * z);
      ctx.fillStyle = p.color;
      if (p.glow) {
        ctx.globalAlpha = alpha * .12;
        ctx.beginPath();
        ctx.arc(at.x, at.y, width * 2.1, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = alpha;
      ctx.fillRect(at.x - width / 2, at.y - width / 2, width, width);
    }
    ctx.restore();
  }

  // 背景光幕与字形只采样一次；动画时移动光幕，让字粒飞回采样点。
  function makeSky() {
    const veil = document.createElement('canvas');
    veil.width = 900;
    veil.height = 320;
    const brush = veil.getContext('2d');
    for (let i = 0; i < 1600; i++) {
      const x = random(), fold = Math.sin(9 * x + 1.4 * Math.sin(5 * x));
      const foot = 223 + 40 * fold + 24 * Math.sin(17 * x);
      const length = 28 + 105 * (.5 + .5 * Math.sin(13 * x + .8)) ** 2;
      brush.fillStyle = x < .64 ? '#7ca6ae' : '#8f85b7';
      for (let j = 0; j < 19; j++) {
        const rise = random(), bend = rise * (9 * fold + 11 * rise);
        brush.globalAlpha = (.10 + .40 * random()) * (1 - rise) ** 2;
        brush.fillRect(x * 900 + bend, foot - rise * length, .65 + random(), 1 + 2 * rise);
      }
    }
    const mask = document.createElement('canvas');
    mask.width = 580;
    mask.height = 100;
    const ink = mask.getContext('2d');
    ink.font = 'italic 66px Georgia, "Times New Roman", serif';
    ink.textBaseline = 'middle';
    ink.textAlign = 'center';
    ink.fillText('Merry Christmas', 290, 51);
    const pixels = ink.getImageData(0, 0, 580, 100).data, letters = [];
    for (let y = 1; y < 99; y += 2) {
      for (let x = 1; x < 579; x += 2) {
        if (pixels[4 * (580 * y + x) + 3] > 84 && random() > .14)
          letters.push({x: x + random(), y: y + random(), seed: random()});
      }
    }
    const motes = Array.from({length: 340}, () => ({u: random(), v: random(), z: random()}));
    const halo = Array.from({length: 540}, () => ({angle: random() * TAU, drift: random()}));
    return {veil, letters, motes, halo};
  }

  function drawSky(ctx, sky, t, w, h, scale, top) {
    const lit = smooth(9.8, 11.4, t);
    ctx.fillStyle = '#050910';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    if (lit > 0) {
      ctx.globalAlpha = lit * .85;
      ctx.drawImage(sky.veil, -w * .05, h * (-.06 + .02 * Math.sin(t * .13)), w * 1.1, h * .65);
      ctx.globalAlpha = lit * .34;
      ctx.drawImage(sky.veil, -w * .24, h * (.04 + .025 * Math.cos(t * .17)), w * 1.4, h * .76);
      ctx.globalAlpha = lit;
      for (let ridge = 0; ridge < 2; ridge++) {
        ctx.fillStyle = ridge ? '#050910' : '#09121b';
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let i = 0; i <= 38; i++) {
          const x = i / 38, edge = .05 * Math.sin(12*x + ridge) + .018 * Math.sin(45*x + 2*ridge);
          ctx.lineTo(w * x, h * (.58 + .1 * ridge + edge + .012 * Math.cos(i * 2.5)));
        }
        ctx.lineTo(w, h);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#bfd5e0';
    for (const {u, v, z} of sky.motes) {
      const x = w * u + Math.sin(t * .19 + v * 17) * (3 + 9*z);
      const y = ((v + t * (.006 + .016*z)) % 1) * h;
      ctx.globalAlpha = .09 + .36 * z * (.7 + .3 * Math.cos(t + u * 15));
      ctx.fillRect(x, y, .5 + z, .8 + 1.5*z);
    }
    const age = (t - 9.8) / 2.1;
    if (age > 0 && age < 1) {
      const radius = (1 - (1 - age) ** 2) * Math.max(w * .78, scale);
      ctx.fillStyle = '#c4eced';
      for (const {angle, drift} of sky.halo) {
        const depth = Math.sin(angle), r = radius * (.96 + .09 * drift) / (1 - .27 * depth);
        const x = top.x + r * Math.cos(angle);
        const y = top.y + r * (.31 * depth - .14 + .055 * Math.cos(angle));
        ctx.globalAlpha = Math.sin(Math.PI * age) ** .5 * (.16 + .66 * drift);
        ctx.fillRect(x, y, 1 + 2 * drift, 1 + drift);
      }
    }
    ctx.restore();
  }

  function drawFinale(ctx, sky, t, w, h, scale, top, base) {
    if (t < 9.65) return;
    const radius = Math.max(5, scale * .021), star = smooth(9.65, 10, t);
    ctx.save();
    ctx.globalAlpha = star;
    ctx.shadowColor = '#edd0a5';
    ctx.shadowBlur = radius * (1.2 + .22 * Math.sin(t));
    ctx.fillStyle = '#ffebc0';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2, r = radius * (i % 2 ? .42 : 1);
      ctx.lineTo(top.x + r * Math.cos(a), top.y + r * Math.sin(a));
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    const wide = w >= h * 1.24, cx = wide ? .77*w : .5*w, cy = wide ? .62*h : .865*h;
    const size = Math.min(w * (wide ? .42 : .91), wide ? 635 : 530) / 580;
    ctx.restore();
  }

  const TAU = Math.PI * 2;
  const clamp01 = v => Math.max(0, Math.min(1, v));
  function smooth(start, end, v) {
    const p = clamp01((v - start) / (end - start));
    return p * p * (3 - 2 * p);
  }
  let seed = 1225;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const tree = makeTree();
  const sky = makeSky();
  const colors = ['#a8caca', '#efc48d', '#a8c8ed', '#cf829b'];
  const sparks = Array.from({length: 640}, (_, i) => ({
    lane: i % 8, lag: random(), drift: random() * TAU, size: 0.3 + random()
  }));

  // Several smaller helices twist around the same sweeping S-curve.
  function flight(p, lane) {
    const spread = Math.pow(Math.max(0, Math.sin(Math.PI * p)), 0.82);
    const turn = TAU * (2.55 * p - 0.035 * Math.sin(TAU * p));
    const twist = turn * 1.65 + lane * TAU / 8;
    return {
      x: spread * (0.21 * Math.sin(turn) + 0.044 * Math.cos(twist)),
      y: 0.06 + 0.96 * p + 0.018 * spread * Math.sin(twist),
      z: spread * (0.15 * Math.cos(turn) + 0.049 * Math.sin(twist))
    };
  }

  function drawFlight(t, project, scale) {
    if (t > 5.35) return;
    const p = clamp01((t - 1.35) / 3.55);
    const release = smooth(1.1, 1.75, t);
    const fade = 1 - smooth(4.84, 5.35, t);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of sparks) {
      const tail = Math.min(p, 0.19) * s.lag;
      const head = flight(p - tail, s.lane);
      const orbit = s.drift + 1.3 * t;
      const drift = (1 - release) * (0.025 + 0.22 * s.lag);
      const fringe = (0.004 + 0.021 * s.lag) * release;
      const x = head.x + drift * Math.sin(orbit) + fringe * Math.cos(orbit * 2);
      const y = head.y + drift * 0.45 * Math.sin(orbit * 1.3) + fringe * Math.sin(orbit);
      const point = project(x, y, head.z + drift * Math.cos(orbit));
      const r = (0.5 + 0.001 * scale) * s.size;
      ctx.fillStyle = colors[s.lane % 4];
      ctx.globalAlpha = fade * (0.12 + 0.7 * (1 - s.lag)) * (0.3 + 0.7 * release);
      ctx.fillRect(point.x, point.y, r, r);
    }
    ctx.globalAlpha = fade * release;
    for (let lane = 0; lane < 8; lane++) {
      const lead = flight(p, lane);
      const point = project(lead.x, lead.y, lead.z);
      ctx.shadowColor = ctx.fillStyle = colors[lane % 4];
      ctx.shadowBlur = 6;
      ctx.fillRect(point.x - 1, point.y - 1, 2, 2);
    }
    ctx.restore();
  }

  // A final current rises through the trunk and reaches the star at 9.8 seconds.
  function drawCrest(t, project, scale) {
    if (t < 8.65 || t > 10) return;
    const head = clamp01((t - 8.65) / 1.15);
    ctx.save();
    ctx.fillStyle = '#ffe0ad';
    for (const s of sparks.slice(0, 125)) {
      const height = Math.max(0, head - 0.17 * s.lag);
      const radius = (1 - height) * (0.016 + 0.06 * s.lag);
      const turn = TAU * height * 2 + s.drift;
      const at = project(radius * Math.cos(turn), height, radius * Math.sin(turn));
      ctx.globalAlpha = (1 - s.lag) * (1 - smooth(9.8, 10, t));
      ctx.fillRect(at.x, at.y, Math.max(1, scale * .002), 1.5);
    }
    ctx.restore();
  }

  let started = performance.now(), frame = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function paint(now) {
    const t = motion.matches ? 17 : (now - started) / 1000;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const wide = w >= 1.24 * h;
    const settle = smooth(3.25, 7.55, t);
    const scale = Math.min(h * (wide ? 0.77 : 0.62), w * 1.14) * (1.47 - 0.47 * settle);
    const lead = flight(clamp01((t - 1.47) / 3.55), 0);
    const follow = (1 - settle) * smooth(1.05, 1.95, t);
    const centerX = w * (0.5 - (wide ? 0.13 * settle : 0));
    const baseY = h * (0.61 + (wide ? 0.28 : 0.14) * settle);
    const yaw = -0.25 + 0.57 * smooth(1.1, 5.6, t) + 0.07 * Math.sin(t * 0.22);
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    function project(x, y, z) {
      const depth = x * sin + z * cos;
      const lens = 1 / (1 - depth * 0.31);
      return {
        x: centerX + (x * cos - z * sin - lead.x * follow * 0.67) * scale * lens,
        y: baseY - (y - lead.y * follow * 0.81 - depth * 0.09) * scale * lens,
        depth
      };
    }
    const top = project(0, 1, 0), base = project(0, 0, 0);
    drawSky(ctx, sky, t, w, h, scale, top);
    drawTree(ctx, tree, t, project, scale);
    drawFlight(t, project, scale);
    drawCrest(t, project, scale);
    drawFinale(ctx, sky, t, w, h, scale, top, base);
    if (!motion.matches) frame = requestAnimationFrame(paint);
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    cancelAnimationFrame(frame);
    paint(performance.now());
  }
  function replay() {
    started = performance.now();
    resize();
  }
  resize();
  window.addEventListener('resize', resize);
  motion.addEventListener('change', resize);
  replayButton.addEventListener('click', replay);
  return function stopCompatibleTree() {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', resize);
    motion.removeEventListener('change', resize);
    replayButton.removeEventListener('click', replay);
  };
}

</script>

