import { lookHeader, currentHeader } from './branding.js'
import { withdraw } from './cargo.js'

export const patterns = ['素面', '等高线', '冰裂', '斜切']
export const accents = ['原色', '琥珀橙', '冰川青', '鎏金']
const bases = { prism: '棱镜', graphite: '石墨' }
const recipes = {
  pattern: [{}, { wire: 1 }, { board: 1 }, { part: 1, cable: 1 }],
  accent: [{}, { part: 1 }, { cell: 1, wire: 1 }, { gold: 1 }],
}
const inRange = (n, list) => Number.isInteger(n) && n >= 0 && n < list.length
const validFinish = (f) => typeof f === 'string' && Object.hasOwn(bases, f)
const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

export function validLook(look) {
  return (
    record(look) &&
    validFinish(look.finish) &&
    record(look.livery) &&
    inRange(look.livery.pattern, patterns) &&
    inRange(look.livery.accent, accents)
  )
}

// Legacy profiles only stored the base finish. Never copy UI flags, inventory,
// unlock records, or references from a preview into the active appearance.
export function lookOf(q) {
  if (validLook(q)) {
    const { pattern, accent } = q.livery
    return { finish: q.finish, livery: { pattern, accent } }
  }
  const finish = validFinish(q?.finish) && q.livery == null ? q.finish : 'prism'
  return { finish, livery: { pattern: 0, accent: 0 } }
}

// A pattern and an accent can require the same input. Aggregate first, then
// choose distinct copies from the warehouse, spending bound copies first.
function review(q, look) {
  const cost = {}
  if (!validLook(look)) return { quote: { valid: false, unlocked: false, cost, ready: false } }
  const grants = {}
  for (const [category, prices] of Object.entries(recipes)) {
    const n = look.livery[category]
    const key = category + n
    if (!n || q.unlockedLooks?.[key] === true) continue
    grants[key] = true
    for (const [id, count] of Object.entries(prices[n])) cost[id] = (cost[id] || 0) + count
  }
  const missing = { ...cost }
  const take = []
  for (const bound of [true, false]) {
    q.stash?.forEach((id, i) => {
      const at = q.layout?.stash?.[i]
      if (missing[id] > 0 && !at?.locked && !!at?.bound === bound) {
        take.push(i)
        missing[id]--
      }
    })
  }
  const ready = Object.values(missing).every((n) => n === 0)
  const unlocked = Object.keys(grants).length === 0
  return { quote: { valid: true, unlocked, cost, ready }, take, grants }
}

export function lookQuote(q, look) {
  return review(q, look).quote
}

export function applyLook(q, look, unlock = false) {
  const { quote, take, grants } = review(q, look)
  if (!quote.ready || (!quote.unlocked && unlock !== true)) return false
  if (!quote.unlocked) {
    for (const i of take.sort((a, b) => b - a)) withdraw(q, i)
    q.unlockedLooks = { ...q.unlockedLooks, ...grants }
  }
  Object.assign(q, lookOf(look))
  return true
}

export function validLookName(s) {
  return typeof s === 'string' && !!s.trim() && s.length <= 16 && !/[\p{C}\p{Zl}\p{Zp}<>]/u.test(s)
}
export function formatLook(name, look) {
  if (!validLookName(name) || !validLook(look)) return ''
  return [
    lookHeader,
    name.trim(),
    '底色 ' + bases[look.finish],
    '花纹 ' + patterns[look.livery.pattern],
    '点缀 ' + accents[look.livery.accent],
  ].join('\n')
}
export function parseLook(text) {
  if (typeof text !== 'string' || text.length > 256) return null
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((s) => s.trim())
  const [first, name, base, pattern, accent] = lines
  if (lines.length !== 5 || currentHeader(first) !== lookHeader || !validLookName(name)) return null
  const finish = Object.keys(bases).find((k) => '底色 ' + bases[k] === base)
  const livery = {
    pattern: patterns.findIndex((p) => '花纹 ' + p === pattern),
    accent: accents.findIndex((a) => '点缀 ' + a === accent),
  }
  return validLook({ finish, livery }) ? { name, finish, livery } : null
}

const limit = 5
export function lookBook(q) {
  if (!Array.isArray(q.lookBook)) return []
  return q.lookBook
    .filter((v) => validLook(v) && validLookName(v.name))
    .slice(0, limit)
    .map((v) => ({ name: v.name.trim(), ...lookOf(v) }))
}
export function saveLook(q, name, look, index) {
  if (!validLookName(name) || !validLook(look)) return false
  const book = lookBook(q)
  if (index === undefined ? book.length >= limit : !inRange(index, book)) return false
  book[index ?? book.length] = { name: name.trim(), ...lookOf(look) }
  q.lookBook = book
  return true
}
export function eraseLook(q, index) {
  const book = lookBook(q)
  if (!inRange(index, book)) return false
  book.splice(index, 1)
  q.lookBook = book
  return true
}
