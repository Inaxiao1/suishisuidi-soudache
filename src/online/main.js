import { chooseResume } from './resume.js'
import { record } from './behavior.js'
import { openBrowserGuest, pendingGuestMatch } from '../adapters/guest.js'
import { changeScreen, clearDestination } from './navigation.js'
import { isPreviewHost, isToy, report, waitForSdk } from './toy.js'
import { enterToy } from './entry.js'
import { gameMark } from '../branding.js'
import { el } from '../hud.js'
import { Mixer } from '../audio.js'
import { startOnline } from './client.js'
import { request, useLocalAdapter } from './api.js'
import { startLobby } from './lobby.js'

import { applyDevice } from './controls.js'

applyDevice()
document.querySelector('#loading .brand')?.insertAdjacentHTML('afterbegin', gameMark)
const canvas = el('world'),
  sound = new Mixer()
let timer
function info(message) {
  const toast = el('toast')
  clearTimeout(timer)
  toast.textContent = message
  toast.hidden = !message
  if (!message) return
  timer = setTimeout(() => (toast.hidden = true), 3000)
}

async function boot() {
  el('hud').hidden = true
  const params = new URLSearchParams(location.hash.slice(1))
  let matchId = params.get('match')
  let initial
  if (isToy) {
    if (matchId?.startsWith('guest-')) {
      if (pendingGuestMatch(matchId)) {
        if (!isPreviewHost) await waitForSdk()
        const guest = await openBrowserGuest(report, { tryCloud: !isPreviewHost })
        useLocalAdapter(guest)
        const seat = guest.request('seat', { matchId })
        return startOnline({ canvas, sound, info, seat, guest })
      }
      clearDestination()
      matchId = null
    }
    const aiSaved = (() => {
      try { return sessionStorage.getItem('zhou.ai.mode') === '1' } catch { return false }
    })()
    if (!matchId && aiSaved) {
      try {
        if (!isPreviewHost) await waitForSdk()
        const guest = await openBrowserGuest(report, { tryCloud: !isPreviewHost })
        useLocalAdapter(guest)
        return startLobby({ canvas, info, sound, initial: guest.request('state') })
      } catch {
        try { sessionStorage.removeItem('zhou.ai.mode') } catch {}
      }
    }
    const entry = await enterToy(el('loading'), request, matchId)
    initial = entry.initial
    matchId = entry.matchId
    if (!entry.guest)
      window.addEventListener('spillway-session-expired', () => {
        const dialog = document.createElement('dialog')
        dialog.className = 'entry-actions'
        dialog.textContent = '登录已失效，请重新进入游戏'
        dialog.addEventListener('cancel', e => e.preventDefault())
        const retry = document.createElement('button')
        retry.textContent = '重新登录'
        retry.onclick = () => location.reload()
        dialog.append(retry)
        document.body.append(dialog)
        dialog.showModal()
      }, { once: true })
  }
  matchId = await chooseResume(initial?.room, matchId, el('loading'))
  if (!matchId) return startLobby({ canvas, info, sound, initial })
  if (isToy && (initial.room?.matchId !== matchId || initial.room.settled)) {
    clearDestination()
    info('对局已结束或已取消，已返回大厅')
    return startLobby({ canvas, info, sound, initial })
  }
  let seat
  try {
    seat = await request('seat', { matchId })
  } catch (error) {
    if (![403, 404, 409].includes(error.status)) throw error
    initial = await request('state')
    if (initial.room?.matchId === matchId && !initial.room.settled) throw error
    clearDestination()
    info('原对局已结束，已返回大厅')
    return startLobby({ canvas, info, sound, initial })
  }
  if (initial?.room?.phase === 'playing') seat.resuming = true
  return startOnline({ canvas, sound, info, seat })
}
boot().catch((error) => {
  if (!isToy && location.hash.includes('match=') && (error.status === 401 || error.status === 403))
    return changeScreen('lobby')
  record(location.hash.includes('match=') ? 'loadError' : 'lobbyError', 'other')
  console.error(error)
  const loading = el('loading')
  loading.hidden = false
  loading.querySelector('small').textContent = error.message || '连接中断'
  const button = document.createElement('button')
  button.textContent = location.hash.includes('match=') ? '返回大厅' : '重新进入'
  button.style.cssText =
    'margin-top:20px;padding:12px 24px;background:var(--ui-action);color:var(--ui-ink);font-size:15px'
  button.onclick = () => { clearDestination(); location.reload() }
  loading.appendChild(button)
})
