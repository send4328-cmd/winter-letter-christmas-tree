
// 背景音乐与祝福语音：先把音频取成 blob 再播，绕开内置浏览器对内联 / m4a 解码的限制。
// 播放被拦时不放弃：只要还没真正出声，每次点按都会重试，直到听见声音才撤掉监听。
const NOEL_GESTURES = ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'keydown'];

function prepareNoelAudio(audio) {
  if (!audio) return Promise.resolve();
  audio.setAttribute('preload', 'auto');
  audio.setAttribute('playsinline', '');
  audio.setAttribute('webkit-playsinline', '');
  try { audio.playsInline = true; } catch (error) { /* 老浏览器忽略 */ }
  if (audio.dataset.blobReady === '1') return Promise.resolve();
  if (audio.__noelBlobTask) return audio.__noelBlobTask;
  // 已经在正常播放就不要打断。
  if (!audio.paused && audio.currentTime > 0) return Promise.resolve();
  const source = audio.getAttribute('src') || audio.src;
  if (!source) return Promise.resolve();
  if (source.startsWith('blob:')) {
    audio.dataset.blobReady = '1';
    return Promise.resolve();
  }
  audio.__noelBlobTask = fetch(source, { cache: 'force-cache' })
    .then(response => {
      if (!response.ok) throw new Error('音频读取失败：' + response.status);
      return response.blob();
    })
    .then(blob => {
      if (!blob.size) throw new Error('音频内容为空');
      if (!audio.paused && audio.currentTime > 0) return;
      audio.src = URL.createObjectURL(blob);
      audio.load();
      audio.dataset.blobReady = '1';
    })
    .catch(error => {
      audio.__noelBlobTask = null;
      console.warn('音频没有转成 blob，继续使用原始地址。', error);
    });
  return audio.__noelBlobTask;
}

function noelAudible(audio) {
  return !!audio && !audio.paused && !audio.muted && audio.readyState >= 2;
}

function noelNotAllowed(error) {
  return !!error && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
}

// 背景音乐：进页面就播。被拦住时先静音起播，点按后立刻放开声音；
// 点「开启音乐」后 2 秒还没真正出声就退回可点击状态，不把按钮锁死在「加载中」。
function initSoundtrack(audio, button) {
  if (!audio || !button) return;
  audio.volume = .72;
  // 场景层靠它读播放进度，做音乐律动。
  window.__noelAudio = audio;
  let pending = false;
  let attempt = 0;
  let wanted = true;
  let blocked = false;
  let retrying = false;
  let lastGesture = 0;
  let pendingTimer = 0;
  let gestureArmed = false;

  const hint = document.createElement('button');
  hint.type = 'button';
  hint.className = 'music-toast';
  hint.textContent = '轻触画面 · 音乐就来';
  hint.hidden = true;
  (document.querySelector('.experience') || document.body).appendChild(hint);

  prepareNoelAudio(audio);

  function showState() {
    const audible = noelAudible(audio);
    if (pending) { button.textContent = '加载中…'; }
    else if (!wanted) { button.textContent = '开启音乐'; }
    else if (audible) { button.textContent = '关闭音乐'; }
    else if (!audio.paused && audio.muted) { button.textContent = '开启声音'; }
    else { button.textContent = '开启音乐'; }
    button.classList.toggle('is-calling', wanted && !audible);
    // 显示与否仍由 blocked / wanted / audible 决定；收信页打开期间只是额外收起，
    // 收信结束后再调一次 showState 就能按真实状态恢复，不会和 hidden 状态错乱。
    const letterUiOpen = document.documentElement.dataset.letterUi === 'open';
    hint.hidden = !(blocked && wanted && !audible) || letterUiOpen;
  }

  function releaseGestures() {
    if (!gestureArmed) return;
    gestureArmed = false;
    for (const type of NOEL_GESTURES) {
      window.removeEventListener(type, onGesture, true);
    }
  }

  function keepGestures() {
    if (gestureArmed) return;
    gestureArmed = true;
    for (const type of NOEL_GESTURES) {
      window.addEventListener(type, onGesture, true);
    }
  }

  function settleIfAudible() {
    if (!noelAudible(audio)) return false;
    blocked = false;
    releaseGestures();
    showState();
    return true;
  }

  async function play(withSound) {
    const current = ++attempt;
    pending = true;
    showState();
    window.clearTimeout(pendingTimer);
    pendingTimer = window.setTimeout(() => {
      if (current !== attempt || noelAudible(audio)) return;
      pending = false;
      blocked = true;
      keepGestures();
      showState();
    }, 2000);
    try {
      await prepareNoelAudio(audio);
      if (current !== attempt) return;
      if (audio.error) audio.load();
      audio.muted = !withSound;
      await audio.play();
      if (current !== attempt) {
        if (!wanted) audio.pause();
        return;
      }
      if (!withSound) {
        blocked = true;
        keepGestures();
      }
      settleIfAudible();
    } catch (error) {
      if (current !== attempt) return;
      if (noelNotAllowed(error) && withSound) {
        // 先静音起播，用户一碰就有声。
        audio.muted = true;
        try { await audio.play(); } catch (silentError) { /* 静音也被拦，等用户点按 */ }
        blocked = true;
        keepGestures();
      } else if (error.name === 'NotSupportedError') {
        button.title = '音乐加载失败，点按重试';
        blocked = true;
        keepGestures();
      }
    } finally {
      if (current === attempt) {
        window.clearTimeout(pendingTimer);
        pending = false;
        showState();
      }
    }
  }

  function pause() {
    attempt++;
    window.clearTimeout(pendingTimer);
    wanted = false;
    pending = false;
    blocked = false;
    audio.pause();
    releaseGestures();
    showState();
  }

  function onGesture() {
    if (!wanted || noelAudible(audio)) {
      if (noelAudible(audio)) releaseGestures();
      return;
    }
    const now = Date.now();
    if (retrying || now - lastGesture < 500) return;
    lastGesture = now;
    retrying = true;
    audio.muted = false;
    Promise.resolve(play(true)).finally(() => { retrying = false; });
  }

  audio.addEventListener('playing', settleIfAudible);
  audio.addEventListener('timeupdate', settleIfAudible);
  audio.addEventListener('pause', showState);
  audio.addEventListener('volumechange', () => {
    if (audio.muted) blocked = true;
    showState();
  });
  button.addEventListener('click', () => {
    if (pending) return;
    // 同一次点按已经被手势监听用来重试播放，不要再把它当成暂停操作。
    if (Date.now() - lastGesture < 600) return;
    if (wanted && !audio.paused && !audio.muted) pause();
    else {
      wanted = true;
      play(true);
    }
  });
  hint.addEventListener('click', onGesture);
  window.addEventListener('noel:letter-ui', showState);
  window.addEventListener('pageshow', () => { if (wanted && !noelAudible(audio)) play(true); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && wanted && !noelAudible(audio)) play(true);
  });

  play(true);
}

