import { unpackGallery } from '../../src/galleryArchive.js'
import { silhouette } from './profile.js'
import { gestures, turntable } from './linked.js'
import { filmDialog, stillsDialog } from './media.js'
import { motionDialog } from './motion.js'

const $ = (id) => document.getElementById(id)
const data = JSON.parse($('bundle').textContent)
$('bundle').remove()
const { items, examples, charts, art, facts } = data
const number = (n) => n.toLocaleString('zh-CN')
const pad = (n) => String(n).padStart(2, '0')
const mb = (n) => (n / 1048576).toFixed(2)
const esc = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const percent = (x) => (100 * x).toFixed(x === 1 ? 0 : 1) + '%'
const symbol = (name) => `<svg aria-hidden="true"><use href="#${name}"/></svg>`
const btn = (key, label, pressed = '', disabled = false) =>
  `<button data-do="${key}" ${pressed !== '' ? 'aria-pressed="' + !!pressed + '"' : ''} ${disabled ? 'disabled' : ''}>${label}</button>`
const controls = (...contents) => '<div class="controls">' + contents.join('') + '</div>'
const url = (path, label) =>
  `<a class="link" target="_blank" rel="noopener noreferrer" href="${esc(path)}">${esc(label)} ${symbol('open')}</a>`
const binary = (encoded) => Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
let models
function meshes() {
  if (!models) {
    models = data.bins.map((text) => unpackGallery(binary(text).buffer))
    data.bins = null
  }
  return models
}
function source(key) {
  if (typeof key !== 'number') return key
  if (art[key].startsWith('data:')) {
    const [type, content] = art[key].split(',')
    art[key] = URL.createObjectURL(new Blob([binary(content)], { type: type.slice(5, type.indexOf(';')) }))
  }
  return art[key]
}
let view = 'photo',
  id = 0,
  scene = 0,
  target = 21,
  kind = 'desk',
  split = false,
  reference = false,
  linked,
  badGL = false,
  sceneRef = false
const byId = (key) => items.find((r) => r.id === key)
const sceneMode = () => view === 'scene'
const selected = () => (sceneMode() ? examples[scene] : byId(id))
const route = () =>
  sceneMode()
    ? 'scene/' + examples[scene].key + (sceneRef ? '/compare' : '')
    : view +
      '/' +
      id +
      (view === 'shape' ? '/' + target : view === 'photo' && kind === 'hands' ? '/hands' : '')
