// Build the actual import graphs without executing game or server code, or
// emitting bundles. Every shared module is an entry, even while it is unused.
import { build, transform } from 'esbuild'
import { access, readdir, readFile } from 'node:fs/promises'
import { builtinModules, isBuiltin } from 'node:module'
import { dirname, resolve, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const tool = fileURLToPath(import.meta.url)
const project = resolve(dirname(tool), '..')
const sharedFolders = ['src/content', 'src/simulation', 'src/application']
const code = /\.[cm]?[jt]sx?$/
const nodeAPI = ['process', 'Buffer', '__dirname', '__filename', 'global']
const browserAPI = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'location',
  'history',
  'screen',
  'Document',
  'Element',
  'HTMLElement',
  'HTMLCanvasElement',
  'HTMLImageElement',
  'CanvasRenderingContext2D',
  'OffscreenCanvas',
  'WebGLRenderingContext',
  'WebGL2RenderingContext',
  'THREE',
  'WebGLRenderer',
  'Image',
  'Audio',
  'AudioContext',
  'DOMParser',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'ResizeObserver',
  'MutationObserver',
  'customElements',
]
const graphicsPackages = ['three', 'three-mesh-bvh', 'webgl', 'gl', 'react-dom', '@react-three/fiber']
const uiPath = /(?:^|\/)(?:ui|dom|webgl|browser|views|presentation)(?:\/|\.)|UI\.[cm]?[jt]sx?$|\.css$/
const browserEntries =
  /^src\/(?:game|hud|menu|render|stage|locker|operations|audio|icons|directory|loadouts|atlas|world|adapters\/localProfile)\.[cm]?[jt]sx?$/
const nodeModule = (name) => name.startsWith('node:') || isBuiltin(name)
const serverFile = (path) => path.startsWith('server/')

async function discover(root, folder) {
  const entries = await readdir(resolve(root, folder), { withFileTypes: true })
  const result = []
  for (const entry of entries) {
    const path = posix.join(folder, entry.name)
    if (entry.isDirectory()) result.push(...(await discover(root, path)))
    else if (code.test(path) && !path.endsWith('.d.ts')) result.push(path)
  }
  return result
}

// esbuild replaces free references only. This also catches globalThis.document,
// while permitting labels, comments and locally declared variables named window.
async function globalsUsed(root, path, names) {
  if (!code.test(path) || path.startsWith('(disabled):')) return []
  const text = await readFile(resolve(root, path), 'utf8')
  if (!names.some((name) => text.includes(name)) && !text.includes('\\u')) return []
  let marker = '__architecture_global_'
  while (text.includes(marker)) marker += '_'
  const define = {}
  for (const name of names) {
    define[name] = marker + name + '__'
    define['globalThis.' + name] = define[name]
  }
  const loader = path.match(/(jsx?|tsx?)$/)[1]
  const parsed = await transform(text, {
    loader,
    sourcefile: path,
    define,
    treeShaking: false,
    legalComments: 'none',
  })
  return names.filter((name) => parsed.code.includes(define[name]))
}

const variableImport = ['unsupported-dynamic-import', 'unsupported-require-call', 'indirect-require']
async function inspect(root, entries, shared, errors) {
  const { metafile, warnings } = await build({
    absWorkingDir: root,
    entryPoints: entries,
    platform: shared ? 'neutral' : 'browser',
    ...(shared ? { mainFields: ['module', 'main'] } : {}),
    bundle: true,
    format: 'esm',
    metafile: true,
    treeShaking: false,
    write: false,
    outbase: '.',
    outdir: 'architecture-check',
    logLevel: 'silent',
    // Keep these edges in the metadata even when a target isn't installed.
    external: ['node:*', ...builtinModules, ...(shared ? [...graphicsPackages, 'ws'] : [])],
    logOverride: Object.fromEntries(variableImport.map((key) => [key, 'warning'])),
  })
  const graph = metafile.inputs
  const files = Object.keys(graph).sort()
  const globals = new Map()
  await Promise.all(
    files.map(async (path) => {
      const names = [...(shared ? browserAPI : []), ...(shared && serverFile(path) ? [] : nodeAPI)]
      globals.set(path, await globalsUsed(root, path, names))
    }),
  )
  for (const warning of warnings)
    if (variableImport.includes(warning.id)) {
      const { file, line } = warning.location
      errors.add(file + ':' + line + ' 无法静态解析模块路径')
    }

  const visited = new Set(),
    active = new Set(),
    stack = []
  function visit(path) {
    if (active.has(path) && shared) {
      errors.add('核心循环依赖 ' + [...stack.slice(stack.indexOf(path)), path].join(' → '))
      return
    }
    if (visited.has(path)) return
    visited.add(path)
    active.add(path)
    stack.push(path)
    const report = (reason, dependency) => {
      const chain = dependency ? [...stack, dependency] : stack
      errors.add(reason + ' ' + chain.join(' → '))
    }
    for (const key of globals.get(path) ?? []) report('依赖平台全局变量 ' + key)
    for (const edge of graph[path].imports) {
      const target = edge.path
      const name = target.split('node_modules/').at(-1)
      if (nodeModule(target)) {
        if (!shared || !serverFile(path)) report('依赖 Node 模块', target)
      } else if (serverFile(target) && (!shared || !serverFile(path))) {
        report('引入服务端代码', target)
      } else if (shared && (browserEntries.test(target) || uiPath.test(target))) {
        report('核心引入浏览器入口或界面', target)
      } else if (shared && graphicsPackages.some((pkg) => name === pkg || name.startsWith(pkg + '/'))) {
        report('核心引入图形或界面依赖', target)
      } else if (shared && path === 'server/gateway.js' && edge.external && target === 'ws') {
        // Only the transport adapter can link the server WebSocket package.
        continue
      } else if (edge.external) {
        report('无法验证外部依赖', target)
      }
      if (!edge.external) visit(target)
    }
    stack.pop()
    active.delete(path)
  }
  entries.forEach(visit)
  return files
}

export async function checkArchitecture(root = project) {
  root = resolve(root)
  const entries = (await Promise.all(sharedFolders.map((folder) => discover(root, folder)))).flat().sort()
  const rooms = await readdir(resolve(root, 'server')).catch((error) => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  if (rooms.includes('room.js')) entries.push('server/room.js')
  if (rooms.includes('web.js')) entries.push('server/web.js')
  // Include the operator-only adapter even though the host never imports it.
  if (rooms.includes('market')) entries.push(...(await discover(root,'server/market')).sort())
  const browser = ['src/game.js']
  try {
    await access(resolve(root, 'src/online/main.js'))
    browser.push('src/online/main.js')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const inspector = 'tools/room-inspector.js'
  try {
    await access(resolve(root, inspector))
    browser.push(inspector)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const errors = new Set()
  const [coreFiles, browserFiles] = await Promise.all([
    inspect(root, entries, true, errors),
    inspect(root, browser, false, errors),
  ])
  if (errors.size) throw new Error(['架构检查未通过', ...Array.from(errors).sort()].join('\n'))
  return { entries, coreFiles, browserFiles }
}

if (process.argv[1] && resolve(process.argv[1]) === tool) {
  try {
    const { entries, coreFiles, browserFiles } = await checkArchitecture()
    console.log(
      `架构检查通过，${entries.length} 个入口，核心依赖图 ${coreFiles.length} 个文件，浏览器依赖图 ${browserFiles.length} 个文件。`,
    )
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
