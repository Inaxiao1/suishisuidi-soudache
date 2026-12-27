export function createWorkerPool({ workers = [], nodeToken = '', pollMs = 5000, now = Date.now } = {}) {
  const entries = (Array.isArray(workers) ? workers : []).map((spec) => {
    if (
      !spec ||
      typeof spec.id !== 'string' ||
      !spec.id ||
      typeof spec.publicWs !== 'string' ||
      !/^wss?:\/\//.test(spec.publicWs) ||
      typeof spec.internalUrl !== 'string' ||
      !/^https?:\/\//.test(spec.internalUrl) ||
      !Number.isInteger(spec.maxMatches) ||
      spec.maxMatches < 1 ||
      !Number.isInteger(spec.maxPlayers) ||
      spec.maxPlayers < 2
    )
      throw Error('工作节点配置无效')
    return {
      id: spec.id,
      publicWs: spec.publicWs.replace(/\/+$/, ''),
      internalUrl: spec.internalUrl.replace(/\/+$/, ''),
      maxMatches: spec.maxMatches,
      maxPlayers: spec.maxPlayers,
      healthy: false,
      activeMatches: 0,
      activePlayers: 0,
      matchIds: new Set(),
      startedMatchIds: new Set(),
      loadingConnected: new Map(),
      lastSeen: 0,
    }
  })
  let closed = false
  let timer = null
  let inflight = null

  const authHeaders = (json = false) => ({
    Authorization: 'Bearer ' + nodeToken,
    ...(json ? { 'Content-Type': 'application/json' } : null),
  })
  async function rpc(worker, method, path, body, timeoutMs = 3000) {
    const response = await fetch(worker.internalUrl + path, {
      method,
      headers: authHeaders(body !== undefined),
      ...(body !== undefined ? { body: JSON.stringify(body) } : null),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) throw Error(`worker ${worker.id} ${method} ${path} -> ${response.status}`)
    return response.json().catch(() => ({ ok: true }))
  }
  async function pollOnce() {
    if (closed || !entries.length) return
    await Promise.all(
      entries.map(async (worker) => {
        try {
          const data = await rpc(worker, 'GET', '/health', undefined, 2500)
          if (data?.ok) {
            worker.healthy = true
            worker.activeMatches = Number.isInteger(data.activeMatches) ? data.activeMatches : 0
            worker.activePlayers = Number.isInteger(data.activePlayers) ? data.activePlayers : 0
            worker.matchIds = new Set(Array.isArray(data.matchIds) ? data.matchIds : [])
            worker.startedMatchIds = new Set(Array.isArray(data.startedMatchIds) ? data.startedMatchIds : [])
            worker.loadingConnected = new Map(
              data.loadingConnected && typeof data.loadingConnected === 'object' && !Array.isArray(data.loadingConnected)
                ? Object.entries(data.loadingConnected)
                    .filter(([, list]) => Array.isArray(list))
                    .map(([id, list]) => [id, list.filter((a) => typeof a === 'string')])
                : [],
            )
            worker.lastSeen = now()
            return
          }
        } catch {}
        worker.healthy = false
      }),
    )
  }
  async function refresh() {
    if (closed || !entries.length) return
    if (inflight) await inflight
    if (closed) return
    inflight = pollOnce().finally(() => {
      inflight = null
    })
    await inflight
  }
  if (entries.length) {
    void refresh()
    timer = setInterval(() => void refresh(), pollMs)
    timer.unref?.()
  }

  function usageFor(worker, remoteUsage) {
    const localTracked = remoteUsage(worker.id)
    return {
      matches: Math.max(worker.activeMatches, localTracked.matches),
      players: Math.max(worker.activePlayers, localTracked.players),
    }
  }
  function choose(local, remoteUsage, players, canRemote) {
    const candidates = []
    if (local.matches < local.maxMatches && local.players + players <= local.maxPlayers) {
      candidates.push({
        worker: null,
        matchRatio: local.matches / local.maxMatches,
        playerRatio: local.players / local.maxPlayers,
        isLocal: true,
      })
    }
    if (canRemote) {
      for (const worker of entries) {
        if (!worker.healthy) continue
        const used = usageFor(worker, remoteUsage)
        if (used.matches < worker.maxMatches && used.players + players <= worker.maxPlayers) {
          candidates.push({
            worker,
            matchRatio: used.matches / worker.maxMatches,
            playerRatio: used.players / worker.maxPlayers,
            isLocal: false,
          })
        }
      }
    }
    if (!candidates.length) return undefined
    candidates.sort(
      (a, b) =>
        a.matchRatio - b.matchRatio ||
        a.playerRatio - b.playerRatio ||
        Number(b.isLocal) - Number(a.isLocal),
    )
    return candidates[0].worker
  }
  function remoteMaxFree(remoteUsage) {
    let best = 0
    for (const worker of entries) {
      if (!worker.healthy) continue
      const used = usageFor(worker, remoteUsage)
      if (used.matches >= worker.maxMatches) continue
      best = Math.max(best, Math.max(0, worker.maxPlayers - used.players))
    }
    return best
  }
  function maxFree(local, remoteUsage, canRemote) {
    const localFree = local.matches < local.maxMatches ? Math.max(0, local.maxPlayers - local.players) : 0
    return canRemote ? Math.max(localFree, remoteMaxFree(remoteUsage)) : localFree
  }
  function clusterMaxPlayers() {
    let best = 0
    for (const worker of entries) if (worker.maxPlayers > best) best = worker.maxPlayers
    return best
  }
  return {
    list: () => entries,
    refresh,
    choose,
    maxFree,
    remoteMaxFree,
    clusterMaxPlayers,
    createMatch: (worker, payload) => rpc(worker, 'POST', '/matches', payload, 3000),
    dropSeats: (worker, matchId, actors, opts = {}) =>
      rpc(worker, 'POST', `/matches/${matchId}/drop`, { actors, ...opts }, 3000),
    startMatch: (worker, matchId) => rpc(worker, 'POST', `/matches/${matchId}/start`, {}, 3000),
    deleteMatch: (worker, matchId) => rpc(worker, 'DELETE', `/matches/${matchId}`, undefined, 2500),
    close() {
      closed = true
      clearInterval(timer)
      timer = null
    },
  }
}
