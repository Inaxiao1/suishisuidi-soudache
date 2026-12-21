export const title = 'test-cut.mp4'
export const captions = {
  open: { kind: 'title', title: '随时随地搜打撤', tagline: '搜索 · 交战 · 撤离', note: '峡谷水电站 · 网页版撤离行动' },
  end: { kind: 'title', title: '随时随地搜打撤', tagline: '搜索 · 交战 · 撤离', note: '单人行动 · 好友组队 · 真人匹配' },
  'c-range': { over: '训练场', title: '靶场练习', sub: '试枪 · 换弹 · 检视', chip: { tag: '02', text: '训练场' } },
  'c-bench': { over: '改枪台', title: '按型号改装', sub: '瞄具 · 枪口 · 握把 · 弹匣 · 枪托', chip: { tag: '06', text: '改枪' } },
}
export const segments = [
  { clip: 'range-fire', start: 0.2, end: 3.7, overlay: 'c-range', fadeIn: 0.4, fadeOut: 0.3, gain: 0.8 },
  { clip: 'range-inspect', start: 0.3, end: 5.3, fadeOut: 0.3 },
  { clip: 'bench', start: 6, end: 22, speed: 2, overlay: 'c-bench', fadeIn: 0.3, fadeOut: 0.4 },
  { card: 'overlays/end.png', duration: 3.5, fadeIn: 0.6, fadeOut: 0.8, zoomFrom: 1, zoomTo: 1.04 },
]
export const music = [{ file: 'promo-bgm-a.mp3', at: 0, gain: 0.45, fade: 1.2 }]