function save() {
  const locationKey = '#' + route()
  if (location.hash === locationKey) return
  try {
    history.replaceState(null, '', locationKey)
  } catch {
    location.hash = locationKey
  }
}
function navigate() {
  const [tab, value, key] = location.hash.slice(1).split('/')
  if (!['photo', 'model', 'games', 'shape', 'scene'].includes(tab)) return
  view = tab
  if (sceneMode()) {
    scene = Math.max(
      0,
      examples.findIndex((r) => r.key === value),
    )
    sceneRef = key === 'compare' && !!examples[scene].df
  } else if (byId(+value)) {
    id = +value
    if (view === 'photo') kind = key === 'hands' && byId(id).hands ? 'hands' : 'desk'
    if (view === 'shape') target = byId(+key) && +key !== id ? +key : id === 21 ? 1 : 21
  }
}
function visible() {
  if (sceneMode()) return examples
  const q = $('query').value.trim().toLowerCase()
  return items.filter((r) => [r.label, r.title, pad(r.n)].join(' ').toLowerCase().includes(q))
}
function directory() {
  const collection = visible()
  const active = selected()
  const sceneList = sceneMode()
  $('list-title').textContent = sceneList ? '拍摄场景' : '全部外观'
  $('count').textContent = pad(collection.length) + ' / ' + pad(sceneList ? examples.length : items.length)
  $('query').parentElement.hidden = sceneList
  let heading = ''
  let html = ''
  for (const [index, r] of collection.entries()) {
    const group = sceneList ? (r.df ? '新旧版本' : '新增检视') : r.label
    if (heading !== group) {
      html += '<div class="group">' + esc(group) + '</div>'
      heading = group
    }
    const contents = sceneList ? esc(r.label) : esc(r.code)
    html += `<button class="row" data-pick="${sceneList ? index : r.id}" ${active === r ? 'aria-current="true"' : ''} aria-label="${esc(r.title || r.label)}"><span class="num">${pad(r.n ?? index + 1)}</span>${!sceneList ? '<img src="' + r.icon + '" alt="">' : ''}<b>${contents}</b></button>`
  }
  $('items').innerHTML = html || '<div class="empty">没有匹配项。清空搜索可查看全部外观。</div>'
  for (const b of document.querySelectorAll('.stepper button')) b.disabled = collection.length === 0
}
function mark() {
  const active = $('items').querySelector('[aria-current]')
  if (active) {
    const top = active.getBoundingClientRect(),
      box = $('items').getBoundingClientRect()
    if (top.y < box.y || top.bottom > box.bottom)
      $('items').scrollTop += top.top - box.top - box.height * 0.45
  }
}
function drawer(active) {
  document.body.classList.toggle('nav-open', active)
  document.querySelector('.index-toggle').setAttribute('aria-expanded', String(active))
}
function pick(key) {
  if (sceneMode()) {
    scene = key
    if (!examples[scene].df) sceneRef = false
  } else {
    id = key
    if (!byId(id).hands) kind = 'desk'
    if (id === target) target = id === 21 ? 1 : 21
  }
  drawer(false)
  render()
}
function step(by) {
  const list = visible()
  const index = list.indexOf(selected())
  if (!list.length) return
  const other = list[index < 0 ? (by > 0 ? 0 : list.length - 1) : (index + list.length + by) % list.length]
  pick(sceneMode() ? examples.indexOf(other) : other.id)
}
function switchTab(tab) {
  if (tab === 'shape' && view !== 'shape') {
    id = 1
    target = 21
    $('query').value = ''
  }
  view = tab
  drawer(false)
  render()
}
function title() {
  const item = selected()
  const indicator = sceneMode() ? scene + 1 : item.n
  const labels = {
    photo: '实机截图',
    model: '同角度检视',
    games: '游戏美术参照',
    shape: '库内两件对照',
    scene: '场景实拍',
  }
  $('kicker').textContent = pad(indicator) + '   /   ' + labels[view]
  let headline = sceneMode() ? item.label : item.code
  let sub = sceneMode() ? (item.df ? '实机对照' : '本次构建') : item.subtitle
  if (view === 'shape') {
    headline = item.code + ' × ' + byId(target).code
    sub = '侧面投影'
  }
  $('title').innerHTML = esc(headline) + '<small>' + esc(sub) + '</small>'
  $('progress').innerHTML =
    '<b>' + pad(indicator) + '</b> / ' + pad(sceneMode() ? examples.length : items.length)
  document.title = headline + ' · 武器库美术对照 · 随时随地搜打撤'
  for (const b of document.querySelectorAll('nav button')) {
    if (b.dataset.tab === view) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  }
}
const label = (name, detail) =>
  `<div class="card-caption"><b>${esc(name)}</b><span>${esc(detail)}</span></div>`
