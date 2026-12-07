# 冬日来信 · 极光圣诞树

沉浸式单页应用：星尘极光圣诞树、名字汇聚、语音祝福、粒子烟花与手绘照片相框。支持本地上传照片，也支持生成 7 天有效的端到端加密分享链接，让朋友在浏览器里解密后看到同一批照片。

## 架构

- **React 外壳**：`client/src/pages/experience/ExperiencePage.tsx` 全屏承载页面，负责分享码路由、服务端读取、分享对话框与状态覆盖层。
- **体验页 iframe**：原始静态页拆分为 `client/src/pages/experience/experience.html`（HTML）与 `client/public/experience/assets/*`（脚本、样式、音频、贴图）。HTML 通过 `?raw` 内嵌为字符串，注入 `<base href="...experience/">` 与 `window.__NOEL_MODE__` 后用 `srcDoc` 渲染。不要改回直接请求 `experience/index.html`：开发态 HTML 请求会被平台页面路由接管，返回 React 应用造成 404。
- **iframe 与宿主通信**：`client/public/experience/assets/bridge.js` 通过 `postMessage` 与宿主互发消息，按 `event.source` 校验来源。
  - 子 → 父：`noel:bridge-ready`、`noel:album-ready`、`noel:album-change`、`noel:open-share`、`noel:write-own`
  - 父 → 子：`noel:shared-photos`、`noel:share-error`
- **模式**：无分享码为 `local`，照片只存浏览器；带 `/s/:code#k=<密钥>` 为 `share`，隐藏上传/删除/分享入口，等待宿主从 URL 片段取密钥并在浏览器本地解密服务端密文。密钥缺失时为 `incomplete`，旧版明文分享为 `legacy`，解密失败为 `decrypt-error`，发送者已删除为 `deleted`，过期仍为 `expired`，链接写错/不存在为 `notfound`。
- **三态链接**：`GET /api/shares/:code` 用 `share_tombstone` 区分：墓碑 `deleted` 返回 200 + `{ state: 'deleted' }`；墓碑或现存分享已过期返回 410；无分享且无墓碑返回 404。三种状态使用不同提示文案，已删除不会进入解密失败或链接不完整分支。
- **音频与时序**：背景音乐 `loop.mp3`、祝福语音 `greeting.mp3`，启动时先 fetch 成 blob URL 再播放；播放被拦时保留手势监听直到真正出声。祝福语音与烟花同在 `FIRST_GRAIN` 触发，语音失败不影响烟花。

## 数据

- **本地相册**：IndexedDB `noel-album`（库 1，store `photos`）。选图时在浏览器内缩放到长边 1400px、`image/jpeg` 质量 0.86；最多 10 张、单张 ≤15MB，无保留原图选项。
- **端到端加密**：照片在浏览器内用 AES-GCM-256 加密后再上传。每张照片随机 12 字节 IV，密文格式为 `[版本字节 0x01][12 字节 IV][密文+GCM tag]`，AAD 为 `noel-share-v1`。密钥为 32 字节随机数、base64url 编码后 43 字符，只出现在分享链接 `#` 片段和浏览器 localStorage（用于再次复制/更新），不出现在路径、查询参数、请求体、接口返回或服务端日志。
- **上传文件**：文件名为 18 字节随机 base64url，无扩展名，类型 `application/octet-stream`；服务端只存密文与随机路径，不存原文件名、扩展名、宽高、EXIF 或明文缩略图。
- **密文下载**：`download_url` 是根路径 `/spark/app/<appId>/runtime/...`，不是应用基路径下的资源。前端下载必须按 `window.location.origin` 取绝对路径，并显式覆盖 `axiosForBackend` 的 `baseURL: ''`；否则会被拼成 `/app/<appId>/spark/...`，拿到应用路由响应而非密文字节，表现为接收端解密失败。
- **照片分配**：前 6 张挂在固定树框，第 7～10 张进入环绕树体的悬浮相册环；环半径按照片宽度自动扩展，10 张时环上照片互不重叠。
- **PostgreSQL**：`share`（分享码、editToken、过期时间）与 `share_photo`（外键级联、排序、bucket/filePath、密文 URL）。`width` / `height` 固定写 0，仅作为密文记录占位，不承载真实尺寸。RLS 允许匿名读写。
- **墓碑表**：`share_tombstone`（`code` 唯一、`state` 为 `deleted` / `expired`）记录已删除或已过期分享的链接状态，不保存照片、密钥或 editToken。新分享码生成时会跳过已有墓碑码。
- **有效期**：创建后 7 天。读取过期分享返回 410，删除记录与文件并写入 `expired` 墓碑；创建/读取时顺带清理过期批次。`server/modules/shares/shares.automation.ts` 绑定 `daily_share_purge` 定时任务（每天 03:00 Asia/Shanghai）兜底清理，触发器已启用，发布后随线上版本执行。
- **文件存储**：前端 `getDataloom()` + `getDefaultBucketId()` 上传密文；服务端 `FileService.remove` 清理过期或更新替换掉的文件。

