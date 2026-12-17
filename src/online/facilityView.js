import { items, slots, warehouse } from '../cargo.js'
import { slotCount } from '../compartments.js'
import { tradeable, tradeSlots } from '../application/tradeRules.js'
import { upgrades } from '../rules.js'
import {
  ids, wings, nextProject, readyProject, stock, stampName, upgradeLinks, entitlement,
  recipes, craftLimit, remainingCraft, showcaseLimit, displayItems, recoveryFactor, requisition,
} from '../outpost.js'
import { icon } from '../icons.js'
import { money, art } from './inventoryView.js'

const label = (id) => items[id][0]
const badge = (id) => `<i class="fo-icon">${art(id)}</i>`
const costs = (cost) => Object.entries(cost).map(([id, n]) => label(id) + ' × ' + n).join('、')
const lines = (key) => recipes.flatMap(([owner], i) => owner === key ? [i] : [])

// Forecast with the same rules the inventory, contracts and market actually use.
function effect(q, key) {
  switch (key) {
    case 'store': return ['仓库容量', slotCount(warehouse(q)) + ' 格']
    case 'work': return ['生产上限', craftLimit(q) + ' 次']
    case 'trade': return ['寄售位', tradeSlots(q) + ' 个']
    case 'archive': return ['部门回收倍率', recoveryFactor(q).toFixed(2) + ' 倍']
    case 'gallery': return ['展位', showcaseLimit(q) + ' 个']
    default: return ['已解锁配方', lines(key).filter((i) => recipes[i][1] <= q.baseLevels[key]).length + ' 项']
  }
}

function materials(q, cost) {
  return Object.entries(cost).map(([id, n]) => {
    const have = stock(q, id)
    const missing = have < n
    const find = missing && tradeable(id)
    const tag = find ? 'button' : 'span'
    const action = find ? `data-lobby="findMaterial" data-key="${id}" title="在交易行查看${label(id)}"` : ''
    return `<${tag} class="fo-material" ${action}>${badge(id)}<span>${label(id)}</span>
      <b class="${missing ? 'sw-alert' : 'sw-mint'}">有 ${have}　需 ${n}</b>${find ? icon('forward') : ''}</${tag}>`
  }).join('')
}

function project(q, key, command) {
  const [name, symbol, , benefit] = wings[key]
  const plan = nextProject(q, key)
  const [metric, now] = effect(q, key)
  const next = plan && effect({ ...q, baseLevels: { ...q.baseLevels, [key]: plan.level } }, key)[1]
  const stamped = plan && q.stamps[plan.site] > 0
  const active = key === q.goal
  const hero = `<header class="fo-hero">
    <small class="sw-mono">Lv.${q.baseLevels[key]}　${plan ? benefit : '已满级'}</small>
    <h1>${name}</h1>
    <div>${metric}　<b>${now}</b>${plan ? `${icon('forward')}<strong>${next}</strong>` : ''}</div>
    <i>${icon(symbol)}</i>
  </header>`
  if (!plan) return hero
  return hero + `<section class="fo-upgrade">
    <h3>升级材料</h3>
    <div class="fo-needs">${materials(q, plan.materials)}</div>
    <div class="fo-stamp">${icon('card')}<div><b>${stampName(plan.site)}</b>
      <small>${stamped ? '升级时消耗一张' : '搜索该区域的验收点并成功撤离'}</small></div>
      <b class="${stamped ? 'sw-mint' : 'sw-alert'}">${stamped ? `已有 ${q.stamps[plan.site]} 张` : '缺 1 张'}</b></div>
    <div class="sw-line fo-price"><span>升级费用</span>${plan.price ? money(plan.price) : '免费'}</div>
    <div class="sw-controls">
      ${command('track', active ? '' : key, active ? '取消追踪' : '追踪材料')}
      ${command('upgrade', key, q.credits < plan.price ? '余额不足' : '升级至 Lv.' + plan.level, !readyProject(q, key), true)}
    </div>
  </section>`
}

function production(q, key, command) {
  const left = remainingCraft(q)
  return `<h3>物资制造 <small>剩余 ${left} 次，共 ${craftLimit(q)} 次</small></h3>` +
    lines(key).map((i) => {
      const [, lv, cost, id, n] = recipes[i]
      const locked = q.baseLevels[key] < lv
      const short = Object.entries(cost).some(([k, count]) => stock(q, k) < count)
      const action = locked ? 'Lv.' + lv + ' 解锁' : !left ? '次数用尽' : short ? '缺材料' : '制造'
      return `<div class="fo-recipe">
        <div class="sw-line">${badge(id)}<b>${label(id)} × ${n}</b>
        ${command('craft', i, action, locked || left < 1 || short)}</div>
        <div class="fo-needs">${materials(q, cost)}</div>
      </div>`
    }).join('') + '<p>全基地共用次数，成功撤离后重置。成品入库后绑定。</p>'
}

