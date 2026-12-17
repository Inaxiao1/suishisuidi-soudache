# 随时随地搜打撤 · 素材与许可

仓库和发行包不附带私人参考录像、外部游戏截图或本地历史评审文件。下文列出的美术工具仅在开发阶段使用。

建筑、手部动画、巡逻员和界面由项目代码生成。第一人称展示使用本作绘制的三维外观与程序控制的手部动画。参考录屏用于对照大厅、搜获流程、镜头运动与视听节奏。物品图集由内置 imagegen 生成，文件和提示词见[美术生成记录](./美术生成记录.md)。旧版静态大厅和人物插图已从运行与打包流程中移除。棱镜和石墨缩略图来自游戏模型，路线卡配图来自水电站场景。

## 主武器与副武器的游戏外观

当前 24 件主装备和 4 件副装备的外观由[项目内三维美术工具](./tools/prop-art/README.md)绘制，运行时使用 `assets/gallery.bin` 与 `src/galleryIcons.js`。展台、角色手持与第一人称共用这一批美术数据。手套的姿势按镜头区分。`npm run bake:gallery` 可从本地绘制文件生成网格、遮蔽与库存缩略图。

本机「造型实机对照」中的网格、材质、截图和录像来自本作的新旧客户端。美术方向参考[《现代战争》游戏预览](https://www.gamesatlas.com/cod-modern-warfare/weapons/ak-47)。对照页按同名、同类分别链接到公开游戏页面，只有点击时才会访问。制作与校验流程见[造型复核说明](./tools/linework/README.md)。

历史评审页引用的四帧《三角洲行动》画面来自用户提供的录像。其他外部预览由用户点击后从各自来源站读取，来源及链接见[参考图记录](./tools/visual-review/references.json)。外部游戏图片仅用于视觉比较，游戏运行包中没有这些图片或其他游戏的模型。界面名称沿用本作物资表，不能据此判断与实物是否相符。

早期版本采用 Quaternius 的 [50+ LowPoly Guns](https://quaternius.itch.io/50-lowpoly-guns)，作者将素材按 CC0 发布。导入文件取自 [Shooter Asset Library 的 GLB 版本](https://github.com/Touhid-HZ/shooter-asset-library)。本地保留导入的文件和 [SHA-256 校验表](./tools/gallery-sources.json)。上版素材与实机对照保留在本地历史记录里。

早期对照的素材侧从原始 GLB 渲染，游戏侧为当时的展台实拍。新版对照的旧版转台也用到了当时的归档。原始网格只保留在开发资料和历史记录里。

## 大厅与干员

主角底模来自 Grab3D 的 [Female Soldier](https://grab3d.com/models/characters/female-soldier/)，两名展示队员共用 [Soldier](https://grab3d.com/models/characters/soldier/) 底模。两套资源标注为 CC0。主角使用绑定模型及高细节版本的 4096 × 4096 贴图，保留 286,307 个三角面。队员各使用 92,444 个三角面。两套底模各有 24 根身体骨骼。面数按身体蒙皮网格统计，不含另加的手套与挂件。

项目重新制作手套与手指、背包、肩带、胸挂、耳机、随身细节、配色和袖章，主手展示道具根据所选物资切换，角色接触区域沿用原有动画绑定。呼吸、转头、重心、双臂和双腿由 `src/operator.js` 与 `src/pose.js` 实时计算。眨眼通过材质实现。展示角色的手套由 `src/grasp.js` 生成，挂在角色腕骨上，每只手的五根手指各有三段骨骼。手套与展示道具分别控制大小。离线构建只包含运行代码，开发测试使用 [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) 进行三角网格相交检查。机库与整备场景见 `src/hangar.js`。

构建游戏直接使用 `assets/falcon-rig.glb` 和 `assets/escort-rig.glb`。若要从原始网格重新处理，可在独立开发副本中安装 `@gltf-transform/core`、`@gltf-transform/extensions`、`@gltf-transform/functions` 4.5.1 与 `meshoptimizer` 1.3.0。将两个带骨骼版本命名为 `female-soldier.glb` 和 `soldier.glb`，将女性高细节版命名为 `female-soldier-hi.glb`，放在同一输入目录。从项目根目录运行 `node tools/prepare-operators.mjs 输入目录` 会重建两份 GLB。随 Three.js 分发的 [meshoptimizer 解码器](https://github.com/zeux/meshoptimizer)采用 [MIT 许可](./tools/meshoptimizer.LICENSE.txt)，许可文本已嵌入离线文件。

## 玩法、声音与环境

搜获、撤离与保险箱的设计参考了[《三角洲行动》官方玩法说明](https://www.playdeltaforce.com/en/detail.html?content_id=f4a6c272aebe4a48e4aa634ae75fb4264982&father_content_id=4618a1ccab892a4251a86c4af80d208aaa9c)。物资点分类和分层浏览参考了[腾讯《三角洲行动》地图工具](https://df.qq.com/cp/a20240729directory/)与[官方国际版地图工具](https://www.playdeltaforce.com/act/mapswiki/)。地图跨度参照[宁波理工电竞社战术沙盘](https://cn.nbtesportsclub.online/games/Delta/maps?map=zero-dam)给出的约 1.1 公里量级。官方工具未标出可行走面积，项目的 0.717 平方公里由本作边界计算得出。新片区规划还参考了[零号大坝俯视图与路线分析](https://www.taptap.cn/moment/573915867717305413)中的外围入场、重要区域和多出口组织方式。峡谷水电站的平面、楼层、地下空间、道路、物资与货运概率均由本项目设计。

地面实景底图 [watershed.jpg](./assets/watershed.jpg) 来自本项目三维场景。开发工具 [orthophoto.js](./tools/orthophoto.js) 使用正交相机，以北向上分 100 块渲染，再拼合为 3600 × 3600 图像。场景包含下列 CC0 环境模型和贴图。游戏按场景几何与碰撞数据在本地绘制楼层平面、通道与路线，并按当前对局叠加入场点、物资与出口。底图中没有嵌入参考游戏的地图切片或标注数据。

车辆、车厢、龙门吊、输电塔、桥梁、渡船、石廊岩层和扩建建筑由代码生成。山体还使用了下列岩壁与岩石扫描模型。水流声、海浪、涉水脚步和机房低鸣由 Web Audio 合成。

换弹音效使用了用户提供的第二段参考视频中的 14 个短采样，经剪切、滤波、降噪和淡入淡出处理后保存于 `assets/contacts.bin`。采样按 24 kHz、单声道、16 位有符号小端 PCM 存放，每个片段占 3840 个采样点。运行时与合成的布料摩擦声、场景混响混合。录音采样的授权范围尚未核实，公开发行前请确认使用权或替换这些短音。

用户提供的《三角洲行动全武器现实原型 & 检视》用于检视动作、第一人称构图和音色对照。资产 `assets/handling.bin` 由 20 段单发声音与 46 段短动作音组成。音频为 32 kHz 单声道 16 位小端 PCM，单发每段 9600 个采样点，动作音每段 5760 个采样点。视频画面仅用于本地对照。原录音的公开分发权尚未核实，发布前请核实授权或替换采样。

渲染使用 [Three.js](https://threejs.org/)，[MIT 许可](https://github.com/mrdoob/three.js/blob/r180/LICENSE)文本包含在单文件版本中。

下列环境资源来自 [Poly Haven](https://polyhaven.com/)，按照其 [CC0 许可](https://polyhaven.com/license)使用。项目把模型减面并转换为 GLB，把材质保存为本地 JPG。

| 素材 | 作者 |
| --- | --- |
| [Asphalt 02](https://polyhaven.com/a/asphalt_02) | Rob Tuytel |
| [Concrete Floor Worn 02](https://polyhaven.com/a/concrete_floor_worn_02) | Dimitrios Savva |
| [Concrete Road Barrier](https://polyhaven.com/a/concrete_road_barrier) | Amal Kumar |
| [Concrete Slab Wall 02](https://polyhaven.com/a/concrete_slab_wall_02) | Amal Kumar |
| [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004) | Dario Barresi、Charlotte Baglioni |
| [Fabric Leather 02](https://polyhaven.com/a/fabric_leather_02) | Rob Tuytel |
| [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) | Rico Cilliers |
| [Green Metal Rust](https://polyhaven.com/a/green_metal_rust) | Rob Tuytel |
| [Metal Plate](https://polyhaven.com/a/metal_plate) | Rob Tuytel |
| [Namaqualand Rocks 01](https://polyhaven.com/a/namaqualand_rocks_01) | Greg Zaal、Jenelle van Heerden |
| [Plywood](https://polyhaven.com/a/plywood) | Rob Tuytel |
| [Portable Generator](https://polyhaven.com/a/portable_generator) | James Ray Cock |
| [Power Box 01](https://polyhaven.com/a/power_box_01) | Rico Cilliers、Yann Kervran |
| [Rock Face 03](https://polyhaven.com/a/rock_face_03) | Dario Barresi、Rico Cilliers |
| [Rusty Painted Metal](https://polyhaven.com/a/rusty_painted_metal) | Amal Kumar |
| [Sandy Gravel](https://polyhaven.com/a/sandy_gravel) | Charlotte Baglioni |
| [Shrub 03](https://polyhaven.com/a/shrub_03) | Rico Cilliers |
| [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | Greg Zaal、Jarod Guest |
| [Wooden Crate 01](https://polyhaven.com/a/wooden_crate_01) | James Ray Cock |
| [Wooden Military Crate](https://polyhaven.com/a/wooden_military_crate) | Prabhjinder Singh |

## 河谷与沿海环境

非城区录屏用于观察岸线、石壁、植被和水流的层次。场景没有打包该视频的帧、音轨或腾讯的地图资源。外部地形模型来自 [Poly Haven](https://polyhaven.com/license) 的 CC0 资源，使用 1K glTF 版本，经网格简化和 Meshopt 压缩后嵌入离线文件。

- [Island Tree 01](https://polyhaven.com/a/island_tree_01) 由 Rob Tuytel 和 Rico Cilliers 制作。树冠和枝干简化，远处切换稀疏叶片几何。
- [Island Tree 02](https://polyhaven.com/a/island_tree_02) 由 Rob Tuytel 和 Rico Cilliers 制作，用于河谷、沿海和林缘的阔叶树。
- [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) 的树皮、枝梢颜色和针叶透明度纹理由 Rob Tuytel 和 Rico Cilliers 制作。树干、分枝和两档树冠网格由本项目生成。
- [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) 来自 Amal Kumar，[Withered Grass](https://polyhaven.com/a/withered_grass) 来自 Charlotte Baglioni。
- [Dry Ground 01](https://polyhaven.com/a/dry_ground_01)、[Sandstone Blocks 04](https://polyhaven.com/a/sandstone_blocks_04) 和 [Cobblestone Square](https://polyhaven.com/a/cobblestone_square) 来自 Rob Tuytel。使用这些地表的 1K 颜色和法线贴图。
- [Namaqualand Cliff 01](https://polyhaven.com/a/namaqualand_cliff_01) 由 Jenelle van Heerden 和 Rico Cilliers 制作。
- [Namaqualand Boulder 04](https://polyhaven.com/a/namaqualand_boulder_04) 由 Jenelle van Heerden 制作。
- [Shrub 02](https://polyhaven.com/a/shrub_02) 由 Rico Cilliers 制作。

河面反射基于 Three.js 的 Water 模块。岸线、瀑布、水雾、芦苇、草叶、花序、浅滩与地形在本地生成。使用 [meshoptimizer](https://github.com/zeux/meshoptimizer) 对岩块、岩壁与两种阔叶树的非叶片网格生成两档远景索引，保存为 `assets/valley-lod.bin`。索引可用 [simplify.mjs](./tools/simplify.mjs) 从随项目分发的模型重新生成。
