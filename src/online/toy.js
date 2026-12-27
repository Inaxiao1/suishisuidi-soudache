// The Toy build supplies an explicit API origin. Never infer a trusted bridge
// from a query string, the embedding page or a user-provided nickname.
export const server = globalThis.spillwayServer || ''
export const isToy = !!server
export const isPreviewHost = isToy && typeof location !== 'undefined' && /^\/toy\/preview\//.test(location.pathname)
let bearer, renewal, owner, previewSession = false, cloudReadable = false
export const sessionOwner = () => owner
export const signedSession = () => !!owner && !previewSession && !!bearer
export const authHeaders = () => (bearer ? { Authorization: 'Bearer ' + bearer } : {})
export const toyProtocols = () => (bearer ? ['spillway', 'toy.' + bearer] : undefined)
const sdk = () => globalThis.toy
const sdkUrl = 'https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js'
let sdkLoader, cloudGuard, cloudConflict = false
const profileKey = (p) => typeof p?.toyOpenId === 'string' ? p.toyOpenId.trim() : ''
const pidPattern = /^pid-[a-f0-9-]{16,64}$/
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const head = 'ssdc_head'
export function encodeCloud(stamp, blob) {
  const pieces = blob.match(/.{1,1000}/g)
  if (!pieces || pieces.length > 120) throw Error('档案超出云端容量')
  const items = { [head]: JSON.stringify({ stamp, count: pieces.length }) }
  pieces.forEach((value, i) => (items['ssdc_' + i] = value))
  return items
}
export function readCloud(items) {
  if (!items || typeof items !== 'object' || Array.isArray(items)) throw Error('读取云档失败')
  if (items[head] == null) {
    if (Object.keys(items).some((k) => /^ssdc_\d+$/.test(k))) throw Error('云档索引缺失')
    return { cloud: null }
  }
  const { stamp, count } = JSON.parse(items[head])
  if (!Number.isInteger(count) || count < 1 || count > 120 || !/^\d+:\d+$/.test(stamp))
    throw Error('云档索引受损')
  let cloud = ''
  for (let i = 0; i < count; i++) {
    const piece = items['ssdc_' + i]
    if (typeof piece !== 'string' || !piece) throw Error('云档数据不完整')
    cloud += piece
  }
  return { stamp, cloud }
}
let saved = '',
  pending = '',
  writing = false,
  timer,
  score = 0,
  submitted = -1,
  send,
  status = '等待同步',
  blocked = false,
  backoff = 0
