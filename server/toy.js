import { assetVersion } from './assets/contract.js'
import { createPublicKey, verify, createHmac, timingSafeEqual } from 'node:crypto'
import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { reject } from './career.js'

const issuer = 'https://api.bilibili.com/x/toy'
const bad = () => reject('哔哩哔哩身份校验未通过，请重新进入游戏', 401)
export function createToy({ id, origins, secret, fetchKeys, now = Date.now }) {
  if (
    typeof id !== 'string' ||
    !/^\d{4,24}$/.test(id) ||
    typeof secret !== 'string' ||
    Buffer.byteLength(secret) < 32 ||
    !origins?.length
  )
    throw Error('Toy 身份或备份密钥配置不完整')
  const trusted = new Set(origins)
  for (const origin of trusted)
    if (
      new URL(origin).origin !== origin ||
      (!/^https:\/\//.test(origin) && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))
    )
      throw Error('Toy 来源必须是完整 HTTPS 来源')
  const load =
    fetchKeys ??
    (async () => {
      const response = await fetch(issuer + '/open/identity/jwks', {
        signal: AbortSignal.timeout(5000),
        redirect: 'error',
      })
      if (!response.ok) throw Error('jwks')
      const jwks = await response.json()
      return jwks.keys ?? jwks.data?.keys
    })
  let cached,
    until = 0,
    refresh
  async function keyFor(kid) {
    if (!cached || now() >= until) {
      refresh ??= Promise.resolve()
        .then(load)
        .then((keys) => {
          const accepted = new Map()
          for (const jwk of keys)
            if (
              jwk.kty === 'EC' &&
              jwk.crv === 'P-256' &&
              (!jwk.alg || jwk.alg === 'ES256') &&
              (!jwk.use || jwk.use === 'sig') &&
              jwk.kid
            )
              accepted.set(jwk.kid, createPublicKey({ key: jwk, format: 'jwk' }))
          if (!accepted.size) throw Error('keys')
          cached = accepted
          until = now() + 300000
        })
        .finally(() => {
          refresh = null
        })
      try {
        await refresh
      } catch {
        reject('身份服务暂时不可用，请稍后重试', 503)
      }
    }
    return cached.get(kid)
  }
  const mac = (kind, data) =>
    createHmac('sha256', secret)
      .update(JSON.stringify([id, kind, data]))
      .digest()
  function accountId(subject) {
    const hash = mac('identity', subject).toString('hex')
    return (
      hash.slice(0, 8) +
      '-' +
      hash.slice(8, 12) +
      '-4' +
      hash.slice(13, 16) +
      '-a' +
      hash.slice(17, 20) +
      '-' +
      hash.slice(20, 32)
    )
  }
  function authenticateProfile(profileId) {
    if (typeof profileId !== 'string') bad()
    const subject = profileId.trim()
    if (subject.length < 4 || subject.length > 256 || /[\r\n\0]/.test(subject)) bad()
    return { id: accountId(subject), replay: null, expires: 0 }
  }
  async function authenticate(token) {
    if (typeof token !== 'string' || token.length > 4096 || !/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token)) bad()
    const [h, p, sig] = token.split('.')
    let head, body
    try {
      ;[head, body] = [h, p].map((s) => JSON.parse(Buffer.from(s, 'base64url').toString()))
    } catch {
      bad()
    }
    if (head?.alg !== 'ES256' || typeof head.kid !== 'string' || head.crit) bad()
    const key = await keyFor(head.kid)
    if (
      !key ||
      !verify(
        'sha256',
        Buffer.from(h + '.' + p),
        { key, dsaEncoding: 'ieee-p1363' },
        Buffer.from(sig, 'base64url'),
      )
    )
      bad()
    const time = Math.floor(now() / 1000)
    if (
      body?.iss !== issuer ||
      body.aud !== 'toy:' + id ||
      typeof body.sub !== 'string' ||
      !body.sub ||
      body.sub.length > 256 ||
      !Number.isSafeInteger(body.exp) ||
      body.exp <= time ||
      (body.iat != null && (!Number.isSafeInteger(body.iat) || body.iat > time + 30)) ||
      (body.nbf != null && (!Number.isSafeInteger(body.nbf) || body.nbf > time)) ||
      typeof body.jti !== 'string' ||
      !body.jti ||
      body.jti.length > 256
    )
      bad()
    return {
      id: accountId(body.sub),
      replay: mac('jti', body.jti),
      expires: body.exp * 1000,
    }
  }
  function pack(user, record) {
    const bytes = deflateRawSync(
      Buffer.from(JSON.stringify({ version: 1, assetVersion, ...record })),
    ).toString('base64url')
    const value = mac('save:' + user.id, bytes).toString('base64url') + '.' + bytes
    if (value.length > 120000) reject('云端容量不足，已保留服务器档案', 413)
    return value
  }
  function unpack(user, value) {
    if (typeof value !== 'string' || value.length > 120000 || !/^[\w-]{43}\.[\w-]+$/.test(value))
      reject('云档格式无效', 400)
    const [sig, bytes] = value.split('.')
    if (!timingSafeEqual(Buffer.from(mac('save:' + user.id, bytes).toString('base64url')), Buffer.from(sig)))
      reject('云档与账号不符或已损坏', 403)
    const record = JSON.parse(inflateRawSync(Buffer.from(bytes, 'base64url'), { maxOutputLength: 2000000 }))
    if (
      record.version !== 1 ||
      !Number.isSafeInteger(record.revision) ||
      record.revision < 1 ||
      !record.profile ||
      record.profile.pending
    )
      reject('云档版本不兼容', 409)
    return record
  }
  return {
    identityKey: mac('binding', 'accounts').toString('hex'),
    authenticate,
    authenticateProfile,
    pack,
    unpack,
    accept: (origin) => trusted.has(origin),
  }
}
