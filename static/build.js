// 构建「冬日来信 · 极光粒子圣诞树」单文件网页
// 用法: node build.js <输出路径>
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const read = name => fs.readFileSync(path.join(dir, name), 'utf8');

const css = read('style.css');
const template = read('template.html');

function scriptBlocks(file) {
  const text = read(file);
  const blocks = [];
  const re = /<script>([\s\S]*?)<\/script>/g;
  let match;
  while ((match = re.exec(text))) blocks.push(match[1]);
  if (!blocks.length) throw new Error('no <script> block in ' + file);
  return blocks;
}

const graphics = read('noel-graphics.js').replace(/<\/script>[\s\S]*$/, '').trim();
const soundBlocks = scriptBlocks('sound.js');          // 音乐控制 + Canvas2D 兼容动画
const gestureBlocks = scriptBlocks('gestures.js');     // MediaPipe 手势
const frameDataBlocks = scriptBlocks('frame-data.js'); // 相框点云数据
const frameImgBlocks = scriptBlocks('frame-img.js');   // 相框照片
const albumBlocks = scriptBlocks('album.js');          // 本地相册（IndexedDB）
const frameBlocks = scriptBlocks('frame.js');          // 相框粒子对象
const beatBlocks = scriptBlocks('beat-env.js');        // 音乐律动包络
const fireworksBlocks = scriptBlocks('fireworks.js');  // 粒子烟花
const treeBlocks = scriptBlocks('tree.js');            // 主场景
const startupBlocks = scriptBlocks('startup.js');      // 启动器

if (treeBlocks.length !== 1) throw new Error('tree.js should have exactly one script block');
if (gestureBlocks.length !== 1) throw new Error('gestures.js should have exactly one script block');
if (frameDataBlocks.length !== 1) throw new Error('frame-data.js should have exactly one script block');
if (frameImgBlocks.length !== 1) throw new Error('frame-img.js should have exactly one script block');
if (albumBlocks.length !== 1) throw new Error('album.js should have exactly one script block');
if (frameBlocks.length !== 1) throw new Error('frame.js should have exactly one script block');
if (beatBlocks.length !== 1) throw new Error('beat-env.js should have exactly one script block');
if (fireworksBlocks.length !== 1) throw new Error('fireworks.js should have exactly one script block');
if (startupBlocks.length !== 1) throw new Error('startup.js should have exactly one script block');

// 背景音乐用 MP3：小米、夸克、UC 这些内置浏览器对 m4a(AAC) 支持不稳，MP3 基本都能放。
const audioFile = path.join(dir, 'loop.mp3');
const greetingFile = path.join(dir, '..', '圣诞快乐🥳🎄.mp3');
const toSrc = (file, type) => 'data:' + type + ';base64,' + fs.readFileSync(file).toString('base64');
const audioSrc = toSrc(audioFile, 'audio/mpeg');
const greetingSrc = fs.existsSync(greetingFile) ? toSrc(greetingFile, 'audio/mpeg') : '';

const scripts = [
  '  <script>\n' + graphics + '\n</script>',
  ...soundBlocks.map(code => '  <script>' + code + '</script>'),
  ...gestureBlocks.map(code => '  <script>' + code + '</script>'),
  ...frameDataBlocks.map(code => '  <script>' + code + '</script>'),
  ...frameImgBlocks.map(code => '  <script>' + code + '</script>'),
  ...albumBlocks.map(code => '  <script>' + code + '</script>'),
  ...frameBlocks.map(code => '  <script>' + code + '</script>'),
  ...beatBlocks.map(code => '  <script>' + code + '</script>'),
  ...fireworksBlocks.map(code => '  <script>' + code + '</script>'),
  '  <script>' + treeBlocks[0] + '</script>',
  '  <script>' + startupBlocks[0] + '</script>'
].join('\n\n');

const html = template
  .replace('{{CSS}}', () => css)
  .replace('{{AUDIO}}', () => audioSrc)
  .replace('{{GREETING}}', () => greetingSrc)
  .replace('{{SCRIPTS}}', () => scripts);

if (html.includes('{{')) {
  const left = html.match(/\{\{[A-Z]+\}\}/g);
  throw new Error('unreplaced token: ' + left.join(', '));
}

const out = process.argv[2] || path.join(dir, 'out.html');
fs.writeFileSync(out, html, 'utf8');
console.log('built', out, (fs.statSync(out).size / 1048576).toFixed(2) + ' MiB');
