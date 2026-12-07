<script>

(function start() {
  'use strict';
  const status = document.querySelector('#startup-note');
  const replay = document.querySelector('#replay');
  const canvas = document.querySelector('#tree-canvas');
  const cleanup = [];
  let mode = 'webgl';
  const session = {
    onStop(fn) { cleanup.push(fn); },
    guard(fn) {
      return (...args) => {
        if (mode !== 'webgl') return;
        try { fn(...args); } catch (error) { useCanvas2D(error); }
      };
    }
  };

  function useCanvas2D(cause) {
    if (mode !== 'webgl') return;
    mode = 'canvas2d';
    console.warn('圣诞树已切换到兼容动画。', cause);
    for (const stop of cleanup.reverse()) {
      try { stop(); } catch (error) { console.warn(error); }
    }
    const next = canvas.cloneNode(false);
    canvas.replaceWith(next);
    document.body.classList.add('compatible-tree');
    try {
      startCompatibleTree(next, replay);
      status.hidden = true;
    } catch (error) {
      mode = 'unavailable';
      console.error(error);
      status.textContent = '此窗口无法绘制动画。请下载这个 HTML，用独立的 Edge 或 Chrome 窗口打开。';
      status.hidden = false;
    }
  }
  function contextLost(event) {
    event.preventDefault();
    useCanvas2D('WebGL context lost');
  }
  canvas.addEventListener('webglcontextlost', contextLost);
  session.onStop(() => canvas.removeEventListener('webglcontextlost', contextLost));
  try {
    const soundtrack = document.querySelector('#soundtrack');
    const greeting = document.querySelector('#greeting-audio');
    initSoundtrack(soundtrack, document.querySelector('#music-toggle'));
    initGreeting(greeting, document.querySelector('#greeting-toggle'), soundtrack);
    // 后台把内联的 data: 音频换成 blob 地址（小米、夸克这类浏览器对超大 data URI 支持不稳），
    // 换完如果还没播起来，播放器自己会在 loadeddata 时重试。
    prepareAudio(soundtrack);
    prepareAudio(greeting);
  } catch (error) { console.warn('音乐暂未启动。', error); }
  try {
    startFullTree(session);
    if (mode === 'webgl') status.hidden = true;
  } catch (error) { useCanvas2D(error); }
  try {
    initGestures(
      document.querySelector('#gesture-toggle'),
      document.querySelector('#gesture-dock'),
      document.querySelector('#gesture-video'),
      document.querySelector('#gesture-canvas'),
      document.querySelector('#gesture-state'));
  } catch (error) { console.warn('手势识别暂未启动。', error); }
})();

</script>
  </body>
</html>
