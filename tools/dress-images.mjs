import { fieldGear } from './field-gear.mjs'
// Refresh the shared 192px WebP inventory art after editing garment models.
import { serveGame } from './server.mjs'
import { once } from 'node:events'
import { chromium } from 'playwright-core'
import { writeFile, readFile } from 'node:fs/promises'
let browser
const service = serveGame()
try {
  await once(service, 'listening')
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--no-proxy-server', '--disable-background-timer-throttling'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.log('error', e.message))
  page.on('console', (x) => {
    if (x.type() === 'error') console.log(x.text().slice(0, 720))
  })
  await page.route('**/tools/orthophoto.html', async (r) =>
    r.fulfill({
      contentType: 'text/html',
      body:
        (await readFile('tools/orthophoto.html', 'utf8')).split('<p id="progress"')[0] +
        '<style>body{margin:0}canvas{width:100%;height:100%}</style><canvas id="test"></canvas>',
    }),
  )
  await page.goto('http://127.0.0.1:' + service.address().port + '/tools/orthophoto.html')
  const data = await page.evaluate(async () => {
    const { loadAssets, engine } = await import('/src/render.js')
    await loadAssets(() => {}, false)
    const render = engine(document.querySelector('#test'))
    const { textiles } = await import('/src/wardrobe.js')
    const { garmentIcons } = await import('/src/fitting/garments.js')
    const { levels } = await import('/src/kitCatalog.js')
    const draw = garmentIcons(render, textiles()),
      root = document.createElement('div')
    const out = {}
    for (const dress of ['helmet', 'vest', 'rig', 'pack', 'safe']) {
      out[dress] = []
      for (let i = 1; i <= (levels[dress] ?? 1); i++) {
        const tile = document.createElement('canvas')
        Object.assign(tile, { width: 192, height: 192 })
        Object.assign(tile.dataset, { dress, styleId: i })
        root.replaceChildren(tile)
        draw(root)
        const c = document.createElement('canvas')
        c.width = c.height = 192
        const ctx = c.getContext('2d')
        ctx.translate(0, 192)
        ctx.scale(1, -1)
        ctx.drawImage(tile, 0, 0)
        out[dress].push(c.toDataURL('image/webp', 0.94).split(',')[1])
      }
    }
    return out
  })
  await fieldGear(data)
  const images = Object.values(data).flat()
  if (images.some((s) => s.length < 1000) || new Set(images).size !== images.length)
    throw Error('生成的装备缩略图为空或重复')
  console.log('已渲染装备缩略图', images.length)
  await writeFile(
    'src/fitting/dressImages.js',
    '// Generated from the field gear sheet and safe model by tools/dress-images.mjs.\nexport const dressImages = ' +
      JSON.stringify(data, null, 2) +
      '\n',
  )
} finally {
  await browser?.close()
  service.close()
}
