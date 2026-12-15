# 三款游戏武器美术复核

> 本目录保留改版前的评审记录。查看新版请打开[美术升级对照](../../武器库美术升级对照.html)。重建新版请按照[当前构建说明](../prop-art/README.md)操作，以便保留旧模型、图标与截帧。

[打开三栏对照页](../../三款游戏武器美术对照.html)　·　[同名七件](../../实机截图/三作美术复核/01-两边同名七件.jpg)　·　[底模复核](../../实机截图/三作美术复核/04-本作两件底模复核.jpg)

本页是独立的美术评审资料。对照工具、外部图源、录像和评语都不会随客户端或服务器发布。录像截帧保留原始画幅及画面上已有的标志。

## 取材和口径

- 《随时随地搜打撤》的 28 个游戏显示名、当前模型和材质来自项目。原素材及授权见 [CREDITS.md](../../CREDITS.md)。实时展示默认从与参考图一致的方向观察，实机截图保留原始朝向。
- 《三角洲行动》的图名来自[中文图鉴](https://sjz.u79.cn/weapon/)及 [SenseOS 游戏图鉴](https://senseos.gg/wiki/delta-force/weapons/)。完整画面直接取自用户提供的四段录像。
- 《使命召唤》选用 2019 年的《现代战争》。目录图来自 [Games Atlas](https://www.gamesatlas.com/cod-modern-warfare/weapons/)。场景采用 Interface In Game 收录的[详情画面](https://interfaceingame.com/screenshots/call-of-duty-modern-warfare-weapon-details/)和[物品选择页](https://interfaceingame.com/screenshots/call-of-duty-modern-warfare-assault-rifles/)，以及动视公开的[展台近景](https://blog.activision.com/en/call-of-duty/2019-10/The-Basics-of-Call-of-Duty-Modern-Warfare-Loadouts.html)和[第一人称画面](https://blog.activision.com/uk/en/call-of-duty/2019-10/Getting-Started-in-Modern-Warfare-Controls-and-Settings)。
- [references.json](./references.json) 保存公开图源、图名、尺寸和其出处。比对标题先移除中文类别后缀，保留名称中的字母及标点。两边同名、一边同名和两边只有同类样图分别有 7、10、11 件。非同名样图只比较画面。各图的底色、视野、皮肤、版本和取景不同，不能用于换算物理尺寸。
- [mesh-review.mjs](./mesh-review.mjs) 只比较本作已归档的底模。按每个三角面的三个 16 位归一化顶点建立与顺序无关的键，忽略材质及遮蔽，每个键的交集计两端出现次数的较小值。用交集数量除以更大的面数，遍历 378 对模型。数值不会计入额外陈列层，也不会拿外部参考图做网格匹配。

## 复现

在项目根目录运行以下命令。需要已有的离线游戏包、项目依赖及本机 Chrome。脚本从项目根目录或下载目录读取四段原片，下载目录可通过 `REVIEW_VIDEOS` 指定。截图在单独的临时浏览器上下文完成。

```sh
CATALOG_SWATCHES=1 node tools/catalog-capture.mjs output/online-test/game-look/onscreen 随时随地搜打撤.html {0..23} {28..31}
node tools/visual-review/capture.mjs
node tools/visual-review/frames.mjs
node tools/visual-review/thumbnails.mjs
node tools/visual-review/build.mjs
node tools/visual-review/verify.mjs
```

完整验证需要联网读取公开预览。浏览器逐件检查三维模型、名称、图源、尺寸、筛选和放大视图。验证还覆盖手机宽度、离线与恢复联网、WebGL 不可用的情况。结果保存到[复核记录](../../output/online-test/game-look/qa/review-checks.json)。带栏目和来源的页面截图保存在[三作美术复核](../../实机截图/三作美术复核)中。

交互页可以直接打开。若要将项目内的离线对照图链接一并保留，请将截图目录按现有相对位置和 HTML 一同存放。
