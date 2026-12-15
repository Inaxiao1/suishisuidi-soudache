import { stageCarry } from './carryPlan.js'
import { selected, rackOf, defaultRack, library, isDesign } from './armory.js'
import { packingList } from './packingList.js'
import { arrange, withdraw, deposit, personal, metadata, packs } from './cargo.js'
import { orderForKit, fees } from './exchange.js'
import { gearOffer } from './application/procurement.js'
import { ensureCopies, packedGear, validUid } from './equipmentCopies.js'
import {
  kitSlots,
  compatible,
  designOf,
  itemForDesign,
  wearSlots,
  accessorySlots,
  labels,
  parts,
  gearId,
  gearOf,
  validGear,
  lifeOf,
  integrity,
  kitValue,
  magSize,
  armorBonus,
} from './kitCatalog.js'
export function outfit(q) {
  return { gear: gearOf(q) }
}
// Two cosmetic slots live outside inventory. They confer no gear or currency.
export function appearanceOf(q) {
  return { melee: selected(q, 'melee').id, special: q.showSpecial ? selected(q, 'special').id : null }
}
export function validAppearance(look) {
  return (
    !!look &&
    !Array.isArray(look) &&
    isDesign(look.melee) &&
    library[look.melee].slot === 'melee' &&
    (look.special === null || (isDesign(look.special) && library[look.special].slot === 'special'))
  )
}
export function syncRack(q) {
  const g = gearOf(q)
  q.collection = {
    ...rackOf(q),
    primary: designOf('weapon', g.weapon)?.id ?? defaultRack.primary,
    sidearm: designOf('sidearm', g.sidearm)?.id ?? defaultRack.sidearm,
  }
}
export function encodeKit(plan) {
  if (!validGear(plan?.gear)) return ''
  const g = plan.gear
  const legacy = g.muzzle <= 2 && g.support <= 1 && kitSlots.slice(9).every((k) => !g[k])
  const digits = kitSlots
    .slice(1, legacy ? 9 : undefined)
    .map((k) => g[k])
    .join('')
  return (legacy ? 'DL2-' : 'DL3-') + String(g.weapon).padStart(2, '0') + '-' + digits
}
export function decodeKit(text) {
  if (typeof text !== 'string') return null
  const code = text.trim().toUpperCase()
  // DL17 supported exactly 24 original designs. Later additions must not
  // turn formerly invalid legacy codes into valid purchases.
  const legacy = /^DL17-(\d{2})-([0-3]{8})$/.exec(code)
  if (legacy && +legacy[1] > 0 && +legacy[1] <= 24) {
    const gear = gearOf(null)
    gear.weapon = +legacy[1]
    ;['helmet', 'vest', 'rig', 'pack'].forEach((k, i) => (gear[k] = +legacy[2][4 + i]))
    return { gear }
  }
  const m = /^DL([23])-(\d{2})-(\d+)$/.exec(code)
  if (!m || m[3].length !== (m[1] === '2' ? 8 : kitSlots.length - 1)) return null
  const gear = gearOf(null)
  gear.weapon = +m[2]
  for (const [i, ch] of [...m[3]].entries()) gear[kitSlots[i + 1]] = +ch
  if (m[1] === '2' && (gear.muzzle > 2 || gear.support > 1)) return null
  return validGear(gear) ? { gear } : null
}
export const storedKits = (q) => Array.from({ length: 4 }, (_, i) => decodeKit(q.kitPlans?.[i]))
export function writeKit(q, i, plan) {
  if (!Number.isInteger(i) || i < 0 || i >= 4 || (plan !== null && !validGear(plan?.gear))) return false
  const book = storedKits(q).map(encodeKit)
  book[i] = encodeKit(plan)
  q.kitPlans = book
  return true
}

