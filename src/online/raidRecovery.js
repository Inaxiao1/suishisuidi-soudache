// A new snapshot can contain both an open receipt and a hit. Damage wins:
// never open a panel again after dismissing it for that same server tick.
export function interruptLoot(previous, next, page, pending) {
  return !!(
    previous &&
    next &&
    !next.fallLoss &&
    next.hurtTick > previous.hurtTick &&
    (page === 'bag' || page === 'decode' || (page === 'play' && pending))
  )
}

// Keep the live seat while the browser recreates the GPU context. No timed
// reload here: it could throw away a local match or loop on a broken driver.
export function watchGraphics(canvas, { suspend, restore }) {
  let lost = false
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    if (lost || canvas.dataset.retiring) return
    lost = true
    suspend()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    if (!lost) return
    lost = false
    restore()
  })
  return () => lost
}
