import { makeTable } from './turntable.js'
const $ = (id) => document.getElementById(id)
const content = JSON.parse($('content').textContent)
$('content').remove()
const { rows, footage, stats, sources, audit } = content
const family = ['步枪', '冲锋枪', '狙击步枪', '射手步枪', '霰弹枪', '机枪', '', '副武器']
const families = [0, 1, 2, 3, 4, 5, 7]
const groupLabels = ['同类样图', '一边同名', '两边同名']
const titles = ['三角洲行动', '随时随地搜打撤', '现代战争']
const ids = ['df', 'home', 'mw']
const pad = (a) => String(a).padStart(2, '0')
const number = (n) => n.toLocaleString('zh-CN')
const icon = (key) => `<svg aria-hidden="true"><use href="#i-${key}"/></svg>`
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
const link = (text, href) =>
  `<a class="source-link" href="${escape(href)}" target="_blank" rel="noopener noreferrer">${escape(text)} ${icon('open')}</a>`
const btn = (key, desc, symbol = '', label = '', extra = '') =>
  `<button data-go="${key}" title="${escape(desc)}" aria-label="${escape(desc)}" class="${label ? 'text-btn' : 'square'}" ${extra}>${symbol ? icon(symbol) : ''}${escape(label)}</button>`
const chip = (key, label, selected) => `<button data-go="${key}" aria-pressed="${selected}">${label}</button>`
const visibility = (id, show) => {
  $(id).hidden = !show
}
const canvas = document.createElement('canvas')
canvas.setAttribute('aria-label', '随时随地搜打撤原有游戏模型。拖动旋转，滚轮缩放，双击复位。')
canvas.id = 'model'
let table = null,
  downgraded = false,
  raw = false,
  mode = 'item',
  item = rows[0],
  scene = footage[0],
  subset = 'all'
let filter = 'all',
  q = '',
  familyFilter = 'all',
  magnified = -1,
  stacked = true
const isScene = () => mode === 'scene'
const modelOn = () => !isScene() && mode !== 'index' && !downgraded && !raw
const selected = () => (isScene() ? scene : item)
const match = (r, f) =>
  f === 'all' ||
  (f === 'both' && r.count === 2) ||
  (f === 'one' && r.count === 1) ||
  (f === 'sample' && r.count === 0) ||
  (f === 'shape' && r.focus === '轮廓')
const ordered = () => (isScene() ? footage : rows.filter((r) => match(r, subset)))
const addr = () =>
  mode === 'mesh'
    ? 'mesh'
    : mode === 'index'
      ? 'index/' + filter
      : isScene()
        ? 'scene/' + scene.key
        : 'item/' + item.id + (subset !== 'all' ? '/' + subset : '')
