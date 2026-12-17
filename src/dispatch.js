// A manifest belongs to a single expedition. Its seed survives equipment
// previews, route edits and the transition from the lobby into the field.
import { roomUse } from './roomPlans.js'
import { roll, carriedMass } from './cargo.js'
import { berthTime, ferryAt } from './coast.js'
import { outer } from './valley.js'
import { currentMap, containerId } from './content/maps/index.js'

const { sites, services, deliveryPay, quest, localLoot, shiftSchedule } = currentMap
const shiftWeights = currentMap.exits
  .filter((e) => e.mode === 'shift')
  .map(({ id }) => [id, shiftSchedule[id]])
const stockRooms = new Map(currentMap.containers.filter(c=>c.room).map(c=>[c.id,c.room]))
const questByBox = new Map(Object.entries(quest).map(([item, id]) => [id, item]))
const totalWeight = shiftWeights.reduce((sum, [, weight]) => sum + weight, 0)
function chooseRoad(draw) {
  let weight = draw * totalWeight
  for (const [exit, w] of shiftWeights) if ((weight -= w) < 0) return exit
  return shiftWeights.at(-1)?.[0] ?? null
}
const guaranteed = new Set(currentMap.guaranteed)
export const freight = currentMap.freight

export function stream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const tallyPay = 5000
export function dispatch(seed) {
  const rng = stream(seed ^ 0xb78e51c3)
  const road = chooseRoad(rng())
  const [index, name, goods, choices] = freight[Math.floor(rng() * freight.length)]
  const [x, z, site] = sites[index]
  const available = [...choices].filter((id) => id === road || !Object.hasOwn(shiftSchedule, id))
  const destination = available[Math.floor(rng() * available.length)]
  return { seed, road, x, z, name, site, goods, destination, premium: deliveryPay[destination] }
}
// The objective is a stock check. Payment depends on the exit actually
// used, even if another route was pinned. No bag space or cargo is spent.
export function freightPay(p, win) {
  if (!win || !p.dispatch || p.shipments !== 3) return 0
  return tallyPay + (p.departed === p.dispatch.destination ? p.dispatch.premium : 0)
}
export const carryLimit = 12
export function restriction(exit, p) {
  if (exit.mode === 'shift' && p.dispatch?.road !== exit.id) return '本局停运'
  if (exit.mode === 'light' && carriedMass(p) > carryLimit) return '超重 · 限 12 kg'
  if (exit.mode === 'ferry' && p.clock > berthTime) {
    const seconds = ferryAt(p.clock).remaining
    return '靠岸 ' + Math.floor(seconds / 60) + '分' + String(seconds % 60).padStart(2, '0') + '秒'
  }
  return ''
}
export function exitNote(e, p) {
  if (e.mode === 'shift')
    return p.dispatch?.road === e.id
      ? '本班通行，另一处山口停运。'
      : '本局停运，请改走 ' + p.dispatch.road + ' 点或其他开放出口。'
  if (e.mode === 'ferry')
    return p.clock > berthTime ? '开局 4 分钟后渡船靠岸，随后持续开放。' : '渡船已靠岸，持续开放。'
  if (e.mode === 'light')
    return '限 12 kg，随身物资共 ' + (carriedMass(p)).toFixed(2) + ' kg。'
  if (e.mode === 'pass') return '携带一张门卡，撤离时保留。'
  return '沿绿线行进，留意楼层。'
}
export const filters = ['全部', '贵重', '医疗', '工业', '补给', '隐藏']
export function category(name) {
  if (name === '机密箱' || name === '保险箱' || name === '行李箱' || name === '档案匣') return 1
  if (name === '医疗箱') return 2
  if (['工具箱', '设备箱', '配电柜', '数据终端', '勘测包'].includes(name)) return 3
  return 4
}
function siteOf(c) {
  return sites.findIndex(([x, z]) => Math.abs(c.x - x) < 62 && Math.abs(c.z - z) < 58)
}
export function chance(c) {
  if (guaranteed.has(containerId(c)) || c.bonus || c.name === '机密箱' || c.name === '医疗箱') return 1
  if (c.name === '档案匣') return c.base === 0 ? 0.68 : 0.84
  if (c.name === '随行包') return 0.74
  if (c.name === '勘测包') return 0.61
  if (c.name === '保险箱') return c.base < 0 ? 0.9 : 0.67
  if (c.name === '行李箱') return 0.72
  if (c.name === '数据终端') return 0.82
  if (c.base > 0) return 0.87
  if (services.some(([x, z]) => Math.abs(c.x - x) < 11 && Math.abs(c.z - z) < 9))
    return c.name === '补给箱' ? 1 : 0.58
  return outer(c.x, c.z) ? 0.81 : 0.94
}
export function loadCases(cases, manifest) {
  const rng = stream(manifest.seed ^ 0x1d63c76b)
  const candidates = []
  // A shipment occupies three different parts of the same yard, including
  // its main building. Dispatches never replace quest items or keycards.
  const nearby = cases
    .map((c, i) => ({ c, i }))
    .filter(
      ({ c }) =>
        !c.bonus &&
        c.name !== '勘测包' &&
        Math.abs(c.x - manifest.x) < 58 &&
        Math.abs(c.z - manifest.z) < 55 &&
        c.name !== '机密箱' &&
        (c.base > 0 || c.name !== '保险箱'),
    )
  for (const pick of [
    (c) => c.base > 0,
    (c) => !c.base && c.z < manifest.z,
    (c) => !c.base && c.z >= manifest.z,
  ]) {
    const set = nearby.filter(({ c }) => pick(c))
    if (set.length) candidates.push(set[Math.floor(rng() * set.length)].i)
  }
  return cases.map((c, i) => {
    const id = containerId(c)
    const room = c.room ?? stockRooms.get(id)
    const shipment = candidates.indexOf(i)
    const probability = shipment >= 0 ? 1 : chance(c)
    const stocked = shipment >= 0 || rng() < probability
    const contents = stocked ? roll(c.name, rng) : []
    if (stocked) {
      const use = roomUse[room] ?? sites[siteOf(c)]?.[4]
      // Keep the room bias on ordinary supplies only. Never replace a rare
      // roll, a card, or a whole item of equipment with a local material.
      if (use && ['补给箱','设备箱','工具箱','数据终端','配电柜'].includes(c.name) && rng() < .55) {
        const i = contents.findLastIndex(item => ['wire','part','board','cell','relay','aid','cable','alloy','power'].includes(item))
        const pool = localLoot[use]
        if (i >= 0) contents[i] = pool[Math.floor(rng() * pool.length)]
      }
      const item = questByBox.get(id)
      if (item && !currentMap.replaceQuest.includes(item)) contents.unshift(item)
      else if (item || c.bonus) contents[0] = item || c.bonus
      if (shipment >= 0) contents.unshift(manifest.goods[shipment])
    }
    return {
      ...c,
      room,
      contents,
      chance: probability,
      shipment: shipment >= 0,
      opened: !stocked,
      revealed: 0,
      scan: 0,
    }
  })
}

export function escortLoops({ x, z }) {
  return [
    [
      [x + 8, z - 9],
      [x + 12, z + 8],
      [x - 11, z + 14],
      [x - 9, z - 6],
    ],
    [
      [x - 33, z + 4],
      [x - 9, z + 5],
      [x + 22, z - 1],
      [x + 39, z - 8],
    ],
  ]
}
