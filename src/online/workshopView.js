import { copySkin, weaponSkins, selectedSkin, skinById } from '../content/weaponSkins.js'
import { queueBadge, stockLocked, workshopLocked } from './queue.js'
import { attributeSummary } from '../fitting/attributes.js'
import { indexButton } from '../fitting/attachmentIndex.js'
import { place } from '../fitting/data.js'
import { currency } from '../currency.js'
import { gearId, labels, overviewSlots, parts, slotsFor } from '../kitCatalog.js'
import { gameStats } from '../simulation/gameStats.js'
import { lookOf, lookQuote, patterns, accents } from '../livery.js'
import { controls, controlName, cameraKeys, cameraPreferences } from './preferences.js'
import { art, tint } from './inventoryView.js'
import { skinTarget, editorGear, slotOffers } from './editor.js'

const paths = {
  back: 'M16 3 4 12l12 9v-5l-6-4 6-4z',
  edit: 'M4 3l3 1 2 4 11 11-2 2L7 10 4 9zM4 21l-1-1 5-6 2 2zM13 8l2-4 5-1-3 4 1 1 4-2-2 5-4 1-2 2-3-3z',
  tune: 'M2 5h6m4 0h10M2 12h13m4 0h3M2 19h5m4 0h11M9 2v6m8 1v6m-8 1v6',
  plan: 'M4 3v17h17M9 16l3-5 3 3 4-7M8 4h6',
  paint: 'm5 10 9 4-4 8-9-4zM7 7l8 4M10 4l3 1-1 3M17 5l5-2m-5 4h6m-6 2 5 2',
  menu: 'M3 5h2m3 0h13M3 12h2m3 0h13M3 19h2m3 0h13',
  filter: 'M3 4h18l-7 8v7l-4 2v-9z',
  clear: 'm3 14 10-10a2 2 0 0 1 3 0l5 5-11 11H8zM8 9l8 7M9 20h12',
  flip: 'M3 8h16l-4-4M21 16H5l4 4',
  eye: 'M2 12Q12-3 22 12 12 27 2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
}
const glyph = (key) =>
  `<svg class="ws-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`
const btn = (action, text, extra = '') =>
  `<button type="button" data-lobby="${action}" ${extra}>${text}</button>`
const price = (n) => `<span class="ws-price">${currency(n)}</span>`
const shortId = (pos) => (pos?.uid ? '#' + pos.uid.slice(-6).toUpperCase() : '')
const off = (disabled) => (disabled ? 'disabled' : '')
const filters = {
  all: '全部',
  sale: '当前在售',
  owned: '仓库库存',
  low: '价格从低到高',
  high: '价格从高到低',
}

function shelf(model, list) {
  const { slot, filter = 'all', filtersOpen } = model.editor
  const { current, copies, sale, empty, active } = list
  const card = (row) => {
    const name = row.id ? parts[row.id].name : '留空'
    const note = row.disabled ? (row.uid ? '已锁定' : '售罄') : row.cost ? price(row.cost) : row.source
    return `<button data-lobby="editCopy" data-item-id="${row.id || ''}" data-uid="${row.token}" aria-pressed="${row === active}"
      ${off(row.disabled)} style="--tone:${tint(row.id)}" title="${name}　${row.source} ${shortId(row)}">
      <span>${name}</span>${row.cost && row.source === '玩家寄售' ? '<small>玩家寄售</small>' : ''}${art(row.id)}<strong>${note}</strong></button>`
  }
  const group = (title, rows) => (rows.length ? `<h3>${title}</h3>${rows.map(card).join('')}` : '')
  if (filter === 'low' || filter === 'high')
    sale.sort(
      (a, b) =>
        Number(a.disabled) - Number(b.disabled) ||
        ((a.cost ?? 0) - (b.cost ?? 0)) * (filter === 'high' ? -1 : 1),
    )
  return `<aside class="ws-shelf">
    ${btn('editFilter', glyph('filter') + (filter === 'all' ? '筛选' : filters[filter]), `aria-expanded="${!!filtersOpen}"`)}
    ${
      filtersOpen
        ? `<nav class="ws-filters">${Object.entries(filters)
            .map(([key, title]) =>
              btn('editFilterBy', title, `data-filter="${key}" aria-pressed="${key === filter}"`),
            )
            .join('')}</nav>`
        : ''
    }
    <div class="sw-choices" data-scroll="choices-${slot}-${filter}">
      ${filter !== 'sale' ? group('当前组合', current) + group('仓库库存', copies) : ''}
      ${filter !== 'owned' ? group('当前在售', sale) : ''}
      ${filter === 'owned' && !copies.length ? '<p>仓库没有适配物品</p>' : ''}
      ${filter === 'sale' && !sale.length ? '<p>暂无在售物品</p>' : ''}
      ${filter === 'all' ? group('其他', [empty]) : ''}
    </div></aside>`
}

