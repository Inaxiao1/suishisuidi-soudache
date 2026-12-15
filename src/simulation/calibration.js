import { TICK_HZ } from './timing.js'

export const DIAL_COLUMNS = 5
export const DIAL_ROWS = 7

// The browser can extrapolate a fractional render tick. Only the room
// evaluates an input, using the integer tick in which it was processed.
export function dialPhase({ startTick }, column, tick) {
  return (tick - startTick) / (TICK_HZ * 0.36) + column * 2.1 - 2.7
}
export function dialAligned(phase) {
  return Math.abs(phase - DIAL_ROWS * Math.round(phase / DIAL_ROWS)) <= 0.58
}
