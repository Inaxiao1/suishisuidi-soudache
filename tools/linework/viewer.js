import { pairs } from './pair.js'
import { gestures } from '../prop-art/linked.js'
const $ = (id) => document.getElementById(id)
const all = (q) => [...document.querySelectorAll(q)]
import { screening } from './screening.js'
const { list, archives, quick, recordings, starts } = JSON.parse($('record').textContent)
$('record').remove()
const stage = $('stage'),
  canvas = $('webgl'),
  select = $('library')
const well = all('.well img')
const head = all('#angles span')
const pose = [
  [0, 0],
  [0.74, 0.325],
  [-0.81, 0.33],
  [Math.PI, 0],
  [0, Math.PI / 2],
]
const tabs = {
  model: '三维模型',
  aligned: '武器库',
  neutral: '另一侧',
  inspect: '局内检视',
  player: '第一人称',
  bench: '改装台',
  prism: '涂装',
}
const group = new Map()
for (const item of list) {
  if (!group.has(item.label)) {
    const g = document.createElement('optgroup')
    g.label = item.label
    group.set(item.label, g)
    select.append(g)
  }
  group.get(item.label).append(new Option(item.title, String(item.id)))
}
for (const [key, label] of Object.entries(tabs)) {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = label
  b.dataset.tab = key
  $('modes').append(b)
}
const state = {
  item: null,
  tab: 'model',
  vertical: true,
  layout: 'pair',
  paint: 'skin',
  zoom: 1,
  dx: 0,
  dy: 0,
  yaw: 0,
  pitch: 0,
  spinning: false,
  angle: 0,
}
let view = null,
  frame = 0,
  previous = 0,
  bad = false,
  loading = 0