// 祝福播报：等星尘开始汇聚 Merry Christmas 时才响，只放一遍；
// 播报期间把背景音乐压轻，右上角「关闭祝福」可以立刻停掉。
// 起播被拦时保留按钮和「轻触画面 · 祝福就来」提示，任意点按都会重试。
function initGreeting(audio, button, background) {
  if (!audio || !button) return;
  audio.volume = .92;
  let armed = false;
  let played = false;
  let closed = false;
  let blocked = false;
  let ducked = false;
  let retrying = false;
  let lastGesture = 0;
  let ramp = 0;
  let gestureArmed = false;
  let blockedTimer = 0;

  const hint = document.createElement('button');
  hint.type = 'button';
  hint.className = 'music-toast greeting-toast';
  hint.textContent = '轻触画面 · 祝福就来';
  hint.hidden = true;
  (document.querySelector('.experience') || document.body).appendChild(hint);

  prepareNoelAudio(audio);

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

  function releaseGestures() {
    if (!gestureArmed) return;
    gestureArmed = false;
    for (const type of NOEL_GESTURES) {
      window.removeEventListener(type, onGesture, true);
    }
  }

  function keepGestures() {
    if (gestureArmed) return;
    gestureArmed = true;
    for (const type of NOEL_GESTURES) {
      window.addEventListener(type, onGesture, true);
    }
  }

  function showBlocked(show) {
    blocked = show;
    hint.hidden = !show;
    if (show) keepGestures();
    else releaseGestures();
  }

  function settleIfAudible() {
    if (audio.paused || audio.muted || audio.readyState < 2) return;
    duck(true);
    showBlocked(false);
    window.clearTimeout(blockedTimer);
  }

  async function start() {
    button.hidden = false;
    try {
      try { audio.currentTime = 0; } catch (error) { /* 忽略 */ }
      audio.muted = false;
      duck(true);
      await prepareNoelAudio(audio);
      if (closed) { duck(false); return; }
      if (audio.error) audio.load();
      await audio.play();
      if (closed) {
        try { audio.pause(); audio.currentTime = 0; } catch (error) { /* 忽略 */ }
        duck(false);
        return;
      }
      settleIfAudible();
    } catch (error) {
      duck(false);
      if (closed) return;
      showBlocked(true);
    }
  }

  function onGesture() {
    if (!played || closed || blocked === false) {
      if (!audio.paused && !audio.muted) showBlocked(false);
      return;
    }
    const now = Date.now();
    if (retrying || now - lastGesture < 500) return;
    lastGesture = now;
    retrying = true;
    audio.muted = false;
    start().finally(() => { retrying = false; });
  }

  button.addEventListener('click', () => {
    closed = true;
    window.clearTimeout(blockedTimer);
    showBlocked(false);
    try { audio.pause(); audio.currentTime = 0; } catch (error) { /* 忽略 */ }
    button.hidden = true;
    duck(false);
  });
  audio.addEventListener('playing', settleIfAudible);
  audio.addEventListener('timeupdate', settleIfAudible);
  audio.addEventListener('ended', () => {
    window.clearTimeout(blockedTimer);
    showBlocked(false);
    duck(false);
    button.hidden = true;
  });
  audio.addEventListener('pause', () => {
    if (!played || closed) return;
    duck(false);
  });

  window.__noelGreeting = {
    // 开场那一下点击就是解锁时机：静音试播再停，十几秒后的定时起播才不会被拦。
    prime() {
      if (armed || played) return;
      armed = true;
      const restore = () => {
        try { audio.pause(); audio.currentTime = 0; } catch (error) { /* 忽略 */ }
        audio.muted = false;
      };
      prepareNoelAudio(audio).then(() => {
        if (played || closed) return;
        audio.muted = true;
        const request = audio.play();
        if (request && request.then) request.then(restore, restore);
        else restore();
      });
    },
    play() {
      if (played || closed) return;
      played = true;
      window.clearTimeout(blockedTimer);
      blockedTimer = window.setTimeout(() => {
        if (!closed && !audio.paused && !audio.muted) return;
        if (closed) return;
        duck(false);
        showBlocked(true);
      }, 2500);
      start();
    },
    reset() {
      played = false;
      closed = false;
      window.clearTimeout(blockedTimer);
      showBlocked(false);
      try { audio.pause(); audio.currentTime = 0; } catch (error) { /* 忽略 */ }
      button.hidden = true;
      duck(false);
    },
    isPlaying: () => !audio.paused,
  };
}
