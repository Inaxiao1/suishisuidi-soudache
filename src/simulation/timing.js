export const RAID_SECONDS = 30 * 60
export const reconnectSeconds = mode => mode === 'duel' ? 45 : 300
export const EXIT_SECONDS = 5
export const TICK_HZ = 60
export const STEP = 1 / TICK_HZ

// A server calls room.step() directly. This adapter turns local frame time
// into identical quanta. Only the browser may drop excess suspended time.
export function createFrameClock(maxSteps = 8) {
  if (!Number.isInteger(maxSteps) || maxSteps < 1) throw RangeError('maxSteps')
  let credit = 0
  return {
    // Read-only fractional time for render interpolation. Never fed to step().
    get remainder() {
      return credit * STEP
    },
    reset() {
      credit = 0
    },
    advance(seconds, step) {
      if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('frame time')
      credit += Math.min(maxSteps, seconds * TICK_HZ)
      const count = Math.floor(credit + 1e-9)
      credit = Math.max(0, credit - count)
      for (let i = 0; i < count; i++)
        if (step(STEP) === false) {
          credit = 0
          return i + 1
        }
      return count
    },
  }
}