const degrees = (x) => Math.round((x * 180) / Math.PI) % 360
function report(s) {
  $('loading').hidden = !s
  $('loading').textContent = s
}
function selectUI() {
  const item = state.item
  const isModel = state.tab === 'model'
  stage.dataset.shot = String(!isModel)
  stage.dataset.layout = state.layout
  $('index').textContent = String(list.indexOf(item) + 1).padStart(2, '0') + ' / ' + list.length
  $('name').textContent = item.code
  $('kind').textContent = item.subtitle
  select.value = item.id
  const jump = document.querySelector('.play')
  jump.href = (quick ? '../../../' : './') + '随时随地搜打撤.html#gallery=' + item.id
  jump.setAttribute('aria-label', '在游戏武器库中查看 ' + item.code)
  jump.title = '在本地游戏中预览 ' + item.code + '，保留当前配装'
  $('source').hidden = !item.link
  $('openFilm').hidden = quick || item.id !== 1
  $('source').href = item.link || '#'
  $('source').textContent = (item.matching ? '《现代战争》游戏美术参考' : '《现代战争》同类风格参考') + ' ↗'
  const [a, b] = item.scores
  function change(x, y) {
    const d = 100 * (y / x - 1)
    return Math.abs(d) < 0.05 ? '持平' : (d > 0 ? '增加 ' : '减少 ') + Math.abs(d).toFixed(1) + '%'
  }
  $('info').textContent = isModel
    ? '同宽对比　侧影面积' + change(a.area, b.area) + '　模型厚度' + change(a.depth, b.depth)
    : '离线客户端实截　' +
      (state.tab === 'inspect' ? '两次独立检视，帧时刻略有差异' : '两版使用相同窗口与界面')
  $('tips').textContent = isModel
    ? '拖动旋转 · 滚轮缩放 · 右键平移 · 双击复位'
    : '实机截图 · 拖动平移 · 滚轮或双指缩放'
  $('angleset').hidden = $('turn').hidden = !isModel
  $('finish').hidden = !isModel || state.layout === 'layer'
  document.querySelector('[data-layout="layer"]').hidden = !isModel
  for (const key of ['tab', 'layout', 'paint', 'angle'])
    for (const el of all('[data-' + key + ']')) {
      el.setAttribute('aria-pressed', String(el.dataset[key] === String(state[key])))
      if (key === 'tab') el.hidden = el.dataset.tab === 'model' ? bad : !item.screens[el.dataset.tab]
    }
  $('turn').textContent = state.spinning ? 'Ⅱ 暂停转动' : '▷ 自动转动'
  $('turn').setAttribute('aria-pressed', String(state.spinning))
}
function schedule() {
  if (!document.hidden && !frame) frame = requestAnimationFrame(draw)
}
function draw(now) {
  frame = 0
  if (document.hidden || !state.item) return
  const shot = state.tab !== 'model'
  const aspect = stage.clientWidth / stage.clientHeight
  state.vertical = aspect < (shot ? 1.55 : state.item.id >= 28 ? 1.01 : state.item.id === 7 ? 1.91 : 2.48)
  stage.classList.toggle('vertical', state.vertical)
  if (shot) {
    for (const target of well)
      target.style.transform = `translate(${state.dx}px,${state.dy}px) scale(${state.zoom})`
  } else {
    if (state.spinning) {
      state.yaw += previous ? Math.min(80, now - previous) * 0.00047 : 0
      previous = now
      schedule()
    }
    try {
      if (!view) {
        view = pairs(canvas, archives)
        archives.length = 0
      }
      view.draw(state)
      head[0].textContent = '水平 ' + degrees(state.yaw) + '°'
      head[1].textContent = '俯仰 ' + degrees(state.pitch) + '°'
      head[2].textContent = state.zoom.toFixed(2) + ' ×'
      report('')
    } catch (e) {
      fallback(e)
      return
    }
  }
  stage.dataset.ready = state.item.id + '-' + state.tab
  stage.dataset.frame = String((+stage.dataset.frame || 0) + 1)
}
function fallback(e) {
  console.error(e)
  bad = true
  state.spinning = false
  if (!quick) {
    state.tab = 'aligned'
    reset()
    return
  }
  report('三维视图需要 WebGL 2。')
}
function freeze() {
  state.spinning = false
  state.angle = -1
  previous = 0
  selectUI()
}
function reset(index = 0) {
  const [yaw, pitch] = pose[index]
  Object.assign(state, { yaw, pitch, angle: index, zoom: 1, dx: 0, dy: 0, spinning: false })
  previous = 0
  const token = ++loading
  delete stage.dataset.ready
  if (state.tab !== 'model') {
    if (state.layout === 'layer') state.layout = 'pair'
    report('正在读取实机截图…')
    const urls = state.item.screens[state.tab]
    Promise.all(
      well.map((image, i) => {
        if (image.getAttribute('src') !== urls[i]) image.src = urls[i]
        return image.decode()
      }),
    )
      .then(() => {
        if (token === loading) {
          report('')
          schedule()
        }
      })
      .catch(() => {
        if (token === loading) report('这组截图未能打开。')
      })
  } else for (const image of well) image.removeAttribute('src')
  selectUI()
  schedule()
}
function go(id) {
  state.item = list.find((d) => d.id === id) || list.find((d) => d.id === 1)
  if (state.tab !== 'model' && !state.item.screens[state.tab]) state.tab = 'aligned'
  reset()
}
function step(d) {
  go(list[(list.indexOf(state.item) + list.length + d) % list.length].id)
}
function zoom(rate, clientX, clientY) {
  const prev = state.zoom
  state.zoom = Math.max(0.64, Math.min(5, prev * rate))
  if (clientX !== undefined) {
    const rect = stage.getBoundingClientRect()
    let x = clientX - rect.left - rect.width * 0.5,
      y = clientY - rect.top - rect.height * 0.5
    if (state.layout === 'pair') {
      if (state.vertical) y -= Math.sign(y) * rect.height * 0.25
      else x -= Math.sign(x) * rect.width * 0.25
    }
    const ratio = state.zoom / prev
    state.dx = state.dx * ratio + x * (1 - ratio)
    state.dy = state.dy * ratio + y * (1 - ratio)
  }
  schedule()
}
function pan(dx, dy) {
  state.dx += dx
  state.dy += dy
  schedule()
}
gestures(stage, {
  reset: () => reset(),
  pan,
  zoom,
  orbit(dx, dy) {
    if (state.tab !== 'model') return pan(dx, dy)
    if (state.spinning || state.angle !== -1) freeze()
    state.yaw += dx * 0.008
    state.pitch = Math.max(-Math.PI * 0.5, Math.min(Math.PI * 0.5, state.pitch + dy * 0.007))
    schedule()
  },
})
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b || b.disabled || b.closest('dialog')) return
  const { dir, paint, layout, angle, tab } = b.dataset
  if (dir) return step(+dir)
  if (angle) return reset(+angle)
  if (b.id === 'reset') return reset()
  if (tab) {
    state.tab = tab
    return reset()
  }
  if (paint) state.paint = paint
  if (layout) {
    state.layout = layout
    state.dx = 0
    state.dy = 0
    state.zoom = 1
  }
  if (b.id === 'turn') {
    state.spinning = !state.spinning
    previous = 0
    state.angle = -1
    if (state.spinning && Math.abs(state.pitch) > 1.39) state.pitch = 0.18
  }
  selectUI()
  schedule()
})
document.addEventListener('keydown', (e) => {
  if ($('screening').open || e.target === select || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'ArrowLeft') step(-1)
  else if (e.key === 'ArrowRight') step(1)
  else if (e.key === '0' || e.key === 'Home') reset()
  else if (e.key === ' ' && state.tab === 'model' && e.target.tagName !== 'BUTTON') $('turn').click()
  else return
  e.preventDefault()
})
select.addEventListener('change', () => {
  go(+select.value)
  select.blur()
})
new ResizeObserver(schedule).observe(stage)
document.addEventListener('visibilitychange', () => {
  previous = 0
  schedule()
})
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  fallback(Error('渲染中断'))
})
if (!quick) screening(recordings, starts, freeze)
go(Number(new URLSearchParams(location.search).get('id') ?? 1))
