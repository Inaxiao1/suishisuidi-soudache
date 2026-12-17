// Display labels in the game UI. Index + 1 is the permanent inventory tier.
// Keep slot names separate from titles. Source pages and shortened labels
// are tracked by tools/attachment-sources.mjs, outside the client bundle.
import { freezeTree } from './immutable.js'

export const attachmentNames = freezeTree({
  mag: ['35发弹匣', '40发扩容弹匣', '50发弹鼓'],
  muzzle: ['实用消音器', '炽火抑制器', '沙暴垂直补偿器', '堡垒水平补偿器'],
  support: ['两脚架', '实用两脚架', '伸缩脚架握把'],
  optic: [
    '微型红点瞄准镜',
    '全息瞄准镜',
    '视点3倍瞄准镜',
    '2倍与4倍切换瞄准镜',
    '全景红点瞄准镜',
    '光学狙击8倍瞄准镜',
  ],
  barrel: ['实用标准枪管', '实用长枪管', '实用短枪管'],
  stock: ['实用轻型枪托', '实用稳定枪托', '实用战术枪托'],
  frontGrip: ['实用垂直握把', '战术三角握把', '折叠握把'],
  rearGrip: ['实用后握把', '稳固后握把', '平衡后握把'],
  leftRail: ['实用枪灯', '战术手电', '多功能手电'],
  rightRail: ['下挂手枪灯', '下挂激光', '耀斑战术手电'],
  topRail: ['枪管隔热网', '隔热外罩', '蜂网遮光罩'],
  leftPanel: ['轻薄握把片', '重型握把片', '组合式护木片'],
  rightPanel: ['游侠护木片', '狂蜂护木片', '猎犬护木片'],
  device: ['红色激光镭指', '绿色激光镭指', '蓝色激光镭指'],
  mount: ['微型瞄具增高架', '多用途战术增高架', 'MEO微型瞄具增高架'],
  sideSight: ['侧置微型红点瞄准镜', '侧置战斗红点瞄准镜', '侧置全景红点瞄准镜'],
  magwell: ['小口径快拔套(黑)', '小口径快拔套(沙)', '小口径快拔套(绿)'],
  guard: ['导轨护木', '军规护木', '人体工学护木'],
})
