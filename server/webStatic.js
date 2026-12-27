import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { extname, join } from 'node:path'
import { pipeline } from 'node:stream'
import { createBrotliDecompress } from 'node:zlib'
import { setTimeout as wait } from 'node:timers/promises'
const types = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.hdr': 'application/octet-stream',
}

// One prebuilt representation per resource. An explicit q=0 wins over
// a wildcard. Clients without a match receive the original bytes.
function accepts(header, coding) {
  let wildcard = false
  for (const token of (header ?? '').toLowerCase().split(',')) {
    const [name, quality] = token.trim().split(/\s*;\s*/)
    const allowed = quality === undefined || (quality.startsWith('q=') && Number(quality.slice(2)) > 0)
    if (name === coding) return allowed
    if (name === '*') wildcard = allowed
  }
  return wildcard
}

// Resolve an exact set of public files once on boot. Never map URL components
// directly into the project, the release directory or the profile store.
export function createStatic(folder, assetKiB = 0, fixtureAccounts = false) {
  if (!Number.isFinite(assetKiB) || assetKiB < 0) throw Error('资源下载带宽配置无效')
  // One shared reservation clock, including concurrent HTTP/2 downloads.
  // A slow file stream never holds the simulation or socket event loop.
  let available = 0
  async function* pace(source, { signal }) {
    for await (const chunk of source) {
      const now = performance.now()
      const delay = available - now
      available = Math.max(available, now) + (chunk.length * 1000) / (assetKiB * 1024)
      if (delay > 0) await wait(delay, undefined, { signal })
      yield chunk
    }
  }
  const files = new Map()
  function put(url, name, packed) {
    const path = join(folder, name)
    const type = types[extname(url === '/' ? name : url)]
    const meta = statSync(path)
    const hash = packed?.hash ?? createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 16)
    const script = url.startsWith('/game-')
    const variant = packed ? path : script ? path + '.gz' : path + '.' + hash + '.br'
    const encoded = statSync(variant, { throwIfNoEntry: false })
    files.set(url, {
      alternate: encoded?.isFile()
        ? { path: variant, size: encoded.size, coding: script ? 'gzip' : 'br' }
        : null,
      path,
      type,
      size: packed?.size ?? meta.size,
      decompress: !!packed,
      etag: 'W/"' + hash + '"',
      versioned: url + '?v=' + hash,
    })
  }
  // Only Bilibili loads the SDK and Toy runtime metadata. Local app.mjs serves
  // the standard web lobby even when started without --fixture-accounts.
  const page = readFileSync(join(folder, 'index.html'), 'utf8')
    .replace(/<script src="[^"]+" async id="toy-sdk"><\/script>/, '')
    .replace(/<meta id="toy-runtime"[^>]*>/, '')
  const inlineScriptHashes = [...page.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1])
    .filter((body) => body.length > 0)
    .map((body) => "'sha256-" + createHash('sha256').update(body).digest('base64') + "'")
  const scriptSrc = ["'self'", "'wasm-unsafe-eval'", ...inlineScriptHashes].join(' ')
  const index = Buffer.from(page)
  put('/', 'index.html')
  Object.assign(files.get('/'), { size: index.length, alternate: null,
    etag: 'W/"' + createHash('sha256').update(index).digest('hex').slice(0, 16) + '"' })
  for (const f of readdirSync(folder)) {
    if (/^game-[a-f0-9]+\.(css|js)$/.test(f)) put('/' + f, f)
  }
  const listing = readdirSync(join(folder, 'assets'))
  for (const f of listing) {
    if (/^[a-zA-Z0-9_-]+\.(jpg|png|webp|glb|bin|hdr)$/.test(f)) put('/assets/' + f, 'assets/' + f)
  }
  // The asset is stored once. Its name binds the decoded hash and byte
  // length so serving HEAD and cold-start indexing require no decompression.
  for (const f of listing) {
    const match = /^([a-zA-Z0-9_-]+\.(?:glb|bin|hdr))\.([0-9a-f]{16})\.([1-9]\d{0,8})\.br$/.exec(f)
    if (!match) continue
    const url = '/assets/' + match[1]
    if (files.has(url)) throw Error('存在多个版本的发布资源 ' + url)
    put(url, 'assets/' + f, { hash: match[2], size: Number(match[3]) })
  }
  return function serve(req, res) {
    const url = req.url.split('?')[0]
    const entry = files.get(url)
    if (!entry) return false
    const { alternate } = entry
    const file = alternate && accepts(req.headers['accept-encoding'], alternate.coding) ? alternate : entry
    res.setHeader(
      'Cache-Control',
      url === '/'
        ? 'no-store'
        : url.startsWith('/game-') || req.url === entry.versioned
          ? 'public,max-age=31536000,immutable'
          : 'public,max-age=600',
    )
    res.setHeader('Content-Type', entry.type)
    res.setHeader('ETag', entry.etag)
    res.setHeader('Vary', 'Accept-Encoding')
    if (url === '/')
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; script-src " +
          scriptSrc +
          "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' data: blob: ws://" +
          req.headers.host +
          ' wss://' +
          req.headers.host +
          "; worker-src 'self' blob:",
      )
    if (req.headers['if-none-match'] === entry.etag && url !== '/') {
      res.writeHead(304)
      res.end()
      return true
    }
    if (file.coding) res.setHeader('Content-Encoding', file.coding)
    res.setHeader('Content-Length', file.size)
    if (req.method === 'HEAD') res.end()
    else if (url === '/') res.end(index)
    else {
      const stream = createReadStream(file.path, { highWaterMark: 32768 })
      const stages = [stream]
      if (file.decompress) stages.push(createBrotliDecompress())
      if (assetKiB && url.startsWith('/assets/')) stages.push(pace)
      pipeline(stages.concat(res), () => {})
    }
    return true
  }
}
