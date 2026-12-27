import { workshopInspection } from './fitting/studioInspect.js'
import { asWeapon, designOf } from './kitCatalog.js'
import { lookKey } from './collectionArt.js'
import { library } from './armory.js'
import * as T from 'three'
import { V, damp, clamp } from './render.js'
import { operator } from './operator.js'
import { textiles, displayProp } from './wardrobe.js'
import { hangar } from './hangar.js'
import { fittingBay, fittingCamera, isItem } from './fitting/scene.js'

import { centerModel, exhibition, releaseModel, thumbnails } from './modelArt.js'
import { selected, wardrobeSource } from './armory.js'

import { characterOf } from './content/characters.js'

// Start on the side that exposes the controls and the working end of a part.
function inspectionYaw(slot) {
  if (!slot) return 0.038
  if (slot === 'stock') return -0.46
  if (slot === 'optic') return 0.81
  if (slot === 'muzzle') return 0.49
  return slot === 'rightPanel' || slot === 'rightRail' ? 0.47 - Math.PI : 0.43
}

export function createStage(render, state, { root = document.getElementById('ops'), createLineup } = {}) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(30, 1, 0.055, 400)
  scene.environment = render.scene.environment
  scene.environmentIntensity = 0.36
  scene.environmentRotation.set(0, 0.83, 0)
  scene.background = new T.Color(0x0c202b)
  scene.fog = new T.FogExp2(0x183446, 0.089)
  // The raid keeps its entire landscape resident. A second hangar, mirror
  // and fitting bay are unnecessary behind the live inventory character.
  const inventory = state.page === 'bag'
  const room = hangar(scene, inventory)
  const backdrop = inventory ? () => {} : fittingBay(scene),
    compose = fittingCamera()
  const materials = textiles()
  const owner = state.page === 'bag' ? state.raid.p : state.raid.profile
  let visual = lookKey(owner.gear)
  const opening = selected(owner)
  let held = displayProp(opening, owner.gear)
  let primary = displayProp(opening, owner.gear, false)
  const hero = characterOf(owner)
  const actor = operator(scene, 0, materials, held, hero.model)
  const lineup = createLineup?.(scene, materials, state)
  // The bare exhibit and the actor share the same source and paint. Only the
  // latter uses the animated contact patch hidden by the operator's gloves.
  const turntable = new T.Group()
  const partFocus = new T.Vector3()
  const lastFocus = new T.Vector3()
  centerModel(primary)
  const renderIcon = thumbnails(render)
  function paintSkinTiles(container, fallbackStyle = null, fallbackLook = null) {
    if (!container) return
    for (const tile of container.querySelectorAll('canvas[data-skin-art]:not([data-ready])')) {
      const id = tile.dataset.skinArt
      const design =
        (tile.dataset.design !== undefined && library[Number(tile.dataset.design)]) || fallbackStyle
      if (!design) continue
      let sample
      try {
        renderIcon(
          tile,
          ['skin', design.id, id, id ? '' : JSON.stringify([fallbackLook?.finish, fallbackLook?.livery])].join(':'),
          () => {
            sample = centerModel(exhibition(design))
            sample.paint(
              id
                ? { wornSkins: { [tile.dataset.weapon]: id } }
                : { finish: fallbackLook?.finish, livery: fallbackLook?.livery },
            )
            return sample
          },
        )
      } finally {
        if (sample) releaseModel(sample.root)
      }
    }
  }
  const paintOverlays = () => paintSkinTiles(document.querySelector('dialog.crew[open]'))
  // Downsample the first composed operator view for the small footer portrait.
  // Keep the full-size actor live and avoid a per-frame GPU readback.
  let portrait
  function paintPortrait(frame, slot) {
    const tile = root.querySelector('canvas[data-portrait]:not([data-ready])')
    if (!tile) return
    if (!portrait && slot === 'body' && zoom < 0.05 && !moving) {
      portrait = document.createElement('canvas')
      portrait.width = portrait.height = 96
      const world = render.renderer.domElement,
        ctx = portrait.getContext('2d')
      const side = frame.height * 0.256,
        x = frame.left + frame.width * 0.82 - side / 2,
        y = frame.top + frame.height * 0.087
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(
        world,
        (x * world.width) / innerWidth,
        (y * world.height) / innerHeight,
        (side * world.width) / innerWidth,
        (side * world.height) / innerHeight,
        0,
        0,
        96,
        96,
      )
    }
    if (!portrait) return
    tile.getContext('2d').drawImage(portrait, 0, 0)
    tile.dataset.ready = 'true'
  }
  const carryModels = {}
  let carry, unarmedCarry, carryRef
  function syncCollection(q, gear) {
    const design = designOf('weapon', gear?.weapon) || selected(q)
    const styleKey = lookKey(gear)
    if (primary.style !== design || visual !== styleKey) {
      visual = styleKey
      releaseModel(primary.root)
      releaseModel(held.root)
      primary = displayProp(design, gear, false)
      held = displayProp(design, gear)
      const hand = actor.prop
      hand.clear()
      // Preserve the animated parent transform and the two glove anchors.
      for (const part of held.root.children) hand.add(part.clone())
      centerModel(primary)
      turntable.add(primary.root)
    }
    actor.prop.visible = !!gear?.weapon
    actor.dressGear(gear)
    for (const slot of ['secondary', 'sidearm', 'melee']) {
      if (slot === 'secondary' && !gear?.secondary) continue
      const chosen = slot === 'secondary' ? designOf(slot,gear.secondary) :
        slot === 'sidearm' && gear?.sidearm ? designOf('sidearm', gear.sidearm) : selected(q, slot)
      const assembly = slot === 'secondary' ? asWeapon(gear,slot) : undefined
      const key = assembly && lookKey(assembly)
      if (carryModels[slot]?.style !== chosen || carryModels[slot]?.assembly !== key) {
        if (carryModels[slot]) releaseModel(carryModels[slot].root)
        const prop = centerModel(exhibition(chosen, false, assembly))
        prop.assembly = key
        carryModels[slot] = prop
        carry = { ...carry, [slot]: prop.root }
      }
    }
  }
  turntable.position.y = 1.185
  turntable.add(primary.root)
  turntable.visible = false
  scene.add(turntable)
  const { raid } = state
  let spin = false,
    look = 0.87,
    lookGoal = 0.87,
    moving = null,
    t = 0,
    yaw = 0,
    goal = 0,
    zoom = 0,
    target = 0,
    angle = 0,
    tilt = 0,
    lastPage = '',
    lastStudio = '',
    glide = null
  const studio = () =>
    !state.fittingStage &&
    (state.page === 'bench' ? state.bench : state.page === 'loadout' && state.lo?.studio)
  const inspect = workshopInspection(
    root,
    () =>
      state.page === 'bench' &&
      !root.querySelector('.ws-bill') &&
      !state.bench?.modal &&
      !state.bench?.role &&
      !state.modal &&
      !root.querySelector('.sw-modal'),
  )
  function stopSpin() {
    spin = false
    if (studio()) {
      studio().auto = false
      const button = root.querySelector('[data-action=loSpin], [data-action=ktSpin]')
      if (button) button.textContent = '自动旋转'
    }
  }
  const views = {
    body: [0, 0.862, 0, 0],
    half: [0.64, 1.265, -0.145, 0.022],
    head: [1, 1.523, 0.28, 0.018],
    hold: [0.845, 1.136, -0.11, 0.053],
    pack: [0.86, 1.155, Math.PI + 0.3, 0.006],
  }
  function turnTo(preset) {
    const [size, height, heading, pitch] = views[preset]
    goal = yaw + Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw))
    target = size
    lookGoal = height
    tilt = pitch
    state.view = preset
    updateButtons()
  }
  function updateButtons() {
    if (state.page !== 'operator') return
    const rot = root.querySelector('[data-action=spin]')
    if (rot) {
      rot.classList.toggle('active', spin)
      rot.textContent = spin ? '停止旋转' : '自动旋转'
    }
    for (const n of root.querySelectorAll('.views button'))
      n.classList.toggle('active', n.dataset.action === 'focus-' + state.view)
  }
  function reset() {
    if (state.fittingStage) {
      const slot = state.fittingStage.slot
      const heading = isItem(slot)
        ? Math.PI * 0.5 + 0.42
        : slot === 'supplies'
          ? Math.PI - 0.43
          : slot === 'pack'
            ? Math.PI + 0.21
            : slot === 'helmet'
              ? 0.256
              : slot === 'body'
                ? -0.15
                : -0.23
      goal = yaw + Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw))
      tilt = isItem(slot) ? 0.09 : 0
      target = 0
      spin = false
      return
    }
    if (studio()) {
      stopSpin()
      if (state.page === 'bench') {
        const b = state.bench
        const heading = !b.role
          ? Math.PI / 2 + inspectionYaw(b.detail)
          : b.slot === 'pack'
            ? Math.PI + 0.37
            : b.slot === 'helmet'
              ? -0.52
              : -0.16
        goal = yaw + Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw))
        target = b.role ? (b.slot === 'helmet' ? 0.94 : 0.686) : b.detail ? 0.5 : 0.23
        tilt = b.role ? 0.02 : b.detail ? -0.17 : 0.024
        return
      }
      const role = studio().role
      const heading = role ? -0.046 : -Math.PI / 2 + 0.173
      goal = yaw + Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw))
      target = role ? 0.645 : 0.22
      tilt = role ? 0.037 : 0.156
      return
    }
    if (state.page === 'operator') {
      spin = false
      return turnTo('body')
    }
    const start = homeAngle()
    goal = yaw + Math.atan2(Math.sin(start - yaw), Math.cos(start - yaw))
    target = state.page === 'loadout' ? 0.43 : 0
    tilt = 0
  }
  function homeAngle() {
    return state.page === 'loadout' ? -0.34 : state.page === 'ready' ? -0.116 : 0
  }
  function pageChanged() {
    moving = null
    if (state.page !== 'loadout') {
      state.lo = null
      lastStudio = ''
    } else if (state.lo?.studio) state.lo.studio = null
    if (lastPage !== state.page) {
      spin = false
      state.view = 'body'
      look = lookGoal = views.body[1]
      angle = tilt = 0
      yaw = goal = homeAngle()
      target = zoom = state.page === 'loadout' ? 0.43 : 0
      if (state.page === 'operator') turnTo('half')
      lastPage = state.page
    }
  }
  function displayMode() {
    return ['ready', 'operator', 'stash', 'loadout', 'bag', 'bench'].includes(state.page)
  }
  root.addEventListener('pointerdown', (e) => {
    if (!displayMode() || state.modal || state.lo?.dialog || e.button !== 0 || moving) return
    const h = e.target.closest('[data-orbit]')
    if (!h) return
    stopSpin()
    updateButtons()
    moving = { x: e.clientX, y: e.clientY, yaw: goal, tilt }
    h.setPointerCapture(e.pointerId)
    h.classList.add('turning')
    e.preventDefault()
  })
  root.addEventListener('pointermove', (e) => {
    if (!moving) return
    goal = moving.yaw + ((e.clientX - moving.x) * 7.8) / innerHeight
    const limit = studio() && !studio().role ? 1.37 : 0.38
    tilt = clamp(moving.tilt + ((e.clientY - moving.y) * 1.6) / innerHeight, -limit, limit)
  })
  function release() {
    moving = null
    root.querySelector('.turning')?.classList.remove('turning')
  }
  document.addEventListener('pointerup', release)
  document.addEventListener('pointercancel', release)
  root.addEventListener(
    'wheel',
    (e) => {
      if (!displayMode() || !e.target.closest('[data-orbit]') || state.modal) return
      e.preventDefault()
      target = clamp(target - e.deltaY * (e.deltaMode === 1 ? 0.045 : 0.00155), 0, 1)
      if (state.page === 'operator') {
        const preset = views[state.view === 'body' ? 'head' : state.view]
        const mix = Math.min(1, target / preset[0])
        lookGoal = 0.862 + mix * (preset[1] - 0.862)
        // Keep the contact area in frame at the closest inspection distance.
        if (state.view === 'hold') lookGoal -= 0.064 * Math.max(0, (target - preset[0]) / (1 - preset[0]))
        if (state.view === 'half')
          lookGoal += Math.max(0, (target - preset[0]) / (1 - preset[0])) * (views.head[1] - preset[1])
      }
    },
    { passive: false },
  )
  root.addEventListener('dblclick', (e) => {
    if (!e.target.closest('[data-orbit]')) return
    if (root.classList.contains('chrome-hidden')) root.classList.remove('chrome-hidden')
    else reset()
  })
  function action(a, raw) {
    if (studio() && (a === 'loReset' || a === 'loFlip')) {
      if (a === 'loReset') reset()
      else {
        stopSpin()
        goal += Math.PI
      }
      return true
    }
    if (a === 'gesture') {
      actor.animate()
      return true
    }
    if (a === 'chrome') {
      root.classList.toggle('chrome-hidden')
      return true
    }
    if (a === 'focus') {
      spin = false
      turnTo(raw)
      return true
    }
    if (a === 'spin') {
      spin = !spin
      updateButtons()
      return true
    }
    if (a === 'skin' && state.page === 'operator') queueMicrotask(updateButtons)
    if (a === 'portrait') {
      target = target > 0.38 ? 0 : 0.83
      tilt = 0
    } else if (a === 'around') goal += Math.PI
    else if (a === 'recenter') reset()
    else return false
    return true
  }
  const stage = {
    paintOverlays, scene, camera, focus: 4, action, displayMode, pageChanged, draw }
  function draw(dt) {
    const fitting = state.fittingStage
    const inspection = studio()
    const mode = fitting
      ? 'fitting-' + fitting.slot
      : inspection
        ? inspection.role
          ? 'role' + (state.page === 'bench' ? state.bench.slot : '')
          : inspection.detail
            ? 'detail'
            : 'item'
        : ''
    if (mode !== lastStudio) {
      moving = null
      const changing =
        (lastStudio === 'item' && mode === 'detail') || (lastStudio === 'detail' && mode === 'item')
      glide =
        changing &&
        state.page === 'bench' &&
        camera.view &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
          ? {
              distance: camera.position.z - lastFocus.z,
              focus: lastFocus.clone(),
              x: camera.view.offsetX,
              y: camera.view.offsetY,
              roll: turntable.rotation.z,
              age: 0,
            }
          : null
      reset()
      if (
        !glide &&
        (!fitting || !lastStudio.startsWith('fitting') || isItem(fitting.slot) || isItem(lastStudio.slice(8)))
      )
        yaw = goal
      zoom = target
      if (!glide) angle = tilt
      lastStudio = mode
    }
    const squad = state.page === 'ready',
      solo = state.page === 'operator',
      live = state.page === 'bag'
    const q = fitting?.profile ?? raid.profile,
      gear = live ? raid.p.bag : q.prepared
    const all = [...gear, ...(live ? raid.p.secured : q.secured)]
    const equipped =
      state.page === 'bench' && !state.bench.original ? state.bench.gear : live ? raid.p.gear : q.gear
    syncCollection(fitting ? q : wardrobeSource(state), equipped)
    if (fitting)
      actor.prop.visible =
        !!equipped?.weapon && ['briefing', 'vest', 'helmet', 'rig', 'pack'].includes(fitting.slot)
    if (carryRef !== carry) {
      carryRef = carry
      unarmedCarry = { ...carry, sidearm: null }
    }
    const settings = {
      fitting: !!fitting,
      carry: {
        ...(equipped?.sidearm ? carry : unarmedCarry),
        secondary: equipped?.secondary ? carry?.secondary : null,
      },
      levels: live ? [raid.p.capacity / 4 - 3] : q.levels,
      hasAid: all.includes('aid') || all.includes('kit'),
      hasPlate: all.includes('plate') || q.levels[1] > 0,
    }
    t += dt
    if (spin || inspection?.auto) goal += dt * 0.51
    look = damp(look, lookGoal, 8, dt)
    yaw = damp(yaw, goal, moving ? 28 : 12, dt)
    angle = damp(angle, tilt, 14, dt)
    zoom = damp(zoom, target, solo ? 8 : 10, dt)
    const style = live
      ? raid.p
      : (inspection?.look ??
        (!fitting && state.page === 'loadout' ? inspection || state.lo?.draft?.look || q : q))
    // Appearance previews do not change the active profile.
    const skin = primary.paint(style, t, !fitting)
    held.paint(style, t, !fitting)
    carryModels.secondary?.paint(style, t, !fitting, 'secondary')
    function paintSkinTiles(container, fallbackStyle = null, fallbackLook = null) {
      if (!container) return
      for (const tile of container.querySelectorAll('canvas[data-skin-art]:not([data-ready])')) {
        const id = tile.dataset.skinArt
        const design =
          (tile.dataset.design !== undefined && library[Number(tile.dataset.design)]) || fallbackStyle
        if (!design) continue
        let sample
        try {
          renderIcon(
            tile,
            ['skin', design.id, id, id ? '' : JSON.stringify([fallbackLook?.finish, fallbackLook?.livery])].join(':'),
            () => {
              sample = centerModel(exhibition(design))
              sample.paint(
                id
                  ? { wornSkins: { [tile.dataset.weapon]: id } }
                  : { finish: fallbackLook?.finish, livery: fallbackLook?.livery },
              )
              return sample
            },
          )
        } finally {
          if (sample) releaseModel(sample.root)
        }
      }
    }
    if (state.page === 'bench') paintSkinTiles(root, primary.style, style)
    paintOverlays()
    if (!inspection && !squad && !solo) {
      for (const tile of root.querySelectorAll('canvas[data-mini]:not([data-ready])')) {
        const model = carryModels[tile.dataset.mini]
        const design = library[Number(tile.dataset.design)] ?? model.style
        const assembly = tile.dataset.assembly
        let sample
        try {
          renderIcon(tile, 'mini/' + design.id + (assembly ?? ''), () =>
            !assembly && design === model.style ? model :
              (sample = centerModel(exhibition(design, false, assembly ? JSON.parse(assembly) : undefined))),
          )
        } finally {
          if (sample) releaseModel(sample.root)
        }
      }
      const canvas = root.querySelector('canvas.rack-art:not([data-ready])')
      if (canvas)
        renderIcon(
          canvas,
          [
            primary.style.id,
            skin,
            visual,
            style.finish,
            style.livery?.pattern || 0,
            style.livery?.accent || 0,
          ].join('/'),
          () => primary,
        )
    }
    const previewSlot = fitting?.slot ?? (state.page === 'bench' ? state.bench.slot : '')
    const previewItem = carryModels[previewSlot] ?? primary
    if (inspect(dt, render, previewItem)) return
    for (const [slot, model] of Object.entries(carryModels)) {
      if (slot === previewSlot && (slot !== 'sidearm' || equipped?.sidearm)) {
        if (model.root.parent !== turntable) turntable.add(model.root)
      } else if (model.root.parent === turntable) model.root.removeFromParent()
    }
    primary.root.visible = previewItem === primary && (state.page !== 'bench' || !!equipped?.weapon)
    turntable.visible = mode === 'item' || mode === 'detail' || (!!fitting && isItem(previewSlot))
    actor.pivot.visible = !turntable.visible
    if (actor.pivot.visible) actor.update(t, yaw, settings)
    const w = innerWidth,
      h = innerHeight
    const frame = fitting?.viewport?.getBoundingClientRect()
    const catalog = !!fitting?.catalog
    backdrop(t, catalog ? null : frame, turntable.visible)
    const focused = compose(camera, frame, previewSlot, dt, zoom, angle, yaw, previewItem, turntable, catalog)
    if (focused) {
      stage.focus = focused
      room(t, zoom, yaw, { fitting: !catalog, inspecting: catalog })
      render.draw(stage)
      paintPortrait(frame, previewSlot)
      return
    }
    if (lineup) {
      const distance = lineup(camera, t, zoom, yaw, angle)
      if (distance) {
        stage.focus = distance
        room(t, zoom, yaw, { hall: true, teammates: state.squad?.length })
        render.draw(stage)
        return
      }
    }
    if (inspection) {
      const extent = previewItem.extent
      const nearLimit = extent.length() * 0.5 + camera.near + 0.025
      const isProp = turntable.visible
      const fov = 2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))
      const bench = state.page === 'bench'
      const frame = inspection.viewport?.getBoundingClientRect()
      const width = frame?.width ? frame.width * (bench ? 0.939 : 0.89) : (bench ? 0.484 : 0.74) * w
      const height = frame?.height ? frame.height * (bench ? 0.945 : 0.89) : (bench ? 0.36 : 0.54) * h
      const fit = Math.max((extent.z * h) / width, ((extent.y + extent.z * 0.09) * h) / height) / fov
      let distance = isProp
        ? Math.max(nearLimit, fit * ((bench ? 1.17 : 1.21) - zoom * 0.86))
        : 5.35 - 3.94 * zoom
      const pivot = isProp
        ? turntable.position.y
        : 0.87 + zoom * (bench && state.bench.slot === 'helmet' ? 0.636 : bench ? 0.478 : 0.55)
      // Keep the backdrop level when tilting the object for close inspection.
      let roll = bench
        ? inspection.detail === 'muzzle'
          ? 0.04
          : inspection.detail
            ? -0.085
            : -0.018
        : -0.098
      const selectedPart = bench && isProp && inspection.detail
      const center = selectedPart && previewItem.root.userData.partCenters?.[selectedPart]
      // Frame the selected part independently of the full length of the
      // weapon. Moving the orbit centre prevents foreshortening at each end.
      if (center) {
        let span = 0.337
        if (selectedPart === 'stock') span = 0.39
        if (selectedPart === 'muzzle') span = 0.282
        if (selectedPart === 'optic' && inspection.gear.optic === 6) span = 0.436
        const fitPart = Math.min(1, (w / h) * 0.79)
        distance = (span * Math.pow(2, 1 - 2 * zoom)) / (fov * fitPart)
      }
      if (bench && glide) {
        glide.age += dt
        glide.mix = T.MathUtils.smoothstep(glide.age, 0, 0.25)
        distance = T.MathUtils.lerp(glide.distance, distance, glide.mix)
        roll = T.MathUtils.lerp(glide.roll, roll, glide.mix)
        if (glide.mix >= 1) glide = null
      }
      turntable.rotation.set(-angle, yaw, roll, 'ZXY')
      const pitch = isProp ? 0 : angle
      if (center)
        partFocus
          .set(...center)
          .multiplyScalar(0.001)
          .multiply(previewItem.root.scale)
          .add(previewItem.root.position)
          .applyQuaternion(turntable.quaternion)
      else partFocus.set(0, 0, 0)
      if (bench && glide) partFocus.lerp(glide.focus, 1 - glide.mix)
      lastFocus.copy(partFocus)
      camera.position.set(0, pivot + distance * Math.sin(pitch), distance * Math.cos(pitch)).add(partFocus)
      camera.lookAt(partFocus.x, pivot + partFocus.y, partFocus.z)
      if (frame)
        camera.setViewOffset(
          w,
          h,
          (w - frame.width) / 2 - frame.left,
          (h - frame.height) / 2 - frame.top,
          w,
          h,
        )
      else camera.setViewOffset(w, h, bench ? w * 0.015 : 0, (bench ? 0.078 : 0.036) * h, w, h)
      if (frame) inspection.leader?.(camera, previewItem, glide)
      stage.focus = distance
      room(t, zoom, yaw, { inspecting: bench && isProp })
      render.draw(stage)
      return
    }
    const x =
      squad || solo
        ? w * 0.5
        : Math.max(1, root.querySelector('.doll')?.getBoundingClientRect().width || w * 0.25) * 0.405 +
          (state.page === 'loadout' ? 0.039 : 0.018) * w
    const fit = state.page === 'loadout' ? Math.max(1, (1.49 * h) / w) : 1
    const length = solo ? 3.87 * (1 - 0.772 * zoom) : (squad ? 3.99 : 4.32) * (1 - zoom * 0.733) * fit
    const y = solo
      ? look
      : (squad ? 0.86 : 0.844) + zoom * (squad ? 0.646 : state.page === 'loadout' ? 0.699 : 0.645)
    const pitch = Math.max(angle - 0.054 * (1 - zoom), Math.asin(clamp((0.12 - y) / length, -1, 1)))
    camera.position.set(0, y + length * Math.sin(pitch), length * Math.cos(pitch))
    camera.lookAt(0, y, 0)
    camera.setViewOffset(w, h, w * 0.5 - x, 0, w, h)
    stage.focus = length
    room(t, zoom, yaw, { hall: squad || root.dataset.sw === 'home' })
    render.draw(stage)
  }
  return stage
}
