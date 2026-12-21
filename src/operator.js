import { wristPoint } from './grasp.js'
import { operatorHand, supportWrist } from './operatorHands.js'
import { center, turn, chain, plant, gesture } from './pose.js'
import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { group, V, PI, modelSource, canvasTex, randomSequence } from './render.js'
import { dress, wristBridge } from './wardrobe.js'
import { characterCarry } from './characterCarry.js'
import { clothDyes } from './couture.js'
import { guardFabric, guardFit } from './guardOutfit.js'

const Q = T.Quaternion
const axisY = new V(0, 1, 0)

const wave = (t, n, offset = 0) => Math.sin(n * t + offset)
function insignia() {
  const seed = randomSequence(317)
  const patch = canvasTex(384, 448, (c, w, h) => {
    c.beginPath()
    c.moveTo(19, 36)
    c.lineTo(192, 9)
    c.lineTo(365, 36)
    c.lineTo(365, 289)
    c.quadraticCurveTo(351, 353, 192, 435)
    c.quadraticCurveTo(33, 353, 19, 289)
    c.closePath()
    c.fillStyle = '#111a1d'
    c.fill()
    c.strokeStyle = '#272e2a'
    c.lineWidth = 14
    c.stroke()
    c.save()
    c.translate(10, 13)
    c.scale(0.95, 0.94)
    c.setLineDash([5, 4])
    c.lineWidth = 3.5
    c.strokeStyle = '#a7a58e'
    c.stroke()
    c.restore()
    c.clip()
    c.fillStyle = '#dbcc9f'
    c.beginPath()
    c.moveTo(53, 82)
    c.lineTo(331, 82)
    c.lineTo(218, 198)
    c.lineTo(147, 198)
    c.lineTo(210, 136)
    c.lineTo(109, 136)
    c.closePath()
    c.fill()
    c.beginPath()
    c.moveTo(330, 131)
    c.lineTo(198, 262)
    c.lineTo(99, 262)
    c.lineTo(151, 210)
    c.lineTo(216, 210)
    c.closePath()
    c.fill()
    c.textAlign = 'center'
    c.font = 'bold 90px Arial'
    c.fillText('17', 192, 354)
    for (let i = 0; i < h; i += 3) {
      c.fillStyle = 'rgba(0,0,0,.24)'
      c.fillRect(0, i, w, 1.5)
    }
    for (let i = 0; i < 9800; i++) {
      c.fillStyle = seed() < 0.5 ? '#00000038' : '#ffffff1a'
      c.fillRect(seed() * w, seed() * h, 1, seed() * 8)
    }
  })
  patch.anisotropy = 8
  return patch
}

