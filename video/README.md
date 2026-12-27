# 见途 Jiantu 宣传片

[播放 88 秒正片](out/jiantu-promo-1080p.mp4)　·　[每 5 秒取一帧](out/contact-sheet.jpg)　·　[30 秒试剪](out/preview-30s.mp4)

正片采用 1920 × 1080，30 fps，H.264，yuv420p。画面取自本地 `/v3.html`。片头片尾沿用站点的路线标志与本地 Fraunces 字体。此版保留画面字幕，无音轨。

| 时段 | 镜头 | 实际操作 |
| --- | --- | --- |
| 00–04 秒 | 见途 | 两个端点描出品牌标志 |
| 04–16 秒 | 从街面升至城市上空 | 滚动首页，进入 3D 城市，落到四项任务 |
| 16–30 秒 | 双页展开 | 确认三江学院与南京南站，查询并切换高德路线 |
| 30–44 秒 | 镜头光圈 | 在街景模型中切换视角，上传水坑照片，显示室外检测结果 |
| 44–56 秒 | 推门入室 | 选择椅子，聚焦 3D 房间，上传照片查看检测框和方位 |
| 56–68 秒 | 翻页 | 切换主题，询问地铁站无障碍电梯的核实方法，查看回答和来源 |
| 68–75 秒 | 返回首页 | 打开语音播报开关，沿着路线返回首页 |
| 75–83 秒 | 场景回顾 | 重播首页标明为演示数据的工作台，滚动到两张实拍照片 |
| 83–88 秒 | 落款 | 见途 · 让每一步都可感知 |

## 本地复现

在仓库根目录运行。需要本机 Chrome、Node.js 22、网站依赖和可用的地图、知识库、室内与室外模型服务。先按项目 README 配置本地环境，在 Windows 下可运行 `启动项目.ps1`。录制脚本固定访问 5180 端口的展示版，并检查三个代理接口。

首次安装录制工具时执行下列命令。工具放在被忽略的缓存目录，项目本身的依赖清单保持原样。

```powershell
npm install --prefix video/frames/tools --no-audit --no-fund playwright-core@1.56.1 @ffmpeg-installer/ffmpeg@1.1.0 @ffprobe-installer/ffprobe@2.1.2
```

当前电脑如果找不到 npm，可将上面的 `npm` 换为 `node F:/NodeJS/NodeJS/node_modules/npm/bin/npm-cli.js`。

```powershell
node video/record.mjs
node video/compose.mjs
```

先看试剪可给两条命令都加上 `--preview`。需要补录时，用 `node video/record.mjs --only=travel,env,indoor,qa,back,scenes` 连续录制相邻页面，再运行合成命令。转场继承上个页面的画面，单独补录其中一页时请核对衔接。只改字幕、运镜或节奏时改 `shots.json` 后重新合成即可。

## 素材与校验

- `record.mjs` 使用独立的 Chrome persistent 配置，保留正常动态效果。每场分别采集 CDP JPEG 帧和时间戳。浏览器静音，开场关闭站内播报，只在设置镜头里演示开关。不会读取个人浏览器资料。
- 室外使用 `便携推理包/demo/pick_media/puddle_near.jpg`，室内使用 `public/photos/home-indoor.jpg`。前半段的 3D 模型用于场景示意，照片上传后才显示推理结果。画面方位和置信度只对应当次照片。
- `shots.json` 中的 edit 将片段内秒数对应到录制事件，跳过部分加载等待。camera 每项依次为片段内秒数、左上角横纵坐标、16∶9 取景宽度。caption 记录字幕起止秒数、章节号、栏目和文字。
- `brand.mjs` 逐帧绘制片头、片尾。合成时另开独立 Chrome 渲染中文透明字幕，再由 FFmpeg 叠加。成片按 CRF 20、slow 编码，用 ffprobe 检查编码、尺寸、帧率与帧数。联络表从第 2.5 秒起每 5 秒取样。
- 重录会发起真实请求，候选地点、路线和知识库回答可能变化。若缺少识别框、来源卡或完整回答，请检查终端提示和 `video/frames/failed.jpg`。重新录制后需目视复核字幕、取景和切点。
- `video/frames/` 包含录制中间帧、浏览器配置和工具，`video/out/` 包含本地成片与检查材料。两者均已忽略，分享时直接发送 MP4。