## 接口（均匿名）

- `POST /api/shares` 创建分享，必须带 `encryptionVersion: 1`；返回 `code`、`editToken`、`expiresAt`、`encrypted: true`、照片密文引用
- `GET /api/shares/:code` 读取分享；不存在 404，过期 410；密文分享返回 `encrypted: true` 与照片密文引用，旧版明文分享返回 `encrypted: false` 且 `photos: []`
- `PUT /api/shares/:code` 用 `editToken` 整体替换照片，同样必须带 `encryptionVersion: 1`；令牌不符 403，过期 410
- `DELETE /api/shares/:code` 删除分享；请求体 `{ editToken }`。只有持有该分享 editToken 的创建者可删，令牌不符 403。删除顺序为：严格删除全部密文文件（任一文件删除失败即中止，不改数据库），再在同一事务里写入 / 更新 `deleted` 墓碑并删除 `share`（`share_photo` 级联删除）。重复删除已删除分享、删除已过期分享均幂等返回 `{ deleted: true }`。
- `POST /api/shares/purge` 清理过期分享

共享类型在 `shared/api.interface.ts`；前端请求在 `client/src/api/shares.ts`。服务端只校验密文版本标记，无法验证上传内容是否真为密文；它不持有密钥，也不能解密。

## 交互约定

- 右上角入口由体验页自身渲染：分享（仅本地模式）、相册、手势、音乐、重播；分享访客视图最后一项为「写一封自己的」（仅 share 模式显示）。点击时先暂停 iframe 内全部音频并复位祝福，再向宿主发 `noel:write-own`；宿主 `navigate('/')` 回到本地创作，不复用分享照片。
- 分享链接格式：`<应用地址>/s/<分享码>#k=<43 字符 base64url 密钥>`。复制按钮与地址栏复制都保留 `#k=`；路径里的分享码可见，密钥只在片段里，浏览器不会把它发给服务器。
- 分享对话框由 React 渲染，展示相册照片、7 天删除说明、生成/更新链接与复制。
- 删除入口在弹窗主按钮下方右下角，次级小号文字按钮"删除分享链接"，不与主按钮同等醒目。点击后弹出二次确认，说明"链接立即失效、服务器照片一并删除、对方只能看到已删除、无法恢复"，提供"取消"和"确认删除"。确认后按钮显示"删除中…"并禁用；成功后弹窗切为已删除状态：链接输入框置灰不可复制，显示"分享已删除，服务器上的照片已清理。"，保留"重新生成分享"入口；失败显示"删除失败，请重试"，不切换为已删除。
- 删除成功后清空本地分享记录与密文上传缓存，重新生成时必须重新加密上传，不能复用已删文件。
- 分享模式仍保留开场写名字、语音、烟花、相框拖动旋转与查看大图；相册只读。
- 打开缺密钥或被截断的链接时显示「链接不完整，请向发件人重新要一份完整链接」，并提供重新粘贴完整链接的输入入口；旧版不带密钥的分享链接同样走这个提示。旧版分享即使被附上密钥，也只会显示旧版提示，不再下发明文照片。
- 解密失败时显示明确错误，不回退到明文；加密失败或浏览器不支持 Web Crypto 时直接报错，不上传明文。
- 悬浮相册环在前后半圈交界处用约 0.7 秒透明度过渡，避免左右边缘硬切；照片查看浮层不受影响。
- 移动端控制栏强制单行：`flex-wrap: nowrap`，按钮字号 10～11px、间距自适应；祝福/烟花出现后共 7 项也不换行、不溢出。
- 上传区域与分享对话框必须保留说明：照片仅用于本页展示、7 天后自动删除；禁止上传违法或侵犯他人隐私的照片。

## 服务端可见信息

- 应用数据库：`share.code`、`share.edit_token`、`share.expires_at`、审计时间与操作者；`share_photo.photo_url`、`bucket_id`、`file_path`、`sort_order`、固定为 0 的 `width` / `height`；`share_tombstone.code`、`state`、审计时间与操作者。
- 文件存储：密文对象、随机对象名、bucket、路径、字节大小、上传时间、`application/octet-stream` 类型。
- 请求体：`encryptionVersion`、照片密文引用；不包含密钥、原文件名、扩展名、真实宽高或 EXIF。
- 服务端看不到照片内容、原始文件名、图片类型、真实尺寸、拍摄时间，也无法自行解密；密文字节大小和上传时间仍可见。

## 视觉

- 全屏、无滚动，深墨绿底 `#04100c`，金铜点缀 `#f0d6a0`，文字暖白 `#f5ead4`。
- 标题手写体 `"Ma Shan Zheng", "Songti SC", serif`；正文 `"Avenir Next", "PingFang SC", sans-serif`。
- 弹层为深绿玻璃质感，边框低透明度金色，大圆角与柔和暗影；不引入浅色模式。

## 检查

- 类型：`npm run type:check`
- 提交前确认 `GET /api/shares/:code`、`POST /api/shares`、`DELETE /api/shares/:code`、过期 410 与已删除 200 仍符合上述契约。
