// 读取页面关键尺寸
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9800 + Math.floor(Math.random() * 150);
const profile = path.join(require('os').tmpdir(), 'cdp-size-' + Date.now());
const url = process.argv[2];
const width = Number(process.argv[3] || 390);
const height = Number(process.argv[4] || 844);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--hide-scrollbars', '--mute-audio', '--no-first-run', '--window-size=' + width + ',' + height,
  '--user-data-dir=' + profile, '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = p => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port: PORT, path: p }, res => {
    let d = ''; res.on('data', c => d += c); res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
  }).on('error', reject);
});
(async () => {
  let list;
  for (let i = 0; i < 60; i++) { try { list = await getJSON('/json/list'); if (list.length) break; } catch (e) { } await sleep(250); }
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pending = new Map();
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise(res => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url });
  await sleep(6000);
  const r = await send('Runtime.evaluate', {
    expression: `(() => {
      const slot = document.querySelector('.letter-slot').getBoundingClientRect();
      const canvas = document.querySelector('#tree-canvas');
      const body = document.body.getBoundingClientRect();
      return JSON.stringify({
        innerWidth, innerHeight, dpr: devicePixelRatio,
        slot: {x: slot.x, y: slot.y, w: slot.width, h: slot.height},
        canvasClient: [canvas.clientWidth, canvas.clientHeight],
        body: {w: body.width, h: body.height},
        scrollW: document.documentElement.scrollWidth
      });
    })()`, returnByValue: true
  });
  console.log(r.result.result.value);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  require('fs').writeFileSync(process.argv[5] || 'size-shot.png', Buffer.from(shot.result.data, 'base64'));
  ws.close(); chrome.kill(); process.exit(0);
})().catch(e => { console.error(e); chrome.kill(); process.exit(1); });
