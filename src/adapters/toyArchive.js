import { gzipSync, gunzipSync } from 'three/addons/libs/fflate.module.js'
// Platform storage is scoped to the Bilibili user and Toy. This namespace
// never grants a multiplayer identity or feeds data to the signed economy.
const head = 'zhou_campaign_v1'
const prefix = 'zhou_save_'
const active = 'anytime-zhou.sdk.enabled'
const conflict = '另一台设备已更新云档，已保留本机副本，请重新进入'
const sdkUrl = 'https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js'
let sdkLoader
export function campaignEnabled() {
  try { return localStorage.getItem(active) === '1' } catch { return false }
}
export function enableCampaign(value) {
  if (value) localStorage.setItem(active, '1')
  else localStorage.removeItem(active)
}
export async function withDeadline(promise, ms = 7000) {
  let timer
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('B站响应超时，请重试')), ms)
    })])
  } finally { clearTimeout(timer) }
}
async function readySdk() {
  if (globalThis.toy?.getUserProfile) return globalThis.toy
  if (typeof document === 'undefined') return globalThis.toy
  if (sdkLoader) return sdkLoader
  sdkLoader = new Promise(resolve => {
    let script = document.getElementById('toy-sdk')
    if (!script) {
      script = document.createElement('script')
      script.id = 'toy-sdk'
      script.src = sdkUrl
      script.async = true
      ;(document.head || document.documentElement).appendChild(script)
    }
    const finish = () => {
      clearTimeout(timer)
      script.removeEventListener('load', finish)
      script.removeEventListener('error', finish)
      resolve(globalThis.toy)
    }
    const timer = setTimeout(finish, 12000)
    script.addEventListener('load', finish, { once: true })
    script.addEventListener('error', finish, { once: true })
    if (globalThis.toy) finish()
  }).finally(() => { sdkLoader = null })
  return sdkLoader
}
export async function authorizeCampaign() {
  const sdk = await readySdk()
  if (!sdk?.getUserProfile) throw Error('请在 B站 Toy 页面中打开游戏')
  // This function is called directly from the player's B站登录 button. Keep
  // both consented SDK calls inside that user gesture so Toy can show its
  // authorization sheet. getIdentityToken is the multiplayer credential,
  // while getUserProfile only supplies the visible nickname.
  const profile = await sdk.getUserProfile()
  if (!profile?.nickname) throw Error('请先登录 B站并允许读取昵称')
  if (typeof sdk.getIdentityToken !== 'function') throw Error('当前 B站 Toy SDK 没有身份接口')
  const identity = await withDeadline(sdk.getIdentityToken())
  if (typeof identity?.token !== 'string' || !identity.token.trim())
    throw Error('B站没有返回身份凭证，请完成授权后重试')
  // The user gesture also authorizes getIdentityToken on supported hosts.
  await withDeadline(sdk.getCloudStorage([head]))
  sessionStorage.setItem('zhou.retry', '1')
  enableCampaign(true)
}
async function encode(raw) {
  const bytes = gzipSync(new TextEncoder().encode(raw))
  if (bytes.length > 90000) throw Error('云档容量不足')
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).match(/.{1,1000}/g)
}
async function decode(values, entry) {
  if (!Number.isInteger(entry.count) || entry.count < 1 || entry.count > 120) throw Error('云档索引受损')
  let encoded = ''
  for (let i = 0; i < entry.count; i++) {
    const piece = values[prefix + i]
    if (typeof piece !== 'string' || !piece || piece.length > 1000) throw Error('云档分片缺失')
    encoded += piece
  }
  const data = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
  const raw = new TextDecoder().decode(gunzipSync(data))
  const row = JSON.parse(raw)
  if (row.id !== entry.id || row.revision !== entry.revision || !row.profile || row.profile.pending)
    throw Error('云档版本不匹配')
  return raw
}
export async function openArchive(sdk, storage, report) {
  const profile = await withDeadline(sdk.getUserProfile())
  if (!profile?.nickname) throw Error('需重新授权 B站账号')
  const values = await withDeadline(sdk.getCloudStorage())
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw Error('云档读取失败')
  let last = values[head] ?? null
  const entry = last === null ? null : JSON.parse(last)
  if (last === null && Object.keys(values).some(k => k.startsWith(prefix))) throw Error('云档索引缺失')
  if (last !== null && !/^guest-[a-f0-9]{32}$/.test(entry?.id)) throw Error('云档索引受损')
  const id = entry?.id ?? 'guest-' + crypto.randomUUID().replaceAll('-', '')
  const key = 'anytime-zhou.sdk.' + id
  const local = storage.getItem(key)
  const prior = local && JSON.parse(local)
  const base = key + '.base'
  const remote = entry && await decode(values, entry)
  if (prior && storage.getItem(base) !== last && local !== remote) {
    if (prior.revision > (JSON.parse(storage.getItem(base) || 'null')?.revision ?? 0)) {
      storage.setItem(key + '.conflict.' + Date.now(), local)
      report(conflict)
    }
    storage.setItem(key, remote)
  } else if (!prior && remote) storage.setItem(key, remote)
  if (last) storage.setItem(base, last)
  let writing, timer, started = false, stopped = false, submittedXp = 0, backoff = 0
  function schedule() {
    if (!started || stopped) return
    clearTimeout(timer)
    report('等待同步')
    timer = setTimeout(flush, backoff || 1500)
  }
  async function flush() {
    clearTimeout(timer)
    if (stopped) return
    if (writing) {
      await writing
      return flush()
    }
    const raw = storage.getItem(key)
    const row = raw && JSON.parse(raw)
    if (!row || row.profile.pending) return
    if (last && row.revision === JSON.parse(last).revision) return report('云端已同步')
    writing = (async () => {
      report('同步中')
      const pieces = await encode(raw)
      const next = JSON.stringify({ id, revision: row.revision, count: pieces.length, nonce: crypto.randomUUID() })
      const live = await withDeadline(sdk.getCloudStorage([head]))
      if (!live || typeof live !== 'object' || (live[head] ?? null) !== last) {
        stopped = true
        return report(conflict)
      }
      const payload = { [head]: next }
      pieces.forEach((v, i) => { payload[prefix + i] = v })
      await withDeadline(sdk.setCloudStorage(payload))
      last = next
      backoff = 0
      storage.setItem(base, next)
      report('云端已同步')
      const xp = row.profile.career?.xp || 0
      if (xp > submittedXp && sdk.submitScore)
        Promise.resolve()
          .then(() => sdk.submitScore({ board: 1, score: Math.min(16777215, xp) }))
          .then(() => { submittedXp = Math.max(submittedXp, xp) })
          .catch(() => {})
    })().catch((error) => {
      if (Number(error?.code) === 307044) {
        backoff = Math.min(60000, backoff ? backoff * 2 : 5000)
        report('云端繁忙，本机已保存')
      } else report('本机已保存，重试云同步')
    }).finally(() => {
      writing = null
      if (!stopped && storage.getItem(key) !== raw) schedule()
    })
    return writing
  }
  async function initialize() {
    started = true
    await flush()
    if (!last || stopped) throw Error('无法建立云档，已保留本机数据')
  }
  return { key, id, name: profile.nickname, schedule, flush, initialize }
}
