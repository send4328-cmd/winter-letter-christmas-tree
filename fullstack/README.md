# 冬日来信 · 极光圣诞树

沉浸式冬日主题单页应用：银蓝色星尘汇聚成圣诞树，支持写下名字、语音祝福、粒子烟花、手势交互，以及手绘照片相框。照片既可以只保存在浏览器本地，也可以生成 7 天有效的端到端加密分享链接，让朋友在浏览器中解密查看。

## 功能

- 星尘粒子圣诞树、极光背景、粒子烟花与开场动画
- 写名字后由星尘在夜空中汇聚祝福
- 本地上传照片，自动压缩后存入 IndexedDB
- 照片分配到树上的固定相框与环绕树体的悬浮相册环
- 手绘相框查看器、照片拖动旋转、手势识别
- 背景音乐与语音祝福
- 生成端到端加密分享链接，接收方在浏览器本地解密
- 分享链接 7 天有效，支持更新、删除与过期清理
- 两种分享模式：专属分享（每条独立内容与链接，可加备注）与通用分享（一份内容、一条链接多人共用）
- 分享管理面板：按专属 / 通用分组，查看、修改、复制、撤销各条链接
- 本地多作品隔离：每个专属分享有自己的照片与信件，互不影响
- 右上角控制栏可收起，只留一枚低亮度「展开」胶囊；手势按钮随开关状态切换文案
- 访客分享页右上角提供「写一封自己的」入口，返回本地创作

## 视觉设计

全站颜色集中在 `client/src/noel-theme.css` 的设计令牌里：深夜墨绿底 `#0a1512`、暖象牙白 `#f0ece2`、香槟金 `#d8b477 / #e6cfa4`、低饱和薄荷绿 `#9eb3a5`。弹窗、卡片、按钮、输入框、chip 等共用 `noel-glass / noel-primary / noel-ghost / noel-input / noel-chip` 类，改主题只改这一份。

- **开信**：信封（纸色渐变 + 细金边 + 四折线 + 纸纹 + 松枝雪花 + 火漆印）→ 封盖 3D 翻开 → 火漆裂两半 → 金屑上浮 → 信纸抽出展开 → 「收下」淡入，全程约 2 秒。
- **信纸**：暖米白 + 细噪点 + 顶部 `A LETTER FOR YOU` + 衬线称呼 + 行高 1.95 + 首行缩进 + 落款右对齐。
- **写信**：深色玻璃弹层、收信对象 chip、细金边焦点态、底部取消/删除/确认三按钮，进出场带淡入 + scale。
- **整体**：控制栏、相册、看图浮层、提示胶囊、手势小窗统一为细暖边 + 模糊深底，交互过渡 180~250ms。

## 技术栈

- React 19 + TypeScript + Vite
- NestJS 10 + Drizzle ORM
- PostgreSQL（分享记录、照片密文引用、墓碑状态）
- Tailwind CSS 4 + shadcn/ui
- Web Crypto API（AES-GCM-256）
- IndexedDB（本地相册）

## 目录

```text
client/                 React 前端
  public/experience/    体验页静态资源（脚本、样式、音频）
  src/pages/experience/ 体验页外壳、分享流程、加密与上传
server/                 NestJS 后端
  modules/shares/       分享创建、读取、更新、删除与清理
  database/schema.ts    Drizzle 表定义
shared/                 前后端共享类型
scripts/                开发、构建与 lint 脚本
```

## 本地开发

要求 Node.js >= 22.18.0、npm >= 10。

```bash
npm install
cp .env.example .env
npm run dev
```

常用命令：

```bash
npm run dev            # 同时启动前后端开发服务
npm run type:check     # 前后端 TypeScript 检查
npm run lint           # lint + stylelint
npm run build          # 构建前后端产物
npm start              # 以生产模式启动服务端
```

## 环境变量

仓库不包含真实 `.env`。本地可从 `.env.example` 复制：

```dotenv
LOG_DIR=./logs
LOG_REQUEST_BODY=true
LOG_RESPONSE_BODY=true
```

生产环境的数据库、身份、文件存储等能力由妙搭平台运行时注入，不要把平台凭证或真实 `.env` 提交到仓库。

## 数据与隐私

- 本地相册保存在浏览器 IndexedDB，照片只在当前浏览器内使用。
- 本地内容按「作品」隔离：每份作品有自己的照片集合与信件，切换作品不会互相污染。
- 分享照片与信件在浏览器内使用 AES-GCM-256 加密后再上传，服务端只保存密文和随机对象路径。
- 分享密钥为 32 字节随机数，base64url 编码后 43 字符，只出现在链接 `#` 片段和本地 localStorage。
- 更新已有分享时必须沿用原 code 与原密钥，链接地址不变；否则已发出的链接会解不开新内容。
- 服务端不持有密钥，不能解密照片，也不保存原文件名、扩展名、真实宽高或 EXIF。
- 备注只保存在本地，不上传服务端。
- 分享链接创建后 7 天有效；撤销分享会清理服务器密文文件并写入已删除墓碑，不影响其他分享。

## 接口

所有分享接口均为匿名访问：

- `POST /api/shares` 创建分享（照片与信件至少一项，两者都没有会被拒绝）
- `GET /api/shares/:code` 读取分享（区分不存在 / 已删除 / 已过期）
- `PUT /api/shares/:code` 使用 editToken 全量替换照片与信件，成功后删除旧密文文件
- `DELETE /api/shares/:code` 使用 editToken 删除分享并清理密文文件
- `POST /api/shares/purge` 清理过期分享

共享类型定义在 `shared/api.interface.ts`，前端请求封装在 `client/src/api/shares.ts`。

## 缺失素材

为使仓库可公开，下面两段音频未纳入版本库，使用前请自行放到 `client/public/experience/assets/`：

- `loop.mp3`：背景音乐，约 2.4 MB，112 kbps 立体声 MP3（必须为 MP3，AAC/M4A 在部分国产浏览器内置内核里解码不稳定）
- `greeting.mp3`：「Merry Christmas」语音祝福

缺少这两个文件时，页面其余部分仍可运行，只是没有声音。

## 说明

体验页由 React 外壳通过 `srcDoc` 承载静态页面，页面内的交互脚本与 React 外壳通过 `postMessage` 通信。体验页的静态资源位于 `client/public/experience/assets/`。

本项目依赖妙搭平台提供的运行时能力。仅有源码时，数据库、身份认证、文件存储和生产部署需要按平台环境配置后再运行。
