// Compiled definitions are read-only. Mutable per-run state belongs to
// a profile, a player, or a freshly populated room.
export function freezeTree(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return value
  seen.add(value)
  for (const child of Object.values(value)) freezeTree(child, seen)
  return Object.freeze(value)
}
