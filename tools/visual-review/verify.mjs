// Check the actual standalone deliverable from a clean file:// context.
// Proof images are screenshots of the finished editorial comparison, including source labels.
import { chromium } from 'playwright-core'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { library } from '../../src/armory.js'
import { critiques, scenes } from './critique.mjs'
const root = resolve(import.meta.dirname, '../..')
const url = pathToFileURL(join(root, '三款游戏武器美术对照.html')).href
const dest = join(root, '实机截图/三作美术复核')
const temp = join(root, 'output/online-test/game-look/qa')
await Promise.all([mkdir(dest, { recursive: true }), mkdir(temp, { recursive: true })])
const refs = JSON.parse(await readFile(join(import.meta.dirname, 'references.json'), 'utf8'))
const items = library.filter((r) => ['primary', 'sidearm'].includes(r.slot))
const hash = (b) => createHash('sha256').update(b).digest('hex')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
let page
const report = {
  source: hash(await readFile(join(root, '三款游戏武器美术对照.html'))),
  pictures: [],
  items: [],
  scene: [],
  sheets: [],
  errors: [],
  mobile: [],
  tested: [],
}
const pause = (t) => page.waitForTimeout(t)
const click = (sel) => page.locator(sel).first().click()
const go = (v, container = 'body') => click(container + ' [data-go="' + v + '"]:visible')
const tab = (v) => click('#views [data-tab="' + v + '"]')
const requireImages = async (sel, n) => {
  const check = async () =>
    page.waitForFunction(
      ({ sel, n }) => {
        const nodes = Array.from(document.querySelectorAll(sel))
        return (
          nodes.length === n &&
          nodes.every((el) => el.complete && el.naturalWidth > 0 && !el.classList.contains('pending'))
        )
      },
      { sel, n },
      { timeout: 26000 },
    )
  try {
    await check()
  } catch (error) {
    const failed = await page
      .locator(sel)
      .evaluateAll((a) =>
        a
          .filter((i) => !i.naturalWidth || i.classList.contains('pending'))
          .map((i) => [i.alt, i.src.slice(0, 105)]),
      )
    console.log(
      'Image loading',
      sel,
      n,
      failed,
      'fallback count',
      await page.locator('.error,.unavailable').count(),
    )
    throw error
  }
  await page.locator(sel).evaluateAll((a) => Promise.all(a.map((img) => img.decode())))
}
const draw = async (id) => {
  await page.waitForFunction((id) => document.querySelector('#model')?.dataset.drawn === String(id), id)
  await pause(65)
}
const viewport = async (w, h) => {
  await page.setViewportSize({ width: w, height: h })
  await pause(100)
}
const dimensions = async () => {
  const d = await page.evaluate(() => ({
    display: innerWidth,
    width: document.body.scrollWidth,
    doc: document.documentElement.scrollWidth,
    offenders: [
      ...document.querySelectorAll(
        '.heading, .caption, .card-top, .table-controls, .move, .mast-content, .grid-head, #switch, .zoom-bottom',
      ),
    ]
      .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2)
      .map((el) => [el.className || el.id, el.clientWidth, el.scrollWidth]),
  }))
  assert.ok(d.doc <= d.display + 1 && d.width <= d.display + 1, JSON.stringify(d))
  assert.deepEqual(d.offenders, [], JSON.stringify(d))
  return d
}
const proof = async (selector, name) => {
  await page.mouse.move(1, 1)
  await page.evaluate(() => document.fonts.ready)
  await pause(130)
  const out = join(dest, name + '.jpg')
  const options = { path: out, type: 'jpeg', quality: 95, animations: 'disabled', timeout: 30000 }
  const bytes =
    selector === '#review'
      ? await page.screenshot({ ...options, fullPage: true })
      : await page.locator(selector).screenshot(options)
  report.pictures.push({ file: name + '.jpg', size: bytes.length, sha: hash(bytes) })
  console.log('Proof', name, Math.round(bytes.length / 1024) + ' KiB')
}
function observe(p) {
  p.setDefaultTimeout(16000)
  p.on('pageerror', (err) => {
    console.error(err.stack.slice(0, 480))
    report.errors.push(err.message)
  })
}
async function prepareOnline() {
  page = await browser.newPage({ viewport: { width: 1520, height: 1030 }, deviceScaleFactor: 1 })
  observe(page)
  await page.goto(url + '#item/0', { waitUntil: 'domcontentloaded' })
  await draw(0)
  await requireImages('#cards img', 2)
}
async function boards() {
  await tab('index')
  const selects = [
    ['both', 7, '01-两边同名七件'],
    ['one', 10, '02-一边同名十件'],
    ['sample', 11, '03-同类样图十一件'],
  ]
  const visited = new Set()
  for (const [filter, count, name] of selects) {
    await go('filter/' + filter)
    assert.equal(await page.locator('.grid-item').count(), count)
    await requireImages('#grid img', count * 3)
    await dimensions()
    const picked = await page
      .locator('.grid-item')
      .evaluateAll((rows) => rows.map((el) => Number(el.dataset.go.split('/')[1])))
    for (const id of picked) {
      assert.ok(!visited.has(id))
      visited.add(id)
    }
    report.sheets.push({ filter, picked })
    await proof('#board', name)
  }
  assert.deepEqual(
    [...visited].sort((a, b) => a - b),
    items.map((r) => r.id),
  )
  await go('filter/all')
  await go('format/cards')
  assert.equal(await page.locator('#board.aligned-table').count(), 0)
  await go('family/7')
  assert.equal(await page.locator('.grid-item').count(), 4)
  await go('family/all')
  await page.locator('#search').fill('Ｐ ９０')
  assert.equal(await page.locator('.grid-item').count(), 1)
  await page.locator('#search').fill('unlisted-example')
  assert.equal(await page.locator('.grid-item').count(), 0)
  await go('clear')
  await go('format/list')
  await go('item/0', '#grid')
  report.tested.push(
    'Three coverage cohorts partition the catalogue, search, empty result, filters and both list formats',
  )
}
async function exerciseItems() {
  for (const [index, r] of items.entries()) {
    await draw(r.id)
    await requireImages('#cards img', 2)
    const observed = await page.evaluate(() => {
      const l = document.querySelector('#left'),
        rr = document.querySelector('#right')
      return {
        name: document.querySelector('h1').textContent,
        role: [l, rr].map((c) => c.querySelector('.flag').textContent),
        sizes: [l, rr].map((c) => {
          let i = c.querySelector('img')
          return [i.naturalWidth, i.naturalHeight]
        }),
        source: [l, rr].map((c) => c.querySelector('a').href),
        caption: [l, rr].map((c) => c.querySelector('strong').textContent),
        title: document.querySelector('#note h3').textContent,
      }
    })
    const meta = refs.refs[r.id]
    assert.equal(observed.name, r.code)
    assert.deepEqual(observed.source, [meta.df.link, meta.mw.link])
    assert.deepEqual(
      observed.sizes,
      [meta.df, meta.mw].map((d) => [d.width, d.height]),
    )
    assert.deepEqual(observed.caption, [meta.df.name, meta.mw.name])
    assert.equal(observed.title, critiques[r.id][1])
    await dimensions()
    const key = hash(await page.locator('#model').screenshot({ type: 'jpeg', quality: 88 }))
    report.items.push({ id: r.id, frame: key, ...observed })
    if ([0, 3, 7, 23].includes(r.id)) {
      await proof('#review', '条目-' + String(index + 1).padStart(2, '0') + '-' + r.code)
      if (r.id === 7) {
        await go('clay', '#center')
        await pause(150)
        assert.equal(await page.locator('#center [data-go=clay]').getAttribute('aria-pressed'), 'true')
        await proof('#review', '条目-08-灰模')
        await go('clay', '#center')
      }
    }
    await page.keyboard.press('ArrowRight')
  }
  await draw(0)
  assert.equal(new Set(report.items.map((x) => x.frame)).size, 28)
  console.log('Verified models', report.items.length, 'and image slots', report.items.length * 2)
  await page.locator('#range').selectOption('both')
  const order = []
  for (let i = 0; i < 7; i++) {
    await page.waitForFunction(() => document.querySelector('#model')?.dataset.drawn != null)
    order.push(await page.locator('#titlebar h1').textContent())
    await page.keyboard.press('ArrowRight')
  }
  assert.deepEqual(
    order,
    report.items.filter((r) => r.role.every((s) => s === '游戏同名')).map((r) => r.name),
  )
  await page.locator('#range').selectOption('all')
  report.tested.push('All current meshes, image dimensions, publication links and 7-entry loop')
}
async function interactive() {
  await draw(0)
  const snap = async () => hash(await page.locator('#model').screenshot())
  const before = await snap()
  const box = await page.locator('#model').boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 76, y + 37, { steps: 10 })
  await page.mouse.up()
  await pause(120)
  const after = await snap()
  assert.notEqual(before, after)
  await go('reset', '#center')
  await pause(160)
  await go('spin', '#center')
  await pause(220)
  const spinning = await snap()
  await pause(220)
  assert.notEqual(spinning, await snap())
  await go('reset', '#center')
  await page.keyboard.press('2')
  await page.locator('#zpane canvas').waitFor()
  await go('clay', '#zoom')
  assert.equal(await page.locator('#zoom [data-go=clay]').getAttribute('aria-pressed'), 'true')
  await go('clay', '#zoom')
  await go('raw', '#zoom')
  await requireImages('#zpane img', 1)
  assert.equal(await page.locator('#zpane img').evaluate((img) => img.naturalWidth), 1664)
  await go('raw', '#zoom')
  await page.keyboard.press('1')
  await requireImages('#zpane img', 1)
  await go('plus', '#zoom')
  assert.equal(await page.locator('#scale').textContent(), '150%')
  await page.keyboard.press('3')
  await requireImages('#zpane img', 1)
  assert.equal(await page.locator('#scale').textContent(), '100%')
  await page.keyboard.press('ArrowRight')
  await requireImages('#zpane img', 1)
  assert.equal(await page.locator('#ztitle b').innerText(), items[1].code)
  await page.keyboard.press('Escape')
  await page.locator('#zoom').waitFor({ state: 'hidden' })
  await draw(1)
  assert.equal(await page.locator('#center #model').count(), 1)
  await go('about')
  await page.locator('#about').waitFor()
  assert.equal(await page.locator('#about .reader li').count(), 4)
  await go('item/7', '#about')
  await draw(7)
  assert.equal(await page.locator('dialog[open]').count(), 0)
  report.tested.push(
    'Orbit, auto rotation, clay, original capture, fit, enlargement, adjacent selection, source notes',
  )
}
async function checkDuplicate() {
  await tab('mesh')
  await requireImages('#mesh img', 4)
  assert.equal(await page.locator('#mesh .percent span').textContent(), '97.7%')
  assert.equal(await page.locator('#mesh .base-view').count(), 2)
  assert.ok((await page.locator('#mesh .explain-pair').textContent()).includes('1,276'))
  await proof('#review', '04-本作两件底模复核')
  await go('item/21', '#mesh')
  await draw(21)
  await click('#note [data-tab=mesh]')
  await page.locator('#mesh').waitFor()
  report.tested.push('Internal normalized triangle audit and colour/clay pairs')
}
async function gamePictures() {
  await tab('scene')
  for (const [index, s] of scenes.entries()) {
    await go('scene/' + s.key, '#rail')
    await requireImages('#cards img', 3)
    await dimensions()
    const sizes = await page
      .locator('#cards img')
      .evaluateAll((nodes) => nodes.map((e) => [e.naturalWidth, e.naturalHeight]))
    assert.deepEqual(sizes[1], [1600, 900])
    assert.deepEqual(sizes[2], [refs.scenes[s.mw].width, refs.scenes[s.mw].height])
    assert.ok((await page.locator('#left .caption').innerText()).includes(s.clock))
    assert.ok((await page.locator('#how').innerText()).includes(s.clip))
    assert.equal(await page.locator('#right .caption a').getAttribute('href'), refs.scenes[s.mw].link)
    report.scene.push({ name: s.name, clock: s.clock, sizes })
    await proof('#review', '场景-0' + (index + 1) + '-' + s.name)
  }
  await page.keyboard.press('1')
  await requireImages('#zpane img', 1)
  assert.equal(await page.locator('#zpane img').evaluate((i) => i.naturalWidth), 798)
  await page.keyboard.press('Escape')
  report.tested.push('Four dated, full-frame scene comparisons')
}
async function responsive() {
  await tab('item')
  await go('group/7', '#rail')
  await go('peer/31', '#nearby')
  await draw(31)
  for (const [w, h] of [
    [1680, 960],
    [1280, 720],
    [1024, 720],
    [860, 510],
    [768, 1024],
    [720, 540],
    [430, 880],
    [390, 844],
    [360, 800],
    [320, 670],
  ]) {
    await viewport(w, h)
    await requireImages('#cards img', 2)
    await dimensions()
    if (w === 390)
      await page.screenshot({ path: join(temp, 'mobile.jpg'), type: 'jpeg', quality: 89, fullPage: true })
    await page.keyboard.press('2')
    await page.locator('#zpane canvas').waitFor()
    await dimensions()
    await page.keyboard.press('Escape')
    await page.locator('#center canvas').waitFor()
    await tab('scene')
    await dimensions()
    await tab('mesh')
    await dimensions()
    await tab('index')
    await go('filter/both')
    await dimensions()
    await tab('item')
    report.mobile.push([w, h])
  }
  console.log('Layouts checked', report.mobile.length)
  report.tested.push('Desktop and mobile layouts')
}
async function offline() {
  await page?.close()
  page = await browser.newPage({ viewport: { width: 1280, height: 800 }, offline: true })
  observe(page)
  await page.goto(url + '#item/7', { waitUntil: 'domcontentloaded' })
  await draw(7)
  await page.waitForFunction(() => document.querySelectorAll('.error').length === 2)
  assert.equal(await page.locator('#cards .error a').count(), 4)
  await go('raw', '#center')
  await requireImages('#center img', 1)
  await tab('scene')
  await requireImages('#left img,#center img', 2)
  await page.locator('#right .error').waitFor()
  for (const a of await page.locator('#right .error a').all()) {
    const href = await a.getAttribute('href')
    if (href.startsWith('./')) assert.ok((await readFile(resolve(root, href))).length > 10000)
  }
  await page.screenshot({ path: join(temp, 'no-network.jpg'), type: 'jpeg', quality: 89 })
  await tab('item')
  await page.context().setOffline(false)
  console.log('Reconnect', await page.evaluate(() => navigator.onLine))
  await requireImages('#cards img', 3)
  report.tested.push('Offline fallback, retained owner screenshots and recovery')
  await page.close()
  page = await browser.newPage({ viewport: { width: 1280, height: 800 }, offline: true })
  observe(page)
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (what, ...rest) {
      return what === 'webgl2' ? null : original.call(this, what, ...rest)
    }
  })
  await page.goto(url + '#item/7', { waitUntil: 'domcontentloaded' })
  await requireImages('#center img', 1)
  assert.ok((await page.locator('#how').innerText()).includes('WebGL'))
  report.tested.push('WebGL unavailable fallback to signed game captures')
}
try {
  if (!process.argv.includes('--network-only')) {
    await prepareOnline()
    if (!process.argv.includes('--ui-only')) {
      await boards()
      await exerciseItems()
    }
    await interactive()
    await gamePictures()
    await checkDuplicate()
    await responsive()
  }
  await offline()
  assert.deepEqual(report.errors, [])
  console.log('PASS', report.tested.length, report.pictures.length, 'proofs')
} catch (e) {
  console.log('Stopped at', page?.url().slice(-60), report.tested)
  await page?.screenshot({ path: join(temp, 'issue.jpg'), type: 'jpeg', quality: 94 }).catch(() => {})
  throw e
} finally {
  const partial = process.argv.includes('--ui-only') || process.argv.includes('--network-only')
  const ok = report.tested.length === 8 && report.errors.length === 0 && report.pictures.length === 13
  const filename = partial ? 'interactive-checks.json' : ok ? 'review-checks.json' : 'failed-checks.json'
  await writeFile(join(temp, filename), JSON.stringify(report, null, 2))
  await browser.close()
}
