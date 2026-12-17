import { keyHint } from './online/controls.js'
import { group } from './render.js'
import { deskZ, positions } from './trialLayout.js'
import { mannequins } from './trialMannequin.js'

export function trialTargets() {
  return positions.map(([x, z, armor, yaw = 0]) => ({
    x,
    y: 0,
    z,
    yaw,
    height: 1.62,
    hp: 100,
    armor,
    maxArmor: armor,
    trial: true,
  }))
}

const respawnSeconds = 1.65
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 + '%' : '0%')

// The time-to-clear clock starts on first contact for each individual mannequin.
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
  return { clocks, step, reset, recordHit, recordShot: () => shots++, hasShots: () => shots > 0, values }
}

function scoreboard(score) {
  const panel = document.createElement('section')
  panel.className = 'trial-score'
  panel.setAttribute('aria-label', '试用统计')
  panel.innerHTML = `<header><span>总生命值伤害<b></b></span><span>总护甲伤害<b></b></span></header>
    <div>总命中率<b></b></div><div>总爆头率<b></b></div><div>实际击倒时间<b></b></div>
    <footer>${keyHint('KeyG')}刷新数据</footer>`
  document.getElementById('hud').append(panel)
  const fields = panel.querySelectorAll('b')
  function update() {
    score.values().forEach((value, i) => {
      if (fields[i].textContent !== String(value)) fields[i].textContent = value
    })
  }
  return {
    update,
    show: (active) => panel.classList.toggle('watching', !active),
    dispose: () => panel.remove(),
  }
}

export function createTrialRange(raid) {
  const targets = trialTargets()
  const score = trialScore(targets)
  const ui = scoreboard(score)
  const base = group(raid.render.scene)
  const poses = mannequins(base, targets)
  const animations = targets.map((target, i) => {
    const state = score.clocks.get(target)
    return () => {
      const fold = Math.min(1, state.down / 0.26, (respawnSeconds - state.down) / 0.25)
      poses[i](fold, state.flash)
    }
  })
  base.traverse((o) => {
    o.castShadow = false
  })
  function step(dt) {
    score.step(dt)
    const p = raid.p
    ui.show(!(p.inspectWeight > 0.22) && (p.z < deskZ + 2.1 || score.hasShots()))
    animations.forEach((animate) => animate())
  }
  function reset() {
    score.reset()
    ui.update()
    step(0)
  }
  function dispose() {
    base.removeFromParent()
    const resources = new Set()
    base.traverse((o) => {
      if (o.isMesh) resources.add(o.geometry)
      if (o.material) resources.add(o.material)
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
