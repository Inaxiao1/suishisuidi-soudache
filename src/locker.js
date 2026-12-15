import { paintDial } from './tumbler.js'
import { dialAligned } from './simulation/calibration.js'
import { advanceSearch } from './simulation/loot.js'
import { benchAction } from './kitUI.js'
import { equipLoot } from './kit.js'
import { armoryAction } from './armoryUI.js'
import { drawOps, zones } from './operations.js'
import { exchangeAction } from './exchangeUI.js'
import { loadoutAction } from './loadouts.js'
import { baseAction, baseConfirm } from './baseActions.js'
import { entitlement, upgradeLinks } from './outpost.js'
import { entries } from './basin.js'
import { buy, newPlayer } from './rules.js'
import {
  items,
  prices,
  layout,
  contents,
  canPack,
  arrange,
  transfer,
  remove,
  fits,
  size,
  worth,
  quote,
  equipPlan,
  buySupply,
} from './cargo.js'
import { el, cash } from './hud.js'

export function createLocker(s, go, info, save, sound) {
  const { raid } = s,
    q = raid.profile,
    root = el('ops')
  let drag = null
  function cancel() {
    drag?.ghost?.remove()
    drag?.patch?.remove()
    drag = null
  }
  function repaint() {
    const scroll = Array.from(root.querySelectorAll('.op-scroll'), (d) => d.scrollTop)
    drawOps(s)
    root.querySelectorAll('.op-scroll').forEach((d, i) => (d.scrollTop = scroll[i] || 0))
  }
  root.addEventListener('input', (e) => {
    if (e.target.id === 'splitAmount' && s.modal?.kind === 'split') {
      const m = s.modal
      m.count = e.target.valueAsNumber
      el('opCount').textContent = m.count + ' 件'
      if (m.price)
        root.querySelector('[data-action="confirmOp"]').textContent =
          m.label + ' ◈ ' + cash(m.price * m.count)
      return
    }
    if (e.target.id !== 'stashQuery' || e.isComposing) return
    s.batchSale?.clear()
    s.stockQuery = e.target.value
    const pos = e.target.selectionStart
    s.pick = null
    repaint()
    const field = el('stashQuery')
    field.focus({ preventScroll: true })
    field.setSelectionRange(pos, pos)
  })
  function done(message, effect = 'pickup') {
    s.pick = s.modal = null
    if (s.page !== 'bag') {
      save()
      raid.p = Object.assign(newPlayer(q), entries[raid.entry], { dispatch: raid.manifest })
    } else raid.emit('checkpoint')
    if (effect) sound.effect(effect)
    repaint()
    if (message) info(message)
  }
  function allowed(from, id, to) {
    if (!to) return false
    if (from.zone === 'stash' && to.zone !== 'stash' && !canPack(id)) return false
    if (to.zone === 'contents' && from.zone !== 'contents' && s.opened.revealed < s.opened.contents.length)
      return false
    return true
  }
  function move(pick, dest, at) {
    const z = zones(s),
      from = z[pick.zone],
      id = contents(from)[pick.i]
    if (!id) return
    if (pick.zone === 'stash' && dest !== 'stash' && !canPack(id))
      return info('收藏品可出售，只有补给和门卡可以带入')
    if (dest === 'contents' && !allowed(from, id, z.contents)) return info('等待搜索完毕后可放回')
    const options =
      dest === 'auto' ? (canPack(id) ? ['rig', 'pocket', 'pack'] : ['pack', 'pocket', 'rig']) : [dest]
    const target = options.find((name) => allowed(from, id, z[name]) && transfer(from, pick.i, z[name], at))
    if (!target) return info('需要连续空格，可拖动时按 R 旋转')
    if (target !== pick.zone) {
      if (pick.zone === 'contents') s.opened.revealed--
      if (target === 'contents') s.opened.revealed++
    }
    done()
  }
  function rotate() {
    const pick = s.pick
    if (!pick) return
    const grid = zones(s)[pick.zone],
      id = contents(grid)[pick.i],
      at = layout(grid)[pick.i]
    if (!id || !at) return
    let next = { ...at, rot: !at.rot }
    if (!fits(grid, id, at.x, at.y, !at.rot, pick.i)) {
      const [w, h] = size(id, !at.rot)
      let nearest = Infinity
      for (let y = 0; y <= grid.rows - h; y++)
        for (let x = 0; x <= grid.cols - w; x++) {
          const score = Math.abs(x - at.x) + Math.abs(y - at.y)
          if (score < nearest && fits(grid, id, x, y, !at.rot, pick.i)) {
            next = { ...next, x, y }
            nearest = score
          }
        }
    }
    if (transfer(grid, pick.i, grid, next)) done()
    else info('当前区域没有可旋转的空间')
  }
  function showDrag(x, y) {
    const d = drag
    d.x = x
    d.y = y
    d.patch?.remove()
    d.grid = document.elementFromPoint(x, y)?.closest('.op-grid')
    const grid = d.grid ?? d.node.parentElement
    const rect = grid.getBoundingClientRect()
    const zone = zones(s)[grid.dataset.zone]
    const cell = rect.width / zone.cols
    const [w, h] = size(d.id, d.rot)
    const left = x - (w * cell) / 2,
      top = y - (h * cell) / 2
    const ghost = (d.ghost ??= d.node.cloneNode(true))
    ghost.classList.add('drag-proxy')
    ghost.removeAttribute('data-slot')
    ghost.style.cssText +=
      ';--cell:' +
      cell +
      'px;--tilt:' +
      (d.rot ? '90deg' : '0deg') +
      ';--w:' +
      w +
      ';--h:' +
      h +
      ';left:' +
      left +
      'px;top:' +
      top +
      'px;'
    if (!ghost.isConnected) root.append(ghost)
    if (!d.grid) return
    const gx = Math.floor((x - rect.left) / cell - (w - 1) * 0.5)
    const gy = Math.floor((y - rect.top) / cell - (h - 1) * 0.5)
    d.pos = { x: gx, y: gy, rot: d.rot }
    const from = zones(s)[d.zone]
    const ok =
      allowed(from, d.id, zone) &&
      fits(zone, d.id, gx, gy, d.rot, contents(from) === contents(zone) ? d.i : -1)
    const patch = (d.patch = document.createElement('i'))
    patch.className = 'placement' + (ok ? '' : ' bad')
    patch.style.cssText = '--w:' + w + ';--h:' + h + ';--x:' + gx + ';--y:' + gy
    grid.append(patch)
  }
  root.addEventListener('pointerdown', (e) => {
    const node = e.target.closest('[data-slot]')
    if (!node || s.modal || drag || !node.parentElement.hasAttribute('data-zone')) return
    const zone = node.parentElement.dataset.zone,
      i = Number(node.dataset.slot),
      grid = zones(s)[zone]
    if (!grid || !Number.isInteger(i) || i < 0) return
    if (s.batchSale && zone === 'stash') {
      if (layout(grid)[i]?.locked) return info('已锁定的物品不能回收')
      if (s.batchSale.has(i)) s.batchSale.delete(i)
      else s.batchSale.add(i)
      repaint()
      return
    }
    if (e.button === 2) {
      return move(
        { zone, i },
        zone === 'stash' || zone === 'safe' || zone === 'contents'
          ? 'auto'
          : s.page === 'bag'
            ? 'safe'
            : 'stash',
      )
    }
    if (e.button !== 0) return
    drag = { node, zone, i, id: contents(grid)[i], rot: layout(grid)[i].rot, x: e.clientX, y: e.clientY }
    e.preventDefault()
  })
  document.addEventListener('pointermove', (e) => {
    if (drag && (drag.ghost || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5))
      showDrag(e.clientX, e.clientY)
  })
  document.addEventListener('pointercancel', cancel)
  document.addEventListener('pointerup', (e) => {
    if (!drag || e.button !== 0) return
    const d = drag
    if (d.ghost) showDrag(e.clientX, e.clientY)
    cancel()
    const pick = { zone: d.zone, i: d.i }
    if (d.ghost) {
      if (d.grid) move(pick, d.grid.dataset.zone, d.pos)
      return
    }
    if (d.zone === 'contents') move(pick, 'auto')
    else {
      s.pick = s.pick?.zone === d.zone && s.pick.i === d.i ? null : pick
      sound.effect('menu')
      repaint()
    }
  })
  function confirm() {
    const m = s.modal
    if (!m) return
    if (baseConfirm(s, { done, info })) return
    if (m.kind === 'plan' && equipPlan(q, m.index)) return done('整备完成', 'equip')
    if (m.kind === 'order' && buySupply(q, m.id, m.count))
      return done('已存入仓库　' + items[m.id][0] + ' × ' + m.count)
    info('余额或仓库空间不足')
  }
  function action(a, raw) {
    if (benchAction(s, a, raw, { done, repaint, go, info })) return true
    if (['ready', 'loadout', 'market', 'missions', 'base', 'exchange'].includes(a)) {
      go(a)
      return true
    }
    const context = { done, repaint, go, info }
    if (armoryAction(s, a, raw, context)) return true
    if (s.page === 'exchange' && exchangeAction(s, a, raw, context)) return true
    if (s.page === 'loadout' && loadoutAction(s, a, raw, context)) return true
    if (baseAction(s, a, raw, context)) return true
    const i = Number(raw),
      pick = s.pick,
      b = s.opened,
      z = zones(s),
      grid = z[pick?.zone]
    if (drag) cancel()
    switch (a) {
      case 'sortStore':
      case 'sortKit': {
        const grids = a === 'sortStore' ? [z.stash] : [z.rig, z.pocket, z.pack, z.safe]
        if (arrange(grids, true)) done('整理完成')
        else info('保留现有布局')
        break
      }
      case 'plan': {
        const { price, missing } = quote(q, i)
        s.modal = {
          name: ['轻装机动', '常规探索', '深区回收'][i],
          kind: 'plan',
          index: i,
          price,
          label: '确认整备',
          note:
            '现有随身物资退回仓库，保险箱保持不变。' +
            (missing.length
              ? '需补购 ' + missing.map((id) => items[id][0]).join('、') + '。'
              : '无需额外购买。') +
            (price > q.credits ? ' 余额不足。' : ''),
        }
        repaint()
        break
      }
      case 'order':
        s.modal = {
          name: '采购　/　' + items[raw][0],
          note: '购买后存入仓库，可在配装中带入行动。',
          kind: 'order',
          price: prices[raw],
          id: raw,
          count: 1,
          label: '确认购买',
        }
        repaint()
        break
      case 'qty':
        s.modal.count = Math.max(
          s.modal.kind === 'reserve' ? 0 : 1,
          Math.min(
            s.modal.max ?? (s.modal.kind === 'reserve' ? 99 : 20),
            s.modal.count + (raw === 'inc' ? 1 : -1),
          ),
        )
        repaint()
        break
      case 'confirmOp':
        confirm()
        break
      case 'dismiss':
        s.modal = null
        repaint()
        break
      case 'buy':
        if (entitlement(q, i)) return baseAction(s, 'wing', upgradeLinks[i], context)
        if (buy(q, i)) done('永久整备已升级')
        break
      case 'skin':
        q.finish = raw
        done('外观已装备', 'equip')
        break
      case 'rotate':
        rotate()
        break
      case 'carry':
      case 'unsafe':
      case 'take':
        move(pick, 'auto')
        break
      case 'return':
        move(pick, 'stash')
        break
      case 'secure':
        move(pick, 'safe')
        break
      case 'drop':
        if (b) move(pick, 'contents')
        else {
          const brought = layout(grid)[pick.i]
          raid.dropItem(remove(grid, pick.i), brought)
          done('物资已放在脚边')
        }
        break
      case 'wearLoot': {
        if (s.page !== 'bag' || grid?.key !== 'bag' || grid.owner !== raid.p) break
        const id = raid.p.bag[pick.i]
        const error = equipLoot(raid.p, pick.i)
        if (error) info(error)
        else done('已装备　' + items[id][0], 'equip')
        break
      }
      case 'use':
        if (raid.use(pick.i, grid.key)) done('补给已使用', null)
        else info('护甲已满')
        break
      case 'takeAll':
        if (!b) break
        if (b.revealed < b.contents.length) b.auto = !b.auto
        else raid.takeAll(b)
        s.pick = null
        repaint()
        break
      case 'stopDial':
        stopDial()
        break
      default:
        return false
    }
    return true
  }
  function keys(k) {
    if (k === 'Escape' && s.page === 'stash' && (s.batchSale || s.showMail) && !s.modal) {
      s.batchSale = null
      s.showMail = false
      repaint()
      return true
    }
    if (s.modal) {
      if (k === 'Escape') action('dismiss')
      if (k === 'Enter' && !root.querySelector('[data-action="confirmOp"]').disabled) confirm()
      return true
    }
    if (s.page === 'decode' && k === 'Space') {
      stopDial()
      return true
    }
    if (drag && k === 'Escape') {
      cancel()
      return true
    }
    if (['bag', 'stash', 'loadout'].includes(s.page) && k === 'KeyR') {
      if (drag) {
        drag.rot = !drag.rot
        showDrag(drag.x, drag.y)
      } else rotate()
      return true
    }
    return false
  }
  // The column is a cyclic strip. Input and drawing use the same clock.
  const interval = 0.36
  const offset = (b, j) => b.dialTime / interval + j * 2.1 - 2.7
  function dial(b, dt) {
    b.dialTime = (b.dialTime ?? 0) + dt
    b.locks ??= 0
    b.symbols ??= Array.from({ length: 5 }, () =>
      Array.from({ length: 7 }, () => '24379QCLHTVY'[Math.floor(Math.random() * 12)]),
    )
    paintDial(root, b, (j) => offset(b, j))
  }
  function stopDial() {
    const b = s.opened
    if (!b || s.page !== 'decode') return
    dial(b, 0)
    const phase = offset(b, b.locks)
    if (!dialAligned(phase)) {
      info('错过中线 · 等待下一轮')
      sound.play(175, 87, 0.12, 0.09)
      return
    }
    el('toast').hidden = true
    sound.play(520 + b.locks * 140, 990, 0.11, 0.07)
    if (++b.locks === 5) {
      b.unlocked = true
      raid.search(b, b.auto)
    } else dial(b, 0)
  }
  function tick(dt) {
    const b = s.opened
    if (!b) return
    if (s.page === 'decode') return dial(b, dt)
    if (s.page !== 'bag' || drag || b.revealed >= b.contents.length) return
    const search = advanceSearch(b, dt)
    if (!search) return
    const bar = el('scanBar')
    if (bar) bar.style.width = search.progress * 100 + '%'
    const { id } = search
    if (!id) return
    sound.play(580 + items[id][3] * 145, 850, 0.07, 0.045)
    if (b.auto && b.revealed === b.contents.length) {
      b.auto = false
      raid.takeAll(b)
    }
    repaint()
  }
  return { keys, action, tick, cancel }
}
