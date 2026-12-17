# 冬日来信 · 极光圣诞树

沉浸式单页应用：星尘极光圣诞树、名字汇聚、语音祝福、粒子烟花与手绘照片相框。支持本地上传照片、写一封冬日来信，也支持生成 7 天有效的端到端加密分享链接，让朋友在浏览器里解密后看到同一批照片和/或信件。

本机可保存多条作品：专属分享各自拥有独立链接与密钥（最多 12 条），通用分享全局只有一条；同一作品的照片与信件共用该作品的链接和密钥。

## 架构

- **React 外壳**：`client/src/pages/experience/ExperiencePage.tsx` 全屏承载页面，负责作品状态与迁移、分享码路由、服务端读取、分享/写信/管理弹层与状态覆盖层。
- **作品数据**：`draft-storage.ts` 管理 localStorage `noel-drafts-v1`（`{ activeId, drafts }`），Draft 含 `id / kind / note / letter / photoIds / share / status / createdAt / updatedAt`；信件按作品存在 `noel-letter-drafts-v1`（draftId → LetterContent）。首次启动若没有新 key，把旧 `noel-share-v1` 迁为一条 `kind=universal`、备注「旧版分享」的作品，保留 code / editToken / key / expiresAt / letterFingerprint，并把旧 `noel-letter-draft-v1` 归入该作品；旧 key 只读不再写。IndexedDB 升到 v2 时为无 `draftId` 的旧照片补字段并归属该迁移作品。
- **两种作品**：专属分享每条独立，最多 12 条；通用分享全局唯一，已存在时新建直接切到已有那条。未生成链接前可切换类型，已生成链接后不可改。每条作品最多 10 张照片、1 封信。
- **体验页 iframe**：原始静态页拆分为 `client/src/pages/experience/experience.html`（HTML）与 `client/public/experience/assets/*`（脚本、样式、音频、贴图）。HTML 通过 `?raw` 内嵌为字符串，注入 `<base href="...experience/">` 与 `window.__NOEL_MODE__` 后用 `srcDoc` 渲染。不要改回直接请求 `experience/index.html`：开发态 HTML 请求会被平台页面路由接管，返回 React 应用造成 404。
- **iframe 与宿主通信**：`client/public/experience/assets/bridge.js` 通过 `postMessage` 与宿主互发消息，按 `event.source` 校验来源。
- **相册同步单一事实来源**：宿主 `albumPhotos` 只由 iframe 的 `noel:album-ready` / `noel:album-change` 写入；`loadDraftPhotos` 仅在该作品尚未从 iframe 汇报过时兜底，结果回来若 iframe 已先同步则丢弃（`albumSyncedDraftRef`）。禁止在同步 effect 里先 `setAlbumPhotos([])` 再异步回填——那会在弹窗里制造「有照片却显示 0 / 10」的空窗。`experienceDoc` 依赖 `activeDraftId`，切换作品时 srcDoc 重建，保证注入的 `window.__NOEL_ACTIVE_DRAFT_ID__` 与宿主一致；draftId 不匹配的相册消息会回发 `noel:set-draft` 而不是静默丢弃。
  - `setAlbumPhotos([])` 只在 `activeDraftId` 确实会变（切到另一条作品、删除当前作品）时调用：切换专属/通用类型时若 `changeDraftKind` 返回 `switched: false`（原地改 kind 或点了已选中类型），作品与 iframe 都没变，清空后没有任何回填路径，相册会永久显示 0 / 10；重复点已选中类型同时清空提示语。
  - 子 → 父：`noel:bridge-ready`、`noel:album-ready`、`noel:album-change`、`noel:open-share`、`noel:open-letter`、`noel:write-own`
  - 父 → 子：`noel:shared-photos`、`noel:share-error`、`noel:share-pending`、`noel:letter-start`、`noel:letter-error`、`noel:letter-ui`（`{ open: boolean }`，控制 iframe 内底部提示）
