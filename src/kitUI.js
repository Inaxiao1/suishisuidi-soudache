import { indexButton } from './fitting/attachmentIndex.js'
import { attributeSummary } from './fitting/attributes.js'
import { library } from './armory.js'
import { characterOf } from './content/characters.js'
import { kitArt } from './kitArt.js'
import { buyQuote, conditions, hasConditions } from './exchange.js'
import { gearSources, personalCapacity } from './cargo.js'
import { button as b } from './planUI.js'
import {
  kitSlots,
  compatible,
  slotsFor,
  primaryOrder,
  primaryGroups,
  groupForPrimary,
  bodySlots,
  levels,
  gradeColors,
  grades,
  designOf,
  accessorySlots,
  wearSlots,
  labels,
  parts,
  gearId,
  gearOf,
  kitValue,
  partName,
  details,
  magSize,
  lifeOf,
  armorBonus,
  itemForDesign,
} from './kitCatalog.js'
import {
  outfit,
  selectCopy,
  encodeKit,
  decodeKit,
  storedKits,
  writeKit,
  available,
  kitQuote,
  applyKit,
  refreshCost,
} from './kit.js'
const cash = (n) => n.toLocaleString('en-US')
const money = (n) => '<span class="kt-gold">◈ ' + cash(n) + '</span>'
const img = (k, t) =>
  !t && accessorySlots.includes(k) && k !== 'mag'
    ? '<i class="kt-art kt-vacant" aria-hidden="true">＋</i>'
    : '<i class="kt-art">' + kitArt(k, t) + '</i>'
const flag = (on) => (on ? ' on' : '')
const worn = (q, k) => gearOf(q)[k]
function sourceTier(q, v, k) {
  if (!accessorySlots.includes(k) || (v.gear.weapon === q.gear?.weapon && !Number.isInteger(v.pick.weapon)))
    return worn(q, k)
  const from = v.pick.weapon ?? available(q, gearId('weapon', v.gear.weapon))[0]?.i
  return parts[q.layout.stash[from]?.attached?.[k]?.id]?.t ?? 0
}
const views = { ready: '大厅', loadout: '配装', armory: '武器库', stash: '仓库', exchange: '交易所' }

