import { readFileSync } from 'node:fs'
import { openWorker } from '../server/worker.js'

const env = process.env
const nodeToken = env.SPILLWAY_NODE_TOKEN_FILE
  ? readFileSync(env.SPILLWAY_NODE_TOKEN_FILE, 'utf8').trim()
  : ''
const worker = await openWorker({
  host: env.SPILLWAY_HOST || '127.0.0.1',
  port: Number(env.PORT || 18017),
  nodeId: env.SPILLWAY_NODE_ID || 'wenzhou',
  masterUrl: env.SPILLWAY_MASTER_URL || '',
  nodeToken,
  allowedOrigins: env.SPILLWAY_TOY_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean) ?? [],
  maxMatches: Number(env.SPILLWAY_MAX_MATCHES || 8),
  maxPlayers: Number(env.SPILLWAY_MAX_PLAYERS || 96),
})
console.log('随时随地搜打撤 · 对局节点', env.SPILLWAY_NODE_ID || 'wenzhou', worker.origin)
let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  if (worker.active()) console.warn('节点仍有未完成对局，关闭后将由主服按中断规则处理')
  await worker.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
process.on('SIGUSR2', () => console.log('节点当前载入及行动房间数', worker.active()))
