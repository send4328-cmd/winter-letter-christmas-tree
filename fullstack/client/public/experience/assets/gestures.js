
// 手势识别：MediaPipe Hands。张开手掌 / 捏合 → 星尘扩散；手掌左右移动 → 场景旋转。
// 引擎只在第一次点「手势」时下载，不用就不下载。素材走国内可直连的 npmmirror，
// 失败再退到 jsDelivr；两路都不通时给一张提示卡。
function initGestures(toggle, dock, video, overlay, stateLabel) {
  const SOURCES = [
    'https://registry.npmmirror.com/@mediapipe/hands/0.4.1675469240/files/',
    'https://fastly.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/'
  ];
  const CONNECTIONS = [
    [0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],
    [11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]
  ];
  const gesture = window.__noelGesture;
  const handCursor = document.createElement('div');
  handCursor.className = 'hand-cursor';
  handCursor.hidden = true;
  document.body.appendChild(handCursor);
  let on = false;
  let hands = null;
  let stream = null;
  let raf = 0;
  let lastSend = 0;
  let pinch = false;
  let loading = false;
  let answered = false;
  let errorTimer = 0;

  // 收起 / 展开画面：只隐藏摄像头画面，识别与手势交互照常进行。
  const closeBtn = dock.querySelector('.gesture-close');
  const restoreBtn = dock.querySelector('.gesture-restore');
  const minimize = min => dock.classList.toggle('is-min', min);
  closeBtn?.addEventListener('click', () => {
    if (dock.classList.contains('is-error')) {
      dismissError();
      return;
    }
    minimize(true);
  });
  restoreBtn?.addEventListener('click', () => minimize(false));
  dock.addEventListener('click', () => {
    if (!dock.classList.contains('is-error')) return;
    dismissError();
  });

  function say(text) { stateLabel.textContent = text; }

  function dismissError() {
    if (!dock.classList.contains('is-error') || dock.classList.contains('is-dismissing')) return;
    clearTimeout(errorTimer);
    dock.classList.add('is-dismissing');
    errorTimer = setTimeout(() => {
      dock.classList.remove('is-dismissing');
      teardown(false);
    }, 220);
  }

  function fail(text) {
    say(text);
    dock.classList.remove('is-min', 'is-dismissing');
    dock.classList.add('is-error');
    closeBtn?.setAttribute('title', '关闭提示');
    closeBtn?.setAttribute('aria-label', '关闭提示');
    clearTimeout(errorTimer);
    errorTimer = setTimeout(dismissError, 4800);
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = src;
      tag.async = true;
      tag.onload = resolve;
      tag.onerror = () => reject(new Error('load failed: ' + src));
      const timer = setTimeout(() => reject(new Error('timeout: ' + src)), 20000);
      tag.addEventListener('load', () => clearTimeout(timer));
      tag.addEventListener('error', () => clearTimeout(timer));
      document.body.appendChild(tag);
    });
  }

  function reset() {
    if (!gesture) return;
    pinch = false;
    gesture.present = false;
    gesture.burst = false;
    gesture.zoom = null;
    gesture.kind = 'IDLE';
    gesture.x = .5;
    gesture.y = .5;
    handCursor.hidden = true;
    handCursor.classList.remove('is-pinch');
  }

  function drawLandmarks(points) {
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(190,232,210,.85)';
    ctx.beginPath();
    for (const [a, b] of CONNECTIONS) {
      ctx.moveTo((1 - points[a].x) * overlay.width, points[a].y * overlay.height);
      ctx.lineTo((1 - points[b].x) * overlay.width, points[b].y * overlay.height);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,226,180,.95)';
    for (const p of points) {
      ctx.beginPath();
      ctx.arc((1 - p.x) * overlay.width, p.y * overlay.height, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function onResults(result) {
    if (!on || !gesture) return;
    answered = true;
    const list = result.multiHandLandmarks || [];
    const wantW = video.videoWidth || 320;
    const wantH = video.videoHeight || 240;
    if (overlay.width !== wantW || overlay.height !== wantH) {
      overlay.width = wantW;
      overlay.height = wantH;
    }
    if (!list.length) {
      reset();
      overlay.getContext('2d')?.clearRect(0, 0, overlay.width, overlay.height);
      say('未检测到手');
      return;
    }
    const points = list[0];
    drawLandmarks(points);
    const wrist = points[0], thumb = points[4], index = points[8];
    let reach = 0;
    for (const tip of [4, 8, 12, 16, 20]) {
      reach += Math.hypot(points[tip].x - wrist.x, points[tip].y - wrist.y);
    }
    reach /= 5;
    const pinchGap = Math.hypot(thumb.x - index.x, thumb.y - index.y);
    if (pinch) { if (pinchGap > .15) pinch = false; }
    else if (pinchGap < .08) { pinch = true; }
    const open = reach > .28 && !pinch;
    const fist = reach < .16;
    gesture.present = true;
    // 用食指尖做光标，捏合时更容易对准相框
    gesture.x = 1 - (points[8].x * .75 + points[9].x * .25);
    gesture.y = points[8].y * .75 + points[9].y * .25;
    gesture.kind = pinch ? 'PINCH' : open ? 'OPEN' : fist ? 'FIST' : 'HOVER';
    handCursor.hidden = false;
    handCursor.classList.toggle('is-pinch', pinch);
    handCursor.style.transform = 'translate3d(' + (gesture.x * window.innerWidth).toFixed(1) + 'px,'
      + (gesture.y * window.innerHeight).toFixed(1) + 'px,0)';
    // 张开＝星光扩散；对准相框捏合＝查看照片，松开捏合立即关闭。
    gesture.burst = open;
    gesture.zoom = pinch ? Math.min(1.24, Math.max(.80, 1 + (pinchGap - .085) * 3.2)) : null;
    say(pinch ? '捏合看照片 · 松开关闭' : open ? '张开 · 星光扩散' : fist ? '握拳 · 星光归位' : '手掌左右移动可旋转');
  }

  async function mount(base) {
    if (!window.Hands) await loadScript(base + 'hands.js');
    if (!window.Hands) throw new Error('mediapipe missing');
    const engine = new window.Hands({ locateFile: file => base + file });
    engine.setOptions({ maxNumHands: 1, modelComplexity: 1, minDetectionConfidence: .5, minTrackingConfidence: .5 });
    engine.onResults(onResults);
    // 预热：素材能不能真正跑起来，只有跑一次才知道。
    const warm = document.createElement('canvas');
    warm.width = 96; warm.height = 96;
    const wctx = warm.getContext('2d');
    wctx.fillStyle = '#101820'; wctx.fillRect(0, 0, 96, 96);
    await Promise.race([
      engine.send({ image: warm }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('engine stalled')), 20000))
    ]);
    return engine;
  }

  async function start() {
    clearTimeout(errorTimer);
    dock.classList.remove('is-error', 'is-dismissing');
    closeBtn?.setAttribute('title', '收起画面，手势照常识别');
    closeBtn?.setAttribute('aria-label', '收起画面');
    say('手势引擎加载中…');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        teardown(true);
        fail('摄像头没打开\n请允许摄像头权限后重试');
        return;
      }
      say('请求摄像头…');
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false
      });
      video.srcObject = stream;
      await video.play().catch(() => {});
      say('手势引擎加载中…');
      let lastError = null;
      for (const base of SOURCES) {
        try {
          hands = await mount(base);
          break;
        } catch (error) {
          lastError = error;
          try { hands?.close(); } catch (e) { /* ignore */ }
          hands = null;
          if (window.Hands) { /* 同一个 Hands 全局可复用，换源即可 */ }
        }
      }
      if (!hands) throw lastError || new Error('no engine');
      say('正在识别手势…');
      const pump = now => {
        if (!on) return;
        raf = requestAnimationFrame(pump);
        if (now - lastSend < 80) return;
        if (video.readyState < 2 || !hands) return;
        lastSend = now;
        hands.send({ image: video }).catch(() => {});
      };
      raf = requestAnimationFrame(pump);
    } catch (error) {
      const name = (error && error.name) || '';
      teardown(true);
      if (/NotAllowed|NotFound|NotReadable|Permission|Security/i.test(name)) {
        fail('摄像头没打开\n请允许摄像头权限后重试');
      } else {
        fail('手势引擎没能启动\n检查网络后点右上角重试');
      }
      console.warn('gesture init failed', error);
    }
  }

  function teardown(keepDock) {
    on = false;
    clearTimeout(errorTimer);
    dock.classList.remove('is-dismissing');
    cancelAnimationFrame(raf);
    raf = 0;
    if (stream) { stream.getTracks().forEach(track => track.stop()); stream = null; }
    video.srcObject = null;
    if (hands) { try { hands.close(); } catch (error) { /* 已经关掉时忽略 */ } hands = null; }
    reset();
    dock.hidden = !keepDock;
    if (!keepDock) {
      dock.classList.remove('is-error');
    }
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = '手势';
  }

  const stop = () => teardown(false);

  // 回到初始态：停掉摄像头与识别、清计时器和动画帧、UI 归零。幂等，任何刷新都从这里开始。
  function resetToInitial() {
    on = false;
    loading = false;
    answered = false;
    pinch = false;
    clearTimeout(errorTimer);
    errorTimer = 0;
    cancelAnimationFrame(raf);
    raf = 0;
    if (stream) { stream.getTracks().forEach(track => track.stop()); stream = null; }
    video.srcObject = null;
    if (hands) { try { hands.close(); } catch (error) { /* 已经关掉时忽略 */ } hands = null; }
    reset();
    dock.hidden = true;
    dock.classList.remove('is-error', 'is-dismissing', 'is-min');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = '手势';
    handCursor.hidden = true;
  }

  toggle.addEventListener('click', () => {
    if (on) { stop(); return; }
    if (loading) return;
    loading = true;
    on = true;
    answered = false;
    dock.hidden = false;
    dock.classList.remove('is-min');
    toggle.setAttribute('aria-pressed', 'true');
    toggle.textContent = '关闭手势';
    start().finally(() => { loading = false; });
  });

  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });

  // 刷新 / 关闭 / 跳转时立即熄灭摄像头，刷新后不会残留旧 stream。
  window.addEventListener('pagehide', resetToInitial);
  // 后退或前进走 bfcache 恢复页面时也回到初始态。
  window.addEventListener('pageshow', event => { if (event.persisted) resetToInitial(); });

  resetToInitial();
}