export function wearRail(s) {
  const live = s.page === 'bag',
    q = live ? s.raid.p : s.raid.profile
  return wearSlots
    .map((k) => {
      const n = worn(q, k)
      const text =
        img(k, n) +
        '<small>' +
        (n ? partName(k, n) : labels[k]) +
        '</small><em>' +
        (n ? '耐久 ' + lifeOf(q, k) + '%' : '未装备') +
        '</em>'
      return live
        ? '<div class="worn">' + text + '</div>'
        : b('bench-' + k, text, 'worn', false, '试穿' + labels[k])
    })
    .join('')
}
export function packTile(s, k, fallback) {
  const live = s.page === 'bag',
    q = live ? s.raid.p : s.raid.profile
  if (k !== 'rig' && k !== 'pack') return '<div class="gear-tile">' + fallback + '</div>'
  const t = worn(q, k)
  const art = img(k, t) + (t ? '<small>' + partName(k, t) + '</small>' : '')
  return live
    ? '<div class="gear-tile">' + art + '</div>'
    : b('bench-' + k, art, 'gear-tile', false, '更换' + labels[k])
}
export function kitStatus(p) {
  const g = gearOf(p)
  return (
    '<p class="goal-note">已穿戴　' +
    (kitSlots
      .filter((k) => g[k])
      .map((k) => partName(k, g[k]))
      .join(' · ') || '无') +
    '<br>装备估值　◈ ' +
    cash(kitValue(g)) +
    '　随身扩容 +' +
    (personalCapacity(p) - personalCapacity({ ...p, gear: null })) +
    ' 格</p>'
  )
}
const mainName = (g) => designOf('weapon', g.weapon)?.code || '空位'
const current = (v, q) => (v.original ? gearOf(q) : v.gear)
const tag = (k, t) => parts[gearId(k, t)]
const tone = (part) => gradeColors[part?.grade ?? 0]
const label = (k, t) => (t ? partName(k, t) : k === 'mag' ? '标准容量' : '空位')
function cards(q, v, bill) {
  const k = v.slot,
    t = v.gear[k],
    old = sourceTier(q, v, k),
    item = tag(k, t)
  const all = Array.from({ length: levels[k] }, (_, i) => i + 1)
  const list =
    k === 'weapon'
      ? primaryGroups[v.group].tiers
      : all.filter((n) => !accessorySlots.includes(k) || compatible(v.gear.weapon, k, n))
  const family =
    k === 'weapon'
      ? `<div class="kt-family">${b('ktGroupPrev', '‹', '', false, '上一类')}<span>${primaryGroups[v.group].label}　第 ${v.group + 1} 组，共 ${primaryGroups.length} 组</span>${b('ktGroupNext', '›', '', false, '下一类')}</div>`
      : ''
  const rows = list
    .map((n) => {
      const part = tag(k, n),
        id = part.id,
        stock = available(q, id),
        marketLife = n === t ? (v.orderLife?.[k] ?? 100) : 100,
        offer = buyQuote(q, id, 1, marketLife)
      const wornNow = n === old && !Number.isInteger(v.pick[k])
      const life = wornNow
        ? lifeOf(q, k)
        : ((n === t ? stock.find((a) => a.i === v.pick[k])?.life : null) ?? stock[0]?.life ?? marketLife)
      const status = wornNow
        ? '已装备'
        : stock.length
          ? '库存 ×' + stock.length
          : offer
            ? money(offer.cost)
            : '售罄'
      return b(
        'ktTry-' + n,
        `<i class="kt-stripe" style="--tone:${tone(part)}"></i>${img(k, n)}<span class="kt-name"><small style="color:${tone(part)}">${grades[part.grade]}色　·　${part.width}×${part.height}</small><b>${part.name}</b><em>${life < 100 && wearSlots.includes(k) ? '防护值 ' + armorBonus({ [k]: n }, { [k]: life }) : details(k, n)}</em></span><strong>${status}${life < 100 ? '<small>耐久 ' + life + '%</small>' : ''}</strong>`,
        'kt-choice' + flag(n === t),
      )
    })
    .join('')
  const chosen = item && available(q, item.id)
  const life =
    wearSlots.includes(k) && t
      ? old === t && !Number.isInteger(v.pick[k])
        ? lifeOf(q, k)
        : (chosen.find((a) => a.i === v.pick[k])?.life ?? chosen[0]?.life ?? v.orderLife?.[k] ?? 100)
      : 100
  const location = !item
    ? '选择物品查看库存和价格'
    : old === t && !Number.isInteger(v.pick[k])
      ? '当前已装备'
      : chosen.length
        ? '优先取用仓库实物'
        : '按交易所报价补购'
  const info = item ? `<small>回收估值　${money(item.value)}　·　库存 ${chosen.length}</small>` : ''
  const refresh =
    life < 100
      ? b(
          'ktRefresh',
          v.refresh[k] ? '取消恢复耐久' : '恢复耐久　' + money(refreshCost(k, t, life)),
          'kt-none' + flag(v.refresh[k]),
        )
      : ''
  return `<section class="kt-tools">
 <header><span>${labels[k]}</span>${!v.role && v.gear.weapon ? indexButton(v.gear.weapon) : `<small>${v.role ? '防具与携具' : '枪械库'}</small>`}</header>
 ${family}
 <div class="kt-choices op-scroll" style="--count:${list.length}">${rows}</div>
 ${b('ktTry-0', k === 'mag' ? '恢复标准容量' : '卸下' + (k === 'muzzle' ? '配件' : labels[k]), 'kt-none', !t)}
 <div class="kt-source">${item ? b('ktDetails', '库存与来源　›', 'kt-show') : ''}<b>${location}</b>${info}${refresh}</div></section>`
}
function rail(q, v, bill) {
  const old = gearOf(q)
  const slots = v.role
    ? bodySlots
    : ['weapon', ...(v.gear.weapon ? slotsFor(v.gear.weapon) : accessorySlots), 'sidearm']
  const buttons = slots
    .map((k) => {
      const t = v.gear[k],
        item = tag(k, t),
        life = wearSlots.includes(k) && t ? ' · ' + bill.condition[k] + '%' : ''
      return b(
        'ktSlot-' + k,
        `${img(k, t)}<span><b>${labels[k]}</b><small style="color:${tone(item)}">${label(k, t)}${life}</small></span><em>${t !== old[k] || v.refresh[k] || Number.isInteger(v.pick[k]) ? '●' : '›'}</em>`,
        'kt-slot' + flag(k === v.slot),
        false,
        labels[k] + '　' + label(k, t),
      )
    })
    .join('')
  return `<aside class="kt-rail"><small class="kt-index">随时随地搜打撤</small><h1>改装台</h1>
 <div class="kt-switch">${b('ktSlot-weapon', '枪械配件', flag(!v.role))}${b('ktSlot-helmet', '干员护具', flag(v.role))}</div>
 <div class="kt-bays" style="--count:${slots.length}">${buttons}</div>
 <small class="kt-note">装备按件占用库存。卸下后退回仓库，行动失利时遗失。</small></aside>`
}
function stats(q, v, bill) {
  const previous = gearOf(q),
    next = v.gear
  const armor = q.levels[1] * 15,
    count = (gear) => personalCapacity({ ...q, gear })
  const pairs = [
    ['弹匣容量', magSize(previous), magSize(next)],
    ['护甲上限', armor + armorBonus(previous, q.condition), armor + armorBonus(next, bill.condition)],
    ['随身格数', count(previous), count(next)],
    ['装备估值', kitValue(previous), kitValue(next)],
  ]
  return `<div class="kt-summary">${pairs.map(([key, old, n], i) => `<div><small>${key}</small><span><b>${cash(v.original ? old : n)}</b><em class="${n > old ? 'up' : 'down'}">${v.original || old === n || i === 3 ? '' : (n > old ? '↑' : '↓') + Math.abs(n - old)}</em></span></div>`).join('')}</div>`
}
function center(q, v, bill) {
  const g = current(v, q),
    side = v.slot === 'sidearm',
    item = tag(side ? 'sidearm' : 'weapon', side ? g.sidearm : g.weapon)
  const txt = v.role ? characterOf(q).name + ' · ' + labels[v.slot] : item?.name || '未装备'
  const slots = v.role ? bodySlots : side ? ['sidearm'] : slotsFor(v.gear.weapon)
  const tabs = slots
    .map((k) =>
      b(
        'ktSlot-' + k,
        `${img(k, g[k])}<div><small>${labels[k]}</small><b style="color:${tone(tag(k, g[k]))}">${label(k, g[k])}</b></div>`,
        'kt-att' + flag(k === v.slot),
        false,
        labels[k] + '　' + label(k, g[k]),
      ),
    )
    .join('')
  const subtitle = v.original ? '当前装备' : bill.changed ? '预装预览' : '已装备'
  return `<main class="kt-center">
 <div class="kt-heading"><div><small>${subtitle} · ${v.role ? '防护等级' : side ? '手枪' : '主武器'}</small><h2>${txt}</h2></div>
 <nav>${v.role ? b('loFlip', '转身') : side ? '' : b('ktPrev', '‹', '', false, '上一款') + b('ktNext', '›', '', false, '下一款')}
 ${b('ktOriginal', v.original ? '返回预装' : '对比当前', flag(v.original), !bill.changed)}</nav></div>
 <div class="kt-inspection">
 ${!v.role && !side && g.weapon ? `<aside class="kt-attributes">${attributeSummary(g, { base: q.gear, compact: true })}</aside>` : ''}
 <div class="kt-canvas" data-orbit><i></i><i></i>${!item && !v.role ? '<div class="kt-empty">从右侧选择物品预览</div>' : ''}</div>
 </div>
 <div class="kt-view"><small>拖动旋转　·　滚轮缩放</small><nav>${!v.role&&item?'<button type="button" data-art-open aria-haspopup="dialog">全屏检视 <kbd>V</kbd></button>':''}${!v.role && !side && g.weapon ? b('tryDraft', '试用当前组合') : ''}${b('ktSpin', v.auto ? '停止旋转' : '自动旋转') + b('loReset', '复位')}</nav></div>
 <div class="kt-strip">${tabs}</div>
 ${stats(q, v, bill)}
 </main>`
}

