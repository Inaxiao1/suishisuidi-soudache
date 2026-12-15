// Only the owning page may recover a pending raid. A second tab must not even
// load a snapshot until the first page has released the profile.
export function withProfileSession(key, start, waiting) {
  const locks = navigator.locks
  if (!locks) return start()
  const lockName = location.protocol === 'file:' ? key + ':' + location.pathname : key
  let started = false
  const closed = new Promise((resolve) => window.addEventListener('pagehide', resolve, { once: true }))
  // A document restored from the back-forward cache no longer owns the lock.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload()
  })
  async function run() {
    started = true
    await start()
    await closed
  }
  return locks
    .request(lockName, { ifAvailable: true }, (lock) => {
      if (lock) return run()
      waiting()
      return locks.request(lockName, run)
    })
    .catch((error) => {
      if (started || error.name !== 'SecurityError') throw error
      return start()
    })
}
