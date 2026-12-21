// Local QA only. Each run starts with an empty server and isolated browser
// sessions. Seed just the extracted inventory, then use the real online UI.
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { openWeb } from '../server/web.js'
import { openProfiles } from '../server/profiles.js'
import { deposit } from '../src/cargo.js'
import { auditMarket, controlMarket } from '../server/market/admin.js'

const dataDir = await mkdtemp(join(tmpdir(), 'spillway-market-'))
const shots = 'output/online-test/market'
await mkdir(shots, { recursive: true })
const publicDir = resolve('output/online/public')
let host, browser
const errors = [],
  pages = []
const signedOut = new WeakSet()
const select = (p, attr, k, v) =>
  p.locator(`[data-${attr}="${k}"]${v == null ? '' : '[data-value="' + v + '"]'}`).first()
const click = (p, k) => select(p, 'lobby', k).click()
const mx = (p, k, v) => select(p, 'mx', k, v).click()
const cash = (p, s) => p.locator('.sw-wallet').filter({ hasText: s }).waitFor()
const shot = async (p, name) => {
  if (!name.startsWith('failure-')) await p.locator('#toast').waitFor({ state: 'hidden' })
  await p.waitForTimeout(240)
  if (await p.locator('[data-scroll=mx-history]').isVisible()) {
    const times = await p.locator('[data-cell="记账时间"]').allTextContents()
    assert.ok(times.length)
    for (const time of times) assert.match(time, /^\d+月\d+日\s+\d{2}:\d{2}$/u)
  }
  await p.screenshot({ path: join(shots, name + '.jpg'), quality: 92 })
}
const dialog = (p) => p.locator('.sw-modal')
async function create(name) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 } })
  const p = await context.newPage()
  pages.push(p)
  p.setDefaultTimeout(14000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('response', (r) => {
    const path = new URL(r.url()).pathname
    if (signedOut.has(p) && path === '/api/market' && r.status() === 401) return
    if (r.status() >= 400 && !(path === '/api/trade' && r.status() === 409))
      errors.push(r.status() + ' ' + path)
  })
  await p.goto(host.origin, { waitUntil: 'domcontentloaded' })
  await p.locator('[name=name]').fill(name)
  const response = p.waitForResponse((r) => r.url().endsWith('/api/register'))
  await click(p, 'register')
  const { user } = await (await response).json()
  await click(p, 'saved')
  await cash(p, '10,000')
  return { p, id: user.id }
}
async function loseFirstReply(p, action) {
  const requests = []
  await p.route(
    '**/api/' + action,
    async (route) => {
      requests.push(route.request().postData())
      if (requests.length === 1) {
        const sent = await route.fetch()
        assert.equal(sent.status(), 200)
        return route.abort('failed')
      }
      return route.continue()
    },
    { times: 2 },
  )
  return ({ receipt }) => {
    assert.equal(receipt?.replayed, true)
    assert.equal(requests.length, 2)
    assert.equal(requests[0], requests[1])
    assert.equal(JSON.parse(requests[0]).requestId, receipt.requestId)
  }
}
async function submit(p) {
  const done = p.waitForResponse((r) => r.url().endsWith('/api/trade'))
  await click(p, 'confirm')
  const response = await done
  await dialog(p).waitFor({ state: 'hidden' })
  return { p, status: response.status(), body: await response.json() }
}
async function list(p, index, price) {
  await mx(p, 'tab', 'sell')
  await mx(p, 'index', index)
  await p.locator('[name=mxPrice]').fill(String(price))
  await mx(p, 'list')
  const result = await submit(p)
  assert.equal(result.status, 200)
  assert.equal(result.body.receipt.price, price)
}
async function fit(p) {
  const bad = await p
    .locator(
      '.mx-top,.sw-nav,.mx-toolbar,.mx-body aside,.mx-body,.mx-directory,.mx-step,.mx-action,.mx-row,.mx-depth',
    )
    .evaluateAll((els) =>
      els
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
    )
  assert.deepEqual(bad, [])
}
try {
  host = await openWeb({ fixtureAccounts: true, dataDir, publicDir })
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--no-proxy-server',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
    ],
  })
  const { p: seller, id } = await create('岚桥')
  const seed = openProfiles(join(dataDir, 'players.sqlite'))
  const { profile } = seed.visit(id, (q) => {
    for (const item of ['cell', 'cell', 'cell', 'wire', 'modvest1'])
      assert.ok(deposit(q, item, { source: 'raid', condition: item === 'modvest1' ? 83 : 100 }))
  })
  seed.close()
  const index = profile.stash.length - 5
  await seller.reload()
  // Leaving an unsubmitted listing unwinds to the same warehouse and briefing.
  await click(seller, 'kit')
  await seller.locator('[data-fit=warehouse]').click()
  await seller.locator('[data-lobby=inspect][data-index="' + index + '"]').click()
  await click(seller, 'consign')
  await seller.locator('[name=mxPrice]').fill('1800')
  await seller.keyboard.press('Escape')
  await seller.locator('.wh-room').waitFor()
  await click(seller, 'back')
  await seller.locator('[data-fit=acceptKit]').waitFor()
  await seller.keyboard.press('Escape')
  await seller.locator('.sw-create').waitFor()
  await click(seller, 'stash')
  await seller.locator('[data-lobby=inspect][data-index="' + index + '"]').click()
  await click(seller, 'consign')
  await seller.locator('[name=mxPrice]').fill('1800')
  await seller.locator('.mx-total').filter({ hasText: '1,566' }).waitFor()
  await shot(seller, '01-list')
  await mx(seller, 'list')
  await dialog(seller).waitFor()
  await shot(seller, '02-confirm')
  const { body } = await submit(seller)
  assert.equal(body.receipt.price, 1800)
  await list(seller, index, 2000)
  await list(seller, index, 2200)
  await list(seller, index, 1200)
  await list(seller, index, 1600)
  await cash(seller, '9,736')
  await shot(seller, '03-orders')
  await mx(seller, 'cancel')
  assert.equal((await submit(seller)).body.receipt.kind, 'cancel')
  await seller.goto('about:blank')
  console.log('仓库寄售、净价及撤回已通过，卖家已离线')
  const buyers = await Promise.all(['林川', '浅岸'].map(create))
  for (const { p } of buyers) {
    await click(p, 'market')
    await mx(p, 'item', 'cell')
    await p.locator('.mx-total').filter({ hasText: '1,800' }).waitFor()
    await fit(p)
  }
  const first = buyers[0].p
  await mx(first, 'favorite')
  await first.locator('.mx-favorite[aria-pressed=true]').waitFor()
  assert.equal(await buyers[1].p.locator('.mx-favorite').getAttribute('aria-pressed'), 'false')
  await mx(first, 'group', 'favorites')
  assert.equal(await first.locator('.mx-row').count(), 1)
  await mx(first, 'group', '')
  await shot(first, '04-buy')
  await first.locator('[name=mxQuery]').fill('蓄电')
  assert.equal(await first.locator('.mx-row').count(), 1)
  await first.locator('[name=mxQuery]').fill('')
  await mx(first, 'amount', 2)
  await first.locator('.mx-total').filter({ hasText: '3,800' }).waitFor()
  await mx(first, 'amount', 1)
  for (const [width, height] of [
    [1280, 720],
    [1024, 660],
    [390, 844],
  ]) {
    await first.setViewportSize({ width, height })
    await fit(first)
    await shot(first, '05-buy-' + width)
  }
  await first.setViewportSize({ width: 1440, height: 810 })
  await mx(first, 'buy')
  await dialog(first).waitFor()
  const database = join(dataDir, 'players.sqlite')
  const waitMode = (paused) =>
    Promise.all(
      buyers.map(({ p }) =>
        p.waitForFunction((flag) => document.querySelector('[data-mx=buy]')?.disabled === flag, paused),
      ),
    )
  controlMarket(database, 'pause')
  await waitMode(true)
  await dialog(first).waitFor({ state: 'hidden' })
  await shot(first, '10-paused')
  assert.equal(auditMarket(database).sold, 0)
  controlMarket(database, 'resume')
  await waitMode(false)
  console.log('在线维护阻止新成交并关闭旧确认，恢复无需重启服务器')
  await Promise.all(buyers.map(({ p }) => mx(p, 'buy')))
  const results = await Promise.all(buyers.map(({ p }) => submit(p)))
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
  const winner = results.find((r) => r.status === 200),
    loser = results.find((r) => r.status === 409)
  assert.equal(winner.body.profile.layout.stash.at(-1).bound, true)
  await cash(winner.p, '8,200')
  await cash(loser.p, '10,000')
  console.log('两人确认同一件物资，仅一人扣款并收货')
  const retry = loser.p
  await retry.locator('.mx-total').filter({ hasText: '2,000' }).waitFor()
  await mx(retry, 'buy')
  const verifyDirect = await loseFirstReply(retry, 'trade')
  const next = await submit(retry)
  assert.equal(next.status, 200)
  verifyDirect(next.body)
  await cash(retry, '8,000')
  await mx(retry, 'group', 'recent')
  await retry.locator('.mx-row').filter({ hasText: '上次买入 2,000' }).waitFor()
  await retry.locator('.mx-total').filter({ hasText: '2,200' }).waitFor()
  await shot(retry, '11-recent')
  console.log('付款成功后丢失 HTTP 回包，原请求重发未二次扣款')
  await seller.goto(host.origin)
  await cash(seller, '13,156')
  await click(seller, 'market')
  await mx(seller, 'tab', 'history')
  await seller.locator('.mx-columns').filter({ hasText: '售出' }).first().waitFor()
  assert.equal(await seller.locator('.mx-columns').filter({ hasText: '售出' }).count(), 2)
  await shot(seller, '06-ledger')
  await seller.reload()
  await cash(seller, '13,156')
  console.log('卖家到账 13,156，刷新不重复')

  // Continue with a fresh pair of unbound test copies. Both checkout paths
  // must consume the original live orders instead of generating substitutes.
  const gearSeed = openProfiles(join(dataDir, 'players.sqlite'))
  const gear = gearSeed.visit(id, (q) => {
    for (const item of ['modvest1', 'modoptic1']) assert.ok(deposit(q, item, { source: 'raid' }))
  }).profile
  const [vestUid, childUid] = gear.layout.stash.slice(-2).map((copy) => copy.uid)
  const workshopBuyer = buyers.find((row) => row.p === retry)
  const parent = gearSeed.visit(workshopBuyer.id, (q) =>
    assert.ok(deposit(q, 'modweapon1', { source: 'raid' })),
  ).profile
  gearSeed.close()
  await seller.reload()
  await click(seller, 'market')
  await list(seller, gear.stash.length - 2, 1500)
  await list(seller, gear.stash.length - 2, 1810)
  // A heartbeat that only credits a sale must leave the seller's own
  // unfinished loadout and its confirmation intact.
  await click(seller, 'home')
  await click(seller, 'kit')
  const editDraft = (key) =>
    seller
      .locator('[data-fit="' + key + '"]')
      .first()
      .click()
  await editDraft('plans')
  await editDraft('codes')
  await seller.locator('[name=kitCode]').fill('DL2-01-00000100')
  await editDraft('import')
  await editDraft('review')
  const draftLine = seller.locator('.ft-lines [data-key=vest]')
  await draftLine.waitFor()
  const savedLine = await draftLine.textContent()
  await seller.locator('.ft-bank').filter({ hasText: '13,056' }).waitFor()
  const kit = winner.p
  const fitClick = (key) =>
    kit
      .locator('[data-fit="' + key + '"]')
      .first()
      .click()
  await click(kit, 'home')
  const supply = kit.waitForResponse((r) => r.url().endsWith('/api/supply'))
  await click(kit, 'kit')
  assert.equal((await supply).status(), 200)
  await fitClick('plans')
  await fitClick('codes')
  await kit.locator('[name=kitCode]').fill('DL2-01-00000100')
  await fitClick('import')
  await fitClick('review')
  await kit.locator('.ft-lines [data-key=vest]').filter({ hasText: '玩家寄售' }).waitFor()
  await shot(kit, '07-kit')
  const verifyKit = await loseFirstReply(kit, 'kit')
  const dressed = kit.waitForResponse((r) => r.url().endsWith('/api/kit'))
  await fitClick('confirm')
  const kitResult = await (await dressed).json()
  verifyKit(kitResult)
  assert.equal(kitResult.profile?.gearUids.vest, vestUid, kitResult.error)
  assert.equal(kitResult.profile.credits, 6700)
  await seller.locator('.ft-bank').filter({ hasText: '14,406' }).waitFor()
  assert.equal(await draftLine.textContent(), savedLine)
  await seller.goto('about:blank')
  console.log('卖家编辑中的配装草稿和确认明细在寄售到账后保持不变')
  console.log('配装台按 1,500 成交，实际收到卖家托管的原编号物资')

  await retry.reload()
  await click(retry, 'stash')
  await retry.locator('[data-lobby=inspect][data-index="' + (parent.stash.length - 1) + '"]').click()
  await click(retry, 'workshop')
  await retry.locator('[data-part=optic]').first().click()
  await retry.locator('[data-uid="buy:modoptic1"]').filter({ hasText: '玩家寄售' }).click()
  await retry.locator('[data-lobby=editCommit]').filter({ hasText: /购买安装.*1,810/ }).waitFor()
  await shot(retry, '08-workshop')
  const verifyWorkshop = await loseFirstReply(retry, 'workshop')
  const stored = retry.waitForResponse((r) => r.url().endsWith('/api/workshop'))
  await click(retry, 'editCommit')
  const workshopResult = await (await stored).json()
  verifyWorkshop(workshopResult)
  assert.equal(workshopResult.profile?.layout.stash.at(-1).attached.optic.uid, childUid, workshopResult.error)
  assert.equal(workshopResult.profile.credits, 6190)
  await retry.locator('.ws-top [aria-label=账户余额]').filter({ hasText: '6,190' }).waitFor()
  await retry.locator('.ws-shelf [data-uid="' + childUid + '"][aria-pressed=true]').waitFor()
  assert.equal(await retry.locator('[role=dialog]:visible').count(), 0)
  await retry.keyboard.press('Escape')
  await retry.locator('.ws-overview [data-part=optic].filled').waitFor()
  await click(retry, 'editBack')
  await retry.locator('.wh-drawer').waitFor()
  await seller.goto(host.origin)
  // 1,500 - 45 - 150, and 1,810 - 55 - 181.
  await cash(seller, '16,035')
  await click(seller, 'market')
  await mx(seller, 'tab', 'history')
  await seller.locator('.mx-columns').filter({ hasText: '售出' }).nth(3).waitFor()
  await shot(seller, '09-full-ledger')
  await seller.setViewportSize({ width: 390, height: 844 })
  const checkLedger = async () => {
    const overflow = await seller
      .locator('.mx-ledger,.mx-ledger [data-scroll],.mx-columns')
      .evaluateAll((rows) => rows.some((el) => el.scrollWidth > el.clientWidth + 2))
    assert.equal(overflow, false)
  }
  await checkLedger()
  await shot(seller, '12-history-390')
  await mx(seller, 'tab', 'orders')
  await checkLedger()
  const cancelAt = await seller.locator('[data-mx=cancel]').first().boundingBox()
  assert.ok(cancelAt.x >= 0 && cancelAt.x + cancelAt.width <= 390)
  await shot(seller, '13-orders-390')
  const audit = auditMarket(join(dataDir, 'players.sqlite'))
  assert.equal(audit.ok, true)
  assert.equal(audit.sold, 4)
  assert.equal(audit.open, 2)
  assert.equal(audit.pending, 0)
  assert.equal(audit.listing, 364)
  assert.equal(audit.commission, 711)
  await writeFile(join(shots, 'reconciliation.json'), JSON.stringify(audit, null, 2) + '\n')
  const other = await seller.context().newPage()
  await other.goto(host.origin)
  signedOut.add(seller)
  await click(other, 'logout')
  await seller.locator('[data-lobby=showLogin]').waitFor()
  assert.equal(await seller.locator('.mx-ledger').count(), 0)
  await other.close()
  console.log('手机账单和撤回按钮无横向溢出。其他标签退出后旧页面清除账单')
  console.log('单件补购成交，原件随组合入库。卖家累计 4 笔到账，最终余额 16,035')
  const vendor = await create('云栖')
  const supplier = openProfiles(database)
  const supplies = supplier.visit(vendor.id, (q) => {
    for (let i = 0; i < 2; i++) assert.ok(deposit(q, 'aid', { source: 'raid' }))
  })
  supplier.close()
  await vendor.p.reload()
  await click(vendor.p, 'market')
  for (const price of [1450, 1600]) await list(vendor.p, supplies.profile.stash.length - 2, price)
  const { p: customer } = await create('桥南')
  await click(customer, 'market')
  await mx(customer, 'group', '补给')
  await mx(customer, 'item', 'aid')
  const selected = (value) => customer.locator(`[data-mx=source][data-value=${value}][aria-pressed=true]`).waitFor()
  await selected('player')
  await customer.locator('.mx-total').filter({ hasText: '1,450' }).waitFor()
  await shot(customer, '14-supply')
  await mx(customer, 'source', 'system')
  await mx(customer, 'buy')
  await dialog(customer).filter({ hasText: '系统补给' }).waitFor()
  await click(customer, 'cancel')
  await mx(customer, 'source', 'player')
  await mx(customer, 'buy')
  await dialog(customer).filter({ hasText: '玩家寄售' }).waitFor()
  const bought = await submit(customer)
  assert.equal(bought.body.receipt.kind, 'buy')
  await cash(customer, '8,550')
  await mx(customer, 'item', 'aid')
  await selected('system')
  await customer.locator('.mx-sources').filter({ hasText: '1,600' }).waitFor()
  await shot(customer, '15-supply')
  await mx(customer, 'buy')
  const received = customer.waitForResponse((r) => r.url().endsWith('/api/inventory'))
  await click(customer, 'confirm')
  assert.equal((await (await received).json()).profile.credits, 7100)
  const check = auditMarket(database)
  assert.equal(check.ok, true)
  assert.equal(check.sold, audit.sold + 1)
  assert.equal(check.open, audit.open + 1)
  console.log('同价优先玩家，较低系统价单独结算，玩家订单只成交一次')
  assert.deepEqual(errors, [])
} catch (e) {
  for (const [i, p] of pages.entries())
    if (p.url() !== 'about:blank' && (await p.locator('.sw-wallet').count()))
      await shot(p, 'failure-' + i).catch(() => {})
  throw e
} finally {
  await browser?.close()
  await host?.close()
  await rm(dataDir, { recursive: true, force: true })
}
