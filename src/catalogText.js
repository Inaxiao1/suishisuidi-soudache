// Only for player-facing search. Save codes, version stamps and IDs are
// parsed by their own strict codecs.
export const labelKey = (value) =>
  String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s·‐‑–—_-]+/gu, '')
export function labelMatches(label, query) {
  const value = String(query ?? '').trim()
  if (!value || label.includes(value)) return true
  const token = labelKey(value)
  return !!token && labelKey(label).includes(token)
}