// Convert retired stock only once. Keep existing armour, packs, tradable
// goods, the active gallery choice and all previous plan slots.
const retired = {
  shell: [0, 810, 2900, 11800],
  tag: [0, 650, 2200, 8150],
  charm: [0, 600, 2950, 9500],
  light: [0, 720, 2450, 9600],
}
function oldPrice(id) {
  const match = /^mod(shell|tag|charm|light)([123])$/.exec(id)
  return match ? retired[match[1]][match[2]] : 0
}
export function initGear(q, fresh = false) {
  if (q.equipmentVersion === 2) return 0
  let credit = 0
  const old = q.gear || {}
  for (const k of Object.keys(retired)) credit += oldPrice('mod' + k + old[k])
  for (const [owner, key] of [
    [q, 'stash'],
    [q, 'prepared'],
    [q, 'secured'],
    [q.pending, 'secured'],
  ]) {
    if (!Array.isArray(owner?.[key])) continue
    for (let i = owner[key].length - 1; i >= 0; i--) {
      const value = oldPrice(owner[key][i])
      if (!value) continue
      credit += value
      owner[key].splice(i, 1)
      owner.layout?.[key]?.splice(i, 1)
    }
  }
  for (const list of [q.inbox, q.exchange?.orders]) {
    if (!Array.isArray(list)) continue
    for (let i = list.length - 1; i >= 0; i--) {
      const value = oldPrice(list[i]?.id)
      if (value) {
        credit +=
          value +
          (Number.isSafeInteger(list[i].deposit)
            ? list[i].deposit
            : fees(list[i].price, list[i].term)?.deposit || 0)
        list.splice(i, 1)
      }
    }
  }
  q.gear = gearOf(q)
  if (!q.pending) {
    q.gear.weapon = itemForDesign(selected(q)).t
    if (!fresh && q.collection?.sidearm != null) q.gear.sidearm = itemForDesign(selected(q, 'sidearm')).t
  }
  q.credits += credit
  if (credit) q.retiredCredit = credit
  if (q.kitPlans) q.kitPlans = storedKits(q).map(encodeKit)
  if (q.lastKit) q.lastKit = encodeKit(decodeKit(q.lastKit))
  q.equipmentVersion = 2
  syncRack(q)
  return credit
}
export function available(q, id) {
  const copy = []
  q.stash.forEach((v, i) => {
    const at = q.layout?.stash?.[i]
    if (v === id && !at?.locked) copy.push({ i, bound: !!at?.bound, life: integrity(at?.condition) })
  })
  return copy.sort((a, b) => b.life - a.life || Number(b.bound) - Number(a.bound))
}
export const refreshCost = (k, t, n) =>
  wearSlots.includes(k) ? Math.ceil((parts[gearId(k, t)]?.value || 0) * (100 - n) * 0.004) : 0

// A direct selection previews that copy as it is stored. In contrast, an
// imported template explicitly specifies every desired slot.
export function selectCopy(q, plan, k, t, index) {
  plan.pick ??= {}
  if (Number.isInteger(index)) plan.pick[k] = index
  else delete plan.pick[k]
  plan.gear[k] = t
  if (k !== 'weapon') return
  const worn = t === q.gear?.weapon && !Number.isInteger(index)
  const from = index ?? (t && !worn ? available(q, gearId(k, t))[0]?.i : undefined)
  const attached = q.layout?.stash?.[from]?.attached
  for (const slot of accessorySlots) {
    delete plan.pick[slot]
    plan.gear[slot] = worn ? q.gear[slot] : (parts[attached?.[slot]?.id]?.t ?? 0)
  }
}

// Never send mutable warehouse indices as part of a share code. Resolve
// private copy IDs against the locked server profile at the quoted revision.
export function selectedCopies(q, plan) {
  return Object.fromEntries(
    Object.entries(plan.pick ?? {}).map(([k, i]) => [k, q.layout.stash[i]?.uid ?? null]),
  )
}
export function resolveCopies(q, plan, selection) {
  if (!selection || typeof selection !== 'object' || Array.isArray(selection)) return false
  const pick = {}
  for (const [k, uid] of Object.entries(selection)) {
    if (!kitSlots.includes(k) || !plan.gear[k] || !validUid(uid)) return false
    const i = q.layout.stash.findIndex((pos) => pos.uid === uid)
    if (i < 0 || q.layout.stash[i].locked || q.stash[i] !== gearId(k, plan.gear[k])) return false
    pick[k] = i
  }
  plan.pick = pick
  return true
}