function picture(key, name, single = false) {
  return `<button class="pic" data-zoom="${esc(key)}" aria-label="放大${esc(name)}"><img src="${esc(source(key))}" alt="${esc(name)}" ${single ? 'class="single"' : ''}>${symbol('zoom')}</button>`
}
function gallery(shots, name, details, shape = 2) {
  if (shots.length === 1)
    return `<figure class="card fresh">${label('新版', details[0])}${picture(shots[0], name, true)}</figure>`
  if (split)
    return `<div class="compare" style="--shape:${shape}"><img draggable="false" src="${source(shots[0])}" alt="改版前"><img draggable="false" class="slice" src="${source(shots[1])}" alt="新版"><div class="comb"></div><span class="chip">改版前</span><span class="chip rev">新版</span><input type="range" value="50" min="0" max="100" aria-label="左右拖动分界线"></div>`
  return (
    '<div class="pair">' +
    shots
      .map((key, i) => {
        const edition = i ? '新版' : '改版前'
        return `<figure class="card ${i ? 'fresh' : ''}">${label(edition, details[i])}${picture(key, edition + ' · ' + name)}</figure>`
      })
      .join('') +
    '</div>'
  )
}
function notes(was, now, prior = '上轮记录', present = '本次调整') {
  const card = (title, text, isNew) =>
    `<div class="note ${isNew ? 'now' : ''}"><div>${esc(title)}</div><p>${esc(text)}</p></div>`
  $('afterword').innerHTML = was
    ? '<div class="twocol">' + card(prior, was, false) + card(present, now, true) + '</div>'
    : card(present, now, true)
}
function photo() {
  const r = selected()
  const fp = kind === 'hands' && r.hands
  $('options').innerHTML =
    controls(btn('desk', '武器库', !fp), btn('hands', '第一人称', !!fp, !r.hands)) +
    (r.hands ? controls(btn('motion', symbol('movie') + ' 检视动作')) : '') +
    controls(btn('pair', '并排', !split), btn('slide', '滑动对比', split))
  $('photos').innerHTML = gallery(
    fp ? r.hands : r.desk,
    r.title,
    fp ? ['1280 × 720', '1280 × 720'] : r.tris.map((n) => number(n) + ' 个三角面'),
    fp ? 16 / 9 : 2,
  )
  notes(r.was, r.now, '上轮记录 · ' + r.focus)
  $('method').textContent = fp
    ? '同一试用场、同一检视时段。新版调整了手套位置和检视构图，两侧相机角度有变化。'
    : '两版离线游戏在同一武器库机位的截图。面数仅统计归档模型。' + (r.hands ? '' : '此类外观在武器库中展示。')
}
function fallback() {
  badGL = true
  linked?.hide()
  $('turn').querySelector('.stage').hidden = true
  $('turn').querySelector('.hint').hidden = true
  $('options').innerHTML = '<span class="subtle">当前浏览器无法显示 WebGL 2，已切换为两版实机图。</span>'
  const r = selected()
  $('fallback').hidden = false
  const prev = split
  split = false
  $('fallback').innerHTML = gallery(
    r.desk,
    r.code,
    r.tris.map((n) => number(n) + ' 个三角面'),
  )
  split = prev
}
function model() {
  const item = selected()
  notes(item.was, item.now, '上轮记录 · ' + item.focus)
  $('method').textContent = '两版均按相同宽度展示，保留各自高宽比。灰模隐藏涂装和印记，便于单独观察形体。'
  if (badGL) return fallback()
  $('options').innerHTML =
    controls(btn('gray', '灰模'), btn('flat', '剪影'), btn('wire', '线框')) +
    controls(
      btn('front', '正面'),
      btn('back', '背面'),
      btn('spin', '自动旋转'),
      btn('out', '−'),
      btn('in', '＋'),
      btn('reset', '复位'),
    )
  try {
    linked ??= turntable(
      $('orbit'),
      meshes(),
      (state) => {
        $('gl-zoom').textContent = Math.round(state.scale * 100) + '%'
        for (const k of ['gray', 'flat', 'wire', 'spin'])
          document
            .querySelector('#options [data-do="' + k + '"]')
            ?.setAttribute('aria-pressed', String(k === 'spin' ? state.spin : k === state.mode))
      },
      fallback,
    )
    linked.open(id)
  } catch (error) {
    console.warn(error.message)
    fallback()
  }
}