const measures = {
  damage: '基础伤害',
  range: '优势射程',
  control: '后坐力控制',
  handling: '操控速度',
  stability: '据枪稳定性',
  hip: '腰际射击精度',
  armor: '护甲伤害',
  capacity: '容量',
  rpm: '射速',
  speed: '初速',
  sound: '声音传播距离',
}
function effects(gear, slot) {
  const src = gameStats({ ...gear, [slot]: 0 })
  const dst = gameStats(gear)
  return (
    Object.entries(measures)
      .map(([k, label]) => {
        const diff = Math.round((dst[k] - src[k]) * 100) / 100
        if (!diff) return ''
        return `<li class="${(k === 'sound' ? diff < 0 : diff > 0) ? 'plus' : 'minus'}">${label}<b>${diff > 0 ? '+' : ''}${diff}</b></li>`
      })
      .join('') || '<li>基础属性不变</li>'
  )
}
function details(model, gear, base, item, row) {
  const { slot, original } = model.editor
  const mod = parts[item?.id]
  return `<aside id="sw-mod-attributes" class="sw-mod-attributes ws-details" data-scroll="details-${slot}-${mod?.id || ''}" aria-label="装备属性">
    ${
      slot
        ? `<h2 style="--tone:${tint(mod?.id)}"><i data-grade="${mod?.grade ?? 0}" aria-hidden="true"></i>${mod?.name ?? '留空'}</h2>
      ${
        mod
          ? `<p>${original || !row?.cost ? '物品价值' : '价格'} ${price((!original && row?.cost) || mod.value)}</p>
        <h4>配件效果</h4><ul>${effects(gear, slot)}</ul>`
          : '<p>该位置不装配物品</p>'
      }`
        : ''
    }
    <h2>${parts[model.report.id].name}</h2>
    ${attributeSummary(gear, { base })}
  </aside>`
}

function setup(model) {
  const { panel, look } = model.editor
  const q = model.data.profile
  const close = btn('editBack', '返回改装')
  if (panel === 'tune') {
    const prefs = cameraPreferences(parts[model.report.id].t)
    return `<aside class="ws-drawer"><h2>精校</h2><p>${parts[model.report.id].name}　·　本机视角</p><small>仅此型号生效，自动保存至本机</small>
      ${cameraKeys
        .map((k) => {
          const [, min, max] = controls[k]
          const name = controlName(k)
          return `<label>${name}<input type="range" min="${min}" max="${max}" value="${prefs[k]}" data-camera="${k}"><output>${prefs[k]}</output></label>`
        })
        .join('')}<div>${btn('editDefaults', '跟随全局设置')}${close}</div></aside>`
  }
  if (panel === 'paint') {
    const appearance = look ?? lookOf(q)
    const weapon = model.report.id
    const uid = skinTarget(model)
    const current = copySkin(q, weapon, uid)
    const standard = selectedSkin(q, weapon)
    const preview = selectedSkin(appearance, weapon)
    const skins = Object.entries(weaponSkins).filter(([, skin]) => skin.weapon === weapon)
    const available = !preview || q.career?.weaponSkins?.includes(preview)
    const tabs = `<div class="ws-skin-tabs">
      ${btn('editSkinTab', '武器皮肤', `data-tab="skins" aria-pressed="${!model.editor.dyes}"`)}
      ${btn('editSkinTab', '通用涂装', `data-tab="dyes" aria-pressed="${!!model.editor.dyes}"`)}
    </div>`
    if (!model.editor.dyes) {
      const skin = skinById(preview)
      const copyLabel = !uid ? '未选择实体枪械' : current === preview ? '当前武器已应用' : '应用到当前武器'
      const defaults = standard === preview ? '已设为默认外观' : '设为默认外观'
      const cards = [[null, null], ...skins].map(([id, s]) => {
        const locked = id && !q.career?.weaponSkins?.includes(id)
        const name = s?.name ?? parts[weapon].name + '基础样式'
        const status = locked ? '未解锁' : uid && current === id ? '使用中' : ''
        return btn('editSkin', `<b>${name}</b><canvas aria-hidden="true" data-weapon="${weapon}" data-skin-art="${id ?? ''}"></canvas>
          <span>${s ? '专属特效' : ''}</span><small>${standard === id ? '默认外观' : ''}</small>
          ${status ? '<i aria-label="' + status + '" title="' + status + '"></i>' : ''}`,
          `class="ws-skin-card ${locked ? 'locked' : ''} ${s ? 'special' : ''}" data-skin="${id ?? ''}" aria-pressed="${preview === id}"`)
      }).join('')
      return `<aside class="ws-skins">${tabs}<div class="ws-skin-list" data-scroll="skins-${weapon}">${cards}</div></aside>
        <div class="ws-wear"><small>${skin?.effect ?? ''}</small><div>
        ${btn('editSkinSave', available ? copyLabel : '尚未解锁', 'data-scope="copy" ' + off(!available || !uid || current === preview || model.locked))}
        ${btn('editSkinSave', defaults, 'data-scope="default" ' + off(!available || standard === preview || model.locked))}</div></div>`
    }
    const options = (name, key, values) =>
      `<h4>${name}</h4><div class="ws-swatches">${values
        .map((v, i) =>
          btn(
            'editLook',
            v,
            `data-key="${key}" data-index="${i}" aria-pressed="${(key === 'finish' ? Number(appearance.finish === 'prism') : appearance.livery[key]) === i}"`,
          ),
        )
        .join('')}</div>`
    const canSave = lookQuote(q, appearance).unlocked
    return `<aside class="ws-drawer ws-dye-editor">
      ${tabs}
      ${options('底色', 'finish', ['石墨', '棱镜'])}${options('纹理', 'pattern', patterns)}${options('点缀', 'accent', accents)}
      <p>${canSave ? '应用至所有未穿专属皮肤的枪械' : '含未解锁外观，仅供预览'}</p>
      <div>${close}${btn('editPaintSave', '应用外观', off(!canSave || model.locked) + ' class="ws-go"')}</div></aside>`
  }
  return ''
}