- **模式**：无分享码为 `local`，当前作品的草稿只存浏览器；带 `/s/:code#k=<密钥>` 为 `share`，隐藏上传/删除/分享/写封信入口，等待宿主从 URL 片段取密钥并在浏览器本地解密服务端密文。密钥缺失时为 `incomplete`，旧版明文分享为 `legacy`，解密失败为 `decrypt-error`，发送者已删除为 `deleted`，过期仍为 `expired`，链接写错/不存在为 `notfound`。本地模式的照片上传、删除、可见列表都按当前作品隔离。
- **写信与收信**：宿主渲染 `LetterComposer.tsx`（居中弹层、四类收信对象、称呼/正文/落款可编辑、取消/确认/删除、底部说明）与 `LetterExperience.tsx`（信封开启、信纸抽出、正文内部滚动、收下后退出）。控制栏「写封信」进写信弹层；收信端先挂起名字卡片，收下后再用实际称呼启动粒子汇聚。
- **写信保存时机**：确认只把信保存在当前作品的浏览器本地，关闭弹层或点取消都不上传；只有分享弹窗点「生成分享链接 / 更新分享内容」时才加密上传当前作品的照片和信。已有有效信件时分享弹窗跳过写信邀请，直接按当前内容生成或更新。
- **可分享门槛**：当前作品实际有至少一张照片或一封有效信件才允许生成/同步；两者都空时按钮可点击但只显示提示，不发请求、不更新链接，历史链接也不作为可同步理由。当前内容变化后立即重算，不能回退到本地历史指纹。服务端创建与更新同样拒绝空内容。
- **三态链接**：`GET /api/shares/:code` 用 `share_tombstone` 区分：墓碑 `deleted` 返回 200 + `{ state: 'deleted' }`；墓碑或现存分享已过期返回 410；无分享且无墓碑返回 404。三种状态使用不同提示文案，已删除不会进入解密失败或链接不完整分支。
- **音频与时序**：背景音乐 `loop.mp3`、祝福语音 `greeting.mp3`，启动时先 fetch 成 blob URL 再播放；播放被拦时保留手势监听直到真正出声。祝福语音与烟花同在 `FIRST_GRAIN` 触发，语音失败不影响烟花。

## 数据

- **本地相册**：IndexedDB `noel-album` v2（库 1，store `photos`，`draftId` 索引）。选图时在浏览器内缩放到长边 1400px、`image/jpeg` 质量 0.86；每个作品最多 10 张、单张 ≤15MB，无保留原图选项。宿主注入当前作品 id，iframe 内只读写当前作品的照片。
- **本地信件草稿**：`letter-storage.ts` 用 `noel-letter-drafts-v1` 保存 draftId → 信件，结构经 `isLetterContent` 校验；分享模式不读取本地草稿。
- **删信与同步**：删除当前作品的信只清空该作品的 `letter`；下次更新发送 `letter: null`，服务端清掉信件列和密文文件。若删信后作品仍有照片，可同步；若删信后作品已无照片且无信，当前内容为空，禁止同步，旧链接保持原样。
- **默认文案**：`letter-defaults.ts` 固定四类模板；切换收信对象时载入该类的默认值，已编辑内容按类别留在当前作品草稿里，切回不覆盖。`formatLetterBody` 为每个非空段落加两个全角空格缩进，编辑失焦、提交和接收端渲染都复用该函数。
- **端到端加密**：照片与信件都在浏览器内用 AES-GCM-256 加密后再上传。每个作品各有随机密钥，每份内容随机 12 字节 IV，密文格式为 `[版本字节 0x01][12 字节 IV][密文+GCM tag]`，AAD 为 `noel-share-v1`。密钥为 32 字节随机数、base64url 编码后 43 字符，只出现在该作品的分享链接 `#` 片段和浏览器 localStorage（用于再次复制/更新），不出现在路径、查询参数、请求体、接口返回或服务端日志。信件将 JSON（收信对象、称呼、正文、落款）序列化后走同一字节加密函数。
- **信件密文**：`uploadShareLetter` 上传加密后的 JSON，文件名仍为 18 字节随机 base64url、无扩展名、`application/octet-stream`；分享记录只保存 `letter_url` / `letter_bucket_id` / `letter_file_path`。
- **上传文件**：文件名为 18 字节随机 base64url，无扩展名，类型 `application/octet-stream`；服务端只存密文与随机路径，不存原文件名、扩展名、宽高、EXIF 或明文缩略图。
- **密文下载**：`download_url` 是根路径 `/spark/app/<appId>/runtime/...`，不是应用基路径下的资源。前端下载必须按 `window.location.origin` 取绝对路径，并显式覆盖 `axiosForBackend` 的 `baseURL: ''`；否则会被拼成 `/app/<appId>/spark/...`，拿到应用路由响应而非密文字节，表现为接收端解密失败。
- **照片分配**：前 6 张挂在固定树框，第 7～10 张进入环绕树体的悬浮相册环；环半径按照片宽度自动扩展，10 张时环上照片互不重叠。
- **PostgreSQL**：`share`（分享码、editToken、过期时间、信件密文引用）与 `share_photo`（外键级联、排序、bucket/filePath、密文 URL）。每条专属作品对应一条 `share`，通用作品也对应一条；作品备注、类型与本地归属不写服务端。`width` / `height` 固定写 0，仅作为密文记录占位，不承载真实尺寸。RLS 允许匿名读写。`share_orphan_file`（`object_key` 唯一、bucket/filePath/fileUrl）记录匿名请求删不掉、等待补偿清理的密文对象，匿名只能 INSERT。
- **信件列**：`share.letter_url`、`share.letter_bucket_id`、`share.letter_file_path` 均可空；没有照片时可以只存信，没有信时可以只存照片。
- **墓碑表**：`share_tombstone`（`code` 唯一、`state` 为 `deleted` / `expired`）记录已删除或已过期分享的链接状态，不保存照片、密钥或 editToken。新分享码生成时会跳过已有墓碑码。
- **有效期**：创建后 7 天。读取过期分享返回 410，删除记录与文件并写入 `expired` 墓碑；创建/读取时顺带清理过期批次。`server/modules/shares/shares.automation.ts` 绑定 `daily_share_purge` 定时任务（每天 03:00 Asia/Shanghai）兜底清理，触发器已启用，发布后随线上版本执行。
- **文件存储**：前端 `getDataloom()` + `getDefaultBucketId()` 上传密文；服务端 `FileService` 清理过期或更新替换掉的文件。
- **密文对象删除（FileService 契约）**：必须按桶作用域调用 `fileService.from(bucketId).getFileMetadata(path)` / `.remove([path])`，`path` 用库里保存的裸对象名（如 `1884785382283272`，不要拼下载 URL 或应用基路径）；`getFileMetadata` 对不存在的对象返回 `null`（视为已删除，幂等）；`remove` 返回被删的 `attachments` 数组。**匿名身份的删除会被平台存储拒绝**（内网接口回 `Permission denied`，`remove` 抛 `HttpError`），因此：`purgeFiles` 逐文件处理，权限拒绝进 `deferred`、其它异常进 `failed`。撤销/删除分享时权限拒绝只排队（写 `share_orphan_file`）并照常写 `deleted` 墓碑、删行，保证链接立即失效；`failed` 才抛 500 且不改数据库。PUT 替换与过期清理不阻塞主流程，未删掉的对象同样入队。带用户身份的请求（create / update / delete / purge）入口先 `flushOrphanFiles()` 重试队列里的对象，删成功才删队列行。**禁止**回退成一次性把 `filePath || photoUrl` 交给无桶的 `fileService.remove`：那正是线上撤销报 500 的根因。
- **待清理表**：匿名流程只能 INSERT、不能 SELECT，禁止用 `insert ... onConflictDoNothing`（PG 需要 SELECT 权限，会 42501）；改为逐条普通插入并忽略 23505 重复键。