function external() {
  return reference
    ? btn('refs', '关闭外部预览', true)
    : btn('stills', '离线截图') + btn('refs', '载入外部预览', false)
}
function preview(r) {
  const shot = r.df.url
  const own = r.shots ? r.shots[1] : r.aligned
  const compare = (name, entry) => {
    const local = typeof entry.url === 'number'
    const tag = r.shots ? entry.clock || '公开画面' : entry.same ? '同名条目' : '同类样图'
    const image = local
      ? picture(shot, '用户录像 · ' + entry.clock)
      : `<div data-external="${entry === r.df ? 'df' : 'mw'}" class="ref-loading"><span>点击「离线截图」看完整对照，或载入来源站图片。</span></div>`
    return `<figure class="card">${label(name, tag)}${image}<div class="ref-caption"><span>${esc(local ? '录像 ' + entry.clock : entry.name)}</span>${local ? '<span>原片截帧</span>' : url(entry.link, entry.publisher)}</div></figure>`
  }
  const local = `<figure class="card fresh">${label('随时随地搜打撤', '新版实机')}${picture(own, '随时随地搜打撤 · ' + (r.title || r.label))}<div class="ref-caption"><span>${esc(r.title || r.label)}</span><button class="link" data-do="current">改版前后 ${symbol('chevron')}</button></div></figure>`
  return '<div class="trio">' + compare('三角洲行动', r.df) + local + compare('现代战争', r.mw) + '</div>'
}
function sources(r) {
  if (!reference) return
  for (const node of document.querySelectorAll('[data-external]')) {
    const entry = r[node.dataset.external]
    node.innerHTML = '<span>正在加载来源站图片…</span>'
    const img = new Image()
    img.referrerPolicy = 'no-referrer'
    img.alt = entry.name
    const fail = () => {
      node.dataset.error = 'true'
      node.innerHTML = '<span>来源站暂时无法预览。可通过下方链接打开原页面。</span>'
    }
    const timer = setTimeout(fail, 12000)
    img.onload = () => {
      clearTimeout(timer)
      if (!node.isConnected) return
      if (img.naturalWidth < 200 || img.naturalHeight < 100) return fail()
      const box = document.createElement('button')
      box.className = 'pic'
      box.dataset.zoom = entry.url
      box.dataset.remote = 'true'
      box.title = '放大 ' + entry.name
      box.innerHTML = symbol('zoom')
      box.prepend(img)
      node.replaceWith(box)
    }
    img.onerror = () => {
      clearTimeout(timer)
      fail()
    }
    img.src = entry.url
  }
}
function games() {
  const r = selected()
  $('options').innerHTML =
    controls(external()) + url('./三款游戏武器美术对照.html#item/' + id, '上轮对照记录')
  $('games').innerHTML = preview(r)
  sources(r)
  notes(r.was, r.now, '上轮记录 · ' + r.focus)
  $('method').textContent =
    '中间为本作在武器库中翻面后的正侧实拍。两侧为同名条目或同类样图，开启预览后从来源站读取。'
}
function sceneView() {
  const r = selected()
  const linkView = r.df && sceneRef
  $('options').innerHTML = r.df
    ? controls(btn('ownscene', '改版前后', !linkView), btn('references', '三作对照', linkView)) +
      (linkView
        ? controls(external())
        : controls(btn('pair', '并排', !split), btn('slide', '滑动对比', split)))
    : '<div class="subtle">本次新增 · 单击图片放大</div>'
  const mode =
    r.key === 'online-narrow' ? '390 × 844' : r.key === 'online-studio' ? '1280 × 720' : '1600 × 900'
  $('scenes').innerHTML = linkView ? preview(r) : gallery(r.shots, r.label, [mode, mode], 16 / 9)
  if (linkView) sources(r)
  notes(r.was, r.now, '上轮记录', r.df ? '本次调整' : '如何查看')
  $('method').textContent = linkView
    ? '左侧为用户提供的 ' + r.df.name + '，截取于 ' + r.df.clock + '。右侧由来源站提供预览。'
    : r.df
      ? '两张截图来自同一操作路径。模型、灯光、手套和构图因版本而异。'
      : '本次构建的浏览器实拍。'
}
const pairOf = (chart, a, b) => chart.pairs.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a))
function overlay(canvas, map) {
  const width = 960
  const first = map.get(id),
    second = map.get(target)
  const a = silhouette(first, width).mask,
    b = silhouette(second, width).mask
  const height = Math.max(420, Math.ceil(Math.max(first.h, second.h) * width * 0.55) * 2)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d'),
    pixels = ctx.createImageData(width, height)
  for (let y = 0; y < height; y++) {
    const row = width * ((height + width) / 2 - 1 - y)
    for (let x = 0; x < width; x++) {
      const j = row + x
      const k = (y * width + x) * 4
      if (!a[j] && !b[j]) continue
      const rgb = a[j] ? (b[j] ? [221, 231, 232] : [241, 181, 120]) : [66, 224, 183]
      pixels.data[k] = rgb[0]
      pixels.data[k + 1] = rgb[1]
      pixels.data[k + 2] = rgb[2]
      pixels.data[k + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
}
function shape() {
  const a = byId(id),
    b = byId(target)
  const values = charts.map((chart) => pairOf(chart, id, target).iou)
  const options = (current, skip) =>
    items
      .filter((r) => r.id !== skip)
      .map(
        (r) =>
          `<option value="${r.id}" ${current === r.id ? 'selected' : ''}>${pad(r.n)} · ${esc(r.code)}</option>`,
      )
      .join('')
  $('options').innerHTML =
    `<div class="mates"><select id="first" aria-label="第一件">${options(id, target)}</select>×<select id="second" aria-label="第二件">${options(target, id)}</select></div>` +
    controls(btn('priorPair', '旧版最接近'), btn('nextPair', '新版最接近'))
  const legend = (color, title) => `<span><i class="key" style="--key:${color}"></i>${esc(title)}</span>`
  const tiles = values
    .map(
      (v, i) =>
        `<figure class="card ${i ? 'fresh' : ''}"><div class="card-caption"><b>${i ? '新版' : '改版前'} · 重合率</b><strong class="stat">${percent(v)}</strong></div><div class="paint-preview"><canvas id="mask-${i}" aria-label="${i ? '新版' : '改版前'}外形投影"></canvas></div></figure>`,
    )
    .join('')
  const header =
    '<div class="pair">' +
    tiles +
    '</div><div class="legend">' +
    legend('#f1b578', '仅 ' + a.code) +
    legend('#dde7e8', '两件重合') +
    legend('#42e0b7', '仅 ' + b.code) +
    '</div>'
  const nearest = charts[1].pairs
    .filter((p) => p.a === id || p.b === id)
    .slice(0, 4)
    .map((p) => (p.a === id ? p.b : p.a))
  $('shapes').innerHTML =
    header +
    '<div class="suggestion"><span class="subtle">新版中与 ' +
    esc(a.code) +
    ' 较接近的外观</span>' +
    nearest
      .map((v) => btn('vs-' + v, esc(byId(v).code) + ' · ' + percent(pairOf(charts[1], id, v).iou)))
      .join('') +
    '</div>'
  meshes().forEach((map, i) => overlay($('mask-' + i), map))
  const flagged = (id === 1 && target === 21) || (id === 21 && target === 1)
  if (flagged)
    notes(
      '旧版两件的侧面剪影完全重合。各有 1,306 个三角面，其中 1,276 个面的归一化顶点坐标相同。',
      '两件已分别绘制。新版的相同坐标三角面为零，侧面剪影重合率变为 ' + percent(values[1]) + '。',
      '第 02 件与第 22 件',
      '本次复核',
    )
  else
    notes(
      null,
      '两版都保留各自的高宽比，按等宽居中投影。重合率为两个剪影相交的面积除以合并后的总面积。颜色、光照和名称均不参与计算。',
      '',
      '如何阅读',
    )
  $('method').textContent =
    '只比较本作库内 28 件外观的 378 对组合。数值描述投影面积，对美术质量、与其他游戏的相似度均不作评分。'
}
function render() {
  if (view !== 'model') linked?.hide()
  directory()
  mark()
  title()
  const panels = { photo: 'photos', games: 'games', model: 'turn', shape: 'shapes', scene: 'scenes' }
  for (const [key, element] of Object.entries(panels)) {
    $(element).hidden = key !== view
    if (key !== view && key !== 'model') $(element).replaceChildren()
  }
  const draw = { photo, model, games, shape, scene: sceneView }
  draw[view]()
  $('main').scrollTop = 0
  save()
  document.body.dataset.view = view
}

const large = $('light').querySelector('img'),
  padArea = $('light').querySelector('.large-shot')
let z = 1,
  x = 0,
  y = 0
function redraw() {
  const capX = padArea.clientWidth * (z - 1) * 0.5,
    capY = padArea.clientHeight * (z - 1) * 0.5
  x = Math.max(-capX, Math.min(x, capX))
  y = Math.max(-capY, Math.min(y, capY))
  large.style.transform = `translate(${x}px,${y}px) scale(${z})`
}
function zoom(f, mx, my) {
  const old = z
  z = Math.max(1, Math.min(6, z * f))
  const b = padArea.getBoundingClientRect()
  const k = z / old
  const ax = mx == null ? 0 : mx - b.x - b.width * 0.5,
    ay = my == null ? 0 : my - b.y - b.height * 0.5
  x = ax + (x - ax) * k
  y = ay + (y - ay) * k
  redraw()
}
function fit() {
  x = y = 0
  z = 1
  redraw()
}
gestures(padArea, {
  pan(dx, dy) {
    x += dx
    y += dy
    redraw()
  },
  zoom,
  reset: fit,
})
const stills = stillsDialog($('light'), fit)
const viewFilm = filmDialog($('film'))
const viewMotion = motionDialog(
  $('motion'),
  items.filter((item) => item.hands),
)
function lightbox(el) {
  stills.photo(el.querySelector('img'))
}
function info() {
  $('notes').innerHTML = `<h2>两版《随时随地搜打撤》</h2>
 <p>本次包含 24 件主装备和 4 件副装备。展台图来自两版离线游戏的武器库，第一人称来自试用场。武器库按 F 翻面，按 R 复位，按 V 切换全屏。检视动画在按下 I 后约 0.8 秒抓取。特殊类与近战类未列入本批。</p>
 <p>改版前的外观来自 Quaternius 的 <a target="_blank" rel="noopener noreferrer" href="https://quaternius.itch.io/50-lowpoly-guns">CC0 素材包</a>。新版由项目内的三维绘制工具生成。模型归档的三角面合计从 ${number(charts[0].total)} 变为 ${number(charts[1].total)}。面数只能说明绘制量。</p>
 <h2>如何看图</h2><p>实机前后显示游戏里的材质。联动转台读取两版网格，忽略涂装，拼接成相同宽度、同一光照的两个视图。用方向键切换条目。在图像上滚动缩放，双击复位。</p>
 <p>轮廓检查以 320 × 320 栅格统计投影。为方便放大，图示按 960 像素宽度另绘一次。相同坐标三角面按归档的三个顶点整数坐标比较，忽略顶点顺序和颜色。两项数据只用于库内检查。</p>
 <h2>两款游戏的参考画面</h2>
 <p>《三角洲行动》的场景来自用户提供的 4 段录像。其他公开图片沿用<a href="./三款游戏武器美术对照.html" target="_blank" rel="noopener">上轮参考记录</a>，每张图旁保留来源站链接。同名以游戏页面的条目名为准。同类样图只用于比较配色、明暗和构图。</p>
 <p>开启外部预览后，浏览器会从相应来源站请求图片。离线仍可查看两版本作实机、三维转台、投影和录像帧。保留同目录下的「实机截图」文件夹，点「离线截图」可逐页翻看带来源的完整对照。参考图未打包进游戏。名称沿用游戏内条目，不用于实物辨认。</p>
 <h2>约 50 秒实机录像</h2><p>点顶部播放图标可分段观看。画面和游戏内音轨来自本机离线版，脚本在独立浏览器中操作。为便于看清点击位置，光标按录制时的坐标补绘。</p>
 <h2>检视动作对照</h2><p>在「实机前后」点「检视动作」。24 段各 5 秒，左旧右新，按下 I 的时刻都对齐到片段的 0.4 秒。两次运行的呼吸、光照、后台调度会有微小时间差。画面各为 1248 × 702，按时间戳选取最接近的游戏帧，以 60 帧每秒合成，无声。方向键逐帧查看，切换款式时保持检视进度。</p>
 <h2>构建记录</h2>
 ${facts.map((f, i) => `<p>${i ? '新版' : '旧版'}离线包 ${mb(f.bytes)} MiB　·　模型归档 ${mb(f.archive)} MiB<code>SHA-256　${f.hash}</code></p>`).join('')}
 `
  $('about').showModal()
}
function choose(pair) {
  id = pair.a
  target = pair.b
  $('query').value = ''
  render()
}
const actions = {
  directory: () => drawer(!document.body.classList.contains('nav-open')),
  'close-nav': () => drawer(false),
  close: () => document.querySelector('dialog[open]')?.close(),
  small: () => zoom(0.8),
  fit,
  large: () => zoom(1.25),
  info,
  film: viewFilm,
  motion: () => viewMotion(selected()),
  stills() {
    const entries = sceneMode() ? examples.filter((r) => r.df) : items
    stills.collection(entries, selected())
  },
  'prev-still': stills.prev,
  'next-still': stills.next,
  prev: () => step(-1),
  next: () => step(1),
  pair() {
    split = false
    render()
  },
  slide() {
    split = true
    render()
  },
  desk() {
    kind = 'desk'
    render()
  },
  hands() {
    kind = 'hands'
    render()
  },
  refs() {
    reference = !reference
    render()
  },
  ownscene() {
    sceneRef = false
    render()
  },
  references() {
    sceneRef = true
    render()
  },
  current() {
    if (sceneMode()) {
      sceneRef = false
      render()
    } else {
      kind = 'desk'
      switchTab('photo')
    }
  },
  priorPair: () => choose(charts[0].pairs[0]),
  nextPair: () => choose(charts[1].pairs[0]),
}
document.addEventListener('click', (e) => {
  const targetNode = e.target.closest('button')
  if (!targetNode) return
  const { pick: p, tab, zoom, do: key } = targetNode.dataset
  if (p != null) pick(+p)
  else if (zoom != null) lightbox(targetNode)
  else if (tab) switchTab(tab)
  else if (key?.startsWith('vs-')) {
    target = +key.slice(3)
    render()
  } else if (actions[key]) actions[key]()
  else if (view === 'model') linked?.action(key)
})
document.addEventListener('input', (e) => {
  if (e.target.type === 'range') e.target.parentNode.style.setProperty('--cut', e.target.value + '%')
  if (e.target.id === 'query') directory()
})
document.addEventListener('change', (e) => {
  if (e.target.id === 'first') pick(+e.target.value)
  if (e.target.id === 'second') {
    target = +e.target.value
    render()
  }
})
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.altKey || e.ctrlKey || document.querySelector('dialog[open]')) return
  if (e.key === 'Escape') drawer(false)
  if (e.target.matches('input,select')) {
    if (e.target.id === 'query' && e.key === 'Enter' && visible().length) pick(visible()[0].id)
    return
  }
  if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
    e.preventDefault()
    step(['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1)
  }
  if (view === 'model' && e.key.toLowerCase() === 'r') linked?.action('reset')
})
window.addEventListener('hashchange', () => {
  navigate()
  render()
})
window.addEventListener('resize', () => {
  if (innerWidth > 1030) drawer(false)
})
navigate()
render()