function planPanel(q, v) {
  const last = decodeKit(q.lastKit)
  return `<h2>改装方案</h2><p>每份方案记录两件枪械、可用配件位和四件护具。读取后可试装，确认前不会消耗物资。</p>
 <div class="kt-books">${[...storedKits(q), last]
   .map(
     (p, i) => `<div>
 <strong>${i === 4 ? '上次带入' : '方案 0' + (i + 1)}</strong><div>${p ? `<b>${mainName(p.gear)}　·　${Object.values(p.gear).filter(Boolean).length} 件装备</b><small>${encodeKit(p)}</small>` : '空位'}</div>
 ${i !== 4 ? b('ktSave-' + i, p ? '覆盖' : '保存到此') + (p ? b('ktDelete-' + i, '删除') : '') : ''}
 ${p ? b('ktLoad-' + i, '试装', 'kt-load') : ''}</div>`,
   )
   .join('')}</div>
 <label>当前方案码　·　可复制分享，或粘贴新代码试装</label>
 <div class="kt-input"><input id="kitInput" maxlength="64" autocomplete="off" value="${encodeKit(v)}" spellcheck="false">${b('ktCopy', '复制') + b('ktImport', '导入', 'kt-load')}</div>`
}
// The percentages come directly from the same pre-event weights as roll().
function stockPanel(q, v) {
  const k = v.slot,
    t = v.gear[k],
    part = tag(k, t)
  if (!part) return ''
  const id = part.id,
    orderLife = v.orderLife?.[k] ?? 100,
    offer = buyQuote(q, id, 1, orderLife),
    wornCopy = sourceTier(q, v, k) === t,
    copies = available(q, id)
  const locked = q.stash.filter((x) => x === id).length - copies.length
  const atBody = wornCopy && !Number.isInteger(v.pick[k])
  const active = atBody ? null : (v.pick[k] ?? copies[0]?.i)
  const life = (n) =>
    wearSlots.includes(k) ? '耐久 ' + n + '%　·　防护值 ' + armorBonus({ [k]: t }, { [k]: n }) : '状态良好'
  const stockActions = copies
    .map(({ i, bound, life: n }) => {
      const pos = q.layout.stash[i]
      const num = String.fromCharCode(65 + pos.x) + (pos.y + 1)
      return b(
        'ktUseCopy-' + i,
        `<b>仓位 ${num}${pos.attached ? ' · 含 ' + Object.keys(pos.attached).length + ' 件' : ''}</b><span>${bound ? '已绑定' : '未绑定'}　　${life(n)}</span><strong>${active === i ? '✓ 预装中' : '选用　›'}</strong>`,
        'kt-copy' + flag(active === i),
      )
    })
    .join('')
  const body = wornCopy
    ? b(
        'ktOnBody',
        `<b>已穿戴</b><span>已绑定　　${life(lifeOf(q, k))}</span><strong>${atBody ? '✓ 预装中' : '保留　›'}</strong>`,
        'kt-copy' + flag(atBody),
      )
    : ''
  const order =
    hasConditions(id) && !wornCopy && !copies.length
      ? '<div class="ex-condition">' +
        conditions
          .map((n, i) =>
            b(
              'ktLife-' + n,
              ['全新', '几乎全新', '破损'][i] + ' ' + n + '%',
              n === orderLife ? 'is-picked' : '',
            ),
          )
          .join('') +
        '</div>'
      : ''
  const sources = gearSources(id)
    .map(({ name, chance }) => `<div><span>${name}</span><b>${(100 * chance).toFixed(3)}%</b></div>`)
    .join('')
  return `<div class="kt-lot">
 <div class="kt-id" style="--tone:${tone(part)}">${img(k, t)}<div><small>${grades[part.grade]}色　·　${labels[k]} · ${part.width}×${part.height} 格　·　${part.kg} kg</small><h2>${part.name}</h2><span>${details(k, t)}${wearSlots.includes(k) ? '　·　满耐久' : ''}</span></div></div>
 ${order}<div class="kt-quotes"><div><small>回收价</small>${money(part.value)}</div><div><small>当前最低价</small>${offer ? money(offer.cost) : '售罄'}</div><div><small>交易所在售</small>${offer?.available || 0} 件</div></div>
 <h3>我的库存　·　${copies.length} 件可用${locked ? ' · 已锁定 ' + locked + ' 件' : ''}</h3>
 <div class="kt-copies op-scroll">${body + stockActions || '<p>暂无可用库存，确认配装时按交易所报价补购。</p>'}</div>
 <h3>搜索来源　·　单次抽取概率</h3>
 <div class="kt-origins">${sources}</div>
 <p>每个容器会抽取多次。这里显示基础物资池中每次抽中该物品的概率，未计算任务物资和货运事件。</p>
 </div>`
}

