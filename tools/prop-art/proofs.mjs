// Lay out the unaltered UI captures at their original aspect ratio. The
// three-title pages retain publisher captions and only use browser previews.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir, readFile } from 'node:fs/promises'
import { library } from '../../src/armory.js'
const out = resolve('实机截图/美术升级')
const catalog = join(out, '分组实拍')
await mkdir(catalog, { recursive: true })
const items = library.filter((r) => ['primary', 'sidearm'].includes(r.slot))
const file = pathToFileURL(resolve('武器库美术升级对照.html')).href
const pad = (i) => String(i).padStart(2, '0')
const live = process.argv.includes('--references')
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1680, height: 1000 }, offline: !live })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const src = async (key) => {
  const suffix = key === 'hands' ? '/hands' : ''
  const hash = (key === 'games' ? 'games' : 'photo') + '/0' + suffix
  await page.goto(file + '#' + hash, { timeout: 60000 })
  await page.locator('[data-pick="0"]').first().waitFor()
  if (key === 'games') await page.locator('[data-do="refs"]').click()
}
const css = `
body{overflow:visible;height:auto}body>:not(.proof){display:none!important}
.proof{color:#f2f6f8;background:linear-gradient(115deg,#14262f 0%,#08131c 34%,#0d1a22 100%);position:relative;width:1680px;padding:38px 45px 27px;overflow:hidden}
.proof header,.proof .stamp,.proof footer,.nameplate{display:flex;justify-content:space-between;align-items:center}
.proof .stamp{justify-content:start;gap:16px;font-size:21px;font-weight:550;color:#8aa3af;letter-spacing:.06em}
.proof .stamp b{font-style:italic;color:white;font-size:26px}
.proof .stamp i{width:1px;height:20px;background:#72929e6e}
.proof .stamp .logo{height:36px;width:38px}
.proof header{padding:0 0 24px;border-bottom:1px solid #abcddd40}
.proof header strong{font-size:17px;font-weight:450;color:#a0b6c0}
.proof .proofCols,.proof .proofRow{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:19px;align-items:stretch}
.proof .proofCols{margin:20px 0 5px;font-weight:600;font-size:26px}
.proof .proofCols div{display:flex;align-items:center;gap:12px}
.proof .proofCols div:before{content:'';display:inline-block;height:19px;width:5px;background:#8ca7b3;transform:skew(-13deg)}
.proof .proofCols .current:before{background:var(--hi)}
.proof .current{color:var(--hi)}
.proof .proofRow{margin-top:16px}
.proof .proofRow figure{position:relative;border:1px solid #7295a442;overflow:hidden;background:radial-gradient(ellipse at top,#1d3641,#06131f 80%)}
.proof figure.new{border-color:#59f2c761}
.proof img{width:100%;display:block}
.proof .credit{display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--fg);font-size:16px;padding:11px 16px;border-top:1px solid #7b959929;background:#0a171f}
.proof .credit b{font-size:17px;color:#dfe9ed;font-weight:550}
.proof .credit span{font-size:15px;color:#99aeb8}
.nameplate{position:absolute;top:0;left:0;gap:13px;color:#eef8fa;padding:8px 17px;background:#07141ceb;font-size:19px;line-height:1.42;letter-spacing:.02em;font-weight:580}
.nameplate span{color:#afc2cc;font:15px var(--mono);letter-spacing:.05em}
.new .nameplate span{color:var(--hi)}
.proof footer{margin-top:24px;border-top:1px solid #ffffff24;padding-top:17px;color:#9aafba;font-size:17px}
.proof footer b{font:15px var(--mono);letter-spacing:.12em;color:#82d5c0}
.proof.triple img{aspect-ratio:1.78;object-fit:contain}
.proof.triple .proofCols{font-size:24px}
.proof.triple .proofRow{margin-top:19px}
`
async function collect(rows, key) {
  const shots = []
  const triple = key === 'games'
  for (const row of rows) {
    const selected = page.locator('[data-pick="' + row.id + '"]')
    if (!(await selected.getAttribute('aria-current'))) await selected.click()
    const sel = '.pane:not([hidden]) img'
    await page.waitForFunction(
      ({ sel, count }) => {
        const nodes = Array.from(document.querySelectorAll(sel))
        return nodes.length === count && nodes.every((n) => n.complete && n.naturalWidth > 320)
      },
      { sel, count: triple ? 3 : 2 },
      { timeout: 15000 },
    )
    assert.ok((await page.locator('#title').innerText()).includes(row.code))
    const images = await page.locator(sel).evaluateAll((list) =>
      list.map((i) => {
        const f = i.closest('figure')
        return {
          url: i.src,
          title: f.querySelector('.ref-caption span')?.textContent,
          credit: f.querySelector('.ref-caption a')?.textContent.trim(),
          tag: f.querySelector('.card-caption span')?.textContent,
        }
      }),
    )
    shots.push({ id: row.id, code: row.code, n: pad(items.indexOf(row) + 1), images })
  }
  return shots
}
async function board(key, shots, filename, banner) {
  const triple = key === 'games',
    hands = key === 'hands'
  const title = triple ? '三款游戏画面对照' : hands ? '第一人称检视' : '武器库实机对照'
  const headings = triple ? ['三角洲行动', '随时随地搜打撤 · 新版', '现代战争'] : ['改版前', '新版']
  const footer = triple
    ? '中间为本作正侧视图。两侧均为同名游戏条目，构图与照明各不相同。'
    : hands
      ? '同一试用场，按 I 进入检视。新版按造型分别调整了手套位置与镜头构图。'
      : '左、右两列均来自离线游戏的武器库，同一视角与窗口尺寸。'
  const height = await page.evaluate(
    async ({ shots, title, headings, footer, banner, css, hands, triple }) => {
      const el = document.createElement('article')
      el.className = 'proof' + (triple ? ' triple' : '')
      el.style.setProperty('--cols', String(headings.length))
      const logo = document.querySelector('.brand .logo').outerHTML
      el.innerHTML =
        '<style>' +
        css +
        '</style><header><div class="stamp">' +
        logo +
        '<b>随时随地搜打撤</b><i></i>' +
        title +
        '</div><strong>' +
        banner +
        '</strong></header><div class="proofCols">' +
        headings.map((v, i) => '<div class="' + (i === 1 ? 'current' : '') + '">' + v + '</div>').join('') +
        '</div>'
      for (const row of shots) {
        const list = document.createElement('div')
        list.className = 'proofRow'
        row.images.forEach((image, i) => {
          const f = document.createElement('figure')
          if (i === 1) f.className = 'new'
          const img = new Image()
          img.referrerPolicy = 'no-referrer'
          img.src = image.url
          f.append(img)
          if (triple || hands) {
            const line = document.createElement('div')
            line.className = 'credit'
            const name = document.createElement('b'),
              source = document.createElement('span')
            name.textContent = triple && i !== 1 ? image.title : row.n + '   /   ' + row.code
            source.textContent = triple ? (i !== 1 ? image.credit : '本作实拍') : i === 1 ? '新版' : '改版前'
            line.append(name, source)
            f.append(line)
          } else {
            const flag = document.createElement('div')
            flag.className = 'nameplate'
            const serial = document.createElement('span')
            serial.textContent = row.n
            flag.append(serial, row.code)
            f.append(flag)
          }
          list.append(f)
        })
        el.append(list)
      }
      const line = document.createElement('footer')
      const mark = document.createElement('b')
      mark.textContent = '随时随地搜打撤'
      line.append(footer, mark)
      el.append(line)
      document.body.append(el)
      await document.fonts.ready
      await Promise.all([...el.querySelectorAll('img')].map((i) => i.decode()))
      return Math.ceil(el.getBoundingClientRect().height)
    },
    { shots, title, headings, footer, banner, css, hands, triple },
  )
  await page.screenshot({
    type: 'jpeg',
    quality: 97,
    path: filename,
    clip: { x: 0, y: 0, width: 1680, height },
    captureBeyondViewport: true,
    fullPage: true,
  })
  await page.evaluate(() => document.querySelector('.proof').remove())
  console.log('Layout', filename, 1680, height)
}
try {
  if (live) {
    await src('games')
    const data = JSON.parse(await readFile('output/online-test/art-refresh/current/qa/links.json', 'utf8'))
    const same = items.filter((v, i) => data.report[i].group === 2)
    assert.equal(same.length, 7)
    const shots = await collect(same, 'games')
    await board(
      'games',
      shots.filter((r) => [0, 3, 7].includes(r.id)),
      join(out, '08-三作同名对照.jpg'),
      '同名条目选图　·　3 件',
    )
    await board('games', shots.slice(0, 4), join(catalog, '三作同名-上.jpg'), '同名条目　·　1 / 2')
    await board('games', shots.slice(4), join(catalog, '三作同名-下.jpg'), '同名条目　·　2 / 2')
  } else {
    for (const key of ['desk', 'hands']) {
      await src(key)
      const hands = key === 'hands'
      const entries = hands ? items.filter((item) => item.slot === 'primary') : items
      const shots = await collect(entries, key)
      await board(
        key,
        shots.filter((r) => (hands ? [1, 6, 7] : [0, 1, 7]).includes(r.id)),
        join(out, hands ? '07-检视实拍.jpg' : '00-升级前后.jpg'),
        hands ? '试用场　·　24 件主装备' : '28 件更新　·　7 个类别',
      )
      for (let i = 0; i < entries.length; i += 4) {
        const name = entries[i].label
        await board(
          key,
          shots.slice(i, i + 4),
          join(catalog, (hands ? '检视' : '展台') + '-' + pad(i / 4 + 1) + '-' + name + '.jpg'),
          name + '　·　' + pad(i + 1) + ' – ' + pad(i + 4),
        )
      }
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
