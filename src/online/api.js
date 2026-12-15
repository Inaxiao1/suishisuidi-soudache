let current
export const newRequestId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join('')
export async function request(action, data = {}) {
  // Only trades have durable account-scoped idempotency keys. Retry the
  // same command once if a lost response might hide a committed purchase.
  const owner = current
  const cart = (action === 'kit' || action === 'workshop') && data.orders?.length
  if (cart) data = { ...data, requestId: data.requestId ?? newRequestId() }
  const body = JSON.stringify(data)
  try {
    return await send(action, body)
  } catch (error) {
    const uncertain = !error.status || [502, 503, 504].includes(error.status)
    if ((!cart && action !== 'trade') || !data.requestId || !uncertain || current !== owner) throw error
    return send(action, body)
  }
}
async function send(action, body) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch('/api/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(current ? { 'X-Player': current } : {}) },
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
      body,
    })
    const result = await response.json()
    if (!response.ok) {
      throw Object.assign(new Error(result.error || '操作失败，请刷新后重试'), { status: response.status })
    }
    if ('user' in result) current = result.user?.id
    return result
  } catch (error) {
    if (error.status) throw error
    throw new Error('无法连接到行动服务器，请检查网络后重试')
  } finally {
    clearTimeout(timer)
  }
}
