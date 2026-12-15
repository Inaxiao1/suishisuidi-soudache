import * as T from 'three'
import { batch, box, canvasTex, cyl, group, mat, mesh } from './render.js'
import { clearLine, floorAt, nearRect } from './simulation/geometry.js'
import { entries } from './basin.js'

// Fixed sockets in the middle freight yard. Recheck the authored floor and
// silhouette at runtime so a revised map cannot leave a board inside a wall.
const sockets = [
  [4, -31, 0],
  [6, 31, 65],
  [10, 0, 40],
  [17, -7.5, 0],
  [42, 8, 0],
]
export function trialTargets(solids) {
  const spawn = entries[0]
  const eye = { ...spawn, y: (spawn.y ?? 0) + 1.62 }
  const targets = []
  for (const [range, angle, armor] of sockets) {
    const a = spawn.yaw - T.MathUtils.degToRad(angle)
    const x = spawn.x - Math.sin(a) * range
    const z = spawn.z - Math.cos(a) * range
    const y = floorAt({ x, z, y: spawn.y ?? 0 }, solids)
    const local = solids.local?.(x, z) ?? solids
    if (local.some((b) => b.y + b.h > y + 0.06 && b.y < y + 2 && nearRect(x, z, 0.46, b))) continue
    if (![0.3, 1, 1.68].every((h) => clearLine(eye, { x, y: y + h, z }, solids))) continue
    targets.push({ x, y, z, height: 1.62, hp: 100, armor, maxArmor: armor, trial: true })
  }
  return targets
}

const respawnSeconds = 1.65
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 + '%' : '0%')

// The time-to-clear clock starts on first contact for each individual board.
// Time only advances with the trial's simulation, never while it is paused.
export function trialScore(targets) {
  let seconds, shots, hits, upper, damage, armor, elapsed
  const clocks = new Map(targets.map((target) => [target, {}]))
  function restore(target, state) {
    target.hp = 100
    target.armor = target.maxArmor
    state.started = null
    state.down = 0
    state.flash = 0
  }
  function reset() {
    seconds = shots = hits = upper = damage = armor = elapsed = 0
    for (const [target, state] of clocks) restore(target, state)
  }
  function step(dt) {
    seconds += dt
    for (const [target, state] of clocks) {
      state.flash = Math.max(0, state.flash - dt)
      if (state.down > 0) {
        state.down -= dt
        if (state.down <= 1e-8) restore(target, state)
      }
    }
  }
  function recordHit({ target, healthLoss, armorLoss, zone }) {
    const state = clocks.get(target)
    if (!state || state.down > 0) return
    damage += healthLoss
    armor += armorLoss
    hits++
    if (zone === 'head') upper++
    state.flash = 0.12
    state.started ??= seconds
    if (target.hp <= 0) {
      elapsed = seconds - state.started
      state.down = respawnSeconds
    }
  }
  function values() {
    return [
      damage,
      armor,
      pct(hits, shots),
      pct(upper, hits),
      elapsed === 0 ? '0s' : elapsed.toFixed(2) + 's',
    ]
  }
  reset()
  return { clocks, step, reset, recordHit, recordShot: () => shots++, values }
}

function scoreboard(score) {
  const panel = document.createElement('section')
  panel.className = 'trial-score'
  panel.setAttribute('aria-label', '试用统计')
  panel.innerHTML = `<header><span>总生命值伤害<b></b></span><span>总护甲伤害<b></b></span></header>
    <div>总命中率<b></b></div><div>总爆头率<b></b></div><div>实际击倒时间<b></b></div>
    <footer><kbd>G</kbd> 刷新数据</footer>`
  document.getElementById('hud').append(panel)
  const fields = panel.querySelectorAll('b')
  function update() {
    score.values().forEach((value, i) => {
      if (fields[i].textContent !== String(value)) fields[i].textContent = value
    })
  }
  return {
    update,
    watch: (active) => panel.classList.toggle('watching', active),
    dispose: () => panel.remove(),
  }
}