function modal(s, bill) {
  const q = s.raid.profile,
    v = s.bench
  if (!v.modal) return ''
  let content = ''
  if (v.modal === 'stock') content = stockPanel(q, v)
  else if (v.modal === 'review') {
    const rows = bill.lines
      .map((row) => {
        const it = parts[row.id]
        return `<div class="kt-order">${img(it.k, it.t)}<strong>${it.name}</strong><span>${row.type}${row.life < 100 ? ' · ' + row.life + '%' : ''}</span><b>${row.cost ? money(row.cost) : '—'}</b></div>`
      })
      .join('')
    content = `<h2>确认改装</h2>
   <p>主武器　${mainName(v.gear)} · ${bill.lines.length} 项调整</p>
   <div class="kt-lines op-scroll">${rows}</div>
   ${bill.returns.length ? '<p>卸回　' + bill.returns.map((r) => parts[r.id].name + (r.attached ? '（含 ' + Object.keys(r.attached).length + ' 件）' : '')).join('、') + (bill.mail ? '　其中 ' + bill.mail + ' 件转入收件' : '') + '</p>' : ''}
   <p>装配后绑定。行动失利或中断会失去穿戴的装备，已保存的方案保留。</p>
   <div class="kt-total">余额　${money(q.credits)}　→　${money(q.credits - bill.cost)}${b('ktApply', bill.cost ? '确认支付　◈ ' + cash(bill.cost) : '确认应用', 'op-go', !bill.ready)}</div>`
  } else if (v.modal === 'plans') content = planPanel(q, v)
  else if (v.modal === 'overwrite' || v.modal === 'delete') {
    const action = v.modal === 'overwrite' ? '覆盖' : '删除'
    content = `<h2>${action}方案 0${v.index + 1}</h2><p>此操作仅影响保存的方案。</p><div class="kt-total">${b('ktPlans', '取消')}${b('ktWrite', '确认' + action, 'op-go')}</div>`
  } else
    content = `<h2>离开试装</h2><p>尚未确认的调整会丢失。也可以先保存方案，稍后再继续。</p><div class="kt-total">${b('ktPlans', '保存方案') + b('ktDiscard', '放弃试装并离开', 'op-go')}</div>`
  return `<div class="kt-mask"><section class="kt-modal op-scroll" role="dialog" aria-modal="true"><header><small class="kt-index">随时随地搜打撤</small>${b('ktClose', '关闭　<kbd>Esc</kbd>')}</header>${content}</section></div>`
}
export function benchPage(s) {
  const q = s.raid.profile,
    v = s.bench,
    bill = kitQuote(q, v)
  const short = Math.max(0, bill.cost - q.credits)
  const desc = short ? '还差 ' + cash(short) : bill.reason || (bill.changed ? '本次支付' : '已装备')
  return `<div class="kt-work">${rail(q, v, bill)}${center(q, v, bill)}${cards(q, v, bill)}</div>
 <footer class="kt-foot">
 ${b('ktLeave', '返回' + views[v.origin] + '　<kbd>Esc</kbd>')}
 ${b('ktPlans', '改装方案　' + storedKits(q).filter(Boolean).length + ' 套，共 4 套')}
 ${b('ktReset', '撤销试装', '', !bill.changed)}
 ${b('ktClear', '全部卸下', '', !kitValue(v.gear))}
 <span class="space"></span>
 <span class="kt-risk">失利风险　${money(kitValue(v.gear))}</span>
 <div class="kt-due"><span class="${bill.reason ? 'down' : ''}">${desc}</span>${money(bill.cost)}</div>
 ${s.fittingEdit ? b('ktBring', '带回配装台　›', 'op-go') : b('ktReview', bill.changed ? '核对清单　›' : '已应用', 'op-go', !bill.ready)}
 </footer>${modal(s, bill)}`
}