function utility(q, key, command) {
  const jump = (dest, title) => `<button class="sw-btn" data-lobby="${dest}">${title} ${icon('forward')}</button>`
  if (key === 'gallery') {
    const used = Object.keys(q.exhibits).length
    const limit = showcaseLimit(q)
    return `<h3>藏品展示 <small>已用 ${used} 个，共 ${limit} 个</small></h3>` + displayItems.map((id) => {
      const shown = !!q.exhibits[id]
      return `<div class="sw-line fo-exhibit">${badge(id)}<span>${label(id)}
        <small>${shown ? '展示中' : '可用 ' + stock(q, id)}</small></span>
        ${command('exhibit', id, shown ? '收回' : '展示', !shown && (!stock(q, id) || used >= limit))}</div>`
    }).join('')
  }
  if (key === 'store')
    return `<h3>物资存放</h3><div class="fo-use">已用 <b>${slots(q.stash)}</b> 格，共 ${slotCount(warehouse(q))} 格</div>${jump('stash', '整理仓库')}`
  if (key === 'trade')
    return `<h3>玩家寄售</h3><div class="fo-use">可同时上架 <b>${tradeSlots(q)}</b> 件物资</div>${jump('market', '前往交易行')}`
  if (key === 'archive') {
    const r = requisition(q)
    return `<h3>部门回收 <small>${r.paid ? '本期已交付' : '本期需求'}</small></h3>
      <div class="fo-use">${r.name}　${money(r.amount)}</div><p>${costs(r.cost)}，仅收未绑定物资。</p>${jump('tasks', '前往部门')}`
  }
  return production(q, key, command)
}

function training(q, key, command) {
  const i = upgradeLinks.indexOf(key)
  if (i < 0) return ''
  const [name, bonus, price, max] = upgrades[i]
  const lv = q.levels[i]
  const cost = price * (lv + 1)
  const required = entitlement(q, i)
  const reason = required ? '需要' + required : q.credits < cost ? '余额不足' : ''
  return `<section class="fo-training"><h3>${name} <small>Lv.${lv}　上限 ${max}</small></h3>
    <p>每级效果　${bonus}</p>${lv === max ? '' : `<div class="sw-line">${money(cost)}
    ${command('benefit', i, reason || '提升至 Lv.' + (lv + 1), !!reason)}</div>`}</section>`
}

export function facilities({ data: { profile: q }, facility, locked }) {
  const key = ids.includes(facility) ? facility : ids[0]
  const command = (kind, value, title, off = false, primary = false) =>
    `<button class="${primary ? 'sw-cta' : 'sw-btn'}" data-lobby="service" data-kind="${kind}" data-key="${value}" ${locked || off ? 'disabled' : ''}>${title}</button>`
  const list = ids.map((id) => {
    const [name, symbol] = wings[id]
    const tag = readyProject(q, id) ? '可升级' : q.goal === id ? '追踪中' : ''
    return `<button data-lobby="facility" data-key="${id}" aria-pressed="${key === id}">${icon(symbol)}
      <span>${name}<small>Lv.${q.baseLevels[id]}</small></span>${tag ? `<em>${tag}</em>` : ''}</button>`
  }).join('')
  return `<article class="fo-base">
    <nav class="fo-nav" aria-label="基地设施" data-scroll="facilities" data-band="facilities">${list}</nav>
    <div class="fo-detail" data-scroll="facility-${key}">
      <section class="fo-project">${project(q, key, command)}</section>
      <section class="fo-tools">
        ${locked ? '<p class="sw-alert">请取消准备后再调整基地</p>' : ''}
        ${utility(q, key, command)}${training(q, key, command)}
      </section>
    </div></article>`
}

// Rebuild the confirmation from profile data, never copy interactive rows into a dialog.
export function facilityIntent({ data: { profile: q, revision } }, { dataset: { kind, key } }) {
  const payload = { kind, revision }
  if (kind === 'track') return { payload: { ...payload, key: key || null } }
  if (kind === 'exhibit') return { payload: { ...payload, key, remove: !!q.exhibits[key] } }
  const i = Number(key)
  if (kind === 'craft') {
    const [, , cost, id, n] = recipes[i]
    return { payload: { ...payload, index: i }, title: '制造', message: label(id) + ' × ' + n + ' 已入库',
      details: `<h3>${label(id)} × ${n}</h3><p>消耗${costs(cost)}和 1 次生产机会，成品入库后绑定。</p>` }
  }
  if (kind === 'benefit') {
    const [name, effect, cost] = upgrades[i]
    const lv = q.levels[i] + 1
    return { payload: { ...payload, index: i }, title: '提升', details: `<h3>${name}　Lv.${lv}</h3><p>${effect}　${money(cost * lv)}</p>` }
  }
  const p = nextProject(q, key)
  return { payload: { ...payload, key, level: p.level }, title: '升级设施',
    details: `<h3>${p.name}　Lv.${p.level}</h3><p>消耗${costs(p.materials)}、${stampName(p.site)} × 1</p><p>费用　${p.price ? money(p.price) : '免费'}</p>` }
}
