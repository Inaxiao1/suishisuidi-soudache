import { server, isPreviewHost, signedSession, authHeaders, sessionOwner } from './toy.js'

// One random page ID per document. Reloads share a match ID but not a page ID.
let page, seq = 0, timer, pending = [], mode = '', game = ''
function flush() {
  clearTimeout(timer)
  if (!pending.length) return
  const events = pending
  pending = []
  try {
    const device = matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop'
    const headers = { 'Content-Type':'application/json', ...authHeaders() }
    if (signedSession()) headers['X-Player'] = sessionOwner()
    void fetch(server + '/api/behavior', {
      method:'POST', credentials:'omit', keepalive:true, headers,
      body: JSON.stringify({page,device,events}),
    }).catch(() => {})
  } catch {}
}
export function record(stage, reason = '', context) {
  try {
    if (!server || isPreviewHost || !globalThis.spillwayVisit || seq >= 499) return
    if (!signedSession() && stage !== 'loginError') return
    if (!page) {
      page = globalThis.spillwayVisit
      window.addEventListener('pagehide', () => {
        if (signedSession()) record('exit')
        flush()
      })
      document.addEventListener('visibilitychange', () => { if (document.hidden) flush() })
    }
    if (context) { mode = context.mode; game = context.game || '' }
    pending.push({seq:++seq,stage,reason,mode,game,elapsed:Math.min(86400000,Math.round(performance.now()))})
    if (pending.length >= 12 || ['matched','graphicsLost','loginError','loadError','finished'].includes(stage)) flush()
    else if (pending.length === 1) timer = setTimeout(flush, 750)
  } catch {}
}

export function observeMatch(emit = record) {
  let moved = false, fired = false, searched = false, entered = false, finished = false, previous
  return s => {
    if (finished || !s.tick) return
    if (s.finished) {
      finished = true
      const r = s.result
      const reason = ['draw','abandoned','disconnected','eliminated','extracted','timeout'].includes(r.reason)
        ? r.reason : r.win ? 'win' : 'loss'
      emit('finished',reason)
      return
    }
    if (s.arena && s.arena.phase !== 'fight') { previous = null; return }
    if (!entered) { entered = true; emit('entered') }
    const p = s.self
    if (!moved && previous && Math.hypot(p.x-previous.x,p.z-previous.z) > 0.15) {
      moved = true
      emit('moved')
    }
    if (!fired && p.shotsFired > 0) { fired = true; emit('fired') }
    if (!searched && (s.search || p.searches > 0)) { searched = true; emit('searched') }
    if (!moved && !previous) previous = {x:p.x,z:p.z}
  }
}
