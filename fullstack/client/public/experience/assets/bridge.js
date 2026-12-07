// 页面与宿主的桥：本地模式把相册变化交给外层同步分享，分享模式接收远端照片。
(function initNoelBridge() {
  'use strict';
  const params = new URLSearchParams(window.location.search);
  const injectedMode = window.__NOEL_MODE__;
  let mode = injectedMode === 'share' || (!injectedMode && params.get('mode') === 'share') ? 'share' : 'local';
  function post(payload) {
    try { window.parent.postMessage(payload, '*'); } catch (error) { /* 忽略 */ }
  }

  if (mode === 'share') document.documentElement.dataset.mode = 'share';

  document.querySelector('#share-toggle')?.addEventListener('click', () => {
    post({ type: 'noel:open-share' });
  });

  document.querySelector('#write-own')?.addEventListener('click', () => {
    document.querySelectorAll('audio').forEach(audio => {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch (error) { /* 忽略未加载完成的音频 */ }
    });
    window.__noelGreeting?.reset?.();
    post({ type: 'noel:write-own' });
  });

  window.addEventListener('message', event => {
    if (event.source !== window.parent) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'noel:shared-photos') {
      mode = 'share';
      document.documentElement.dataset.mode = 'share';
      window.__noelAlbum?.setRemotePhotos(Array.isArray(data.photos) ? data.photos : []);
    }
    if (data.type === 'noel:share-error') {
      mode = 'share';
      document.documentElement.dataset.mode = 'share';
    }
  });

  window.addEventListener('noel:album-change', () => {
    if (mode !== 'local') return;
    post({ type: 'noel:album-change', photos: window.__noelAlbum?.list?.() ?? [] });
  });

  post({ type: 'noel:bridge-ready', mode });

  const album = window.__noelAlbum;
  if (album?.whenReady) {
    album.whenReady(photos => {
      post({ type: 'noel:album-ready', mode, photos });
    });
  }
})();
