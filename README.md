# 随时随地搜打撤

在峡谷水电站选一个入场点，搜集物资，把背包里的东西带回仓库。你可以独自行动，也可以和朋友组队，决定什么时候继续搜、什么时候撤离。

**[下载单机版](https://github.com/Inaxiao1/suishisuidi-soudache/releases/download/v1.0.0/suishisuidi-soudache-v1.0.0-offline.zip)**　·　**[下载多人联机版](https://github.com/Inaxiao1/suishisuidi-soudache/releases/download/v1.0.0/suishisuidi-soudache-v1.0.0-online.zip)**　·　[版本说明与校验文件](https://github.com/Inaxiao1/suishisuidi-soudache/releases/tag/v1.0.0)

![随时随地搜打撤 · 行动大厅](./docs/images/lobby.jpg)

## 开始游戏

| 想怎么玩 | 需要准备 | 如何进入 |
| --- | --- | --- |
| 单机离线 | 支持 WebGL 2 的桌面浏览器、键盘和鼠标 | 解压单机版，用 Chrome 打开 `随时随地搜打撤.html`。无需安装 Node.js 或注册账号。 |
| 本机试用多人大厅 | Node.js 24 | 解压联机版，在含 `app.mjs` 的目录运行 `node app.mjs`，打开终端显示的地址。 |
| 与同一局域网的朋友联机 | 一台运行 Node.js 24 的主机 | 在主机上运行 `node app.mjs --lan`，其他人用各自的浏览器打开终端显示的局域网地址。 |

第一次试玩建议选单机版。多人版由你自己启动服务，支持组队、匹配、单队 AI 行动和自定义房间。创建账号后请妥善保管个人通行码。房间码用于邀请队友，个人通行码只用于本人登录。

注册和存档数据保存在运行联机服务的机器上，单机进度保存在浏览器中。默认多人服务只监听本机，`--lan` 适合可信局域网。正式上线前需单独配置 HTTPS、注册权限、数据目录和备份。

## 第一次行动

1. 在大厅按 **M** 打开地图，先看入场点与附近可用的撤离点。按 **Enter** 进入行动，按 **T** 可以先去试用场。
2. 靠近容器按 **F** 搜索。物品会逐件出现，按 **Tab** 整理背包。保管好保险箱里的物品。
3. 在地图中查看出口条件。进入开放的撤离圈并停留 5 秒，把本局物资带回仓库。
4. 在大厅整理仓库，交付合约，出售多余物资，保存下一轮的配装方案。

| 峡谷水电站实机画面 | 战术地图 |
| --- | --- |
| ![峡谷水电站](./docs/images/valley.jpg) | ![地图与出口](./docs/images/map.jpg) |
| **仓库与背包** | **配装方案** |
| ![仓库](./docs/images/stash.jpg) | ![配装方案](./docs/images/loadout.jpg) |

<details>
<summary>展开查看各个撤离点</summary>

### 撤离条件

| 出口 | 所在区域 | 条件 |
| --- | --- | --- |
| A 西峡公路 | 西北泵站外侧 | 常开 |
| B 东岸货闸 | 东南港区 | 常开 |
| C 坝顶接驳 | 东北进水机房外侧 | 背包或随身保险箱内有门卡，不扣卡 |
| D 南线列车 | 西南铁路站棚 | 常开 |
| E 地下升降台 | B1 南线升降厅 | 接电并等待 18 秒 |
| F 采石公路 | 山口矿场西侧 | F、G 每局只开一个，F 概率 55% |
| G 北岭隧道 | 疗养院东北山口 | G 概率 45% |
| H 南湾驿站 | 东南谷地东侧 | 随身物资含保险箱合计不超过 12 kg |
| J 海角码头 | 东南谷地尽头 | 开局 4 分钟后开放 |

更多内容见[地图与物资规则](./地图与物资规则.md)。
</details>

## 多人大厅

![本地联机测试中的多人大厅](./docs/images/lobby-online.jpg)

离线客户端和联机客户端共用地图、角色和物资数据。联机房间由服务端管理移动、容器、队伍和撤离结算。每位玩家独立整理物品并完成结算。客户端断线后有短暂的重连时间。

## 从源码运行

使用 Node.js 24 和 npm。在源码根目录执行以下命令。

```sh
npm ci
npm start
```

用桌面浏览器打开 [http://127.0.0.1:5173](http://127.0.0.1:5173)。按 Ctrl+C 停止本机服务。

| 命令 | 用途 |
| --- | --- |
| `npm run build` | 生成单文件 `随时随地搜打撤.html`，模型、纹理和音频均已内嵌 |
| `npm run online` | 构建并启动本机多人大厅，默认端口为 5174 |
| `npm run lan` | 构建并启动局域网多人大厅 |
| `npm run online:build` | 生成 `output/online`，包含网页、服务端、地图、授权说明和校验清单 |
| `npm run check` | 检查代码依赖、内容引用和自动化测试 |
| `npm run release:check` | 在两种构建都完成后，用本机 Chrome 和临时档案检查单机与多人入口 |
| `npm run attachments:book` | 从游戏目录数据生成装备手册和配件图鉴 |

### 工程结构

- [src/content](./src/content) 管理地图、角色、装备和物资数据。[src/simulation](./src/simulation) 放置可共用的对局规则。
- [src/online](./src/online) 负责联机大厅和对局客户端。[server](./server) 负责房间、账号、存档和结算。
- [assets](./assets) 和 [server/maps](./server/maps) 包含直接运行所需的美术与地图数据。
- [tools](./tools) 包含构建、测试和美术复核工具。历史对照和录制命令需要本机保存的旧版本、录屏或 macOS 工具，普通构建无需这些文件。

项目的中文显示名称为《随时随地搜打撤》，仓库和 npm 包使用 `suishisuidi-soudache`。为兼容已有存档、服务器和分享清单，内部沿用原有的存储键、地图标识和 `SPILLWAY_*` 环境变量。

第三方模型、纹理、音频和底层库的来源请参阅[素材与许可](./CREDITS.md)。
