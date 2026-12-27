import { isToy, authHeaders, server, signedSession, sessionOwner, loginToy, forgetPreview } from './toy.js'
let current, expired, adapter = null
export function useLocalAdapter(next) { adapter = next }
export const localAdapter = () => adapter
const player = () => isToy ? sessionOwner() : current
export const newRequestId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join('')
export async function request(action, data = {}) {
  if (adapter) return await adapter.request(action, data)
  const owner = player()
  const login = action === 'toy' || action === 'preview'
  if (expired && !login) throw expired
  // Only trades have durable account-scoped idempotency keys. Retry the
  // same command once if a lost response might hide a committed purchase.
  const cart = (action === 'kit' || action === 'workshop') && data.orders?.length
  if (cart) data = { ...data, requestId: data.requestId ?? newRequestId() }
  if (['state', 'create', 'join', 'ready', 'queue', 'start', 'invite', 'respond'].includes(action))
    data = { ...data, multiNode: true }
  const body = JSON.stringify(data)
  const auth = login ? {} : authHeaders()
  try {
    return await send(action, body, auth, login ? null : owner)
  } catch (error) {
    if (isToy && !login && owner && error.status === 401) {
      // A preview never re-registers in the background. Login requests and
      // cached-session probes have no verified owner and cannot recurse here.
      try {
        if (!signedSession() || expired) throw error
        if (auth.Authorization === authHeaders().Authorization) await loginToy(request)
        if (owner !== player()) throw error
        if (['state', 'seat', 'supply', 'market', 'rank'].includes(action))
          return await send(action, body, authHeaders(), owner)
      } catch (failure) {
        if (!expired) {
          if (!signedSession()) forgetPreview()
          expired = Object.assign(Error('登录已失效，请重新进入游戏'), { status: 401 })
          if (typeof window !== 'undefined') window.dispatchEvent(new Event('spillway-session-expired'))
        }
        throw expired
      }
      // Never replay a write after reauthentication, even for the same player.
      throw Object.assign(Error('登录已恢复，请重新确认操作'), { status: 409 })
    }
    const uncertain = !error.status || [502, 503, 504].includes(error.status)
    if ((!cart && action !== 'trade') || !data.requestId || !uncertain || player() !== owner ||
        auth.Authorization !== authHeaders().Authorization || expired) throw error
    return send(action, body, auth, owner)
  }
}
async function send(action, body, auth, owner) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), action === 'toy' ? 9000 : 12000)
  try {
    const response = await fetch(server + '/api/' + action, {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
        ...(owner ? { 'X-Player': owner } : {}),
      },
      credentials: isToy ? 'omit' : 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
      body,
    })
    if (!response.ok) {
      const result = await response.json().catch(() => null)
      throw Object.assign(new Error(result?.error || '操作失败，请刷新后重试'), { status: response.status })
    }
    const result = await response.json()
    if (!isToy && 'user' in result) current = result.user?.id
    if (isToy && owner && result.user && result.user.id !== owner)
      throw Object.assign(Error('登录账号已变化，请重新进入'), { status: 409 })
    return result
  } catch (error) {
    if (error.status) throw error
    throw new Error('无法连接到行动服务器，请检查网络后重试')
  } finally {
    clearTimeout(timer)
  }
}
