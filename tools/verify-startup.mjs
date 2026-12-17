import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { mkdtemp, rm, readdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'
const home = await mkdtemp(join(tmpdir(), 'shared-startup-'))
let account, secret, balance, indexPage, stock
const dist = resolve(process.argv[2] || 'output/online')
try {
  for (const mode of [[], ['--lan']]) {
    const proc = spawn(process.execPath, ['app.mjs', ...mode], {
      cwd: dist,
      env: { PATH: process.env.PATH, HOME: home, PORT: '0', SPILLWAY_HOST: '127.0.0.1' },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    const stopped = once(proc, 'exit')
    try {
      let origin
      for await (const line of createInterface({ input: proc.stdout })) {
        if (line.includes('行动大厅')) {
          origin = line.split(' ').at(-1)
          break
        }
      }
      assert.ok(origin)
      const html = await (await fetch(origin)).text()
      assert.equal(indexPage ?? html, html)
      indexPage = html
      let cookie
      async function post(action, data) {
        const headers = { 'content-type': 'application/json', origin }
        if (cookie) Object.assign(headers, { Cookie: cookie, 'X-Player': account })
        const res = await fetch(origin + '/api/' + action, {
          method: 'POST',
          headers,
          body: JSON.stringify(data),
        })
        const result = await res.json()
        assert.equal(res.status, 200, result.error)
        if (!cookie) cookie = res.headers.get('set-cookie').split(';')[0]
        return result
      }
      if (!account) {
        const reg = await post('register', { name: '雨岸' })
        account = reg.user.id
        secret = reg.key
        const purchase = await post('inventory', { revision: reg.revision, kind: 'supply', key: 'aid' })
        balance = purchase.profile.credits
        stock = purchase.profile.stash
      } else {
        const login = await post('login', { key: secret })
        assert.equal(login.user.id, account)
        assert.equal(login.profile.credits, balance)
        assert.deepEqual(login.profile.stash, stock)
      }
    } finally {
      proc.kill('SIGTERM')
      await stopped
    }
  }
  assert.deepEqual(await readdir(join(home, '.spillway17')), ['online'])
  console.log('两种监听方式使用同一网页和默认存档，重启后原账号、余额与物资一致')
} finally {
  await rm(home, { recursive: true, force: true })
}
