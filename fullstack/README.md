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
- 访客分享页右上角提供「写一封自己的」入口，返回本地创作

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
- 分享照片在浏览器内使用 AES-GCM-256 加密后再上传，服务端只保存密文和随机对象路径。
- 分享密钥为 32 字节随机数，base64url 编码后 43 字符，只出现在链接 `#` 片段和本地 localStorage。
- 服务端不持有密钥，不能解密照片，也不保存原文件名、扩展名、真实宽高或 EXIF。
- 分享链接创建后 7 天有效；删除分享会清理服务器密文文件并写入已删除墓碑。

## 接口

所有分享接口均为匿名访问：

- `POST /api/shares` 创建分享
- `GET /api/shares/:code` 读取分享
- `PUT /api/shares/:code` 使用 editToken 更新照片
- `DELETE /api/shares/:code` 使用 editToken 删除分享
- `POST /api/shares/purge` 清理过期分享

共享类型定义在 `shared/api.interface.ts`，前端请求封装在 `client/src/api/shares.ts`。

## 说明

体验页由 React 外壳通过 `srcDoc` 承载静态页面，页面内的交互脚本与 React 外壳通过 `postMessage` 通信。体验页的静态资源位于 `client/public/experience/assets/`。

本项目依赖妙搭平台提供的运行时能力。仅有源码时，数据库、身份认证、文件存储和生产部署需要按平台环境配置后再运行。

## 本仓库里的说明

- 音频未随仓库分发：`client/public/experience/assets/` 下缺 `loop.mp3`（背景音乐）与 `greeting.mp3`（祝福语音），补上这两个文件即可恢复声音，README 之外不需要改代码。
- 加密参数：AES-GCM-256，每张照片随机 12 字节 IV，密文格式 `[0x01][IV 12B][密文 + tag]`，AAD 为 `noel-share-v1`；密钥是 32 字节随机数，base64url 编码后放在分享链接的 `#k=` 片段里。
- 运行依赖平台提供的数据库、文件存储与运行时，`npm run dev` 需要 `.env` 里的平台凭证；仓库主要用于代码存档。
