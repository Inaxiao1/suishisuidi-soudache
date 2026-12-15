# 武器库美术与实机复核

[最新造型复核说明](../linework/README.md)　·　[新旧版造型实机对照](../../造型实机对照.html)　·　[28 款总览](../../实机截图/造型复核/28款实机总览.jpg)

以下保留上一阶段的对照页与制作记录。当前版本的录制和打包使用 `linework` 命令。

[运行本地游戏](../../随时随地搜打撤.html)　·　[历史新旧模型](../../武器库美术升级对照.html)　·　[36 款外观图鉴](../../装备外观图鉴.html)　·　[查看实机录像](../../实机截图/美术升级/武器库与检视实录.mp4)

「实机前后」给出 28 件新旧游戏画面，其中 24 件主装备还可切换到第一人称。「联动转台」内置两版几何，可旋转、平移、缩放，切换灰模、剪影或线框。两边使用相同的正交视角，适合检查相同角度下的层次。游戏内采用透视镜头和场景灯光，颜色与实际显示面积以实机图为准。4 件特殊装备和 4 件近战装备沿用旧版。

## 从美术源文件到游戏

- `compose.mjs` 汇集各组外观，`relief.mjs` 等文件负责轮廓和分层，`cavity.mjs` 烘焙两面的接触阴影。坐标仅用于画面构图。
- `tools/bake-gallery.mjs` 将美术数据写入 `assets/gallery.bin`。`tools/bake-gallery-icons.mjs` 从同一份数据生成 `src/galleryIcons.js`，两份产物由摘要校验关联。
- `src/galleryArchive.js` 兼容两版模型数据。`src/galleryArt.js` 和 `src/galleryFinish.js` 准备图形缓冲区和材质。`src/studioScene.js` 负责武器库和改装台全屏检视的棚灯。地图、局内镜头保留各自的光照。
- `src/fitting/studioInspect.js` 在本机离线和联机配装页面复用同一套检视交互。按 **V** 进出，**F** 翻面，双击或按 **R** 复位。退出检视保留未提交的草稿。

在项目根目录执行以下命令。这里使用 Node.js 24 和项目锁定的依赖，浏览器脚本需要本机 Chrome。

```sh
npm run bake:gallery
npm run build
npm run online:build
npm run check
npm run gallery:audit
```

前两项构建会更新离线游戏及其资源。联机构建只更新本地发布目录，部署另行处理。外观检查分别经过展台、玩家和角色视角，包含默认外观、单项变体和多项组合抽样。检查可发现投影上明显悬空的区域，细小缝隙、互相遮挡和连续动作仍需结合实机画面判断。

## 如何重拍

```sh
npm run gallery:capture
npm run gallery:book
node tools/prop-art/capture.mjs
node tools/prop-art/player.mjs
ART_QA=output/online-test/art-refresh/current/online node tools/attributes-online.mjs
ART_QA=output/online-test/art-refresh/current/online-gallery node tools/catalog-online.mjs
node tools/catalog-browser.mjs
npm run gallery:review
```

截图来自打包后的客户端。离线脚本使用隔离的浏览器环境，联机脚本使用临时本地服务和测试数据。图库记录同一条目的初始材质和棱镜外观，并为三栏比较另拍同向视角。`gallery:review` 构建独立 HTML，测试离线交互、WebGL 降级与窄屏排版，再从页面截取静态样张。

重建历史对照需要首次评审时留存的原始数据。以下目录应独立保留，日常构建和运行游戏无需读取它们。

| 目录 | 内容 |
| --- | --- |
| `output/online-test/art-refresh/previous` | 旧游戏、旧模型及其第一人称和场景实拍 |
| `output/online-test/game-look/onscreen` | 同一历史版本的武器库实机截图与条目清单 |
| `output/online-test/game-look/footage` | 用户提供的四帧参考画面和出处记录 |
| `output/online-test/art-refresh/current` | 本轮自动生成的实机画面和检查结果 |

`book.mjs` 核对历史模型摘要、新模型与图标的关联、条目覆盖和截帧摘要。若缺少历史数据，保留已生成的对照 HTML。用新版游戏重拍旧图会使对照失去意义。

## 三作对照与离线浏览

