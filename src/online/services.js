import { items } from '../cargo.js'
import { contracts } from '../rules.js'
import { stock, requisition } from '../outpost.js'
import { money } from './inventoryView.js'
import { facilities, facilityIntent } from './facilityView.js'
import { icon } from '../icons.js'
import { settingsView } from './controlSettings.js'

const label = (id) => items[id][0]
const card = (title, hint, action, picture = '') =>
  `<section class="sv-card">${picture}<div><h3>${title}</h3><p>${hint}</p></div><div class="sv-buttons">${action}</div></section>`
const title = (label, note = '') => `<header><b>${label}</b><small>${note}</small></header>`
const link = (key, text) => `<button class="sw-btn" data-lobby="${key}">${text}</button>`
export function services(model) {
  const {
    view,
    locked,
    data: { profile: q },
  } = model
  if (view === 'base') return facilities(model)
  const operate = (kind, key, text, disabled = false) =>
    `<button class="sw-btn" data-lobby="service" data-kind="${kind}" data-key="${key}" ${locked || disabled ? 'disabled' : ''}>${text}</button>`
  const materials = (cost) =>
    Object.entries(cost)
      .map(([id, n]) => {
        const have = stock(q, id, true)
        return `<span class="${have >= n ? 'sw-mint' : ''}">${label(id)}　有 ${have}　需 ${n}</span>`
      })
      .join('　')
  let content
  if (view === 'tasks') {
    const r = requisition(q)
    const active = q.mission % contracts.length
    content =
      title('部门合约', '已完成 ' + q.mission + ' 份　·　成功撤离后自动结算') +
      contracts
        .map((_, i) => {
          const [name, goal, reward] = contracts[(active + i) % contracts.length]
          return card((i ? '后续 ' + i : '当前合约') + '　' + name, goal, money(reward), icon('card'))
        })
        .join('') +
      title('物资回收', '仅收未绑定物资　·　每两局更新') +
      card(
        r.name + '　' + money(r.amount),
        materials(r.cost),
        operate('deliver', r.period, r.paid ? '已交付' : '交付材料', r.paid || !r.can),
      ) +
      title('下期需求') +
      card(requisition(q, 1).name, materials(requisition(q, 1).cost), link('stash', '查看库存'))
  } else return settingsView(false)
  return `<article class="sw-pane sv-pane">${locked && view !== 'settings' ? '<p>取消准备后可调整物资。</p>' : ''}${content}</article>`
}
export function serviceIntent(model, button) {
  if (model.view === 'base') return facilityIntent(model, button)
  const { kind, key } = button.dataset
  const payload = { kind, revision: model.data.revision }
  payload.index = Number(key)
  const card = button.closest('.sv-card')
  return { payload, title: button.innerText, details: card.querySelector('div').innerHTML }
}
export function serviceDialog(model) {
  const { title, details } = model.intent
  return `<div class="sw-modal"><section role="dialog" aria-modal="true" aria-label="确认操作"><h2>${title}</h2>
    ${details}<div class="sw-controls">${link('cancel', '取消')}<button class="sw-cta" data-lobby="confirm">确认${title}</button></div></section></div>`
}
