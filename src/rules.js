import { gearOf } from './kitCatalog.js'
import { normalizeArenaStats } from './content/rank.js'
import { childrenOf } from './equipmentCopies.js'
import { embark, finishKit, foundOnBody } from './kit.js'
import { freightPay } from './dispatch.js'
import { entitlement } from './outpost.js'
import { rackOf } from './armory.js'
import { lookOf } from './livery.js'

import {
  items,
  slots,
  worth,
  personal,
  warehouse,
  metadata,
  deposit,
  withdraw,
  transfer,
  catalog,
  canPack,
} from './cargo.js'
export { items, slots, worth, roll } from './cargo.js'
// Track the origin of each copy, including identical items in different slots.
export function collected(p, win = true) {
  const pick = (key) =>
    p[key].flatMap((id, i) => {
      const pos = p.layout?.[key]?.[i]
      const found = pos?.brought ? [] : [id]
      for (const child of childrenOf(pos)) if (!child.brought) found.push(child.id)
      return found
    })
  return [...(win ? pick('bag') : []), ...pick('secured'), ...(win ? foundOnBody(p) : [])]
}
export const contracts = [
  ['初次返航', '搜获 3 件物资并撤离', 6500, (p) => collected(p).length >= 3],
  ['清理管廊', '单局击败 2 名巡逻员并撤离', 12500, (p) => p.kills >= 2],
  ['数据回收', '从控制中心带回水文数据库', 21000, (p) => collected(p).includes('core')],
  ['深度搜索', '搜过 5 个容器后撤离', 17000, (p) => p.searches >= 5],
  ['高价值运输', '搜获价值达到 35,000 的物资并撤离', 20000, (p) => worth(collected(p)) >= 35000],
]
export const upgrades = [
  ['扩容背包', '容量增加 4 格', 12000, 3, 'bag'],
  ['防护内衬', '初始护甲增加 15 点', 15000, 3, 'shield'],
  ['医疗储备', '每局多带 1 个急救包', 9000, 3, 'heal'],
  ['补给配额', '每局增加 30 发备弹', 8000, 3, 'ammo'],
]
export const base = () => ({
  credits: 10000,
  stash: [],
  prepared: [],
  secured: [],
  inbox: [],
  lastPlan: null,
  layout: {},
  finish: 'prism',
  runs: 0,
  wins: 0,
  total: 0,
  kills: 0,
  mission: 0,
  levels: [0, 0, 0, 0],
  arena: normalizeArenaStats(),
  settings: { volume: 55, sens: 50, zoom: 65, fov: 68, motion: 70, quality: 100 },
})
// One localStorage record contains both the debited loadout and what survives
// interruption. Updating them together prevents duplicating a carried item.
export function checkpoint(profile, p) {
  profile.pending = {
    secured: p.secured.slice(),
    layout: { secured: structuredClone(p.layout.secured) },
    kills: p.kills,
    gear: p.relief ? { ...gearOf(p), sidearm: 0 } : gearOf(p),
  }
}
export function deploy(profile, p) {
  embark(profile, p)
  profile.lastPlan = [...profile.prepared]
  profile.lastLook = lookOf(profile)
  profile.lastCollection = rackOf(profile)
  profile.prepared = []
  profile.secured = []
  profile.layout.prepared = []
  profile.layout.secured = []
  checkpoint(profile, p)
}
export function recoverInterrupted(profile) {
  if (!profile.pending) return null
  return settle(profile, profile.pending, false)
}
export function settle(profile, p, win) {
  delete profile.pending
  const found = collected(p, win)
  const recovered = win ? [...p.bag] : []
  recovered.push(...p.secured)
  const contract = contracts[profile.mission % contracts.length]
  const bonus = win && contract[3](p) ? contract[2] : 0
  if (bonus) profile.mission++
  const freight = freightPay(p, win)
  profile.credits += bonus + freight
  let overflow = 0
  for (const key of win ? ['bag', 'secured'] : ['secured']) {
    for (const [i, id] of p[key].entries()) {
      const meta = metadata(p.layout?.[key]?.[i], 'raid')
      if (!deposit(profile, id, meta)) overflow++
    }
  }
  profile.runs++
  profile.kills += p.kills
  if (win) profile.wins++
  profile.total += worth(found)
  const kit = finishKit(profile, p, win)
  return { bonus, freight, recovered, found, value: worth(found), win, overflow, kit }
}
export function buy(profile, index) {
  if (!Number.isInteger(index) || !upgrades[index]) return false
  if (profile.baseLevels && entitlement(profile, index)) return false
  const level = profile.levels[index],
    upgrade = upgrades[index],
    price = upgrade[2] * (1 + level)
  if (level >= upgrade[3] || price > profile.credits) return false
  profile.credits -= price
  profile.levels[index]++
  return true
}
export function prepare(profile, index, returning = false) {
  const key = returning ? 'prepared' : 'stash'
  const id = profile[key][index]
  if (!id || profile.layout?.[key]?.[index]?.locked) return false
  if (!returning && (!canPack(id) || slots(profile.prepared) + items[id][2] > 4)) return false
  if (profile.layout?.[key]?.length !== profile[key].length) catalog(profile)
  const worn = personal(profile, 3 + profile.levels[0])
  const store = warehouse(profile)
  if (returning) return transfer(worn[0], index, store)
  const bound = profile.stash.findIndex(
    (s, i) => s === id && profile.layout.stash[i]?.bound && !profile.layout.stash[i].locked,
  )
  return worn.slice(0, 3).some((d) => transfer(store, bound < 0 ? index : bound, d))
}
export function sell(profile, index) {
  let credits = 0
  const take = (i) => {
    if (profile.layout?.stash?.[i]?.attached) return
    const item = withdraw(profile, i)
    if (item) credits += items[item.id][1]
  }
  if (index === 'all') {
    for (let i = profile.stash.length - 1; i >= 0; i--) take(i)
  } else take(index)
  profile.credits += credits
  return credits
}
export { newPlayer } from './simulation/player.js'
export { distance, nearRect, move, floorAt, rayBlock, clearLine, navigation } from './simulation/geometry.js'