// A segmented arcade display with separate scoring fields. The same three
// vertical intervals are used by the game contact simulation.
function panelTexture(armored) {
  return canvasTex(384, 960, (c) => {
    const edge = armored ? '#64eacb' : '#ffc165'
    c.fillStyle = '#222f36'
    c.fillRect(0, 0, 384, 960)
    for (let i = 0; i < 950; i += 8) {
      c.fillStyle = '#ffffff07'
      c.fillRect(0, i, 384, 2)
    }
    c.lineWidth = 9
    c.strokeStyle = edge
    c.strokeRect(10, 10, 364, 540)
    c.strokeStyle = '#a2b0ac'
    c.strokeRect(10, 588, 364, 362)
    c.fillStyle = edge
    c.fillRect(136, 0, 112, 32)
    for (const y of [280, 770]) {
      for (const radius of [140, 95, 45]) {
        c.beginPath()
        c.arc(192, y, radius, 0, 2 * Math.PI)
        c.strokeStyle = y === 280 ? edge : '#a2b0ac'
        c.lineWidth = radius === 140 ? 11 : 6
        c.stroke()
        if (radius === 45) {
          c.fillStyle = c.strokeStyle
          c.fill()
        }
      }
    }
    c.fillStyle = '#c0cdc9'
    for (let i = 0; i < 5; i++) {
      c.fillRect(42 + 17 * i, 60, 9, 26)
      c.fillRect(267 + 17 * i, 60, 9, 26)
    }
    c.font = 'bold 34px Arial'
    c.textAlign = 'center'
    c.fillText(armored ? 'S  /  17     + ' : 'S  /  17', 192, 512)
  })
}
function boardModel(parent, target, materials) {
  const root = group(parent, target.x, target.y + 0.01, target.z)
  root.rotation.y = Math.atan2(entries[0].x - target.x, entries[0].z - target.z)
  const { shell, alloy, accent, center, cap } = materials
  const fixed = group(root)
  box(fixed, 0, 0.044, 0, 0.84, 0.088, 0.47, shell, 0.015)
  box(fixed, 0, 0.099, 0, 0.68, 0.045, 0.31, alloy, 0.01)
  for (const k of [-1, 1]) {
    box(fixed, k * 0.334, 0.099, 0, 0.085, 0.12, 0.25, shell, 0.012)
    cyl(fixed, k * 0.337, 0.122, 0, 0.052, 0.102, accent, 'x', 12)
    for (let j = 1; j <= 5; j++) {
      box(fixed, k * j * 0.067, 0.052, 0.236, 0.032, 0.045, 0.004, accent).rotation.z = -0.45
    }
  }
  batch(fixed)
  const hinge = group(root, 0, 0.12, 0)
  box(hinge, 0, 0.615, 0, 0.574, 1.33, 0.12, shell, 0.031)
  box(hinge, 0, 1.36, 0, 0.081, 0.25, 0.067, alloy)
  box(hinge, 0, 1.49, 0, 0.322, 0.34, 0.13, shell, 0.035)
  for (const k of [-1, 1]) {
    box(hinge, k * 0.276, 0.6, 0.04, 0.036, 1.23, 0.053, alloy, 0.01)
    box(hinge, 0, 1.49, k * 0.064, 0.287, 0.3, 0.016, accent, 0.022)
    cyl(hinge, 0, 1.49, k * 0.076, 0.103, 0.014, shell, 'z', 16)
    cyl(hinge, 0, 1.49, k * 0.088, 0.073, 0.014, cap, 'z', 16)
    mesh(hinge, new T.PlaneGeometry(0.517, 1.27), center, 0, 0.615, k * 0.063).rotation.y =
      k === 1 ? 0 : Math.PI
  }
  batch(hinge)
  return hinge
}