export function outfit(o, index, blink, dyes, badge = index === 0 ? insignia() : null) {
  const m = (o.material = o.material.clone())
  o.frustumCulled = false
  o.receiveShadow = o.castShadow = true
  m.side = T.FrontSide
  m.shadowSide = T.FrontSide
  m.normalScale.setScalar(0.84)
  m.customProgramCacheKey = () => 'operator' + index
  m.onBeforeCompile = (shader) => {
    shader.uniforms.lids = blink
    shader.uniforms.insignia = { value: badge }
    Object.assign(shader.uniforms, dyes)
    shader.vertexShader =
      (index === 1 ? 'uniform vec4 capDye,coatDye;\n' : '') +
      'attribute vec3 _rest; varying vec3 vRest;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vRest=_rest+vec3(0.,.9,0.);' + (index === 1 ? guardFit : ''),
      )
    shader.fragmentShader =
      'uniform sampler2D insignia; uniform float lids; varying vec3 vRest; uniform vec4 capDye,coatDye,rigDye;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
  #include <map_fragment>
  vec3 at=vRest;
  vec3 albedo=diffuseColor.rgb;
  float x=abs(at.x);
  float vest=(1.-smoothstep(.112,.192,x))*smoothstep(.97,1.026,at.y)*(1.-smoothstep(1.28,1.38,at.y));
  float trousers=smoothstep(.138,.2,at.y)*(1.-smoothstep(.923,.976,at.y));
  float gray=dot(albedo,vec3(.26,.64,.1));
  vec3 graphite=gray*vec3(.223,.275,.364);
  vec3 green=albedo*vec3(.78,.90,.82);
  vec3 suit=mix(green,graphite,trousers);
  suit=mix(suit,gray*vec3(.24,.285,.304),vest);
  if(${index}==0){
    suit=mix(suit,albedo,smoothstep(1.355,1.42,at.y));
    // Dye the woven base in bind space. Avoid the raised sleeves, neck and bare skin.
    float straps=smoothstep(.047,.07,x)*(1.-smoothstep(.118,.145,x))*smoothstep(1.27,1.32,at.y);
    float coat=max(vest,straps)*(1.-smoothstep(1.405,1.425,at.y));
    suit=mix(suit,gray*coatDye.rgb,coat*coatDye.w);
    float pockets=smoothstep(1.,1.02,at.y)*(1.-smoothstep(1.165,1.18,at.y))*smoothstep(.08,.12,at.z);
    suit=mix(suit,gray*rigDye.rgb,pockets*rigDye.w);
    // Wrap the embroidered sleeve patch in bind space so cloth folds and skin weights carry it with the arm.
    if(x>.145&&at.y>1.135&&at.y<1.31){
      vec3 d=vec3(x-.213,at.y-1.224,at.z+.049);
      float side=.866*d.x+.5*d.y;
      float angle=atan(d.z,side);
      vec2 uv=vec2(.5+(.55-angle)*.75,.5+(.866*d.y-.5*d.x)*10.4);
      if(at.x<0.)uv.x=1.-uv.x;
      vec4 badgeColor=texture2D(insignia,clamp(uv,0.,1.));
      suit=mix(suit,badgeColor.rgb*(.63+gray),badgeColor.a*step(max(abs(uv.x-.5),abs(uv.y-.5)),.499)*smoothstep(.024,.05,length(vec2(side,d.z))));
    }
    if(at.y>1.425){
      float trim=smoothstep(1.582,1.601,at.y);
      suit=mix(albedo*vec3(1.02,.98,1.03),albedo*vec3(1.65,1.38,1.21),trim);
      float capLine=1.596-.034*smoothstep(.08,.106,x)-.058*(1.-smoothstep(-.098,-.053,at.z));
      suit=mix(suit,gray*capDye.rgb,capDye.w*smoothstep(capLine-.006,capLine+.007,at.y));
      // Eyelids close over the eyes in model space, so they follow head turns.
      vec2 eye=vec2((x-.0295)/.0155,(at.y-1.552)/.005);
      float eyeMask=(1.-smoothstep(.75,1.13,length(eye)))*step(.053,at.z);
      float curve=eye.y-.34*eye.x*eye.x;
      float lid=smoothstep(1.13,1.51,2.58*lids+curve);
      float lash=exp(-pow(abs(curve+.54),2.)*39.);
      vec3 skin=vec3(.328,.146,.106)*(1.-.85*lash);
      suit=mix(suit,skin,eyeMask*lid*lids);
      vec2 shine=vec2((x-.0285)/.0012,(at.y-1.553)/.001);
      suit+=vec3(.95)*exp(-dot(shine,shine))*eyeMask*(1.-lids);
    }
  }else{
    suit=mix(suit,albedo,smoothstep(1.46,1.53,at.y));
    ${index === 1 ? guardFabric : ''}
    if(${index}==2)suit=mix(suit,gray*vec3(.18,.26,.34),.91);
  }
  diffuseColor.rgb=suit;`,
      )
  }
  return badge
}

// Only the arms have independent elbow poles. Both use the same open
// hand, mirrored in wrist space, when the prop is released.
function idleArm(upper, elbow, hand, side, glove) {
  const left = side > 0
  const { solve, reach } = chain(upper, elbow, hand, new V(side * 0.34, 0, -1))
  const support = new V()
  return (time, climb, motion) => {
    const sway = wave(time, 1.17, side * 0.9)
    const target = center(upper)
    target.x += side * (0.129 + 0.003 * sway)
    target.y -= reach * 0.945
    target.z += 0.126 + 0.008 * sway
    if (motion) {
      const swing = side * Math.cos(motion.gait) * motion.stride
      target.z += 0.26 * swing + 0.12 * motion.air + 0.17 * motion.search
      target.y += 0.13 * Math.abs(swing) + 0.08 * motion.land + 0.19 * motion.slide
      target.x += side * (0.18 * motion.air + 0.09 * motion.slide)
    }
    const carrying = motion?.melee && !left
    const sweep = carrying ? motion.sweep : 0
    if (carrying) {
      const pump = Math.cos(motion.gait) * motion.stride
      target.x += .072 + .38 * sweep - .02 * pump
      target.y += .225 + .155 * motion.raise + .04 * motion.extend - .064 * pump
      target.z += .23 + .20 * motion.extend - .056 * sweep + .079 * pump
    } else if (motion?.melee) {
      target.y += .175 - .096 * motion.retreat + .058 * Math.cos(motion.gait) * motion.stride
      target.z += .215 - .155 * motion.retreat
      target.x -= .069 - .071 * motion.retreat
    }
    const brace = climb?.reach ?? 0
    if (brace) {
      support.set(side * 0.204, climb.height + 0.033, climb.depth - 0.082)
      target.lerp(support, brace)
    }
    solve(target)
    glove.relax(sway, brace, motion)
  }
}

// Solve both segments in the same frame as the prop. The pole vector controls
// elbow flare, and the shoulder swings forward to keep the wrist within reach.
function solveArm(model, bones, side, m, prop) {
  const key = side < 0 ? 'Right' : 'Left'
  const clavicle = bones[key + 'Shoulder'],
    upper = bones[key + 'Arm'],
    elbow = bones[key + 'ForeArm'],
    hand = bones[key + 'Hand']
  const { solve, reach } = chain(
    upper,
    elbow,
    hand,
    side > 0 ? new V(1.68, -1, -0.18) : new V(-1.27, -1, -0.18),
  )
  const rest = clavicle.quaternion.clone()
  const base = upper.position.clone()
  const cuff = wristBridge(model, m, side)
  const grip = wristPoint(side)
  const glove = operatorHand(hand, side, m.glove)
  const restArm = idleArm(upper, elbow, hand, side, glove)
  const working = new V()
  function heldPose(motion, work) {
    const target = (prop.userData.pistol && side > 0 ? supportWrist : grip).clone()
    target.applyQuaternion(prop.quaternion).add(prop.position)
    let origin = center(upper)
    if (work) {
      // The support hand leaves the weapon. Reach from the current shoulder
      // so the action follows crouching and both operator skeletons.
      const t = motion.handTime
      if (motion.search > motion.healing) {
        const reachOut = 0.5 - 0.5 * Math.cos(t * 5.7)
        const edge = motion.surface
        if (edge) {
          // Clear the front wall first, then dip fingertips into the open
          // tray. A vertical door or drawer is touched from the outside.
          const extend = reachOut * T.MathUtils.smoothstep(work, 0.65, 0.97)
          const lift = edge.open ? 0.156 - 0.092 * extend + 0.039 * T.MathUtils.smoothstep(edge.y, 0.6, 0.88) : 0.054
          const depth = edge.depth + (edge.open ? 0.006 : -0.146)
          working.set(0.102 + 0.032 * Math.sin(t * 4.1),
            edge.y + lift, Math.max(0.14, depth - 0.175 * (1 - extend)))
          working.sub(origin).clampLength(0, reach * 0.965)
        } else {
          working.set(-0.065 + 0.052 * Math.sin(t * 4.1),
            motion.searchLift - 0.105 * (1 - reachOut), 0.345 + 0.16 * reachOut)
        }
      } else {
        const press = 0.5 - 0.5 * Math.cos(t * 7.1)
        working.set(-0.152 - 0.068 * press, -0.196 + 0.036 * Math.sin(t * 4.8), 0.247 - 0.056 * press)
      }
      target.lerp(working.add(origin), work)
    }
    const l = target.distanceTo(origin)
    const collar = origin.clone()
    collar.z += 0.031 + Math.max(0, l - reach * 0.91) * 1.1
    collar.y += 0.018
    turn(clavicle, upper, collar)
    // Move the shoulder girdle forward only if the pose exceeds the normal reach.
    origin = center(upper)
    if (target.distanceTo(origin) > reach) {
      const slide = target.clone().sub(origin)
      slide.setLength(Math.min(0.034, slide.length() - reach + 0.001))
      upper.position.copy(clavicle.worldToLocal(origin.add(slide)))
    }
    solve(target)
  }
  return (release, time, relaxed = false, climb = null, motion = null) => {
    clavicle.quaternion.copy(rest)
    upper.position.copy(base)
    const posed = prop.visible && (!relaxed || side < 0)
    const work = motion && side > 0 && !motion.melee
      ? Math.max(motion.search, motion.healing) * (1 - (climb?.reach ?? 0)) : 0
    if (posed) heldPose(motion, work)
    else restArm(time, climb, motion)
    const end = center(hand),
      from = center(elbow)
    if (posed) {
      if (work > 0.16) glove.interact(motion, work)
      else glove.hold(prop, release)
    }
    from.sub(end).normalize()
    cuff.position.copy(end).addScaledVector(from, 0.004)
    cuff.quaternion.setFromUnitVectors(axisY, from)
  }
}
export function operator(scene, index, materials, display, heroModel) {
  const pivot = group(scene),
    model = group(pivot)
  const hero = index === 0
  const skin = clone(modelSource(hero ? heroModel : 'escort-rig'))
  const bones = {},
    dyes = clothDyes(),
    blink = { value: 0 }
  let badge
  skin.traverse((o) => {
    if (o.isBone) bones[o.name] = o
    if (o.isSkinnedMesh) badge = outfit(o, index, blink, dyes, badge)
  })
  model.add(skin)
  model.updateWorldMatrix(true, true)
  const dressFor = dress(model, bones, materials, index, dyes)
  const showCarry = hero ? characterCarry(model, bones, materials) : null
  const prop = display.root.clone()
  model.add(prop)
  const arms = [-1, 1].map((side) => solveArm(model, bones, side, materials, prop))
  const hips = bones.Hips,
    home = hips.position.clone()
  const legs = ['Right', 'Left'].map((k, i) =>
    plant(bones[k + 'UpLeg'], bones[k + 'Leg'], bones[k + 'Foot'], i * 2 - 1),
  )
  const poses = ['Spine', 'Spine01', 'Spine02', 'Head', 'neck', 'Hips'].map((name) => [
    bones[name],
    bones[name].quaternion.clone(),
  ])
  function rotate(i, rx, ry, rz) {
    const [b, q] = poses[i]
    b.quaternion.copy(q)
    const parent = b.parent.getWorldQuaternion(new Q())
    const delta = new Q().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
    b.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent))
  }
  const fixedYaw = [-0.105, 0.36, -0.41][index]
  pivot.position.set([0, -0.79, 0.84][index], 0.006, [0, -0.83, -1.13][index])
  let lastAction = -13 + index * 3.1,
    requested = false
  function animate() {
    requested = true
  }
  function update(t, angle, settings) {
    // Calculate local poses before applying the display turntable and formation offset.
    const offset = pivot.position.clone()
    pivot.position.set(0, 0, 0)
    pivot.rotation.y = 0
    const time = t + 3.743 * index
    const breath = wave(time, 1.83) + 0.18 * wave(time, 3.66, 0.25)
    // Random-looking, deterministic spacing. A manual request blends from rest.
    if (t - lastAction > 18 + index * 1.4 || (requested && t - lastAction > 4.21)) {
      lastAction = t
      requested = false
    }
    const { lean, nod, lift, glance: check, relax } = gesture(t - lastAction)
    const weight = 0.86 * wave(time, 0.58) + 0.52 * lean
    const offsetX = 0.019 * weight - 0.026 * lean,
      offsetY = -0.0035 - 0.005 * lean - 0.002 * relax
    hips.position.copy(home)
    const world = center(hips).add(new V(offsetX, offsetY, 0.009 * lean))
    hips.position.copy(hips.parent.worldToLocal(world))
    const glance = wave(time, 0.42, 1.41) * 0.118 + 0.027 * wave(time, 1.23) + 0.32 * check + 0.093 * nod
    blink.value = Math.pow(Math.max(0, Math.cos(time * 1.397 + 0.9 + 0.25 * wave(time, 0.87))), 315)
    rotate(5, 0, 0.029 * weight - 0.058 * lean, 0.026 * weight)
    for (const pose of legs) pose()
    rotate(2, 0.01 * breath + 0.035 * nod, -0.012 * weight + 0.065 * lean, -0.044 * weight - 0.012 * lean)
    rotate(
      1,
      -0.024 + 0.012 * breath - 0.017 * lift,
      0.018 * weight + 0.028 * check,
      0.007 * weight + 0.035 * lean,
    )
    rotate(0, 0.011 * breath, 0.014 * weight, 0)
    rotate(4, -0.008 * breath + 0.095 * nod, 0.4 * glance, -0.015 * weight - 0.053 * nod)
    rotate(
      3,
      0.044 + 0.024 * wave(time, 1.24) - 0.021 * breath + 0.248 * nod - 0.032 * check,
      0.6 * glance - 0.01 * weight + (index === 1 ? -0.21 : settings.fitting ? 0.078 : 0.02),
      0.011 * wave(time, 0.63),
    )
    const tilt = [-0.49, -0.8, -0.29][index]
    const forward = hero ? 0.278 : index === 1 ? 0.321 : 0.315
    prop.position.set(
      -0.015 + offsetX + 0.013 * lean,
      (hero ? 1.155 : 1.234) + 0.009 * breath + 0.052 * lift - 0.017 * relax,
      forward + 0.005 * breath + 0.017 * lift,
    )
    prop.rotation.set(
      -0.105 + 0.036 * weight - 0.19 * lift,
      -PI / 2 - 0.147 + 0.046 * weight + 0.081 * lift,
      tilt + 0.021 * breath + 0.016 * weight + 0.18 * lift - 0.068 * relax,
      'ZYX',
    )
    if (settings.fitting && prop.visible) {
      prop.position.set(-0.214 + offsetX, 1.487 + 0.008 * breath + offsetY, 0.19 + 0.003 * weight)
      prop.rotation.set(1.52, 1.22 + 0.028 * weight, 0.018 * breath, 'YXZ')
    }
    dressFor(settings)
    showCarry?.(settings.carry, settings.levels[0])
    for (const pose of arms) pose(0.25 + 0.18 * breath + 0.49 * relax - 0.15 * lift, time, settings.fitting)
    pivot.position.copy(offset)
    pivot.rotation.y = fixedYaw + angle
  }
  // The field driver shares the exact wardrobe and arm constraints. It poses
  // in bind space without the turntable offsets or idle lobby choreography.
  const rig = { model, bones, arms, rotate, home, dressFor, showCarry, badge, dyes }
  return { pivot, update, animate, prop, dressGear: dressFor.dressGear, rig }
}
