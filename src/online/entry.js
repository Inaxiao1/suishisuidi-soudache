import { record } from './behavior.js'
import { openBrowserGuest } from '../adapters/guest.js'
import { useLocalAdapter } from './api.js'
import { cachedPreview, isPreviewHost, loginPreview, loginToy, report } from './toy.js'
import { clearDestination } from './navigation.js'

// The login screen owns one in-flight attempt, never a page navigation.
// No renderer, lobby polling, or account writes run before it resolves.
export function enterToy(loading, request, matchId) {
  const status = loading.querySelector('small')
  const actions = document.createElement('section')
  actions.className = 'entry-actions'
  status.setAttribute('role', 'status')
  loading.append(actions)
  let busy = false
  function button(key, text, run) {
    const item = document.createElement('button')
    item.type = 'button'
    item.dataset.entry = key
    item.textContent = text
    item.onclick = () => { if (!busy && item.isConnected) run() }
    actions.append(item)
  }
  return new Promise(resolve => {
    function progress(message) { status.textContent = message }
    function finish(initial, guest = null) {
      actions.remove()
      progress(matchId ? '正在恢复行动席位' : '正在进入大厅')
      resolve({ initial, matchId: guest ? null : matchId, guest })
    }
    async function startLocalAi() {
      if (busy) return
      busy = true
      actions.replaceChildren()
      progress('正在载入单人档案')
      try {
        const guest = await openBrowserGuest(report, { tryCloud: !isPreviewHost })
        useLocalAdapter(guest)
        try { sessionStorage.setItem('zhou.ai.mode', '1') } catch {}
        finish(guest.request('state'), guest)
      } catch (error) {
        busy = false
        progress('单人模式启动失败 · ' + (error.message || '请检查浏览器存储权限'))
        button('ai', isPreviewHost ? '离线单人游玩（本机存档）' : '离线单人游玩', startLocalAi)
        button('retry', '重试联机登录', () => connect())
        if (isPreviewHost && (!matchId || cachedPreview()))
          button('preview', '预览联机 · 临时账号', () => connect(true))
      }
    }
    async function connect(preview = false, resumeOnly = false) {
      if (busy) return
      busy = true
      actions.replaceChildren()
      progress(preview ? '正在连接预览服务器' : '正在连接 B站')
      try {
        const state = preview ? await loginPreview(request, resumeOnly || !!matchId) : await loginToy(request, progress)
        try { sessionStorage.removeItem('zhou.ai.mode') } catch {}
        if (!preview) {
          record('login')
          if (state.newProfile) record('newProfile')
        }
        finish(state)
      } catch (error) {
        busy = false
        if (!preview) {
          const cause = { '加载登录组件':'sdk', '用户授权':'profile', '联机凭证':'identity',
            '服务器连接':'network', '服务器校验':'server' }[error.stage]
          record('loginError', cause || (error.message?.includes('云') ? 'cloud' : 'other'))
        }
        const stage = preview ? '预览联机' : error.stage || 'B站登录'
        if (!preview && isPreviewHost && (!matchId || cachedPreview())) {
          progress(stage + ' · ' + error.message)
          button('preview', '预览联机 · 临时账号', () => connect(true))
          button('ai', '离线单人游玩（本机存档）', startLocalAi)
          button('retry', '重新连接 B站', () => connect())
        } else if (!preview && error.type === 'unsupported' && error.stage === '联机凭证') {
          progress('联机身份暂未开通，可先进入离线单人模式')
          button('ai', '离线单人游玩（B站云档）', startLocalAi)
          button('retry', '重试联机登录', () => connect())
        } else {
          progress(stage + ' · ' + error.message)
          button('retry', '重新连接 B站', () => connect())
          button('ai', isPreviewHost ? '离线单人游玩（本机存档）' : '离线单人游玩', startLocalAi)
          if (isPreviewHost && (!matchId || cachedPreview()))
            button('preview', '预览联机 · 临时账号', () => connect(true))
        }
        if (matchId) button('back', '返回登录页', () => {
          clearDestination()
          matchId = null
          connect()
        })
      }
    }
    // Returning from a match also reloads the document, without a match ID.
    // Only resume an explicitly chosen session. Never silently create a new one.
    connect(!!cachedPreview(), true)
  })
}