## 接口（均匿名）

- `POST /api/shares` 创建分享，必须带 `encryptionVersion: 1`；可带 `photos`、`letter` 或两者，但必须至少有一张照片或一封信；空内容返回 400；返回 `code`、`editToken`、`expiresAt`、`encrypted: true`、照片与信件密文引用
- `GET /api/shares/:code` 读取分享；不存在 404，过期 410；密文分享返回 `encrypted: true`、照片密文引用和可选 `letter`，旧版明文分享返回 `encrypted: false` 且 `photos: []`
- `PUT /api/shares/:code` 用 `editToken` 整体替换照片与信件，未带 `letter` 即移除信件；更新后必须仍至少有一张照片或一封信，空内容返回 400；同样必须带 `encryptionVersion: 1`；令牌不符 403，过期 410。先换引用再删旧密文，旧文件删除失败只记日志，不影响本次更新成功。
- `DELETE /api/shares/:code` 删除分享；请求体 `{ editToken }`。只有持有该分享 editToken 的创建者可删，令牌不符 403。删除顺序为：逐文件删除密文（含信件），不存在视为已删，权限不足的进待清理队列，其它失败才中止且不改数据库；随后在同一事务里写入 / 更新 `deleted` 墓碑并删除 `share`（`share_photo` 级联删除）。重复删除已删除分享、删除已过期分享均幂等返回 `{ deleted: true }`。
- `POST /api/shares/purge` 清理过期分享

共享类型在 `shared/api.interface.ts`；前端请求在 `client/src/api/shares.ts`。服务端只校验密文版本标记，无法验证上传内容是否真为密文；它不持有密钥，也不能解密。

## 交互约定

