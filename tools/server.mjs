import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.hdr': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.bin': 'application/octet-stream',
  '.gltf': 'model/gltf+json',
}
export function serveGame(port = 0) {
  const server = http.createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
      const local = path === '/' ? 'index.html' : path.slice(1)
      const file = resolve(root, local)
      if (!file.startsWith(root) || !mime[extname(file)] || local.split(sep).some((s) => s.startsWith('.')))
        throw Error()
      const bytes = await readFile(file)
      res.writeHead(200, {
        'Content-Type': mime[extname(file)],
        'Cache-Control': /^(assets|node_modules)\//.test(local) ? 'public,max-age=1800' : 'no-store',
      })
      res.end(bytes)
    } catch {
      res.writeHead(404)
      res.end('Not found')
    }
  })
  return server.listen(port, '127.0.0.1')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = serveGame(Number(process.env.PORT || 5173))
  server.on('listening', () => console.log('http://127.0.0.1:' + server.address().port))
}
