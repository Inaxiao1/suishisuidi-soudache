# 武器库造型复核

[三维对照页](../../造型实机对照.html)　·　[打开 AK-47 预览](../../随时随地搜打撤.html#gallery=1)　·　[28 款武器库实截](../../实机截图/造型复核/28款实机总览.jpg)　·　[同屏录像](../../实机截图/造型复核/AK47-新旧同屏.mp4)　·　[新版全幅](../../实机截图/造型复核/AK47-新版实录.mp4)

## 如何看画面

- 「三维模型」以相同正交视角展示本作两版外观。上版和新版分别用各自的绘制代码、几何和材质。可以旋转、缩放、平移、自动转动或切到素模。剪影叠合会单独标出两版轮廓的变化部分。
- 「武器库」「另一侧」「涂装」来自离线客户端。24 款主装备另有「局内检视」「第一人称」「改装台」。共 312 张截图，检视动作由两次独立操作采集，静态帧之间有少许时间差。
- 单击「进武器库」打开所选外观，Esc 返回大厅。游戏已有标签正在使用同一存档时会等待它释放存档。`#gallery=1` 等地址只设置初始展示，不会触发购买、装备或收藏。无效编号按普通启动处理。联机房间、旧档迁移和中断结算保留原有优先级。
- 对照页和游戏只内嵌本作的美术数据。页面来源按钮指向[《现代战争》游戏预览](https://www.gamesatlas.com/cod-modern-warfare/weapons/ak-47)。仅在手动点击后打开外部站点。8 款对应同名条目，另 20 款标明同类风格参考。造型为独立创作。
- 18.7 秒实录分三段。武器库从头播放，检视从 9.6 秒开始，动作衔接从 15.4 秒开始。两版各录一次，同屏版保留新版游戏原声。支持半速、逐帧检查及保留时间切换画面。对照页找不到相对路径中的 MP4 时会提示恢复原目录。

## 造型与数据

`tools/prop-art/umber.mjs` 保存 AK-47 的独立画稿，其他组的轮廓与装饰在同一目录内合成。`src/galleryArt.js` 和 `src/galleryFinish.js` 负责材质及光照。`src/vx.js` 与 `src/portraitPose.js` 分别处理第一人称、角色展示的外观和手套位置。`assets/gallery.bin` 与 `src/galleryIcons.js` 由同一批三维外观烘焙生成。聚合包只含一版可玩的外观，历史渲染器仅供对照页使用。

同宽正侧投影在 1024 × 1024 画布上按网格覆盖像素计数。AK-47 由 108,851 变为 86,779，减少 20.3%。最大厚度取整件外观相对统一展示宽度的深度范围，减少 34.3%。这两项只比较本作前后两版。总览图里每款按预览窗口独立取景。

`test/linework.test.js` 检查实际网格投影、轮廓连续性、两种镜头中的外观一致性及预览链接。`npm run linework:check` 另检查展台、第一人称和角色展示各 1,098 组外观组合，并采样检视与回位动画。

## 重新构建和采集

从项目根目录运行。当前采集环境为 macOS、Node.js 24、桌面 Chrome、Swift、AVFoundation 和系统 `afconvert`。游戏和对照页的三维模式需 WebGL 2。浏览器测试使用全新临时档案。录制时独占浏览器采集任务可以降低掉帧概率。

基础构建和自动化测试如下。

```sh
npm run bake:gallery
npm run build
npm run online:build
(cd output/online && shasum -a 256 -c SHA256SUMS)
npm run check
npm run linework:check
```

只改造型时可用轻量对照页快速查看。此页保存在临时输出目录，不含实机截图和录像。

```sh
node tools/linework/pack.mjs --working
PROOF_DIR=output/online-test/linework/working-check node tools/linework/check.mjs --working 1
```

确认造型后重新采集并核对完整输出。联机用例只启动本机临时服务。

```sh
npm run linework:capture
npm run linework:film
npm run linework:review
ART_QA=output/online-test/linework/online node tools/catalog-online.mjs
ART_QA=output/online-test/linework/gesture node tools/gestures/browser.mjs
```

- `linework:capture` 从离线游戏重新拍摄 36 款外观、24 款主装备的试用画面，并重建 `装备外观图鉴.html`。
- `linework:film` 保留已归档的上版原帧，重录当前客户端，编码后检查 36 处解码画面和 8 处音频片段。任一段原始帧与目标时间偏差达到 26 毫秒，或客户端摘要不一致时，完整打包会停止。
- `linework:review` 打包本地对照页，校验全部 28 款视角、截图分页、直达入口、录像控制以及 320、360、375、390、768、1280、1680 七种窗口宽度。`publish-local.mjs` 核对游戏、对照页、外观和录像摘要后，把 14 张实机图写入 `实机截图/造型复核`，并将文件摘要写入 `output/online-test/linework/export.json`。
- `online:build` 每次都更新 `output/online/SHA256SUMS`，校验的文件只涵盖当次构建的网页、服务端、地图、素材和授权说明。多人网页中的美术资源版本取自相同的文件摘要。
- 单机和多人构建不会上传到公网。游戏本体不依赖复核目录。对照页的录像需要保留相对目录，直达入口需要同级的 `随时随地搜打撤.html`。

## 保留上一版

在 `output/online-test/linework/before` 保留上版 `断流行动.html`、`gallery.bin`、`sources.tgz` 及两组截图目录 `gallery`、`first` 和原始录像目录 `capture`。打包器只把源文件压缩包中的 `src` 还原到临时目录供上版渲染器使用。不要用当前版本覆盖这些文件。

- 上版单机 SHA-256 为 `c314a72ab5b8fb53f550452816595962a84504893e4b3aa9ced0c066697dcc0c`。
- 上版外观 SHA-256 为 `2521dea2dd1cb5af4bbc2e61b988ff45808819487231b864da56de9e4d8c5630`。

如果需要从已保存的上版客户端重新录制基准片段，可单独运行 `LINEWORK=1 node tools/gestures/record.mjs before turn inspect return`。针对当前客户端重录某段，例如 `LINEWORK=1 node tools/gestures/record.mjs after inspect`，随后用 `LINEWORK=1 node tools/gestures/film.mjs` 和 `node tools/linework/verify-media.mjs` 编码并核对，再运行 `npm run linework:review`。