const setHash = (to, replace = false) => {
  if (location.hash === '#' + to) return
  try {
    history[replace ? 'replaceState' : 'pushState'](null, '', '#' + to)
  } catch {
    location.hash = to
  }
}
function route() {
  const [tab, key, scope] = location.hash.slice(1).split('/')
  if (tab === 'mesh') mode = 'mesh'
  else if (tab === 'index') {
    mode = 'index'
    if (['all', 'both', 'one', 'sample', 'shape'].includes(key)) filter = key
  } else if (tab === 'scene') {
    mode = tab
    scene = footage.find((s) => s.key === key) || footage[0]
  } else {
    mode = 'item'
    item = rows.find((r) => String(r.id) === key) || rows[0]
    subset = match(item, scope) ? scope : 'all'
  }
  render()
}
function go(tab, id, keep = false) {
  if (tab === 'item' && id != null) {
    item = rows.find((r) => r.id === Number(id)) || rows[0]
    if (!keep || !match(item, subset)) subset = 'all'
  }
  if (tab === 'scene' && id) scene = footage.find((s) => s.key === id) || footage[0]
  mode = tab
  setHash(addr())
  render()
  if (!$('zoom').open) window.scrollTo({ top: 0, behavior: 'instant' })
}
function move(n) {
  const list = ordered()
  const i = list.indexOf(selected())
  const x = list[(i + n + list.length) % list.length]
  if (isScene()) scene = x
  else item = x
  setHash(addr(), true)
  render()
}
function stepButtons() {
  const list = ordered()
  const idx = list.indexOf(selected())
  return `<div class="step">${btn('prev', '上一项　←', 'left')}<span><b>${pad(idx + 1)}</b> / ${pad(list.length)}</span>${btn('next', '下一项　→', 'right')}</div>`
}
function heading() {
  const r = selected()
  const view = isScene()
  const coverage = view ? '实机画面与官方公开图' : groupLabels[r.count]
  $('titlebar').innerHTML = `<div class="head-summary">
 <div class="kicker">${view ? '场景对照　/　不同机位' : '模型对照　/　' + family[r.group] + '　·　目录 ' + pad(r.order)}</div>
 <div class="heading"><h1>${view ? r.name : escape(r.code)}</h1><span class="pill ${!view && r.count === 0 ? 'sample' : ''}">${coverage}</span></div></div>
 <div class="move">${
   view
     ? ''
     : `<label class="range"><select aria-label="对照范围" id="range">
 ${[
   ['all', '全部 28 件'],
   ['both', '两边同名 7 件'],
   ['one', '一边同名 10 件'],
   ['sample', '同类样图 11 件'],
   ['shape', '先看轮廓问题'],
 ]
   .map(([k, label]) => `<option value="${k}" ${subset === k ? 'selected' : ''}>${label}</option>`)
   .join('')}</select></label>`
 }${stepButtons()}</div>`
  $('rail').innerHTML = view
    ? footage.map((s, i) => chip('scene/' + s.key, `<em>${pad(i + 1)}</em>${s.name}`, s === scene)).join('')
    : families.map((g) => chip('group/' + g, family[g], item.group === g)).join('')
  if ($('range'))
    $('range').addEventListener('change', (e) => {
      subset = e.target.value
      if (!match(item, subset)) item = ordered()[0]
      setHash(addr())
      render()
    })
  const active = $('rail').querySelector('[aria-pressed=true]')
  if (active)
    $('rail').scrollLeft =
      active.offsetLeft - $('rail').offsetLeft - ($('rail').clientWidth - active.clientWidth) / 2
  document.title = (view ? r.name : r.code) + ' · 三款游戏武器美术对照'
}
function info(i) {
  const r = selected()
  const actual = i === 1
  const v = isScene()
  const source = actual ? {} : r[ids[i]]
  const realtime = actual && modelOn()
  const badge = actual
    ? realtime
      ? '实时 3D'
      : '实机截图'
    : v
      ? i === 0
        ? '原片截帧'
        : source.publisher === 'Activision'
          ? '官方画面'
          : '游戏截图'
      : source.same
        ? '游戏同名'
        : '同类样图'
  const pub = actual ? (v ? '本作实机' : realtime ? '本作原模型' : '武器库全屏检视') : source.publisher
  const name = actual ? (v ? r.local : r.code) : v && i === 0 ? '原片 ' + source.clock : source.name
  const url = actual ? r.shot : source.url
  const title = escape(titles[i]) + (i === 2 ? '<small>COD · 2019</small>' : '')
  const origin = source.link ? link(pub, source.link) : `<span class="origin">${escape(pub)}</span>`
  return { ...source, pub, url, title, name, badge, origin, realtime, actual, sample: badge === '同类样图' }
}
function picture(d, i) {
  return `<img alt="${escape(titles[i] + ' · ' + d.name + ' · ' + d.badge)}" decoding="async" referrerpolicy="no-referrer" draggable="false" ${d.url.startsWith('data:') ? '' : 'class="pending" data-web="1"'} src="${escape(d.url)}">`
}
function tools() {
  return `<div class="table-controls">
 ${btn('reset', '复位到同向侧视', 'reset', '侧视')}
 ${btn('spin', '切换自动旋转', 'turn', '自转', 'aria-pressed="false"')}
 ${btn('clay', '切换中性灰模', 'die', '灰模', 'aria-pressed="false"')}
 ${btn('raw', '查看游戏原始截图', 'pic', '实机图')}</div>`
}
function reflect(state) {
  for (const btn of document.querySelectorAll('[data-go="spin"],[data-go="clay"]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.go === 'spin' ? state.spin : state.clay))
  }
}
function renderCard(i) {
  const card = $(['left', 'center', 'right'][i])
  const d = info(i)
  const full = d.realtime
  const media = full
    ? '<div id="port" class="port"></div>'
    : `<button class="preview" data-go="zoom/${i}" aria-label="放大${titles[i]}画面">${picture(d, i)}<span class="glass">${icon('big')}</span></button>`
  card.innerHTML = `<div class="card-top">
 <h2>${d.title}</h2><span class="flag ${d.sample ? 'muted' : ''}">${d.badge}</span></div>
 <div class="screen">${media}${full ? btn('zoom/1', '放大本作三维模型', 'big') : ''}</div>
 <div class="caption">${
   full
     ? tools()
     : `<strong>${escape(d.name)}</strong>
 ${d.actual && !isScene() && !downgraded ? btn('raw', '回到实时模型', 'die', '返回 3D') : d.origin}`
 }</div>`
}
function tableError() {
  downgraded = true
  table?.show(false)
  renderCard(1)
  updateTip()
  if ($('zoom').open && magnified === 1) openZoom(1)
}
function attachModel() {
  const on = modelOn()
  if (!on) {
    table?.show(false)
    return
  }
  const parent = $('zoom').open && magnified === 1 ? $('zpane') : $('port')
  if (!parent) return
  if (canvas.parentElement !== parent) parent.appendChild(canvas)
  try {
    table ??= makeTable(canvas, content.archive, reflect, tableError)
    table.select(item.id)
    table.show(true)
    reflect(table.props())
  } catch (e) {
    console.warn('3D view unavailable', e.message)
    tableError()
  }
}
function updateTip() {
  const detail = isScene()
    ? '左图来自你的录像，右图保留公开来源。三图的机位、光照与拍摄时刻不同。'
    : downgraded
      ? '此浏览器暂时无法显示 WebGL 2，中央使用本作原始截图。'
      : raw
        ? '中央为本作全屏实机原图，保留原朝向。点击「返回 3D」以同向观察。'
        : '中间可拖动旋转、滚轮缩放。双击复位，点图可放大。'
  const extra = isScene()
    ? scene.clip + '　·　' + scene.clock
    : item.count === 2
      ? '同名只指游戏显示名，画面比例各自独立。'
      : '标有「同类样图」的画面仅用于比较美术风格。'
  $('how').innerHTML = `<span>${detail}</span><span>${escape(extra)}</span>`
}
function reviewText() {
  const r = selected()
  $('note').innerHTML = `<div class="analysis">
 <div class="tag">${escape(r.focus)} <i></i> 观察</div>
 <h3>${escape(r.headline)}</h3><p>${escape(r.notes)}</p></div>
 <div class="todo"><div class="tag">本作建议</div><p>${escape(r.next)}</p>
 ${isScene() ? `<span class="measure">场景对照　·　${pad(footage.indexOf(r) + 1)} / 04</span>` : `<span class="measure">本作归档底模　<b>${number(r.tris)}</b> 三角面 ${audit.ids.includes(r.id) ? '<button data-tab="mesh">查看重复情况 ›</button>' : ''}</span>`}</div>`
  if (isScene()) {
    $('nearby').innerHTML =
      `<div class="caption-row">录像与参考图 <button data-go="about">查看对照说明 ${icon('right')}</button></div><div class="filmstrip">${footage.map((f, i) => `<button aria-pressed="${f === scene}" data-go="scene/${f.key}"><img src="${f.shot}" alt=""><span><b>${f.name}</b><small>原片　${f.clock}</small></span></button>`).join('')}</div>`
  } else {
    const peers = subset === 'all' ? rows.filter((a) => a.group === item.group) : ordered()
    $('nearby').innerHTML =
      `<div class="caption-row">${subset === 'all' ? family[item.group] + '组' : '当前筛选'}　/　${peers.length} 件<button data-tab="index">全部 28 件 ${icon('right')}</button></div>
 <div class="strip">${peers.map((o) => `<button aria-pressed="${o === item}" data-go="peer/${o.id}"><span class="order">${pad(o.order)}</span><img src="${o.icon}" alt=""><span class="peer-title"><b>${escape(o.code)}</b><small>${groupLabels[o.count]}</small></span></button>`).join('')}</div>`
    const strip = $('nearby').querySelector('.strip'),
      active = strip.querySelector('[aria-pressed=true]')
    if (active)
      strip.scrollLeft = active.offsetLeft - strip.offsetLeft - (strip.clientWidth - active.clientWidth) / 2
  }
}

function index() {
  document.title = '全部 28 件 · 三款游戏武器美术对照'
  $('filters').innerHTML = `<div class="facet">${[
    ['all', '全部 28'],
    ['both', '两边同名 7'],
    ['one', '一边同名 10'],
    ['sample', '同类样图 11'],
    ['shape', '轮廓问题'],
  ]
    .map(([key, label]) => chip('filter/' + key, label, filter === key))
    .join(
      '',
    )}</div><div class="facet">${chip('family/all', '所有分类', familyFilter === 'all')}${families.map((k) => chip('family/' + k, family[k], familyFilter === String(k))).join('')}</div>`
  const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/[\s-]/g, '')
  const subset = rows.filter(
    (r) =>
      match(r, filter) &&
      (familyFilter === 'all' || familyFilter === String(r.group)) &&
      norm(r.code + ' ' + r.subtitle + ' ' + family[r.group]).includes(norm(q)),
  )
  const header =
    filter === 'both'
      ? '两边同名'
      : filter === 'one'
        ? '一边同名'
        : filter === 'sample'
          ? '同类样图'
          : filter === 'shape'
            ? '轮廓复核'
            : '全部条目'
  $('board').classList.toggle('aligned-table', stacked)
  $('outcome').innerHTML =
    `<b>${subset.length} 件</b><span>从左到右为三角洲行动、本作、现代战争 2019。点击条目查看实时 3D 和评语。</span><div class="format">${chip('format/list', '三栏对齐', stacked)}${chip('format/cards', '双列图册', !stacked)}</div>`
  $('boardhead').innerHTML =
    `<div class="board-title"><div><small>随时随地搜打撤　 /　游戏美术复核</small><h2>三款游戏武器对照　<span>${header} · ${subset.length} 件</span></h2></div><span>仅对照游戏画面　 /　各图独立取景</span></div>
 <div class="guides"><span>本作目录</span><span>三角洲行动<small>游戏图鉴</small></span><span>随时随地搜打撤<small>本作 3D 侧视</small></span><span>现代战争<small>COD · 2019</small></span><span>优先复核</span></div>`
  $('boardfoot').innerHTML =
    `<span>参考图来自三角洲中文图鉴、SenseOS、Games Atlas。中列为本作模型同向渲染。</span><span>同名按游戏显示名记录。同类样图仅供美术参考。</span>`
  $('grid').innerHTML = subset.length
    ? subset
        .map(
          (r) => `<button class="grid-item" data-go="item/${r.id}" aria-label="对照 ${escape(r.code)}">
 <div class="grid-head"><span>${pad(r.order)}</span> <strong>${escape(r.code)}</strong> <em>${family[r.group]}</em><span class="pill ${r.count === 0 ? 'sample' : ''}">${groupLabels[r.count]}</span></div>
 <div class="pictures">${[r.df, { url: r.aligned, name: r.code }, r.mw]
   .map(
     (
       d,
       i,
     ) => `<span><span class="im"><img loading="${subset.length <= 11 ? 'eager' : 'lazy'}" decoding="async" src="${escape(d.url)}" alt="${titles[i]} · ${escape(d.name)}" ${i === 1 ? '' : 'class="pending" data-tile="1"'}></span>
 <span class="grid-label" title="${escape(d.name)}">${escape(i === 1 ? '本作 3D 侧视' : d.name)}${i !== 1 && !d.same ? ' · 样图' : ''}</span></span>`,
   )
   .join('')}</div>
 <div class="grid-note"><span>${escape(r.focus)}</span>${escape(r.headline)}${icon('right')}</div>
 </button>`,
        )
        .join('')
    : `<div class="empty">没有符合这些条件的条目。<button data-go="clear">清空筛选</button></div>`
}
function showMeshes() {
  document.title = '底模复核 · 随时随地搜打撤'
  const [left, right] = audit.ids.map((id) => rows.find((r) => r.id === id))
  const numberPair = pad(left.order) + ' / ' + pad(right.order)
  const fraction = (audit.fraction * 100).toFixed(1)
  $('mesh').innerHTML = `<div class="audit-head">
 <div><p class="kicker">随时随地搜打撤　/　底模复核　·　${numberPair}</p><h1>两件装备，共用多少造型？</h1>
 <p>把本作 ${audit.modelCount} 件底模两两对比，这一对在 ${audit.comparisons} 组中重合比例最高。</p></div>
 <div class="percent"><span>${fraction}<small>%</small></span>顶点坐标相同的三角面占比</div></div>
 <div class="audit-pair">${audit.views
   .map((v, i) => {
     const r = i ? right : left
     return `<div class="base-view">
 <div class="base-name"><span>${pad(r.order)}</span><strong>${escape(r.code)}</strong><span>${family[r.group]}</span>
 <button data-go="item/${r.id}">三作对照 ${icon('right')}</button></div>
 <div class="base-img"><span>本作配色</span><img src="${v.color}" alt="${r.code} 游戏内配色"></div>
 <div class="base-img"><span>中性灰模</span><img src="${v.clay}" alt="${r.code} 中性灰模"></div>
 </div>`
   })
   .join('')}</div>
 <div class="explain-pair"><div><div class="tag">实测结果</div><p>两件底模各有 <b>${number(audit.counts[0])}</b> 个三角面。其中 <b>${number(audit.overlap)}</b> 个三角面的三个顶点坐标完全相同。去掉配色后，两件的轮廓几乎重合。</p></div>
 <div><div class="tag">计算方法</div><p>只比较本作归档底模的 16 位归一化坐标，忽略材质、颜色、遮蔽和顶点排列。重合面数除以两者中较大的总面数。这个比例只描述本作内部的几何重复。</p></div></div>`
}
function render() {
  const all = mode === 'index'
  for (const b of $('views').querySelectorAll('button'))
    b.setAttribute('aria-pressed', String(mode === b.dataset.tab))
  visibility('index', all)
  visibility('mesh', mode === 'mesh')
  visibility('review', !all && mode !== 'mesh')
  document.body.classList.toggle('scenes', isScene())
  if (mode === 'mesh') {
    table?.show(false)
    showMeshes()
    return
  }
  if (all) {
    table?.show(false)
    index()
    return
  }
  heading()
  for (let i = 0; i < 3; i++) renderCard(i)
  updateTip()
  reviewText()
  if ($('zoom').open) openZoom(magnified)
  else attachModel()
  $('live').textContent = (isScene() ? scene.name : item.code) + '。' + selected().headline
}
let zoom = 1,
  tx = 0,
  ty = 0,
  pointer = null
