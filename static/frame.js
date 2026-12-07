<script>
// 树上的花环相框（固定 6 个）+ 悬浮相册环（第 7 张起绕树旋转）。
// 相框本体是用户提供的四张手绘相框（姜饼人 / 圣诞袜 / 圣诞帽 / 泰迪熊），
// 照片嵌进相框中心的透明开口；开口会随照片比例做九宫格延展，不裁掉照片主体。
function createFrameOrnament(scene, pine, THREE, camera) {
  const data = window.__noelFrame;
  const builtin = [].concat(window.__noelFrameImg || []).filter(Boolean);
  if (!data || !builtin.length) return null;

  const H = .69;
  const CARD_ASPECT = data.aspect;
  const W = H * CARD_ASPECT;
  const S = H / 2.06;
  const cord = .19 * S;
  const RING_H = H * 4 / 3;            // 原 2 倍悬浮框的 2/3，即树框的 4/3
  const canvasEl = document.querySelector('#tree-canvas');
  const album = window.__noelAlbum;

  // 四张相框原图的几何：外框 780×876，中心透明开口 388×478。
  // 照片比例变化时，用九宫格把上/下或左/右边条延展，开口始终贴合照片。
  const ART_W = 780;
  const ART_H = 876;
  const ART_L = 210;
  const ART_T = 206;
  const ART_R = ART_W - 598;           // 182
  const ART_B = ART_H - 684;           // 192
  const ART_OW = 598 - 210;            // 388
  const ART_OH = 684 - 206;            // 478
  const ART_BASE = ART_W / ART_H;      // .8904
  const OPEN_BASE = ART_OW / ART_OH;   // .8117

  const decode = b64 => {
    const text = atob(b64);
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    return out;
  };
  const P = decode(data.pos);
  const C = decode(data.col);
  const count = data.count;

  // ── 点阵卡片形状（所有树上相框共用） ──
  const ringCount = 22;
  const cordCount = 16;
  const total = count + ringCount + cordCount;
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const sizes = new Float32Array(total);
  const delays = new Float32Array(total);
  const scatter = new Float32Array(total * 3);

  let seed = 0x5f3a21;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);

  for (let i = 0; i < count; i++) {
    const u = P[i * 2] / 255;
    const v = P[i * 2 + 1] / 255;
    const x = (u - .5) * W;
    const y = (v - .5) * H;
    const r = Math.max(Math.abs(x) / (W / 2), Math.abs(y) / (H / 2));
    const bulge = Math.pow(Math.min(1, Math.max(0, (r - .45) / .55)), 1.1);
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = .085 * S * bulge * (.6 + .4 * rnd());

    let cr = C[i * 4] / 255, cg = C[i * 4 + 1] / 255, cb = C[i * 4 + 2] / 255;
    const luma = .299 * cr + .587 * cg + .114 * cb;
    const sat = 1.2;
    colors[i * 3] = Math.min(1.3, Math.max(0, luma + (cr - luma) * sat) * 1.3);
    colors[i * 3 + 1] = Math.min(1.3, Math.max(0, luma + (cg - luma) * sat) * 1.3);
    colors[i * 3 + 2] = Math.min(1.3, Math.max(0, luma + (cb - luma) * sat) * 1.3);

    sizes[i] = (.0042 + .0036 * (C[i * 4 + 3] / 255)) * .74;
    delays[i] = rnd() * .78;
    const az = rnd() * Math.PI * 2;
    const el = Math.acos(2 * rnd() - 1);
    const rad = (1.15 + 1.55 * rnd()) * S;
    scatter[i * 3] = Math.sin(el) * Math.cos(az) * rad;
    scatter[i * 3 + 1] = (Math.cos(el) * rad * .8 + .4) * (.4 + .6 * S);
    scatter[i * 3 + 2] = Math.sin(el) * Math.sin(az) * rad * .55;
  }

  let at = count;
  for (let i = 0; i < ringCount; i++) {
    const a = i / ringCount * Math.PI * 2;
    positions[at * 3] = Math.cos(a) * .032 * S;
    positions[at * 3 + 1] = H / 2 + Math.sin(a) * .032 * S - .01 * S;
    positions[at * 3 + 2] = .012 * S;
    colors[at * 3] = .95; colors[at * 3 + 1] = .74; colors[at * 3 + 2] = .36;
    sizes[at] = .0052 * .8;
    delays[at] = rnd() * .18;
    scatter[at * 3] = (rnd() - .5) * .5 * S;
    scatter[at * 3 + 1] = .3 + rnd() * .5;
    scatter[at * 3 + 2] = (rnd() - .5) * .3 * S;
    at++;
  }
  for (let i = 0; i < cordCount; i++) {
    const t = i / (cordCount - 1);
    positions[at * 3] = (rnd() - .5) * .005 * S;
    positions[at * 3 + 1] = H / 2 + .028 * S + t * cord;
    positions[at * 3 + 2] = .008 * S;
    colors[at * 3] = .50; colors[at * 3 + 1] = .41; colors[at * 3 + 2] = .26;
    sizes[at] = .0042 * .8;
    delays[at] = rnd() * .1;
    scatter[at * 3] = (rnd() - .5) * .4 * S;
    scatter[at * 3 + 1] = .2 + rnd() * .4;
    scatter[at * 3 + 2] = (rnd() - .5) * .2 * S;
    at++;
  }

  const appear = { value: 0 };
  const holdU = { value: 0 };
  const timeU = { value: 0 };
  const projU = { value: 2400 };
  const accentU = { value: 0 };
  // 星尘扩散程度：0 = 未扩散的树体轮廓，1 = 完全散开。遮挡遮罩按它淡出，
  // 否则散开后相框仍在沿用未扩散的树形边界，出现半透明“鬼影”。
  const burstU = { value: 0 };

  // 视线与树体圆锥的解析遮罩。后半圈不再只是调整绘制顺序，而是逐像素被树形遮挡。
  // 相机旋转、悬浮环旋转和星尘扩散时都使用当前世界坐标，因此背面关系始终一致。
  const treeOcclusionGLSL = `
    uniform vec3 uEye;
    uniform float uOcclusion;
    uniform float uBurst;
    float noelTreeVisibility(vec3 world) {
      if (uOcclusion < .001) return 1.;
      vec3 delta = world - uEye;
      float distanceToPixel = length(delta);
      vec3 ray = delta / max(.0001, distanceToPixel);
      float denom = max(.0001, 1. - ray.y * ray.y);
      float eyeDot = dot(ray, uEye);
      float along = (ray.y * uEye.y - eyeDot) / denom;
      float axisY = (uEye.y - ray.y * eyeDot) / denom;
      vec3 closest = uEye + ray * along;
      float h = clamp((axisY + 2.60) / 6.34, 0., 1.);
      float radius = 3.12 * pow(1. - h, .81);
      float insideY = step(-2.65, axisY) * step(axisY, 3.78);
      float beforePixel = step(0., along) * step(along, distanceToPixel + .15);
      float core = 1. - smoothstep(radius * .82, radius * 1.02, length(closest.xz));
      // 星尘一散开，树体就不再是一块实心锥体，遮罩边界随之让开，
      // 相框按“扩散后的位置关系”显隐，而不是卡在未扩散的树形轮廓上。
      float solid = uOcclusion * (1. - uBurst);
      return 1. - core * insideY * beforePixel * solid;
    }
  `;

  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  sparkGeometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  sparkGeometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  sparkGeometry.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
  sparkGeometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));

  const sparkMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: timeU, uProjection: projU, uAppear: appear, uHold: holdU, uAccent: accentU },
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime,uProjection,uAppear,uHold,uAccent;
      attribute vec3 aColor,aScatter;
      attribute float aSize,aDelay;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float k = clamp((uAppear - aDelay*.5) / (1. - aDelay*.5), 0., 1.);
        k = k*k*(3.-2.*k);
        vec3 p = position + aScatter*(1.-k);
        p.y += .006*sin(uTime*1.3 + position.x*11.);
        p.x += .004*sin(uTime*.9 + position.y*8.);
        p.z += .05*uHold*sin(uTime*.9 + aDelay*17.);
        vec4 mv = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * mv;
        float twinkle = 1. + .22*sin(uTime*2.4 + aDelay*31.);
        gl_PointSize = max(1., (aSize*twinkle*uProjection) / max(.6, -mv.z));
        vColor = aColor * (1. + .5*(1.-k)) * (1. + .42*uAccent);
        vec3 nrm = normalize(normalMatrix * vec3(0.,0.,1.));
        vAlpha = k * smoothstep(.42,.88,abs(dot(nrm, normalize(-mv.xyz))));
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord*2.-1.;
        float r2 = dot(d,d);
        if (r2 > 1.) discard;
        float core = exp(-r2*6.);
        float halo = exp(-r2*2.1)*.34;
        gl_FragColor = vec4(vColor*(.75 + .6*core), (core*.8 + halo) * vAlpha);
      }`
  });

  // ── 相框图与照片：先合成到画布，开口按照片比例九宫格延展 ──
  const artImages = new Array(builtin.length);
  const artQueue = builtin.map(() => []);
  builtin.forEach((url, i) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      artImages[i] = img;
      const queue = artQueue[i];
      artQueue[i] = [];
      for (const fn of queue) fn(img);
    };
    img.src = url;
  });
  const whenArt = (i, fn) => {
    const idx = ((i % builtin.length) + builtin.length) % builtin.length;
    if (artImages[idx]) fn(artImages[idx]);
    else artQueue[idx].push(fn);
  };

  const imageCache = new Map();
  function whenImage(url, fn) {
    const rec = imageCache.get(url);
    if (rec && rec.img) { fn(rec.img); return; }
    if (rec) { rec.waiting.push(fn); return; }
    const next = { img: null, waiting: [fn] };
    imageCache.set(url, next);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      next.img = img;
      const waiting = next.waiting;
      next.waiting = [];
      for (const cb of waiting) cb(img);
    };
    img.src = url;
  }

  function layoutFor(openAspect) {
    // 开口按照片比例横向延展（有限档位）：上下边条与贴纸同步拉伸，四角与左右立柱保持 1:1，
    // 所以横图不会把整只相框拉扁，也不会出现黑边——照片始终 cover 开口。
    const a = Number.isFinite(openAspect) && openAspect > 0 ? openAspect : OPEN_BASE;
    const ratio = Math.min(1.38, Math.max(.86, a / OPEN_BASE));
    const openW = ART_OW * ratio;
    const openH = ART_OH;
    return {
      aspect: openW / openH,
      openW,
      openH,
      cardAspect: (ART_L + openW + ART_R) / (ART_T + openH + ART_B)
    };
  }

  function drawEdgeX(ctx, img, sx, sy, sw, sh, dx, dy, dw, dh) {
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  function drawEdgeY(ctx, img, sx, sy, sw, sh, dx, dy, dw, dh) {
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  // 照片自带的黑边（视频截帧、导出留边）会在开口里露出一条黑缝；
  // 先按四条边探测近乎纯黑且均匀的条带，把它们裁掉再 cover。
  const trimCache = new WeakMap();
  function trimBars(img) {
    const cached = trimCache.get(img);
    if (cached) return cached;
    const full = { x: 0, y: 0, w: img.width, h: img.height };
    let out = full;
    try {
      const S = 160;
      const sw = S, sh = Math.max(8, Math.min(S, Math.round(S * img.height / img.width)));
      const c = document.createElement('canvas');
      c.width = sw; c.height = sh;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, sw, sh);
      const d = g.getImageData(0, 0, sw, sh).data;
      const lum = (x, y) => { const p = (y * sw + x) * 4; return d[p] * .2126 + d[p + 1] * .7152 + d[p + 2] * .0722; };
      const isDark = (list, n) => {
        let s = 0, s2 = 0;
        for (const l of list) { s += l; s2 += l * l; }
        const m = s / n;
        return m < 16 && Math.sqrt(Math.max(0, s2 / n - m * m)) < 8;
      };
      const row = y => { const a = []; for (let x = 0; x < sw; x++) a.push(lum(x, y)); return isDark(a, sw); };
      const col = x => { const a = []; for (let y = 0; y < sh; y++) a.push(lum(x, y)); return isDark(a, sh); };
      let top = 0, bottom = sh, left = 0, right = sw;
      while (top < sh * .18 && row(top)) top++;
      while (bottom > sh * .82 && row(bottom - 1)) bottom--;
      while (left < sw * .18 && col(left)) left++;
      while (right > sw * .82 && col(right - 1)) right--;
      if (bottom - top >= sh * .5 && right - left >= sw * .5 && (top || left || bottom < sh || right < sw)) {
        const sx = img.width / sw, sy = img.height / sh;
        // 往内容里多收 1%，把黑边与画面之间的灰过渡也切掉
        const padX = img.width * .01, padY = img.height * .01;
        const x0 = Math.min(img.width, left * sx + padX);
        const x1 = Math.max(0, right * sx - padX);
        const y0 = Math.min(img.height, top * sy + padY);
        const y1 = Math.max(0, bottom * sy - padY);
        if (x1 - x0 > img.width * .4 && y1 - y0 > img.height * .4) out = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
    } catch (error) { out = full; }
    trimCache.set(img, out);
    return out;
  }

  function paintFrame(ctx, art, lay, photo, k) {
    const L = ART_L * k;
    const T = ART_T * k;
    const ow = lay.openW * k;
    const oh = lay.openH * k;
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const RX = ART_L + ART_OW;           // 598
    const BY = ART_T + ART_OH;           // 684

    ctx.save();
    ctx.beginPath();
    ctx.rect(L, T, ow, oh);
    ctx.clip();
    if (photo) {
      // 开口先铺一层暖色底，任何缝隙都不会露出纯黑。
      ctx.fillStyle = '#170d07';
      ctx.fillRect(L, T, ow, oh);
      const src = trimBars(photo);
      const bleed = 2;                    // 多画 2px，边界处不留半透明细缝
      const cw2 = ow + bleed * 2, ch2 = oh + bleed * 2;
      const cover = Math.max(cw2 / src.w, ch2 / src.h);
      const dw = src.w * cover;
      const dh = src.h * cover;
      ctx.drawImage(photo, src.x, src.y, src.w, src.h,
        L - bleed + (cw2 - dw) / 2, T - bleed + (ch2 - dh) / 2, dw, dh);
      const glow = ctx.createLinearGradient(0, T, 0, T + oh * .55);
      glow.addColorStop(0, 'rgba(255, 236, 198, .08)');
      glow.addColorStop(1, 'rgba(255, 236, 198, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(L, T, ow, oh * .55);
    } else {
      const g = ctx.createRadialGradient(L + ow / 2, T + oh / 2, 0, L + ow / 2, T + oh / 2, Math.max(ow, oh) * .62);
      g.addColorStop(0, 'rgba(255, 228, 178, .12)');
      g.addColorStop(1, 'rgba(255, 196, 130, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(L, T, ow, oh);
    }
    ctx.restore();

    // 九宫格：四角与左右立柱 1:1，上下边条与中格只做横向延展，
    // 姜饼人 / 袜子 / 帽子 / 小熊跟着边条一起走，不会撕裂也不会变形错位。
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const slice = (sx, sy, sw, sh, dx, dy, dw, dh) => ctx.drawImage(art, sx, sy, sw, sh, dx, dy, dw, dh);
    const RXd = L + ow;                  // 右列起点
    const BYd = T + oh;                  // 下边条起点
    const rw = cw - RXd;                 // 右列补到画布边缘，避免取整留下缝隙
    const bh = ch - BYd;
    slice(0, 0, ART_L, ART_T, 0, 0, L, T);
    slice(RX, 0, ART_R, ART_T, RXd, 0, rw, T);
    slice(0, BY, ART_L, ART_B, 0, BYd, L, bh);
    slice(RX, BY, ART_R, ART_B, RXd, BYd, rw, bh);
    slice(ART_L, 0, ART_OW, ART_T, L, 0, ow, T);
    slice(ART_L, BY, ART_OW, ART_B, L, BYd, ow, bh);
    slice(0, ART_T, ART_L, ART_OH, 0, T, L, oh);
    slice(RX, ART_T, ART_R, ART_OH, RXd, T, rw, oh);
    slice(ART_L, ART_T, ART_OW, ART_OH, L, T, ow, oh);
  }

  function composeCanvas(artIdx, lay, photo, k) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((ART_L + lay.openW + ART_R) * k));
    canvas.height = Math.max(1, Math.round((ART_T + lay.openH + ART_B) * k));
    const ctx = canvas.getContext('2d');
    const art = artImages[((artIdx % builtin.length) + builtin.length) % builtin.length];
    if (art) paintFrame(ctx, art, lay, photo, k);
    return canvas;
  }

  const textureCache = new Map();
  function requestTexture(key, url, aspect, mode, artIdx, apply) {
    let rec = textureCache.get(key);
    if (!rec) {
      rec = { texture: null, canvas: null, waiting: [] };
      textureCache.set(key, rec);
      const lay = mode === 'photo' ? layoutFor(aspect) : layoutFor(OPEN_BASE);
      const k = 560 / ART_H;
      const finish = photo => {
        const canvas = composeCanvas(artIdx, lay, photo, k);
        const ctx = canvas.getContext('2d');
        const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        // 统计近白像素占比：白色偏多的照片（雪景、白底、白墙）单独压低高光上限，
        // 避免整张照片顶成一块发光的光斑；普通照片保持原亮度。
        let whitePixels = 0, sampleCount = 0;
        for (let p = 0; p < px.length; p += 4 * 9) {
          const luma = (px[p] * .2126 + px[p + 1] * .7152 + px[p + 2] * .0722) / 255;
          sampleCount++;
          if (luma > .84) whitePixels++;
        }
        const whiteFrac = sampleCount ? whitePixels / sampleCount : 0;
        const tex = new THREE.DataTexture(px, canvas.width, canvas.height, THREE.RGBAFormat);
        tex.minFilter = 1008;
        tex.magFilter = 1006;
        tex.generateMipmaps = true;
        tex.needsUpdate = true;
        rec.texture = tex;
        rec.canvas = canvas;
        rec.whiteFrac = whiteFrac;
        for (const fn of rec.waiting) fn(tex, canvas, whiteFrac);
        rec.waiting.length = 0;
      };

      whenArt(artIdx, art => {
        if (mode === 'photo') whenImage(url, photo => finish(photo));
        else finish(null);
      });
    }
    if (rec.texture) apply(rec.texture, rec.canvas, rec.whiteFrac || 0);
    else rec.waiting.push(apply);
  }

  // 卡片贴图是 sRGB 照片，而合成链是线性光 + ACES + 输出转 sRGB：
  // 片元里先按 gamma 2.2 还原成线性，照片才会保持原来的明暗关系，不会被整体提亮发白。
  // 近白占比高的照片（雪景、白底、白纸）再把上限和整卡亮度收一档。
  const kneeFor = frac => THREE.MathUtils.lerp(1.02, .64, THREE.MathUtils.smoothstep(frac, .06, .30));
  const dimFor = frac => THREE.MathUtils.lerp(1, .78, THREE.MathUtils.smoothstep(frac, .06, .30));

  const makeCardMaterial = () => {
    const u = {
      uMap: { value: null }, uReady: { value: 0 }, uAppear: appear, uTime: timeU,
      uPhoto: { value: 0 }, uOpen: { value: 0 }, uClean: { value: 0 }, uFade: { value: 1 },
      uDepth: { value: 1 }, uKnee: { value: 1.02 }, uDim: { value: 1 },
      uEye: { value: camera.position }, uOcclusion: { value: 0 }, uBurst: burstU
    };
    const m = new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.NormalBlending, side: THREE.DoubleSide,
      vertexShader: `
      varying vec2 vUv;
      varying float vFace;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vWorld = (modelMatrix * vec4(position,1.)).xyz;
        vec4 mv = modelViewMatrix * vec4(position,1.);
        vec3 nrm = normalize(normalMatrix * vec3(0.,0.,1.));
        vFace = abs(dot(nrm, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
      fragmentShader: `
      uniform sampler2D uMap;
      uniform float uReady,uAppear,uTime,uPhoto,uOpen,uClean,uFade,uDepth,uKnee,uDim;
      varying vec2 vUv;
      varying float vFace;
      varying vec3 vWorld;
      ${treeOcclusionGLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.7, 289.3))) * 43758.5453); }
      void main() {
        if (uReady < .5) discard;
        float treeVisible = noelTreeVisibility(vWorld);
        if (treeVisible < .015) discard;
        // 只在极侧面柔和收窄透明度，正常角度下照片与手绘边框保持清晰。
        // 星尘扩散后相框仍按轨道朝向摆放，侧面收窄就不能再把人看成半透明，
        // 阈值随 uBurst 收小，棱角边缘只留一条很窄的过渡。
        float faceLo = mix(.08, .05, uOpen) * (1. - .80 * uBurst);
        float faceHi = mix(.28, .18, uOpen) * (1. - .72 * uBurst);
        float face = smoothstep(faceLo, faceHi, vFace);
        if (face < .02) discard;
        vec2 uv = vec2(vUv.x, 1. - vUv.y);
        vec4 c = texture2D(uMap, uv);
        if (c.a < .10) discard;
        // 点阵只调制明暗，不再挖空像素；照片本体保持不透明，粒子层另行闪光。
        float dots = 1.;
        if (uClean < .5) {
          vec2 grid = gl_FragCoord.xy / 2.55;
          vec2 cellId = floor(grid);
          float grain = hash(cellId);
          float radius = mix(.31, .46, hash(cellId + 19.7));
          float circle = 1. - smoothstep(radius - .10, radius + .07, length(fract(grid) - .5));
          dots = circle * step(grain, mix(.80, .975, uAppear));
        }
        float ink = .90 + .10 * dots;
        float depthLight = mix(.70, 1.03, uDepth);
        if (!gl_FrontFacing) {
          // 背面保留稍暗但完整的照片与相框细节。
          float pl = .9 + .1 * sin(vUv.y * 46.);
          // 正背面都不因“有没有照片”改变边框亮度，整张合成图使用同一着色路径。
          vec3 bcol = pow(c.rgb, vec3(2.2)) * .40;
          gl_FragColor = vec4(bcol * pl * ink * depthLight * uAppear * uFade, c.a * .96 * uAppear * face * uFade * treeVisible);
          return;
        }
        // sRGB 贴图先还原成线性光，交给后面的 ACES + sRGB 输出，画面才和原图一致。
        vec3 col = pow(c.rgb, vec3(2.2)) * 1.45;
        float flick = .97 + .03 * sin(uTime * 1.7 + vUv.y * 24.) + .10 * uOpen;
        vec3 lit = col * ink * flick * depthLight;
        // 只做天花板保护：正常照片上限 1.02 几乎不参与，白底照片才真正收紧。
        lit = min(lit, vec3(uKnee)) * uDim;
        gl_FragColor = vec4(lit * uAppear * uFade, c.a * uAppear * face * uFade * treeVisible);
      }`
    });
    m.userData.uniforms = u;
    return m;
  };

  const haloMaterial = new THREE.ShaderMaterial({
    uniforms: { uAppear: appear, uEye: { value: camera.position }, uOcclusion: { value: 0 }, uBurst: burstU, uReturn: { value: 1 } },
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.NormalBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vWorld = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float uAppear,uReturn;
      varying vec2 vUv;
      varying vec3 vWorld;
      ${treeOcclusionGLSL}
      void main() {
        float treeVisible = noelTreeVisibility(vWorld);
        if (treeVisible < .015) discard;
        vec2 d = vUv * 2. - 1.;
        float r = length(d);
        float a = smoothstep(1.0, .45, r) * .38 * uAppear * uReturn * treeVisible;
        if (a < .004) discard;
        gl_FragColor = vec4(vec3(.006, .003, .004), a);
      }`
  });

  const cardGeo = new THREE.PlaneGeometry(W, H);
  const haloGeo = new THREE.PlaneGeometry(W * 1.24, H * 1.2);

  // 叠加一层独立的粒子闪光：从四周撒向相框，随后只做轻微呼吸与稀疏闪烁。
  // 树框和悬浮框共用这套粒子语言，但各自使用透明度，旋转到背面也不会突然闪没。
  function makeSparkle(w, h, seed, fadeUniform) {
    let state = seed >>> 0;
    const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);
    const n = 92;
    const pos = new Float32Array(n * 3);
    const scatter = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const phase = new Float32Array(n);
    const color = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      let x, y;
      if (i < 62) {
        const edge = i % 4;
        const u = random() - .5;
        const v = (random() > .5 ? .5 : -.5) + (random() - .5) * .045;
        x = edge < 2 ? u * w : v * w;
        y = edge < 2 ? v * h : u * h;
      } else {
        x = (random() - .5) * w * .92;
        y = (random() - .5) * h * .92;
      }
      pos.set([x, y, .018], i * 3);
      const len = Math.hypot(x, y) || 1;
      const spread = (.22 + random() * .52) * Math.min(w, h);
      scatter.set([x / len * spread, y / len * spread + .08, (random() - .5) * .28], i * 3);
      size[i] = .009 + random() * .014;
      phase[i] = random();
      const warm = random();
      color.set(warm > .16 ? [1., .78 + random() * .2, .48 + random() * .35] : [.58, 1., .82], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeU, uProjection: projU, uAppear: appear, uAccent: accentU, uFade: fadeUniform,
        uEye: { value: camera.position }, uOcclusion: { value: 0 }, uBurst: burstU
      },
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime,uProjection,uAppear,uAccent,uFade;
        attribute vec3 aScatter,aColor;
        attribute float aSize,aPhase;
        varying vec3 vColor;
        varying float vAlpha;
        varying vec3 vWorld;
        void main() {
          float k = smoothstep(aPhase * .55, 1., uAppear);
          vec3 p = position + aScatter * (1. - k);
          p.x += .004 * sin(uTime * .8 + aPhase * 31.);
          p.y += .005 * sin(uTime * 1.1 + aPhase * 23.);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          vWorld = (modelMatrix * vec4(p, 1.)).xyz;
          gl_Position = projectionMatrix * mv;
          float flash = pow(.5 + .5 * sin(uTime * (1.4 + aPhase) + aPhase * 41.), 7.);
          float face = abs(dot(normalize(normalMatrix * vec3(0.,0.,1.)), normalize(-mv.xyz)));
          gl_PointSize = clamp(aSize * uProjection / max(.6, -mv.z) * (1. + .32 * uAccent), 1., 5.5);
          // 白色照片上的金色闪光会叠成一层发光雾，按底色亮度压低，暗部仍保留闪点。
          float sparkLum = dot(aColor, vec3(.2126, .7152, .0722));
          vColor = aColor * (1. + .55 * flash + .25 * uAccent)
            * mix(1., .42, smoothstep(.52, .92, sparkLum));
          vAlpha = k * uFade * smoothstep(.04, .38, face) * (.16 + .84 * flash);
        }`,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        varying vec3 vWorld;
        ${treeOcclusionGLSL}
        void main() {
          float treeVisible = noelTreeVisibility(vWorld);
          if (treeVisible < .015) discard;
          vec2 d = gl_PointCoord * 2. - 1.;
          float r2 = dot(d, d);
          if (r2 > 1.) discard;
          float core = exp(-r2 * 5.5);
          float halo = exp(-r2 * 2.) * .28;
          gl_FragColor = vec4(vColor * (.8 + core), (core * .82 + halo) * vAlpha * treeVisible);
        }`
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return points;
  }

  // 高密彩色微粒：逐格读取合成相框的真实像素，连照片、松枝和装饰一起重绘。
  // 微粒只做细致加色与轻微律动，清晰底层始终保留，不再用镂空换取颗粒感。
  function makeFineParticles(fadeUniform, depthUniform) {
    const geometry = new THREE.BufferGeometry();
    geometry.setDrawRange(0, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeU, uProjection: projU, uAppear: appear, uAccent: accentU,
        uFade: fadeUniform, uDepth: depthUniform,
        uEye: { value: camera.position }, uOcclusion: { value: 0 }, uBurst: burstU
      },
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime,uProjection,uAppear,uAccent,uFade,uDepth;
        attribute vec3 aColor;
        attribute float aSize,aPhase;
        varying vec3 vColor;
        varying float vAlpha;
        varying vec3 vWorld;
        void main() {
          vec3 p = position;
          p.x += .0007 * sin(uTime * .72 + aPhase * 29.);
          p.y += .0007 * cos(uTime * .81 + aPhase * 31.);
          p.z += .003 * sin(uTime * 1.1 + aPhase * 37.) + .006 * uAccent * aPhase;
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          vWorld = (modelMatrix * vec4(p, 1.)).xyz;
          gl_Position = projectionMatrix * mv;
          float face = abs(dot(normalize(normalMatrix * vec3(0.,0.,1.)), normalize(-mv.xyz)));
          float flash = pow(.5 + .5 * sin(uTime * 1.35 + aPhase * 43.), 8.);
          gl_PointSize = clamp(aSize * uProjection / max(.6, -mv.z) * (1. + .10 * uAccent), .65, 2.8);
          // 白色偏多的照片上，加色微粒会成片叠出刺眼的高光：按底色亮度收一收，暗部颗粒感保持原样。
          float grainLum = dot(aColor, vec3(.2126, .7152, .0722));
          vColor = aColor * mix(.72, 1.03, uDepth) * (1. + .24 * flash)
            * mix(1., .40, smoothstep(.52, .92, grainLum));
          vAlpha = uAppear * uFade * smoothstep(.025, .20, face) * (.10 + .10 * flash + .035 * uAccent);
        }`,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        varying vec3 vWorld;
        ${treeOcclusionGLSL}
        void main() {
          float treeVisible = noelTreeVisibility(vWorld);
          if (treeVisible < .015) discard;
          vec2 d = gl_PointCoord * 2. - 1.;
          float r2 = dot(d, d);
          if (r2 > 1.) discard;
          float grain = 1. - smoothstep(.20, 1., r2);
          vec3 col = pow(vColor, vec3(2.2));
          gl_FragColor = vec4(col * (.82 + .28 * grain), grain * vAlpha * treeVisible);
        }`
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.userData.sourceKey = '';
    return points;
  }

  function redrawFineParticles(points, source, w, h, seed) {
    if (!source) return;
    let state = seed >>> 0;
    const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);
    const columns = canvasEl.clientWidth < 700 ? 56 : 76;
    const rows = Math.max(56, Math.round(columns * source.height / source.width));
    const data = source.getContext('2d').getImageData(0, 0, source.width, source.height).data;
    const capacity = columns * rows;
    const pos = new Float32Array(capacity * 3);
    const colors = new Float32Array(capacity * 3);
    const sizes = new Float32Array(capacity);
    const phases = new Float32Array(capacity);
    const cell = Math.min(w / columns, h / rows);
    let count = 0;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const sx = Math.min(source.width - 1, Math.floor((col + .5) / columns * source.width));
        const sy = Math.min(source.height - 1, Math.floor((row + .5) / rows * source.height));
        const offset = (sy * source.width + sx) * 4;
        if (data[offset + 3] < 28) continue;
        const jx = (random() - .5) * .34;
        const jy = (random() - .5) * .34;
        pos[count * 3] = ((col + .5 + jx) / columns - .5) * w;
        pos[count * 3 + 1] = (.5 - (row + .5 + jy) / rows) * h;
        pos[count * 3 + 2] = .005 + random() * .004;
        colors[count * 3] = data[offset] / 255;
        colors[count * 3 + 1] = data[offset + 1] / 255;
        colors[count * 3 + 2] = data[offset + 2] / 255;
        sizes[count] = cell * (.72 + random() * .34);
        phases[count] = random();
        count++;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, count * 3), 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors.slice(0, count * 3), 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes.slice(0, count), 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases.slice(0, count), 1));
    points.geometry.dispose();
    points.geometry = geometry;
    points.userData.particleCount = count;
  }

  // ── 6 个树上挂点：均匀绕树一圈，默认视角只露出前方两张 ──
  const frames = [];
  const fixSeed = Number(new URLSearchParams(location.search).get('seed') || 0);
  let s0 = (0x9e3779b9 ^ (fixSeed * 7919)) >>> 0;
  const rand = () => ((s0 = (s0 * 1664525 + 1013904223) >>> 0) / 4294967296);

  const plan = [
    [-Math.PI / 6, .30], [Math.PI / 6, .62],
    [Math.PI / 2, .45], [Math.PI * 5 / 6, .29],
    [Math.PI * 7 / 6, .68], [Math.PI * 3 / 2, .51]
  ];
  const anchors = [];
  const spot = (az, h) => {
    const level = -2.60 + 6.34 * h;
    const radius = 3.04 * Math.pow(1 - h, .81) * (1 + .04 * rand());
    return pine.nearestTwig(Math.sin(az) * radius, level, Math.cos(az) * radius);
  };
  const MIN_GAP = 1.02;
  const MIN_FLAT = .76;
  for (let i = 0; i < plan.length; i++) {
    let az = plan[i][0];
    const h0 = plan[i][1];
    let anchor = null;
    let best = null, bestScore = -1, bestAz = az;
    for (let tries = 0; tries < 70 && !anchor; tries++) {
      const a = az + (tries ? (rand() - .5) * .30 * Math.min(1, tries / 10) : 0);
      const h = tries ? Math.max(.24, Math.min(.76, h0 + (rand() - .5) * .16)) : h0;
      const cand = spot(a, h);
      let near = 9, flat = 9;
      for (let j = 0; j < anchors.length; j++) {
        const dx = cand[0] - anchors[j][0];
        const dy = cand[1] - anchors[j][1];
        const dz = cand[2] - anchors[j][2];
        near = Math.min(near, Math.sqrt(dx * dx + dy * dy + dz * dz));
        flat = Math.min(flat, Math.sqrt(dx * dx + dz * dz));
      }
      if (near >= MIN_GAP && flat >= MIN_FLAT) { anchor = cand; az = a; break; }
      const score = Math.min(near, flat * 1.7);
      if (score > bestScore) { bestScore = score; best = cand; bestAz = a; }
    }
    if (!anchor) { anchor = best; az = bestAz; }
    anchors.push(anchor);

    const pivot = new THREE.Group();
    pivot.position.set(anchor[0], anchor[1] + .01, anchor[2]);
    // 法线沿挂点径向朝外；不追踪镜头。转动视角时，背面的相框会逐渐显露或隐去。
    pivot.rotation.y = az;
    pivot.rotation.x = (rand() - .5) * .10;

    const body = new THREE.Group();
    body.position.set(0, -(cord + H / 2), 0);

    const halo = new THREE.Mesh(haloGeo, haloMaterial.clone());
    halo.material.uniforms.uEye.value = camera.position;
    halo.material.uniforms.uBurst = burstU;
    halo.renderOrder = 19;
    halo.frustumCulled = false;
    halo.position.z = .014 * S;

    const material = makeCardMaterial();
    const card = new THREE.Mesh(cardGeo, material);
    card.renderOrder = 21;
    card.frustumCulled = false;
    card.position.z = .014 * S;

    // 相框本体是点阵贴图，另加一层会从四周撒来的金色粒子闪光。
    const spark = makeSparkle(W, H, i + 11, material.userData.uniforms.uFade);
    spark.renderOrder = 22;
    spark.position.z = .025 * S;
    spark.visible = true;

    const grains = makeFineParticles(material.userData.uniforms.uFade, material.userData.uniforms.uDepth);
    grains.renderOrder = 21.5;
    grains.position.z = .018 * S;
    body.add(halo, grains, spark, card);
    pivot.add(body);
    scene.add(pivot);

    frames.push({
      kind: 'tree', pivot, body, card, spark, grains, halo, u: material.userData.uniforms,
      photo: null, open: 0, reveal: 0, azimuth: az, base: new THREE.Vector3(anchor[0], anchor[1] + .01, anchor[2]),
      phase: rand() * Math.PI * 2, rate: .82 + rand() * .5,
      w: H * ART_BASE, h: H, aspect: OPEN_BASE, cardAspect: ART_BASE, art: i % builtin.length
    });
  }
  window.__noelFrameAnchors = anchors;

  // ── 悬浮相册环：以树体中心竖轴为固定轴旋转，正面短时朝镜头，绕到树后淡出 ──
  const ringRoot = new THREE.Group();
  ringRoot.name = 'AlbumRing';
  scene.add(ringRoot);
  const ringFrames = [];
  let ringSpin = 0;
  let ringLastTime = 0;
  let ringRadius = 4.6;
  let ringScale = 1;

  const ringHaloGeo = new THREE.PlaneGeometry(1, 1);
  const ringCardGeo = new THREE.PlaneGeometry(1, 1);
  const ringHaloMat = new THREE.ShaderMaterial({
    uniforms: { uAppear: appear, uEye: { value: camera.position }, uOcclusion: { value: 0 }, uBurst: burstU, uReturn: { value: 1 } },
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.NormalBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vWorld = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float uAppear,uReturn;
      varying vec2 vUv;
      varying vec3 vWorld;
      ${treeOcclusionGLSL}
      void main() {
        float treeVisible = noelTreeVisibility(vWorld);
        if (treeVisible < .015) discard;
        vec2 d = vUv * 2. - 1.;
        float r = max(abs(d.x), abs(d.y));
        float a = (1. - smoothstep(.82, 1.0, r)) * .5 * uAppear * uReturn * treeVisible;
        if (a < .004) discard;
        gl_FragColor = vec4(vec3(.012, .009, .008), a);
      }`
  });

  function createRingFrame() {
    const group = new THREE.Group();
    // 这里不能给组设 renderOrder：three 会把它当成 groupOrder，压过子对象自己的层级，
    // 导致后排相框永远画在星尘云之上、把星辰挡掉。交给 halo/card/grains/spark 各自排序。
    group.renderOrder = 0;
    const halo = new THREE.Mesh(ringHaloGeo, ringHaloMat.clone());
    halo.material.uniforms.uEye.value = camera.position;
    halo.material.uniforms.uBurst = burstU;
    halo.frustumCulled = false;
    halo.renderOrder = 17;
    const material = makeCardMaterial();
    material.userData.uniforms.uClean.value = 0;
    material.userData.uniforms.uPhoto.value = 1;
    const card = new THREE.Mesh(ringCardGeo, material);
    card.frustumCulled = false;
    card.renderOrder = 18;
    card.position.z = .002;
    const grains = makeFineParticles(material.userData.uniforms.uFade, material.userData.uniforms.uDepth);
    grains.renderOrder = 18.4;
    grains.position.z = .012;
    const spark = makeSparkle(1, 1, 101 + ringFrames.length * 17, material.userData.uniforms.uFade);
    spark.renderOrder = 19;
    spark.position.z = .018;
    halo.scale.set(1.16, 1.1, 1);
    group.add(halo, card, grains, spark);
    ringRoot.add(group);
    return {
      kind: 'ring', group, card, spark, grains, halo, u: material.userData.uniforms, visible: true,
      photo: null, open: 0, aspect: OPEN_BASE, cardAspect: ART_BASE, w: RING_H * ART_BASE, h: RING_H,
      baseAngle: 0, y: .4, phase: Math.random() * Math.PI * 2, art: 0
    };
  }

  function layoutRing() {
    const n = ringFrames.length;
    if (!n) { ringRadius = 4.6; ringScale = 1; return; }
    const gapRatio = 1.0;
    let total = 0;
    for (const f of ringFrames) total += f.w * (1 + gapRatio);
    const RMIN = 4.3, RMAX = 5.8;
    let radius = Math.max(RMIN, total / (2 * Math.PI));
    let scale = 1;
    if (radius > RMAX) {
      scale = RMAX / radius;
      radius = RMAX;
    }
    ringRadius = radius;
    ringScale = scale;
    // 高度按黄金分割错开，形成螺旋，避免相邻相框挤在同一高度
    const span = Math.min(4.6, 2.4 + n * .12);
    for (let i = 0; i < n; i++) {
      const f = ringFrames[i];
      // 1～2 个额外相框直接放在左右前侧，刚上传就能同时看到；
      // 数量多时再均匀绕满一圈，整体仍缓慢旋转。
      f.baseAngle = n === 1 ? .72
        : n === 2 ? (i ? .72 : -.72)
        : i / n * Math.PI * 2 + .68;
      const g = (i * .6180339887 + .5) % 1;
      f.y = .2 + span * (g - .5);
    }
  }

  function syncRing(extras) {
    const beforeCount = ringFrames.length;
    while (ringFrames.length > extras.length) {
      const f = ringFrames.pop();
      ringRoot.remove(f.group);
    }
    while (ringFrames.length < extras.length) ringFrames.push(createRingFrame());
    for (let i = 0; i < ringFrames.length; i++) {
      const f = ringFrames[i];
      const photo = extras[i];
      const aspect = Math.min(1.45, Math.max(.62, (photo.width || 4) / (photo.height || 3)));
      const lay = layoutFor(aspect);
      f.aspect = lay.aspect;
      f.cardAspect = lay.cardAspect;
      f.w = RING_H * lay.cardAspect;
      f.h = RING_H;
      f.photo = photo;
      f.art = (i + 2) % builtin.length;
      f.u.uReady.value = 0;
      f.u.uPhoto.value = 1;
      const textureKey = 'ring|' + photo.url + '|' + lay.aspect.toFixed(3) + '|' + f.art;
      requestTexture(textureKey, photo.url, lay.aspect, 'photo', f.art, (tex, source, whiteFrac) => {
        f.u.uMap.value = tex;
        f.u.uKnee.value = photo ? kneeFor(whiteFrac || 0) : .45;
        f.u.uDim.value = photo ? dimFor(whiteFrac || 0) : 1;
        f.u.uReady.value = 1;
        if (f.grains.userData.sourceKey !== textureKey) {
          redrawFineParticles(f.grains, source, 1, 1, 700 + i * 31 + f.art);
          f.grains.userData.sourceKey = textureKey;
        }
      });
    }
    if (beforeCount === 0 && extras.length > 0) ringSpin = 0;
    layoutRing();
  }

  // ── 相册照片分配：前 6 张上树，多余的去悬浮环 ──
  let current = null;
  let viewerRequest = 0;
  function applyPhotos(list) {
    const photos = list || [];
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const photo = photos[i];
      const url = photo ? photo.url : builtin[i % builtin.length];
      const mode = photo ? 'photo' : 'art';
      const aspect = photo
        ? Math.min(1.45, Math.max(.62, (photo.width || 4) / (photo.height || 3)))
        : OPEN_BASE;
      const lay = layoutFor(aspect);
      f.photo = photo ? photo : { url, width: 1, height: ART_BASE, builtin: true };
      f.aspect = lay.aspect;
      f.cardAspect = lay.cardAspect;
      f.w = H * lay.cardAspect;
      const sx = lay.cardAspect / CARD_ASPECT;
      f.card.scale.x = sx;
      f.halo.scale.x = sx;
      f.u.uReady.value = 0;
      f.u.uPhoto.value = photo ? 1 : 0;
      // 空框与照片都使用相同的点阵笔触，保留四款手绘相框的细节。
      f.u.uClean.value = 0;
      f.spark.visible = true;
      f.spark.scale.x = sx;
      f.grains.scale.x = sx;
      const textureKey = 'tree|' + (photo ? url : 'art' + f.art) + '|' + lay.aspect.toFixed(3) + '|' + f.art;
      requestTexture(textureKey, url, lay.aspect, mode, f.art, (tex, source, whiteFrac) => {
        f.u.uMap.value = tex;
        f.u.uKnee.value = photo ? kneeFor(whiteFrac || 0) : .45;
        f.u.uDim.value = photo ? dimFor(whiteFrac || 0) : 1;
        f.u.uReady.value = 1;
        if (f.grains.userData.sourceKey !== textureKey) {
          redrawFineParticles(f.grains, source, W, H, 100 + i * 37 + f.art);
          f.grains.userData.sourceKey = textureKey;
        }
      });
    }
    syncRing(photos.slice(frames.length));
    if (current && !findPhoto(current)) { current = null; viewerRequest++; }
  }
  function findPhoto(frame) {
    return [...frames, ...ringFrames].includes(frame);
  }

  album?.subscribe(applyPhotos);
  if (!album) applyPhotos([]);

  // ── 点击拾取 ──
  const cursor = new THREE.Vector3();
  const scaleVec = new THREE.Vector3();
  const normalVec = new THREE.Vector3();
  const viewVec = new THREE.Vector3();
  let shown = false;
  function measure(frame) {
    if (frame.kind === 'tree') frame.card.getWorldPosition(cursor);
    else frame.group.getWorldPosition(cursor);
    const dist = camera.position.distanceTo(cursor);
    const fov = camera.fov * Math.PI / 180;
    const perWorld = (canvasEl.clientHeight * .5) / Math.tan(fov * .5) / Math.max(.1, dist);
    const w = frame.kind === 'tree' ? frame.card.getWorldScale(scaleVec).x * W : frame.group.scale.x;
    const h = frame.kind === 'tree' ? frame.card.getWorldScale(scaleVec).y * H : frame.group.scale.y;
    let facing = 1;
    {
      const e = frame.card.matrixWorld.elements;
      normalVec.set(e[8], e[9], e[10]).normalize();
      facing = normalVec.dot(viewVec.copy(camera.position).sub(cursor).normalize());
    }
    return { frame, dist, halfW: w * perWorld * .5, halfH: h * perWorld * .5, facing };
  }
  function pick(clientX, clientY) {
    if (!shown) return null;
    const rect = canvasEl.getBoundingClientRect();
    let best = null;
    const all = [...frames, ...ringFrames];
    for (const frame of all) {
      if (frame.kind === 'tree' && frame.reveal < .08) continue;
      if (frame.kind === 'ring' && !frame.visible) continue;
      const m = measure(frame);
      if (m.facing < .12) continue;
      if (m.halfW < 4 || m.halfH < 4) continue;
      const p = cursor.clone().project(camera);
      if (p.z > 1) continue;
      const sx = (p.x * .5 + .5) * rect.width + rect.left;
      const sy = (-p.y * .5 + .5) * rect.height + rect.top;
      if (Math.abs(clientX - sx) > m.halfW * .92) continue;
      if (Math.abs(clientY - sy) > m.halfH * .92) continue;
      if (!best || m.dist < best.dist) best = m;
    }
    return best;
  }

  function focusFrame(frame, originRect) {
    cancelPhotoReturn();
    const isBuiltin = !frame.photo || frame.photo.builtin;
    if (isBuiltin) {
      // 空相框：直接把相册面板打开，引导添加照片
      const toggle = document.querySelector('#album-toggle');
      const panel = document.querySelector('#album-panel');
      if (toggle && panel && panel.hidden) toggle.click();
      return;
    }
    current = frame;
    const url = frame.photo.url;
    if (url && album) {
      const m = measure(frame);
      const p = cursor.clone().project(camera);
      const rect = canvasEl.getBoundingClientRect();
      const sx = (p.x * .5 + .5) * rect.width + rect.left;
      const sy = (-p.y * .5 + .5) * rect.height + rect.top;
      const fromRect = originRect || {
        x: sx - m.halfW, y: sy - m.halfH, width: m.halfW * 2, height: m.halfH * 2
      };
      const request = ++viewerRequest;
      // 放大图也使用当前这颗姜饼人/袜子/帽子/泰迪熊相框，而不是原始照片加默认描边。
      whenArt(frame.art, () => {
        whenImage(url, photo => {
          if (request !== viewerRequest || current !== frame) return;
          const lay = layoutFor(frame.aspect);
          const composed = composeCanvas(frame.art, lay, photo, 1200 / ART_H);
          const source = composed.toDataURL('image/png');
          frame.returnSource = source;
          frame.returnImage = composed;
          album.openViewer(source, fromRect);
        });
      });
    }
  }

  // ── 关闭查看器：GPU 微粒沿连续弧线飞回，照片与微粒交叉淡化 ──
  const returnCanvas = document.getElementById('photo-return-canvas');
  const returnCtx = returnCanvas?.getContext('2d');
  // 回聚粒子直接画在主 WebGL 画布的最终画面上：页面只保留一个 WebGL 上下文，
  // 避免第二个透明画布叠加时把主树画布顶成空白、露出页面底色（绿幕）。
  let returnJob = null;
  let returnToken = 0;

  const RETURN_CAPACITY = 8192;
  const returnScene = new THREE.Scene();
  const returnCamera = new THREE.PerspectiveCamera();
  let returnGeometry = new THREE.BufferGeometry();
  // 固定容量的采样缓冲：每次回聚都写入同一份全尺寸数组再切片，
  // 不能复用「上一次已按点数缩小」的 geometry 数组，否则点数变多时会读到空值。
  const returnBuffers = {
    position: new Float32Array(RETURN_CAPACITY * 3),
    color: new Float32Array(RETURN_CAPACITY * 3),
    timing: new Float32Array(RETURN_CAPACITY * 4),
    path: new Float32Array(RETURN_CAPACITY * 4)
  };
  returnGeometry.setDrawRange(0, 0);
  const returnUniforms = {
    uTime: { value: 0 },
    uFrom: { value: new THREE.Vector4() },
    uTo: { value: new THREE.Vector4() },
    uViewport: { value: new THREE.Vector2(1, 1) },
    uDpr: { value: 1 }
  };
  const returnMaterial = new THREE.ShaderMaterial({
    uniforms: returnUniforms,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.NormalBlending, toneMapped: false,
    vertexShader: `
      uniform float uTime,uDpr;
      uniform vec4 uFrom,uTo;
      uniform vec2 uViewport;
      attribute vec3 aColor;
      attribute vec4 aTiming,aPath;
      varying vec3 vColor;
      varying vec2 vDir;
      varying float vAlpha,vSize,vTrail,vSpan;
      float smoother(float x) { return x*x*x*(x*(x*6.-15.)+10.); }
      vec2 trajectory(float amount) {
        vec2 start = uFrom.xy + position.xy * uFrom.zw;
        vec2 end = uTo.xy + position.xy * uTo.zw;
        vec2 delta = end - start;
        vec2 normal = vec2(-delta.y, delta.x) / max(.001, length(delta));
        vec2 control = mix(start, end, .5) + normal * aPath.x - vec2(0., aPath.y);
        float inv = 1. - amount;
        float wave = sin(amount * 3.14159265) * aPath.z;
        return inv*inv*start + 2.*inv*amount*control + amount*amount*end + normal * wave;
      }
      void main() {
        float local = clamp((uTime - aTiming.x) / aTiming.y, 0., 1.);
        float eased = smoother(local);
        float previous = smoother(max(0., local - .024));
        vec2 head = trajectory(eased);
        vec2 tail = trajectory(previous);
        vec2 motion = head - tail;
        vDir = length(motion) > .0001 ? normalize(motion) : vec2(1., 0.);
        vSize = max(.65, mix(aTiming.z, aTiming.w, eased));
        vTrail = clamp(length(motion) * 1.18, 1.2, 10.)
          * smoothstep(0., .10, local) * (1. - smoothstep(.86, 1., local));
        float appear = smoothstep(.035 + aTiming.x * .18, .38 + aTiming.x * .18, uTime);
        float gather = 1. - smoothstep(.82, 1., local);
        vAlpha = appear * gather * (.34 + .66 * sin(local * 3.14159265));
        vColor = aColor;
        vSpan = 2. * (vSize + vTrail) + 5.;
        gl_PointSize = vSpan * uDpr;
        gl_Position = vec4(head.x / uViewport.x * 2. - 1., 1. - head.y / uViewport.y * 2., 0., 1.);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying vec2 vDir;
      varying float vAlpha,vSize,vTrail,vSpan;
      void main() {
        if (vAlpha < .003) discard;
        vec2 q = (gl_PointCoord - .5) * vSpan;
        float headDistance = length(q);
        float head = 1. - smoothstep(vSize * .26, vSize * .72, headDistance);
        float along = clamp(-dot(q, vDir), 0., vTrail);
        vec2 nearest = q + vDir * along;
        float tailRatio = along / max(.001, vTrail);
        float width = max(.42, vSize * .30) * (1. - tailRatio * .42);
        float trail = (1. - smoothstep(width, width + 1.1, length(nearest))) * (1. - tailRatio);
        float alpha = (head * .90 + trail * .25) * vAlpha;
        if (alpha < .006) discard;
        gl_FragColor = vec4(vColor, alpha);
      }`
  });
  const returnPoints = new THREE.Points(returnGeometry, returnMaterial);
  returnPoints.frustumCulled = false;
  returnScene.add(returnPoints);

  function cancelPhotoReturn() {
    returnToken++;
    returnJob = null;
    returnGeometry.setDrawRange(0, 0);
    if (returnCanvas) {
      returnCanvas.hidden = true;
      returnCanvas.dataset.active = 'false';
    }
  }

  function frameScreenRect(frame) {
    const m = measure(frame);
    const projected = cursor.clone().project(camera);
    const rect = canvasEl.getBoundingClientRect();
    return {
      x: (projected.x * .5 + .5) * rect.width + rect.left - m.halfW,
      y: (-projected.y * .5 + .5) * rect.height + rect.top - m.halfH,
      width: m.halfW * 2,
      height: m.halfH * 2,
      behind: projected.z > 1
    };
  }

  function drawReturnImage(job, elapsed) {
    if (!returnCanvas || !returnCtx) return;
    // 480ms 的交叉淡化：查看器消失后，完整照片先自然柔化，再交给 GPU 微粒。
    if (elapsed >= .48) {
      if (!returnCanvas.hidden) returnCanvas.hidden = true;
      return;
    }
    const host = returnCanvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(host.width * dpr));
    const ph = Math.max(1, Math.round(host.height * dpr));
    if (returnCanvas.width !== pw || returnCanvas.height !== ph) {
      returnCanvas.width = pw;
      returnCanvas.height = ph;
    }
    returnCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    returnCtx.clearRect(0, 0, host.width, host.height);
    const fade = elapsed / .48;
    const smooth = fade * fade * fade * (fade * (fade * 6 - 15) + 10);
    returnCtx.globalAlpha = 1 - smooth;
    returnCtx.drawImage(job.image,
      job.fromRect.x - host.left, job.fromRect.y - host.top,
      job.fromRect.width, job.fromRect.height);
    returnCtx.globalAlpha = 1;
  }

  function renderPhotoReturn(renderer) {
    const job = returnJob;
    if (!job || !job.image || !job.count || !renderer) return;
    const elapsed = (performance.now() - job.started) / 1000;
    if (!Number.isFinite(job.total) || job.total <= 0) job.total = 2;
    const target = frameScreenRect(job.frame);
    if (!target.behind && target.width > 2) job.toRect = target;
    job.reveal = THREE.MathUtils.smoothstep(elapsed, job.total * .68, job.total * .99);
    if (!Number.isFinite(job.reveal)) job.reveal = 0;
    drawReturnImage(job, elapsed);

    if (elapsed >= job.total + .08) {
      job.reveal = 1;
      returnJob = null;
      returnGeometry.setDrawRange(0, 0);
      if (returnCanvas) {
        returnCanvas.hidden = true;
        returnCanvas.dataset.active = 'false';
      }
      window.dispatchEvent(new CustomEvent('noel:return-end'));
      return;
    }

    const view = canvasEl.getBoundingClientRect();
    returnUniforms.uTime.value = elapsed;
    returnUniforms.uFrom.value.set(
      job.fromRect.x - view.left, job.fromRect.y - view.top, job.fromRect.width, job.fromRect.height);
    returnUniforms.uTo.value.set(
      job.toRect.x - view.left, job.toRect.y - view.top, job.toRect.width, job.toRect.height);
    returnUniforms.uViewport.value.set(view.width, view.height);
    returnUniforms.uDpr.value = renderer.getPixelRatio();
    // 叠加在 Bloom 合成后的最终画面上：不清屏、不截断，只补一层屏幕空间微粒。
    const autoClear = renderer.autoClear;
    const previousTarget = renderer.getRenderTarget();
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    renderer.setScissorTest(false);
    renderer.clearDepth();
    renderer.render(returnScene, returnCamera);
    renderer.autoClear = autoClear;
    if (previousTarget) renderer.setRenderTarget(previousTarget);
  }

  function beginPhotoReturn(detail) {
    cancelPhotoReturn();
    const frame = [...frames, ...ringFrames].find(f => f.returnSource === detail?.source);
    if (!frame || !detail?.source || !detail.fromRect || !returnCanvas || !returnCtx) return;
    const token = returnToken;
    returnJob = {
      frame, fromRect: { ...detail.fromRect }, toRect: frameScreenRect(frame),
      reveal: 0, count: 0, total: 2, started: performance.now(), image: null
    };
    const prepareReturn = image => {
      if (token !== returnToken || !returnJob || returnJob.frame !== frame) return;
      const images = image;
      if (!(images.width > 0) || !(images.height > 0)) return;
      const columns = canvasEl.clientWidth < 700 ? 54 : 82;
      const rows = Math.max(54, Math.round(columns * image.height / image.width));
      const sample = document.createElement('canvas');
      sample.width = columns;
      sample.height = rows;
      const sctx = sample.getContext('2d', { willReadFrequently: true });
      sctx.drawImage(image, 0, 0, columns, rows);
      const pixels = sctx.getImageData(0, 0, columns, rows).data;
      const positions = returnBuffers.position;
      const color = returnBuffers.color;
      const timing = returnBuffers.timing;
      const path = returnBuffers.path;
      let count = 0;
      let total = 2;
      let seed = 918273;
      const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
      for (let y = 0; y < rows && count < RETURN_CAPACITY; y++) {
        for (let x = 0; x < columns && count < RETURN_CAPACITY; x++) {
          const offset = (y * columns + x) * 4;
          if (pixels[offset + 3] < 48) continue;
          const u = (x + .5) / columns;
          const v = (y + .5) / rows;
          positions[count * 3] = u;
          positions[count * 3 + 1] = v;
          positions[count * 3 + 2] = 0;
          color[count * 3] = pixels[offset] / 255;
          color[count * 3 + 1] = pixels[offset + 1] / 255;
          color[count * 3 + 2] = pixels[offset + 2] / 255;
          const delay = random() * .15 + Math.hypot(u - .5, v - .5) * .055;
          const duration = 1.34 + random() * .42;
          timing[count * 4] = delay;
          timing[count * 4 + 1] = duration;
          timing[count * 4 + 2] = Math.max(1.2, detail.fromRect.width / columns * (.54 + random() * .20));
          timing[count * 4 + 3] = .85 + random() * 1.10;
          path[count * 4] = (random() - .5) * 145 + (random() > .5 ? 1 : -1) * (36 + random() * 42);
          path[count * 4 + 1] = 18 + random() * 62;
          path[count * 4 + 2] = 3 + random() * 9;
          path[count * 4 + 3] = random();
          const span = delay + duration;
          if (Number.isFinite(span)) total = Math.max(total, span);
          count++;
        }
      }
      if (!count) return;
      // 使用已填充的静态 BufferGeometry，避免复用动态 attribute 时粒子着色器读到旧零值。
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions.slice(0, count * 3), 3));
      geometry.setAttribute('aColor', new THREE.BufferAttribute(color.slice(0, count * 3), 3));
      geometry.setAttribute('aTiming', new THREE.BufferAttribute(timing.slice(0, count * 4), 4));
      geometry.setAttribute('aPath', new THREE.BufferAttribute(path.slice(0, count * 4), 4));
      geometry.setDrawRange(0, count);
      returnGeometry.dispose();
      returnGeometry = geometry;
      returnPoints.geometry = geometry;
      returnJob.image = image;
      returnJob.count = count;
      returnJob.total = Number.isFinite(total) ? total : 2;
      returnJob.started = performance.now();
      returnCanvas.hidden = false;
      returnCanvas.dataset.active = 'true';
      returnCanvas.dataset.particles = String(count);
      returnCanvas.dataset.renderer = 'gpu';
      window.dispatchEvent(new CustomEvent('noel:return-start', { detail: { count, renderer: 'gpu' } }));
    };
    if (frame.returnImage) {
      // 查看器打开时已缓存合成画布，关闭事件内即可准备完成，不会先空白一帧。
      prepareReturn(frame.returnImage);
    } else {
      const image = new Image();
      image.onload = () => prepareReturn(image);
      image.onerror = cancelPhotoReturn;
      image.src = detail.source;
    }
  }
  window.addEventListener('noel:photo-return', event => beginPhotoReturn(event.detail));

  return {
    group: frames[0]?.pivot,
    raw: { frames, ringFrames, returnPoints, returnUniforms, returnJob: () => returnJob },
    update(t, ratio, pixelHeight, worldHeight, hold, fov, accent) {
      shown = t > 8.35;
      for (const f of frames) f.pivot.visible = shown;
      ringRoot.visible = shown && ringFrames.length > 0;
      timeU.value = t;
      holdU.value = hold || 0;
      accentU.value = accent || 0;
      appear.value = THREE.MathUtils.smoothstep(t, 8.85, 10.55);
      projU.value = (pixelHeight * ratio * .5) / Math.tan(fov * Math.PI / 360);
      if (!shown) return;

      const dt = ringLastTime ? Math.min(.10, Math.max(0, t - ringLastTime)) : 1 / 60;
      ringLastTime = t;
      const burstOpen = THREE.MathUtils.smoothstep(hold || 0, .32, .82);
      burstU.value = burstOpen;
      // 窄屏（手机竖屏）上把树上相框整体缩小，避免互相压住
      const narrow = Math.max(.72, Math.min(1, canvasEl.clientWidth / Math.max(1, canvasEl.clientHeight) / 1.3));
      // 看图浮层关掉后，相框也跟着收回来
      const viewerEl = document.getElementById('photo-viewer');
      if (current && viewerEl && viewerEl.hidden) current = null;

      // 常态只保留最面向镜头的两张，其他相框随绕树旋转柔和交接，避免侧视时互相压住。
      const towardList = frames.map(f => {
        const radial = Math.hypot(f.base.x, f.base.z) || 1;
        const toCamX = camera.position.x - f.base.x;
        const toCamZ = camera.position.z - f.base.z;
        return (f.base.x * toCamX + f.base.z * toCamZ) /
          (radial * (Math.hypot(toCamX, toCamZ) || 1));
      });
      const frontTwo = new Set(towardList.map((v, i) => [v, i])
        .sort((a, b) => b[0] - a[0]).slice(0, 2).map(v => v[1]));
      // 软阈值基准：第二朝前的分数（不足两张时退化成一档）
      const sortedToward = towardList.slice().sort((a, b) => b - a);
      const secondToward = sortedToward.length > 1 ? sortedToward[1] : (sortedToward[0] ?? 0);
      const viewYaw = Math.atan2(camera.position.x, camera.position.z);
      const rightX = Math.cos(viewYaw), rightZ = -Math.sin(viewYaw);
      const frontX = Math.sin(viewYaw), frontZ = Math.cos(viewYaw);
      const spreadSlots = [[-1.65,.90],[0,1.55],[1.65,.90],[-1.65,-1.10],[0,-1.65],[1.65,-1.10]];
      const slotScale = Math.max(.78, narrow);
      for (let i = 0; i < frames.length; i++) {
        const f = frames[i];
        const p = f.pivot;
        const a = accent || 0;
        const front = THREE.MathUtils.smoothstep(towardList[i], -.06, .30);
        // 以前用「最朝前的两张」这个硬集合：相框转到左右边界、名次一交换就从 1 掉到 0，
        // 看着像突然消失。改成围绕第二名做软阈值，名次交换时权重连续，过渡成自然隐退。
        const rankFade = THREE.MathUtils.smoothstep(towardList[i], secondToward - .16, secondToward + .03);
        const revealGoal = Math.max(rankFade * front, burstOpen, current === f ? 1 : 0);
        f.reveal += (revealGoal - f.reveal) * .16;
        f.toward = towardList[i];
        p.visible = shown && f.reveal > .008;
        f.halo.visible = f.reveal > .08;
        const returnAlpha = returnJob?.frame === f && Number.isFinite(returnJob.reveal) ? returnJob.reveal : 1;
        f.halo.material.uniforms.uReturn.value = returnAlpha;
        f.u.uFade.value = f.reveal * returnAlpha;
        const stagger = Math.min(1, Math.max(0, (burstOpen - i * .03) / .85));
        const target = Math.max(stagger, current === f ? 1 : 0);
        f.open += (target - f.open) * .18;
        const base = f.azimuth;
        const basePitch = p.userData.basePitch === undefined ? (p.userData.basePitch = p.rotation.x) : p.userData.basePitch;
        const turn = THREE.MathUtils.smoothstep(f.open, .18, .9);
        const camYaw = Math.atan2(camera.position.x - p.position.x, camera.position.z - p.position.z);
        const yawDelta = Math.atan2(Math.sin(camYaw - base), Math.cos(camYaw - base));
        p.rotation.z = .05 * Math.sin(t * f.rate + f.phase)
          + .03 * (hold || 0) * Math.sin(t * 2.2 + f.phase)
          + .14 * a * Math.sin(t * f.rate * 1.7 + f.phase);
        p.rotation.x = (basePitch + .02 * Math.sin(t * .7 + f.phase * 1.7) + .04 * a * Math.sin(t * 1.3 + f.phase)) * (1 - turn);
        p.rotation.y = base + yawDelta * turn;
        const g = (.86 + .14 * appear.value) * (1 + .045 * a) * (1 + .55 * f.open) * narrow;
        p.scale.setScalar(g);
        const push = 1 + .20 * f.open * (1 - burstOpen);
        const slot = spreadSlots[i];
        const slotX = (rightX * slot[0] + frontX * .65) * slotScale;
        const slotZ = (rightZ * slot[0] + frontZ * .65) * slotScale;
        const slotY = .25 + slot[1] * slotScale;
        p.position.set(
          f.base.x * push * (1 - burstOpen) + slotX * burstOpen,
          f.base.y * (1 - burstOpen) + slotY * burstOpen,
          f.base.z * push * (1 - burstOpen) + slotZ * burstOpen);
        f.u.uOpen.value = f.open;
      }

      // 悬浮相册环：以树体中心竖轴连续环绕。每个位置保留自己的轨道朝向，
      // 不再按前后或边缘硬隐藏；鼠标只是绕树观察，因此前后左右会随视角自然变化。
      const halfView = Math.tan(camera.fov * Math.PI / 360) * camera.position.length()
        * Math.max(.42, canvasEl.clientWidth / Math.max(1, canvasEl.clientHeight));
      const fit = Math.max(.55, Math.min(1, halfView * .92 / (ringRadius + .55)));
      const portrait = canvasEl.clientWidth < canvasEl.clientHeight;
      const frameFit = fit * (1 - (portrait ? .12 : 0) * burstOpen);
      ringSpin += dt * .102;
      for (let i = 0; i < ringFrames.length; i++) {
        const f = ringFrames[i];
        const a = f.baseAngle + ringSpin;
        const orbitRadius = ringRadius * frameFit * (1 + .14 * burstOpen);
        const x = Math.sin(a) * orbitRadius;
        const z = Math.cos(a) * orbitRadius;
        // 前后关系以当前相机视线为准，而不是固定世界 Z；鼠标绕树后遮挡仍正确。
        const viewDepth = x * frontX + z * frontZ;
        const yIdle = f.y + .05 * Math.sin(t * .6 + f.phase);
        const outerMagnitudeBase = 2.65 + Math.min(1., Math.abs(f.y) * .25);
        // 前/后排的外扩幅度用连续过渡，避免相框转到左右边界（viewDepth 过零）时位置突然一跳。
        const frontness = THREE.MathUtils.smoothstep(viewDepth, -1.05, 1.05);
        const outerMagnitude = outerMagnitudeBase * THREE.MathUtils.lerp(1, .62, frontness);
        const outerY = (f.y >= 0 ? 1 : -1) * outerMagnitude;
        const y = yIdle * (1 - burstOpen) + outerY * burstOpen;
        f.visible = true;
        f.group.visible = true;
        f.halo.visible = true;
        const returnAlpha = returnJob?.frame === f && Number.isFinite(returnJob.reveal) ? returnJob.reveal : 1;
        // 相框转到左右边界（viewDepth 过零）时绘制顺序会从前排 24 跳到后排 2.45，
        // 直接切会让照片“啪”一下消失。这里在过界前把它淡出、过界后再淡回来，
        // 淡出区间正好压在树影最密的地方，看上去是自然隐退而不是突然不见。
        const edgeGate = THREE.MathUtils.smoothstep(Math.abs(viewDepth), .02, .40);
        const edgeFade = current === f ? 1 : edgeGate;
        f.halo.material.uniforms.uReturn.value = returnAlpha * edgeFade;
        f.u.uFade.value = returnAlpha * edgeFade;
        f.group.position.set(x, y, z);
        const tilt = .035 * Math.sin(t * .55 + f.phase) + .16 * (accent || 0) * Math.sin(t * 2.1 + f.phase);
        const stagger = Math.min(1, Math.max(0, (burstOpen - i * .04) / .85));
        const target = Math.max(stagger, current === f ? 1 : 0);
        f.open += (target - f.open) * .16;
        // 与参考项目一致，朝向绑定轨道角；扩散后仍按当前位置与相机的关系摆向，不强制转向镜头。
        const orbitYaw = a + .06 * Math.sin(f.phase);
        const camYaw = Math.atan2(camera.position.x - x, camera.position.z - z);
        const selectedTurn = THREE.MathUtils.smoothstep(f.open - burstOpen, .12, .82);
        const focusDelta = Math.atan2(Math.sin(camYaw - orbitYaw), Math.cos(camYaw - orbitYaw));
        const targetYaw = orbitYaw + focusDelta * selectedTurn;
        const yawStep = Math.atan2(Math.sin(targetYaw - f.group.rotation.y), Math.cos(targetYaw - f.group.rotation.y));
        // 转身用 dt 归一的时间常数，低帧率设备上也不会明显滞后或甩过头。
        f.group.rotation.y += yawStep * (1 - Math.pow(.78, Math.max(.2, dt * 60)));
        f.group.rotation.x += (0 - f.group.rotation.x) * .18;
        f.group.rotation.z = tilt;
        const s = (1 + .38 * f.open) * (1 + .05 * (accent || 0)) * ringScale * frameFit;
        f.group.scale.set(f.w * s, f.h * s, 1);
        f.u.uOpen.value = f.open;
        // 扩散后星尘已经散成云，不再是一块实心树体：后排相框的明暗与遮挡按“扩散后的位置关系”重算，
        // 收起时再平滑回到前亮后暗的真实进深。
        const depthRaw = THREE.MathUtils.smoothstep(viewDepth, -orbitRadius, orbitRadius);
        // 只把进深压平一小部分：后排仍明显更暗，保留在星尘里穿行的空间感。
        const depthLevel = depthRaw + (.82 - depthRaw) * burstOpen * .30;
        f.u.uDepth.value = depthLevel;
        const treeBehind = (1 - THREE.MathUtils.smoothstep(viewDepth, -.85, .55)) * (1 - burstOpen * .92);
        for (const material of [f.card.material, f.spark.material, f.grains.material, f.halo.material]) {
          material.uniforms.uOcclusion.value = treeBehind;
        }
        // 常态：后半圈先于主树粒子（order 3/4）绘制，让枝叶星光自然遮住它；前半圈最后绘制。
        // 扩散后仍沿用这套前后关系，相框才会在星尘云里真正“穿进穿出”，而不是全部浮在最上层。
        const order = viewDepth >= 0 ? 24 : 2.45;
        f.halo.renderOrder = order - .1;
        f.card.renderOrder = order;
        f.grains.renderOrder = order + .35;
        f.spark.renderOrder = order + .65;
        f.depth = viewDepth;
        f.orbitAngle = a;
      }
    },
    renderReturn: renderPhotoReturn,
    pick(clientX, clientY) { return !!pick(clientX, clientY); },
    openAt(clientX, clientY) {
      const hit = pick(clientX, clientY);
      if (!hit) return false;
      focusFrame(hit.frame);
      return true;
    },
    openPhoto(photo, fromRect) {
      const frame = [...frames, ...ringFrames].find(f => f.photo && f.photo.url === photo.url);
      if (!frame) return false;
      focusFrame(frame, fromRect);
      return true;
    },
    preview(artIdx, aspect, url) {
      return new Promise(resolve => {
        const lay = layoutFor(aspect);
        const k = 560 / ART_H;
        whenArt(artIdx, () => {
          const done = img => resolve(composeCanvas(artIdx, lay, img, k).toDataURL('image/png'));
          if (url) whenImage(url, done);
          else done(null);
        });
      });
    },
    debug() {
      const rect = canvasEl.getBoundingClientRect();
      return [...frames, ...ringFrames].map((frame, index) => {
        const m = measure(frame);
        const p = cursor.clone().project(camera);
        return {
          index, kind: frame.kind, photo: !!frame.photo && !frame.photo.builtin,
          x: Math.round((p.x * .5 + .5) * rect.width + rect.left),
          y: Math.round((-p.y * .5 + .5) * rect.height + rect.top),
          halfW: Math.round(m.halfW), halfH: Math.round(m.halfH), open: +frame.open.toFixed(2),
          facing: +m.facing.toFixed(2), visible: frame.kind === 'tree' ? frame.pivot.visible : frame.group.visible,
          reveal: frame.kind === 'tree' ? +frame.reveal.toFixed(3) : 1,
          returning: returnJob?.frame === frame,
          returnAlpha: +(returnJob?.frame === frame ? returnJob.reveal : 1).toFixed(3),
          returnParticles: returnJob?.frame === frame ? returnJob.count : 0,
          orbit: frame.kind === 'ring' ? +(frame.orbitAngle || 0).toFixed(4) : null,
          wx: frame.kind === 'ring' ? +frame.group.position.x.toFixed(3) : null,
          wz: frame.kind === 'ring' ? +frame.group.position.z.toFixed(3) : null,
          yaw: frame.kind === 'ring' ? +frame.group.rotation.y.toFixed(4) : null,
          w: +frame.w.toFixed(2), h: frame.h, fade: +frame.u.uFade.value.toFixed(2),
          depth: frame.kind === 'ring' ? +(frame.depth || 0).toFixed(3) : null,
          depthLight: +frame.u.uDepth.value.toFixed(3), knee: +frame.u.uKnee.value.toFixed(3), dim: +frame.u.uDim.value.toFixed(3), order: frame.card.renderOrder,
          occlusion: +(frame.card.material.uniforms.uOcclusion?.value || 0).toFixed(3),
          grains: frame.grains?.userData.particleCount || 0,
          ready: frame.u.uReady.value, appear: +frame.u.uAppear.value.toFixed(2),
          blend: frame.card.material.blending, transparent: frame.card.material.transparent,
          spark: frame.spark ? { vis: frame.spark.visible, n: frame.spark.geometry.attributes.position.count,
            z: frame.spark.position.z, cz: frame.card.position.z, parent: !!frame.spark.parent } : null
        };
      });
    },
    click(clientX, clientY) {
      const hit = pick(clientX, clientY);
      if (hit) focusFrame(hit.frame);
      else if (current) { current = null; viewerRequest++; album?.closeViewer(); }
      return !!hit;
    },
    close() { current = null; viewerRequest++; }
  };
}
</script>




