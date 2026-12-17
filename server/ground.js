import { arrange, container, metadata } from '../src/cargo.js'
import { distance, floorAt, move } from '../src/simulation/geometry.js'
import { inReach } from '../src/simulation/interaction.js'

// The room chooses a reachable point on the same floor. No client coordinates,
// no dropping across a window, wall or bank, no search rewards for recycling.
export function stageGround(p, item, crates, solids, inside) {
  if (!p.ground || p.traversal) return
  const existing = crates.around(p, 1.35).find(box => box.loose && box.contents.length < 96 &&
    Math.abs(p.y - box.base) < 0.35 && distance(p, box) < 1.35 && inReach(p, box, solids))
  let pile
  if (existing) {
    pile = { ...existing, contents: [...existing.contents], layout: structuredClone(existing.layout) }
  } else {
    const point = { x: p.x, y: p.y, z: p.z }
    for (let i = 0; i < 5; i++) {
      const next = { ...point }
      move(next, -Math.sin(p.yaw) * 0.14, -Math.cos(p.yaw) * 0.14, solids, 0.24, 0.4)
      const y = floorAt(next, solids)
      if (Math.abs(y - p.y) > 0.25 || !inside(next.x, next.z)) break
      Object.assign(point, next, { y })
    }
    pile = {
      x: point.x, z: point.z, base: point.y, name: '地面物资', loose: true, dynamic: true,
      contents: [], layout: { contents: [] }, revealed: 0, revision: 0, scan: 0, opened: true,
    }
    if (!inReach(p, pile, solids)) Object.assign(pile, { x: p.x, z: p.z, base: p.y })
    if (!inReach(p, pile, solids)) return
  }
  pile.contents.push(item.id)
  pile.layout.contents.push(metadata(item, 'raid'))
  if (!arrange([container(pile)])) return
  pile.revealed = pile.contents.length
  pile.revision++
  return add => {
    if (existing) return Object.assign(existing, pile)
    add(pile)
    return pile
  }
}
