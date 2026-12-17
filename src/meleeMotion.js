import { track } from './reload.js'

// Grip centre and tilt in wrist space. Rotate the artwork half a turn
// around its handle so the cutting edge faces along the curled fingers.
export const meleeGrip = { x: 0.082, y: 0.032, roll: -1.08, edge: Math.PI }

// The same dimensionless gesture drives the viewmodel, the body and the camera.
// A single clock keeps the arc continuous across rendering and snapshot rates.
// phase, lateral travel, reach, rise, wrist roll, off-hand retreat, torso turn
const arc = [
  [0, 0, 0, 0, 0, 0, 0],
  [0.09, -0.1, -0.13, 0.14, -0.12, 0.18, -0.08],
  [0.19, -0.13, 0.04, 0.7, -0.23, 0.55, -0.12],
  [0.3, 0.21, 0.8, 1, 0.17, 0.9, 0.28],
  [0.4, 0.75, 1, 0.63, 0.76, 1, 0.77],
  [0.51, 1, 0.72, -0.02, 1, 0.92, 1],
  [0.63, 0.92, 0.35, -0.41, 0.88, 0.66, 0.86],
  [0.78, 0.47, -0.09, -0.52, 0.43, 0.31, 0.29],
  [0.93, 0.03, -0.04, -0.08, -0.04, 0.04, -0.03],
  [1, 0, 0, 0, 0, 0, 0],
]
export const meleeArc = (phase, sample) => track(arc, phase, sample)

// The camera follows the chest with a short delay. These offsets are only
// applied to the rendered view, never to the networked look direction.
const response = [
  [0, 0, 0, 0],
  [0.18, 0.003, -0.004, 0.006],
  [0.34, 0.011, 0.002, 0.004],
  [0.48, -0.003, 0.015, -0.022],
  [0.59, -0.013, 0.018, -0.028],
  [0.75, -0.006, 0.007, -0.011],
  [0.92, 0.001, -0.001, 0.002],
  [1, 0, 0, 0],
]
export const meleeCamera = (phase, sample) => track(response, phase, sample)
