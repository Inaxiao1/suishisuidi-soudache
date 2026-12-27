import { slotSkin, visibleSkins } from '../../content/weaponSkins.js'
import { ledgeContact } from '../traversal.js'
import { PROTOCOL_VERSION } from '../protocol.js'
import { TICK_HZ } from '../timing.js'
import { actionLabel } from './contest.js'
import { accessorySlots, socket, gearId } from '../../kitCatalog.js'
import { appearanceOf } from '../../kit.js'
import { lookOf } from '../../livery.js'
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

function publicActor(p, tick, self = false) {
  const { weapon = 0, sidearm = 0, helmet = 0, vest = 0, rig = 0, pack = 0 } = p.gear
  const held = p.slot === 3 ? p.gear.secondary : weapon
  const skin = !self && (p.wornSkins || p.copySkins) && (p.slot === 0 || p.slot === 3)
    && slotSkin(p, gearId('weapon', held), p.slot === 3 ? 'secondary' : 'weapon')
  let mods
  if (!self && (p.slot === 0 || p.slot === 3)) {
    const gun = p.slot === 3 ? 'secondary' : 'weapon'
    for (const k of accessorySlots) {
      const tier = p.gear[socket(gun,k)]
      if (tier) (mods ??= {})[k] = tier
    }
  }
  return {
    id: p.id,
    ...(p.bot ? { bot: true, attentive: p.mode !== 'patrol' } : {}),
    ...(p.raider ? { raider: true } : {}),
    ...(!self && !p.bot && p.slot !== 1 && (p.aim > 0.45 || (p.firedAt && tick - p.firedAt < 12))
      ? { attentive: true } : {}),
    ...(!self && p.slide > 0 ? { slide: round(p.slide) } : {}),
    ...(!self && p.hurtTick && tick - p.hurtTick < 16 ? { hurtTick: p.hurtTick } : {}),
    characterId: p.characterId,
    x: round(p.x),
    y: round(p.y),
    z: round(p.z),
    yaw: Math.max(-Math.PI, Math.min(Math.PI, round(p.yaw))),
    pitch: Math.max(-Math.PI / 2, Math.min(Math.PI / 2, round(p.pitch))),
    crouch: round(p.crouch),
    sprint: round(p.sprint),
    ground: !!p.ground,
    ...(!self && p.traversal
      ? { climbPhase: round(p.traversal.step / p.traversal.ticks), grip: ledgeContact(p.traversal) }
      : {}),
    moving: p.vx * p.vx + p.vz * p.vz > 0.01,
    slot: p.slot ?? 0,
    appearance: { weapon: held, ...(skin && { skin }), sidearm, helmet, vest, rig, pack, ...(mods && { mods }), ...(!p.bot && { melee: appearanceOf(p).melee }) },
    action: actionLabel(p, tick),
    actionTick: p.actionTick ?? 0,
    ...(p.moduleOn && (!p.slot || p.slot === 3) ? { moduleOn: true, moduleTone: p.slot === 3 ? p.gear['secondary.device'] : p.gear.device } : {}),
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
  if (c.loose) entry.loose = true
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
  const visible = (box.layout?.contents ?? []).slice(0, box.revealed)
  let fallen
  if (box.fallen) {
    const places = visible.map(({ lootAt, condition }) =>
      lootAt ? { ...lootAt, ...(condition != null && { condition }) } : null)
    const zones = {}
    for (const [zone, grid] of Object.entries(box.fallen)) {
      if (box.revealed === box.contents.length || places.some(at => at?.slot === zone || at?.zone === zone))
        zones[zone] = structuredClone(grid)
    }
    fallen = { places, zones }
  }
  return {
    id: box.id,
    ...(fallen && { fallen }),
    revision: box.revision ?? 0,
    total: box.contents.length,
    items: box.contents.slice(0, box.revealed),
    layout: visible.map(({ x, y, rot, attached }) => ({
      x,
      y,
      rot: !!rot,
      ...(attached
        ? { attached: Object.fromEntries(Object.entries(attached).map(([k, it]) => [k, { id: it.id }])) }
        : {}),
    })),
  }
}

export const PUBLICATION_TICKS = 4

// Spread large rosters across ticks, retaining a fixed phase on reconnect.
export function publicationPhase(index, count) {
  return count < 2 * PUBLICATION_TICKS ? 0 : index % PUBLICATION_TICKS
}

// One synchronous send pass. Only the public projection is shared, never
// the visibility query, the observer's own state, or their search results.
export function publicationBatch() {
  return { actors: new Map(), containers: new Map(), edits: new Map() }
}

function project(cache, entity, build, tick) {
  if (!cache) return build(entity, tick)
  let row = cache.get(entity.id)
  if (!row) {
    row = build(entity, tick)
    cache.set(entity.id, row)
  }
  return row
}

// Snapshots are allowlists. Neither an actor prototype, other people's cargo,
// the room seed, nor a hidden grid cell belongs on the wire.
export function snapshot(seat, room, batch) {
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
        ...(report.practice ? { practice: true } : {}),
        ...(report.arena ? { arena: report.arena } : {}),
        ...(report.earned ? { earned: report.earned } : {}),
        win: report.win,
        value: report.value,
        ...(report.bonus || report.freight || report.verified?.length
          ? { bonus: report.bonus || 0, freight: report.freight || 0, verified: report.verified?.length || 0 }
          : {}),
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
    .map((other) => project(batch?.actors, other, publicActor, room.tick))
  const containers = room.crates
    .around(p, room.radius)
    .map((box) => project(batch?.containers, box, publicContainer))
  return {
    ...base,
    finished: false,
    ...(room.arena ? { arena: room.arena.viewFor(seat) } : {}),
    players,
    containers,
    self: {
      ...publicActor(p, room.tick, true),
      ...stats,
      ...(p.relief && { relief: true }),
      ...(p.foundTicket ? { foundTicket: true } : {}),
      inspections: [...(p.inspections ?? [])],
      mission: seat.profile?.mission ?? 0,
      project: seat.profile?.goal
        ? { key: seat.profile.goal, level: seat.profile.baseLevels[seat.profile.goal] }
        : null,
      vx: round(p.vx),
      vy: round(p.vy),
      vz: round(p.vz),
      height: round(p.height),
      traversal: p.traversal ? { ...p.traversal } : null,
      slide: round(p.slide),
      slideDir: { x: round(p.slideDir?.x), z: round(p.slideDir?.z) },
      glide: round(p.glide),
      roll: round(p.roll),
      strafe: round(p.strafe),
      aim: round(p.aim),
      aimPhase: round(p.aimPhase),
      aimClock: p.aimClock ?? 0,
      queuedFire: !!p.request,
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
      ammoLevel: p.ammoLevel ?? 1,
      otherAmmo: p.otherAmmo ?? 0,
      secondaryAmmo: p.secondaryAmmo ?? 0,
      switchTarget: p.switchTarget ?? p.slot ?? 0,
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
      fallLoss: p.fallTick && p.hurtTick === p.fallTick ? p.fallLoss : 0,
      hitTick: p.hitTick ?? 0,
      precise: !!p.precise,
      eliminated: !!p.eliminated,
      inventory: seat.inventory,
      capacity: p.capacity ?? 12,
      ...(p.carrierLayout ? { carrierLayout: p.carrierLayout } : {}),
      gear: { ...p.gear },
      gearFound: { ...p.gearFound },
      condition: { ...p.condition },
      cosmetics: appearanceOf(p),
      ...lookOf(p),
      ...visibleSkins(p),
      bag: p.bag.slice(),
      secured: p.secured.slice(),
      layout: structuredClone(p.layout),
    },
    search: searchView(focus),
  }
}
