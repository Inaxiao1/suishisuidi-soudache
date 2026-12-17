// Fetch into the browser's normal HTTP cache, freeing each chunk immediately.
// A page can swap panels while the two low priority downloads continue.
const bytes = globalThis.spillwayAssetSizes ?? {}
// Fetch exposes decoded chunks even on a Brotli connection. Weight the
// progress bar by transfer size while validating the exact decoded length.
const transfer = globalThis.spillwayTransferSizes ?? bytes
const total = Object.values(transfer).reduce((n, v) => n + v, 0)
const done = new Set()
let current,
  active,
  progress = 0
function paint() {
  if (!current) return
  const loaded = done.size === Object.keys(bytes).length
  current.disabled = loaded
  current.textContent = loaded
    ? '地图已预载'
    : active
      ? '暂停预载　' + Math.min(99, Math.floor((100 * progress) / total)) + '%'
      : (done.size ? '继续预载' : '预载地图') + '　' + Math.ceil(Math.max(0, total - progress) / 1048576) + ' MB'
}
async function start(info) {
  const controller = new AbortController()
  active = controller
  const list = Object.keys(bytes).filter((name) => !done.has(name))
  let stamp = 0
  async function worker() {
    while (list.length && !controller.signal.aborted) {
      const name = list.shift()
      const response = await fetch(globalThis.spillwayAssets[name], {
        signal: controller.signal,
        priority: 'low',
      })
      if (!response.ok) throw Error('预载失败')
      const reader = response.body.getReader()
      let received = 0
      while (true) {
        const part = await reader.read()
        if (part.done) break
        progress += part.value.length * transfer[name] / bytes[name]
        received += part.value.length
        if (performance.now() - stamp > 180) {
          paint()
          stamp = performance.now()
        }
      }
      if (received !== bytes[name]) throw Error('资源不完整')
      done.add(name)
    }
  }
  paint()
  const workers = [worker(), worker()]
  try {
    await Promise.all(workers)
    if (!controller.signal.aborted) info('地图资源已预载，进入行动时将优先读取缓存')
  } catch {
    if (!controller.signal.aborted) info('网络中断，可继续预载地图')
    controller.abort()
    await Promise.allSettled(workers)
  } finally {
    progress = [...done].reduce((n, key) => n + transfer[key], 0)
    active = null
    paint()
  }
}
export function bindPreload(button, info) {
  current = button
  if (!button || !total) return
  button.hidden = false
  button.title = '在大厅下载本机尚未缓存的地图资源，首次入场更快'
  button.onclick = () => (active ? active.abort() : start(info))
  paint()
}
