import { items } from './cargo.js'
export const safe = (t) =>
  String(t).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const button = (key, label, cls = '', disabled = false, aria = '') =>
  '<button type="button" data-action="' +
  key +
  '" class="' +
  cls +
  '"' +
  (disabled ? ' disabled' : '') +
  (aria ? ' aria-label="' + safe(aria) + '" title="' + safe(aria) + '"' : '') +
  '>' +
  label +
  '</button>'
export const art = (id) => {
  const n = items[id][5]
  return (
    '<i class="atlas" style="--u:' + ((n % 4) * 100) / 3 + '%;--v:' + (Math.floor(n / 4) * 100) / 3 + '%"></i>'
  )
}
