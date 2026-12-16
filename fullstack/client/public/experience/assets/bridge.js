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

  document.querySelector('#write-letter')?.addEventListener('click', () => {
    post({ type: 'noel:open-letter' });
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
    if (data.type === 'noel:share-pending') {
      mode = 'share';
      document.documentElement.dataset.mode = 'share';
      window.__noelLetter?.hold?.();
    }
    if (data.type === 'noel:set-draft') {
      window.__noelAlbum?.setDraftId?.(String(data.draftId || ''));
    }
    if (data.type === 'noel:delete-photos') {
      window.__noelAlbum?.removeMany?.(Array.isArray(data.ids) ? data.ids : []);
    }
    if (data.type === 'noel:shared-photos') {
      mode = 'share';
      document.documentElement.dataset.mode = 'share';
      window.__noelAlbum?.setRemotePhotos(Array.isArray(data.photos) ? data.photos : []);
      if (data.hasLetter) window.__noelLetter?.hold?.();
      else window.__noelLetter?.release?.();
    }
    if (data.type === 'noel:letter-start') {
      window.__noelLetter?.start?.(typeof data.name === 'string' ? data.name : '');
    }
    if (data.type === 'noel:share-error') {
      mode = 'share';
      document.documentElement.dataset.mode = 'share';
    }
    if (data.type === 'noel:letter-error') {
      window.__noelLetter?.release?.();
    }
    if (data.type === 'noel:letter-ui') {
      // 收信页打开时把底部提示收起来，避免和宿主层的「收下」按钮叠在一起
      if (data.open === true) document.documentElement.dataset.letterUi = 'open';
      else delete document.documentElement.dataset.letterUi;
      window.dispatchEvent(new CustomEvent('noel:letter-ui', { detail: { open: data.open === true } }));
    }
  });

  window.addEventListener('noel:album-change', event => {
    if (mode !== 'local') return;
    post({
      type: 'noel:album-change',
      photos: window.__noelAlbum?.list?.() ?? [],
      draftId: window.__noelAlbum?.draftId?.() ?? event.detail?.draftId ?? ''
    });
  });

  post({ type: 'noel:bridge-ready', mode });

  const album = window.__noelAlbum;
  if (album?.whenReady) {
    album.whenReady(photos => {
      post({
        type: 'noel:album-ready',
        mode,
        photos,
        draftId: album.draftId?.() ?? ''
      });
    });
  }
})();