function tag(root, target, solids) {
  const texture = canvasTex(256, 96, () => {})
  const c = texture.image.getContext('2d')
  const sprite = new T.Sprite(
    new T.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false, fog: false }),
  )
  sprite.renderOrder = 12
  root.add(sprite)
  let previous, eye, open
  const center = { x: target.x, y: target.y + 1.15, z: target.z }
  return (p, visible) => {
    const d = Math.hypot(p.x - target.x, p.z - target.z)
    // Cull the entire readout when the board is occluded. Depth-testing each
    // pixel individually causes unreadable half labels behind narrow scenery.
    const y = p.y + p.height
    if (!eye || Math.abs(p.x - eye.x) + Math.abs(y - eye.y) + Math.abs(p.z - eye.z) > 0.08) {
      eye = { x: p.x, y, z: p.z }
      open = clearLine(eye, center, solids)
    }
    sprite.visible = visible && open && d > 1.15 && d < 75
    if (!sprite.visible) return
    const width = T.MathUtils.clamp(d * 0.095, 0.63, 4.4)
    sprite.scale.set(width, width * 0.375, 1)
    sprite.position.set(target.x, target.y + 1.89 + width * 0.25, target.z)
    const meters = Math.round(d)
    const stamp = [meters, target.hp, target.armor].join('/')
    if (stamp === previous) return
    previous = stamp
    c.clearRect(0, 0, 256, 96)
    c.fillStyle = '#081319ce'
    c.fillRect(0, 0, 256, 96)
    c.fillStyle = '#ffffff'
    c.font = '600 54px Arial'
    c.textAlign = 'center'
    c.fillText(meters + ' m', 128, 51)
    c.fillStyle = '#546369'
    c.fillRect(10, 64, 236, 21)
    c.fillStyle = '#ffffff'
    c.fillRect(10, 64, (236 * target.hp) / 100, target.maxArmor ? 9 : 21)
    if (target.maxArmor) {
      c.fillStyle = '#69fce0'
      c.fillRect(10, 76, (236 * target.armor) / target.maxArmor, 9)
    }
    texture.needsUpdate = true
  }
}
export function createTrialRange(raid) {
  const targets = trialTargets(raid.world.solids)
  const score = trialScore(targets)
  const ui = scoreboard(score)
  const hud = document.getElementById('hud')
  const base = group(raid.render.scene)
  const shell = mat(0x262e33, 0.25, 0.73),
    alloy = mat(0x7f8b89, 0.56, 0.48)
  const cap = new T.MeshBasicMaterial({ color: 0xffffdc })
  const textures = [panelTexture(false), panelTexture(true)]
  const boards = targets.map((target) => {
    const armored = Number(target.maxArmor > 0)
    const accent = new T.MeshBasicMaterial({ color: armored ? 0x64eacb : 0xffb95d })
    const center = mat(0xffffff, 0.05, 0.74, {
      map: textures[armored],
      emissiveMap: textures[armored],
      emissive: 0xffffff,
      emissiveIntensity: 0.32,
    })
    const panel = boardModel(base, target, { shell, alloy, accent, center, cap })
    const updateTag = tag(base, target, raid.world.solids)
    const state = score.clocks.get(target)
    return () => {
      const rise = Math.min(1, state.down / 0.26, (respawnSeconds - state.down) / 0.25)
      panel.rotation.x = -1.5 * T.MathUtils.smoothstep(rise, 0, 1)
      center.emissiveIntensity = 0.32 + state.flash * 12
      updateTag(raid.p, !state.down && !(raid.p.inspectWeight > 0.22) && !hud.classList.contains('clean'))
    }
  })
  // Static sun shadows are reused between frames; don't leave upright
  // silhouettes behind when a training panel folds away.
  base.traverse((o) => {
    o.castShadow = false
  })
  function step(dt) {
    score.step(dt)
    ui.watch(raid.p.inspectWeight > 0.22)
    boards.forEach((paint) => paint())
  }
  function reset() {
    score.reset()
    ui.update()
    step(0)
  }
  function dispose() {
    base.removeFromParent()
    const resources = new Set(textures)
    base.traverse((o) => {
      if (o.isMesh) resources.add(o.geometry)
      if (o.material) resources.add(o.material)
      if (o.material?.map) resources.add(o.material.map)
    })
    resources.forEach((r) => r.dispose())
    ui.dispose()
  }
  reset()
  return {
    targets,
    step,
    reset,
    dispose,
    recordShot() {
      score.recordShot()
      ui.update()
    },
    recordHit(event) {
      score.recordHit(event)
      ui.update()
    },
  }
}
