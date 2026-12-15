import { LOOT_RADIUS, LOOT_HEIGHT } from '../src/simulation/interaction.js'
import { connectRoom } from '../src/adapters/roomClient.js'
import { currentMap } from '../src/content/maps/index.js'
import { lootCatalog } from '../src/content/loot.js'

const el = (id) => document.getElementById(id)
const params = new URLSearchParams(location.hash.slice(1))
const port = Number(params.get('port')),
  ticket = params.get('ticket')
const boxes = new Map(currentMap.containers.map((c) => [c.id, c]))
const label = (id) => lootCatalog.byId[id]?.name ?? id
const image = new Image()
image.src = '../assets/watershed.jpg'
const canvas = el('view'),
  ctx = canvas.getContext('2d')
let client,
  state,
  nearest,
  full = 0,
  delta = 0,
  all = false,
  session = 0
let previous = ''
const keys = new Set()
const labels = ['服务器时步', '已确认指令', '附近玩家', '附近容器', '完整帧 / 增量帧', '位置 X, Z']
const metrics = labels.map((name) => {
  const field = document.createElement('div'),
    caption = document.createElement('small'),
    value = document.createElement('b')
  caption.textContent = name
  field.append(caption, value)
  el('metrics').append(field)
  return value
})
function paint() {
  if (!state || state.finished) return
  const { self, players, containers } = state
  const center = all ? { x: 0, z: 0 } : self
  const scale = canvas.width / (all ? 1100 : 96)
  const x = (p) => canvas.width / 2 + (p.x - center.x) * scale
  const z = (p) => canvas.height / 2 + (p.z - center.z) * scale
  ctx.clearRect(0, 0, 1100, 1100)
  if (image.naturalWidth) ctx.drawImage(image, x({ x: -550 }), z({ z: -550 }), 1100 * scale, 1100 * scale)
  ctx.fillStyle = 'rgba(4,17,22,.33)'
  ctx.fillRect(0, 0, 1100, 1100)
  if (all) {
    ctx.beginPath()
    ctx.arc(x(self), z(self), client?.hello.radius ?? 120, 0, Math.PI * 2)
    ctx.strokeStyle = '#71f4da'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  let best = Infinity
  nearest = null
  for (const entry of containers) {
    const p = entry.dynamic ? entry : boxes.get(entry.id)
    if (!p || entry.empty) continue
    const dist = Math.hypot(p.x - self.x, p.z - self.z)
    if (Math.abs(p.base - self.y) < LOOT_HEIGHT && dist < best) {
      best = dist
      nearest = p
    }
    ctx.strokeStyle = entry.opened ? '#899fa6' : '#f2f6ed'
    ctx.lineWidth = all ? 1.5 : 3
    const d = all ? 2.6 : 9
    ctx.strokeRect(x(p) - d, z(p) - d, 2 * d, 2 * d)
  }
  ctx.font = '600 23px system-ui'
  for (const p of [...players, self]) {
    ctx.beginPath()
    ctx.arc(x(p), z(p), p === self ? 11 : 15, 0, Math.PI * 2)
    ctx.fillStyle = p === self ? '#56f3cc' : '#ffc069'
    ctx.strokeStyle = '#0a1c24'
    ctx.lineWidth = 3
    ctx.fill()
    ctx.stroke()
    const y = z(p) + (p === self ? 29 : -19)
    ctx.strokeText(p.id, x(p) + 14, y)
    ctx.fillText(p.id, x(p) + 14, y)
  }
  return best
}
function update(snapshot, type) {
  state = snapshot
  if (type === 'full') full++
  else delta++
  el('seat').textContent = state.actor
  if (state.finished) {
    el('status').textContent = '已结算'
    el('bag').textContent = '结算完成，带回 ' + state.result.found.length + ' 件新物资'
    el('search').disabled = true
    el('goods').replaceChildren()
    return
  }
  const distance = paint()
  const { self, search } = state
  el('status').textContent = state.tick ? '已同步' : '等待其余席位'
  const values = [
    state.tick,
    state.ack,
    state.players.length,
    state.containers.length,
    full + ' / ' + delta,
    self.x.toFixed(1) + ', ' + self.z.toFixed(1),
  ]
  metrics.forEach((el, i) => (el.textContent = values[i]))
  el('bag').textContent = self.bag.map(label).join('、') || '空'
  el('search').disabled = !search && (!nearest || distance >= LOOT_RADIUS)
  el('search').textContent = search ? '关闭容器' : '搜索最近的箱子'
  el('focus').textContent = search
    ? (boxes.get(search.id)?.name ?? '干员背包') +
      '　已揭示 ' +
      search.items.length +
      ' / ' +
      search.total +
      '　版本 ' +
      search.revision
    : nearest
      ? nearest.name + '　' + distance.toFixed(1) + ' 米'
      : '附近无容器'
  const receipt = state.receipts.at(-1)
  if (receipt && receipt.code !== 'ok')
    el('message').textContent =
      {
        stale: '另一席已改变库存，请重新选择',
        locked: '该容器未解锁',
        full: '没有足够的连续空格',
        'out-of-range': '需要靠近可接触的位置',
      }[receipt.code] ?? receipt.code
  const signature = JSON.stringify(search)
  if (signature === previous) return
  previous = signature
  const grid = el('goods')
  grid.replaceChildren()
  search?.items.forEach((id, index) => {
    const btn = document.createElement('button')
    btn.textContent = '收取　' + label(id)
    btn.onclick = () => {
      el('message').textContent = ''
      client?.send('take', { box: search.id, revision: search.revision, index })
    }
    grid.append(btn)
  })
}
async function connect() {
  if (!ticket || !Number.isInteger(port) || port <= 0 || port > 65535) {
    el('status').textContent = '需要本机房间链接'
    return
  }
  const seq = ++session
  client?.close()
  client = null
  keys.clear()
  el('status').textContent = '正在连接'
  try {
    const next = await connectRoom('ws://127.0.0.1:' + port, ticket, {
      onState: (s, type) => {
        if (session === seq) update(s, type)
      },
      onClose: () => {
        if (session === seq) {
          client = null
          el('status').textContent = '已断开'
          el('search').disabled = true
        }
      },
    })
    if (seq !== session) {
      next.close()
      return
    }
    client = next
    const h = client.hello
    el('map').textContent = '峡谷水电站　/　' + h.hz + ' Hz　/　同步半径 ' + h.radius + ' 米'
    el('version').textContent =
      '协议 v' + h.version + '　·　地图 v' + h.mapVersion + '　·　' + h.contentVersion
  } catch {
    if (session === seq) el('status').textContent = '连接失败，请核对房间链接'
  }
}
el('connect').onclick = connect
el('zoom').onclick = () => {
  all = !all
  el('zoom').textContent = all ? '查看周边' : '查看全图'
  paint()
}
el('search').onclick = () => {
  el('message').textContent = ''
  if (state?.search) client?.send('close')
  else if (nearest) client?.send('open', { box: nearest.id })
}
const arrows = {
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}
function move() {
  if (!client || !state?.tick) return
  const dx = Number(keys.has('right')) - Number(keys.has('left')),
    dz = Number(keys.has('up')) - Number(keys.has('down'))
  client.send('move', { dx, dz, yaw: 0, run: false, crouch: false })
}
for (const name of ['keydown', 'keyup'])
  window.addEventListener(name, (e) => {
    const dir = arrows[e.code]
    if (!dir || e.repeat) return
    e.preventDefault()
    if (name === 'keydown') keys.add(dir)
    else keys.delete(dir)
    move()
  })
window.addEventListener('blur', () => {
  if (keys.size) {
    keys.clear()
    move()
  }
})
window.addEventListener('pagehide', () => client?.close())
setInterval(() => {
  if (keys.size) move()
}, 100)
connect()