- 右上角入口由体验页自身渲染：分享（仅本地模式）、写封信（仅本地模式）、相册、手势、音乐、重播；分享访客视图最后一项为「写一封自己的」（仅 share 模式显示）。点击时先暂停 iframe 内全部音频并复位祝福，再向宿主发 `noel:write-own`；宿主 `navigate('/')` 回到本地创作，不复用分享照片。
- 写信页是居中弹层，尺寸与分享弹窗一致（宽 `min(92vw, 520px)`，内部纵向滚动，背景可见圣诞树）；顶部文案为「把这份极光，送给此刻的 TA」；称呼/正文/落款不带必填星号，三段之间留出间距，正文每段首行缩进两个全角字符。
- 写信页顶部有「取消」，放弃本次编辑并关闭，不保存、不上传；已有信件时显示「删除这封信」，二次确认后清空当前作品的信件草稿。
- 分享弹窗固定结构：WINTER LETTER + 标题「把这棵极光圣诞树，寄给朋友」、统一加密说明、「相册里的照片」计数与空态、「随链接一起寄出的一封信」卡片、底部模式行与主按钮；不因内容组合换顺序或隐藏区块。模式行显示当前是「专属分享」还是「通用分享」；未生成链接时可切换类型，已生成链接后只展示类型不可改。模式行同时提供「分享管理」入口。没有有效信件时卡片显示「还未写下这封信」+「写一封吧」，有信时显示「对象 · 称呼」+「修改这封信」。
- 分享弹窗只在当前没有有效信件且没有历史信件时显示「要不要再写一封信」邀请；已有有效信件或历史信件时「生成分享链接 / 更新分享内容」直接按当前内容上传，不再弹邀请。当前内容为空时点击主按钮只显示「请先上传照片，或者写一封信，再分享这份冬日的温暖吧。」，不发请求。确认写信后只回填本地草稿，等用户点生成/更新才上传。
- 收信方没有照片时，相册的「最多 10 张……」提示下补一句「TA 没有上传照片，你可以 写一封自己的」，其中「写一封自己的」复用右上角同一入口，直接回到本地创作。
- 接收端有信时不显示名字输入：先显示取回状态，再播信封开启与信纸抽出动画；称呼、正文、落款按书信格式展示，长内容在信纸内部滚动；点「收下」后信封平滑退出，再用实际称呼（去掉末尾冒号）启动原粒子汇聚。无信链接行为不变。
- 分享链接格式：`<应用地址>/s/<分享码>#k=<43 字符 base64url 密钥>`。复制按钮与地址栏复制都保留 `#k=`；路径里的分享码可见，密钥只在片段里，浏览器不会把它发给服务器。
- 分享对话框由 React 渲染，展示相册照片、7 天删除说明、模式行、分享管理入口、生成/更新链接与复制。
- 分享管理面板为居中弹层，宽 `min(92vw, 560px)`、最高 86vh，双 tab「专属分享 · n」「通用分享 · n」。列表项显示备注、照片数、含信状态、创建时间与有效/已过期/已撤销/未发布；操作包括复制链接、查看内容、修改内容、撤销链接、删除作品。备注与查看内容只读本地，不上传、不请求解密。专属达到 12 条后禁用「新建专属」；已有通用时按钮为「切到通用作品」，切到已有那条而不新建。
- 「撤销链接」只销毁服务端分享并保留本地作品，作品状态变「已撤销」，链接返回已删除；「删除作品」先撤销该作品链接，再删除只属于它的本地照片和信件，被其他作品共用的照片保留。两者都只影响目标作品。
- 删除入口在分享弹窗主按钮下方右下角，次级小号文字按钮「删除分享链接」，不与主按钮同等醒目。点击后弹出二次确认，说明「链接立即失效、服务器照片和信一并删除、对方只能看到已删除、无法恢复」，提供「取消」和「确认删除」。确认后按钮显示「删除中…」并禁用；成功后弹窗切为已删除状态：链接输入框置灰不可复制，显示「分享已删除，服务器上的照片和信已清理。」，保留「重新生成分享」入口；失败文案必须显示在**确认弹窗内部**（`role="alert"` 的提示块），不能写进主弹窗底部 `actionMessage`——它被确认弹窗遮罩挡住，用户只会看到弹窗不关、也没有报错。`confirmRevoke` / `confirmDelete` 用 try/catch/finally 清 `busyId`，打开或关闭确认弹窗时清空对应错误。
- 撤销或删除链接后，清空该作品的密文上传缓存；重新生成时必须重新加密上传，不能复用已删文件。
- 无信分享模式仍保留开场写名字、语音、烟花、相框拖动旋转与查看大图；有信分享先读信，收下后再进入名字汇聚。相册只读。
- 打开缺密钥或被截断的链接时显示「链接不完整，请向发件人重新要一份完整链接」，并提供重新粘贴完整链接的输入入口；旧版不带密钥的分享链接同样走这个提示。旧版分享即使被附上密钥，也只会显示旧版提示，不再下发明文照片。
- 解密失败时显示明确错误，不回退到明文；加密失败或浏览器不支持 Web Crypto 时直接报错，不上传明文。
- 悬浮相册环在前后半圈交界处用约 0.7 秒透明度过渡，避免左右边缘硬切；照片查看浮层不受影响。
- 控制栏最后一项为「收起」（`assets/topline.js`）：点击后整排按钮隐藏、右上角只留「展开」胶囊（小胶囊、半透明深色底、细边框、blur、字色 rgba(216,229,212,.62)、opacity .42，hover 提到 .94）；点「展开」恢复整排按钮。状态不写 localStorage，刷新即恢复展开。窄屏 ≤699px 允许换行，不得横向溢出（`flex-wrap: wrap`）。
- 「手势」按钮文案跟随状态：点开进入识别后显示「关闭手势」，关闭或初始化失败后恢复「手势」并 `aria-pressed=false`，再点会重新请求权限。
- 手势状态不跨页面生命周期保留：`gestures.js` 的 `resetToInitial()` 在模块初始化、`pagehide`（释放 stream、清计时器与动画帧）和 bfcache 的 `pageshow`（`event.persisted`）时把状态与 UI 归零。不读 `navigator.permissions`、不缓存上次授权结果，也不在加载时自动请求摄像头；每次点「手势」都是一次新的 `getUserMedia`。
- 手势权限失败提示为可关闭状态卡：两行文案「摄像头没打开 / 请允许摄像头权限后重试」，不提新窗口或系统浏览器；约 4.8 秒自动滑出，点击卡片或右上角关闭立即收起；收起后不自动复弹，再次点「手势」才重新请求权限。
- 写信弹层为深绿玻璃卡片，遮罩保留圣诞树背景；衬线标题，正文可纵向滚动，底部固定取消 / 删除 / 确认与本地保存说明。
- 上传区域与分享对话框必须保留说明：照片仅用于本页展示、7 天后自动删除；禁止上传违法或侵犯他人隐私的照片。

