import { returnLabel } from '../online/lobbyText.js'
import { characterOf } from '../content/characters.js'
import { currency } from '../currency.js'
import { icon } from './art.js'
import { equipTile } from './overview.js'
import { occupied } from './data.js'
import { slotCount } from '../compartments.js'

export function briefing(ctx) {
  const { q, report, value, weight, locked, zones } = ctx
  const actor = characterOf(q)
  const slots = (list) => list.map((slot) => equipTile(slot, ctx)).join('')
  const cells = (d) => '余 ' + (slotCount(d) - occupied(d)) + ' 格'
  const hint = locked
    ? '已准备 · 取消准备后可调整'
    : report.reason ||
      (report.changed ? (report.cost ? '待补购　' + currency(report.cost) : '待应用 · 使用已有物资') : '')
  return `<div class="bf-identity">
     <span>${icon('armor')} ${actor.name}</span><b>${actor.callSign}</b>
     <div title="参考重量 88 千克">装备价值　${currency(value)}　　${icon('scale')} ${weight.toFixed(1)} 千克</div>
    </div>
    <section class="bf-side bf-left" aria-label="防护与携具">${slots(['helmet', 'vest', 'pack', 'rig'])}</section>
    <section class="bf-side bf-right" aria-label="装备与补给">
      ${slots(['weapon', 'secondary', 'sidearm', 'melee'])}
      <div class="bf-supplies">
       <button data-fit="supply" data-type="ammo">${icon('rounds')} 弹药配置</button>
       <button data-fit="supply" data-type="med">${icon('med')} 药品配置</button>
      </div>
      <button class="bf-pocket" data-fit="supply" data-type="all">口袋 ${cells(zones.pocket)}　·　安全箱 ${cells(zones.safe)}　›</button>
    </section>
    <div class="bf-actions bf-check">
     ${hint ? `<p role="status">${hint}</p>` : ''}
     <button data-fit="plans" title="配装方案　L" aria-keyshortcuts="L"><kbd>L</kbd> 配装方案</button>
     <button data-fit="acceptKit" class="ft-accent" ${locked ? 'disabled' : ''}>${report.changed && report.cost ? '核对补购并确认' : ctx.preparing ? '确认并准备' : '确认配装'}</button>
    </div>`
}

export function briefingFooter({ briefing, ui, report, locked }) {
  const back = briefing
    ? '返回'
    : ui.fromLobby
      ? returnLabel(ui.fromLobby)
      : ui.plans
        ? '返回方案'
        : '返回配装'
  const shortcuts = briefing
    ? `<button data-fit="warehouse"><kbd>Tab</kbd> 仓库</button>
       <button data-fit="codes">方案码</button>
       <button data-fit="ledger">配装明细</button>
       ${report.changed && !locked ? '<button data-fit="discard">恢复当前配装</button>' : ''} `
    : ''
  const hint = ui.beforeSupply ? '点击添加　·　拖动摆放' : '拖动旋转　·　滚轮缩放　·　双击复位'
  return `<footer class="ft-foot bf-foot">
    <button data-fit="back"><kbd>Esc</kbd> ${back}</button>
    ${shortcuts}
    <span>${hint}</span>
  </footer>`
}
