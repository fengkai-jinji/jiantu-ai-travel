# 见途 · 网页宣传视频生成任务书（交给 Codex）

## 0. 你的角色

你是本项目的前端自动化与视频合成工程师。任务是用**代码**把已经在跑的真实网站录成一条宣传片，不是做动画设计、不是改页面。

## 1. 目标

产出一条 85–95 秒、1920×1080、30fps 的宣传视频，素材必须来自真实运行的站点，不允许用静态截图做假动画。

## 2. 环境硬事实（不要猜，按这里写的来）

- 仓库根：`F:/归档/传智杯网页设计/01-最终版/jiantu-ai-travel-repo`
- 技术栈：React 19 + Vite 8 + GSAP + three.js（hash 路由，无 react-router）
- 开发服务器：`npm run dev`，端口**固定 5180**（strictPort），`npm run preview` 同端口
- 录制前必须确认三个本地后端在线，否则页面会出错误态：
  - `127.0.0.1:8765` 视觉/通用 API
  - `127.0.0.1:8766` `/trip-api`（出行助手）
  - `127.0.0.1:8767` `/outdoor-api`（环境感知）
- 五个页面（hash 路由，注意别按字面理解反了）：
  - `#home` 首页（3D 城市 hero）
  - `#trip` 出行助手
  - `#vision` 环境感知 ← 对应 `OutdoorVision.tsx`
  - `#indoor` 室内寻物 ← 对应 `Vision.tsx`
  - `#knowledge` 无障碍问答
- 站内有「无障碍设置」弹窗（大字号 / 高对比度 / 减少动态效果），设置存在 localStorage。**录制时必须保证「减少动态效果」是关闭状态**，否则 GSAP 转场幕布会被整段跳过——那正是本片最该展示的动效。
- 本机当前**没有**安装 playwright / puppeteer / remotion，PATH 里**没有** ffmpeg。

## 3. 铁律

1. 不改 `src/`、`dist/`、`server/` 下任何业务代码与样式。本任务只新增文件。
2. 新增文件全部放 `video/` 目录；`.gitignore` 追加 `video/out/`、`video/frames/`。
3. 不装全局包，不改 `package.json` 的 `dependencies`（devDependency 可以有）。
4. ffmpeg 缺失时用 `npx @ffmpeg-installer/ffmpeg` 取二进制，或直接告诉我路径。**不要**winget / choco / 下载安装器。
5. 全流程可重跑：`node video/record.mjs && node video/compose.mjs` 一条链出片。
6. 禁止用 `sleep` 等页面。等具体元素、具体文本、或某个网络请求结束。
7. 录制时关闭语音播报（`VoiceControls`）与鼠标光标，避免杂音和鼠标入镜。
8. 任意一步失败要写清失败位置和原始报错，不要静默跳过或换成静态图糊过去。

## 4. 交付物

| 文件 | 作用 |
|---|---|
| `video/record.mjs` | Playwright 逐场景驱动真站、抓帧落盘 |
| `video/compose.mjs` | ffmpeg 拼帧、叠字卡、淡入淡出、出片 |
| `video/shots.json` | 分镜表（第 5 节是初版，允许微调时长） |
| `video/out/jiantu-promo-1080p.mp4` | 成片 |
| `video/out/contact-sheet.jpg` | 每 5 秒取一帧的缩略图，供人工验收 |
| `video/README.md` | 怎么跑、依赖从哪来、已知限制 |

## 5. 分镜（合计 88 秒）

