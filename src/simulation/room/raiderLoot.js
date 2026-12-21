import { fitsAmmo } from '../ammo.js'
import { items, slots } from '../../cargo.js'
import { bodySlots, integrity, lifeOf, parts, protection } from '../../kitCatalog.js'
import { loadedRounds } from '../weaponSlots.js'

// Use items already in the bag. Commands spend the same inventory revision
// and trigger the same healing, reload and weapon switch timings as a player.
export function recover(seat, caution) {
  const { p, inventory } = seat
  const use = id => ({ type: 'use', key: 'bag', index: p.bag.indexOf(id), inventory })
  if (p.hp < p.maxHp * caution) {
    if (p.meds) return { type: 'heal' }
    for (const kit of ['aid', 'kit']) if (p.bag.includes(kit)) return use(kit)
  }
  if (p.armor < p.maxArmor * 0.55 && p.bag.includes('plate')) return use('plate')
  if (p.reserve <= 25) {
    const index = p.bag.findIndex((id, i) => fitsAmmo(p, id) && !p.layout.bag[i]?.locked)
    if (index >= 0) return { type: 'use', key: 'bag', index, inventory }
  }
  if (p.slot !== 0 && (loadedRounds(p, 'weapon') || p.reserve)) return { type: 'switch', slot: 0 }
  if (p.slot !== 1 && p.ammo < p.magSize * 0.35 && p.reserve) return { type: 'reload' }
}

function need(p, id) {
  if (p.reserve <= 35 && fitsAmmo(p, id)) return 12000
  if ((id === 'aid' || id === 'kit') && !p.meds) return 15000
  if (id === 'plate' && p.armor < p.maxArmor * 0.55) return 9000
  return 0
}

function utility(p, id) {
  return need(p, id) || items[id][1] / items[id][2]
}

function upgrade(p, { k, t }, row) {
  const equipped = p.gear[k] || 0
  if (!protection[k]) return t > equipped
  // A fresh vest of the same tier can save a wounded operator. A badly
  // damaged high-tier one may offer less protection than the current vest.
  const current = protection[k][equipped] * lifeOf(p, k)
  const candidate = protection[k][t] * integrity(row.condition)
  return candidate > current + 200 && (t >= equipped || p.armor < p.maxArmor * 0.4)
}

// Only revealed rows can affect a decision. A full pack can trade a cheap
// item for a better one, without bypassing grid shape or ownership checks.
export function chooseLoot(seat, box, skipped, capacity) {
  const { p, inventory } = seat
  const used = slots(p.bag)
  const minimum = used < capacity * 0.38 ? 840 : used < capacity * 0.72 ? 1900 : 4600
  let best = minimum, index = -1
  const ref = { box: box.id, revision: box.revision }
  for (let i = 0; i < box.revealed; i++) {
    const id = box.contents[i]
    if (skipped.has(id)) continue
    const part = parts[id]
    if (part && bodySlots.includes(part.k)) {
      if (upgrade(p, part, box.layout.contents[i]))
        return { type: 'gear', ...ref, from: 'contents', index: i, inventory, target: part.k }
      continue
    }
    const score = utility(p, id)
    if (score > best) {
      index = i
      best = score
    }
  }
  if (index < 0) return null
  const id = box.contents[index]
  if (used + items[id][2] > capacity * 0.9) {
    let replace = -1, worst = best * 0.65
    for (const [i, carried] of p.bag.entries()) {
      if (items[carried][2] < items[id][2] || carried === 'pass' || p.layout.bag[i].locked) continue
      const score = utility(p, carried)
      if (score < worst && (items[carried][1] < items[id][1] || need(p, id))) {
        worst = score
        replace = i
      }
    }
    if (replace >= 0) return {
      type: 'swap', ...ref, inventory,
      src: { key: 'contents', index }, dst: { key: 'bag', index: replace },
    }
  }
  return { type: 'take', ...ref, index }
}
