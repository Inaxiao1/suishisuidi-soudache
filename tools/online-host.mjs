import { spawn } from 'node:child_process'
import { networkInterfaces, homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { openWeb } from '../server/web.js'

const env = process.env
const base = dirname(fileURLToPath(import.meta.url))
const lan = process.argv.includes('--lan')
const privateAddress =
  lan &&
  !env.SPILLWAY_HOST &&
  Object.values(networkInterfaces())
    .flat()
    .find(
      (n) =>
        n.family === 'IPv4' && !n.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address),
    )
const host = env.SPILLWAY_HOST || (lan ? privateAddress?.address : '127.0.0.1')
if (!host) throw Error('没有找到可用局域网地址，请指定 SPILLWAY_HOST')
const publicDir = join(base, 'public')
const dataDir = resolve(env.SPILLWAY_DATA || join(homedir(), '.spillway17', 'online'))
const credentials = () => ({
  cert: readFileSync(env.SPILLWAY_CERT),
  key: readFileSync(env.SPILLWAY_KEY),
})
const tls = env.SPILLWAY_CERT || env.SPILLWAY_KEY ? credentials() : undefined
const registrationKey = env.SPILLWAY_INVITE_FILE ? readFileSync(env.SPILLWAY_INVITE_FILE, 'utf8').trim() : ''
if (env.SPILLWAY_INVITE_FILE && registrationKey.length < 10) throw Error('请提供至少 10 位的内测注册邀请码')
const game = await openWeb({
  host,
  port: Number(env.PORT || 5174),
  dataDir,
  publicDir,
  assetKiB: Number(env.SPILLWAY_ASSET_KIB || 0),
  loadMs: env.SPILLWAY_ASSET_KIB ? 600000 : 180000,
  tls,
  publicOrigin: env.SPILLWAY_ORIGIN,
  registrationKey,
})
console.log('随时随地搜打撤 · 行动大厅', game.origin)
if (process.argv.includes('--open') && process.platform === 'darwin' && host === '127.0.0.1') {
  const browser = spawn('/usr/bin/open', [game.origin], { stdio: 'ignore' })
  browser.on('error', () => console.log('请用浏览器打开', game.origin))
}
console.log('档案目录', dataDir, registrationKey ? '需注册邀请码' : '开放注册')
if (!tls && !env.SPILLWAY_ORIGIN) console.log('当前为明文 HTTP，仅限本机或可信私有网络测试')
if (tls)
  process.on('SIGHUP', () => {
    try {
      game.reloadTLS(credentials())
      console.log('证书已重新载入')
    } catch {
      console.error('证书更新失败，仍沿用原证书')
    }
  })
let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  if (game.active()) console.warn('仍有未完成的对局，重启后按行动中断规则处理')
  await game.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
process.on('SIGUSR2', () => console.log('当前载入及行动房间数', game.active()))
