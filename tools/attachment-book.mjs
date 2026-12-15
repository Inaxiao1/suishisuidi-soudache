import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { sources } from './attachment-sources.mjs'
import { parts, accessorySlots, labels } from '../src/kitCatalog.js'
const items = Object.values(parts).filter((p) => accessorySlots.includes(p.k))
const total = items.length
const complete = items.filter((p) => sources[p.id].full).length
const css = await readFile('src/attachmentIndex.css', 'utf8')
const js = (
  await build({
    stdin: {
      contents: `import {renderIndex} from './src/fitting/attachmentIndex.js';renderIndex(document.querySelector('main'),{source:${JSON.stringify(sources)}})`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'iife',
    minify: true,
    write: false,
    charset: 'utf8',
  })
).outputFiles[0].text
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>随时随地搜打撤 · 配件图鉴</title>
<style>body{margin:0;background:radial-gradient(ellipse at 30% 10%,#1c333f,#0c171e 54%,#060d11);display:grid;place-items:center;min-height:100dvh}${css}
main.ai-sheet{width:min(1260px,96vw);height:min(990px,95dvh)}</style></head><body>
<main class="ai-sheet"></main><script>${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
await writeFile('配件图鉴.html', html)
const heading = `# 随时随地搜打撤 · 配件名称对照

本作库存共有 ${total} 件配件，覆盖 ${accessorySlots.length} 个部位。${complete} 件使用图鉴原名，${total - complete} 件使用原名内的通用简称。简称保留类别、颜色或倍率等可区分特征，去掉其他游戏的专属型号或品牌前缀。搜索别名不改动物品名称。

2026-12-14 按第三方《三角洲行动》物品图鉴逐条核对。每行链接指向核对时的分类页，站点可能调整分页。图鉴用于核对中文显示名，游戏内的 ID、部位归类、适配、品级、价格和数值由本作维护。左右栏和快拔套栏保留旧版方案码中的位置。没有导入外部图标或模型。

[打开本地图鉴](配件图鉴.html)　·　[装备手册](装备手册.html)

| 游戏部位 | 本作显示名 | 名称依据 | 存档 ID |
| --- | --- | --- | --- |
`
const details = items
  .map((p) => {
    const { url, full } = sources[p.id]
    return `| ${labels[p.k]} | ${p.name} | [${full ? '图鉴原名' : '通用简称'}](${url}) | ${p.id} |`
  })
  .join('\n')
await writeFile('配件名称对照.md', heading + details + '\n')
console.log(`图鉴收录 ${total} 件，原名 ${complete} 件，简称 ${total - complete} 件`)