## 服务端可见信息

- 应用数据库：`share.code`、`share.edit_token`、`share.expires_at`、`share.letter_url`、`share.letter_bucket_id`、`share.letter_file_path`、审计时间与操作者；`share_photo.photo_url`、`bucket_id`、`file_path`、`sort_order`、固定为 0 的 `width` / `height`；`share_tombstone.code`、`state`、审计时间与操作者。
- 文件存储：照片与信件的密文对象、随机对象名、bucket、路径、字节大小、上传时间、`application/octet-stream` 类型。
- 请求体：`encryptionVersion`、照片/信件密文引用；不包含密钥、信件明文、原文件名、扩展名、真实宽高或 EXIF。
- 服务端看不到照片内容和信件内容、原始文件名、图片类型、真实尺寸、拍摄时间，也无法自行解密；密文字节大小和上传时间仍可见。

## 视觉

调性为暗色克制的奢华感，禁止大红大金、高饱和传统圣诞风。

- 令牌唯一来源：`client/src/noel-theme.css` 的 `:root` 变量，React 层与 iframe 场景层（`client/public/experience/assets/style.css`）共用同一套色值语义；新增界面只引用令牌，不写新字面量。
- **className 里禁止出现 `rgba(...)` / `rgb(...)`**：平台在提交时会把 Tailwind 任意值中的 `rgba(10,21,18,.66)` 自动改写成 `rgba(10_21_18_0.66)`，而后者不是合法 CSS，颜色会整片失效（浏览器计算值为 transparent，且不报错）。半透明色一律引用 `--c-<r>-<g>-<b>-<alpha×100>` 令牌（如 `bg-[var(--c-10-21-18-66)]`），令牌本体在 `noel-theme.css` 里写 `rgba()`；需要新色阶时先加令牌再引用。
- 弹层令牌：`--noel-scrim`（纯静态径向渐变，**禁止再加 `backdrop-filter`**，它会叠在持续渲染的 WebGL 树上每帧整屏重采样）、`--noel-vignette`（暗角，中心 54% 保持透明）；卡片用 `.noel-glass-flat`（无 backdrop-filter 的深底渐变）与 `.noel-glass`（仅静态面板用）；纸面装饰用 `--noel-gold-emboss` #b08a4e。
- **色值**：底 `--noel-ink #0a1512`（至 `#0f1f18`）、主文字暖象牙白 `--noel-ivory #f0ece2`、强调香槟金 `--noel-gold #d8b477` / `--noel-gold-hi #e6cfa4`、辅助银绿 `--noel-mint #9eb3a5`、信纸 `--noel-paper #f4ecdd`、火漆 `--noel-wax #7a2f33`。极光与星尘保持冷调，粒子加少量暖金点缀。
- **玻璃面板**：半透明深底 + 1px `rgba(216,180,119,.18)` 暖边 + `0 1px 0 rgba(255,255,255,.04)` 内发光 + 背景模糊，统一走 `.noel-glass`；不再使用偏亮的渐变绿边框。
- **字族**：标题与信纸用 `--noel-serif`（Georgia / Songti SC / Noto Serif SC 系统衬线），正文仍用 `"Avenir Next", "PingFang SC"` 无衬线；中文标题在深底上视觉偏重属正常，不要加粗或换手写体。
- **焦点环**：`noel-theme.css` 里把全局 `--ring` 覆盖为暖金 `rgba(216,180,119,.58)`，禁止出现浏览器默认蓝色 ring。
- **动效**：弹层进出场 200~300ms 淡入 + 轻微 scale；交互态颜色过渡 180~250ms；不引入浅色模式，写信页与分享弹窗共用同一尺寸基线。
- **粒子场景**（`full-tree.js`）：树冠半径在 `3.045·(1-h)^.795` 上叠一段轻微腰线；`stardustVertex` 用 `cloudShade` / `viewDepth` 做近亮远亮、近大远小；按 `seed` 掺约 15% 暖金粒子（避开纤维层），树冠与轮廓再按 `edge × grow` 补一层更淡的暖金，让边缘不是一片冷白；星尘数量 20400（窄屏 14100）；顶端星星多一圈极淡光环、带慢脉动，并在中心补一小段十字光芒。音乐律动沿用 `beat-env.js` 预计算的低频包络（`uBeat`）驱动少量粒子的亮度与尺寸，不新增 AnalyserNode，避免动音频链路；音频未播放时 `uBeat` 为 0。微调前先看帧率，掉帧就回退。
- **雪**：`createSnowfall` 分四层——远景层 `order -3 / -2`（小、淡、慢、在树后）、中景 `order 4`、近景大雪花 `order 22`；新增层只调 alpha 与尺寸，不靠堆数量提密度。
- **相册**：面板与看图浮层用 `.noel-glass` 同系玻璃（面板底色 `rgba(13,29,24,.82)` → `rgba(7,17,14,.92)`、边框 `--noel-gold-line`、内发光一层）；缩略图 hover `scale(1.03)` 且阴影加深到 `0 12px 26px rgba(0,0,0,.46)`；看图浮层景深更深（blur 17px），关闭按钮为圆形 ghost（默认透明底 + `rgba(216,180,119,.16)` 细边，hover 底色提到 `.14` 并轻微放大）；控制栏文字按钮字距 0.18em、颜色统一、过渡 240ms。

