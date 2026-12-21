// The cut: which clip, how much of it, and what caption sits on top.
// Times are seconds inside each captured clip.
export const title = '随时随地搜打撤-宣传片.mp4'

export const captions = {
  open: { kind: 'title', title: '随时随地搜打撤', tagline: '搜索 · 交战 · 撤离', note: '峡谷水电站 · 网页版撤离行动' },
  end: { kind: 'title', title: '随时随地搜打撤', tagline: '搜索 · 交战 · 撤离', note: '单人行动 · 好友组队 · 真人匹配 · 浏览器即开即玩' },
  'lm-falls': { over: '地图地标 · 峡谷水电站', title: '叠泉瀑布', chip: { tag: '01', text: '地图地标' } },
  'lm-reservoir': { over: '地图地标 · 峡谷水电站', title: '水电站水库', chip: { tag: '01', text: '地图地标' } },
  'lm-dam': { over: '地图地标 · 峡谷水电站', title: '大坝', chip: { tag: '01', text: '地图地标' } },
  'lm-town': { over: '地图地标 · 峡谷水电站', title: '枫溪小镇', chip: { tag: '01', text: '地图地标' } },
  'lm-wind': { over: '地图地标 · 峡谷水电站', title: '风电基地', chip: { tag: '01', text: '地图地标' } },
  'lm-port': { over: '地图地标 · 峡谷水电站', title: '集装箱港', chip: { tag: '01', text: '地图地标' } },
  'lm-relay': { over: '地图地标 · 峡谷水电站', title: '峡谷中继台', chip: { tag: '01', text: '地图地标' } },
  'c-range': { over: '训练场', title: '靶场练习', sub: '试枪 · 换弹 · 检视', chip: { tag: '02', text: '训练场' } },
  'c-reload': { over: '训练场', title: '换弹', sub: '弹匣余量分别保留', chip: { tag: '02', text: '训练场' } },
  'c-inspect': { over: '训练场', title: '检视武器', sub: '按 I 查看枪械细节', chip: { tag: '02', text: '训练场' } },
  'c-combat': { over: '实际对战', title: '遭遇战', sub: 'AI 干员会还击、会找掩体', chip: { tag: '03', text: '对战' } },
  'c-loot': { over: '摸金', title: '搜索容器', sub: '按 F 搜索 · 按 G 全部收取', chip: { tag: '04', text: '摸金' } },
  'c-extract': { over: '撤离', title: '进入撤离点', sub: '停留五秒 · 物资带回仓库', chip: { tag: '05', text: '撤离' } },
  'c-stash': { over: '仓库', title: '带出的物资', sub: '安全箱 · 胸挂 · 背包分区', chip: { tag: '05', text: '撤离' } },
  'c-bench': { over: '改枪台', title: '按型号改装', sub: '瞄具 · 枪口 · 握把 · 弹匣 · 枪托', chip: { tag: '06', text: '改枪' } },
  'c-market': { over: '交易行', title: '比价与补购', sub: '玩家寄售 · 系统补给', chip: { tag: '07', text: '交易' } },
  'c-sell': { over: '交易行', title: '上架寄售', sub: '定价 · 手续费 · 预计净收入', chip: { tag: '07', text: '交易' } },
}

const lm = (id, start = 0.4, end = 4.2) => ({ clip: id, start, end, overlay: id, fadeIn: 0.35, fadeOut: 0.35 })

export const segments = [
  { clip: 'lobby', start: 0.4, end: 5.4, overlay: 'open', overlayIn: 0.5, overlayOut: 4.7, fadeIn: 0.6, fadeOut: 0.5 },
  lm('lm-falls'),
  lm('lm-reservoir'),
  lm('lm-dam'),
  lm('lm-town'),
  lm('lm-wind'),
  lm('lm-port'),
  lm('lm-relay'),
  { clip: 'range-fire', start: 0.2, end: 3.6, overlay: 'c-range', fadeIn: 0.3, fadeOut: 0.2, gain: 0.8 },
  { clip: 'range-reload', start: 0.3, end: 3.5, overlay: 'c-reload', fadeOut: 0.2, gain: 0.9 },
  { clip: 'range-inspect', start: 0.3, end: 5.4, overlay: 'c-inspect', fadeOut: 0.3, gain: 0.9 },
  { clip: 'combat', start: 5.0, end: 14.0, overlay: 'c-combat', fadeIn: 0.3, fadeOut: 0.3, gain: 0.85 },
  { clip: 'loot', start: 0.3, end: 6.6, overlay: 'c-loot', fadeIn: 0.3, fadeOut: 0.3 },
  // The capture stops sending frames once the report screen is still, so the
  // cut holds that last frame for the remaining seconds.
  { clip: 'extract', start: 1.0, end: 13.4, overlay: 'c-extract', overlayOut: 9.4, fadeIn: 0.3, fadeOut: 0.4 },
  { clip: 'stash', start: 0.2, end: 2.9, overlay: 'c-stash', fadeIn: 0.3, fadeOut: 0.3 },
  { clip: 'bench', start: 6, end: 22, speed: 2, overlay: 'c-bench', fadeIn: 0.3, fadeOut: 0.3 },
  { clip: 'market-buy', start: 0.3, end: 6.5, overlay: 'c-market', fadeIn: 0.3, fadeOut: 0.2 },
  { clip: 'market-sell', start: 0.3, end: 5.8, overlay: 'c-sell', fadeIn: 0.2, fadeOut: 0.3 },
  { card: 'overlays/end.png', duration: 4.6, fadeIn: 0.7, fadeOut: 0.9, zoomFrom: 1, zoomTo: 1.04 },
]

// Music bed. atSegment hangs a cue on the start of that segment (1-based).
export const music = [
  { file: 'promo-bgm-b.mp3', atSegment: 1, gain: 0.5, end: 31.4, fade: 1.6 },
  { file: 'promo-bgm-a.mp3', atSegment: 9, offset: -0.8, gain: 0.4, fade: 1.2 },
  { file: 'promo-bgm-h.mp3', atSegment: 14, offset: -0.8, gain: 0.42, fade: 1.0 },
  { file: 'promo-bgm-g.mp3', atSegment: 16, offset: -0.8, gain: 0.4, fade: 1.0 },
  { file: 'promo-bgm-b.mp3', atSegment: 19, offset: -1.4, start: 29.6, gain: 0.55, fade: 0.9 },
]
