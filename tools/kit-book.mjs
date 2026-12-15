// Build the offline catalogue directly from the same item definitions, quote
// functions, plan codec and inventory artwork as the game's warehouse.
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { personal } from '../src/cargo.js'
import { gradeColors, parts } from '../src/kitCatalog.js'
import { buyQuote } from '../src/exchange.js'

const fresh = { runs: 0 }
const space = personal({ bag: [] })
  .slice(0, 3)
  .reduce((a, g) => a + g.rows * g.cols, 0)
const quotes = Object.fromEntries(Object.keys(parts).map((id) => [id, buyQuote(fresh, id)?.cost ?? null]))
const root = fileURLToPath(new URL('../', import.meta.url))

function page(prices, space) {
  const $ = (id) => document.getElementById(id)
  const num = (n) => n.toLocaleString('en-US')
  const money = (n) => (n == null ? '暂无报价' : '◈ ' + num(n))
  const html = (a, fn) => a.map(fn).join('')
  const names = ['普通', '优良', '精良', '稀有', '珍贵', '典藏']
  const colors = grades
  const all = kitSlots.flatMap((k) => Object.values(parts).filter((p) => p.k === k))
  const starter = gearOf({ gear: { weapon: 1 } })
  const plan = { gear: { ...starter } }
  let tab = 'all',
    category = '',
    rank = '',
    sort = 'default',
    only = false
  const groups = {
    all: kitSlots,
    arms: kitSlots.slice(0, 2),
    addons: accessorySlots,
    wear: bodySlots,
  }
  const namesGroup = { all: '全部', arms: '枪械', addons: '配件', wear: '护具' }
  const selected = (p) => plan.gear[p.k] === p.t
  const dims = (p) => p.spec[6] + ' × ' + p.spec[7]
  const art = (p) => kitArt(p.k, p.t)
  const compare = {
    default: (a, b) => a.t - b.t || kitSlots.indexOf(a.k) - kitSlots.indexOf(b.k),
    asc: (a, b) => (prices[a.id] ?? Infinity) - (prices[b.id] ?? Infinity),
    desc: (a, b) => (prices[b.id] || 0) - (prices[a.id] || 0),
    rare: (a, b) => b.spec[3] - a.spec[3],
    area: (a, b) => a.spec[2] - b.spec[2],
  }
  const message = (s) => {
    $('status').textContent = s
  }
  let timer
  function notify(text) {
    clearTimeout(timer)
    $('toast').textContent = text
    $('toast').hidden = false
    timer = setTimeout(() => {
      $('toast').hidden = true
    }, 2300)
  }
  function updateSlot(k, t) {
    if (accessorySlots.includes(k) && !plan.gear.weapon && t) {
      notify('当前组合没有主武器，配件栏不可选。')
      return
    }
    if (accessorySlots.includes(k) && t && !compatible(plan.gear.weapon, k, t)) {
      notify('当前型号未开放这件配件。')
      return
    }
    if (k === 'weapon') {
      const removed = accessorySlots.filter(
        (slot) => plan.gear[slot] && !compatible(t, slot, plan.gear[slot]),
      )
      for (const slot of removed) plan.gear[slot] = 0
      if (removed.length) notify('已移除 ' + removed.length + ' 件不适配的物品。')
    }
    plan.gear[k] = t
    refresh()
  }
  $('groups').innerHTML = html(
    Object.keys(groups),
    (g) =>
      `<button data-group="${g}">${namesGroup[g]}<small>${all.filter((p) => groups[g].includes(p.k)).length}</small></button>`,
  )
  $('rarity').innerHTML =
    '<option value="">全部品质</option>' +
    html(names, (name, i) => `<option value="${i}">${colors[i]} · ${name}</option>`)
  $('totalItems').textContent = all.length
  const visible = (p) =>
    !plan.gear.weapon || !accessorySlots.includes(p.k) || compatible(plan.gear.weapon, p.k, p.t)
  const shownSlots = () => [...groups.arms, ...bodySlots, ...slotsFor(plan.gear.weapon)]
  function slots() {
    const available = groups[tab].filter(
      (k) => !plan.gear.weapon || !accessorySlots.includes(k) || compatible(plan.gear.weapon, k, 1),
    )
    if (!available.includes(category)) category = ''
    for (const b of document.querySelectorAll('[data-group]')) {
      const allowed = groups[b.dataset.group]
      b.querySelector('small').textContent = all.filter((p) => allowed.includes(p.k) && visible(p)).length
    }
    $('category').innerHTML =
      '<option value="">全部类别</option>' +
      html(available, (k) => `<option value="${k}">${labels[k]}</option>`)
    $('category').value = category
    document
      .querySelectorAll('[data-group]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.group === tab))
  }
  function card(p) {
    const n = p.spec[3],
      state = selected(p)
    const title = labels[p.k] + ' · ' + names[n] + ' · ' + p.name + ' · ' + details(p.k, p.t)
    return `<button type="button" class="card r${n}" aria-pressed="${state}" data-id="${p.id}" title="${title}">
   <span class="kind"><b><i></i>${names[n]}</b><em>${labels[p.k]}</em></span>
   <span class="art">${art(p)}</span>
   <span class="text"><strong>${p.name}</strong><small>${details(p.k, p.t)}</small></span>
   <span class="dimensions">${dims(p)}</span><b class="gold">${money(prices[p.id])}</b>
   <span class="tag" aria-hidden="true">✓</span></button>`
  }
  const normalizedLabel = s => s.normalize('NFKC').toLowerCase().replace(/[\s·‐‑—_-]+/g,'')
  function catalogue(reset = false) {
    const term = $('query').value.trim().toLowerCase()
    const modelTerm = normalizedLabel(term)
    const filtered = all.filter(
      (p) =>
        groups[tab].includes(p.k) &&
        visible(p) &&
        (!category || p.k === category) &&
        (rank === '' || p.spec[3] === Number(rank)) &&
        (!only || selected(p)) &&
        (!term || (modelTerm && ['weapon','sidearm'].includes(p.k) && normalizedLabel(p.name).includes(modelTerm)) || (accessorySlots.includes(p.k)&&attachmentMatches(p,term)) || [p.name, labels[p.k], names[p.spec[3]]].join(' ').toLowerCase().includes(term)),
    )
    filtered.sort(compare[sort])
    $('catalogue').innerHTML = filtered.length
      ? html(filtered, card)
      : `<div class="empty"><strong>${only ? '没有符合条件的已选物资' : '没有符合条件的物资'}</strong><button id="reset">清除筛选</button></div>`
    $('match').textContent = filtered.length + ' 件'
    $('only').setAttribute('aria-pressed', only)
    if (reset) $('catalogue').scrollTop = 0
  }
  function renderPlan() {
    const { gear } = plan
    const rows = all.filter(selected)
    const estimate = rows.every((p) => prices[p.id] != null)
      ? rows.reduce((s, p) => s + prices[p.id], 0)
      : null
    const missing = rows.filter((p) => p.t !== starter[p.k])
    const supplement = missing.every((p) => prices[p.id] != null)
      ? missing.reduce((n, p) => n + prices[p.id], 0)
      : null
    $('missing').textContent = money(supplement)
    const used = rows.reduce((s, p) => s + p.spec[2], 0)
    const value = kitValue(gear)
    $('receipts').textContent = money(value)
    $('pieces').textContent = rows.length + ' / ' + shownSlots().length
    $('clear').disabled = !rows.length
    $('slots').innerHTML = html(shownSlots(), (k) => {
      const p = parts[gearId(k, gear[k])]
      return `<div class="slot ${p ? 'r' + p.spec[3] : 'vacant'}">
       <button type="button" data-focus="${k}" title="筛选${labels[k]}">
       <span class="title">${labels[k]}</span><span class="tiny">${p ? art(p) : '＋'}</span>
       <strong>${p ? p.name : '选择物资'}</strong><b class="gold">${p ? money(prices[p.id]) : '—'}</b></button>
       ${p ? `<button class="del" aria-label="移除${p.name}" data-clear="${k}">×</button>` : '<span class="del">›</span>'}
       </div>`
    })
    $('metrics').innerHTML = html(
      [
        ['装备护甲', armorBonus(gear, {})],
        ['随身格数', space + extraSlots(gear)],
        ['弹匣容量', magSize(gear)],
        ['仓库占格', used],
      ],
      ([label, n]) => `<div><small>${label}</small><b>${n}</b></div>`,
    )
    $('amount').textContent = money(estimate)
    $('code').value = encodeKit(plan)
    $('mobileCost').textContent = money(estimate)
    $('mobileCount').textContent = rows.length + ' 件'
    message('')
  }
  function resetFilter(type = 'all', k = '') {
    tab = type
    category = k
    rank = ''
    only = false
    sort = 'default'
    $('order').value = sort
    $('rarity').value = ''
    $('query').value = ''
    slots()
    catalogue(true)
  }
  function refresh() {
    renderPlan()
    slots()
    catalogue()
  }
  $('groups').onclick = (e) => {
    const b = e.target.closest('[data-group]')
    if (!b) return
    tab = b.dataset.group
    category = ''
    slots()
    catalogue(true)
  }
  $('rarity').onchange = (e) => {
    rank = e.target.value
    catalogue(true)
  }
  $('category').onchange = (e) => {
    category = e.target.value
    catalogue(true)
  }
  $('query').oninput = () => catalogue(true)
  $('order').onchange = (e) => {
    sort = e.target.value
    catalogue(true)
  }
  $('only').onclick = () => {
    only = !only
    catalogue(true)
  }
  $('clearFilter').onclick = () => resetFilter()
  $('catalogue').onclick = (e) => {
    if (e.target.id === 'reset') {
      resetFilter()
      return
    }
    const btn = e.target.closest('[data-id]')
    if (!btn) return
    const p = parts[btn.dataset.id]
    updateSlot(p.k, selected(p) ? 0 : p.t)
  }
  $('slots').onclick = (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const { clear, focus } = b.dataset
    if (clear) {
      updateSlot(clear, 0)
      return
    }
    if (focus) {
      resetFilter('all', focus)
      if (matchMedia('(max-width:900px)').matches) $('browse').scrollIntoView()
    }
  }
  $('clear').onclick = () => {
    plan.gear = gearOf({})
    refresh()
  }
  $('copy').onclick = async () => {
    const code = encodeKit(plan)
    $('code').value = code
    try {
      await navigator.clipboard.writeText(code)
      message('已复制')
    } catch {
      $('code').focus()
      $('code').select()
      message('已选中，请复制')
    }
  }
  $('open').onclick = () => {
    const next = decodeKit($('code').value)
    if (!next) {
      message('方案码无效')
      $('code').select()
      return
    }
    plan.gear = gearOf(next)
    resetFilter()
    renderPlan()
    message('已载入')
  }
  $('code').onfocus = (e) => e.target.select()
  $('code').oninput = () => message('')
  $('code').onkeydown = (e) => {
    if (e.key === 'Enter') $('open').click()
  }
  $('sheet').onclick = () => $('basket').scrollIntoView()
  slots()
  catalogue()
  renderPlan()
}

const bundle = await build({
  stdin: {
    contents: `
    import {kitArt} from './src/kitArt.js'
    import {attachmentMatches} from './src/fitting/attachmentIndex.js'
    import {gearId, gearOf, kitSlots, kitValue, parts, labels, details, grades, accessorySlots, bodySlots, compatible, slotsFor, armorBonus, extraSlots, magSize} from './src/kitCatalog.js'
    import {encodeKit, decodeKit} from './src/kit.js'
    (${page.toString()})(${JSON.stringify(quotes)},${space})
  `,
    resolveDir: root,
  },
  bundle: true,
  write: false,
  format: 'iife',
  charset: 'utf8',
  target: ['chrome108', 'safari16'],
  minify: true,
})
const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')

const css = `
*{box-sizing:border-box}
:root{
 color-scheme:dark;--fg:#ecf5f8;--muted:#a2b7c3;--line:#9dbfd52e;--mint:#64f1ce;
 --mono:ui-monospace,"SF Mono",Menlo,monospace;
 font:clamp(13px,.99vw,16px)/1.4 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;
 color:var(--fg);background:#061019;font-variant-numeric:tabular-nums
}
body{margin:0;min-height:100vh;background:linear-gradient(#95c9d404 1px,transparent 1px) 50% 50%/34px 34px,linear-gradient(90deg,#95c9d404 1px,transparent 1px) 50% 50%/34px 34px,radial-gradient(ellipse at 62% 0,#113446,transparent 65%),linear-gradient(120deg,#0b1b26,#060e15);background-attachment:scroll}
button,input,select{border-radius:0;background:#142732;color:inherit;font:inherit;border:1px solid var(--line);padding:0;cursor:pointer}
button:disabled{opacity:.45;cursor:default}
input{cursor:text;background:#07141e}
button:hover:not(:disabled),select:hover{background-color:#234454;border-color:#a7d7ef70}
button:focus-visible,input:focus,select:focus{outline:2px solid var(--mint);outline-offset:-2px}
small{font-size:.85em}
h1,h2,p{margin:0}
header{background:#061019e0;border-bottom:1px solid var(--line)}
.bar,.lead,.filter,.head,.code,.label,.mobile,.by,.kind,#groups,.slot,.slot button,#rate{display:flex;align-items:center;gap:1em}
.bar,main{max-width:1760px;width:95%;margin-inline:auto}
.bar{min-height:3.95em;gap:1.4em}
.bar strong{font-weight:900;font-size:1.25em;letter-spacing:.025em}
.bar svg{display:block;width:2.5em;color:var(--mint);margin-right:-.65em}
.bar .app{font-weight:700;color:var(--mint);border-left:1px solid var(--line);padding-left:1.5em}
.bar span:last-child{margin-left:auto;color:var(--muted);font-size:.88em}
main{display:grid;grid-template-columns:minmax(0,1fr) minmax(29em,31%);gap:1.5em;padding:1.55em 0 1.4em}
#browse,#basket{min-width:0}
.lead{margin-bottom:1.15em}
.lead h1{font-size:1.82em;line-height:1.3;letter-spacing:.02em}
.lead h1 small{font:500 .57em var(--mono);color:var(--muted)}
.over{font:600 .76em/1.5 var(--mono);letter-spacing:.15em;color:var(--muted)}
#groups{margin-left:auto;gap:.35em}
#groups button,.filter button{background:#0b202caa;padding:.8em 1.2em;font-weight:600}
#groups small{margin-left:.65em}
button[aria-pressed=true],#groups button[aria-pressed=true],.filter button[aria-pressed=true]{background-color:#19504f;border-color:#5ffedecd;box-shadow:inset 0 -2px var(--mint);color:var(--mint)}
.filter{gap:.5em;font-size:.92em}
.filter button,#only{padding:.72em .88em}
.filter button,.filter select,.filter input{min-height:2.85em}
select{padding:.58em .65em;background:#122732;font-weight:550}
#query{flex:1 1 10em;min-width:8em;padding:.6em .9em}
.by{font-size:.86em;justify-content:space-between;color:var(--muted);min-height:3.35em}
#match{color:var(--mint)}
#catalogue{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.58em;overflow:auto;align-content:start;scrollbar-width:thin;scrollbar-color:#62929e70 transparent;padding-right:.4em;scrollbar-gutter:stable;min-height:28em;height:calc(100dvh - 18em)}
.card{display:grid;grid-template-columns:auto 1fr;gap:.25em;align-items:center;position:relative;padding:.65em .86em .85em;text-align:left;background:#10222e;background-image:linear-gradient(130deg,color-mix(in srgb,var(--accent) 11%,transparent),transparent 75%),linear-gradient(0deg,#090f16a0,transparent);border-bottom:2px solid var(--accent)}
${gradeColors.map((color, i) => `.r${i}{--accent:${color}}`).join('')}
.kind,.art,.text{grid-column:span 2}
.kind{font-size:.83em;gap:.72em}
.kind em{font-style:normal;color:var(--muted)}
.kind b{color:var(--accent);display:flex;align-items:center;gap:.5em}
.kind i{display:block;width:.57em;height:.57em;transform:rotate(45deg);background:var(--accent)}
.card .art{display:block;height:clamp(5.6em,10.3vh,8.3em);position:relative;filter:drop-shadow(0 6px 6px #0006);transition:transform .18s}
.card .art:before{position:absolute;inset:0;content:'';background:radial-gradient(ellipse closest-side,color-mix(in srgb,var(--accent) 12%,transparent),transparent)}
.card svg{position:relative;z-index:1}
.card:hover .art{transform:scale(1.055)}
.card .text{min-width:0}
.text strong,.text small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.text strong{font-size:1.04em;color:#f1f7fb}
.text small{font-size:.87em;color:#adbec9;margin:.16em 0 .6em;min-height:1.35em}
.dimensions{font:550 .88em var(--mono);color:var(--muted)}
.gold{color:#f3d089;white-space:nowrap;font-weight:620;text-align:right}
.tag{display:none}
.card[aria-pressed=true]{background-color:#123a41}
.card[aria-pressed=true] .tag{display:grid;place-items:center;background:var(--mint);color:#0b2629;position:absolute;right:0;top:0;min-width:1.75em;line-height:1.6;font-weight:850;clip-path:polygon(0% 0%,100% 0%,100% 100%,30% 100%,0% 70%)}
.empty{grid-column:1/-1;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:1em;padding:7em 1em;background:#11283666;color:var(--muted)}
.empty button,.head button{padding:.5em .75em;font-size:.9em}
#basket{display:flex;flex-direction:column;gap:.86em}
#basket>section{padding:1.1em 1.2em;background:linear-gradient(125deg,#142936,#0a1b26);border:1px solid var(--line)}
#basket .bill{border-top:2px solid var(--mint)}
.head,.label,#rate{justify-content:space-between}
.head h2{font-size:1.32em}
.head small{margin-left:.7em;font:550 .73em var(--mono);color:var(--mint)}
#slots{margin-block:.83em;max-height:clamp(14em,calc(94vh - 30em),45vh);overflow:auto;scrollbar-width:thin;scrollbar-color:#426363 transparent}
.slot{gap:0;border-bottom:1px solid #a5bfcd22}
.slot:first-child{border-top:1px solid var(--line)}
.slot button{border:0;min-width:0;background:transparent;gap:.55em}
.slot button:first-child{flex:1;padding:0 .22em;height:clamp(2.55em,5vh,3.2em);text-align:left}
.slot .title{width:4.5em;line-height:1.14;color:var(--muted);font-size:.9em}
.slot strong{font-size:.94em;color:var(--accent);min-width:0;flex:1;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
.slot .gold{font-size:.88em}
.slot .del{font-weight:550;width:1.65em;height:1.82em;font-size:1.2em;color:#b5cad8;display:grid;place-items:center;text-align:center}
.slot button.del:hover{background:#ff837c24;color:#ff978c}
.vacant .del{pointer-events:none}
.vacant .gold,.vacant strong,.vacant .del{font-weight:450;color:#849da9}
.tiny{display:grid;place-items:center;width:3.2em;height:85%;color:#7896a5}
.vacant .tiny{background:linear-gradient(90deg,transparent,#96cfe016,transparent)}
#metrics{display:grid;grid-template-columns:repeat(4,1fr);margin:.9em 0;gap:.5em}
#metrics div+div{border-left:1px solid var(--line);padding-left:.9em}
#metrics small{color:var(--muted);display:block}
#metrics b{font:660 1.5em/1.55 Arial;white-space:nowrap;color:#e9fbff}
#rate{margin-top:.73em;border-top:1px solid var(--line);padding-top:.85em}
#rate .gold{font:650 1.55em/1.3 Arial}
.label{font-size:.92em;color:var(--muted);margin-top:.45em}
p{color:var(--muted);font-size:.85em;line-height:1.5}
#status{color:var(--mint);font-size:.88em}
.code{display:grid;grid-template-columns:1fr 2fr;gap:.4em;margin:.8em 0}.code input{grid-column:1/-1}
.code>*{min-height:3em}
.code input{align-self:stretch;flex:1;min-width:0;font:600 1.05em var(--mono);padding-inline:.6em}
.code button{white-space:nowrap;padding-inline:.84em}
.code #copy{background:var(--mint);color:#032623;font-weight:750}
.code #copy:hover{background:#99ffeb}
.mobile,.back{display:none}
#toast{position:fixed;bottom:14%;left:50%;transform:translateX(-50%);background:#020e18e8;box-shadow:0 .75em 3em #02040655;padding:.8em 1.35em;border-left:2px solid var(--mint);z-index:12;width:max-content;max-width:90%}
@media(min-width:1700px){#catalogue{grid-template-columns:repeat(5,minmax(0,1fr))}}
@media(max-width:1220px){
 main{gap:1em;grid-template-columns:minmax(0,1fr) 27em}
 .bar,main{width:97%}
 .filter{gap:.4em}
 .filter button,#only,select{padding-inline:.47em}
 #groups button{padding:.75em .87em}
 #basket>section{padding-inline:.85em}
 #catalogue{grid-template-columns:repeat(3,minmax(0,1fr))}
 .code button{padding-inline:.5em}
 .card{padding-inline:.65em}
}
@media(max-height:770px) and (min-width:901px){
 .bar{min-height:3.55em}
 main{padding-block:1em}
 #basket>section{padding-block:.86em}
 .code{margin-block:.62em}
 #slots,#metrics{margin-block:.6em}
 #catalogue{height:calc(100dvh - 16em)}
 .lead{margin-bottom:.72em}
 .card .art{height:5.7em}
}
@media(max-width:1080px){
 .filter{flex-wrap:wrap}
 #query{flex-basis:100%}
 #catalogue{height:calc(100dvh - 20em)}
 .lead{gap:.35em}
 .lead .over{display:none}
 .lead h1{font-size:1.42em}
 .lead h1 small{display:none}
 #groups button{font-size:.94em;padding:.7em}
 .by{font-size:.8em}
}
@media(max-width:900px){
 .bar,main{width:95%}
 main{display:block;padding-bottom:6em}
 #basket{margin-top:1.2em}
 #query{flex-basis:8em}
 #catalogue{padding:0;height:auto;overflow:visible}
 .filter{position:sticky;top:0;z-index:4;background:#0b1b26;padding-block:.55em}
 .mobile{display:flex;position:fixed;bottom:0;width:100%;background:#06141df5;border-top:1px solid var(--line);padding:.73em 2.5vw calc(.73em + env(safe-area-inset-bottom));z-index:5}
 .mobile button{margin-left:auto;background:var(--mint);color:#032623;font-size:1em;font-weight:700;padding:.7em 1em}
 .back{display:block;color:var(--mint);text-align:center;text-decoration:none;padding:.65em}
}
@media(max-width:650px){
 .bar span:last-child{font-size:.76em}
 .bar{gap:1em}
 .bar .app{padding-left:1em}
 .lead{display:block}
 #groups{margin-top:.85em}
 #groups button{flex:1;padding:.76em .15em}
 .by{display:flex;line-height:1.6;margin:.45em 0;white-space:nowrap}
 .filter{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.38em}
 #query{grid-column:1 / span 3;min-width:0;width:100%}
 #only{grid-column:4 / span 2}
 #clearFilter{grid-column:6}
 .filter select{grid-row:2;grid-column:span 2;width:100%;min-width:0}
 .filter button,#only{white-space:nowrap;padding-inline:.3em}
 #basket>section{padding:1em .8em}
 #metrics div+div{padding-left:.45em}
 #catalogue{grid-template-columns:repeat(2,minmax(0,1fr));gap:.54em}
 .card .art{height:5.6em}
 .card .text{font-size:.93em}
 .card .gold{font-size:.9em}
 .card .kind{gap:.55em}
 .slot .title{width:4.1em}
 .slot .tiny{width:2.7em}
 .code input{font-size:.96em}
 .code button{font-size:.9em}
}
@media(max-width:370px){
 .slot button:first-child{gap:.3em}
 .by{white-space:normal;gap:.6em}
 .bar{gap:.4em}
 .filter{font-size:.82em}
 .slot .title{font-size:.82em}
 .slot .gold{font-size:.78em}
 .code{gap:.3em}
 .code button{padding-inline:.35em}
 .code input{font-size:.83em}
 #metrics div+div{padding-left:.4em}
}
#missing{color:var(--mint);font-weight:670}
#receipts{color:var(--fg)}
.label{gap:.55em}
.label span:nth-child(3){margin-left:auto}
@media(min-width:901px) {
 .slot button:first-child{height:clamp(2.25em,4.68vh,3.2em)}
 .slot .title{font-size:.84em;width:5.3em}
 #slots,#metrics{margin-block:.55em}
 #basket>section{padding-block:.85em}
 .code{margin-block:.55em}
 #rate{margin-top:.45em;padding-top:.55em}
 #basket{gap:.75em}
 main{padding-block:1.05em}
 #catalogue{height:calc(100dvh - 16.85em);grid-auto-rows:max(11.8em, calc((100% - 1.16em)/3))}
 .card{grid-template-rows:auto minmax(0,1fr) auto auto;padding:.6em .85em .65em;gap:.15em}
 .card .art{height:100%}
 .text small{margin:.1em 0 .2em}
 .empty{grid-row:span 2}
}
@media (min-width:901px) and (max-height:775px){
 .bar{min-height:3.3em}
 #basket>section{padding-block:.65em}
 #slots,#metrics{margin-block:.42em}
 #metrics b{font-size:1.35em}
 .slot button:first-child{height:max(2.3em,4.45vh)}
 #catalogue{height:calc(100dvh - 15.8em)}
}
@media(min-width:901px) and (max-width:1080px){
 #catalogue{height:calc(100dvh - 18em)}
}
`

const doc = `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>随时随地搜打撤 · 装备手册</title>
<link rel="icon" href="data:,">
<style>${css}</style></head>
<body id="top">
<header><div class="bar"><svg aria-hidden="true" viewBox="0 0 44 44" fill="currentColor"><path d="M0 5h36L22 18H11l7-7H6zm43 4L26 27H12l5-5h15zm-2 15L26 40h-5L11 30h17z"/></svg><strong>随时随地搜打撤</strong><span class="app">装备手册</span><span>离线试算　·　不读写游戏存档</span></div></header>
<main>
 <section id="browse">
   <div class="lead"><div><div class="over">随时随地搜打撤</div><h1>物资图鉴 <small id="totalItems"></small></h1></div><nav id="groups"></nav></div>
   <div class="filter">
     <select id="category" aria-label="物品类别"></select>
     <select id="rarity" aria-label="品质"></select>
     <select id="order" aria-label="排序">
      <option value="default">默认顺序</option><option value="asc">低价优先</option><option value="desc">高价优先</option><option value="rare">高品质优先</option><option value="area">占格少优先</option>
     </select>
     <input type="search" id="query" aria-label="搜索物资" placeholder="搜索名称或类别" maxlength="35" autocomplete="off">
     <button id="only">只看已选</button><button id="clearFilter">重置</button>
   </div>
   <div class="by"><span id="match"></span><span>点选加入方案，同栏自动替换。再次点选可移除。</span></div>
   <div id="catalogue"></div>
 </section>
 <aside id="basket">
   <section class="bill">
     <div class="head"><h2>组合试算<small id="pieces"></small></h2><button id="clear">清空方案</button></div>
     <div id="slots"></div>
     <div id="metrics"></div>
     <div id="rate"><strong>首期购齐</strong><b class="gold" id="amount"></b></div>
     <div class="label"><span>新档补购</span><span id="missing"></span><span>回收估值</span><span id="receipts"></span></div>
   </section>
   <section>
     <div class="head"><strong>方案码</strong><span id="status" role="status"></span></div>
     <div class="code"><input id="code" aria-label="方案码" maxlength="64" autocomplete="off" spellcheck="false"><button id="open">载入</button><button id="copy">复制方案码</button></div>
     <p>选定主武器后只显示适配物品。方案码可在配装台导入，仅含装备和配件。首期报价按空仓试算，以游戏内交易所为准。</p>
   </section>
   <a class="back" href="#top">↑　返回图鉴</a>
 </aside>
</main>
<div class="mobile"><strong>已选 <span id="mobileCount"></span></strong><span class="gold" id="mobileCost"></span><button id="sheet">查看方案码　↓</button></div>
<div id="toast" role="status" hidden></div>
<script>${script}</script>
</body></html>`
await writeFile(new URL('../装备手册.html', import.meta.url), doc)
console.log(
  '装备手册.html · ' +
    Object.keys(quotes).length +
    ' 件 · ' +
    Math.ceil(Buffer.byteLength(doc) / 1024) +
    ' KiB',
)
