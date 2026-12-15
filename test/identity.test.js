import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { openIdentity } from '../server/identity.js'

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'spillway-identity-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'users', 'identity.sqlite')
  function open(options = {}) {
    const service = openIdentity(path, options)
    t.after(() => service.close())
    return service
  }
  return { open, path }
}

const request = (cookie) => ({ headers: { cookie: cookie.split(';')[0] } })

test('账号通行码跨设备登录并跨进程保留，注销只撤销当前会话', (t) => {
  const { open, path } = temp(t)
  const one = open({ secure: true })
  const { user, key, cookie } = one.register('峡谷_West-17')
  assert.match(key, /^SW17(-[0-9A-F]{8}){4}$/)
  assert.match(
    cookie,
    /^__Host-spillway17=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=604800; Secure$/,
  )
  const first = request(cookie)
  assert.equal(user.name, '峡谷_West-17')
  assert.deepEqual(Object.keys(user).sort(), ['id', 'name'])
  assert.deepEqual(one.read(first), user)
  one.close()
  for (const secret of [key, key.replaceAll('-', '').slice(4), first.headers.cookie.split('=')[1]])
    assert.equal(readFileSync(path).includes(secret), false)
  const child = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
    import { openIdentity } from '${new URL('../server/identity.js', import.meta.url).href}'
    import { readFileSync } from 'node:fs'
    const db = openIdentity(process.argv[1], { secure: true })
    const { first, key, id } = JSON.parse(readFileSync(0, 'utf8'))
    if (db.read(first)?.id !== id || db.login(key).user.id !== id) process.exitCode = 1
    db.close()
  `,
      path,
    ],
    { input: JSON.stringify({ first, key, id: user.id }) },
  )
  assert.equal(child.status, 0)
  const two = open({ secure: true })
  assert.deepEqual(two.read(first), user)
  const response = two.login(key.toLowerCase().replaceAll('-', ''))
  assert.deepEqual(Object.keys(response).sort(), ['cookie', 'user'])
  assert.deepEqual(response.user, user)
  const second = request(response.cookie)
  assert.notEqual(second.headers.cookie, first.headers.cookie)
  assert.match(two.logout(first), /^__Host-spillway17=; .*Max-Age=0; Secure$/)
  assert.equal(two.read(first), null)
  assert.deepEqual(two.read(second), user)
  two.close()
  const three = open({ secure: true })
  assert.equal(three.read(first), null)
  assert.deepEqual(three.read(second), user)
  assert.deepEqual(three.login(key).user, user)
})

test('注册邀请码独立于登录，昵称统一查重，非法字符和结构化输入无法入库', (t) => {
  const { open } = temp(t)
  const gate = 'shared-code'
  const service = open({ registrationKey: gate })
  for (const invalid of [undefined, null, ['shared-code'], 'wrong', gate.repeat(80)]) {
    assert.throws(() => service.register('West', invalid, 'gate'), { status: 403 })
  }
  const a = service.register('West', gate)
  assert.throws(() => service.register('WEST', gate), { status: 409 })
  const b = service.register('北阁', gate)
  assert.notEqual(a.key, b.key)
  assert.notEqual(a.user.id, b.user.id)
  assert.deepEqual(service.login(a.key).user, a.user)
  for (const bad of [undefined, null, ['北阁'], 1234, 'a', '😀😀', '干 员', '<b>x</b>', '西'.repeat(17)])
    assert.throws(() => service.register(bad, gate, 'names'), { status: 400 })
  const invalidKey = a.key.slice(0, -1) + (a.key.endsWith('0') ? '1' : '0')
  for (const bad of [undefined, gate, ['北阁'], {}, 'a'.repeat(500), invalidKey, a.user.id]) {
    assert.throws(() => service.login(bad, 'bad-login'), { status: 401, message: '个人通行码无效' })
  }
})

test('拒绝模糊、伪造和过期会话，开发环境会话与 HTTPS 分开', (t) => {
  const { open } = temp(t)
  let clock = Date.now()
  const service = open({ now: () => clock })
  const { user, key, cookie } = service.register('橙子')
  assert.doesNotMatch(cookie, /; Secure/)
  const {
    headers: { cookie: pair },
  } = request(cookie)
  const name = pair.split('=')[0]
  const withOtherCookies = { headers: { cookie: 'theme=1; ' + pair + '; other=1' } }
  assert.deepEqual(service.read(withOtherCookies), user)
  for (const invalid of [
    undefined,
    [pair],
    'foo=' + pair,
    name + '=' + key,
    pair + '; ' + pair,
    pair + 'x',
    name + '=' + 'x'.repeat(43),
  ]) {
    assert.equal(service.read({ headers: { cookie: invalid } }), null)
  }
  assert.equal(open({ secure: true }).read(request(cookie)), null)
  clock += 7 * 24 * 3600 * 1000 - 1
  assert.deepEqual(service.read(request(cookie)), user)
  clock++
  assert.equal(service.read(request(cookie)), null)
  const fresh = service.login(key)
  assert.deepEqual(service.read(request(fresh.cookie)), user)
})

test('同一账号只保留最近八个会话，失效会话不能注销其他设备', (t) => {
  const { open } = temp(t)
  const service = open({ now: () => 123 })
  const { user, key, cookie } = service.register('北桥')
  const sessions = Array.from({ length: 8 }, () => request(service.login(key).cookie))
  assert.equal(service.read(request(cookie)), null)
  service.logout(request(cookie))
  for (const req of sessions) assert.deepEqual(service.read(req), user)
})

test('注册和登录按来源限流，拒绝无效凭证时不影响在线会话，下一分钟恢复', (t) => {
  const { open } = temp(t)
  let time = 0
  const service = open({ now: () => time })
  const a = service.register('北岸', '', 'lan-a')
  for (let i = 0; i < 12; i++) assert.throws(() => service.login('', 'lan-a'), { status: 401 })
  assert.throws(() => service.login(a.key, 'lan-a'), { status: 429 })
  assert.throws(() => service.register('西岸', '', 'lan-a'), { status: 429 })
  assert.deepEqual(service.read(request(a.cookie)), a.user)
  assert.deepEqual(service.login(a.key, 'lan-b').user, a.user)
  time = 60000
  assert.deepEqual(service.login(a.key, 'lan-a').user, a.user)
})

test('写入繁忙时注册失败不泄露内部信息，也不会留下占用昵称的半成品', (t) => {
  const { open, path } = temp(t)
  const service = open()
  const external = new DatabaseSync(path)
  try {
    external.exec('BEGIN IMMEDIATE')
    assert.throws(() => service.register('临江'), { status: 503, message: '账号服务暂时不可用，请稍后重试' })
    external.exec('ROLLBACK')
  } finally {
    external.close()
  }
  assert.equal(service.register('临江').user.name, '临江')
})