function stageKit(q, plan) {
  if (!validGear(plan?.gear) || q.pending) return null
  const next = structuredClone(q),
    old = gearOf(q)
  const lines = [],
    returns = [],
    errors = [],
    sourceIndices = q.stash.map((_, i) => i)
  let cost = 0,
    mail = 0,
    changed = false
  const condition = {}
  const swapParent = old.weapon !== plan.gear.weapon || Number.isInteger(plan.pick?.weapon)
  const uids = { ...q.gearUids }
  let incoming
  for (const k of kitSlots) {
    const t = plan.gear[k],
      id = gearId(k, t),
      part = parts[id]
    let life = 100
    const request = plan.pick?.[k]
    const specific = Number.isInteger(request)
    const nested = swapParent && accessorySlots.includes(k)
    const child = incoming?.[k]
    const previous = nested ? (parts[child?.id]?.t ?? 0) : old[k]
    if (nested) {
      delete uids[k]
      if (child && t === previous && !specific) {
        uids[k] = child.uid
        lines.push({ k, id, type: '随整件取用', cost: 0, uid: child.uid })
      }
    }
    if (previous !== t || specific) {
      changed = true
      delete uids[k]
      if (previous) returns.push(nested ? child : packedGear(q, k))
      if (specific && !t) return null
      if (t) {
        const list = available(next, id)
        const copy = specific ? list.find((v) => sourceIndices[v.i] === request) : list[0]
        if (copy) {
          life = copy.life
          const item = withdraw(next, copy.i)
          uids[k] = item.uid
          if (k === 'weapon') incoming = item.attached
          const [from] = sourceIndices.splice(copy.i, 1)
          lines.push({ k, id, type: '取用库存', cost: 0, from, life, bound: copy.bound, uid: item.uid })
        } else if (specific) errors.push('所选库存已变化')
        else {
          life = plan.orderLife?.[k] ?? 100
          const ticket = gearOffer(next, id, life)
          if (!ticket) {
            errors.push(part.name + ' 本期售罄')
            lines.push({ k, id, type: '本期售罄', cost: 0, life })
          } else {
            if (ticket.marketOrder) life = ticket.life
            cost += ticket.cost
            lines.push({
              k,
              id,
              type: '交易所',
              cost: ticket.cost,
              available: ticket.available,
              ...(ticket.marketOrder ? { marketOrder: ticket.marketOrder } : {}),
              ...(life < 100 ? { life } : {}),
            })
            if (ticket.marketOrder) next.credits -= ticket.cost
            else if (!orderForKit(next, id, life)) errors.push('余额不足')
          }
        }
      } else lines.push({ k, id: gearId(k, previous), type: '卸下', cost: 0 })
    } else life = t ? lifeOf(q, k) : 100
    if (t && wearSlots.includes(k)) {
      if (plan.refresh?.[k] === true && life < 100) {
        const price = refreshCost(k, t, life)
        cost += price
        next.credits -= price
        life = 100
        changed = true
        lines.push({ k, id, type: '恢复耐久', cost: price })
      }
      condition[k] = life
    }
  }
  next.gear = gearOf(plan)
  next.gearUids = uids
  next.condition = condition
  syncRack(next)
  if (plan.appearance !== undefined) {
    const look = plan.appearance
    if (!validAppearance(look)) return null
    const prev = appearanceOf(q)
    if (prev.melee !== look.melee || prev.special !== look.special) {
      changed = true
      next.collection.melee = look.melee
      next.showSpecial = look.special !== null
      if (next.showSpecial) next.collection.special = look.special
    }
  }
  const carry = stageCarry(next, q, sourceIndices, plan.moves)
  if (!carry) return null
  cost += carry.cost ?? 0
  if (q.credits < cost) errors.push('余额不足')
  if (carry.error) errors.push(carry.error)
  if (carry.jobs?.length) changed = true
  for (const item of returns) if (!deposit(next, item.id, item)) mail++
  const reason = [...new Set(errors)].join('、')
  const report = {
    ...(plan.appearance ? { appearance: appearanceOf(next) } : {}),
    cost,
    moves: carry.jobs ?? [],
    lines,
    returns,
    mail,
    condition,
    reason,
    changed,
    ready: changed && !reason,
    code: encodeKit(plan),
    round: q.runs,
    before: encodeKit(outfit(q)),
    worn: q.gearUids ? { ...q.gearUids } : {},
    wallet: q.credits,
  }
  return { report, next, refs: carry.refs }
}
export const previewKit = (q, plan) => stageKit(q, plan)
export const kitQuote = (q, plan) => stageKit(q, plan)?.report
export function applyKit(q, plan, ticket) {
  const staged = stageKit(q, plan)
  if (!staged?.report.ready || JSON.stringify(ticket) !== JSON.stringify(staged.report)) return false
  ensureCopies(staged.next)
  for (const key of [
    'credits',
    'gear',
    'gearUids',
    'copyVersion',
    'condition',
    'collection',
    'showSpecial',
    'layout',
    'stash',
    'prepared',
    'secured',
    'inbox',
    'exchange',
  ]) {
    if (Object.hasOwn(staged.next, key)) q[key] = staged.next[key]
  }
  return true
}
// Only copies in the ordinary bag are eligible. Stage the swap on private
// arrays so reducing a pack's size can never strand or delete another item.
export function equipLoot(p, i) {
  const part = Number.isInteger(i) && i >= 0 && parts[p.bag[i]]
  const origin = p.layout.bag[i]
  if (!part || !origin || origin.locked) return '请先选中背包里的可用装备'
  const { k, t } = part,
    gear = gearOf(p),
    old = gear[k]
  if (accessorySlots.includes(k) && !gear.weapon) return '主武器栏为空，配件保留在背包'
  if (accessorySlots.includes(k) && !compatible(gear.weapon, k, t)) return '当前型号不支持这件配件'
  if ((k === 'mag' || k === 'weapon') && (p.reload || p.switching)) return '当前动作结束后再换装'
  gear[k] = t
  const uids = { ...p.gearUids, [k]: origin.uid }
  const found = { ...p.gearFound, [k]: !origin.brought }
  if (k === 'weapon') {
    for (const slot of accessorySlots) {
      const item = origin.attached?.[slot]
      gear[slot] = parts[item?.id]?.t ?? 0
      delete uids[slot]
      if (item) uids[slot] = item.uid
      found[slot] = !!item && !item.brought
    }
  }
  const bag = p.bag.slice(),
    layout = { bag: p.layout.bag.slice() }
  const draft = { bag, layout, gear, capacity: p.capacity, carrierLayout: p.carrierLayout }
  if (old) {
    bag[i] = gearId(k, old)
    layout.bag[i] = {
      x: origin.x,
      y: origin.y,
      rot: origin.rot,
      zone: origin.zone,
      ...metadata(packedGear(p, k, true)),
    }
  } else {
    bag.splice(i, 1)
    layout.bag.splice(i, 1)
  }
  const grids = packs(draft)
  if (!arrange(grids) && !arrange(grids, true)) return '换装后空间不足，请先腾出背包格子'
  if (wearSlots.includes(k)) {
    const before = armorBonus(p.gear, p.condition)
    const condition = { ...p.condition, [k]: integrity(origin.condition) }
    const after = armorBonus(gear, condition)
    p.maxArmor = p.armorBase + after
    p.armor = Math.max(0, Math.min(p.maxArmor, p.armor + after - before))
    p.condition = condition
  }
  if (k === 'weapon' || k === 'mag') {
    p.magSize = magSize(gear)
    p.reserve += Math.max(0, p.ammo - p.magSize)
    p.ammo = Math.min(p.ammo, p.magSize)
  }
  p.bag = bag
  p.layout.bag = layout.bag
  if(p.gear?.weapon!==gear.weapon||p.gear?.device!==gear.device)p.moduleOn=false
  p.gear = gear
  p.gearUids = uids
  p.gearFound = found
  syncRack(p)
  return ''
}
export const foundOnBody = (p) =>
  kitSlots.filter((k) => p.gearFound?.[k] && p.gear?.[k]).map((k) => gearId(k, p.gear[k]))
export function embark(q, p) {
  q.lastKit = encodeKit(outfit(p))
  q.lastSupplies = packingList(p)
  q.lastAppearance = appearanceOf(q)
  q.gear = gearOf(null)
  q.gearUids = {}
  q.condition = {}
}
export function finishKit(q, p, win) {
  const gear = gearOf(p),
    value = kitValue(gear)
  if (!win) return value ? { value } : null
  q.gear = gear
  q.gearUids = { ...p.gearUids }
  q.condition = {}
  syncRack(q)
  if (!value) return null
  const status = []
  for (const k of wearSlots)
    if (gear[k]) {
      q.condition[k] = lifeOf(p, k)
      status.push(labels[k] + ' Lv.' + gear[k] + ' · ' + q.condition[k] + '%')
    }
  return { value, status: status.join('　'), found: foundOnBody(p) }
}
export function wearCost(p, spent) {
  if (!spent) return
  const before = armorBonus(p.gear, p.condition)
  if (!before) return
  const fraction = Math.min(1, spent / before)
  for (const k of wearSlots)
    if (p.gear[k]) {
      const life = lifeOf(p, k)
      p.condition[k] = Math.max(0, life - Math.ceil(life * fraction))
    }
}