function slotsView(model, active, slots) {
  const { slot } = model.editor
  const { before, after } = model.report
  const ports = slots
    .map((k) => {
      const item = active[k]
      const modified = before[k]?.uid !== after[k]?.uid || before[k]?.id !== after[k]?.id
      const title = item ? parts[item.id].name : labels[k] + ' · 空位'
      return `<button data-lobby="editSlot" data-part="${k}" aria-pressed="${slot === k}" aria-label="${title}"
      title="${title}" style="--tone:${tint(item?.id)}" class="${item ? 'filled' : 'vacant'} ${modified ? 'altered' : ''}"
      ${slot && k !== slot ? 'hidden' : ''}><span>${labels[k]}</span>${art(item?.id ?? gearId(k, 1))}</button>`
    })
    .join('')
  return `<div class="sw-inspect-view" aria-hidden="true"></div><div class="ws-orbit" data-orbit aria-label="拖动旋转，滚轮缩放，双击复位"></div>
    <div class="sw-ports" ${model.editor.panel ? 'inert' : ''}>${ports}</div>`
}

function targetLabel(e, q) {
  if (e.equipped) return '已装备' + labels[e.gun ?? 'weapon'] + '　' + shortId({ uid: q.gearUids[e.gun ?? 'weapon'] })
  if (e.parent) {
    const pos = q.layout.stash.find((p) => p.uid === e.parent)
    return '仓库 ' + place(pos) + '　' + shortId(pos)
  }
  return e.preview ? '型号预览 · 未应用' : '出战配装草稿 · ' + labels[e.gun ?? 'weapon']
}

