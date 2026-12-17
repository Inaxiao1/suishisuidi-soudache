import { accessorySlots, bodySlots, isGun } from '../kitCatalog.js'
import { DIAL_COLUMNS } from './calibration.js'
// Wire format is plain data. The host binds account/seat to the transport,
// never to a field inside a message. Client clocks and positions are not inputs.
export const PROTOCOL_VERSION = 5
export const INPUT_TTL = 15
export const MAX_QUEUE = 32
export const idle = Object.freeze({ dx: 0, dz: 0, run: false, crouch: false })
const index = (n) => Number.isSafeInteger(n) && n >= 0
const axis = (x) => Number.isFinite(x) && Math.abs(x) <= 1
const ref = (x) => typeof x === 'string' && x.length > 0 && x.length <= 128
const bool = (x) => typeof x === 'boolean'
const yaw = (n) => Number.isFinite(n) && Math.abs(n) <= Math.PI
const pitch = (n) => Number.isFinite(n) && Math.abs(n) <= Math.PI / 2
const optionalMovement = { pitch, aim: bool, hold: bool, lean: (v) => v === 0 || v === -1 || v === 1 }
const carrier = (v) => v === 'rig' || v === 'pocket' || v === 'pack' || v === 'safe'
const placement = { inventory: index, to: carrier, x: index, y: index, rot: bool }
const schema = {
  move: { dx: axis, dz: axis, run: bool, crouch: bool, yaw },
  jump: {},
  slide: {},
  fire: { yaw, pitch },
  module: { active: bool },
  reload: {},
  heal: {},
  switch: { slot: (value) => value === 0 || value === 1 || value === 2 || value === 3 },
  open: { box: ref },
  calibrate: { box: ref, index: (n) => index(n) && n < DIAL_COLUMNS },
  close: {},
  take: { box: ref, index, revision: index },
  repack: { index, from: carrier, ...placement },
  equip: { index, inventory: index },
  gear: {},
  swap: {},
  secure: { index, inventory: index },
  restore: { index, inventory: index },
  use: { index, inventory: index, key: (value) => value === 'bag' || value === 'secured' },
  relay: {},
  abandon: {},
}
const targetedEquip = { ...schema.equip, gun: (v) => v === 'weapon' || v === 'secondary' }
const targetedTake = { ...schema.take, ...placement }
const wearable = (v) => isGun(v) || v === 'sidearm' || bodySlots.includes(v)
// A source names the parent, never a client-provided attachment ID. Only
// transfers from a shared search require a second revision.
function endpoint(value, destination = false) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const { key } = value
  if (destination && (key === 'ground' || key === 'collect')) return Object.keys(value).length === 1
  const fields = { key: k => ['bag', 'secured', 'contents', 'equipped'].includes(k) }
  if (key === 'equipped') fields.slot = wearable
  else fields.index = index
  if (Object.hasOwn(value, 'part')) fields.part = k => accessorySlots.includes(k)
  return valid(value, fields) && Object.keys(value).length === Object.keys(fields).length
}
function swapFields(msg) {
  const fields = { src: v => endpoint(v), dst: v => endpoint(v, true), inventory: index }
  if (msg.src?.key === 'contents' || msg.dst?.key === 'contents') Object.assign(fields, { box: ref, revision: index })
  return fields
}
function gearFields(msg) {
  const fields = { inventory: index, from: (v) => ['equipped', 'bag', 'secured', 'contents'].includes(v) }
  if (msg.from === 'equipped') fields.slot = wearable
  else fields.index = index
  if (msg.from === 'contents') Object.assign(fields, { box: ref, revision: index })
  if (Object.hasOwn(msg, 'part')) fields.part = (v) => accessorySlots.includes(v)
  if (Object.hasOwn(msg, 'target')) fields.target = wearable
  else Object.assign(fields, placement)
  return fields
}
const header = { version: (x) => x === PROTOCOL_VERSION, room: ref, seq: (n) => index(n) && n > 0, type: ref }
const valid = (obj, fields) =>
  Object.entries(fields).every(([k, check]) => Object.hasOwn(obj, k) && check(obj[k]))
export function isCommand(msg) {
  if (
    !msg ||
    typeof msg !== 'object' ||
    Array.isArray(msg) ||
    !valid(msg, header) ||
    !Object.hasOwn(schema, msg.type)
  )
    return false
  // A click auto-stows. A drop requires the full destination and both revisions.
  const fields = msg.type === 'swap' ? swapFields(msg) : msg.type === 'gear' ? gearFields(msg) : msg.type === 'take' && Object.hasOwn(msg, 'to') ? targetedTake :
    msg.type === 'equip' && Object.hasOwn(msg, 'gun') ? targetedEquip : schema[msg.type]
  let count = 4 + Object.keys(fields).length
  if (msg.type === 'move') {
    for (const [name, check] of Object.entries(optionalMovement)) {
      if (!Object.hasOwn(msg, name)) continue
      if (!check(msg[name])) return false
      count++
    }
  }
  return Object.keys(msg).length === count && valid(msg, fields)
}
export const command = (room, seq, type, fields = {}) => ({
  ...fields,
  version: PROTOCOL_VERSION,
  room,
  seq,
  type,
})