let listener
export function onCloudStatus(fn) {
  listener = fn
}
export function report(text) {
  status = text
  listener?.(text)
}
export let loginIssue = ''
const identityError = {
  unsupported: 'B站当前不支持为此游戏签发身份凭证',
  no_permission: 'B站未允许本次身份请求',
  timeout: '等待 B站身份凭证超时',
  network_error: '请求 B站身份凭证时网络异常',
  http_error: 'B站身份服务请求失败',
  jsb_error: 'B站客户端身份接口调用失败',
  not_logged_in: '请先在哔哩哔哩登录，再回到这里重试',
  not_login: '请先在哔哩哔哩登录，再回到这里重试',
  unauthorized: '请先在哔哩哔哩登录，再回到这里重试',
  consent_required: '请允许读取 B站用户资料后重试',
  user_cancelled: '本次授权已取消，可以重新连接',
  permission_denied: '请允许读取 B站用户资料后重试',
  toy_context_unavailable: '请从哔哩哔哩游戏页面重新打开',
  invalid_param: 'B站未识别本次登录参数，请重新打开游戏',
  invalid_argument: 'B站未识别本次登录参数，请重新打开游戏',
  unavailable: '当前环境暂时无法使用 B站登录',
  rate_limited: '请求过于频繁，请稍后重试',
  user_denied: '需要授权读取当前干员身份才能进入游戏',
}
function identityFailure(error, stage) {
  const type = Object.hasOwn(identityError, error?.type) ? error.type : 'unknown'
  const code = Number.isSafeInteger(error?.code) ? ' ' + error.code : ''
  const reason = limited(error) ? '请求过于频繁，请稍后重试'
    : type === 'unsupported' && stage === '用户授权' ? '当前页面无法取得 B站用户资料'
    : identityError[type] || 'B站身份接口返回异常'
  // Do not display arbitrary SDK messages, URLs or credentials on a shared screen.
  return Object.assign(Error(reason + '（' + type + code + '）'), { type, stage })
}
function serviceFailure(error) {
  const status = error?.status
  if (!Number.isInteger(status)) return Object.assign(Error('已取得 B站凭证，未收到游戏服务器的有效响应'), { stage: '服务器连接' })
  const reason = {
    401: '游戏服务器未通过身份校验',
    403: '游戏服务器拒绝了当前游戏来源',
    429: '登录过于频繁，请稍后重试',
    503: error.message === '云存档读取失败，请重新进入' ? '云存档读取失败，请重新进入' : '游戏服务暂不可用',
  }[status]
  return Object.assign(Error((reason || '游戏服务器登录失败') + '（HTTP ' + status + '）'), { status, stage: '服务器校验' })
}
const limited = (e) => Number(e?.code) === 307044
export const cloudStatus = () => status
async function readSdk(method, timeout, ...args) {
  let timer
  try {
    return await Promise.race([
      sdk()[method](...args),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(Error('Toy 响应超时'), { type: 'timeout' })), timeout)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}
// The CDN script is asynchronous so a stalled CDN cannot block the game bundle.
export function waitForSdk() {
  if (sdk()?.getUserProfile || typeof document === 'undefined') return sdk()
  if (sdkLoader) return sdkLoader
  sdkLoader = new Promise(resolve => {
    const old = document.getElementById('toy-sdk')
    const script = old || document.createElement('script')
    const timer = setTimeout(finish, 12000)
    function finish() {
      clearTimeout(timer)
      script.removeEventListener('load', finish)
      script.removeEventListener('error', finish)
      // A later explicit retry must be able to download the script again.
      if (!sdk()?.getUserProfile) script.remove()
      resolve(sdk())
    }
    script.addEventListener('load', finish, { once: true })
    script.addEventListener('error', finish, { once: true })
    if (!old) {
      script.id = 'toy-sdk'
      script.src = sdkUrl
      script.async = true
      ;(document.head || document.documentElement).appendChild(script)
    }
    if (sdk()?.getUserProfile || script.dataset.failed) finish()
  }).finally(() => { sdkLoader = null })
  return sdkLoader
}

export function loginToy(request, progress = () => {}) {
  if (!isToy) return
  if (previewSession) return Promise.reject(Error('请重新进入以切换账号'))
  renewal ??= (async () => {
    // Keep getUserProfile in the click stack. The method result is authoritative,
    // even when isSupport is missing, stale, synchronous or never resolves.
    const bridge = sdk()?.getUserProfile ? sdk() : await waitForSdk()
    if (typeof bridge?.getUserProfile !== 'function')
      throw Object.assign(Error('B站登录组件未载入，请检查网络后重试'), { stage: '加载登录组件' })
    progress('等待 B站授权')
    const profile = await readSdk('getUserProfile', 45000).catch((e) => {
      throw identityFailure(e, '用户授权')
    })
    progress('正在获取联机凭证')
    let token = ''
    if (typeof bridge.getIdentityToken === 'function') {
      try {
        const credentials = await readSdk('getIdentityToken', 6000)
        if (typeof credentials?.token !== 'string' || !credentials.token.trim())
          throw Error('B站返回的身份凭证为空')
        token = credentials.token
      } catch (e) {
        if (e?.type === 'unsupported' || e?.type === 'no_permission') {
          token = ''
        } else if (e?.message === 'B站返回的身份凭证为空') {
          throw e
        } else {
          throw identityFailure(e, '联机凭证')
        }
      }
    }
    progress('正在核对云存档')
    const openId = profileKey(profile)
    let rawCloud, backup = {}
    if (typeof bridge.getCloudStorage === 'function') {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          rawCloud = await readSdk('getCloudStorage', 4500)
          backup = readCloud(rawCloud)
          break
        } catch (err) {
          // A rejected, incomplete or throttled read must never mean "empty".
          if (limited(err) || attempt || err?.type === 'timeout' && (token || openId)) break
          await wait(350)
        }
      }
    }
    let pid = rawCloud?.ssdc_pid
    if (pid != null && (typeof pid !== 'string' || !pidPattern.test(pid)))
      throw Error('云端账号标识异常，已保留原档案')
    // Only a platform-scoped identifier can resume a profile. Never consume
    // the old browser-wide ssdc_pid, even on the same device.
    if (!token && !openId && !pid) {
      if (owner || rawCloud?.ssdc_owner) throw Error('账号标识发生变化，请重新进入')
      if (backup.cloud !== null || !profile?.nickname || !bridge.setCloudStorage)
        throw Error('未读到 B站账号标识，请重试云存档连接')
      const candidate = 'pid-' + crypto.randomUUID()
      await readSdk('setCloudStorage', 5000, { ssdc_pid: candidate })
      const confirmed = await readSdk('getCloudStorage', 5000)
      if (confirmed?.ssdc_pid !== candidate || readCloud(confirmed).cloud !== null)
        throw Error('云端账号发生变化，请重新进入')
      pid = candidate
      rawCloud = confirmed
    }
    if (owner && (cloudGuard.openId !== openId || cloudGuard.pid !== pid))
      throw Error('登录账号已变化，请重新进入')
    const payload = {
      ...(token ? { token } : { profileId: openId || pid }),
      nickname: profile?.nickname, cloud: backup.cloud,
    }
    progress('正在连接行动服务器')
    let result
    try {
      result = await request('toy', payload)
    } catch (error) {
      throw serviceFailure(error)
    }
    if (!result?.user?.id || result.user.preview || !result.bearer) throw Error('游戏服务器返回的登录信息不完整')
    if (owner && result.user.id !== owner) throw Error('登录账号已变化，请重新进入')
    if (rawCloud?.ssdc_owner && rawCloud.ssdc_owner !== result.user.id)
      throw Error('B站账号与当前云档不符，已停止同步')
    cloudGuard = { openId, pid, nickname: profile?.nickname }
    cloudConflict = !!result.cloudConflict
    send = request
    owner = result.user.id
    bearer = result.bearer
    loginIssue = ''
    cloudReadable = !cloudConflict && !result.cloudPending && Object.hasOwn(backup, 'cloud')
    saved = backup.stamp || ''
    if (cloudConflict) report('发现两份档案，已保留两份并暂停云写入')
    else if (!cloudReadable) report('云档未核对，当前进度保存于服务器')
    else if (saved) report('云端已同步')
    try {
      submitted = Number(sessionStorage.getItem('xp:' + owner) || 0)
    } catch {}
    const { bearer: session, ...state } = result
    return state
  })().catch(error => {
    loginIssue = error.message
    throw error
  }).finally(() => {
    renewal = null
  })
  return renewal
}

