// Static labels for editorial use. Two unscaled 1248 x 702 frames are laid
// into each card by the encoder at (24, 125) and (1288, 125) in screen space.
import { chromium } from 'playwright-core'
import { resolve, join } from 'node:path'
import { mkdir, readFile } from 'node:fs/promises'
import { library } from '../../../src/armory.js'
import assert from 'node:assert/strict'

const out = resolve('output/online-test/art-refresh/film/paired')
const ids = process.argv.slice(2).map(Number)
const items = library.filter((d) => d.slot === 'primary' && (!ids.length || ids.includes(d.id)))
const brand = (await readFile(new URL('../book.html', import.meta.url), 'utf8')).match(
  /<svg class="logo"[\s\S]+?<\/svg\s*>/,
)[0]
await mkdir(out, { recursive: true })
const html = `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8">
<style>
*{box-sizing:border-box}
body{margin:0;font: 24px/1.14 -apple-system,'PingFang SC',sans-serif;background:#091218;color:#f2f8fa;overflow:hidden;--accent:#6feeca;-webkit-font-smoothing:antialiased}
header,section,article,aside,footer,header div{display:flex;align-items:center;}
header{padding:0 28px;justify-content:space-between;height:69px;background:#0d1a22;border-bottom:1px solid #24353f}
header div{gap:14px;color:var(--accent)}
header b{font-size:29px;color:white;font-style:italic;letter-spacing:.07em}
header svg{width:33px;height:34px;fill:var(--accent)}
header i{display:block;height:24px;border-left:2px solid #ffffff45;margin:0 11px}
header strong{font-size:23px;color:#c8d9df;font-weight:560;letter-spacing:.04em}
header .number{font-size:24px;letter-spacing:.035em;color:#a9bac2;font-variant-numeric:tabular-nums}
header .number b{color:var(--accent);font-style:normal;font-weight:550;letter-spacing:.025em}
section{height:56px;gap:16px;padding:0 24px}
article{width:1248px;height:100%;justify-content:space-between;padding-inline:2px 10px;}
article .version{font-weight:630;letter-spacing:.04em;font-size:25px;border-left:5px solid currentColor;padding-left:13px}
article .meta{font-size:23px;color:#adc2ce;letter-spacing:.05em;font-weight:550}
article:last-of-type .version{color:var(--accent)}
aside{height:702px;padding:0 24px;gap:16px}
aside div{width:1248px;height:702px;outline:1px solid #20343f;background:#02090c}
aside div:last-child{outline-color:#367265}
footer{margin:0 26px;height:73px;gap:34px;justify-content:space-between;padding-bottom:6px}
h1{margin:0;font-size:31px;font-weight:665;display:flex;align-items:center;gap:25px;min-width:390px;white-space:nowrap}
h1 span{color:#a7c0cc;font-size:23px;font-weight:500}
.marks{display:grid;grid-template-columns:repeat(24,minmax(0,1fr));flex:1;gap:7px;}
.marks i{background:#273a44;height:5px}
.marks i.done{background:#407463}
.marks i.here{background:var(--accent)}
.marks i:nth-child(4n):not(:last-child){margin-right:14px}
footer strong{font-size:22px;font-weight:500;color:#afc5cf;letter-spacing:.045em}
</style></head><body>
<header><div>${brand}<b>随时随地搜打撤</b><i></i><strong>第一人称检视</strong></div>
<div class="number"><b></b> / 24</div></header>
<section><article><span class="version">改版前</span><span class="meta">试用场</span></article><article><span class="version">新版</span><span class="meta">试用场</span></article></section>
<aside><div></div><div></div></aside>
<footer><h1></h1><div class="marks"></div><strong>按检视起点对齐　·　原速录制</strong></footer>
</body></html>`
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 2560, height: 900 }, offline: true })
  await page.setContent(html)
  const boxes = await page.locator('aside div').evaluateAll((list) =>
    list.map((n) => {
      const r = n.getBoundingClientRect()
      return [r.x, r.y, r.width, r.height]
    }),
  )
  assert.deepEqual(boxes, [
    [24, 125, 1248, 702],
    [1288, 125, 1248, 702],
  ])
  for (const d of items) {
    await page.evaluate(async ({ id, code, subtitle }) => {
      const number = document.querySelector('.number b')
      number.textContent = String(id + 1).padStart(2, '0')
      const label = document.querySelector('h1')
      label.textContent = code
      const text = document.createElement('span')
      text.textContent = subtitle
      label.append(text)
      document.querySelector('.marks').innerHTML = Array.from(
        { length: 24 },
        (_, k) => '<i class="' + (k === id ? 'here' : k < id ? 'done' : '') + '"></i>',
      ).join('')
      await document.fonts.ready
    }, d)
    await page.screenshot({ type: 'png', path: join(out, 'plate-' + d.id + '.png') })
  }
  console.log('Editorial cards', items.length)
} finally {
  await browser.close()
}
