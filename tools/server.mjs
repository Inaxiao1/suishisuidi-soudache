import { attachGateway } from '../server/gateway.js'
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
  await import('./build.mjs')
  await import('../output/online/app.mjs')
}

// For deterministic browser tests only. Supply the seat response for a seeded
// room without adding a second connection path to the browser client.
export function fixtureRoom(web, room, tickets, nextRoom) {
  const host = attachGateway(room, tickets, { persistent: false, nextRoom })
  const origin = 'http://127.0.0.1:' + web.address().port
  web.on('upgrade', (req, socket, head) => {
    const actor = req.url.slice('/play/'.length)
    if (req.headers.origin !== origin || !req.url.startsWith('/play/')) return socket.destroy()
    host.upgrade(req, socket, head, actor)
  })
  return {
    close: host.close,
    async enter(page, ticket) {
      const seat = tickets.get(ticket)
      await page.route(origin + '/api/seat', (route) =>
        route.fulfill({ json: { seat, ticket, count: tickets.size, matchId: seat } }),
      )
      await page.goto(origin + '/#match=' + seat, { timeout: 60000 })
      await page.waitForFunction(() => window.ready, null, { timeout: 65000 })
    },
  }
}
