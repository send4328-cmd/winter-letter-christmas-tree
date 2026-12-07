# 单文件网页版

原生 WebGL/粒子实现的圣诞树：写下名字，名字与 *Merry Christmas* 由星尘汇聚成形，祝福语音与烟花同时出现，相册照片挂上树并绕树环绕。

## 构建

```bash
node check-syntax.js
node build.js out.html
```

`build.js` 会把 `template.html`、`style.css` 和其余模块按顺序内联进一个自包含的 `out.html`，音频以 base64 内嵌，双击即可打开。

## 模块

| 文件 | 作用 |
| --- | --- |
| `template.html` | 页面骨架、开屏卡片、控制栏 |
| `style.css` | 界面样式与响应式 |
| `noel-graphics.js` | 背景、极光、雪、星空 |
| `tree.js` | 树体粒子、名字星尘、时间线编排、烟花触发 |
| `frame.js` | 相框挂载、绕树环绕、照片着色、点击查看 |
| `frame-data.js` | 相框手绘纹样数据 |
| `frame-img.js` | 相框贴图与照片合成 |
| `album.js` | 相册：上传、压缩、缩略图、查看器 |
| `sound.js` | 背景音乐与祝福语音：手势重试、blob 解码兜底 |
| `gestures.js` | 握拳 / 捏合手势与视角控制 |
| `beat-env.js` | 节拍与氛围参数 |
| `fireworks.js` | 粒子烟花 |
| `startup.js` | 启动顺序 |
| `size.js` | 画布尺寸与像素比 |

## 音频

仓库没有附带音频，需要自己放两个文件再构建：

```
loop.mp3                 背景音乐，循环播放
../圣诞快乐🥳🎄.mp3       祝福语音，约 11 秒
```

`build.js` 顶部的 `audioFile` 与 `greetingFile` 指向这两个路径，读不到语音时 `{{GREETING}}` 会留空，页面仍能跑但没有祝福语音。

## 几个实现细节

- 名字用马善政毛笔体渲染成粒子，等 `document.fonts.load` 完成后再落字，避免字形抖动。
- 相框按照片比例九宫格自适应，转到左右边界时先淡出再淡入，避免前后半圈切换的硬切。
- 照片按线性光重新着色（`pow(rgb, 2.2) * 1.45`），配合 ACES 输出，白底照片不会糊成一片。
- 背景音乐先 fetch 成 blob 再赋给 `audio.src`，绕开部分内置浏览器对内联 data URI 的解码问题。
