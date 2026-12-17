import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile, readdir } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { checkArchitecture } from '../tools/check-architecture.mjs'

async function project(t, files = {}) {
  const root = await mkdtemp(join(tmpdir(), 'spillway-boundary-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = {
    'src/content/id.js': 'export const id = 17',
    'src/simulation/run.js': "export { id } from '../content/id.js'",
    'src/application/start.js': "export { id } from '../simulation/run.js'",
    'src/game.js': "import {id} from './application/start.js'; document.title = String(id)",
    ...files,
  }
  for (const [name, text] of Object.entries(source)) {
    const path = join(root, name)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, text)
  }
  return root
}

test('真实入口的传递依赖满足核心、服务器与浏览器边界', async () => {
  const { entries, coreFiles, browserFiles } = await checkArchitecture()
  assert.ok(entries.includes('src/content/loot.js'))
  assert.ok(entries.includes('src/simulation/player.js'))
  assert.ok(entries.includes('src/application/expedition.js'))
  assert.ok(coreFiles.includes('src/cargo.js'))
  assert.ok(entries.includes('server/web.js'))
  assert.ok(coreFiles.includes('server/onlineLobby.js'))
  assert.ok(coreFiles.includes('server/profiles.js'))
  assert.ok(entries.includes('server/market/admin.js'))
  assert.ok(coreFiles.includes('server/market/service.js'))
  assert.ok(coreFiles.includes('src/application/procurement.js'))
  assert.ok(browserFiles.includes('src/application/tradeRules.js'))
  assert.ok(browserFiles.includes('src/online/marketView.js'))
  assert.ok(!browserFiles.some((path) => path.startsWith('server/market/')))
  assert.ok(browserFiles.includes('src/online/main.js'))
  assert.ok(browserFiles.includes('src/online/lobby.js'))
  assert.ok(browserFiles.includes('src/game.js'))
  assert.ok(browserFiles.includes('src/online/packing.js'))
  assert.ok(browserFiles.includes('src/fitting/briefing.js'))
  for (const fork of [
    'src/adapters/localProfile.js',
    'src/fitting/local.js',
    'src/operations.js',
    'src/locker.js',
  ])
    assert.ok(!browserFiles.includes(fork), '统一入口不应加载第二套大厅或存档逻辑 ' + fork)
  assert.ok(browserFiles.includes('tools/room-inspector.js'))
  assert.ok(browserFiles.includes('src/adapters/roomClient.js'))
  assert.ok(!coreFiles.includes('src/game.js'))
})

test('服务端可调用平台模块，局部变量、注释和文案不会被误判，也不执行源文件', async (t) => {
  const root = await project(t, {
    'server/room.js': "import {read} from './storage.js'; export {id} from '../src/content/id.js'; read()",
    'server/storage.js':
      "import { readFile } from 'node:fs/promises'; export const read=()=>readFile(process.argv[1])",
    'src/simulation/labels.js': `
      // window.document.body, WebGL2RenderingContext, import 'three'
      export const label = 'localStorage, Buffer, globalThis.document'
      export function name(window, document){ return window + document }
      export const data = { process: 'ok', navigator: 1 }
      throw new Error('This file must not execute')
    `,
  })
  const { entries, coreFiles } = await checkArchitecture(root)
  assert.ok(entries.includes('server/room.js'))
  assert.ok(coreFiles.includes('server/storage.js'))
  assert.ok(entries.includes('src/simulation/labels.js'))
  assert.deepEqual((await readdir(root)).sort(), ['server', 'src'])
})

test('捕获未挂接的深层模块中转接的三维库、UI 和浏览器入口，报告完整依赖链', async (t) => {
  const root = await project(t, {
    'src/content/maps/new.js': "export * from '../../bridge.js'",
    'src/bridge.js':
      "import './kitUI.js'; import './game.js'; export const load=()=>import('three/addons/loaders/GLTFLoader.js')",
    'src/kitUI.js': "export const label = '库存'",
  })
  await assert.rejects(checkArchitecture(root), (error) => {
    for (const target of ['src/kitUI.js', 'src/game.js', 'three/addons/loaders/GLTFLoader.js']) {
      assert.ok(error.message.includes('src/content/maps/new.js → src/bridge.js → ' + target), error.message)
    }
    return true
  })
})

test('DOM、WebGL 与 Node 全局变量不能经普通模块间接进入核心，服务器也不能依赖 DOM', async (t) => {
  const root = await project(t, {
    'src/content/data.js': "export * from '../helpers.js'",
    'src/helpers.js':
      "export const build=()=>[document.body, globalThis['localStorage'], WebGLRenderingContext, process.env]",
    'server/room.js': 'export const size=()=>window.innerWidth',
  })
  await assert.rejects(checkArchitecture(root), (error) => {
    for (const key of ['document', 'localStorage', 'WebGLRenderingContext', 'process']) {
      assert.ok(error.message.includes(key + ' src/content/data.js → src/helpers.js'), error.message)
    }
    assert.match(error.message, /window server\/room.js/)
    return true
  })
})

test('浏览器与核心均禁止跨入服务器或依赖 Node，包括动态导入、裸模块名和 CommonJS', async (t) => {
  const root = await project(t, {
    'tools/room-inspector.js': "import '../server/room.js'",
    'src/application/storage.js': "import 'node:path'; import '../shared.cjs'; import '../../server/room.js'",
    'src/shared.cjs': "module.exports = require('fs/promises')",
    'server/room.js': "import 'node:crypto'",
    'src/game.js': "import './offline.js'",
    'src/offline.js': "import '../server/room.js'; export const load=()=>import('node:fs')",
  })
  await assert.rejects(checkArchitecture(root), (error) => {
    for (const chain of [
      'src/application/storage.js → node:path',
      'src/application/storage.js → src/shared.cjs → fs/promises',
      'src/application/storage.js → server/room.js',
      'src/game.js → src/offline.js → server/room.js',
      'src/game.js → src/offline.js → node:fs',
      'tools/room-inspector.js → server/room.js',
    ])
      assert.ok(error.message.includes(chain), error.message)
    return true
  })
})

test('核心依赖图识别重导出形成的循环，普通共享依赖不产生循环提示', async (t) => {
  const root = await project(t, {
    'src/simulation/other.js': "import '../one.js'",
    'src/one.js': "import './two.js'; export const one=1",
    'src/two.js': "export {one} from './one.js'",
  })
  await assert.rejects(checkArchitecture(root), /核心循环依赖 src\/one.js → src\/two.js → src\/one.js/)
})

test('无法静态分析的变量导入必须报告文件及行号', async (t) => {
  const root = await project(t, {
    'src/simulation/unknown.js': 'export const load = path => import(path)',
  })
  await assert.rejects(checkArchitecture(root), /src\/simulation\/unknown.js:1 无法静态解析模块路径/)
})
