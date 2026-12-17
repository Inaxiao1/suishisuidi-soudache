import { Vector3 } from 'three'
import { ramp, track } from './reload.js'

// Camera-space shoulder path. Let the muzzle lag behind the receiver on
// the pull and lead it on the return. The roll stays shallow throughout.
const lift = [
  // time    x       y       z     pitch     yaw    roll
  [0,       .082,  -.087,  -.356,   .010,   .015,  -.036],
  [.126,    .142,  -.124,  -.362,  -.009,  -.043,  -.058],
  [.212,    .156,  -.142,  -.352,   .003,  -.043,  -.081],
  [.323,    .149,  -.11,   -.344,   .037,   .006,  -.098],
  [.449,    .17,   -.062,  -.343,   .13,    .005,  -.124],
  [.533,    .169,  -.041,  -.346,   .178,   .014,  -.155],
  [.602,    .165,  -.028,  -.342,   .218,   .018,  -.188],
  [.681,    .17,   -.012,  -.345,   .283,   .014,  -.212],
  [.732,    .177,  -.011,  -.353,   .274,  -.012,  -.221],
  [.799,    .181,  -.016,  -.365,   .266,  -.022,  -.233],
  [.87,     .171,  -.011,  -.366,   .276,   .008,  -.243],
  [.948,    .152,   .001,  -.361,   .311,   .084,  -.258],
  [1.046,   .139,   .007,  -.353,   .342,   .124,  -.267],
  [1.11,    .139,   .005,  -.352,   .331,   .123,  -.259],
  [1.179,   .142,   .004,  -.354,   .324,   .137,  -.263],
  [1.226,   .14,   -.011,  -.357,   .299,   .112,  -.25],
  [1.265,   .145,  -.003,  -.358,   .335,   .103,  -.238],
  [1.319,   .146,  -.013,  -.363,   .28,    .068,  -.224],
  [1.412,   .145,  -.013,  -.366,   .272,   .061,  -.218],
  [1.537,   .153,  -.029,  -.366,   .231,   .042,  -.196],
  [1.657,   .153,  -.049,  -.361,   .203,   .019,  -.166],
  [1.753,   .138,  -.066,  -.356,   .188,   .021,  -.147],
  // Let the support hand catch the rifle without a second lateral swing.
  // The view blends this approach into each weapon's own live hold.
  [1.846,   .123,  -.096,  -.352,   .102,   .019,  -.095],
  [1.934,   .099,  -.093,  -.351,   .034,   .013,  -.052],
  [2.014,   .089,  -.088,  -.35,    .012,   .009,  -.039],
  [2.09,    .089,  -.088,  -.35,    .009,   .009,  -.036],
]

// Travel below the well in metres. Exchange identical shells out of view,
// keeping the palm attached to the shell throughout the stroke.
const stroke = [
  [.626, 0], [.663, .014], [.764, .117], [.842, .336], [.901, .49],
  [.914, .49], [.987, .221], [1.089, .07], [1.148, .046], [1.19, .041],
  [1.272, 0],
]

export function rifleReload(root, prop, home, contact, support, camera) {
  const values = new Float64Array(6)
  const goal = new Vector3()
  // Bring rear-mounted wells into view without rolling the receiver.
  const rear = Math.max(0, contact.edge.z - .05)
  function body(t, weight, p) {
    const [x, y, z, pitch, yaw, roll] = track(lift, t, values)
    const kick = p.jolt || 0, side = p.nudge || 0
    const high = ramp(t, .18, .55) * (1 - ramp(t, 1.51, 1.956))
    const breadth = Math.min(1, (camera?.aspect || 16 / 9) / 1.63)
    goal.set(
      (x + .008 * side) * breadth,
      y + .010 * kick + high * .42 * rear,
      z + high * (.055 - 1.11 * rear) + .01 * kick - .19 * (1 - breadth),
    )
    root.position.lerp(goal, weight)
    root.rotation.x += (pitch + .021 * kick - root.rotation.x) * weight
    root.rotation.y += (yaw - .015 * side - root.rotation.y) * weight
    root.rotation.z += (roll - .042 * side - root.rotation.z) * weight
  }

  function exchange(t, dry, shoulder, grasp) {
    // Empty magazines already fall free. Bring the replacement up to
    // the later seating sound (1.343 seconds on the empty track).
    const age = dry ? Math.max(.914, t - .071) : t
    prop.position.copy(home)
    prop.position.y -= track(stroke, age, values)[0]
    const reach = dry ? ramp(t, .23, .612) : ramp(t, .215, .567)
    const back = dry ? ramp(t, 1.41, 1.961) : ramp(t, 1.334, 1.918)
    const lock = reach * (1 - back)
    const open = grasp(lock)
    // Clear the lip before closing the fingers. The extra M4 bracing
    // angle applies only while the magazine is in the receiver.
    const thumb = contact.offsets[4]
    if (contact.m4Box != null) contact.offsets[4] = -9 * contact.seated
    const arc = Math.sin(Math.PI * lock)
    support.hand.position.z -= .118 * arc * lock
    support.hand.position.x += .046 * arc * lock ** 7
    support.flex(open, lock, open * .18, lock * ramp(lock, .05, .18), contact)
    contact.offsets[4] = thumb
    support.rightPose?.(null, 0, 0, 1)
    support.move(shoulder, lock, contact.wrapFront)
  }
  return { body, exchange }
}
