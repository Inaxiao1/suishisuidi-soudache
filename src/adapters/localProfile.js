import { loadProfile, PROFILE_KEY } from '../application/profile.js'

// getStorage may throw in private browsing. Never turn malformed or newer
// persisted bytes into a writable starter profile.
export function localProfile(getStorage, key = PROFILE_KEY) {
  let previous = null,
    status = 'unread'
  return {
    open() {
      try {
        previous = getStorage().getItem(key)
      } catch {
        status = 'offline'
        return loadProfile()
      }
      try {
        const data = previous === null ? null : JSON.parse(previous)
        if (previous !== null && data === null) throw Error('存档为空')
        const result = loadProfile(data, { recover: true })
        status = 'ready'
        return result
      } catch (error) {
        status = 'incompatible'
        throw error
      }
    },
    save(profile) {
      if (status !== 'ready') return status
      try {
        const storage = getStorage()
        const next = JSON.stringify(profile),
          current = storage.getItem(key)
        if (current !== previous && current !== next) return (status = 'conflict')
        if (current !== next) storage.setItem(key, next)
        previous = next
        return 'saved'
      } catch {
        return 'offline'
      }
    },
  }
}
