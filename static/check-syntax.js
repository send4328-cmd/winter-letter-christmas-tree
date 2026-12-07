// 逐个检查 src 下脚本块的语法
const fs = require('fs');
const path = require('path');
const dir = __dirname;
for (const file of ['album.js', 'frame.js', 'tree.js', 'style.css', 'sound.js', 'fireworks.js', 'startup.js', 'beat-env.js']) {
  if (file.endsWith('.css')) continue;
  const text = fs.readFileSync(path.join(dir, file), 'utf8');
  const blocks = [...text.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  blocks.forEach((code, i) => {
    try {
      new Function(code);
      console.log('ok', file, i);
    } catch (error) {
      console.log('FAIL', file, i, error.message);
      process.exitCode = 1;
    }
  });
}
