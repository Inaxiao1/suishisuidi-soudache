let current
export async function request(action, data = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch('/api/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(current ? { 'X-Player': current } : {}) },
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
      body: JSON.stringify(data),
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