外部预览默认关闭，只有在「三作对照」选择载入或点来源链接时才会访问第三方站点。公开图源、页面链接和图名见 [references.json](../visual-review/references.json)。需要联网核验时可运行 `npm run gallery:references`，逐页检查两栏的图片尺寸和来源，在 [三作对照](../../实机截图/美术升级/三作对照/) 留下带出处的本地阅读截图。请只用于本项目的内部美术评审。各站的图版、视野与涂装不同，标题相同表示两边游戏目录中的名称相符。对照内容与游戏资源分开，来源说明见 [CREDITS](../../CREDITS.md)。

## 比较指标

以下命令均在项目根目录运行。帧间隔测试时先结束其他浏览器测试和视频编码。

```sh
node tools/prop-art/audit.mjs output/online-test/art-refresh/previous/gallery.bin assets/gallery.bin
node tools/prop-art/measure.mjs output/online-test/art-refresh/bench-final.json
node tools/prop-art/timing.mjs
```

- `audit.mjs` 遍历本作 28 件外观之间的 378 个组合。将每件外观正投影到相同宽度的 320 像素画布，按交集与并集面积之比计算重合率。忽略颜色、纹理和光照。该值只说明本作内部两件外观的轮廓相近程度。
- `measure.mjs` 记录本地浏览器创建展示对象的耗时，累计几何属性缓冲区大小。纹理、驱动开销与整局内存另计。
- `timing.mjs` 以 1280 × 720 运行两版打包页面，在大厅、武器库、改装台和试用场各采样约 4.6 秒。`frame-pacing.json` 记录每次浏览器动画回调的时间间隔，无法据此推断多人局或其他设备的帧率。

## 两段录像与内部评审包

对照页从相邻的 `实机截图/美术升级` 文件夹读取两段录像和 32 张带来源的截图。主页面没有自动播放或网络预载。保留相对路径即可离线浏览。

- 顶部的「看实录」播放一段约 50 秒的游戏操作。使用独立浏览器、1600 × 900 画面和游戏内音频。编码时按记录的坐标补上指针，时间分段见 `media.js`。这份录像作为本轮固定评审资料保留。
- 「实机前后」中的「检视动作」使用 `film/paired.mjs` 在 24 件主装备的新旧客户端上分别触发检视，共 48 段。每段保留按键前 0.4 秒到按键后 4.6 秒的实机画面。两边原始画面都是 1248 × 702，检视时朝向天空以突出逆光轮廓。
- `film/plates.mjs` 绘制片头栏与序号。`film/render.mjs` 验证双版本的文件摘要、采样时间和画面尺寸。`film/compose.swift` 按时间戳选择原帧，将两个版本并排编码为无声 H.264，2560 × 900，每秒 60 帧。对照页的半速和逐帧控制使用同一条视频。
- `npm run gallery:motion` 可在 macOS 上用 Chrome、Swift 和 AVFoundation 重录整条并排对照。临时原始帧约占 3 GiB。重拍时先暂停性能测试或视频编码。若需单独补录，运行 `node tools/prop-art/film/paired.mjs after 0 7`，数字为从 0 开始的库内序号。仅在两版客户端都与已有片段的摘要相符时才能混合补录。随后再次执行 `node tools/prop-art/film/render.mjs`。
- 复核重新编码的录像时，在原始帧仍可用的阶段运行下面的命令。它在每个条目的正面、转动中和另一面读取精确时间戳，将左右画面分开与同一时刻的浏览器原帧比较。共抽检 144 个画面。原始帧只作校对，不打包。

```sh
swiftc -O tools/prop-art/film/check.swift -o output/online-test/art-refresh/film/paired/verify-pixels
output/online-test/art-refresh/film/paired/verify-pixels output/online-test/art-refresh/film/paired 实机截图/美术升级/24件检视动作对照.mp4
```

- 完成 `gallery:review`、`gallery:references` 和动作对照后，运行 `npm run gallery:pack`。它先执行 `gallery:media` 的断网检查，再按清单生成 [本地评审包](../../断流行动-武器库本地评审.zip)。包内含单文件离线游戏、评审页、两段录像、外观图鉴、评审截图、来源与 SHA-256 校验表。服务器、邀请信息与用户存档不在清单内。
- 解压后可从项目目录运行 `node tools/prop-art/verify-media.mjs "解压后的目录"` 检查副本。该目录应直接包含 `武器库美术升级对照.html`。
