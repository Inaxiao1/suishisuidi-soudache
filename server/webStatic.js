import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { extname, join } from 'node:path'
import { pipeline } from 'node:stream'
import { setTimeout as wait } from 'node:timers/promises'
const types = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.hdr': 'application/octet-stream',
}

// Resolve an exact set of public files once on boot. Never map URL components
// directly into the project, the release directory or the profile store.
export function createStatic(folder, assetKiB = 0) {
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
  function put(url, name) {
    const path = join(folder, name)
    const type = types[extname(name)]
    const meta = statSync(path)
    const hash = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 16)
    files.set(url, {
      path,
      type,
      size: meta.size,
      etag: 'W/"' + hash + '"',
      versioned: url + '?v=' + hash,
    })
  }
  put('/', 'index.html')
  for (const f of readdirSync(folder)) {
    if (/^game-[a-f0-9]+\.(css|js)$/.test(f)) put('/' + f, f)
  }
  for (const f of readdirSync(join(folder, 'assets'))) {
    if (/^[a-zA-Z0-9_-]+\.(jpg|png|glb|bin|hdr)$/.test(f)) put('/assets/' + f, 'assets/' + f)
  }
  return function serve(req, res) {
    const url = req.url.split('?')[0]
    const entry = files.get(url)
    if (!entry) return false
    const encoded = url.startsWith('/game-') && /\bgzip\b/.test(req.headers['accept-encoding'] || '')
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
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' data: blob: ws://" +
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
    if (encoded) res.setHeader('Content-Encoding', 'gzip')
    else res.setHeader('Content-Length', entry.size)
    if (req.method === 'HEAD') res.end()
    else {
      const stream = createReadStream(entry.path + (encoded ? '.gz' : ''), { highWaterMark: 32768 })
      if (assetKiB && url.startsWith('/assets/')) pipeline(stream, pace, res, () => {})
      else pipeline(stream, res, () => {})
    }
    return true
  }
}
