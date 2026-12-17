import { gameMark } from '../branding.js'
import { el } from '../hud.js'
import { Mixer } from '../audio.js'
import { startOnline } from './client.js'
import { request } from './api.js'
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
  const matchId = params.get('match')
  if (!matchId) return startLobby({ canvas, info, sound })
  const seat = await request('seat', { matchId })
  return startOnline({ canvas, sound, info, seat })
}
boot().catch((error) => {
  if (error.status === 401 || error.status === 403) return location.replace('/?lobby')
  console.error(error)
  const loading = el('loading')
  loading.hidden = false
  loading.querySelector('small').textContent = error.message || '连接中断'
  const button = document.createElement('button')
  button.textContent = '返回大厅'
  button.style.cssText = 'margin-top:20px;padding:12px 24px;background:var(--ui-action);color:var(--ui-ink);font-size:15px'
  button.onclick = () => location.replace('/?lobby')
  loading.appendChild(button)
})
