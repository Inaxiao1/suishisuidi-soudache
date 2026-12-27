import test from 'node:test'
import assert from 'node:assert/strict'
import { screenRoute } from '../src/online/navigation.js'
import { openGuest, openBrowserGuest, selectTrial, trialActive, guestKey } from '../src/adapters/guest.js'

test('预览地址的签名在进局、取消和结算去仓库时原样保留', () => {
  const pathname = '/toy/preview/example/index.html'
  const search = '?a=a%2fb+b&opaque=A%3D&x=1&x=2'
  for (const [screen, hash, expected] of [['play', '#match=guest-test', '#match=guest-test'],
    ['lobby', '#stash', '#stash'], ['lobby', '#kit', '#kit'], ['lobby', '', ''], ['cancelled', '', '#cancelled']]) {
    assert.deepEqual(screenRoute({ pathname, search }, screen, hash), { reload: true, url: pathname + search + expected })
  }
  assert.deepEqual(screenRoute({ pathname, search: '?play' }, 'lobby'), { reload: false, url: pathname + '?lobby' })
})

test('临时试玩的购买对本机游客存档完全隔离，刷新后还在，可返回原档', async t => {
  function memory() {
    const data = new Map()
    return { getItem: key => data.get(key) ?? null, setItem: (k,v) => data.set(k,v), removeItem: key => data.delete(key) }
  }
  const descriptors = ['localStorage', 'sessionStorage'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
  t.after(() => {
    for (const [k, old] of descriptors) {
      if (old) Object.defineProperty(globalThis, k, old)
      else delete globalThis[k]
    }
  })
  for (const [k] of descriptors) Object.defineProperty(globalThis, k, { value: memory(), configurable: true })
  const primary = openGuest(localStorage, sessionStorage).request('state')
  const raw = localStorage.getItem(guestKey)
  selectTrial(true)
  assert.ok(trialActive())
  const trial = await openBrowserGuest()
  const state = trial.request('state')
  assert.notEqual(primary.user.id, state.user.id)
  assert.ok(state.user.temporary)
  const bought = trial.request('inventory', {revision: state.revision, kind:'supply', key:'aid'})
  assert.ok(bought.profile.credits < state.profile.credits)
  assert.deepEqual((await openBrowserGuest()).request('state'), bought)
  selectTrial(false)
  assert.equal(trialActive(), false)
  assert.deepEqual(openGuest(localStorage, sessionStorage).request('state'), primary)
  assert.equal(localStorage.getItem(guestKey),raw)
})

test('本地服务默认剥离 toy-runtime 与 toy-sdk 标签，避免误入线上 Toy 模式', async t => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { createStatic } = await import('../server/webStatic.js')
  const dir = mkdtempSync(join(tmpdir(), 'web-static-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'assets'))
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><html><head><meta id="toy-runtime" name="application-name" content="test">' +
      '<script src="https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js" async id="toy-sdk"></script>' +
      '<script>window.__bootGuard=1</script></head><body>ok</body></html>',
  )
  const serve = createStatic(dir)
  let body = ''
  const headers = {}
  const res = {
    setHeader: (k, v) => { headers[k] = v },
    writeHead() {},
    end: (chunk) => { if (chunk) body += chunk.toString() },
  }
  assert.equal(serve({ url: '/', method: 'GET', headers: { host: '127.0.0.1:8080' } }, res), true)
  assert.doesNotMatch(body, /toy-runtime/)
  assert.doesNotMatch(body, /toy-sdk/)
  assert.match(headers['Content-Security-Policy'], /script-src 'self' 'wasm-unsafe-eval' 'sha256-[A-Za-z0-9+/=]+'/)
})
