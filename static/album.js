<script>
// 回忆相册：上传的照片压缩后存进 IndexedDB，帧动画那边订阅列表变化重建相框。
(function initAlbum() {
  'use strict';
  const DB_NAME = 'noel-album';
  const STORE = 'photos';
  const MAX_SIDE = 1400;
  const listeners = [];
  let photos = [];
  let loaded = false;

  const toggle = document.querySelector('#album-toggle');
  const panel = document.querySelector('#album-panel');
  const input = document.querySelector('#album-input');
  const grid = document.querySelector('#album-grid');
  const counter = document.querySelector('#album-count');
  const viewer = document.querySelector('#photo-viewer');
  const viewerImg = document.querySelector('#photo-img');
  const viewerClose = document.querySelector('#photo-close');

  function openDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function readAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => { db.close(); resolve(req.result || []); };
      req.onerror = () => { db.close(); reject(req.error); };
    });
  }
  async function saveOne(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(record);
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

  function notify() {
    if (counter) counter.textContent = photos.length + ' 张';
    for (const fn of listeners) {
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
        const shrunk = shrinkImage(img);
        resolve({
          id: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
          url: shrunk.url,
          width: shrunk.width,
          height: shrunk.height
        });
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  async function addFiles(fileList) {
    const files = Array.from(fileList || []).filter(file => /^image\//.test(file.type));
    for (const file of files) {
      const record = await fileToPhoto(file);
      if (!record) continue;
      photos.push(record);
      notify();
      saveOne(record).catch(error => console.warn('相册保存失败', error));
    }
    if (files.length && !viewer.hidden) closeViewer();
  }

  function removePhoto(id) {
    photos = photos.filter(photo => photo.id !== id);
    notify();
    removeOne(id).catch(error => console.warn('相册删除失败', error));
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
      });
      document.addEventListener('pointerdown', event => {
        if (panel.hidden) return;
        if (panel.contains(event.target) || toggle.contains(event.target)) return;
        panel.hidden = true;
        toggle.classList.remove('is-active');
      });
    }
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
    subscribe(fn) { listeners.push(fn); if (loaded) fn(photos.slice()); },
    addFiles,
    remove: removePhoto,
    openViewer,
    closeViewer
  };
  window.__noelAlbum = api;

  mountUI();
  notify();
  readAll().then(records => {
    records.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    photos = records;
    loaded = true;
    renderGrid();
    notify();
  }).catch(() => {
    loaded = true;
    notify();
  });

  // 列表变化时同步缩略图
  listeners.push(renderGrid);
})();
</script>