// Author previews require an explicit choice. Only the same preview path can
// resume a temporary seat, and no preview session is upgraded to a Toy account.
// Toy renews the signed iframe directory on each outer-page reload.
// Scope the tab's temporary account to the preview ID, never the changing signature.
const previewKey = isPreviewHost && 'zhou.preview.session:' +
  location.pathname.replace(/^(\/toy\/preview\/[^/]+\/)_pt\.[^/]+\/(index\.html)$/, '$1$2')
export function cachedPreview() {
  if (!isPreviewHost) return null
  try {
    const value = JSON.parse(sessionStorage.getItem(previewKey))
    if (value?.owner?.startsWith('preview-') && /^[A-Za-z0-9_-]{43}$/.test(value.bearer)) return value
  } catch {}
  return null
}
export function forgetPreview() {
  if (isPreviewHost) try { sessionStorage.removeItem(previewKey) } catch {}
}
export async function loginPreview(request, resumeOnly = false) {
  if (!isPreviewHost || owner) throw Error('仅作者预览页支持预览联机')
  const cached = cachedPreview()
  let state
  if (cached) {
    bearer = cached.bearer
    try {
      state = await request('state')
      if (!state?.user?.preview || state.user.id !== cached.owner) throw Error('预览账号已变化，请重新进入')
    } catch (error) {
      bearer = undefined
      if (error.status !== 401) throw error
      forgetPreview()
    }
  }
  if (!state) {
    if (resumeOnly) throw Error('预览会话已过期，请返回大厅重新连接')
    const result = await request('preview', { nickname: '预览干员' })
    if (!result?.user?.preview || !result.user.id?.startsWith('preview-') || !result.bearer)
      throw Error('预览联机会话创建失败')
    bearer = result.bearer
    const { bearer: session, ...rest } = result
    state = rest
  }
  owner = state.user.id
  previewSession = true
  try { sessionStorage.setItem(previewKey, JSON.stringify({ bearer, owner })) } catch {}
  loginIssue = ''
  report('预览联机已连接')
  return state
}
function scheduleBackoff() {
  clearTimeout(timer)
  backoff = Math.min(60000, backoff ? backoff * 2 : 10000)
  blocked = true
  timer = setTimeout(() => {
    blocked = false
    void syncToy()
  }, backoff)
}
async function submit() {
  if (score <= submitted || score <= 0) return
  const value = score
  try {
    await sdk().submitScore({ board: 1, score: Math.min(value, 16777215) })
    submitted = value
    backoff = 0
    try {
      sessionStorage.setItem('xp:' + owner, String(value))
    } catch {}
  } catch (e) {
    if (limited(e)) scheduleBackoff()
  }
}
// Recheck ownership after fetching the export. A background tab may still
// have the last user's session when the B站 app changes accounts.
async function verifyDestination(stamp) {
  const profile = await readSdk('getUserProfile', 5000)
  const current = await readSdk('getCloudStorage', 5000)
  const remote = readCloud(current)
  const old = cloudGuard
  if (profileKey(profile) !== old.openId || (!old.openId && profile?.nickname !== old.nickname) ||
      current.ssdc_pid !== old.pid || (current.ssdc_owner && current.ssdc_owner !== owner))
    throw Error('账号已变化')
  if ((remote.stamp || '') !== saved && remote.stamp !== stamp) throw Error('云档已变化')
  return remote.stamp === stamp
}
export async function syncToy(manual = false) {
  if (!signedSession() || writing) return
  if (cloudConflict) return
  if (!cloudReadable) {
    if (!manual) return
    writing = true
    try {
      const next = await loginToy(send)
      if (!cloudReadable) return
      checkpoint(next)
    } catch {
      report('无法核对云档，请重新登录')
      return
    } finally { writing = false }
  }
  clearTimeout(timer)
  timer = null
  if (manual) {
    blocked = false
    backoff = 0
  }
  if (blocked) return
  if (!pending || pending === saved) return submit()
  writing = true
  const requested = pending
  report('同步中')
  try {
    const { blob, stamp } = await send('cloud')
    if (!(await verifyDestination(stamp))) {
      await readSdk('setCloudStorage', 6000, { ...encodeCloud(stamp, blob), ssdc_owner: owner })
    }
    saved = stamp
    backoff = 0
    if (pending === requested) pending = stamp
    report('云端已同步')
  } catch (e) {
    if (e?.message === '账号已变化' || e?.message === '云档已变化') {
      cloudConflict = true
      report('账号或云档已变化，请重新进入')
      return
    } else if (limited(e)) {
      scheduleBackoff()
      report('云端繁忙，服务器已保存')
    } else report('云端待重试，服务器已保存')
  } finally {
    writing = false
    if (!blocked && !cloudConflict && requested === saved) void submit()
    if (!blocked && pending !== requested && pending !== saved) schedule()
  }
}
function schedule() {
  clearTimeout(timer)
  if (!blocked) timer = setTimeout(() => syncToy(), 1400)
}
export function checkpoint(data) {
  if (!signedSession() || !data.hub || data.user.id !== owner) return
  const stamp = data.revision + ':' + data.hub.rev
  // Heartbeats with unchanged state never call a platform write API.
  if (cloudConflict || stamp === pending) return
  pending = stamp
  score = data.hub.xp
  if (!cloudReadable) return
  if (saved !== stamp && !blocked) report('等待同步')
  if (pending !== saved || score > submitted) schedule()
}
if (isToy && typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && timer) void syncToy()
  })
