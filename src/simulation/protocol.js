import { DIAL_COLUMNS } from './calibration.js'
// Wire format is plain data. The host binds account/seat to the transport,
// never to a field inside a message. Client clocks and positions are not inputs.
export const PROTOCOL_VERSION = 3
export const INPUT_TTL = 15
export const MAX_QUEUE = 32
export const idle = Object.freeze({ dx: 0, dz: 0, run: false, crouch: false })
const index = (n) => Number.isSafeInteger(n) && n >= 0
const axis = (x) => Number.isFinite(x) && Math.abs(x) <= 1
const ref = (x) => typeof x === 'string' && x.length > 0 && x.length <= 128
const bool = (x) => typeof x === 'boolean'
const yaw = (n) => Number.isFinite(n) && Math.abs(n) <= Math.PI
const pitch = (n) => Number.isFinite(n) && Math.abs(n) <= Math.PI / 2
const optionalMovement = { pitch, aim: bool, hold: bool }
const schema = {
  move: { dx: axis, dz: axis, run: bool, crouch: bool, yaw },
  jump: {},
  slide: {},
  fire: { yaw, pitch },
  module: { active: bool },
  reload: {},
  heal: {},
  switch: { slot: (value) => value === 0 || value === 1 },
  open: { box: ref },
  calibrate: { box: ref, index: (n) => index(n) && n < DIAL_COLUMNS },
  close: {},
  take: { box: ref, index, revision: index },
  equip: { index, inventory: index },
  secure: { index, inventory: index },
  restore: { index, inventory: index },
  use: { index, inventory: index, key: (value) => value === 'bag' || value === 'secured' },
  relay: {},
  abandon: {},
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
  const fields = schema[msg.type]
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