function transform() {
  const img = $('zpane').querySelector('img')
  if (!img) return
  const sx = Math.max(0, (img.clientWidth * zoom - $('zpane').clientWidth) / 2)
  const sy = Math.max(0, (img.clientHeight * zoom - $('zpane').clientHeight) / 2)
  tx = Math.max(-sx, Math.min(sx, tx))
  ty = Math.max(-sy, Math.min(sy, ty))
  img.style.transform = `translate(${tx}px,${ty}px) scale(${zoom})`
  img.style.cursor = zoom > 1 ? 'grab' : 'zoom-in'
  if ($('scale')) $('scale').innerText = Math.round(zoom * 100) + '%'
}
function adjust(a) {
  zoom = Math.min(5, Math.max(1, a))
  transform()
}
function openZoom(i) {
  const diag = $('zoom')
  magnified = i
  if (!diag.open) diag.showModal()
  const d = info(i)
  $('ztitle').innerHTML = `<b>${escape(isScene() ? scene.name : item.code)}</b><span>${d.badge}</span>`
  $('switch').innerHTML = titles
    .map((s, k) => chip('zoom/' + k, escape(s) + (k === 2 ? ' <small>2019</small>' : ''), k === i))
    .join('')
  $('zpane').className = d.realtime ? 'rendered' : ids[i]
  $('zpane').innerHTML = d.realtime ? '' : picture(d, i)
  $('zsource').innerHTML = `<span>${escape(d.name)}</span>${d.origin}`
  $('zcontrols').innerHTML = d.realtime
    ? tools()
    : `<div class="picture-controls">${btn('minus', '缩小', 'minus')}<button data-go="fit" id="scale" title="还原大小">100%</button>${btn('plus', '放大', 'plus')}${i === 1 && !isScene() && !downgraded ? btn('raw', '回到实时模型', 'die', '返回 3D') : ''}</div>`
  $('zstep').innerHTML = stepButtons()
  tx = ty = 0
  pointer = null
  zoom = 1
  attachModel()
  if (!d.realtime) transform()
}
function zoomBack() {
  magnified = -1
  $('zpane').replaceChildren()
  if (mode === 'item') attachModel()
}
$('zoom').addEventListener('close', zoomBack)
$('zpane').addEventListener(
  'wheel',
  (e) => {
    if (info(magnified).realtime) return
    e.preventDefault()
    adjust(zoom * Math.exp(-e.deltaY * 0.002))
  },
  { passive: false },
)
$('zpane').addEventListener('pointerdown', (e) => {
  if (e.target.tagName !== 'IMG' || e.button !== 0) return
  e.preventDefault()
  if (zoom <= 1) {
    adjust(2)
    return
  }
  pointer = { x: e.clientX - tx, y: e.clientY - ty, sx: e.clientX, sy: e.clientY, id: e.pointerId }
  e.target.setPointerCapture(e.pointerId)
})
$('zpane').addEventListener('pointermove', (e) => {
  if (!pointer || pointer.id !== e.pointerId) return
  tx = e.clientX - pointer.x
  ty = e.clientY - pointer.y
  transform()
})
$('zpane').addEventListener('pointerup', (e) => {
  if (pointer && Math.hypot(e.clientX - pointer.sx, e.clientY - pointer.sy) < 4) adjust(1)
  pointer = null
})
$('zpane').addEventListener('pointercancel', () => {
  pointer = null
})
$('search').addEventListener('input', (e) => {
  q = e.target.value
  index()
})
function explanation() {
  $('description').innerHTML =
    `<header><h2 id="explain">怎样看这份对照</h2>${btn('close', '关闭', 'close')}</header>
 <div class="reader">
 <h3>先看大形，再看表面</h3>
 <p>建议先打开第 08、24、04 件的灰模看外轮廓与留空，再看第 01、15 件的受光与表面纹理。想看画面里的实际大小，请切到「游戏画面」。</p>
 <div class="picks">${[7, 23, 3, 0, 14].map((n) => `<button data-go="item/${n}">${pad(n + 1)}　${rows[n].code}</button>`).join('')}</div>
 <h3>28 件里，7 件在两边都同名</h3>
 <p>本作的七组主副武器每组四件。《三角洲行动》游戏图鉴中有 16 个显示名一致，《使命召唤》2019 年版《现代战争》中有 8 个。另有 10 件只在一边同名，11 件两边都用同类样图。</p>
 <p>去掉《三角洲行动》图鉴标题里的类别后，比较游戏显示名，保留字母、空格和连字符。譬如 M1911 与 1911 分开记录。AUG 在不同游戏里的目录分类也有区别。同名并不保证游戏造型、皮肤或版本一致。同类样图只比较画面表现。</p>
 <p>图鉴各自取景，未按实体尺寸校准。原图保留界面、标志、朝向与画幅。实时 3D 初始展示另一侧，由相机视角完成。灰模临时替换展示材质，预览不会改动存档。</p>
 <h3>素材与数据</h3>
 <p>本作截图取自当前《随时随地搜打撤》离线包。实时 3D 使用本作游戏库中的模型和材质。基础模型来自 Quaternius 的 CC0 低多边形素材包。本作的目录名称和底模独立配置，名称相同不能证明造型也相同。每件归档底模为 ${number(stats.min)} 至 ${number(stats.max)} 个三角面，中位数 ${number(stats.median)}。数字仅统计本地基础网格，不含额外展示层，也不代表其他游戏的制作规格。</p>
 <p>《三角洲行动》的四幅实机图取自你提供的录像。图鉴预览通过图源联网显示。MW 展台及近景留有公开出处，菜单、宣传图和实机画面的光照条件各不相同。</p>
 <ul>${footage.map((f) => `<li><button data-go="scene/${f.key}">${f.name}</button>　${f.clock}　${escape(f.clip)}</li>`).join('')}</ul>
 <div class="read-links">${link('项目素材说明', './CREDITS.md')}${link('三角洲中文图鉴', sources.df)}${link('SenseOS 英文图鉴', sources.en)}${link('Games Atlas · MW 2019', sources.mw)}${link('Activision 美术制作资料', sources.graphics)}
 ${footage.map((f) => link(f.mw.publisher + ' · ' + f.name, f.mw.link)).join('')}</div>
 <p>第三方图像和商标归各权利人。此页仅供美术评审，公开图片从来源网站加载，无法加载时可直接打开来源。本作模型、截图、录像截帧和评语可离线浏览。</p>
 <p class="hash">gallery.bin　SHA-256　${stats.hash}</p>
 <p>左右键切换条目，数字 1、2、3 放大对应画面，Esc 关闭。</p>
 </div>`
  $('about').showModal()
}
function action(key) {
  const [type, param] = key.split('/')
  if ($('about').open && type !== 'about') $('about').close()
  switch (type) {
    case 'about':
      explanation()
      break
    case 'close':
      if ($('zoom').open) $('zoom').close()
      break
    case 'prev':
      move(-1)
      break
    case 'next':
      move(1)
      break
    case 'scene':
      go('scene', param)
      break
    case 'item':
      go('item', param)
      break
    case 'peer':
      go('item', param, true)
      break
    case 'group':
      go('item', rows.find((r) => r.group === Number(param)).id)
      break
    case 'zoom':
      openZoom(Number(param))
      break
    case 'raw':
      raw = !raw
      render()
      break
    case 'clay':
      table?.flat()
      break
    case 'reset':
      table?.reset()
      break
    case 'spin':
      table?.spin()
      break
    case 'plus':
      adjust(zoom + 0.5)
      break
    case 'minus':
      adjust(zoom - 0.5)
      break
    case 'fit':
      adjust(1)
      break
    case 'filter':
      filter = param
      index()
      setHash('index/' + filter, true)
      break
    case 'format':
      stacked = param === 'list'
      index()
      break
    case 'family':
      familyFilter = param
      index()
      break
    case 'clear':
      $('search').value = q = ''
      familyFilter = filter = 'all'
      index()
      break
    case 'retry':
      render()
      break
  }
}
document.addEventListener('click', (ev) => {
  const button = ev.target.closest('[data-tab],[data-go]')
  if (!button) return
  ev.preventDefault()
  if (button.dataset.tab) go(button.dataset.tab)
  else action(button.dataset.go)
})
document.addEventListener('keydown', (e) => {
  if (
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.isComposing ||
    /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) ||
    $('about').open ||
    mode === 'index' ||
    mode === 'mesh'
  )
    return
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    move(e.key === 'ArrowLeft' ? -1 : 1)
  } else if (/^[1-3]$/.test(e.key)) openZoom(Number(e.key) - 1)
})
window.addEventListener('hashchange', () => {
  if ($('zoom').open) $('zoom').close()
  if ($('about').open) $('about').close()
  route()
})
document.addEventListener(
  'load',
  (e) => {
    if (e.target.tagName === 'IMG') e.target.classList.remove('pending')
  },
  true,
)
document.addEventListener(
  'error',
  (e) => {
    const el = e.target
    if (el.tagName !== 'IMG' || !el.isConnected) return
    if (el.dataset.tile) {
      el.parentNode.innerHTML = '<span class="unavailable">需要联网查看</span>'
      return
    }
    if (!el.dataset.web) return
    const p = el.closest('.screen,#zpane')
    if (!p) return
    const d = info(p.id === 'zpane' ? magnified : p.closest('#left') ? 0 : 2)
    const print = isScene()
      ? '场景-' + pad(footage.indexOf(scene) + 1) + '-' + scene.name
      : ['03-同类样图十一件', '02-一边同名十件', '01-两边同名七件'][item.count]
    p.innerHTML = `<div class="error"><b>在线预览暂不可用</b><div>${link('打开图源', d.link)}　${link('本地对照图', './实机截图/三作美术复核/' + print + '.jpg')}</div><button data-go="retry">重新加载</button></div>`
  },
  true,
)
let reconnect
window.addEventListener('online', () => {
  clearTimeout(reconnect)
  // A renderer can receive "online" before queued image failures from the
  // previous offline context. Allow those failures to settle, then refresh.
  reconnect = setTimeout(() => {
    if (document.querySelector('.error,.unavailable,.pending')) render()
  }, 260)
})
route()
