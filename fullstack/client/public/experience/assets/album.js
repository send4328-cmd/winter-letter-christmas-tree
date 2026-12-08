// 回忆相册：上传的照片压缩后存进 IndexedDB，帧动画那边订阅列表变化重建相框。
// 分享版：最多 10 张、单张不超过 15MB；分享链接打开时由外层注入远端照片。
(function initAlbum() {
  'use strict';
  const DB_NAME = 'noel-album';
  const DB_VERSION = 2;
  const STORE = 'photos';
  const DRAFT_INDEX = 'draftId';
  const MAX_SIDE = 1400;
  const MAX_PHOTOS = 10;
  const MAX_BYTES = 15 * 1024 * 1024;
  const listeners = [];
  const readyWaiters = [];
  let photos = [];
  let loaded = false;
  let remoteMode = false;
  let noteTimer = 0;
  let loadToken = 0;
  let activeDraftId = String(window.__NOEL_ACTIVE_DRAFT_ID__ || 'default');

  const toggle = document.querySelector('#album-toggle');
  const panel = document.querySelector('#album-panel');
  const input = document.querySelector('#album-input');
  const grid = document.querySelector('#album-grid');
  const counter = document.querySelector('#album-count');
  const note = document.querySelector('#album-note');
  const emptyOwn = document.querySelector('#album-empty-own');
  const ownButton = document.querySelector('#album-own');
  const viewer = document.querySelector('#photo-viewer');
  const viewerImg = document.querySelector('#photo-img');
  const viewerClose = document.querySelector('#photo-close');

  function openDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = event => {
        const db = request.result;
        let store;
        if (!db.objectStoreNames.contains(STORE)) {
          store = db.createObjectStore(STORE, { keyPath: 'id' });
        } else {
          store = request.transaction.objectStore(STORE);
        }
        if (!store.indexNames.contains(DRAFT_INDEX)) {
          store.createIndex(DRAFT_INDEX, 'draftId', { unique: false });
        }
        if ((event.oldVersion || 0) < 2) {
          store.openCursor().onsuccess = cursorEvent => {
            const cursor = cursorEvent.target.result;
            if (!cursor) return;
            const record = cursor.value;
            if (!record.draftId && activeDraftId && activeDraftId !== 'default') {
              record.draftId = activeDraftId;
              cursor.update(record);
            }
            cursor.continue();
          };
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function readDraft(draftId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const store = tx.objectStore(STORE);
      const finish = records => { db.close(); resolve(records || []); };
      if (store.indexNames.contains(DRAFT_INDEX)) {
        const req = store.index(DRAFT_INDEX).getAll(draftId);
        req.onsuccess = () => finish(req.result);
        req.onerror = () => { db.close(); reject(req.error); };
      } else {
        const req = store.getAll();
        req.onsuccess = () => finish((req.result || []).filter(record => record.draftId === draftId));
        req.onerror = () => { db.close(); reject(req.error); };
      }
    });
  }
  async function saveOne(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ ...record, draftId: activeDraftId });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }
  async function removeOne(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  function showNote(text) {
    if (!note) return;
    note.textContent = text;
    note.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { note.hidden = true; }, 4200);
  }

  function emitChange() {
    try {
      window.dispatchEvent(new CustomEvent('noel:album-change', {
        detail: { photos: photos.slice(), draftId: activeDraftId }
      }));
    } catch (error) { /* 忽略 */ }
  }

  function syncEmptyHint() {
    if (emptyOwn) emptyOwn.hidden = !(remoteMode && photos.length === 0);
  }

  function notify() {
    if (counter) counter.textContent = photos.length + ' / ' + MAX_PHOTOS + ' 张';
    syncEmptyHint();
    for (const fn of listeners) {
      try { fn(photos.slice()); } catch (error) { console.warn(error); }
    }
    if (loaded) emitChange();
  }

  function markReady() {
    loaded = true;
    notify();
    for (const fn of readyWaiters.splice(0)) {
      try { fn(photos.slice()); } catch (error) { console.warn(error); }
    }
  }

  function shrinkImage(img) {
    const ratio = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);
    return { url: canvas.toDataURL('image/jpeg', .86), width, height };
  }

  function fileToPhoto(file) {
    return new Promise(resolve => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        try {
          const shrunk = shrinkImage(img);
          resolve({
            id: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
            url: shrunk.url,
            width: shrunk.width,
            height: shrunk.height,
            draftId: activeDraftId
          });
        } catch (error) {
          console.warn('照片压缩失败', error);
          resolve(null);
        }
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  async function addFiles(fileList) {
    if (remoteMode) {
      showNote('这是朋友分享的相册，不能在这里添加照片。');
      return;
    }
    const incoming = Array.from(fileList || []).filter(file => /^image\//.test(file.type));
    if (!incoming.length) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      showNote('相册最多放 ' + MAX_PHOTOS + ' 张照片，先删掉一张再添加。');
      return;
    }
    let accepted = 0;
    let oversized = 0;
    let overflow = 0;
    for (const file of incoming) {
      if (accepted >= room) { overflow += 1; continue; }
      if (file.size > MAX_BYTES) { oversized += 1; continue; }
      const record = await fileToPhoto(file);
      if (!record) continue;
      photos.push(record);
      accepted += 1;
      notify();
      saveOne(record).catch(error => console.warn('相册保存失败', error));
    }
    if (oversized) {
      showNote('有 ' + oversized + ' 张照片超过 15MB，没有加入相册。');
    } else if (overflow) {
      showNote('相册最多放 ' + MAX_PHOTOS + ' 张照片，多出的照片没有加入。');
    }
    if (incoming.length && !viewer.hidden) closeViewer();
  }

  function removePhoto(id) {
    if (remoteMode) return;
    photos = photos.filter(photo => photo.id !== id);
    notify();
    removeOne(id).catch(error => console.warn('相册删除失败', error));
  }

  async function loadDraft(draftId) {
    const token = ++loadToken;
    try {
      const records = await readDraft(draftId);
      if (token !== loadToken || remoteMode || draftId !== activeDraftId) return;
      photos = records
        .sort((a, b) => String(a.id).localeCompare(String(b.id)))
        .slice(0, MAX_PHOTOS);
      renderGrid();
      if (!loaded) markReady();
      else notify();
    } catch (error) {
      console.warn('相册读取失败', error);
      if (token === loadToken && !loaded) markReady();
    }
  }

  function setDraftId(nextDraftId) {
    const value = String(nextDraftId || '');
    if (remoteMode || !value || value === activeDraftId) return;
    activeDraftId = value;
    photos = [];
    renderGrid();
    loadDraft(activeDraftId);
  }

  function removeMany(ids) {
    if (remoteMode) return;
    const targets = Array.isArray(ids) ? ids.map(String) : [];
    if (!targets.length) return;
    const targetSet = new Set(targets);
    photos = photos.filter(photo => !targetSet.has(String(photo.id)));
    notify();
    openDB().then(db => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const id of targets) store.delete(id);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    }).catch(error => console.warn('相册删除失败', error));
  }

  function setRemotePhotos(list) {
    remoteMode = true;
    document.documentElement.dataset.mode = 'share';
    photos = (Array.isArray(list) ? list : []).map((photo, index) => ({
      id: String(photo.id || ('remote-' + index)),
      url: String(photo.url || ''),
      width: Number(photo.width) || 4,
      height: Number(photo.height) || 3
    })).filter(photo => photo.url);
    renderGrid();
    notify();
    syncEmptyHint();
  }

  let viewerFrom = null;
  function openViewer(url, fromRect) {
    if (!viewer || !url) return;
    viewerImg.style.transition = 'none';
    viewerImg.style.transform = 'none';
    viewerImg.style.opacity = '0';
    viewer.hidden = false;
    viewerImg.src = url;
    viewer.classList.add('is-open');
    const animateIn = () => {
      const imgRect = viewerImg.getBoundingClientRect();
      if (fromRect && imgRect.width > 1) {
        const cx = fromRect.x + fromRect.width / 2;
        const cy = fromRect.y + fromRect.height / 2;
        const dx = cx - (imgRect.x + imgRect.width / 2);
        const dy = cy - (imgRect.y + imgRect.height / 2);
        const s = Math.max(.05, Math.min(1, fromRect.width / imgRect.width));
        viewerImg.style.transformOrigin = '50% 50%';
        viewerImg.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
        viewerFrom = { dx, dy, s };
      } else {
        viewerFrom = null;
        viewerImg.style.transform = 'scale(.94)';
      }
      requestAnimationFrame(() => {
        viewerImg.style.transition = 'transform .58s cubic-bezier(.22,.61,.36,1), opacity .4s ease';
        viewerImg.style.transform = 'translate(0, 0) scale(1)';
        viewerImg.style.opacity = '1';
      });
    };
    if (viewerImg.complete && viewerImg.naturalWidth) requestAnimationFrame(animateIn);
    else viewerImg.onload = () => requestAnimationFrame(animateIn);
  }
  function closeViewer() {
    if (!viewer || viewer.hidden) return;
    const source = viewerImg.getAttribute('src');
    const rect = viewerImg.getBoundingClientRect();
    const fromRect = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    viewer.classList.remove('is-open');
    viewer.hidden = true;
    viewerImg.removeAttribute('src');
    viewerImg.style.transition = 'none';
    viewerImg.style.transform = 'none';
    viewerImg.style.opacity = '1';
    viewerFrom = null;
    // 相框层接管关闭动画：照片散成有轨迹的微粒，并回到此刻的原始位置。
    if (source && fromRect.width > 1) {
      window.dispatchEvent(new CustomEvent('noel:photo-return', { detail: { source, fromRect } }));
    }
  }

  function renderGrid() {
    if (!grid) return;
    grid.querySelectorAll('.album-cell').forEach(node => node.remove());
    for (const photo of photos) {
      const item = document.createElement('div');
      item.className = 'album-cell';
      const img = document.createElement('img');
      img.src = photo.url;
      img.alt = '';
      img.loading = 'lazy';
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'album-remove';
      del.setAttribute('aria-label', '删除这张照片');
      del.textContent = '×';
      del.addEventListener('click', event => {
        event.stopPropagation();
        removePhoto(photo.id);
      });
      item.addEventListener('click', () => {
        const r = img.getBoundingClientRect();
        const fromRect = { x: r.x, y: r.y, width: r.width, height: r.height };
        // 相册列表与树上/悬浮相框共用同一套手绘相框查看器。
        if (window.__noelFrames?.openPhoto?.(photo, fromRect)) return;
        openViewer(photo.url, fromRect);
      });
      item.append(img, del);
      grid.appendChild(item);
    }
  }

  function mountUI() {
    if (toggle && panel) {
      toggle.addEventListener('click', event => {
        event.stopPropagation();
        const open = panel.hidden;
        panel.hidden = !open;
        toggle.classList.toggle('is-active', open);
        if (open) syncEmptyHint();
      });
      document.addEventListener('pointerdown', event => {
        if (panel.hidden) return;
        if (panel.contains(event.target) || toggle.contains(event.target)) return;
        panel.hidden = true;
        toggle.classList.remove('is-active');
      });
    }
    ownButton?.addEventListener('click', event => {
      event.stopPropagation();
      document.querySelector('#write-own')?.click();
    });
    if (input) {
      input.addEventListener('change', () => {
        addFiles(input.files);
        input.value = '';
      });
    }
    if (viewer) {
      viewer.addEventListener('click', closeViewer);
      viewerImg.addEventListener('click', event => event.stopPropagation());
    }
    viewerClose?.addEventListener('click', closeViewer);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeViewer();
    });
  }

  const api = {
    list: () => photos.slice(),
    count: () => photos.length,
    max: () => MAX_PHOTOS,
    isRemote: () => remoteMode,
    draftId: () => activeDraftId,
    subscribe(fn) { listeners.push(fn); if (loaded) fn(photos.slice()); },
    whenReady(fn) { if (loaded) fn(photos.slice()); else readyWaiters.push(fn); },
    addFiles,
    remove: removePhoto,
    removeMany,
    setDraftId,
    setRemotePhotos,
    openViewer,
    closeViewer
  };
  window.__noelAlbum = api;

  mountUI();
  notify();
  listeners.push(renderGrid);
  loadDraft(activeDraftId);
})();