// This page owns the match socket. Keep the save current even when a player
// closes the result screen without navigating back to the lobby.
export async function syncResult(arena = false) {
  if (!isToy || previewSession || !owner) return
  try {
    let state = await send('state')
    for (const ms of [250, 500, 1000, 2000]) {
      if (!arena || state.profile) break
      await wait(ms)
      state = await send('state')
    }
    checkpoint(state)
    await syncToy()
  } catch {
    report('返回大厅后重试云同步')
  }
}
export async function toyRank() {
  const settings = { board: 1, period: 'all' }
  const [list, mine] = await Promise.all([
    sdk().getRankList({ ...settings, limit: 50 }),
    sdk().getMyRank(settings).catch(() => ({ ranked: false, rank: 0, score: 0 })),
  ])
  return {
    list: list.map(({ nickname, score, rank }) => ({ name: nickname, score, rank })),
    mine,
    platform: true,
  }
}
export async function evidence(conditions) {
  const proof = {}
  const videos = conditions.filter((v) => v.type === 'triple').map(({ bvid }) => ({ bvid }))
  if (conditions.some((v) => v.type === 'follow')) proof.follow = await sdk().getAuthorRelation()
  if (videos.length) proof.video = await sdk().getVideoUserActions({ videos })
  return proof
}
export function visitToy(id) {
  return sdk().navigate({ type: id.startsWith('BV') ? 'video' : 'space', id })
}