## 开信动效时序（`LetterExperience.tsx`）

- 开信是**浮在圣诞树前面的半透明弹层**，不是整屏墨绿底：遮罩用 `.noel-scrim`（静态渐变暗化）与 `.noel-vignette` 暗角，背后的树、极光与粒子始终可见且不被重置。取信加载态、失败态卡片走 `.noel-glass-flat`。
- **全程由 CSS 关键帧/过渡驱动**：`LetterExperience.tsx` 只切 `opened` / `revealed` / `is-leaving` 等 className（`.noel-letter-flap.is-open`、`.noel-wax-half.is-open`、`.noel-dust.is-flying`、`.noel-letter-shell.is-open`、`.noel-letter-cta.is-shown`），动画定义都在 `noel-theme.css`。**禁止改回 framer-motion 逐帧驱动**：rAF 驱动的 JS 动画会与 iframe 里的 WebGL 雪花抢主线程。
- 帧动画只允许动 `transform` / `opacity`；禁止在动画子树上挂 CSS `filter` / `backdrop-filter` / `box-shadow` 补间（会逐帧重新栅格化整棵子树）。
- 信封与信纸是居中卡片：宽 `min(92vw, 35rem)`、长信在纸面内部滚动；进出场为淡入 + 轻微 scale，信纸从信封下方 106px 处滑出（`ease [0.16,1,0.3,1]`）。
- **布局：信封与信纸同格堆叠，CTA 永远在卡片下方**。中间区是单格 CSS grid（两者都 `col-start-1 row-start-1`），高度取较高者；列容器 `max-h-full`、中间区 `min-h-0 flex-1`，信纸 article 的 `max-h` 由剩余空间决定（`min(100%,38rem)`，**不再用 `82svh`**），CTA `shrink-0` 且与卡片间距 ≥16px。信封退场靠 grid 居中 + `translateY(18px)`，禁止用 `-translate-x-1/2` 之类负位移居中（会和动画 transform 打架）。section 上下 padding 走 `max(1.5rem, env(safe-area-inset-*))` 适配安全区。
- **长串（长 URL / 连续英文）不得撑宽卡片**：中间格用 `grid-cols-[minmax(0,1fr)]`，信封、信纸、article 及内部滚动容器整条链都要 `min-w-0 max-w-full`（grid 轨道默认不小于内容 min-content，无断点长串的 min-content 就是一整串，轨道会连卡片一起撑到几千像素）。用户输入的文字节点（称呼、正文、落款、日期）加 `.noel-break-anywhere`（`overflow-wrap: anywhere` 参与 min-content 计算，`break-word` 不参与），`.noel-scroll` 与根 section 各加一道 `overflow-x: hidden` 兜底。写信弹层的输入框同样 `w-full min-w-0` + `.noel-break-anywhere`。实测 375 视口：修复前 article 宽 2719px、修复后 343px。
- **收信页期间收起 iframe 底部提示**：`ExperiencePage` 在收信弹层挂载/退出时发 `noel:letter-ui`，`bridge.js` 写 `documentElement.dataset.letterUi` 并派发同名事件，`soundtrack.js` 的 `showState()` 读到 `open` 时额外 `hidden`（显示条件仍由 blocked / wanted / audible 决定，收下后再走一遍 `showState` 即可正确恢复）。否则 `.music-toast`（「轻触画面 · 音乐就来」）会从透明的信纸下透出来，压在「收下这封信…」与按钮上。
- 信纸 article **不裁剪**（外层贴纸要粘在纸边外），两处水印各包一层 `absolute inset-0 overflow-hidden rounded-[7px]` 自行裁剪；`.noel-paper-shadow` 成为 article 的子元素，靠 `z-index:-1` 压到纸面背景之下；`.noel-paper::before/::after` 用 `border-radius: inherit` 保持圆角。
- 信封细节：外缘细金边 + 内缩 3px 的第二道金线（烫金卡纸感）、四折线用 `rgba(126,100,62,.34)` / `strokeWidth .8` 的极淡细线、左下与右上各一枝松线、火漆右下方一小枝冬青（`HollySprig`）、`OPEN ME` 为 8px 衬线 + 0.44em 字距。
- 阶段：信封（纸色 + 细金边 + 折边 + 松枝/小星装饰 + 火漆印）→ 开启动画 → 信纸展开 → 「收下」按钮淡入；总时长约 3.2 秒。
- 首次挂载 420ms 置 `opened`：封盖 `rotateX -180°` 1.25s（delay 0.05、`ease [0.45,0,0.2,1]`，`backfaceVisibility: hidden`）、火漆印裂成两半 1.35s（前 25% 翘起、随后滑落，右半 delay +80ms，最后 30% 淡出）、金屑从 `opened + 0.55s` 起上浮 1.8s；信封整体在 `opened + 0.7s` 起用 0.9s 只淡出 `opacity` 与 `y 0→18px`（不改 scale）。
- 信纸在 `opened + 0.95s` 起步，`y 120→0`、`scale 0.97→1` 1.3s，不透明度只用 0.35s 快速到位——**先不透明再移动**，避免与信封交叉淡入出现半透明叠影。
- `.noel-paper` 自身**不写 `box-shadow`**（scale 动画期间会逐帧重栅格化大模糊），改由外层不缩放的 `.noel-paper-shadow`（径向渐变椭圆）出柔影；边框为 `1px solid rgba(120,96,62,.14)`，纸白高光由 `::before` 的 1px 亮线补；`::after` 纸纹**不用 `mix-blend-mode`**，普通透明叠加（rgba 约 0.02）。
- 挂载后约 2600ms 置 `revealed`，顶部文案与信封淡出、「收下」按钮淡入，随后才挂载贴纸层。
- 火漆印是 24 点不规则多边形（`WAX_BLOB`）+ 深红径向渐变（`#ab4a4a` → `#6b2529` → `#341013`）+ `repeating-conic-gradient` 的细密蜡纹 + 蜡缘内阴影 + 外圈高光 + 中心六瓣雪花浮雕（`WaxSnowflake`：`WaxArms` 画两遍，错位 0.9 的暗红层 + 亮白层做浮雕，不用 CSS filter）；两半共用一条锯齿分界（`WAX_SPLIT`）；投影是一枚独立的静态椭圆 `.noel-wax-shadow`（`opened` 后 0.58s 淡出），不再用 `drop-shadow` 包住动画子树。
- 金屑 20 颗：`.noel-dust` 用 radial-gradient 光点（不用 box-shadow），尺寸 4.8~12.8px，各自带横向摆幅（`sway`）与不同延迟，`times: [0, .42, 1]` 先亮起再慢慢淡掉，不会整齐地同时消失。
- 米白纸上的装饰一律用 `--noel-gold-emboss`（压深的金棕），香槟金在纸上几乎看不见；信纸水印雪花透明度 0.05~0.07，外移到四角之外，不压文字。
- 窄屏（375px）下信封宽度 `min(90vw, 37rem)`、字号用 clamp，不得横向溢出。

