// Standalone local QA only. Never read deployment env vars or a caller's save path.
import { resolve, join } from 'node:path'
import { existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { openWeb } from '../server/web.js'
import { seedWorkshopAccount } from './copy-browser.mjs'
import { seedFitting } from './fitting-fixture.mjs'

const dataDir = resolve('output/online-test/.workshop-data')
const file = join(dataDir, '本地配装测试通行码.txt')
const fittingFile = join(dataDir, '配装还原测试通行码.txt')
const fresh = !existsSync(dataDir)
mkdirSync(dataDir, { mode: 0o700, recursive: true })
const host = await openWeb({
  fixtureAccounts: true,
  host: '127.0.0.1',
  port: 5217,
  dataDir,
  publicDir: resolve('output/online/public'),
})
try {
  async function seedAccount(name, destination, seed) {
    const account = await fetch(host.origin + '/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: host.origin },
      body: JSON.stringify({ name }),
    })
    if (!account.ok) throw Error('测试账号创建失败')
    const { user, key } = await account.json()
    seed(dataDir, user.id)
    writeFileSync(destination, key + '\n', { mode: 0o600, flag: 'wx' })
  }
  if (fresh) await seedAccount('澄江', file, seedWorkshopAccount)
  if (!existsSync(fittingFile)) await seedAccount('溪岸', fittingFile, seedFitting)
  console.log('配装对照档通行码文件', fittingFile)
  console.log('配装测试大厅', host.origin)
  if (existsSync(file)) console.log('测试档通行码文件', file)
  console.log('仅限本机，重启不重置仓库。')
} catch (e) {
  await host.close()
  throw e
}
const stop = () => host.close()
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
