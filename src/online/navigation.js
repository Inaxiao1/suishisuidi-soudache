// Toy owns the query string. Re-encoding even a single value can invalidate a
// signed preview. Match IDs and return destinations are local to this frame.
export function screenRoute({ pathname, search }, screen, hash = '') {
  const hosted = !!search && !/^\?(play|lobby|cancelled)$/.test(search)
  if (hosted) return { reload: true, url: pathname + search + (screen === 'cancelled' ? '#cancelled' : hash) }
  return { reload: false, url: pathname + '?' + screen + hash }
}

export function changeScreen(screen, hash) {
  const route = screenRoute(location, screen, hash)
  try { sessionStorage.setItem('zhou.nav.internal', '1') } catch {}
  if (!route.reload) return location.replace(route.url)
  // A hash change alone would leave the old renderer and input handlers alive.
  history.replaceState(null, '', route.url)
  location.reload()
}

export function clearDestination() {
  history.replaceState(null, '', location.pathname + location.search)
}