## 信纸贴纸层（`letter-stickers.tsx`）

- 导出 `LetterStickerLayer({ layer })`，信纸展开后浮出 12 类手写内联 SVG 贴纸：tree / bell / snowA / snowB / snowC / hat / sock / ginger / reindeer / santa / star5 / star4。
- 模切白边是**纯矢量双层绘制**：`StickerBase` 把同一份形状渲染两遍，底层 `<g className="noel-sticker-cut">` 由 CSS 统一覆盖 `fill` / `stroke` 为 `--noel-paper`、`stroke-width 7`、圆角 `linejoin`/`linecap`，把整枚图形向外括一圈，上层照常上色。**禁止回到 SVG 滤镜**（`feMorphology` / `feDropShadow` 在手机 Chromium / Safari 走 CPU 光栅化，十几枚同时挂载直接卡死主线程）；也禁止在 HTML 外层挂 CSS `filter`。投影已省略，靠白边本身出贴纸感。
- 不再有 per-instance 滤镜 id（滤镜已全部移除），也无需 `useId`。
- 两层挂载：外层在 `article` 外的 `relative w-full` 包装里（`z-[3]`、不裁剪、奶白色调，允许粘在纸边露出半截）；内层在 `article` 内（`z-[1]`、金色调，文字容器为 `z-[2]`，贴纸不压字）。外层包裹是必需的，`article` 自身 `overflow-hidden` 只为裁剪内部滚动区。
- 坐标是四套固定列表：`DESKTOP_OUTER`(7，露半截在纸边外) / `DESKTOP_INNER`(9，16~34px 贴在纸面留白) / `COMPACT_OUTER`(1) / `COMPACT_INNER`(4，≤18px)，`max-width: 699px` 走窄屏两套；禁止随机坐标，改版直接调列表。桌面底部两枚压到 `-26` / `-27`，避免压到落款与日期；窄屏底部两枚会压到「收下」按钮，只保留右上角那枚。
- **内侧贴纸与文字零交集是硬约束**：正文列左右各只有 `px-5`/`sm:px-8` 的窄条（窄屏 20px、桌面 32px），长信在 scrollTop=0 时正文会一直排到裁剪底边，所以内侧只能落在标题带（`A LETTER FOR YOU` 两侧、分隔线以上）与左右窄条内；底部带只在滚到底时才空出来，不能依赖。改坐标后必须量测：`Range.getClientRects()` 取逐行字形行盒（不是 `p` 的元素盒，元素盒含段间距与溢出空白会误报）算交集，桌面顶/底、短信、375 顶/底五个状态都要为 0。内层 opacity .78~.86、外层 .9；贴纸全静态，不做摆动。
- 入场是**纯 CSS**：`.noel-sticker` 用 `animation: noel-sticker-in`（`scale .8 → 1` + opacity，0.3s，`cubic-bezier(0.34,1.4,0.52,1)`，`both`），`animation-delay` 按每枚 `delay` 递增 0.07s 错开；贴纸**不再挂 framer-motion、也不再做无限呼吸**（全静态），`prefers-reduced-motion: reduce` 下 `animation: none` 直接显示。
- **两批挂载**：`revealed` 时先挂外层 7 枚，150ms 后再挂内层（`stickerBatch` 状态 0/1/2 控制），避免 16 枚贴纸一帧内同时创建 DOM 造成主线程尖峰；每批内部仍按 `delay` 错开弹入。
- 贴纸一律 `pointer-events-none` + `aria-hidden`；内层贴纸是 `article` 的绝对定位子元素，长信滚动（滚动发生在内部内容容器）时贴纸不动。
- 贴纸色值令牌：`--noel-sticker-pine-deep` / `red-deep` / `gold-deep` / `gold-light` / `ginger` / `ginger-deep`，配 `--noel-paper-pine`、`--noel-paper-shade`；新增贴纸配色先进令牌再用。

