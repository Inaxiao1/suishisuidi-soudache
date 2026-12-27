import test from 'node:test'
import assert from 'node:assert/strict'

test('约战返回大厅沿用本页已选预览账号，过期时等待主动选择，不重登或换号', async t => {
  const path = '/toy/preview/author_fixture/index.html'
  const cache = new Map()
  const user = { id: 'preview-fixture', preview: true }
  const key = 'zhou.preview.session:' + path
  const saved = JSON.stringify({ owner: user.id, bearer: 'a'.repeat(43) })
  const buttons = []
  let attempts = 0
  const status = { setAttribute() {} }
  const loading = { querySelector: () => status, append() {} }
  const globals = {
    spillwayServer: 'https://example.invalid',
    location: { pathname: path, hash: '#duel' },
    sessionStorage: { getItem: k => cache.get(k), removeItem: k => cache.delete(k), setItem: (k,v) => cache.set(k,v) },
    toy: { getUserProfile() { attempts++; throw { type: 'consent_required', message: 'secret' } } },
    document: { addEventListener() {}, createElement: () => ({
      dataset: {}, append: el => buttons.push(el), replaceChildren() { buttons.length = 0 }, remove() {},
    }) },
  }
  for (const [key, value] of Object.entries(globals)) {
    const prev = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => prev ? Object.defineProperty(globalThis, key, prev) : delete globalThis[key])
  }
  const { enterToy } = await import('../src/online/entry.js')
  const calls = []
  let expired = true
  const request = async op => {
    calls.push(op)
    if (expired) throw Object.assign(Error('expired'), { status: 401 })
    return { user }
  }
  cache.set(key + '-other', saved)
  void enterToy(loading, request, null)
  await new Promise(resolve => setImmediate(resolve))
  assert.match(status.textContent, /consent_required/)
  assert.doesNotMatch(status.textContent, /secret/)
  assert.equal(attempts, 1)
  cache.set(key, saved)
  void enterToy(loading, request, null)
  await new Promise(resolve => setImmediate(resolve))
  assert.match(status.textContent, /过期/)
  assert.equal(cache.has(key), false)
  assert.ok(buttons.some(b => b.dataset.entry === 'preview'))
  assert.deepEqual(calls, ['state'])
  expired = false
  cache.set(key, saved)
  const resumed = await enterToy(loading, request, null)
  assert.deepEqual(resumed.initial.user, user)
  assert.equal(attempts, 1)
  assert.deepEqual(calls, ['state', 'state'])
})

test('同标签重载后预览签名目录变化仍找回原席位，其他预览及正式入口互不复用', async t => {
  const cache = new Map()
  const values = {
    location: { pathname: '' }, spillwayServer: 'https://example.invalid',
    sessionStorage: { getItem: k => cache.get(k), setItem: (k,v) => cache.set(k,v) },
  }
  for (const [k,v] of Object.entries(values)) {
    const prev = Object.getOwnPropertyDescriptor(globalThis,k)
    Object.defineProperty(globalThis,k,{ configurable:true, value:v })
    t.after(() => prev ? Object.defineProperty(globalThis,k,prev) : delete globalThis[k])
  }
  async function page(path,n) {
    location.pathname = path
    return import('../src/online/toy.js?preview-reload=' + n)
  }
  const user = { id:'preview-first', preview:true }
  const first = await page('/toy/preview/author_fixture/_pt.first/index.html',1)
  await first.loginPreview(async () => ({ user, bearer:'a'.repeat(43) }))
  const next = await page('/toy/preview/author_fixture/_pt.second/index.html',2)
  const state = await next.loginPreview(async op => {
    assert.equal(op,'state')
    return { user,room:{matchId:'same'} }
  },true)
  assert.equal(state.room.matchId,'same')
  assert.equal((await page('/toy/preview/author_other/_pt.second/index.html',3)).cachedPreview(),null)
  assert.equal((await page('/toy/anytime-zhou/index.html',4)).cachedPreview(),null)
})
