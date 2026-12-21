// Optional fixture for tools/online-browser.mjs --copies. It receives the
// disposable directory of that run, never a live data directory or account.
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { openProfiles } from '../server/profiles.js'
import { deposit } from '../src/cargo.js'
import { gearId, overviewSlots, slotsFor, levels, compatible, parts } from '../src/kitCatalog.js'
import { kitQuote, applyKit, outfit, selectCopy } from '../src/kit.js'

export async function checkCopies({ page, workspace, register, origin, click, shot }) {
  const result = page.waitForResponse((r) => r.url().endsWith('/api/register'))
  await register(page, '澄江', origin)
  const account = (await (await result).json()).user.id
  const root = gearId('weapon', 1)
  const state = seedWorkshopAccount(workspace, account)
  const at = state.layout.stash
  const i = state.stash.indexOf(root),
    j = at.findIndex((p) => p.condition === 35)
  const parent = at[i],
    child = parent.attached.mag
  const inspect = (n) => page.locator('.sw-cell[data-index="' + n + '"]').click()
  const fitting = (selector) => page.locator(selector).first()
  const fit = (id) => fitting('[data-fit="' + id + '"]').click()
  const choose = (slot) => fitting('.ft-slot [data-fit=inspect][data-slot="' + slot + '"]').click()
  const copy = async (slot, index) => {
    await choose(slot)
    assert.equal(await fitting('[data-fit=pick][aria-pressed=true]').getAttribute('data-copy'), String(index))
    await page.keyboard.press('Escape')
  }
  const api = async (op, act) => {
    let res
    try {
      ;[res] = await Promise.all([
        page.waitForResponse((r) => r.url().endsWith('/api/' + op), { timeout: 25000 }),
        act(),
      ])
    } catch (error) {
      const view = await page.locator('#ops').getAttribute('data-sw')
      console.error('联机操作失败', op, view, await page.locator('#toast').textContent())
      if (view !== 'auth') await shot(page, 'fit/unexpected-' + op)
      throw error
    }
    const body = await res.json()
    assert.equal(res.status(), 200, body.error)
    return body.profile
  }
  const leaveSavedWorkshop = async () => {
    await page.locator('#ops:not([aria-busy=true]) .ws-overview .sw-mod-tally').waitFor()
    assert.equal(await page.locator('[data-lobby=editReset]').count(), 0)
    await click(page, 'editBack')
    await page.locator('.wh-drawer').waitFor()
  }
  await page.reload()
  await page.waitForFunction(() => window.ready, null, { timeout: 50000 })
  await click(page, 'stash')
  await inspect(i)
  await page.locator('.sw-contents').waitFor()
  await shot(page, 'copies-assembly')
  await click(page, 'workshop')
  await page.locator('[data-part=muzzle]').click()
  const replacement = at[state.stash.indexOf(gearId('muzzle', 2))].uid
  await page.locator('[data-uid="' + replacement + '"]').click()
  await page.locator('[data-lobby=editInstall]:enabled').waitFor()
  await shot(page, 'copies-workshop')
  await click(page, 'loFlip')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot(page, 'copies-narrow')
  await page.setViewportSize({ width: 1440, height: 810 })
  await click(page, 'recenter')
  await click(page, 'editBack')
  await click(page, 'editBack')
  await inspect(i)
  await click(page, 'plan')
  assert.match(await fitting('.ft-slot [data-slot=weapon]').getAttribute('aria-label'), /含 3 件/)
  await fit('warehouse')
  await inspect(j)
  await shot(page, 'copies-armor')
  await click(page, 'plan')
  await fit('plans')
  await copy('weapon', i)
  await copy('vest', j)
  await shot(page, 'copies-bench')
  await fit('review')
  assert.match(await page.locator('.ft-lines').textContent(), /35%/)
  await shot(page, 'copies-review')
  await fit('close')
  await fit('review')
  const applied = await api('kit', () => fit('confirm'))
  assert.equal(applied.credits, state.credits)
  assert.equal(applied.gearUids.weapon, parent.uid)
  assert.equal(applied.gearUids.mag, child.uid)
  assert.equal(applied.gearUids.vest, at[j].uid)
  assert.equal(applied.condition.vest, 35)
  assert.ok(applied.layout.stash.some((pos) => pos.condition === 90))
  const previous = applied.layout.stash.findIndex((pos) => pos.uid === state.gearUids.weapon)
  assert.equal(applied.layout.stash[previous].attached.mag.uid, state.gearUids.mag)
  await fit('warehouse')
  await inspect(previous)
  const separated = await api('detach', () => click(page, 'detach'))
  assert.equal(separated.layout.stash[previous].attached, undefined)
  assert.equal(separated.layout.stash.at(-1).uid, state.gearUids.mag)
  const restored = await api('state', () => page.reload())
  assert.deepEqual(restored, separated)
  await click(page, 'stash')
  const stored = restored.layout.stash.findIndex((p) => p.attached?.mag)
  await inspect(stored)
  await click(page, 'workshop')
  await page.locator('[data-part=mag]').click()
  await page.locator('[data-uid="' + state.gearUids.mag + '"]').click()
  await click(page, 'editInstall')
  const edited = await api('workshop', () => click(page, 'editSave'))
  assert.equal(edited.credits, applied.credits)
  assert.deepEqual(edited.gearUids, applied.gearUids)
  assert.equal(
    edited.layout.stash.find((p) => p.uid === restored.layout.stash[stored].uid).attached.mag.uid,
    state.gearUids.mag,
  )
  const beforeCost = edited.credits
  await leaveSavedWorkshop()
  await click(page, 'workshop')
  const shop = async (k, t = 1) => {
    const button = page.locator('[data-part=' + k + ']')
    if (!(await button.count())) await click(page, 'editExpand')
    await button.click()
    await page.locator('[data-uid="buy:' + gearId(k, t) + '"]').click()
    await click(page, 'editInstall')
  }
  await shop('optic', 4)
  await shop('stock', 2)
  await shop('guard', 2)
  await shop('leftPanel', 1)
  await shop('rightPanel', 2)
  await shop('device', 2)
  await shop('rearGrip', 2)
  await shop('magwell', 2)
  await shop('frontGrip', 1)
  await shop('barrel', 2)
  await page.locator('[data-part=optic]').click()
  await shot(page, 'p0-loaded')
  await click(page, 'editBack')
  await click(page, 'library')
  await page.locator('input[name=bookName]').fill('暮色')
  const single = await api('template', () => click(page, 'bookSave'))
  assert.equal(single.credits, beforeCost)
  assert.deepEqual(single.layout, edited.layout)
  assert.equal(single.templates[1][0].name, '暮色')
  await click(page, 'editReset')
  await click(page, 'library')
  await page.locator('[data-lobby=bookSlot]').first().click()
  await click(page, 'bookLoad')
  await page.locator('#toast').waitFor({ state: 'hidden' })
  assert.match(await page.locator('.sw-mod-tally').innerText(), /11 件，共 18 槽/)
  await click(page, 'editCompare')
  await shot(page, 'p0-original')
  await click(page, 'editCompare')
  const saved = await api('workshop', () => click(page, 'editSave'))
  const pos = saved.layout.stash.find((at) => at.uid === restored.layout.stash[stored].uid)
  assert.equal(Object.keys(pos.attached).length, 11)
  assert.equal(pos.attached.optic.id, gearId('optic', 4))
  assert.ok(saved.credits < beforeCost)
  assert.equal(saved.gearUids.weapon, applied.gearUids.weapon)
  await leaveSavedWorkshop()
  await click(page, 'plan')
  await choose('weapon')
  await fitting('.ft-choice-actions [data-fit=edit]').click()
  await shop('mount', 1)
  await click(page, 'editSave')
  await fit('plans')
  await fitting('[data-type=med]').click()
  const add = async (zone, id) => {
    await fitting('[data-fit=putIn][data-zone="' + zone + '"]').click()
    await fitting('[data-fit=add][data-id="' + id + '"]').click()
  }
  await add('pocket', 'aid')
  await fit('acceptSupply')
  await fitting('.ft-zone-pocket .ft-tile').dragTo(fitting('[data-grid=rig]'), {
    targetPosition: { x: 10, y: 10 },
  })
  await fitting('.ft-zone-rig .ft-tile').waitFor()
  await fitting('[data-type=med]').click()
  await add('pack', 'kit')
  await add('safe', 'plate')
  await fit('acceptSupply')
  await fitting('[data-type=ammo]').click()
  await add('pocket', 'ammo')
  await fit('acceptSupply')
  await shot(page, 'p0-kit')
  await fit('codes')
  assert.ok((await page.locator('[name=kitCode]').inputValue()).startsWith('DL3-'))
  await fit('close')
  await choose('helmet')
  await fitting('[data-fit=pick][data-tier="3"]').click()
  await fit('condition')
  await fitting('[data-fit=grade][data-idx="85"]').click()
  await shot(page, 'p0-condition')
  await fit('setLife')
  await fit('save')
  await page.locator('input[name=bookName]').fill('峡谷行动')
  const book = await api('template', () => fit('write'))
  assert.equal(book.credits, saved.credits)
  assert.deepEqual(book.layout, saved.layout)
  assert.equal(book.templates[0][0].orderLife.helmet, 85)
  assert.equal(book.templates[0][0].supplies.length, 4)
  await page.locator('[data-plan="0"]').click()
  await shot(page, 'p0-plans')
  await copy('weapon', saved.layout.stash.indexOf(pos))
  await fit('review')
  await shot(page, 'p0-review')
  const prepared = await api('kit', () => fit('confirm'))
  assert.equal(prepared.gearUids.weapon, pos.uid)
  assert.equal(prepared.gearUids.optic, pos.attached.optic.uid)
  assert.equal(prepared.gear.mount, 1)
  assert.equal(prepared.condition.helmet, 85)
  assert.deepEqual(prepared.secured, ['plate'])
  assert.deepEqual(
    prepared.layout.prepared.map((p) => p.zone),
    ['rig', 'pack', 'pocket'],
  )
  assert.equal(prepared.layout.prepared[0].x, 0)
  assert.equal(prepared.layout.prepared[0].y, 0)
  const reloaded = await api('state', () => page.reload())
  assert.deepEqual(reloaded, prepared)
  await click(page, 'kit')
  await fit('plans')
  await choose('weapon')
  await fit('remove')
  await page.locator('[data-plan="0"]').click()
  await choose('weapon')
  assert.equal(await fitting('[data-fit=pick][aria-pressed=true]').getAttribute('data-tier'), '1')
  await fit('back')
  console.log('单件、整套模板互相独立，补购成色、方案命名与保留草稿通过')
  for (let t = 1; t <= levels.weapon; t++) {
    await choose('weapon')
    await fitting('[data-fit=pick][data-tier="' + t + '"]').click()
    await fitting('.ft-choice-actions [data-fit=edit]').click()
    const visible = () => page.locator('.sw-ports button').evaluateAll((els) => els.map((el) => el.dataset.part))
    const compact = await visible()
    const installed = await page.locator('.sw-ports button.filled').evaluateAll((els) =>
      Object.fromEntries(els.map((el) => [el.dataset.part, true])),
    )
    assert.deepEqual(compact, overviewSlots(t, installed))
    assert.ok(compact.length < slotsFor(t).length)
    if ([1, 6, 10, 15, 19, 24].includes(t)) await shot(page, 'compact-' + t)
    await click(page, 'editExpand')
    const ports = await visible()
    assert.deepEqual(ports, slotsFor(t))
    await click(page, 'editExpand')
    assert.deepEqual(await visible(), compact)
    await click(page, 'editExpand')
    await page.locator('.sw-leader path[d]').first().waitFor({ state: 'attached' })
    for (const slot of ['optic', 'guard']) {
      if (!ports.includes(slot)) continue
      await page.locator('[data-part=' + slot + ']').click()
      const allowed = Object.values(parts).filter((it) => it.k === slot && compatible(t, slot, it.t)).length
      const shown = await page
        .locator('.sw-choices [data-item-id]')
        .evaluateAll((rows) => new Set(rows.map((el) => el.dataset.itemId).filter(Boolean)).size)
      assert.equal(shown, allowed)
      await click(page, 'editBack')
    }
    if ([1, 6, 10, 15, 19, 24].includes(t)) await shot(page, 'p0-family-' + t)
    await click(page, 'editBack')
    // Cancelling returns to the exact catalogue row that opened the editor.
    assert.equal(await fitting('[data-fit=pick][aria-pressed=true]').getAttribute('data-tier'), String(t))
    await fit('back')
  }
  assert.deepEqual(await api('state', () => page.reload()), prepared)
  console.log('24 款逐款打开预改装，适配列表、动态连线、取消预览与存档核对通过')
  console.log('独立预改装、交易所复核、配装台预览、四区携行与重新登录核对通过')
  await page.close()
  console.log('同款 35% 护甲与指定整件同时生效，预览取消、单件取下及重载通过')
}

export function seedWorkshopAccount(workspace, account) {
  const profiles = openProfiles(join(workspace, 'players.sqlite'))
  const root = gearId('weapon', 1)
  try {
    return profiles.visit(account, (q) => {
      q.credits = 200000
      const equip = (draft) => assert.ok(applyKit(q, draft, kitQuote(q, draft)))
      equip({ gear: { ...q.gear, mag: 2, muzzle: 1, support: 1, vest: 3, rig: 2, pack: 2, helmet: 2 } })
      for (const mag of [1, 3]) {
        const plan = outfit(q)
        deposit(q, root)
        selectCopy(q, plan, 'weapon', 1, q.stash.length - 1)
        plan.gear.mag = mag
        equip(plan)
      }
      for (const condition of [35, 90, 64])
        deposit(q, gearId('vest', 3), { condition, locked: condition === 64 })
      for (const [slot, tier] of [
        ['helmet', 4],
        ['pack', 2],
        ['sidearm', 2],
        ['support', 1],
        ['rig', 1],
        ['muzzle', 2],
      ])
        deposit(q, gearId(slot, tier))
    }).profile
  } finally {
    profiles.close()
  }
}