const draftOf = (plan) => ({
  ...plan,
  group: groupForPrimary(plan.gear.weapon),
  pick: {},
  refresh: {},
  orderLife: {},
  original: false,
  modal: null,
})
function focusSlot(v, k) {
  v.slot = k
  v.role = bodySlots.includes(k)
  v.original = false
}
function choose(q, v, k, t, index) {
  selectCopy(q, v, k, t, index)
  if (k === 'weapon' && t) v.group = groupForPrimary(t)
  delete v.orderLife[k]
  v.refresh[k] = false
  v.original = false
}
export function benchAction(s, a, raw, { go, done, info, repaint }) {
  const q = s.raid.profile
  if (s.page !== 'bench') {
    if (a !== 'bench' || !Object.hasOwn(views, s.page)) return false
    const v = (s.bench = { ...draftOf(outfit(q)), origin: s.page, auto: false })
    if (s.fittingEdit) {
      Object.assign(v, structuredClone(s.fittingEdit.start))
      v.group = groupForPrimary(v.gear.weapon)
    }
    if (s.page === 'loadout' && s.lo?.draft) v.draft = structuredClone(s.lo.draft)
    const part = Object.hasOwn(parts, raw) ? parts[raw] : itemForDesign(library[Number(raw)])
    focusSlot(v, part?.k || (kitSlots.includes(raw) ? raw : 'weapon'))
    if (part) {
      if (accessorySlots.includes(part.k) && !compatible(v.gear.weapon, part.k, part.t))
        focusSlot(v, 'weapon')
      else {
        const i = s.pick?.i
        const exact = s.page === 'stash' && s.pick?.zone === 'stash' && q.stash[i] === part.id
        choose(q, v, part.k, part.t, exact ? i : undefined)
        if (
          s.page === 'exchange' &&
          s.exTab === 'buy' &&
          hasConditions(part.id) &&
          conditions.includes(s.exLife) &&
          !available(q, part.id).length &&
          part.t !== worn(q, part.k)
        )
          v.orderLife[part.k] = s.exLife
      }
    }
    go('bench')
    return true
  }
  const v = s.bench,
    i = Number(raw),
    k = v.slot
  if (a === 'fullscreen') return false
  if (a === 'bench') return true
  if (!a.startsWith('kt')) {
    if (v.modal) return true
    if (kitQuote(q, v).changed) {
      v.destination = a
      v.modal = 'leave'
      repaint()
      return true
    }
    if (a === 'armory' && v.origin === 'armory') {
      go('armory')
      return true
    }
    return false
  }
  function load(plan) {
    if (!plan) return info('方案码无效，请检查版本和各栏编号')
    Object.assign(v, draftOf(plan))
  }
  switch (a) {
    case 'ktSlot':
      if (kitSlots.includes(raw)) focusSlot(v, raw)
      break
    case 'ktTry':
      if (accessorySlots.includes(k) && !v.gear.weapon) {
        info('主武器栏为空，先选择主武器')
        focusSlot(v, 'weapon')
        break
      }
      if (i && accessorySlots.includes(k) && !compatible(v.gear.weapon, k, i))
        return info('当前型号不支持这件配件')
      if (Number.isInteger(i) && i >= 0 && i <= levels[k]) choose(q, v, k, i)
      break
    case 'ktGroupPrev':
    case 'ktGroupNext':
      v.group = (v.group + primaryGroups.length + (a === 'ktGroupPrev' ? -1 : 1)) % primaryGroups.length
      break
    case 'ktDetails':
      if (tag(k, v.gear[k])) v.modal = 'stock'
      break
    case 'ktLife':
      if (
        v.modal === 'stock' &&
        wearSlots.includes(k) &&
        conditions.includes(i) &&
        worn(q, k) !== v.gear[k] &&
        !available(q, gearId(k, v.gear[k])).length
      ) {
        v.orderLife[k] = i
        v.refresh[k] = false
        v.original = false
      }
      break
    case 'ktOnBody':
      if (v.modal === 'stock' && sourceTier(q, v, k) === v.gear[k]) {
        choose(q, v, k, v.gear[k])
        v.modal = null
      }
      break
    case 'ktUseCopy':
      if (v.modal === 'stock' && available(q, gearId(k, v.gear[k])).some((c) => c.i === i)) {
        choose(q, v, k, v.gear[k], i)
        v.modal = null
      }
      break
    case 'ktRefresh':
      v.refresh[k] = !v.refresh[k]
      v.original = false
      break
    case 'ktOriginal':
      v.original = !v.original
      break
    case 'ktSpin':
      v.auto = !v.auto
      break
    case 'ktPrev':
    case 'ktNext': {
      const index = Math.max(0, primaryOrder.indexOf(v.gear.weapon))
      const next = (index + primaryOrder.length + (a === 'ktPrev' ? -1 : 1)) % primaryOrder.length
      choose(q, v, 'weapon', primaryOrder[next])
      break
    }
    case 'ktReset':
      load(outfit(q))
      if (s.fittingEdit) {
        Object.assign(v, structuredClone(s.fittingEdit.start))
        v.group = groupForPrimary(v.gear.weapon)
      }
      break
    case 'ktClear':
      load({ gear: gearOf(null) })
      break
    case 'ktPlans':
      v.modal = 'plans'
      break
    case 'ktSave':
    case 'ktDelete':
      if (storedKits(q)[i]) {
        v.index = i
        v.modal = a === 'ktSave' ? 'overwrite' : 'delete'
        break
      }
      if (a === 'ktSave' && writeKit(q, i, v)) done('已保存至方案 0' + (i + 1), 'menu')
      return true
    case 'ktWrite':
      if (
        ['overwrite', 'delete'].includes(v.modal) &&
        writeKit(q, v.index, v.modal === 'delete' ? null : v)
      ) {
        v.modal = 'plans'
        done('方案已更新', 'menu')
      }
      return true
    case 'ktLoad':
      load(i === 4 ? decodeKit(q.lastKit) : storedKits(q)[i])
      break
    case 'ktCopy': {
      const field = document.getElementById('kitInput')
      field.value = encodeKit(v)
      field.select()
      if (navigator.clipboard?.writeText)
        navigator.clipboard.writeText(field.value).then(
          () => info('方案码已复制'),
          () => info('已选中，可直接复制'),
        )
      else info('已选中，可直接复制')
      return true
    }
    case 'ktImport': {
      const plan = decodeKit(document.getElementById('kitInput').value)
      if (!plan) {
        info('方案码无效，请检查版本和各栏编号')
        return true
      }
      load(plan)
      break
    }
    case 'ktBring':
      s.fittingEdit?.accept(v)
      return true
    case 'ktReview': {
      if (s.fittingEdit) return true
      const bill = kitQuote(q, v)
      if (!bill.ready) {
        info(bill.reason || '当前没有变更')
        return true
      }
      v.ticket = bill
      v.modal = 'review'
      v.original = false
      break
    }
    case 'ktApply':
      if (v.modal === 'review' && applyKit(q, v, v.ticket)) {
        if (v.origin === 'armory' && s.gallery) {
          const style = designOf(
            v.slot === 'sidearm' ? 'sidearm' : 'weapon',
            v.gear[v.slot === 'sidearm' ? 'sidearm' : 'weapon'],
          )
          if (style) s.gallery.id = style.id
        }
        load(outfit(q))
        done('改装已生效　·　已同步到配装', 'equip')
        return true
      }
      v.modal = null
      info('库存或报价有变化，请重新核对')
      break
    case 'ktClose':
      v.modal = ['overwrite', 'delete'].includes(v.modal) ? 'plans' : null
      break
    case 'ktLeave':
      if (s.fittingEdit) {
        go('loadout')
        return true
      }
      if (kitQuote(q, v).changed) {
        v.destination = v.origin
        v.modal = 'leave'
        break
      }
      go(v.origin)
      return true
    case 'ktDiscard': {
      const dest = v.destination || v.origin
      if (dest === 'armory' && v.origin !== 'armory') s.gallery = null
      go(dest)
      return true
    }
    default:
      return false
  }
  repaint()
  return true
}
