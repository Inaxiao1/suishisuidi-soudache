import { caseTitle } from './content/maps/furnishing.js'
import { hasLoot } from './simulation/interaction.js'
import { buildings, zone, exits } from './world.js'
import { sites, services } from './valley.js'
import { shafts, relays } from './basin.js'
import { distance } from './rules.js'
import { layerOf, floorNames, uncertain, mapPanLimit } from './atlas.js'
import { category } from './dispatch.js'

const locales = [
  [-254, -42, '叠泉石廊'],
  [-234, -43, '叠泉瀑布'],
  [-226, 14, '西溪浅滩'],
  [288, -147, '望泉庭院'],
  [-66, -257, '北岭引水桥'],
  [57, -369, '松林温泉'],
  [-66, -172, '坝体检修门'],
  [371, 481, '海角候船厅'],
  [-155, -85, '西闸绞车房'],
  [-164, -63, '西闸启闭机廊', 4.2],
  [-21, -83, '水位广场'],
  [153, -84, '东闸取样站'],
  [-31, -139, '总署北露台', 4.2],
  [0, -112, '行政中心接待大厅'],
  [3, -119.9, '行政中心联合办公区', 4.2],
  [-3.5, -119.1, '行政中心董事会议室', 8.4],
  [0, -127.65, '钟楼北廊', 8.4],
  [-5, 142, '南界排洪检修支线', -6],
  [-33, -137, '总署吊装廊'],
  [0, -119, '水文档案库', -6],
  [0, -119, '北岸物资台账', -6],
  [0, -78, '增压泵房', -6],
  [-24, 9, '通信机房', -6],
  ...sites.map(([x, z, name]) => [x, z, name + '院区']),
  ...services.map(([x, z, name], i) => [x, z, 'R' + String(i + 1).padStart(2, '0') + ' ' + name]),
  ...shafts.map(({ x, top, name }, i) => [x, top, name || '地下入口 ' + (i + 1)]),
  ...relays.map(({ x, y, z }) => [x, z, x < 0 ? '西线供电柜' : '东线供电柜', y]),
]
const normal = (text) => text.toLowerCase().replace(/[·\s/]+/g, '')
export function findPlaces(raid, value) {
  const text = normal(value)
  if (!text) return []
  const hits = []
  function consider(x, z, label, detail, base = 0, box = null, aliases = '') {
    const term = normal(label)
    if (!normal(label + ' ' + detail + ' ' + aliases).includes(text)) return
    const priority =
      term === text
        ? 0
        : term.startsWith(text) || (!box && term.endsWith(text))
          ? 1
          : term.includes(text)
            ? 2
            : 3
    const layer = layerOf(base, x, z)
    const d = Math.round(distance(raid.p, { x, z }))
    const heat = box && uncertain(box) ? ' · 有货率 ' + Math.round(100 * box.chance) + '%' : ''
    hits.push({
      x,
      z,
      label,
      detail: detail + ' · ' + floorNames[layer] + heat + ' · ' + d + ' m',
      layer,
      priority,
      d,
      box,
    })
  }
  for (const [x, z, w, d, id, name, n = 1] of buildings)
    consider(x, z, id + ' ' + name, n + ' 层主楼', 0, null, name + ' ' + id + '号楼')
  for (const [x, z, name, base] of locales)
    consider(
      x,
      z,
      name,
      base < 0 ? 'B1' : '地点',
      base,
      null,
      name === '北岸物资台账' ? '沙盘 同步 北岸台账' : '',
    )
  for (const e of exits) consider(e.x, e.z, e.id + ' ' + e.name, '撤离点', e.base)
  for (const t of raid.crates) {
    if (!uncertain(t) && !hasLoot(t)) continue
    const floor = layerOf(t.base, t.x, t.z)
    const type = ['', '贵重', '医疗', '工业', '补给'][category(t.name)]
    const code = ['1F', '2F', '3F', 'RF', 'B1'][floor]
    const where = zone(t.x, t.z, t.base)
    const label = (t.shipment ? '货运 ' : '') + caseTitle(t)
    const aliases = type + ' ' + where + code + label + ' ' + (t.bonus === 'pass' ? '保底门卡' : '')
    consider(t.x, t.z, label, where, t.base, t, aliases)
  }
  return hits.sort((a, b) => a.priority - b.priority || a.d - b.d).slice(0, 7)
}

export function focusPlace(raid, place) {
  raid.layer = place.layer
  raid.zoom = place.box ? 12.8 : place.layer === 4 ? 10.1 : 6.7
  const cap = mapPanLimit(raid)
  const clamp = (n) => Math.min(cap, Math.max(-cap, n))
  raid.centerX = clamp(place.x)
  raid.centerZ = clamp(place.z)
  raid.spot = { x: place.x, z: place.z, layer: place.layer, label: place.label }
  if (place.box) raid.filter = category(place.box.name)
}

// Search only changes the camera and filter. Pinning is an independent map
// action so comparing places never drops an existing extraction plan.
export function mountDirectory(raid, refresh) {
  let list = [],
    cursor = 0
  const menu = () => document.getElementById('atlasMatches')
  function paint() {
    const target = menu()
    if (!target) return
    target.querySelectorAll('button').forEach((b, i) => {
      b.classList.toggle('active', cursor === i)
      if (cursor === i) b.scrollIntoView({ block: 'nearest' })
    })
  }
  function find(input) {
    const target = menu()
    if (!target) return
    target.hidden = !input.value.trim()
    target.replaceChildren()
    cursor = 0
    list = findPlaces(raid, input.value)
    if (!list.length) target.textContent = '无匹配地点或容器'
    for (const [i, spot] of list.entries()) {
      const row = document.createElement('button')
      const name = document.createElement('strong'),
        note = document.createElement('small')
      row.type = 'button'
      row.classList.toggle('active', cursor === i)
      row.dataset.place = String(i)
      name.textContent = spot.label
      note.textContent = spot.detail
      row.append(name, note)
      target.appendChild(row)
    }
  }
  const collapse = () => {
    if (menu()) menu().hidden = true
  }
  const choose = (i) => {
    if (!list[i] || menu()?.hidden) return
    focusPlace(raid, list[i])
    collapse()
    refresh()
  }
  document.addEventListener('input', (e) => {
    if (e.target.id === 'atlasQuery') find(e.target)
  })
  document.addEventListener('focusin', (e) => {
    if (e.target.id === 'atlasQuery') find(e.target)
  })
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.planLookup')) collapse()
  })
  document.addEventListener('click', (e) => {
    const hit = e.target.closest('#atlasMatches button')
    if (hit) choose(+hit.dataset.place)
  })
  return (e) => {
    if (e.target.id !== 'atlasQuery') return false
    if (e.isComposing || e.keyCode === 229) return true
    if (e.key === 'Escape') {
      e.preventDefault()
      collapse()
      e.target.blur()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(cursor)
    } else if (list.length && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault()
      cursor = (cursor + (e.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length
      paint()
    }
    return true
  }
}