| # | 区间 | 页面 | 画面与动作 | 屏幕字幕 |
|---|---|---|---|---|
| 1 | 0–4s | 字卡 | 米色底＋深绿竖排位，品牌名淡入 | 见途 JIANTU · AI 无障碍出行助手 |
| 2 | 4–16s | `#home` | 等 three.js 首帧就绪后再开录；相机推进、雾与车流；缓慢下滚到功能条 | 用声音与触感，重建城市空间 |
| 3 | 16–30s | `#trip` | 输入目的地 → 提交 → 行程方案逐条生成；**站内转场幕布按原速保留**，不要减速 | 一句话说清去哪，行程自己长出来 |
| 4 | 30–44s | `#vision` | 户外画面出检测框与置信度、检测粒子浮现 | 室外障碍物实时识别 |
| 5 | 44–56s | `#indoor` | 室内识别结果卡片出现、状态条推进 | 室内物品与门牌，也能定位 |
| 6 | 56–68s | `#knowledge` | 提一个无障碍相关问题 → 知识库命中并作答，逐字输出 | 无障碍知识，随问随答 |
| 7 | 68–78s | 设置弹窗 | 依次勾选「大字号」「高对比度」，页面即时变化 | 看得清、听得见，按你的习惯来 |
| 8 | 78–88s | 字卡 | 收尾字卡，淡出 | 见途 · 让每一步都可感知 |

字幕文案允许润色，但**不得加入页面里没有的能力或数字**（例如不要写「提前 3 米提示」这类未经测量的指标）。

## 6. 录制参数

- viewport `1920×1080`，`deviceScaleFactor: 1`（dpr 2 会让 3D 掉帧，清晰度靠码率补）
- 抓帧方式优先级：
  1. CDP `Page.startScreencast`，`format: 'jpeg'`, `quality: 92`，逐帧写 `video/frames/%06d.jpg`，并 `Page.screencastFrameAck` 回执；
  2. 不可用时退回 `context.newPage` 的 `recordVideo`（webm）＋ ffmpeg 转码。
- 场景减速：只对需要「看清动效」的段落（首页 3D 入场、转场幕布）打补丁，把 `requestAnimationFrame` 与 `performance.now` 的时间轴乘 **0.55**；其余段落 1.0。补丁用 `page.addInitScript` 注入，按 URL hash 判断是否启用。
- 等待信号优先用页面里已存在的状态文本（如「正在加载」「检测完成」「生成中」）做 `waitForFunction`。
- 每场景单独启动一次采集，落盘后断开，避免长会话内存堆积。

## 7. 合成参数

- 编码：H.264 + `yuv420p`，`-crf 20`，`-preset slow`，`-r 30`，1920×1080
- 字幕：**不要用 ffmpeg `drawtext`**（中文字体路径缺失会出方块/乱码）。改为用 Playwright 把每句字幕渲染成 1920×1080 的透明 PNG，再 `overlay` 叠加，淡入淡出用 `fade` 滤镜控制 alpha。
- 音轨：我提供 BGM 时才加，`loudnorm` 到 -16 LUFS 并整体压到 -20dB 垫底；没提供就输出无音轨版本，**不要**用系统自带音效凑。
- 片头片尾各 0.6s 淡入淡出；场景之间用 0.3s 硬切，不要加花哨转场（页面自己的转场已经是看点）。

## 8. 验收（自己跑完再交）

- `ffprobe` 可读出：85–95s、1920×1080、30fps
- 连续黑帧/白帧不超过 0.3s；没有任何错误态页面或 404 入镜
- `contact-sheet.jpg` 每 5 秒那一帧都能看清当期主体
- 录制日志里没有未捕获异常，也没有页面内的中文报错提示
- 从零执行两条命令可复现，不需要手工介入

## 9. 分两轮，不要一次写完全片

- **第一轮**：只做 `#home` + `#trip` 两页，出 30 秒粗剪，确认「驱动真站 → 抓帧 → 合成」这条管线真的通。先把粗剪给我看。
- **第二轮**：补齐五页、字卡、字幕、包装。

## 10. 卡住时的降级顺序

1. 抓帧掉帧严重 → dpr 降 1、关 AO 与泛光（页面已有降档逻辑，可用 `prefers-reduced-motion` 之外的环境变量或直接缩小 viewport 触发）
2. CDP screencast 不稳 → 退回 `recordVideo` 录 webm，再 ffmpeg 定帧转 30fps
3. 后端没起来 → 先跑 `启动项目.ps1`，或告诉我，不要用假数据顶替