export function workshopView(model) {
  const {
    editor: e,
    report: r,
    data: { profile: q },
  } = model
  const { slot, panel, original } = e
  const design = parts[r.id].t,
    slots = slotsFor(design)
  const compact = overviewSlots(design, r.after, r.before, slot)
  const extra = slots.length - compact.length
  const active = original ? r.before : r.after
  const gear = editorGear(model, r)
  const base = editorGear({ editor: { original: true } }, r)
  const list = slot && slotOffers(model)
  const row = list?.active
  const frozen = list && !list.target.gun ? stockLocked(model) : workshopLocked(model)
  const designOnly = frozen && model.queued
  const menu = [
    ['editHome', 'edit', '改装'],
    ['editPanel', 'tune', '精校'],
    ['library', 'plan', '方案'],
    ['editPanel', 'paint', '个性化'],
  ]
  const occupied = Object.keys(active).length
  const actions = panel
    ? setup(model)
    : slot
      ? `<div class="ws-actions ws-select"><p>${list.hidden ? list.reason : row.cost ? '价格来源 · ' + row.source : row.source + '　' + shortId(row)}</p>
      ${btn('editInstall', list.previewLabel, off(original || row.disabled || list.hidden))}
      ${designOnly ? btn('editBack', '返回改装') : btn(
        'editCommit',
        (list.reason || list.label) + (row.cost && !list.reason ? price(row.cost) : ''),
        'class="ws-go" ' + (list.owned ? 'data-owned ' : '') + off(frozen || original || list.reason),
      )}
    </div>`
      : `<div class="ws-actions">
     ${r.changed && !r.ready && !designOnly ? `<p>${r.reason || '余额不足'}</p>` : ''}
     ${btn('editClear', glyph('clear') + '卸下所有配件', off(!occupied || original))}
     ${
       r.changed ||
       e.preview ||
       (!e.parent && !e.equipped && JSON.stringify(e.basePlan ?? model.draft) !== JSON.stringify(model.draft))
         ? designOnly ? btn('library', '保存方案', 'class="ws-go"') : btn(
             'editSave',
             (e.parent ? '保存组合' : e.equipped ? '保存到当前装备' : '带回配装台') +
               (r.cost ? '　' + price(r.cost) : ''),
             off(frozen || original || !r.ready) + ' class="ws-go"',
           )
         : ''
     }
    </div>`
  const tools = `<div class="ws-tools">
    ${r.changed ? btn('editReset', '重置全部') + btn('editCompare', original ? '返回预览' : '对比原件', `aria-pressed="${!!original}"`) : ''}
    ${btn('loFlip', glyph('flip') + '翻面')}
    <button data-art-open title="全屏检视　V">${glyph('eye')}检视</button>
    ${btn('recenter', '复位')}
    </div>`
  const identity = `<main class="sw-main sw-mod-view ${slot ? 'ws-choosing' : 'ws-overview'}" data-panel="${panel || ''}">
    <div class="ws-ambient"></div>
    ${slotsView(model, active, e.expanded ? slots : compact)}
    <header class="ws-top">
     ${btn('editBack', glyph('back') + (slot ? labels[slot] : '改枪台'), 'title="返回　Esc"')}
     ${queueBadge(model)}
     <div aria-label="账户余额">${price(q.credits)}</div>
    </header>
    ${
      slot
        ? shelf(model, list)
        : `<nav class="ws-modes">${menu
            .map(([action, value, text]) =>
              btn(
                action,
                glyph(value) + text,
                `data-panel="${value}" aria-pressed="${(panel || 'edit') === value}"`,
              ),
            )
            .join('')}</nav>
    <section class="ws-name"><h1>${btn('editPicker', parts[r.id].name + ' <span>切换 ▾</span>', 'class="ws-switch" title="返回选枪页"')}</h1>${btn('editStats', glyph('menu'), `aria-label="武器属性" title="武器属性" aria-expanded="${panel === 'stats'}"`)}
      ${extra ? btn('editExpand', e.expanded ? '收起空位' : '更多槽位　+' + extra, `class="ws-expand" aria-expanded="${!!e.expanded}"`) : ''}
      <small class="sw-mod-tally">${targetLabel(e, q)}　·　${original ? '原组合' : '配件'}　${occupied} 件，共 ${slots.length} 槽</small></section>`
    }
    ${slot || panel === 'stats' ? details(model, gear, base, active[slot], row) : ''}
    <div class="ws-index">${indexButton(design)}</div>
    ${tools}
    ${slot || (panel && panel !== 'paint') ? '' : btn('editTrial', '<b>靶场试用</b><span>›</span>', 'class="ws-trial"')}
    ${actions}
    <footer class="ws-status"><span data-server-state>已连接</span><span>${designOnly ? '出战配装已锁定 · 可保存方案和试用' : frozen ? '已锁定 · 请先取消准备' : original ? '正在查看原组合' : slot ? 'Esc　返回改装' : 'Esc　返回　　拖动旋转　　滚轮缩放'}</span></footer>
    ${
      e.switching
        ? `<div class="bc-discard" role="dialog" aria-modal="true" aria-label="切换枪械"><section>
      <h2>切换枪械</h2><p>切换将放弃当前未保存的改装。</p>
      ${btn('editBack', '取消')}${btn('editPicker', '放弃并切换')}</section></div>`
        : ''
    }</main>`
  return { identity }
}
