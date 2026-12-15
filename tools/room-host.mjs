import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { spillwayWorld } from '../server/map.js'
import { openGateway } from '../server/gateway.js'
import { provision } from '../server/roster.js'

// Private local play only. Persistent profiles require an explicit list of
// account aliases. This host never reads or accepts browser save records.
const flags = process.argv.slice(2)
const count = Number(flags.find((s) => !s.startsWith('--')) ?? 2)
const option = (key) => flags.find((s) => s.startsWith('--' + key + '='))?.slice(key.length + 3)
for (const f of flags)
  if (f.startsWith('--') && !['--spread', '--patrols'].includes(f) && !/^--(accounts|kits)=/.test(f))
    throw Error('未知房间选项 ' + f)
const list = (s) => s?.split(',').map((t) => t.trim())
const accounts = list(option('accounts'))
const kits = list(option('kits'))
const world = spillwayWorld()
const dbFile = join(homedir(), '.spillway17', 'rooms.sqlite')
const store = accounts ? (await import('../server/profiles.js')).openProfiles(dbFile) : null
const options = {
  count,
  accounts,
  kits,
  store,
  spread: flags.includes('--spread'),
  patrols: flags.includes('--patrols'),
}
const room = provision(world, options)
const tickets = new Map()
for (let i = 0; i < count; i++) tickets.set(randomUUID(), 'player-' + (i + 1))
// A temporary group can vote to play another fresh match. Persistent groups
// return to the host for the next loadout so purchases are always explicit.
const nextRoom = store ? null : () => provision(world, options)
const host = await openGateway(room, tickets, { nextRoom, persistent: !!store })
console.log(store ? '本机独立多人档案 ' + dbFile : '本机临时房间', host.url, room.hello)
const root = 'http://127.0.0.1:' + (process.env.PORT || 5173)
for (const [ticket, actor] of tickets) {
  const params = new URLSearchParams({ port: new URL(host.url).port, ticket, seat: actor, count })
  if (store) params.set('saved', '1')
  console.log(actor, '三维入口', root + '/#room=1&' + params)
  console.log(actor, '俯视联调', root + '/tools/room-inspector.html#' + params)
}
console.log('等待全部席位加入，Ctrl+C 关闭房间。')
async function stop() {
  await host.close()
  store?.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