## 检查

- 类型：`npm run type:check`；lint：`npm run lint`（生成文件 `server/database/schema.ts` 的 unused eslint-disable 警告为模板基线）。
- 提交前确认 `GET /api/shares/:code`、`POST /api/shares`、`PUT /api/shares/:code`、`DELETE /api/shares/:code`、过期 410 与已删除 200 仍符合上述契约；三种组合（仅信/仅照片/信+照片）都要能创建和读取。
- 密文清理回归：匿名创建 + 匿名 `DELETE` 返回 200 且链接返回 `deleted`，对象进 `share_orphan_file`；随后任一登录态请求（如 `POST /api/shares/purge`）要真正删掉对象并清空队列。登录态 `DELETE` 应立即删对象、不留队列行；`PUT` 换文件后旧对象删除、新对象保留。沙箱内 `lark-cli apps +file-get --path <path>` 返回 `File not found or no access` 即对象已删。
- 多作品回归：旧 `noel-share-v1` 只迁移一次、不重复；专属更新不影响其他链接；撤销/删除一条后其他作品仍有效；通用更新复用同一 code 与密钥；12 条专属上限、10 张照片上限、空内容拦截。
- 本地浏览器验收走 `localhost` 时不经过平台网关，`dataloom` 上传与 `/spark/...` 密文下载会 404；这不代表线上不可用。上传链路改用接口测试或发布后预览验证，浏览器验收聚焦写信、邀请、解密展示与收下衔接。
