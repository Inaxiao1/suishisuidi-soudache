import { PROTOCOL_VERSION } from '../src/simulation/protocol.js'
import { TICK_HZ } from '../src/simulation/timing.js'
import { actionLabel } from './contest.js'
const round = (v) => Math.round((v ?? 0) * 1000) / 1000 || 0

function squadMember({ p, name, report, saving, connected }) {
  return {
    id: p.id,
    name,
    x: round(p.x),
    y: round(p.y),
    z: round(p.z),
    hp: p.hp,
    maxHp: p.maxHp,
    status: report?.reason ?? (saving ? 'saving' : 'active'),
    connected,
    extract: round(p.escape),
  }
}

// Everyone must independently complete the full countdown. Compute this
// after all seats have settled for the tick, irrespective of update order.
function together(seat) {
  if (!seat.squad || seat.report.reason !== 'extracted') return []
  return seat.squad
    .filter((other) => {
      const ticks = seat.extractedAt - other.extractedAt
      return (
        other.report?.reason === 'extracted' &&
        other.p.departed === seat.p.departed &&
        ticks >= 0 &&
        ticks <= 3 * TICK_HZ
      )
    })
    .map((member) => member.name)
}

function publicActor(p, tick) {
  const { weapon = 0, sidearm = 0, helmet = 0, vest = 0, rig = 0, pack = 0 } = p.gear
  return {
    id: p.id,
    ...(p.bot ? { bot: true } : {}),
    characterId: p.characterId,
    x: round(p.x),
    y: round(p.y),
    z: round(p.z),
    yaw: Math.max(-Math.PI, Math.min(Math.PI, round(p.yaw))),
    pitch: Math.max(-Math.PI / 2, Math.min(Math.PI / 2, round(p.pitch))),
    crouch: round(p.crouch),
    sprint: round(p.sprint),
    ground: !!p.ground,
    moving: p.vx * p.vx + p.vz * p.vz > 0.01,
    slot: p.slot ?? 0,
    appearance: { weapon, sidearm, helmet, vest, rig, pack },
    action: actionLabel(p, tick),
    actionTick: p.actionTick ?? 0,
    ...(p.moduleOn && !p.slot ? { moduleOn: true, moduleTone: p.gear.device } : {}),
    ...(p.firedAt && tick - p.firedAt < 6 && p.audible ? { audible: p.audible } : {}),
  }
}

function publicContainer(c) {
  const entry = {
    id: c.id,
    opened: c.opened,
    revision: c.revision ?? 0,
    empty: !c.contents?.length,
    shipment: !!c.shipment,
  }
  if (c.dynamic)
    Object.assign(entry, { dynamic: true, name: c.name, x: round(c.x), z: round(c.z), base: round(c.base) })
  return entry
}

function publicDispatch(manifest) {
  if (!manifest) return null
  const { road, x, z, site, name, destination, premium } = manifest
  return { road, x, z, site, name, destination, premium }
}

function searchView(box) {
  if (!box || box.calibration) return null
  return {
    id: box.id,
    revision: box.revision ?? 0,
    total: box.contents.length,
    items: box.contents.slice(0, box.revealed),
    layout: (box.layout?.contents ?? []).slice(0, box.revealed).map(({ x, y, rot, attached }) => ({
      x,
      y,
      rot: !!rot,
      ...(attached
        ? { attached: Object.fromEntries(Object.entries(attached).map(([k, it]) => [k, { id: it.id }])) }
        : {}),
    })),
  }
}

// Snapshots are allowlists. Neither an actor prototype, other people's cargo,
// the room seed, nor a hidden grid cell belongs on the wire.
export function snapshot(seat, room) {
  const { p, focus, report } = seat
  const base = {
    version: PROTOCOL_VERSION,
    room: room.id,
    tick: room.tick,
    actor: p.id,
    ack: seat.ack,
    received: seat.received,
    receipts: seat.receipts.slice(),
    ...(seat.squad ? { squad: seat.squad.map(squadMember) } : {}),
  }
  const stats = {
    kills: p.kills ?? 0,
    botKills: p.botKills ?? 0,
    hits: p.hits ?? 0,
    shotsFired: p.shotsFired ?? 0,
    searches: p.searches ?? 0,
    shipments: p.shipments ?? 0,
  }
  if (report) {
    const names = together(seat)
    return {
      ...base,
      finished: true,
      result: {
        runId: report.runId,
        win: report.win,
        value: report.value,
        found: report.found.slice(),
        reason: report.reason,
        seconds: report.seconds,
        departed: p.departed,
        ...(names.length > 1 ? { together: names } : {}),
        ...stats,
      },
    }
  }
  const players = room.actors
    .around(p, room.radius)
    .filter((other) => other !== p)
    .map((other) => publicActor(other, room.tick))
  const containers = room.crates.around(p, room.radius).map(publicContainer)
  return {
    ...base,
    finished: false,
    players,
    containers,
    self: {
      ...publicActor(p, room.tick),
      ...stats,
      vx: round(p.vx),
      vy: round(p.vy),
      vz: round(p.vz),
      height: round(p.height),
      slide: round(p.slide),
      slideDir: { x: round(p.slideDir?.x), z: round(p.slideDir?.z) },
      glide: round(p.glide),
      aim: round(p.aim),
      aimPhase: round(p.aimPhase),
      aimClock: p.aimClock ?? 0,
      focus: p.focus ?? 0,
      focusMax: p.focusMax ?? 0,
      focusLeft: p.focusLeft ?? 0,
      focusLocked: !!p.focusLocked,
      moduleOn: !!p.moduleOn,
      hp: p.hp,
      maxHp: p.maxHp ?? 100,
      armor: p.armor,
      maxArmor: p.maxArmor ?? 0,
      stamina: round(p.stamina),
      maxStamina: p.maxStamina ?? 100,
      remaining: round(p.clock),
      escape: round(p.escape),
      power: round(room.power ?? -1),
      dispatch: publicDispatch(p.dispatch),
      blocked: seat.blocked ?? '',
      saving: !!seat.saving,
      calibration: focus?.calibration
        ? { ...focus.calibration, symbols: focus.calibration.symbols.slice() }
        : null,
      ammo: p.ammo ?? 0,
      magSize: p.magSize ?? 0,
      reserve: p.reserve ?? 0,
      meds: p.meds ?? 0,
      heal: round(p.heal),
      switching: round(p.switching),
      reload: round(p.reload),
      reloadEmpty: !!p.reloadEmpty,
      reloadTime: round(p.reloadTime),
      hurtTick: p.hurtTick ?? 0,
      hurtAngle: round(p.hurtAngle),
      hitTick: p.hitTick ?? 0,
      precise: !!p.precise,
      eliminated: !!p.eliminated,
      inventory: seat.inventory,
      capacity: p.capacity ?? 12,
      ...(p.carrierLayout ? { carrierLayout: p.carrierLayout } : {}),
      gear: { ...p.gear },
      condition: { ...p.condition },
      bag: p.bag.slice(),
      secured: p.secured.slice(),
      layout: structuredClone(p.layout),
    },
    search: searchView(focus),
  }
}
